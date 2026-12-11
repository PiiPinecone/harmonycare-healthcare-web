const mongoose = require('mongoose');

/**
 * Connect to MongoDB using MONGODB_URI and DB_NAME environment variables.
 */
async function connectDB() {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.DB_NAME;

  if (!uri) {
    throw new Error('Missing required environment variable: MONGODB_URI');
  }
  if (!dbName) {
    throw new Error('Missing required environment variable: DB_NAME');
  }

  mongoose.set('strictQuery', true);

  await mongoose.connect(uri, {
    dbName,
  });

  return mongoose.connection;
}

module.exports = { connectDB };
