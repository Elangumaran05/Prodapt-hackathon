/**
 * crypto.js
 * -----------------------------------------------------------------------
 * Core encryption helpers.
 *
 * Model:
 *  - Every user gets a random 32-byte "data key" at signup. This is the
 *    key that actually encrypts THEIR files/transcripts/chats.
 *  - The data key is never stored in plain form. It is "wrapped"
 *    (encrypted) using a key derived from the user's password (PBKDF2).
 *  - On login, once the password is verified, the data key is unwrapped
 *    and re-wrapped with a server-only MASTER_KEY so it can safely ride
 *    inside the JWT for the rest of the session — the client can't read
 *    it, only this server can, and only for a valid token.
 * -----------------------------------------------------------------------
 */

const crypto = require('crypto');

const PBKDF2_ITERATIONS = 100000;
const KEY_LENGTH = 32; // 256-bit
const ALGORITHM = 'aes-256-cbc';

/** Generate a brand-new random data key for a user (call once, at signup). */
function generateDataKey() {
  return crypto.randomBytes(KEY_LENGTH);
}

/** Generate a random salt (store per-user, alongside their account). */
function generateSalt() {
  return crypto.randomBytes(16);
}

/** Derive a symmetric key from a password + salt. Never store the result. */
function deriveKeyFromPassword(password, salt) {
  return crypto.pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, KEY_LENGTH, 'sha256');
}

/**
 * Encrypt (wrap) a key or any buffer with another key.
 * Returns hex strings so they're easy to store in MongoDB / JWTs.
 */
function wrap(plainBuffer, wrappingKey) {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, wrappingKey, iv);
  const encrypted = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
  return { encrypted: encrypted.toString('hex'), iv: iv.toString('hex') };
}

/** Decrypt (unwrap) something produced by wrap(). Returns a Buffer. */
function unwrap(encryptedHex, ivHex, wrappingKey) {
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    wrappingKey,
    Buffer.from(ivHex, 'hex')
  );
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedHex, 'hex')),
    decipher.final(),
  ]);
}

/** Encrypt actual file/text content using a user's data key. */
function encryptWithDataKey(plainBuffer, dataKey) {
  return wrap(plainBuffer, dataKey);
}

/** Decrypt content that was encrypted with a user's data key. */
function decryptWithDataKey(encryptedHex, ivHex, dataKey) {
  return unwrap(encryptedHex, ivHex, dataKey);
}

module.exports = {
  generateDataKey,
  generateSalt,
  deriveKeyFromPassword,
  wrap,
  unwrap,
  encryptWithDataKey,
  decryptWithDataKey,
};
