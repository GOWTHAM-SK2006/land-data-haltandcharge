import type { Request, Response, NextFunction } from 'express';
import {
  isSafePhotoPath,
  isValidCalendarDate,
  isValidUuid,
  validateSiteVisitPayload,
  validateSubmissionId,
} from '../services/validation.service';
import type { StorageService } from '../services/storage.service';
import type { SiteVisitService } from '../services/siteVisit.service';
import { AppError } from '../middleware/errorHandler';

export interface SiteVisitControllerDeps {
  storageService: StorageService;
  siteVisitService: SiteVisitService;
}

function getUtcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

function parsePositiveInt(
  raw: unknown,
  fallback: number,
  min: number,
  max: number
): number {
  if (typeof raw !== 'string' || !/^\d+$/.test(raw.trim())) {
    return fallback;
  }
  const value = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function createSiteVisitController(deps: SiteVisitControllerDeps) {
  return {
    async uploadPhotos(
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> {
      try {
        const files = Array.isArray(req.files) ? req.files : [];
        const submissionId = validateSubmissionId(
          typeof req.body?.submissionId === 'string'
            ? req.body.submissionId
            : typeof req.body?.submission_id === 'string'
              ? req.body.submission_id
              : undefined
        );

        const result = await deps.storageService.uploadPhotos(
          files,
          submissionId
        );

        res.status(201).json({
          submissionId: result.submissionId,
          paths: result.paths,
        });
      } catch (err) {
        next(err);
      }
    },

    async createSiteVisit(
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> {
      try {
        const validated = validateSiteVisitPayload(req.body);

        const photosExist = await deps.storageService.verifyPhotosExist(
          validated.photo_folder_id,
          validated.site_photos
        );

        if (!photosExist) {
          throw new AppError(
            400,
            'One or more uploaded photographs could not be found in storage. Please upload them again.',
            {
              site_photos:
                'Uploaded photographs were not found. Please re-upload.',
            }
          );
        }

        const created = await deps.siteVisitService.createSiteVisit(validated);

        res.status(201).json({
          id: created.id,
          visit_date: created.visit_date,
          created_at: created.created_at,
          photo_count: created.photo_count,
          message: 'Site visit report submitted successfully.',
        });
      } catch (err) {
        next(err);
      }
    },

    async getSummary(
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> {
      try {
        const rawToday =
          typeof req.query.today === 'string' ? req.query.today.trim() : '';
        const today =
          rawToday && isValidCalendarDate(rawToday) ? rawToday : getUtcToday();

        const summary = await deps.siteVisitService.getSummary(today);
        res.status(200).json(summary);
      } catch (err) {
        next(err);
      }
    },

    async listSiteVisits(
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> {
      try {
        const limit = parsePositiveInt(req.query.limit, 20, 1, 100);
        const offset = parsePositiveInt(req.query.offset, 0, 0, 100_000);

        const result = await deps.siteVisitService.listSiteVisits({
          limit,
          offset,
        });
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    async getSiteVisitById(
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> {
      try {
        const id = req.params.id?.trim() ?? '';
        if (!isValidUuid(id)) {
          throw new AppError(400, 'Invalid site visit ID.');
        }

        const record = await deps.siteVisitService.getSiteVisitById(id);
        if (!record) {
          throw new AppError(404, 'Site visit report not found.');
        }

        res.status(200).json({
          id: record.id,
          visit_date: record.visit_date,
          lead_owner: record.lead_owner,
          location: record.location,
          google_maps_link: record.google_maps_link,
          latitude: record.latitude,
          longitude: record.longitude,
          customer_name: record.customer_name,
          mobile_number: record.mobile_number,
          property_name: record.property_name,
          remarks: record.remarks,
          rental_amount: record.rental_amount,
          site_potential_score: record.site_potential_score,
          created_at: record.created_at,
          photo_count: record.site_photos.length,
          photos: record.site_photos.map((_, index) => ({
            index,
            url: `/api/site-visits/${record.id}/photos/${index}`,
          })),
        });
      } catch (err) {
        next(err);
      }
    },

    async getSiteVisitPhoto(
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> {
      try {
        const id = req.params.id?.trim() ?? '';
        const rawIndex = req.params.index?.trim() ?? '';

        if (!isValidUuid(id) || !/^\d+$/.test(rawIndex)) {
          throw new AppError(400, 'Invalid photograph request.');
        }

        const photoIndex = Number.parseInt(rawIndex, 10);
        const record = await deps.siteVisitService.getSiteVisitById(id);
        if (!record) {
          throw new AppError(404, 'Site visit report not found.');
        }

        const photoPath = record.site_photos[photoIndex];
        if (!photoPath || !isSafePhotoPath(photoPath)) {
          throw new AppError(404, 'Photograph not found.');
        }

        const photo = await deps.storageService.getPhoto(photoPath);
        if (!photo) {
          throw new AppError(404, 'Photograph file not found.');
        }

        res.setHeader('Content-Type', photo.contentType);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, max-age=3600');
        res.status(200).send(photo.data);
      } catch (err) {
        next(err);
      }
    },
  };
}
