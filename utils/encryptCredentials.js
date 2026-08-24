// utils/encryptCredentials.js
import crypto from "crypto";

const ALGO = "aes-256-gcm";
const IV_LENGTH = 12;

// Derive a valid 32-byte AES-256 key from the env string
const KEY = crypto
  .createHash("sha256")
  .update(process.env.CREDENTIALS_ENCRYPTION_KEY || "")
  .digest();

export const encrypt = (text) => {
  if (!text) return "";

  const iv = crypto.randomBytes(IV_LENGTH);

  const cipher = crypto.createCipheriv(ALGO, KEY, iv);

  const encrypted = Buffer.concat([
    cipher.update(String(text), "utf8"),
    cipher.final(),
  ]);

  const tag = cipher.getAuthTag();

  return `${iv.toString("hex")}:${tag.toString(
    "hex"
  )}:${encrypted.toString("hex")}`;
};

export const decrypt = (stored) => {
  if (!stored) return "";

  try {
    const [ivHex, tagHex, encryptedHex] = stored.split(":");

    const iv = Buffer.from(ivHex, "hex");
    const tag = Buffer.from(tagHex, "hex");
    const encrypted = Buffer.from(encryptedHex, "hex");

    const decipher = crypto.createDecipheriv(ALGO, KEY, iv);

    decipher.setAuthTag(tag);

    return (
      decipher.update(encrypted, undefined, "utf8") +
      decipher.final("utf8")
    );
  } catch (error) {
    console.error("Credential decryption failed:", error.message);
    return "";
  }
};

// Generic — encrypts whatever keys are present in `raw`, instead of a
// hardcoded field list. This means any provider's credentialFields (current
// or future — e.g. mpesa B2C's initiatorName/securityCredential, cryptomus's
// payoutApiKey) get encrypted correctly without needing a code change here
// every time a new field or provider type is added.
export const encryptCredentials = (raw = {}) => {
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined || value === null || value === "") continue;
    out[key] = encrypt(String(value));
  }
  return out;
};

export const decryptCredentials = (stored = {}) => {
  const out = {};
  for (const [key, value] of Object.entries(stored || {})) {
    out[key] = decrypt(value);
  }
  return out;
};
