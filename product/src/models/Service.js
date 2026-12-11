const mongoose = require('mongoose');

const serviceSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    discountPercent: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    unit: {
      type: String,
      required: true,
      default: 'Gói',
      trim: true,
    },
    durationMinutes: {
      type: Number,
      default: 30,
      min: 5,
    },
    mode: {
      type: String,
      enum: ['in_person', 'video', 'both'],
      default: 'both',
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    note: {
      type: String,
      default: '',
      trim: true,
    },
    imageUrl: {
      type: String,
      default: '',
      trim: true,
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

serviceSchema.index({ categoryId: 1, isActive: 1 });
serviceSchema.index({ isFeatured: 1, isActive: 1 });

module.exports = mongoose.model('Service', serviceSchema, 'services');
