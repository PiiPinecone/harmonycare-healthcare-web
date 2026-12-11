const express = require('express');
const bcrypt = require('bcryptjs');
const { User } = require('../models');
const { verifyToken } = require('../middlewares/auth');
const { asyncHandler, signAccessToken, sanitizeUser } = require('../utils/helpers');

const router = express.Router();

const DEMO_EMAILS = {
  patient: 'lananh.tran@gmail.com',
  doctor: 'bs.tuan@harmonycare.vn',
  admin: 'admin@harmonycare.vn',
};

/**
 * POST /api/auth/register (UC01)
 */
router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const { username, email, password, fullName, phone, role, specialty, degree, clinicName } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({ message: 'Vui lòng nhập đầy đủ username, email và mật khẩu.' });
    }

    const allowedRole = role === 'doctor' ? 'doctor' : 'patient';
    const normalizedEmail = String(email).trim().toLowerCase();
    const normalizedUsername = String(username).trim();

    const existing = await User.findOne({
      $or: [{ email: normalizedEmail }, { username: normalizedUsername }],
    });

    if (existing) {
      return res.status(409).json({ message: 'Email hoặc tên đăng nhập (username) đã tồn tại.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const prefix = allowedRole === 'doctor' ? 'BS' : 'BN';
    const count = await User.countDocuments({ role: allowedRole });
    const code = `${prefix}-${String(count + 1).padStart(3, '0')}`;

    const userData = {
      code,
      username: normalizedUsername,
      email: normalizedEmail,
      passwordHash,
      role: allowedRole,
      fullName: (fullName && fullName.trim()) || normalizedUsername,
      phone: phone ? String(phone).trim() : '',
    };

    if (allowedRole === 'doctor') {
      userData.doctorProfile = {
        degree: degree || 'Bác sĩ',
        specialty: specialty || 'Đa khoa',
        clinicName: clinicName || 'Phòng khám Harmony Care',
        isOnline: false,
      };
    } else {
      userData.patientProfile = {
        gender: 'Khác',
        subjectType: 'Dịch vụ',
      };
    }

    const user = await User.create(userData);
    const token = signAccessToken(user);

    return res.status(201).json({
      message: 'Đăng ký tài khoản thành công.',
      token,
      user: sanitizeUser(user),
    });
  })
);

/**
 * POST /api/auth/login (UC02)
 */
router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Vui lòng nhập email và mật khẩu.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({
      $or: [{ email: normalizedEmail }, { username: String(email).trim() }],
    });

    if (!user || !user.isActive) {
      return res.status(401).json({ message: 'Email hoặc mật khẩu không chính xác.' });
    }

    const matched = await bcrypt.compare(password, user.passwordHash);
    if (!matched) {
      return res.status(401).json({ message: 'Email hoặc mật khẩu không chính xác.' });
    }

    const token = signAccessToken(user);
    return res.json({
      message: 'Đăng nhập thành công.',
      token,
      user: sanitizeUser(user),
    });
  })
);

/**
 * POST /api/auth/demo-login
 * Quick 1-click login for seeded demo accounts (patient | doctor | admin).
 */
router.post(
  '/demo-login',
  asyncHandler(async (req, res) => {
    const { role } = req.body;
    if (!['patient', 'doctor', 'admin'].includes(role)) {
      return res.status(400).json({ message: 'Vai trò demo không hợp lệ (patient | doctor | admin).' });
    }

    let user = await User.findOne({ email: DEMO_EMAILS[role], role, isActive: true });
    if (!user) {
      user = await User.findOne({ role, isActive: true });
    }

    if (!user) {
      return res.status(404).json({ message: `Không tìm thấy tài khoản demo cho vai trò ${role}.` });
    }

    const token = signAccessToken(user);
    return res.json({
      message: `Đăng nhập nhanh thành công (${user.fullName}).`,
      token,
      user: sanitizeUser(user),
    });
  })
);

/**
 * GET /api/auth/me
 */
router.get(
  '/me',
  verifyToken,
  asyncHandler(async (req, res) => {
    return res.json({ user: sanitizeUser(req.user) });
  })
);

/**
 * PUT /api/auth/me (UC06 / UC08)
 */
router.put(
  '/me',
  verifyToken,
  asyncHandler(async (req, res) => {
    const { fullName, phone, address, email, patientProfile, doctorProfile } = req.body;
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ message: 'Không tìm thấy tài khoản.' });
    }

    if (email && email.trim().toLowerCase() !== user.email) {
      const emailTaken = await User.findOne({
        email: email.trim().toLowerCase(),
        _id: { $ne: user._id },
      });
      if (emailTaken) {
        return res.status(409).json({ message: 'Email đã được sử dụng bởi tài khoản khác.' });
      }
      user.email = email.trim().toLowerCase();
    }

    if (fullName !== undefined) user.fullName = String(fullName).trim();
    if (phone !== undefined) user.phone = String(phone).trim();
    if (address !== undefined) user.address = String(address).trim();

    if (user.role === 'patient' && patientProfile && typeof patientProfile === 'object') {
      user.patientProfile = {
        ...(user.patientProfile ? user.patientProfile.toObject() : {}),
        ...(patientProfile.gender !== undefined ? { gender: patientProfile.gender } : {}),
        ...(patientProfile.dateOfBirth !== undefined ? { dateOfBirth: patientProfile.dateOfBirth } : {}),
        ...(patientProfile.subjectType !== undefined ? { subjectType: patientProfile.subjectType } : {}),
      };
    }

    if (user.role === 'doctor' && doctorProfile && typeof doctorProfile === 'object') {
      user.doctorProfile = {
        ...(user.doctorProfile ? user.doctorProfile.toObject() : {}),
        ...(doctorProfile.degree !== undefined ? { degree: doctorProfile.degree } : {}),
        ...(doctorProfile.specialty !== undefined ? { specialty: doctorProfile.specialty } : {}),
        ...(doctorProfile.position !== undefined ? { position: doctorProfile.position } : {}),
        ...(doctorProfile.clinicName !== undefined ? { clinicName: doctorProfile.clinicName } : {}),
        ...(doctorProfile.experienceYears !== undefined
          ? { experienceYears: Number(doctorProfile.experienceYears) }
          : {}),
        ...(doctorProfile.isOnline !== undefined ? { isOnline: Boolean(doctorProfile.isOnline) } : {}),
      };
    }

    await user.save();
    return res.json({
      message: 'Đã cập nhật thông tin cá nhân thành công.',
      user: sanitizeUser(user),
    });
  })
);

/**
 * PUT /api/auth/change-password (UC06)
 */
router.put(
  '/change-password',
  verifyToken,
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || newPassword.length < 6) {
      return res.status(400).json({ message: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
    }

    const user = await User.findById(req.user._id);
    const matched = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matched) {
      return res.status(400).json({ message: 'Mật khẩu hiện tại không chính xác.' });
    }

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await user.save();

    return res.json({ message: 'Đổi mật khẩu thành công.' });
  })
);

module.exports = router;
