require('dotenv').config();
const app = require('./app');
const { connectDB } = require('./config/db');

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  try {
    const conn = await connectDB();
    console.log(`Connected to MongoDB database: ${conn.name}`);

    app.listen(PORT, () => {
      console.log(`Harmony Care server running at http://localhost:${PORT}`);
      console.log(`  - Trang tra cuu: http://localhost:${PORT}/trang-tra-cuu.html`);
      console.log(`  - Khach hang:    http://localhost:${PORT}/khach-hang-dat-lich.html`);
      console.log(`  - Bac si:        http://localhost:${PORT}/bac-si-tu-van.html`);
      console.log(`  - Quan tri:      http://localhost:${PORT}/quan-tri-thong-ke.html`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

startServer();
