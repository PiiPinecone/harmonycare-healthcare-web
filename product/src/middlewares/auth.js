const jwt = require('jsonwebtoken');
const { User } = require('../models');

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('Missing required environment variable: JWT_SECRET');
  }
  return secret;
}

/**
 * Verify Bearer JWT token and attach active user to req.user.
 */
async function verifyToken(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Vui lòng đăng nhập để tiếp tục.' });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ message: 'Token xác thực không hợp lệ.' });
    }

    const decoded = jwt.verify(token, getJwtSecret());
    const user = await User.findById(decoded.sub).select('-passwordHash');

    if (!user || !user.isActive) {
      return res.status(401).json({ message: 'Tài khoản không tồn tại hoặc đã bị khóa.' });
    }

    req.user = user;
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.' });
    }
    if (err.name === 'JsonWebTokenError') {
      return res.status(401).json({ message: 'Token xác thực không hợp lệ.' });
    }
    return next(err);
  }
}

/**
 * Restrict route access to specified user roles.
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Vui lòng đăng nhập.' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        message: `Bạn không có quyền truy cập chức năng này (yêu cầu vai trò: ${roles.join(', ')}).`,
      });
    }
    return next();
  };
}

module.exports = { verifyToken, requireRole, getJwtSecret };
