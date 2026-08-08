const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const User = require('./models/User');
const {
  generateDataKey,
  generateSalt,
  deriveKeyFromPassword,
  wrap,
  unwrap,
} = require('./utils/crypto');

const JWT_EXPIRY = '2h';

/**
 * POST /api/auth/signup
 * Body: { name, email, password }
 */
async function signup(req, res) {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email and password are required' });
    }
    if (password.length < 8) {
      return res.status(400).json({ message: 'Password must be at least 8 characters' });
    }

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ message: 'An account with this email already exists' });
    }

    // 1. Hash the password for login verification (separate from encryption)
    const passwordHash = await bcrypt.hash(password, 10);

    // 2. Generate this user's personal data key (encrypts their files/chats)
    const dataKey = generateDataKey();

    // 3. Derive a key from their password and use it to wrap the data key
    const salt = generateSalt();
    const passwordDerivedKey = deriveKeyFromPassword(password, salt);
    const { encrypted: wrappedDataKey, iv: wrapIv } = wrap(dataKey, passwordDerivedKey);

    const user = await User.create({
      name,
      email: email.toLowerCase(),
      password: passwordHash,
      salt: salt.toString('hex'),
      wrappedDataKey,
      wrapIv,
    });

    return res.status(201).json({ message: 'Account created', userId: user._id });
  } catch (err) {
    console.error('Signup error:', err.message);
    return res.status(500).json({ message: 'Something went wrong, please try again' });
  }
}

/**
 * POST /api/auth/login
 * Body: { email, password }
 */
async function login(req, res) {
  try {
    const SERVER_MASTER_KEY = Buffer.from(process.env.SERVER_MASTER_KEY, 'hex');
    const JWT_SECRET = process.env.JWT_SECRET;
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    // Same generic error whether the email doesn't exist or password is wrong —
    // avoids leaking which emails are registered.
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    // Unwrap the user's data key using their (now-verified) password
    const passwordDerivedKey = deriveKeyFromPassword(password, Buffer.from(user.salt, 'hex'));
    const dataKey = unwrap(user.wrappedDataKey, user.wrapIv, passwordDerivedKey);

    // Re-wrap the data key with the server master key so it can safely
    // travel inside the JWT. The client receives only ciphertext — it
    // cannot decrypt this itself.
    const { encrypted: encDataKey, iv: encDataKeyIv } = wrap(dataKey, SERVER_MASTER_KEY);

    const token = jwt.sign(
      {
        id: user._id,
        encDataKey,
        encDataKeyIv,
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRY }
    );

    return res.json({
      token,
      user: { id: user._id, name: user.name, email: user.email },
    });
  } catch (err) {
    console.error('Login error:', err.message);
    return res.status(500).json({ message: 'Something went wrong, please try again' });
  }
}

module.exports = { signup, login };
