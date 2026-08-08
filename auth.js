const jwt = require('jsonwebtoken');
const { unwrap } = require('./utils/crypto');


/**
 * Verifies the JWT and attaches:
 *   req.user.id       -> the logged-in user's Mongo _id
 *   req.user.dataKey  -> their personal encryption key (Buffer), recovered
 *                        fresh for this request only — never persisted.
 *
 * Use this on every route that reads/writes a user's files, transcripts,
 * or chat messages.
 */
function requireAuth(req, res, next) {
  const SERVER_MASTER_KEY = Buffer.from(process.env.SERVER_MASTER_KEY, 'hex');
  const JWT_SECRET = process.env.JWT_SECRET;
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'No token provided' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET);

    const dataKey = unwrap(decoded.encDataKey, decoded.encDataKeyIv, SERVER_MASTER_KEY);

    req.user = {
      id: decoded.id,
      dataKey, // use this to encrypt/decrypt this user's files in your routes
    };
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
}

module.exports = { requireAuth };
