import multer from 'multer';
import path from 'path';
import fs from 'fs';

const STORAGE_DIR = process.env.STORAGE_DIR || path.resolve('storage');
const uploadsDir = path.join(STORAGE_DIR, 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});

export const upload = multer({
  storage,
  limits: { fileSize: 500 * 1024 * 1024 }, // 500MB ceiling - adjust to taste
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('video/')) {
      return cb(new Error('Only video files are accepted'));
    }
    cb(null, true);
  },
});
