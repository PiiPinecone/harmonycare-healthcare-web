const express = require('express');
const {
  User,
  Service,
  DoctorSchedule,
  Appointment,
  MedicalRecord,
  Invoice,
  Review,
} = require('../models');
const { verifyToken, requireRole } = require('../middlewares/auth');
const {
  asyncHandler,
  generateCode,
  getDayRange,
  deliverInvoiceReceipt,
} = require('../utils/helpers');

const router = express.Router();

// All patient portal endpoints require an authenticated patient
router.use(verifyToken, requireRole('patient'));

/**
 * GET /api/patient/appointments
 */
router.get(
  '/appointments',
  asyncHandler(async (req, res) => {
    const appointments = await Appointment.find({ patientId: req.user._id })
      .populate('doctorId', 'fullName doctorProfile avatarUrl')
      .populate('serviceId', 'code name price mode durationMinutes')
      .populate('scheduleId', 'date timeSlot mode status')
      .sort({ appointmentDate: -1, createdAt: -1 });

    return res.json({ appointments });
  })
);

/**
 * POST /api/patient/appointments (UC13 / UC16)
 * Checks schedule/slot conflicts, marks DoctorSchedule booked, creates Appointment (+ pending Invoice if serviceId provided).
 */
router.post(
  '/appointments',
  asyncHandler(async (req, res) => {
    const { doctorId, serviceId, scheduleId, appointmentDate, timeSlot, mode, symptoms } = req.body;

    if (!doctorId || !symptoms) {
      return res.status(400).json({ message: 'Vui lòng chọn bác sĩ và mô tả triệu chứng.' });
    }

    const doctor = await User.findOne({ _id: doctorId, role: 'doctor', isActive: true });
    if (!doctor) {
      return res.status(404).json({ message: 'Không tìm thấy bác sĩ được chọn.' });
    }

    let finalDate;
    let finalSlot = timeSlot;
    let finalMode = mode || 'in_person';
    let linkedSchedule = null;

    if (scheduleId) {
      linkedSchedule = await DoctorSchedule.findOne({ _id: scheduleId, doctorId: doctor._id });
      if (!linkedSchedule || linkedSchedule.status !== 'available') {
        return res.status(409).json({ message: 'Khung giờ này đã được đặt hoặc không còn trống.' });
      }
      finalDate = linkedSchedule.date;
      finalSlot = linkedSchedule.timeSlot;
      finalMode = linkedSchedule.mode;
    } else {
      if (!appointmentDate || !timeSlot) {
        return res.status(400).json({ message: 'Vui lòng chọn ngày khám và khung giờ.' });
      }
      const range = getDayRange(appointmentDate);
      if (!range) {
        return res.status(400).json({ message: 'Ngày khám không hợp lệ.' });
      }
      finalDate = range.isoDate;

      // Check if an existing schedule slot matches and is available or already booked
      const existingSlot = await DoctorSchedule.findOne({
        doctorId: doctor._id,
        date: { $gte: range.start, $lte: range.end },
        timeSlot: finalSlot,
      });
      if (existingSlot) {
        if (existingSlot.status !== 'available') {
          return res.status(409).json({ message: 'Khung giờ này của bác sĩ đã được đặt.' });
        }
        linkedSchedule = existingSlot;
      }

      // Check direct appointment conflict
      const conflict = await Appointment.findOne({
        doctorId: doctor._id,
        appointmentDate: { $gte: range.start, $lte: range.end },
        timeSlot: finalSlot,
        status: { $nin: ['cancelled'] },
      });
      if (conflict) {
        return res.status(409).json({ message: 'Bác sĩ đã có lịch hẹn vào khung giờ này.' });
      }
    }

    let service = null;
    if (serviceId) {
      service = await Service.findOne({ _id: serviceId, isActive: true });
    }

    const appointment = await Appointment.create({
      code: generateCode('LH'),
      patientId: req.user._id,
      doctorId: doctor._id,
      serviceId: service ? service._id : undefined,
      scheduleId: linkedSchedule ? linkedSchedule._id : undefined,
      appointmentDate: finalDate,
      timeSlot: finalSlot,
      mode: finalMode,
      symptoms: String(symptoms).trim(),
      status: 'confirmed',
    });

    if (linkedSchedule) {
      linkedSchedule.status = 'booked';
      await linkedSchedule.save();
    }

    let createdInvoice = null;
    if (service) {
      const unitPrice = service.price;
      createdInvoice = await Invoice.create({
        invoiceCode: generateCode('HD'),
        patientId: req.user._id,
        appointmentId: appointment._id,
        items: [
          {
            serviceId: service._id,
            serviceName: service.name,
            quantity: 1,
            unitPrice,
            surcharge: 0,
            lineTotal: unitPrice,
          },
        ],
        totalAmount: unitPrice,
        insuranceCovered: 0,
        paidAmount: 0,
        remainingAmount: unitPrice,
        paymentMethod: 'online',
        status: 'pending',
      });
    }

    const populated = await Appointment.findById(appointment._id)
      .populate('doctorId', 'fullName doctorProfile avatarUrl')
      .populate('serviceId', 'code name price mode');

    return res.status(201).json({
      message: 'Đặt lịch khám thành công.',
      appointment: populated,
      invoice: createdInvoice,
    });
  })
);

/**
 * PUT /api/patient/appointments/:id (Reschedule / update symptoms)
 */
router.put(
  '/appointments/:id',
  asyncHandler(async (req, res) => {
    const appointment = await Appointment.findOne({
      _id: req.params.id,
      patientId: req.user._id,
    });

    if (!appointment) {
      return res.status(404).json({ message: 'Không tìm thấy lịch hẹn.' });
    }
    if (['completed', 'cancelled'].includes(appointment.status)) {
      return res.status(400).json({ message: 'Không thể chỉnh sửa lịch hẹn đã hoàn thành hoặc đã hủy.' });
    }

    const { appointmentDate, timeSlot, mode, symptoms, scheduleId } = req.body;

    if (scheduleId && String(scheduleId) !== String(appointment.scheduleId || '')) {
      const newSchedule = await DoctorSchedule.findOne({
        _id: scheduleId,
        doctorId: appointment.doctorId,
        status: 'available',
      });
      if (!newSchedule) {
        return res.status(409).json({ message: 'Khung giờ mới không còn trống.' });
      }
      if (appointment.scheduleId) {
        await DoctorSchedule.findByIdAndUpdate(appointment.scheduleId, { status: 'available' });
      }
      newSchedule.status = 'booked';
      await newSchedule.save();

      appointment.scheduleId = newSchedule._id;
      appointment.appointmentDate = newSchedule.date;
      appointment.timeSlot = newSchedule.timeSlot;
      appointment.mode = newSchedule.mode;
    } else {
      if (appointmentDate) {
        const range = getDayRange(appointmentDate);
        if (!range) return res.status(400).json({ message: 'Ngày khám không hợp lệ.' });
        appointment.appointmentDate = range.isoDate;
      }
      if (timeSlot) appointment.timeSlot = String(timeSlot).trim();
      if (mode && ['in_person', 'video'].includes(mode)) appointment.mode = mode;
    }

    if (symptoms !== undefined) appointment.symptoms = String(symptoms).trim();

    await appointment.save();

    const populated = await Appointment.findById(appointment._id)
      .populate('doctorId', 'fullName doctorProfile avatarUrl')
      .populate('serviceId', 'code name price mode');

    return res.json({
      message: 'Cập nhật lịch hẹn thành công.',
      appointment: populated,
    });
  })
);

/**
 * DELETE /api/patient/appointments/:id (Cancel appointment)
 */
router.delete(
  '/appointments/:id',
  asyncHandler(async (req, res) => {
    const appointment = await Appointment.findOne({
      _id: req.params.id,
      patientId: req.user._id,
    });

    if (!appointment) {
      return res.status(404).json({ message: 'Không tìm thấy lịch hẹn.' });
    }
    if (appointment.status === 'completed') {
      return res.status(400).json({ message: 'Không thể hủy lịch hẹn đã hoàn thành.' });
    }

    appointment.status = 'cancelled';
    await appointment.save();

    if (appointment.scheduleId) {
      await DoctorSchedule.findByIdAndUpdate(appointment.scheduleId, { status: 'available' });
    }

    return res.json({
      message: 'Đã hủy lịch hẹn thành công.',
      appointment,
    });
  })
);

/**
 * POST /api/patient/appointments/:id/messages (UC14 - Patient sends consultation question)
 */
router.post(
  '/appointments/:id/messages',
  asyncHandler(async (req, res) => {
    const { content } = req.body;
    if (!content || !String(content).trim()) {
      return res.status(400).json({ message: 'Nội dung tin nhắn không được để trống.' });
    }

    const appointment = await Appointment.findOne({
      _id: req.params.id,
      patientId: req.user._id,
    });
    if (!appointment) {
      return res.status(404).json({ message: 'Không tìm thấy lịch hẹn.' });
    }

    appointment.consultation.messages.push({
      senderRole: 'patient',
      content: String(content).trim(),
      sentAt: new Date(),
    });
    await appointment.save();

    return res.status(201).json({
      message: 'Đã gửi nội dung tư vấn.',
      messages: appointment.consultation.messages,
    });
  })
);

/**
 * GET /api/patient/medical-records
 */
router.get(
  '/medical-records',
  asyncHandler(async (req, res) => {
    const records = await MedicalRecord.find({ patientId: req.user._id })
      .populate('doctorId', 'fullName doctorProfile.specialty')
      .populate('serviceId', 'name')
      .sort({ createdAt: -1 });

    return res.json({ records });
  })
);

/**
 * GET /api/patient/invoices (UC07)
 */
router.get(
  '/invoices',
  asyncHandler(async (req, res) => {
    const invoices = await Invoice.find({ patientId: req.user._id })
      .populate('appointmentId', 'code appointmentDate timeSlot mode')
      .sort({ createdAt: -1 });

    return res.json({ invoices });
  })
);

/**
 * GET /api/patient/invoices/:id (UC07 detail)
 */
router.get(
  '/invoices/:id',
  asyncHandler(async (req, res) => {
    const invoice = await Invoice.findOne({
      _id: req.params.id,
      patientId: req.user._id,
    }).populate('appointmentId', 'code appointmentDate timeSlot mode');

    if (!invoice) {
      return res.status(404).json({ message: 'Không tìm thấy hóa đơn.' });
    }

    return res.json({ invoice });
  })
);

/**
 * POST /api/patient/invoices/:id/pay (UC12 / 3.9)
 */
router.post(
  '/invoices/:id/pay',
  asyncHandler(async (req, res) => {
    const { paymentMethod, cardNumber, cardHolder, cardExpiry } = req.body;
    const invoice = await Invoice.findOne({
      _id: req.params.id,
      patientId: req.user._id,
    });

    if (!invoice) {
      return res.status(404).json({ message: 'Không tìm thấy hóa đơn.' });
    }
    if (invoice.status === 'paid') {
      return res.status(400).json({ message: 'Hóa đơn này đã được thanh toán.' });
    }
    if (invoice.status === 'cancelled') {
      return res.status(400).json({ message: 'Không thể thanh toán hóa đơn đã hủy.' });
    }

    const method = paymentMethod === 'cash' ? 'cash' : 'online';
    if (method === 'online' && cardNumber) {
      const digits = String(cardNumber).replace(/\s+/g, '');
      if (digits.length < 12) {
        return res.status(400).json({ message: 'Số thẻ thanh toán không hợp lệ.' });
      }
      if (!cardHolder || !cardExpiry) {
        return res.status(400).json({ message: 'Vui lòng nhập đầy đủ tên chủ thẻ và ngày hết hạn.' });
      }
    }

    const payable = Math.max(0, invoice.totalAmount - (invoice.insuranceCovered || 0));
    invoice.paymentMethod = method;
    invoice.status = 'paid';
    invoice.paidAmount = payable;
    invoice.remainingAmount = 0;
    invoice.paidAt = new Date();
    invoice.transactionCode = invoice.transactionCode || generateCode('TXN');

    const receiptInfo = await deliverInvoiceReceipt(invoice, req.user.email);

    return res.json({
      message: `Thanh toán thành công! Hóa đơn điện tử đã được gửi tới ${receiptInfo.emailSentTo}.`,
      invoice,
      receipt: receiptInfo,
    });
  })
);

/**
 * GET /api/patient/reviews
 */
router.get(
  '/reviews',
  asyncHandler(async (req, res) => {
    const reviews = await Review.find({ patientId: req.user._id })
      .populate('doctorId', 'fullName doctorProfile.specialty')
      .sort({ createdAt: -1 });

    return res.json({ reviews });
  })
);

/**
 * POST /api/patient/reviews (UC05)
 */
router.post(
  '/reviews',
  asyncHandler(async (req, res) => {
    const { doctorId, appointmentId, rating, comment } = req.body;
    if (!doctorId || !rating || !comment || !String(comment).trim()) {
      return res.status(400).json({ message: 'Vui lòng chọn bác sĩ, số sao và nhập nhận xét.' });
    }

    const numericRating = Number(rating);
    if (Number.isNaN(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ message: 'Điểm đánh giá phải từ 1 đến 5 sao.' });
    }

    const doctor = await User.findOne({ _id: doctorId, role: 'doctor', isActive: true });
    if (!doctor) {
      return res.status(404).json({ message: 'Không tìm thấy bác sĩ.' });
    }

    const review = await Review.create({
      patientId: req.user._id,
      doctorId: doctor._id,
      appointmentId: appointmentId || undefined,
      rating: numericRating,
      comment: String(comment).trim(),
      status: 'visible',
    });

    // Recalculate doctor rating summary
    const stats = await Review.aggregate([
      { $match: { doctorId: doctor._id, status: 'visible' } },
      { $group: { _id: '$doctorId', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);
    if (stats[0]) {
      doctor.doctorProfile.ratingAvg = Number(stats[0].avg.toFixed(1));
      doctor.doctorProfile.ratingCount = stats[0].count;
      await doctor.save();
    }

    const populated = await Review.findById(review._id)
      .populate('patientId', 'fullName')
      .populate('doctorId', 'fullName doctorProfile.specialty');

    return res.status(201).json({
      message: 'Cảm ơn bạn! Đánh giá đã được gửi công khai.',
      review: populated,
    });
  })
);

module.exports = router;
