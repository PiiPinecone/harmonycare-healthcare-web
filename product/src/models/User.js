const mongoose = require('mongoose');

const patientProfileSchema = new mongoose.Schema(
  {
    gender: {
      type: String,
      enum: ['Nam', 'Nữ', 'Khác'],
      default: 'Khác',
    },
    dateOfBirth: {
      type: Date,
    },
    subjectType: {
      type: String,
      default: 'Dịch vụ',
      trim: true,
    },
  },
  { _id: false }
);

const doctorProfileSchema = new mongoose.Schema(
  {
    degree: {
      type: String,
      default: 'Bác sĩ',
      trim: true,
    },
    specialty: {
      type: String,
      default: 'Đa khoa',
      trim: true,
    },
    position: {
      type: String,
      default: 'Bác sĩ điều trị',
      trim: true,
    },
    clinicName: {
      type: String,
      default: 'Phòng khám Harmony Care',
      trim: true,
    },
    experienceYears: {
      type: Number,
      default: 0,
      min: 0,
    },
    isOnline: {
      type: Boolean,
      default: false,
    },
    ratingAvg: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    ratingCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ['patient', 'doctor', 'admin'],
      default: 'patient',
      required: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    phone: {
      type: String,
      default: '',
      trim: true,
    },
    address: {
      type: String,
      default: '',
      trim: true,
    },
    avatarUrl: {
      type: String,
      default: '',
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    patientProfile: {
      type: patientProfileSchema,
      default: undefined,
    },
    doctorProfile: {
      type: doctorProfileSchema,
      default: undefined,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index({ role: 1, 'doctorProfile.specialty': 1 });
userSchema.index({ fullName: 'text', username: 'text', email: 'text' });

module.exports = mongoose.model('User', userSchema, 'users');
