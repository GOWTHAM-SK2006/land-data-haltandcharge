import type { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { env } from '../config/env';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly fieldErrors?: Record<string, string>;

  constructor(
    statusCode: number,
    message: string,
    fieldErrors?: Record<string, string>
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.fieldErrors = fieldErrors;
  }
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      ...(err.fieldErrors ? { fieldErrors: err.fieldErrors } : {}),
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      const limitMb = Math.round(env.maxPhotoBytes / (1024 * 1024));
      res.status(413).json({
        error: `Each photograph must be ${limitMb} MB or smaller.`,
        fieldErrors: {
          site_photos: `Each photograph must be ${limitMb} MB or smaller.`,
        },
      });
      return;
    }

    if (err.code === 'LIMIT_FILE_COUNT') {
      res.status(400).json({
        error: `You can upload up to ${env.maxPhotosPerRequest} photographs at a time.`,
        fieldErrors: {
          site_photos: `You can upload up to ${env.maxPhotosPerRequest} photographs at a time.`,
        },
      });
      return;
    }

    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      res.status(400).json({
        error: 'Unexpected file field. Upload images under the "photos" field.',
        fieldErrors: {
          site_photos: 'Invalid upload field.',
        },
      });
      return;
    }

    res.status(400).json({
      error: `Upload failed: ${err.message}`,
    });
    return;
  }

  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({
      error: 'Invalid JSON payload.',
    });
    return;
  }

  const message =
    err instanceof Error ? err.message : 'An unexpected server error occurred.';
  if (env.nodeEnv !== 'test') {
    console.error('[Error]', message);
  }

  res.status(500).json({
    error: 'An unexpected error occurred while processing your request. Please try again.',
  });
}
