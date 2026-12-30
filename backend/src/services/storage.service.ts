import crypto from 'node:crypto';
import { getSupabaseClient } from '../config/supabase';
import {
  ensurePostgresSchema,
  getPgPool,
  mapPgError,
} from '../config/postgres';
import { env, getDatabaseMode } from '../config/env';
import { AppError } from '../middleware/errorHandler';

export interface DetectedImageType {
  mimeType: string;
  extension: string;
}

const HEIC_BRANDS = new Set([
  'heic',
  'heix',
  'hevc',
  'hevx',
  'heim',
  'heis',
  'hevm',
  'hevs',
  'mif1',
  'msf1',
]);

/**
 * Verifies the uploaded file's binary signature (magic bytes) so renamed
 * non-image files cannot bypass MIME-type validation.
 */
export function detectImageSignature(buffer: Buffer): DetectedImageType | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: 'image/png', extension: 'png' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', extension: 'webp' };
  }

  // HEIC / HEIF: ISO BMFF container with ftyp box
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('ascii').toLowerCase();
    if (HEIC_BRANDS.has(brand)) {
      return {
        mimeType:
          brand === 'mif1' || brand === 'msf1' ? 'image/heif' : 'image/heic',
        extension: brand === 'mif1' || brand === 'msf1' ? 'heif' : 'heic',
      };
    }
  }

  return null;
}

export interface UploadPhotosResult {
  submissionId: string;
  paths: string[];
}

export interface StoredPhoto {
  contentType: string;
  data: Buffer;
}

export interface StorageService {
  uploadPhotos(
    files: Express.Multer.File[],
    submissionId?: string
  ): Promise<UploadPhotosResult>;
  verifyPhotosExist(folderId: string, paths: string[]): Promise<boolean>;
  getPhoto(storagePath: string): Promise<StoredPhoto | null>;
  deletePhotos(paths: string[]): Promise<void>;
}

function validateImageFiles(files: Express.Multer.File[]) {
  if (!files || files.length === 0) {
    throw new AppError(400, 'Please select at least one site photograph.', {
      site_photos: 'Upload at least one site photograph.',
    });
  }

  if (files.length > env.maxPhotosPerRequest) {
    throw new AppError(
      400,
      `You can upload up to ${env.maxPhotosPerRequest} photographs at a time.`,
      {
        site_photos: `You can upload up to ${env.maxPhotosPerRequest} photographs at a time.`,
      }
    );
  }

  return files.map((file) => {
    if (file.size === 0) {
      throw new AppError(400, `"${file.originalname}" is empty.`, {
        site_photos: 'Empty image files cannot be uploaded.',
      });
    }

    if (file.size > env.maxPhotoBytes) {
      const limitMb = Math.round(env.maxPhotoBytes / (1024 * 1024));
      throw new AppError(
        413,
        `"${file.originalname}" exceeds the ${limitMb} MB size limit.`,
        {
          site_photos: `Each photograph must be ${limitMb} MB or smaller.`,
        }
      );
    }

    const signature = detectImageSignature(file.buffer);
    if (!signature) {
      throw new AppError(
        400,
        `"${file.originalname}" is not a valid JPEG, PNG, WebP, HEIC, or HEIF image.`,
        {
          site_photos:
            'Only valid JPEG, PNG, WebP, HEIC, and HEIF image files are allowed.',
        }
      );
    }

    return { file, signature };
  });
}

export const supabaseStorageService: StorageService = {
  async uploadPhotos(
    files: Express.Multer.File[],
    requestedSubmissionId?: string
  ): Promise<UploadPhotosResult> {
    const verifiedFiles = validateImageFiles(files);
    const mode = getDatabaseMode();

    if (mode === 'unconfigured') {
      throw new AppError(
        503,
        'Database service is not configured yet. Set PGHOST/PGPORT/PGDATABASE/PGUSER/PGPASSWORD or SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.'
      );
    }

    const submissionId = requestedSubmissionId ?? crypto.randomUUID();

    // Direct PostgreSQL mode (works using only PG* variables without service role key)
    if (mode === 'postgres') {
      await ensurePostgresSchema();
      const pool = getPgPool();
      const client = await pool.connect();
      const uploadedPaths: string[] = [];

      try {
        await client.query('BEGIN');

        for (const { file, signature } of verifiedFiles) {
          const uniqueName = `${Date.now()}-${crypto.randomUUID()}.${signature.extension}`;
          const storagePath = `${submissionId}/${uniqueName}`;

          await client.query(
            `INSERT INTO public.site_visit_photos
              (path, submission_id, content_type, size_bytes, data)
             VALUES ($1, $2, $3, $4, $5)`,
            [
              storagePath,
              submissionId,
              signature.mimeType,
              file.buffer.length,
              file.buffer,
            ]
          );

          uploadedPaths.push(storagePath);
        }

        await client.query('COMMIT');
        return { submissionId, paths: uploadedPaths };
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw mapPgError(
          err,
          'Failed to save uploaded photographs to PostgreSQL. Please try again.'
        );
      } finally {
        client.release();
      }
    }

    // Supabase JS SDK mode (uses Supabase Storage bucket)
    const supabase = getSupabaseClient();
    const uploadedPaths: string[] = [];

    try {
      for (const { file, signature } of verifiedFiles) {
        const uniqueName = `${Date.now()}-${crypto.randomUUID()}.${signature.extension}`;
        const storagePath = `${submissionId}/${uniqueName}`;

        const { error } = await supabase.storage
          .from(env.storageBucket)
          .upload(storagePath, file.buffer, {
            contentType: signature.mimeType,
            cacheControl: '31536000',
            upsert: false,
          });

        if (error) {
          throw new AppError(
            502,
            `Failed to upload photograph "${file.originalname}". Please try again.`,
            {
              site_photos: 'Photograph upload failed. Please try again.',
            }
          );
        }

        uploadedPaths.push(storagePath);
      }

      return {
        submissionId,
        paths: uploadedPaths,
      };
    } catch (err) {
      if (uploadedPaths.length > 0) {
        await supabase.storage
          .from(env.storageBucket)
          .remove(uploadedPaths)
          .catch(() => undefined);
      }
      throw err;
    }
  },

  async verifyPhotosExist(folderId: string, paths: string[]): Promise<boolean> {
    const mode = getDatabaseMode();

    if (mode === 'unconfigured') {
      throw new AppError(
        503,
        'Database service is not configured yet. Set PGHOST/PGPORT/PGDATABASE/PGUSER/PGPASSWORD or SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.'
      );
    }

    if (mode === 'postgres') {
      await ensurePostgresSchema();
      const pool = getPgPool();
      try {
        const result = await pool.query<{ path: string }>(
          `SELECT path
             FROM public.site_visit_photos
            WHERE submission_id = $1 AND path = ANY($2::text[])`,
          [folderId, paths]
        );
        return result.rows.length === paths.length;
      } catch (err) {
        throw mapPgError(
          err,
          'Unable to verify uploaded photographs in PostgreSQL. Please try again.'
        );
      }
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase.storage
      .from(env.storageBucket)
      .list(folderId, { limit: 100 });

    if (error) {
      throw new AppError(
        502,
        'Unable to verify uploaded photographs in storage. Please try again.'
      );
    }

    const existingNames = new Set((data ?? []).map((item) => item.name));
    return paths.every((path) => {
      const filename = path.slice(folderId.length + 1);
      return existingNames.has(filename);
    });
  },

  async getPhoto(storagePath: string): Promise<StoredPhoto | null> {
    const mode = getDatabaseMode();

    if (mode === 'unconfigured') {
      throw new AppError(
        503,
        'Database service is not configured yet. Set PGHOST/PGPORT/PGDATABASE/PGUSER/PGPASSWORD or SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.'
      );
    }

    if (mode === 'postgres') {
      await ensurePostgresSchema();
      const pool = getPgPool();
      try {
        const result = await pool.query<{
          content_type: string;
          data: Buffer;
        }>(
          `SELECT content_type, data
             FROM public.site_visit_photos
            WHERE path = $1`,
          [storagePath]
        );
        const row = result.rows[0];
        if (!row) return null;
        return {
          contentType: row.content_type,
          data: row.data,
        };
      } catch (err) {
        throw mapPgError(
          err,
          'Unable to load photograph from PostgreSQL. Please try again.'
        );
      }
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase.storage
      .from(env.storageBucket)
      .download(storagePath);

    if (error || !data) {
      return null;
    }

    const buffer = Buffer.from(await data.arrayBuffer());
    return {
      contentType: data.type || 'image/jpeg',
      data: buffer,
    };
  },

  async deletePhotos(paths: string[]): Promise<void> {
    const safePaths = paths
      .map((p) => p.trim())
      .filter((p) => p && !p.includes('..'));

    if (safePaths.length === 0) {
      return;
    }

    const mode = getDatabaseMode();
    if (mode === 'unconfigured') {
      throw new AppError(
        503,
        'Database service is not configured yet. Set PGHOST/PGPORT/PGDATABASE/PGUSER/PGPASSWORD or SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.'
      );
    }

    if (mode === 'postgres') {
      await ensurePostgresSchema();
      const pool = getPgPool();
      try {
        await pool.query(
          'DELETE FROM public.site_visit_photos WHERE path = ANY($1::text[])',
          [safePaths]
        );
      } catch (err) {
        throw mapPgError(
          err,
          'Unable to remove photographs from PostgreSQL.'
        );
      }
      return;
    }

    const supabase = getSupabaseClient();
    const { error } = await supabase.storage
      .from(env.storageBucket)
      .remove(safePaths);

    if (error) {
      throw new AppError(
        502,
        'Unable to remove photographs from Supabase Storage.'
      );
    }
  },
};
