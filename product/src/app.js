const path = require('path');
const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/auth.routes');
const publicRoutes = require('./routes/public.routes');
const patientRoutes = require('./routes/patient.routes');
const doctorRoutes = require('./routes/doctor.routes');
const adminRoutes = require('./routes/admin.routes');

const app = express();

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'harmony-care-api' });
});

// Business API routes
app.use('/api/auth', authRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/patient', patientRoutes);
app.use('/api/doctor', doctorRoutes);
app.use('/api/admin', adminRoutes);

// Serve static UI files from UI/ directory
const uiDir = path.join(__dirname, '..', 'UI');
app.use('/UI', express.static(uiDir));
app.use(express.static(uiDir));

app.get('/', (req, res) => {
  res.sendFile(path.join(uiDir, 'trang-tra-cuu.html'));
});

// Legacy path redirects so old links never 404
app.get('/HarmonyCareTrangChu.html', (req, res) => res.redirect('/trang-tra-cuu.html'));
app.get('/patient-portal/HarmonyCareKhachHang.html', (req, res) => res.redirect('/khach-hang-dat-lich.html'));
app.get('/doctor-portal/HarmonyCareBacSi.html', (req, res) => res.redirect('/bac-si-tu-van.html'));
app.get('/admin-portal/HarmonyCareQuanTri.html', (req, res) => res.redirect('/quan-tri-thong-ke.html'));

// 404 handler for API routes
app.use('/api', (req, res) => {
  res.status(404).json({ message: `Không tìm thấy endpoint ${req.method} ${req.originalUrl}` });
});

// Centralized error handler
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.name === 'ValidationError') {
    const details = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ message: 'Dữ liệu không hợp lệ.', details });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ message: `Giá trị không hợp lệ cho trường ${err.path}.` });
  }
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    return res.status(409).json({ message: `Giá trị của ${field} đã tồn tại.` });
  }

  console.error('Unhandled server error:', err);
  return res.status(err.status || 500).json({
    message: err.message || 'Lỗi hệ thống nội bộ.',
  });
});

module.exports = app;
