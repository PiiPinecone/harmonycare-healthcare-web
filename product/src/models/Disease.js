const mongoose = require('mongoose');

const diseaseSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: true,
    },
    specialtyName: {
      type: String,
      required: true,
      trim: true,
    },
    icon: {
      type: String,
      default: 'medical_services',
      trim: true,
    },
    symptomCountLabel: {
      type: String,
      default: '',
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    commonSigns: {
      type: [String],
      default: [],
    },
    leadDoctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

diseaseSchema.index({ categoryId: 1 });
diseaseSchema.index({ specialtyName: 1 });
diseaseSchema.index({ title: 'text', description: 'text', specialtyName: 'text' });

module.exports = mongoose.model('Disease', diseaseSchema, 'diseases');
