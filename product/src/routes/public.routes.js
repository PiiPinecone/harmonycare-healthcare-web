const express = require('express');
const { Category, Disease, Service, User, DoctorSchedule, Review } = require('../models');
const { asyncHandler, getDayRange } = require('../utils/helpers');

const router = express.Router();

/**
 * GET /api/public/overview
 * Public summary metrics for trang-tra-cuu.html hero & trust strip.
 */
router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const [onlineDoctorsCount, categoriesCount, reviewStats, featuredDoctor] = await Promise.all([
      User.countDocuments({ role: 'doctor', isActive: true, 'doctorProfile.isOnline': true }),
      Category.countDocuments({ isActive: true }),
      Review.aggregate([
        { $match: { status: 'visible' } },
        { $group: { _id: null, avgRating: { $avg: '$rating' }, totalReviews: { $sum: 1 } } },
      ]),
      User.findOne({ role: 'doctor', isActive: true })
        .select('-passwordHash')
        .sort({ 'doctorProfile.ratingAvg': -1 }),
    ]);

    const avgRating = reviewStats[0]?.avgRating ? Number(reviewStats[0].avgRating.toFixed(1)) : 4.9;
    const totalReviews = reviewStats[0]?.totalReviews || 0;

    return res.json({
      onlineDoctorsCount,
      categoriesCount,
      avgRating,
      totalReviews,
      featuredDoctor,
    });
  })
);

/**
 * GET /api/public/categories
 */
router.get(
  '/categories',
  asyncHandler(async (req, res) => {
    const categories = await Category.find({ isActive: true }).sort({ code: 1 });
    return res.json({ categories });
  })
);

/**
 * GET /api/public/diseases (UC03, 3.15)
 * Supports ?q=...&specialty=...&categoryId=...
 */
router.get(
  '/diseases',
  asyncHandler(async (req, res) => {
    const { q, specialty, categoryId } = req.query;
    const filter = {};

    if (specialty && specialty !== 'Tất cả') {
      filter.specialtyName = specialty;
    }
    if (categoryId) {
      filter.categoryId = categoryId;
    }

    let diseases = await Disease.find(filter)
      .populate('categoryId', 'code name slug')
      .populate('leadDoctorId', 'fullName doctorProfile avatarUrl')
      .sort({ code: 1 });

    if (q && q.trim()) {
      const keyword = q.trim().toLowerCase();
      diseases = diseases.filter((d) => {
        const docName = d.leadDoctorId?.fullName?.toLowerCase() || '';
        const signs = (d.commonSigns || []).join(' ').toLowerCase();
        return (
          d.title.toLowerCase().includes(keyword) ||
          d.description.toLowerCase().includes(keyword) ||
          d.specialtyName.toLowerCase().includes(keyword) ||
          docName.includes(keyword) ||
          signs.includes(keyword)
        );
      });
    }

    return res.json({ diseases });
  })
);

/**
 * GET /api/public/services (UC04, 3.6)
 */
router.get(
  '/services',
  asyncHandler(async (req, res) => {
    const { categoryId, featured, mode } = req.query;
    const filter = { isActive: true };
    if (categoryId) filter.categoryId = categoryId;
    if (featured === 'true') filter.isFeatured = true;
    if (mode && ['in_person', 'video', 'both'].includes(mode)) filter.mode = mode;

    const services = await Service.find(filter)
      .populate('categoryId', 'code name slug')
      .sort({ isFeatured: -1, code: 1 });

    return res.json({ services });
  })
);

/**
 * GET /api/public/doctors
 */
router.get(
  '/doctors',
  asyncHandler(async (req, res) => {
    const { specialty, q } = req.query;
    const filter = { role: 'doctor', isActive: true };

    if (specialty && specialty !== 'Tất cả') {
      filter['doctorProfile.specialty'] = specialty;
    }

    let doctors = await User.find(filter)
      .select('-passwordHash')
      .sort({ 'doctorProfile.ratingAvg': -1, fullName: 1 });

    if (q && q.trim()) {
      const keyword = q.trim().toLowerCase();
      doctors = doctors.filter(
        (d) =>
          d.fullName.toLowerCase().includes(keyword) ||
          (d.doctorProfile?.specialty || '').toLowerCase().includes(keyword)
      );
    }

    return res.json({ doctors });
  })
);

/**
 * GET /api/public/doctors/:id/schedules
 * Query available slots for a doctor on a given date/mode.
 */
router.get(
  '/doctors/:id/schedules',
  asyncHandler(async (req, res) => {
    const { date, mode, status } = req.query;
    const filter = {
      doctorId: req.params.id,
      status: status || 'available',
    };

    if (mode && ['in_person', 'video'].includes(mode)) {
      filter.mode = mode;
    }

    if (date) {
      const range = getDayRange(date);
      if (range) {
        filter.date = { $gte: range.start, $lte: range.end };
      }
    }

    const schedules = await DoctorSchedule.find(filter).sort({ date: 1, timeSlot: 1 });
    return res.json({ schedules });
  })
);

/**
 * GET /api/public/reviews (UC05)
 */
router.get(
  '/reviews',
  asyncHandler(async (req, res) => {
    const filter = { status: 'visible' };
    if (req.query.doctorId) {
      filter.doctorId = req.query.doctorId;
    }

    const reviews = await Review.find(filter)
      .populate('patientId', 'fullName')
      .populate('doctorId', 'fullName doctorProfile.specialty')
      .sort({ createdAt: -1 });

    return res.json({ reviews });
  })
);

module.exports = router;
