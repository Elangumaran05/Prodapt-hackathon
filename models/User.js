const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },

    // bcrypt hash — never the plain password
    password: { type: String, required: true },

    // Used to derive the password-based key that wraps/unwraps dataKey
    salt: { type: String, required: true }, // hex string

    // The user's personal data key, encrypted with a key derived from
    // their password. Only unwrappable if you know the correct password.
    wrappedDataKey: { type: String, required: true }, // hex string
    wrapIv: { type: String, required: true }, // hex string
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', UserSchema);
