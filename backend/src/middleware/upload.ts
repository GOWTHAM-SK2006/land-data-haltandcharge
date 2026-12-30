import multer from 'multer';
import { env } from '../config/env';
import { AppError } from './errorHandler';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.maxPhotoBytes,
    files: env.maxPhotosPerRequest,
    fields: 5,
    fieldSize: 1024,
  },
  fileFilter: (_req, file, callback) => {
    const mime = file.mimetype.toLowerCase();
    const ext = file.originalname.toLowerCase();
    const isHeicFallback =
      mime === 'application/octet-stream' &&
      (ext.endsWith('.heic') || ext.endsWith('.heif'));

    if (!ALLOWED_MIME_TYPES.has(mime) && !isHeicFallback) {
      callback(
        new AppError(
          400,
          `Unsupported file type for "${file.originalname}". Only JPEG, PNG, WebP, HEIC, and HEIF images are allowed.`,
          {
            site_photos:
              'Only JPEG, PNG, WebP, HEIC, and HEIF image files are allowed.',
          }
        )
      );
      return;
    }
    callback(null, true);
  },
});

export const uploadSitePhotosMiddleware = upload.array(
  'photos',
  env.maxPhotosPerRequest
);
