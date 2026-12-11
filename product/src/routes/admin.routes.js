const express = require('express');
const bcrypt = require('bcryptjs');
const {
  User,
  Category,
  Disease,
  Service,
  Appointment,
  Invoice,
  Review,
} = require('../models');
const { verifyToken, requireRole } = require('../middlewares/auth');
const {
  asyncHandler,
  generateCode,
  toSlug,
  deliverInvoiceReceipt,
  sanitizeUser,
} = require('../utils/helpers');

const router = express.Router();

// All admin endpoints require an authenticated admin
router.use(verifyToken, requireRole('admin'));

/**
 * Recalculate doctor's ratingAvg & ratingCount from visible reviews.
 */
async function syncDoctorRating(doctorId) {
  const stats = await Review.aggregate([
    { $match: { doctorId, status: 'visible' } },
    { $group: { _id: '$doctorId', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await User.findByIdAndUpdate(doctorId, {
    'doctorProfile.ratingAvg': stats[0] ? Number(stats[0].avg.toFixed(1)) : 0,
    'doctorProfile.ratingCount': stats[0] ? stats[0].count : 0,
  });
}

/**
 * GET /api/admin/stats (UC09)
 * Overview KPIs, time-series breakdown, top doctors, most popular service, invoices summary.
 */
router.get(
  '/stats',
  asyncHandler(async (req, res) => {
    const { from, to } = req.query;
    const dateFilter = {};
    if (from || to) {
      dateFilter.$gte = from ? new Date(`${from}T00:00:00.000Z`) : new Date('2000-01-01T00:00:00.000Z');
      dateFilter.$lte = to ? new Date(`${to}T23:59:59.999Z`) : new Date('2100-12-31T23:59:59.999Z');
    }

    const invoiceMatch = { status: 'paid' };
    if (from || to) invoiceMatch.paidAt = dateFilter;

    const apptMatch = { status: { $ne: 'cancelled' } };
    if (from || to) apptMatch.appointmentDate = dateFilter;

    const [
      revenueAgg,
      totalAppointments,
      videoCount,
      inPersonCount,
      topServiceAgg,
      topDoctorsAgg,
      weeklySeriesAgg,
      recentInvoices,
    ] = await Promise.all([
      Invoice.aggregate([
        { $match: invoiceMatch },
        { $group: { _id: null, totalRevenue: { $sum: '$paidAmount' }, paidCount: { $sum: 1 } } },
      ]),
      Appointment.countDocuments(apptMatch),
      Appointment.countDocuments({ ...apptMatch, mode: 'video' }),
      Appointment.countDocuments({ ...apptMatch, mode: 'in_person' }),
      Appointment.aggregate([
        { $match: { ...apptMatch, serviceId: { $ne: null } } },
        { $group: { _id: '$serviceId', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 1 },
        {
          $lookup: {
            from: 'services',
            localField: '_id',
            foreignField: '_id',
            as: 'service',
          },
        },
        { $unwind: { path: '$service', preserveNullAndEmptyArrays: true } },
      ]),
      Appointment.aggregate([
        { $match: apptMatch },
        { $group: { _id: '$doctorId', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
        {
          $lookup: {
            from: 'users',
            localField: '_id',
            foreignField: '_id',
            as: 'doctor',
          },
        },
        { $unwind: '$doctor' },
        {
          $project: {
            _id: 1,
            count: 1,
            fullName: '$doctor.fullName',
            specialty: '$doctor.doctorProfile.specialty',
          },
        },
      ]),
      Appointment.aggregate([
        { $match: apptMatch },
        {
          $group: {
            _id: {
              $dateToString: { format: '%Y-%m-%d', date: '$appointmentDate' },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Invoice.find({})
        .populate('patientId', 'fullName email')
        .sort({ createdAt: -1 })
        .limit(10),
    ]);

    const totalRevenue = revenueAgg[0]?.totalRevenue || 0;
    const paidInvoicesCount = revenueAgg[0]?.paidCount || 0;
    const topService = topServiceAgg[0]
      ? {
          name: topServiceAgg[0].service?.name || 'Khám chuyên khoa',
          count: topServiceAgg[0].count,
          sharePercent:
            totalAppointments > 0
              ? Math.round((topServiceAgg[0].count / totalAppointments) * 100)
              : 0,
        }
      : null;

    return res.json({
      totalRevenue,
      paidInvoicesCount,
      totalAppointments,
      videoCount,
      inPersonCount,
      topService,
      topDoctors: topDoctorsAgg,
      timeSeries: weeklySeriesAgg.map((row) => ({ label: row._id, count: row.count })),
      recentInvoices,
    });
  })
);

/* ==================== USERS (UC10) ==================== */

router.get(
  '/users',
  asyncHandler(async (req, res) => {
    const { role, q } = req.query;
    const filter = {};
    if (role && ['patient', 'doctor', 'admin'].includes(role)) {
      filter.role = role;
    }

    let users = await User.find(filter).select('-passwordHash').sort({ createdAt: -1 });
    if (q && q.trim()) {
      const kw = q.trim().toLowerCase();
      users = users.filter(
        (u) =>
          u.fullName.toLowerCase().includes(kw) ||
          u.email.toLowerCase().includes(kw) ||
          u.username.toLowerCase().includes(kw) ||
          u.code.toLowerCase().includes(kw)
      );
    }

    return res.json({ users });
  })
);

router.post(
  '/users',
  asyncHandler(async (req, res) => {
    const { fullName, email, username, password, phone, address, role, doctorProfile, patientProfile } =
      req.body;

    if (!fullName || !email) {
      return res.status(400).json({ message: 'Vui lòng nhập họ tên và email.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const finalUsername = (username && username.trim()) || normalizedEmail.split('@')[0];

    const exists = await User.findOne({
      $or: [{ email: normalizedEmail }, { username: finalUsername }],
    });
    if (exists) {
      return res.status(409).json({ message: 'Email hoặc username đã tồn tại.' });
    }

    const userRole = ['patient', 'doctor', 'admin'].includes(role) ? role : 'patient';
    const prefix = userRole === 'doctor' ? 'BS' : userRole === 'admin' ? 'AD' : 'BN';
    const count = await User.countDocuments({ role: userRole });
    const code = `${prefix}-${String(count + 1).padStart(3, '0')}`;
    const passwordHash = await bcrypt.hash(password || '123456', 10);

    const payload = {
      code,
      username: finalUsername,
      email: normalizedEmail,
      passwordHash,
      role: userRole,
      fullName: String(fullName).trim(),
      phone: phone ? String(phone).trim() : '',
      address: address ? String(address).trim() : '',
    };

    if (userRole === 'doctor') {
      payload.doctorProfile = doctorProfile || { specialty: 'Đa khoa', degree: 'Bác sĩ' };
    } else if (userRole === 'patient') {
      payload.patientProfile = patientProfile || { gender: 'Khác', subjectType: 'Dịch vụ' };
    }

    const user = await User.create(payload);
    return res.status(201).json({
      message: 'Thêm tài khoản thành công.',
      user: sanitizeUser(user),
    });
  })
);

router.put(
  '/users/:id',
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'Không tìm thấy tài khoản.' });
    }

    const { fullName, email, phone, address, role, isActive, password, doctorProfile, patientProfile } =
      req.body;

    if (email && email.trim().toLowerCase() !== user.email) {
      const taken = await User.findOne({ email: email.trim().toLowerCase(), _id: { $ne: user._id } });
      if (taken) return res.status(409).json({ message: 'Email đã được sử dụng.' });
      user.email = email.trim().toLowerCase();
    }

    if (fullName !== undefined) user.fullName = String(fullName).trim();
    if (phone !== undefined) user.phone = String(phone).trim();
    if (address !== undefined) user.address = String(address).trim();
    if (role && ['patient', 'doctor', 'admin'].includes(role)) user.role = role;
    if (isActive !== undefined) user.isActive = Boolean(isActive);
    if (password && String(password).length >= 6) {
      user.passwordHash = await bcrypt.hash(String(password), 10);
    }
    if (doctorProfile && user.role === 'doctor') {
      user.doctorProfile = { ...(user.doctorProfile?.toObject() || {}), ...doctorProfile };
    }
    if (patientProfile && user.role === 'patient') {
      user.patientProfile = { ...(user.patientProfile?.toObject() || {}), ...patientProfile };
    }

    await user.save();
    return res.json({
      message: 'Cập nhật tài khoản thành công.',
      user: sanitizeUser(user),
    });
  })
);

router.delete(
  '/users/:id',
  asyncHandler(async (req, res) => {
    if (String(req.params.id) === String(req.user._id)) {
      return res.status(400).json({ message: 'Không thể xóa tài khoản quản trị đang đăng nhập.' });
    }
    const deleted = await User.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: 'Không tìm thấy tài khoản.' });
    }
    return res.json({ message: 'Đã xóa tài khoản.' });
  })
);

/* ==================== CATEGORIES (UC12 / 3.13) ==================== */

router.get(
  '/categories',
  asyncHandler(async (req, res) => {
    const { q } = req.query;
    let categories = await Category.find({}).sort({ code: 1 }).lean();

    const [serviceCounts, diseaseCounts] = await Promise.all([
      Service.aggregate([{ $group: { _id: '$categoryId', count: { $sum: 1 } } }]),
      Disease.aggregate([{ $group: { _id: '$categoryId', count: { $sum: 1 } } }]),
    ]);

    const svcMap = new Map(serviceCounts.map((s) => [String(s._id), s.count]));
    const disMap = new Map(diseaseCounts.map((d) => [String(d._id), d.count]));

    categories = categories.map((cat) => {
      const servicesCount = svcMap.get(String(cat._id)) || 0;
      const diseasesCount = disMap.get(String(cat._id)) || 0;
      return {
        ...cat,
        servicesCount,
        diseasesCount,
        totalItems: servicesCount + diseasesCount,
      };
    });

    if (q && q.trim()) {
      const kw = q.trim().toLowerCase();
      categories = categories.filter(
        (c) => c.name.toLowerCase().includes(kw) || c.code.toLowerCase().includes(kw)
      );
    }

    return res.json({ categories });
  })
);

router.post(
  '/categories',
  asyncHandler(async (req, res) => {
    const { name, code, description, icon } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Vui lòng nhập tên danh mục.' });
    }

    const count = await Category.countDocuments({});
    const finalCode = (code && code.trim()) || `DM-${String(count + 1).padStart(2, '0')}`;
    const slug = toSlug(name) || `danh-muc-${Date.now()}`;

    const category = await Category.create({
      code: finalCode,
      name: String(name).trim(),
      slug,
      description: description ? String(description).trim() : '',
      icon: icon || 'medical_services',
    });

    return res.status(201).json({
      message: 'Thêm danh mục thành công.',
      category,
    });
  })
);

router.put(
  '/categories/:id',
  asyncHandler(async (req, res) => {
    const category = await Category.findById(req.params.id);
    if (!category) {
      return res.status(404).json({ message: 'Không tìm thấy danh mục.' });
    }

    const { name, description, icon, isActive } = req.body;
    if (name !== undefined) {
      category.name = String(name).trim();
      category.slug = toSlug(name) || category.slug;
    }
    if (description !== undefined) category.description = String(description).trim();
    if (icon !== undefined) category.icon = icon;
    if (isActive !== undefined) category.isActive = Boolean(isActive);

    await category.save();
    return res.json({
      message: 'Cập nhật danh mục thành công.',
      category,
    });
  })
);

router.delete(
  '/categories/:id',
  asyncHandler(async (req, res) => {
    const deleted = await Category.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: 'Không tìm thấy danh mục.' });
    }
    return res.json({ message: 'Đã xóa danh mục.' });
  })
);

/* ==================== DISEASES ==================== */

router.get(
  '/diseases',
  asyncHandler(async (req, res) => {
    const filter = req.query.categoryId ? { categoryId: req.query.categoryId } : {};
    const diseases = await Disease.find(filter)
      .populate('categoryId', 'code name')
      .populate('leadDoctorId', 'fullName')
      .sort({ code: 1 });
    return res.json({ diseases });
  })
);

router.post(
  '/diseases',
  asyncHandler(async (req, res) => {
    const { code, title, categoryId, specialtyName, icon, symptomCountLabel, description, commonSigns, leadDoctorId } =
      req.body;
    if (!title || !categoryId || !specialtyName || !description) {
      return res.status(400).json({ message: 'Vui lòng nhập đầy đủ thông tin bệnh lý.' });
    }

    const disease = await Disease.create({
      code: (code && code.trim()) || toSlug(title) || `benh-${Date.now()}`,
      title: String(title).trim(),
      categoryId,
      specialtyName: String(specialtyName).trim(),
      icon: icon || 'medical_services',
      symptomCountLabel: symptomCountLabel || '',
      description: String(description).trim(),
      commonSigns: Array.isArray(commonSigns) ? commonSigns : [],
      leadDoctorId: leadDoctorId || undefined,
    });

    return res.status(201).json({ message: 'Thêm bệnh lý thành công.', disease });
  })
);

router.put(
  '/diseases/:id',
  asyncHandler(async (req, res) => {
    const disease = await Disease.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!disease) return res.status(404).json({ message: 'Không tìm thấy bệnh lý.' });
    return res.json({ message: 'Cập nhật bệnh lý thành công.', disease });
  })
);

router.delete(
  '/diseases/:id',
  asyncHandler(async (req, res) => {
    const deleted = await Disease.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Không tìm thấy bệnh lý.' });
    return res.json({ message: 'Đã xóa bệnh lý.' });
  })
);

/* ==================== SERVICES ==================== */

router.get(
  '/services',
  asyncHandler(async (req, res) => {
    const filter = req.query.categoryId ? { categoryId: req.query.categoryId } : {};
    const services = await Service.find(filter)
      .populate('categoryId', 'code name')
      .sort({ code: 1 });
    return res.json({ services });
  })
);

router.post(
  '/services',
  asyncHandler(async (req, res) => {
    const { code, categoryId, name, price, discountPercent, unit, durationMinutes, mode, description, note, isFeatured } =
      req.body;
    if (!categoryId || !name || price === undefined) {
      return res.status(400).json({ message: 'Vui lòng nhập danh mục, tên dịch vụ và giá.' });
    }

    const count = await Service.countDocuments({});
    const service = await Service.create({
      code: (code && code.trim()) || `DV-${String(count + 1).padStart(2, '0')}`,
      categoryId,
      name: String(name).trim(),
      price: Number(price),
      discountPercent: Number(discountPercent || 0),
      unit: unit || 'Gói',
      durationMinutes: Number(durationMinutes || 30),
      mode: mode || 'both',
      description: description || '',
      note: note || '',
      isFeatured: Boolean(isFeatured),
    });

    return res.status(201).json({ message: 'Thêm dịch vụ thành công.', service });
  })
);

router.put(
  '/services/:id',
  asyncHandler(async (req, res) => {
    const service = await Service.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!service) return res.status(404).json({ message: 'Không tìm thấy dịch vụ.' });
    return res.json({ message: 'Cập nhật dịch vụ thành công.', service });
  })
);

router.delete(
  '/services/:id',
  asyncHandler(async (req, res) => {
    const deleted = await Service.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Không tìm thấy dịch vụ.' });
    return res.json({ message: 'Đã xóa dịch vụ.' });
  })
);

/* ==================== INVOICES (UC12) ==================== */

router.get(
  '/invoices',
  asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.status && ['pending', 'paid', 'cancelled'].includes(req.query.status)) {
      filter.status = req.query.status;
    }

    const invoices = await Invoice.find(filter)
      .populate('patientId', 'code fullName email phone')
      .populate('appointmentId', 'code appointmentDate timeSlot')
      .sort({ createdAt: -1 });

    return res.json({ invoices });
  })
);

router.post(
  '/invoices',
  asyncHandler(async (req, res) => {
    const { patientId, items, insuranceCovered = 0, paymentMethod = 'online' } = req.body;
    if (!patientId || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Vui lòng chọn bệnh nhân và danh sách dịch vụ.' });
    }

    const normalizedItems = items.map((item) => {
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
      staffId: req.user._id,
      items: normalizedItems,
      totalAmount,
      insuranceCovered: bhtt,
      paidAmount: 0,
      remainingAmount,
      paymentMethod: paymentMethod === 'cash' ? 'cash' : 'online',
      status: 'pending',
    });

    return res.status(201).json({ message: 'Tạo hóa đơn thành công.', invoice });
  })
);

router.patch(
  '/invoices/:id/status',
  asyncHandler(async (req, res) => {
    const { status } = req.body;
    if (!['pending', 'paid', 'cancelled'].includes(status)) {
      return res.status(400).json({ message: 'Trạng thái hóa đơn không hợp lệ.' });
    }

    const invoice = await Invoice.findById(req.params.id).populate('patientId', 'email');
    if (!invoice) return res.status(404).json({ message: 'Không tìm thấy hóa đơn.' });

    invoice.status = status;
    if (status === 'paid') {
      const payable = Math.max(0, invoice.totalAmount - (invoice.insuranceCovered || 0));
      invoice.paidAmount = payable;
      invoice.remainingAmount = 0;
      invoice.paidAt = invoice.paidAt || new Date();
      invoice.transactionCode = invoice.transactionCode || generateCode('TXN');
    }

    await invoice.save();
    return res.json({ message: 'Đã cập nhật trạng thái hóa đơn.', invoice });
  })
);

router.post(
  '/invoices/:id/send-receipt',
  asyncHandler(async (req, res) => {
    const invoice = await Invoice.findById(req.params.id).populate('patientId', 'email');
    if (!invoice) return res.status(404).json({ message: 'Không tìm thấy hóa đơn.' });

    const recipient = req.body.email || invoice.emailSentTo || invoice.patientId?.email;
    if (!recipient) {
      return res.status(400).json({ message: 'Không có địa chỉ email nhận hóa đơn.' });
    }

    const receipt = await deliverInvoiceReceipt(invoice, recipient);
    return res.json({
      message: `Đã xuất và gửi biên lai điện tử tới ${receipt.emailSentTo}.`,
      invoice,
      receipt,
    });
  })
);

/* ==================== REVIEWS (UC11) ==================== */

router.get(
  '/reviews',
  asyncHandler(async (req, res) => {
    const reviews = await Review.find({})
      .populate('patientId', 'fullName email')
      .populate('doctorId', 'fullName doctorProfile.specialty')
      .sort({ createdAt: -1 });
    return res.json({ reviews });
  })
);

router.patch(
  '/reviews/:id',
  asyncHandler(async (req, res) => {
    const { status } = req.body;
    if (!['visible', 'hidden'].includes(status)) {
      return res.status(400).json({ message: 'Trạng thái đánh giá không hợp lệ.' });
    }
    const review = await Review.findByIdAndUpdate(req.params.id, { status }, { new: true });
    if (!review) return res.status(404).json({ message: 'Không tìm thấy đánh giá.' });

    await syncDoctorRating(review.doctorId);
    return res.json({ message: 'Đã cập nhật trạng thái đánh giá.', review });
  })
);

router.delete(
  '/reviews/:id',
  asyncHandler(async (req, res) => {
    const review = await Review.findByIdAndDelete(req.params.id);
    if (!review) return res.status(404).json({ message: 'Không tìm thấy đánh giá.' });

    await syncDoctorRating(review.doctorId);
    return res.json({ message: 'Đã xóa đánh giá.' });
  })
);

module.exports = router;
