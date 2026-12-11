const express = require('express');
const {
  User,
  Service,
  DoctorSchedule,
  Appointment,
  MedicalRecord,
  Invoice,
} = require('../models');
const { verifyToken, requireRole } = require('../middlewares/auth');
const { asyncHandler, generateCode, getDayRange } = require('../utils/helpers');

const router = express.Router();

// All doctor portal endpoints require an authenticated doctor
router.use(verifyToken, requireRole('doctor'));

/**
 * GET /api/doctor/schedules (3.18)
 */
router.get(
  '/schedules',
  asyncHandler(async (req, res) => {
    const filter = { doctorId: req.user._id };
    if (req.query.status) filter.status = req.query.status;
    if (req.query.date) {
      const range = getDayRange(req.query.date);
      if (range) filter.date = { $gte: range.start, $lte: range.end };
    }

    const schedules = await DoctorSchedule.find(filter).sort({ date: 1, timeSlot: 1 });
    return res.json({ schedules });
  })
);

/**
 * POST /api/doctor/schedules (3.18 - Add schedule slot)
 */
router.post(
  '/schedules',
  asyncHandler(async (req, res) => {
    const { date, timeSlot, mode } = req.body;
    if (!date || !timeSlot || !mode) {
      return res.status(400).json({ message: 'Vui lòng nhập đầy đủ ngày khám, khung giờ và hình thức.' });
    }

    const range = getDayRange(date);
    if (!range) {
      return res.status(400).json({ message: 'Ngày khám không hợp lệ.' });
    }

    const duplicate = await DoctorSchedule.findOne({
      doctorId: req.user._id,
      date: { $gte: range.start, $lte: range.end },
      timeSlot: String(timeSlot).trim(),
      status: { $ne: 'cancelled' },
    });
    if (duplicate) {
      return res.status(409).json({ message: 'Khung giờ này đã tồn tại trong lịch của bạn.' });
    }

    const schedule = await DoctorSchedule.create({
      doctorId: req.user._id,
      date: range.isoDate,
      timeSlot: String(timeSlot).trim(),
      mode: mode === 'video' ? 'video' : 'in_person',
      status: 'available',
    });

    return res.status(201).json({
      message: 'Thêm lịch khám thành công.',
      schedule,
    });
  })
);

/**
 * PUT /api/doctor/schedules/:id (3.18 - Edit schedule slot)
 */
router.put(
  '/schedules/:id',
  asyncHandler(async (req, res) => {
    const schedule = await DoctorSchedule.findOne({
      _id: req.params.id,
      doctorId: req.user._id,
    });

    if (!schedule) {
      return res.status(404).json({ message: 'Không tìm thấy lịch khám.' });
    }

    const { date, timeSlot, mode, status } = req.body;
    if (date) {
      const range = getDayRange(date);
      if (!range) return res.status(400).json({ message: 'Ngày khám không hợp lệ.' });
      schedule.date = range.isoDate;
    }
    if (timeSlot) schedule.timeSlot = String(timeSlot).trim();
    if (mode && ['in_person', 'video'].includes(mode)) schedule.mode = mode;
    if (status && ['available', 'booked', 'cancelled'].includes(status)) schedule.status = status;

    await schedule.save();
    return res.json({
      message: 'Cập nhật lịch khám thành công.',
      schedule,
    });
  })
);

/**
 * DELETE /api/doctor/schedules/:id (3.18 - Delete schedule slot)
 */
router.delete(
  '/schedules/:id',
  asyncHandler(async (req, res) => {
    const schedule = await DoctorSchedule.findOne({
      _id: req.params.id,
      doctorId: req.user._id,
    });

    if (!schedule) {
      return res.status(404).json({ message: 'Không tìm thấy lịch khám.' });
    }
    if (schedule.status === 'booked') {
      return res.status(400).json({ message: 'Không thể xóa khung giờ đang có bệnh nhân đặt.' });
    }

    await schedule.deleteOne();
    return res.json({ message: 'Đã xóa lịch khám.' });
  })
);

/**
 * GET /api/doctor/appointments (UC16 / 3.17)
 */
router.get(
  '/appointments',
  asyncHandler(async (req, res) => {
    const filter = { doctorId: req.user._id };
    if (req.query.status) filter.status = req.query.status;
    if (req.query.date) {
      const range = getDayRange(req.query.date);
      if (range) filter.appointmentDate = { $gte: range.start, $lte: range.end };
    }

    const appointments = await Appointment.find(filter)
      .populate('patientId', 'code fullName phone email patientProfile')
      .populate('serviceId', 'code name price mode')
      .sort({ appointmentDate: 1, timeSlot: 1 });

    return res.json({ appointments });
  })
);

/**
 * PATCH /api/doctor/appointments/:id/status (Connect consultation / update status)
 */
router.patch(
  '/appointments/:id/status',
  asyncHandler(async (req, res) => {
    const { status } = req.body;
    if (!['pending', 'confirmed', 'in_consultation', 'completed', 'cancelled'].includes(status)) {
      return res.status(400).json({ message: 'Trạng thái lịch hẹn không hợp lệ.' });
    }

    const appointment = await Appointment.findOne({
      _id: req.params.id,
      doctorId: req.user._id,
    });
    if (!appointment) {
      return res.status(404).json({ message: 'Không tìm thấy lịch hẹn.' });
    }

    appointment.status = status;
    if (status === 'in_consultation' && !appointment.consultation.connectedAt) {
      appointment.consultation.connectedAt = new Date();
    }
    if (status === 'completed') {
      appointment.consultation.completedAt = new Date();
    }
    if (status === 'cancelled' && appointment.scheduleId) {
      await DoctorSchedule.findByIdAndUpdate(appointment.scheduleId, { status: 'available' });
    }

    await appointment.save();
    return res.json({
      message: 'Đã cập nhật trạng thái lịch hẹn.',
      appointment,
    });
  })
);

/**
 * POST /api/doctor/appointments/:id/messages (UC14 / 3.17)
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
      doctorId: req.user._id,
    });
    if (!appointment) {
      return res.status(404).json({ message: 'Không tìm thấy lịch hẹn.' });
    }

    if (appointment.status === 'pending' || appointment.status === 'confirmed') {
      appointment.status = 'in_consultation';
      appointment.consultation.connectedAt = appointment.consultation.connectedAt || new Date();
    }

    appointment.consultation.messages.push({
      senderRole: 'doctor',
      content: String(content).trim(),
      sentAt: new Date(),
    });
    await appointment.save();

    return res.status(201).json({
      message: 'Đã gửi phản hồi tư vấn.',
      messages: appointment.consultation.messages,
    });
  })
);

/**
 * GET /api/doctor/medical-records (UC15 / 3.16)
 * Supports ?q=... search by patient name or recordCode.
 */
router.get(
  '/medical-records',
  asyncHandler(async (req, res) => {
    const { q, patientId } = req.query;
    const filter = {};
    if (patientId) filter.patientId = patientId;

    let records = await MedicalRecord.find(filter)
      .populate('patientId', 'code fullName phone email patientProfile')
      .populate('doctorId', 'fullName doctorProfile.specialty')
      .populate('serviceId', 'name')
      .sort({ notifiedAt: -1, createdAt: -1 });

    if (q && q.trim()) {
      const keyword = q.trim().toLowerCase();
      records = records.filter(
        (r) =>
          r.recordCode.toLowerCase().includes(keyword) ||
          (r.patientId?.fullName || '').toLowerCase().includes(keyword) ||
          r.diagnosis.toLowerCase().includes(keyword)
      );
    }

    return res.json({ records });
  })
);

/**
 * POST /api/doctor/medical-records (Save consultation result into EHR)
 */
router.post(
  '/medical-records',
  asyncHandler(async (req, res) => {
    const { patientId, appointmentId, serviceId, diagnosis, clinicalNotes } = req.body;
    if (!patientId || !diagnosis) {
      return res.status(400).json({ message: 'Vui lòng chọn bệnh nhân và nhập chẩn đoán.' });
    }

    const patient = await User.findOne({ _id: patientId, role: 'patient' });
    if (!patient) {
      return res.status(404).json({ message: 'Không tìm thấy bệnh nhân.' });
    }

    const record = await MedicalRecord.create({
      recordCode: generateCode('BA'),
      patientId: patient._id,
      doctorId: req.user._id,
      appointmentId: appointmentId || undefined,
      serviceId: serviceId || undefined,
      diagnosis: String(diagnosis).trim(),
      clinicalNotes: clinicalNotes ? String(clinicalNotes).trim() : '',
      notifiedAt: new Date(),
    });

    if (appointmentId) {
      await Appointment.findOneAndUpdate(
        { _id: appointmentId, doctorId: req.user._id },
        {
          status: 'completed',
          'consultation.completedAt': new Date(),
        }
      );
    }

    const populated = await MedicalRecord.findById(record._id)
      .populate('patientId', 'code fullName phone email')
      .populate('doctorId', 'fullName doctorProfile.specialty');

    return res.status(201).json({
      message: 'Đã lưu kết quả tư vấn vào hồ sơ bệnh án của khách hàng.',
      record: populated,
    });
  })
);

/**
 * PUT /api/doctor/medical-records/:id
 */
router.put(
  '/medical-records/:id',
  asyncHandler(async (req, res) => {
    const record = await MedicalRecord.findOne({
      _id: req.params.id,
      doctorId: req.user._id,
    });
    if (!record) {
      return res.status(404).json({ message: 'Không tìm thấy hồ sơ bệnh án.' });
    }

    const { diagnosis, clinicalNotes } = req.body;
    if (diagnosis !== undefined) record.diagnosis = String(diagnosis).trim();
    if (clinicalNotes !== undefined) record.clinicalNotes = String(clinicalNotes).trim();
    record.notifiedAt = new Date();

    await record.save();
    return res.json({
      message: 'Cập nhật hồ sơ bệnh án thành công.',
      record,
    });
  })
);

/**
 * POST /api/doctor/invoices (Create invoice for patient consultation/service)
 */
router.post(
  '/invoices',
  asyncHandler(async (req, res) => {
    const { patientId, appointmentId, serviceId, items, insuranceCovered = 0, paymentMethod = 'online' } =
      req.body;

    if (!patientId) {
      return res.status(400).json({ message: 'Vui lòng chọn bệnh nhân.' });
    }

    let invoiceItems = Array.isArray(items) ? items : [];
    if (invoiceItems.length === 0 && serviceId) {
      const svc = await Service.findById(serviceId);
      if (!svc) return res.status(404).json({ message: 'Không tìm thấy dịch vụ.' });
      invoiceItems = [
        {
          serviceId: svc._id,
          serviceName: svc.name,
          quantity: 1,
          unitPrice: svc.price,
          surcharge: 0,
          lineTotal: svc.price,
        },
      ];
    }

    if (invoiceItems.length === 0) {
      return res.status(400).json({ message: 'Hóa đơn phải có ít nhất 1 dịch vụ.' });
    }

    const normalizedItems = invoiceItems.map((item) => {
      const quantity = Number(item.quantity || 1);
      const unitPrice = Number(item.unitPrice || 0);
      const surcharge = Number(item.surcharge || 0);
      return {
        serviceId: item.serviceId || undefined,
        serviceName: item.serviceName,
        quantity,
        unitPrice,
        surcharge,
        lineTotal: quantity * unitPrice + surcharge,
      };
    });

    const totalAmount = normalizedItems.reduce((sum, i) => sum + i.lineTotal, 0);
    const bhtt = Number(insuranceCovered || 0);
    const remainingAmount = Math.max(0, totalAmount - bhtt);

    const invoice = await Invoice.create({
      invoiceCode: generateCode('HD'),
      patientId,
      appointmentId: appointmentId || undefined,
      staffId: req.user._id,
      items: normalizedItems,
      totalAmount,
      insuranceCovered: bhtt,
      paidAmount: 0,
      remainingAmount,
      paymentMethod: paymentMethod === 'cash' ? 'cash' : 'online',
      status: 'pending',
    });

    return res.status(201).json({
      message: 'Đã lập hóa đơn cho bệnh nhân.',
      invoice,
    });
  })
);

module.exports = router;
