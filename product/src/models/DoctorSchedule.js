const mongoose = require('mongoose');

const doctorScheduleSchema = new mongoose.Schema(
  {
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    date: {
      type: Date,
      required: true,
    },
    timeSlot: {
      type: String,
      required: true,
      trim: true,
    },
    mode: {
      type: String,
      enum: ['in_person', 'video'],
      required: true,
    },
    status: {
      type: String,
      enum: ['available', 'booked', 'cancelled'],
      default: 'available',
    },
  },
  {
    timestamps: true,
  }
);

doctorScheduleSchema.index({ doctorId: 1, date: 1, status: 1 });

module.exports = mongoose.model('DoctorSchedule', doctorScheduleSchema, 'doctor_schedules');
