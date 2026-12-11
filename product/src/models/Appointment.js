const mongoose = require('mongoose');

const consultationMessageSchema = new mongoose.Schema(
  {
    senderRole: {
      type: String,
      enum: ['patient', 'doctor'],
      required: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
    },
    sentAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const consultationSchema = new mongoose.Schema(
  {
    connectedAt: {
      type: Date,
    },
    completedAt: {
      type: Date,
    },
    messages: {
      type: [consultationMessageSchema],
      default: [],
    },
  },
  { _id: false }
);

const appointmentSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
    },
    scheduleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'DoctorSchedule',
    },
    appointmentDate: {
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
    symptoms: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'in_consultation', 'completed', 'cancelled'],
      default: 'confirmed',
    },
    consultation: {
      type: consultationSchema,
      default: () => ({ messages: [] }),
    },
  },
  {
    timestamps: true,
  }
);

appointmentSchema.index({ patientId: 1, appointmentDate: -1 });
appointmentSchema.index({ doctorId: 1, status: 1, appointmentDate: 1 });

module.exports = mongoose.model('Appointment', appointmentSchema, 'appointments');
