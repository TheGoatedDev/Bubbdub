import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';

// Disk storage with unique filenames
const storage = multer.diskStorage({
  destination: 'tmp/uploads/',
  filename: (req, file, cb) => {
    const uniqueSuffix = crypto.randomUUID();
    cb(null, `${uniqueSuffix}${path.extname(file.originalname)}`);
  },
});

// File filter for allowed image types
const fileFilter: multer.Options['fileFilter'] = (req, file, cb) => {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only PNG, JPEG, WebP allowed.'));
  }
};

export const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB per RESEARCH.md
    files: 1, // Single file per request per CONTEXT.md
  },
  fileFilter,
});
