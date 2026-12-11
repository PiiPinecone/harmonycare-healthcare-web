const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const {
  User,
  Category,
  Disease,
  Service,
  DoctorSchedule,
  Appointment,
  MedicalRecord,
  Invoice,
  Review,
} = require('../models');

async function seed() {
  await connectDB();
  console.log(`Connected to MongoDB database: ${mongoose.connection.name}`);

  // Clean existing collections for idempotent seeding
  await Promise.all([
    User.deleteMany({}),
    Category.deleteMany({}),
    Disease.deleteMany({}),
    Service.deleteMany({}),
    DoctorSchedule.deleteMany({}),
    Appointment.deleteMany({}),
    MedicalRecord.deleteMany({}),
    Invoice.deleteMany({}),
    Review.deleteMany({}),
  ]);

  const demoPasswordHash = await bcrypt.hash('123456', 10);

  // 1. Users (Admin, Doctors, Patients)
  const [admin, docTuan, docHuong, docNam, patLanAnh, patHung, patMai] = await User.insertMany([
    {
      code: 'AD-001',
      username: 'admin_harmony',
      email: 'admin@harmonycare.vn',
      passwordHash: demoPasswordHash,
      role: 'admin',
      fullName: 'Quản trị viên Harmony Care',
      phone: '1900 6868',
      address: 'Tòa nhà Harmony Care, Quận 1, TP.HCM',
    },
    {
      code: 'BS-001',
      username: 'bs_minhtuan',
      email: 'bs.tuan@harmonycare.vn',
      passwordHash: demoPasswordHash,
      role: 'doctor',
      fullName: 'BS. CKII Nguyễn Minh Tuấn',
      phone: '0903 111 222',
      address: 'Phòng khám Harmony Care - Cơ sở 1',
      avatarUrl: '',
      doctorProfile: {
        degree: 'CKII',
        specialty: 'Tim mạch',
        position: 'Trưởng khoa Tim mạch',
        clinicName: 'Phòng khám Harmony Care - Cơ sở 1',
        experienceYears: 14,
        isOnline: true,
        ratingAvg: 4.9,
        ratingCount: 128,
      },
    },
    {
      code: 'BS-002',
      username: 'bs_thuhuong',
      email: 'bs.huong@harmonycare.vn',
      passwordHash: demoPasswordHash,
      role: 'doctor',
      fullName: 'BS. Trần Thu Hương',
      phone: '0903 333 444',
      address: 'Phòng khám Harmony Care - Cơ sở 1',
      avatarUrl: '',
      doctorProfile: {
        degree: 'ThS.BS',
        specialty: 'Hô hấp',
        position: 'Bác sĩ chuyên khoa Nhi & Hô hấp',
        clinicName: 'Phòng khám Harmony Care - Cơ sở 1',
        experienceYears: 10,
        isOnline: true,
        ratingAvg: 4.8,
        ratingCount: 96,
      },
    },
    {
      code: 'BS-003',
      username: 'bs_hoangnam',
      email: 'bs.nam@harmonycare.vn',
      passwordHash: demoPasswordHash,
      role: 'doctor',
      fullName: 'BS. Lê Hoàng Nam',
      phone: '0903 555 666',
      address: 'Phòng khám Harmony Care - Cơ sở 2',
      avatarUrl: '',
      doctorProfile: {
        degree: 'BS.CKI',
        specialty: 'Thần kinh',
        position: 'Bác sĩ chuyên khoa Thần kinh',
        clinicName: 'Phòng khám Harmony Care - Cơ sở 2',
        experienceYears: 11,
        isOnline: true,
        ratingAvg: 4.9,
        ratingCount: 84,
      },
    },
    {
      code: 'BN-001',
      username: 'lananh_tran',
      email: 'lananh.tran@gmail.com',
      passwordHash: demoPasswordHash,
      role: 'patient',
      fullName: 'Trần Thị Lan Anh',
      phone: '0912 345 678',
      address: '128 Nguyễn Thị Minh Khai, Quận 3, TP.HCM',
      patientProfile: {
        gender: 'Nữ',
        dateOfBirth: new Date('1994-05-18'),
        subjectType: 'Dịch vụ',
      },
    },
    {
      code: 'BN-002',
      username: 'hung_nguyen',
      email: 'hung.nguyen@gmail.com',
      passwordHash: demoPasswordHash,
      role: 'patient',
      fullName: 'Nguyễn Văn Hùng',
      phone: '0918 765 432',
      address: '45 Lê Lợi, Quận 1, TP.HCM',
      patientProfile: {
        gender: 'Nam',
        dateOfBirth: new Date('1986-11-02'),
        subjectType: 'BHYT',
      },
    },
    {
      code: 'BN-003',
      username: 'mai_le',
      email: 'mai.le@gmail.com',
      passwordHash: demoPasswordHash,
      role: 'patient',
      fullName: 'Lê Thị Mai',
      phone: '0938 222 888',
      address: '72 Hai Bà Trưng, Quận 1, TP.HCM',
      patientProfile: {
        gender: 'Nữ',
        dateOfBirth: new Date('1979-03-25'),
        subjectType: 'BHYT',
      },
    },
  ]);

  // 2. Categories
  const [catTimMach, catThanKinh, catHoHap, catTieuHoa] = await Category.insertMany([
    {
      code: 'DM-01',
      name: 'Tim mạch & Huyết áp',
      slug: 'tim-mach-huyet-ap',
      description: 'Khám sàng lọc, theo dõi huyết áp, điện tâm đồ và siêu âm tim.',
      icon: 'cardiology',
    },
    {
      code: 'DM-02',
      name: 'Thần kinh & Tiền đình',
      slug: 'than-kinh-tien-dinh',
      description: 'Tư vấn đau đầu, rối loạn tiền đình, mất ngủ và căng thẳng thần kinh.',
      icon: 'neurology',
    },
    {
      code: 'DM-03',
      name: 'Nhi & Hô hấp',
      slug: 'nhi-ho-hap',
      description: 'Sàng lọc sốt, ho kéo dài, viêm đường hô hấp trên và dưới.',
      icon: 'pulmonology',
    },
    {
      code: 'DM-04',
      name: 'Tiêu hóa & Nội tổng quát',
      slug: 'tieu-hoa-noi-tong-quat',
      description: 'Khám tổng quát định kỳ, bệnh lý dạ dày, trào ngược và chuyển hóa.',
      icon: 'gastroenterology',
    },
  ]);

  // 3. Diseases / Symptoms (UC03, 3.15)
  await Disease.insertMany([
    {
      code: 'dau-dau',
      title: 'Đau đầu & Rối loạn tiền đình',
      categoryId: catThanKinh._id,
      specialtyName: 'Thần kinh',
      icon: 'neurology',
      symptomCountLabel: '12 triệu chứng',
      description:
        'Cơn đau âm ỉ vùng trán hoặc thái dương, thường đi kèm cảm giác hoa mắt khi thay đổi tư thế đột ngột.',
      commonSigns: [
        'Đau nhức vùng thái dương kéo dài',
        'Chóng mặt, mất thăng bằng nhẹ',
        'Khó tập trung, mỏi cổ vai gáy',
      ],
      leadDoctorId: docNam._id,
    },
    {
      code: 'ho-sot',
      title: 'Sốt cao & Viêm đường hô hấp',
      categoryId: catHoHap._id,
      specialtyName: 'Hô hấp',
      icon: 'pulmonology',
      symptomCountLabel: '9 triệu chứng',
      description:
        'Tình trạng sốt trên 38.5°C kèm ho khan hoặc ho có đờm, đau rát họng. Phù hợp sàng lọc sớm.',
      commonSigns: [
        'Sốt cao liên tục trên 24 giờ',
        'Ho khan, khàn tiếng hoặc khó thở nhẹ',
        'Đau mỏi cơ thể, ớn lạnh',
      ],
      leadDoctorId: docHuong._id,
    },
    {
      code: 'tim-mach',
      title: 'Tức ngực & Tăng huyết áp',
      categoryId: catTimMach._id,
      specialtyName: 'Tim mạch',
      icon: 'cardiology',
      symptomCountLabel: '8 triệu chứng',
      description:
        'Cảm giác nặng ngực khi gắng sức, hồi hộp đánh trống ngực hoặc chỉ số huyết áp vượt 140/90 mmHg.',
      commonSigns: [
        'Đau thắt hoặc tức nhẹ vùng ngực trái',
        'Nhịp tim nhanh, hồi hộp bất thường',
        'Huyết áp dao động cao vào buổi sáng',
      ],
      leadDoctorId: docTuan._id,
    },
    {
      code: 'da-day',
      title: 'Đau thượng vị & Trào ngược',
      categoryId: catTieuHoa._id,
      specialtyName: 'Tiêu hóa',
      icon: 'gastroenterology',
      symptomCountLabel: '10 triệu chứng',
      description: 'Đau rát vùng trên rốn, ợ chua, đầy bụng sau khi ăn hoặc khi đói.',
      commonSigns: [
        'Nóng rát vùng thượng vị hoặc sau xương ức',
        'Ợ hơi, ợ chua vào ban đêm',
        'Đầy bụng, ăn không tiêu',
      ],
      leadDoctorId: docTuan._id,
    },
  ]);

  // 4. Services (UC04, DICHVU)
  const [svcGeneral, svcVideo, svcCardiac, svcNeuro, svcResp] = await Service.insertMany([
    {
      code: 'DV-01',
      categoryId: catTieuHoa._id,
      name: 'Gói Khám Tổng Quát Tiêu Chuẩn',
      price: 850000,
      discountPercent: 20,
      unit: 'Gói',
      durationMinutes: 45,
      mode: 'in_person',
      description: 'Xét nghiệm máu, đường huyết, chức năng gan thận và tư vấn 1-1 cùng bác sĩ nội khoa.',
      note: 'Ưu đãi 20%',
      isFeatured: true,
    },
    {
      code: 'DV-02',
      categoryId: catTimMach._id,
      name: 'Tư Vấn Bác Sĩ Video',
      price: 250000,
      discountPercent: 0,
      unit: 'Lần',
      durationMinutes: 30,
      mode: 'video',
      description: 'Kết nối trực tiếp qua video với bác sĩ chuyên khoa trong 15 phút.',
      note: 'Trực tuyến • 30p',
      isFeatured: true,
    },
    {
      code: 'DV-03',
      categoryId: catTimMach._id,
      name: 'Tầm Soát Tim Mạch Chuyên Sâu',
      price: 1200000,
      discountPercent: 0,
      unit: 'Gói',
      durationMinutes: 60,
      mode: 'in_person',
      description: 'Điện tâm đồ, siêu âm tim Doppler cùng BS. CKII Nguyễn Minh Tuấn.',
      note: 'Chuyên sâu • 60 phút',
      isFeatured: true,
    },
    {
      code: 'DV-04',
      categoryId: catThanKinh._id,
      name: 'Khám & Tư Vấn Thần Kinh - Tiền Đình',
      price: 450000,
      discountPercent: 10,
      unit: 'Lần',
      durationMinutes: 40,
      mode: 'both',
      description: 'Đánh giá đau đầu mãn tính, rối loạn tiền đình và chất lượng giấc ngủ cùng chuyên gia.',
      note: 'Trực tiếp / Video • 40p',
      isFeatured: false,
    },
    {
      code: 'DV-05',
      categoryId: catHoHap._id,
      name: 'Sàng Lọc & Điều Trị Hô Hấp Toàn Diện',
      price: 550000,
      discountPercent: 0,
      unit: 'Gói',
      durationMinutes: 45,
      mode: 'both',
      description: 'Đo chức năng hô hấp, kiểm tra phổi và tư vấn phác đồ điều trị ho kéo dài.',
      note: 'Trực tiếp / Video • 45p',
      isFeatured: false,
    },
  ]);

  // 5. Doctor Schedules (UC15 / 3.18)
  const [schedBooked, schedCancelled] = await DoctorSchedule.insertMany([
    {
      doctorId: docTuan._id,
      date: new Date('2026-12-05T00:00:00.000Z'),
      timeSlot: '09:30',
      mode: 'in_person',
      status: 'booked',
    },
    {
      doctorId: docNam._id,
      date: new Date('2026-12-05T00:00:00.000Z'),
      timeSlot: '15:00',
      mode: 'video',
      status: 'cancelled',
    },
    {
      doctorId: docTuan._id,
      date: new Date('2026-12-06T00:00:00.000Z'),
      timeSlot: '08:30',
      mode: 'in_person',
      status: 'available',
    },
    {
      doctorId: docTuan._id,
      date: new Date('2026-12-06T00:00:00.000Z'),
      timeSlot: '10:00',
      mode: 'video',
      status: 'available',
    },
    {
      doctorId: docTuan._id,
      date: new Date('2026-12-06T00:00:00.000Z'),
      timeSlot: '14:30',
      mode: 'video',
      status: 'available',
    },
    {
      doctorId: docHuong._id,
      date: new Date('2026-12-06T00:00:00.000Z'),
      timeSlot: '08:30',
      mode: 'video',
      status: 'available',
    },
    {
      doctorId: docHuong._id,
      date: new Date('2026-12-06T00:00:00.000Z'),
      timeSlot: '14:00',
      mode: 'in_person',
      status: 'available',
    },
    {
      doctorId: docNam._id,
      date: new Date('2026-12-06T00:00:00.000Z'),
      timeSlot: '10:00',
      mode: 'in_person',
      status: 'available',
    },
    {
      doctorId: docNam._id,
      date: new Date('2026-12-06T00:00:00.000Z'),
      timeSlot: '15:30',
      mode: 'video',
      status: 'available',
    },
    {
      doctorId: docTuan._id,
      date: new Date('2026-12-09T00:00:00.000Z'),
      timeSlot: '09:00',
      mode: 'video',
      status: 'available',
    },
    {
      doctorId: docTuan._id,
      date: new Date('2026-12-10T00:00:00.000Z'),
      timeSlot: '08:30',
      mode: 'in_person',
      status: 'available',
    },
    {
      doctorId: docHuong._id,
      date: new Date('2026-12-10T00:00:00.000Z'),
      timeSlot: '10:00',
      mode: 'video',
      status: 'available',
    },
  ]);

  // 6. Appointments (UC13 / UC16)
  const [apptLanAnh, apptHung, apptMai, apptCompleted, apptInConsult, apptCancelled] = await Appointment.insertMany([
    {
      code: 'LH-2026-0001',
      patientId: patLanAnh._id,
      doctorId: docTuan._id,
      serviceId: svcCardiac._id,
      scheduleId: schedBooked._id,
      appointmentDate: new Date('2026-12-05T00:00:00.000Z'),
      timeSlot: '09:30',
      mode: 'in_person',
      symptoms: 'Đau tức ngực nhẹ khi gắng sức, huyết áp 138/88 mmHg',
      status: 'confirmed',
      consultation: { messages: [] },
    },
    {
      code: 'LH-2026-0002',
      patientId: patHung._id,
      doctorId: docTuan._id,
      serviceId: svcVideo._id,
      appointmentDate: new Date('2026-12-05T00:00:00.000Z'),
      timeSlot: '10:00',
      mode: 'video',
      symptoms: 'Hồi hộp đánh trống ngực vào buổi tối, tiền sử rối loạn nhịp',
      status: 'pending',
      consultation: { messages: [] },
    },
    {
      code: 'LH-2026-0003',
      patientId: patMai._id,
      doctorId: docTuan._id,
      serviceId: svcVideo._id,
      appointmentDate: new Date('2026-12-05T00:00:00.000Z'),
      timeSlot: '10:30',
      mode: 'video',
      symptoms: 'Tái khám sau điều trị tăng huyết áp tháng 11',
      status: 'confirmed',
      consultation: { messages: [] },
    },
    {
      code: 'LH-2026-0004',
      patientId: patHung._id,
      doctorId: docHuong._id,
      serviceId: svcGeneral._id,
      appointmentDate: new Date('2026-12-01T00:00:00.000Z'),
      timeSlot: '08:30',
      mode: 'in_person',
      symptoms: 'Ho kéo dài, kiểm tra hô hấp định kỳ',
      status: 'completed',
      consultation: {
        connectedAt: new Date('2026-12-01T08:32:00.000Z'),
        completedAt: new Date('2026-12-01T09:00:00.000Z'),
        messages: [
          {
            senderRole: 'patient',
            content: 'Thưa bác sĩ, tôi bị ho khan khoảng 10 ngày nay, nhất là về đêm.',
            sentAt: new Date('2026-12-01T08:33:00.000Z'),
          },
          {
            senderRole: 'doctor',
            content: 'Chào anh Hùng, kết quả nghe phổi bình thường, anh cần kiêng đồ lạnh và uống thuốc theo toa 5 ngày nhé.',
            sentAt: new Date('2026-12-01T08:40:00.000Z'),
          },
        ],
      },
    },
    {
      code: 'LH-2026-0005',
      patientId: patLanAnh._id,
      doctorId: docNam._id,
      serviceId: svcNeuro._id,
      appointmentDate: new Date('2026-12-09T00:00:00.000Z'),
      timeSlot: '14:00',
      mode: 'video',
      symptoms: 'Đau đầu vùng thái dương, chóng mặt nhẹ khi đứng dậy đột ngột',
      status: 'in_consultation',
      consultation: {
        connectedAt: new Date('2026-12-09T14:02:00.000Z'),
        messages: [
          {
            senderRole: 'patient',
            content: 'Chào bác sĩ Nam, dạo này em hay bị choáng nhẹ vào buổi sáng khi vừa ngủ dậy.',
            sentAt: new Date('2026-12-09T14:03:00.000Z'),
          },
          {
            senderRole: 'doctor',
            content: 'Chào Lan Anh, tình trạng này kéo dài bao lâu rồi và bạn có kèm ù tai hay buồn nôn không?',
            sentAt: new Date('2026-12-09T14:04:00.000Z'),
          },
        ],
      },
    },
    {
      code: 'LH-2026-0006',
      patientId: patMai._id,
      doctorId: docNam._id,
      serviceId: svcNeuro._id,
      scheduleId: schedCancelled._id,
      appointmentDate: new Date('2026-12-05T00:00:00.000Z'),
      timeSlot: '15:00',
      mode: 'video',
      symptoms: 'Khó ngủ kéo dài, mệt mỏi',
      status: 'cancelled',
      consultation: { messages: [] },
    },
  ]);

  // 7. Medical Records (UC15 / KETQUAKHAM)
  await MedicalRecord.insertMany([
    {
      recordCode: 'BA-2026-104',
      patientId: patLanAnh._id,
      doctorId: docTuan._id,
      appointmentId: apptLanAnh._id,
      serviceId: svcCardiac._id,
      diagnosis: 'Theo dõi tăng huyết áp độ 1',
      clinicalNotes:
        'Huyết áp 138/88 mmHg, nhịp tim 78 bpm. Đã chỉ định điện tâm đồ và xét nghiệm mỡ máu.',
      notifiedAt: new Date('2026-12-02T09:00:00.000Z'),
    },
    {
      recordCode: 'BA-2026-098',
      patientId: patHung._id,
      doctorId: docTuan._id,
      appointmentId: apptHung._id,
      serviceId: svcVideo._id,
      diagnosis: 'Rối loạn nhịp xoang nhẹ',
      clinicalNotes:
        'Nhịp tim lúc nghỉ 92 bpm. Khuyên giảm caffeine, theo dõi Holter 24h nếu tái diễn.',
      notifiedAt: new Date('2026-11-28T15:30:00.000Z'),
    },
    {
      recordCode: 'BA-2026-105',
      patientId: patHung._id,
      doctorId: docHuong._id,
      appointmentId: apptCompleted._id,
      serviceId: svcGeneral._id,
      diagnosis: 'Viêm họng cấp & kích ứng đường hô hấp trên',
      clinicalNotes:
        'Phổi thông khí đều, không ran. Kê đơn giảm ho, súc họng nước muối ấm và tái khám sau 5 ngày nếu còn sốt.',
      notifiedAt: new Date('2026-12-01T09:05:00.000Z'),
    },
  ]);

  // 8. Invoices (UC07, UC12 / BANKE + PHIEUTHUTIEN + BANGTONGHOP)
  await Invoice.insertMany([
    {
      invoiceCode: 'HD-2026-0412',
      transactionCode: '',
      patientId: patLanAnh._id,
      appointmentId: apptLanAnh._id,
      staffId: admin._id,
      items: [
        {
          serviceId: svcVideo._id,
          serviceName: 'Tư vấn Tim mạch trực tuyến',
          quantity: 1,
          unitPrice: 350000,
          surcharge: 0,
          lineTotal: 350000,
        },
      ],
      totalAmount: 350000,
      insuranceCovered: 0,
      paidAmount: 0,
      remainingAmount: 350000,
      paymentMethod: 'online',
      status: 'pending',
    },
    {
      invoiceCode: 'HD-2026-0389',
      transactionCode: 'TXN-2026-0389',
      patientId: patLanAnh._id,
      staffId: admin._id,
      items: [
        {
          serviceId: svcGeneral._id,
          serviceName: 'Gói Khám Tổng Quát Tiêu Chuẩn',
          quantity: 1,
          unitPrice: 850000,
          surcharge: 0,
          lineTotal: 850000,
        },
      ],
      totalAmount: 850000,
      insuranceCovered: 0,
      paidAmount: 850000,
      remainingAmount: 0,
      paymentMethod: 'online',
      status: 'paid',
      paidAt: new Date('2026-12-01T10:15:00.000Z'),
      emailSentTo: 'lananh.tran@gmail.com',
      emailSentAt: new Date('2026-12-01T10:15:05.000Z'),
    },
    {
      invoiceCode: 'HD-2026-0415',
      transactionCode: 'TXN-2026-0415',
      patientId: patHung._id,
      appointmentId: apptCompleted._id,
      staffId: admin._id,
      items: [
        {
          serviceId: svcGeneral._id,
          serviceName: 'Gói Khám Tổng Quát Tiêu Chuẩn',
          quantity: 1,
          unitPrice: 850000,
          surcharge: 50000,
          lineTotal: 900000,
        },
      ],
      totalAmount: 900000,
      insuranceCovered: 250000,
      paidAmount: 650000,
      remainingAmount: 0,
      paymentMethod: 'cash',
      status: 'paid',
      paidAt: new Date('2026-12-01T09:15:00.000Z'),
      emailSentTo: 'hung.nguyen@gmail.com',
      emailSentAt: new Date('2026-12-01T09:15:10.000Z'),
    },
    {
      invoiceCode: 'HD-2026-0395',
      transactionCode: '',
      patientId: patMai._id,
      appointmentId: apptCancelled._id,
      staffId: admin._id,
      items: [
        {
          serviceId: svcNeuro._id,
          serviceName: 'Khám & Tư Vấn Thần Kinh - Tiền Đình',
          quantity: 1,
          unitPrice: 450000,
          surcharge: 0,
          lineTotal: 450000,
        },
      ],
      totalAmount: 450000,
      insuranceCovered: 0,
      paidAmount: 0,
      remainingAmount: 0,
      paymentMethod: 'online',
      status: 'cancelled',
    },
  ]);

  // 9. Reviews (UC05, UC11)
  await Review.insertMany([
    {
      patientId: patLanAnh._id,
      doctorId: docTuan._id,
      appointmentId: apptLanAnh._id,
      rating: 5,
      comment: 'Bác sĩ giải thích rất kỹ kết quả điện tâm đồ và hướng dẫn chế độ sinh hoạt dễ áp dụng.',
      status: 'visible',
    },
    {
      patientId: patHung._id,
      doctorId: docHuong._id,
      appointmentId: apptCompleted._id,
      rating: 4,
      comment: 'Tư vấn nhiệt tình, lịch hẹn đúng giờ.',
      status: 'visible',
    },
    {
      patientId: patMai._id,
      doctorId: docNam._id,
      rating: 5,
      comment: 'Bác sĩ Nam hỏi bệnh rất chi tiết, tư vấn thuốc và bài tập tiền đình hiệu quả.',
      status: 'visible',
    },
    {
      patientId: patMai._id,
      doctorId: docTuan._id,
      rating: 3,
      comment: 'Bình luận thử nghiệm bị ẩn bởi quản trị viên.',
      status: 'hidden',
    },
  ]);

  // Ensure indexes are synced
  await Promise.all([
    User.syncIndexes(),
    Category.syncIndexes(),
    Disease.syncIndexes(),
    Service.syncIndexes(),
    DoctorSchedule.syncIndexes(),
    Appointment.syncIndexes(),
    MedicalRecord.syncIndexes(),
    Invoice.syncIndexes(),
    Review.syncIndexes(),
  ]);

  console.log('Seed completed successfully (9 collections populated & indexes synced).');
  console.log('Demo accounts (password: 123456):');
  console.log('  - Admin:   admin@harmonycare.vn');
  console.log('  - Doctor:  bs.tuan@harmonycare.vn');
  console.log('  - Patient: lananh.tran@gmail.com');

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
