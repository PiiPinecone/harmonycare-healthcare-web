const jwt = require('jsonwebtoken');
const { getJwtSecret } = require('../middlewares/auth');

/**
 * Wrap async route handlers to forward errors to Express error middleware.
 */
function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

/**
 * Sign a JWT access token for a user document.
 */
function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      role: user.role,
      email: user.email,
    },
    getJwtSecret(),
    { expiresIn: '7d' }
  );
}

/**
 * Generate a readable business code with prefix and random/timestamp suffix.
 */
function generateCode(prefix) {
  const year = new Date().getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${year}-${rand}`;
}

/**
 * Normalize a YYYY-MM-DD or Date input to UTC start and end of day.
 */
function getDayRange(dateInput) {
  const dateStr =
    dateInput instanceof Date ? dateInput.toISOString().slice(0, 10) : String(dateInput).slice(0, 10);
  const start = new Date(`${dateStr}T00:00:00.000Z`);
  const end = new Date(`${dateStr}T23:59:59.999Z`);
  if (Number.isNaN(start.getTime())) {
    return null;
  }
  return { start, end, isoDate: start };
}

/**
 * Convert Vietnamese text into URL-friendly slug.
 */
function toSlug(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Simulate sending electronic invoice receipt via Gmail (with optional SMTP hook).
 */
async function deliverInvoiceReceipt(invoice, recipientEmail) {
  const emailTo = recipientEmail || invoice.emailSentTo;
  const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

  // Hook for future real SMTP delivery when SMTP_* env vars are configured
  const deliveryMode = smtpConfigured ? 'smtp_ready_simulated' : 'simulated';
  invoice.emailSentTo = emailTo;
  invoice.emailSentAt = new Date();
  await invoice.save();

  return {
    deliveryMode,
    emailSentTo: invoice.emailSentTo,
    emailSentAt: invoice.emailSentAt,
  };
}

/**
 * Strip passwordHash from user object for API responses.
 */
function sanitizeUser(userDoc) {
  if (!userDoc) return null;
  const obj = typeof userDoc.toObject === 'function' ? userDoc.toObject() : { ...userDoc };
  delete obj.passwordHash;
  return obj;
}

module.exports = {
  asyncHandler,
  signAccessToken,
  generateCode,
  getDayRange,
  toSlug,
  deliverInvoiceReceipt,
  sanitizeUser,
};
