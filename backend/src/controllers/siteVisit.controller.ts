import type { Request, Response, NextFunction } from 'express';
import {
  isSafePhotoPath,
  isValidCalendarDate,
  isValidUuid,
  validateSiteVisitPayload,
  validateSubmissionId,
} from '../services/validation.service';
import type { StorageService } from '../services/storage.service';
import type {
  PotentialBand,
  SiteVisitService,
  SiteVisitSort,
} from '../services/siteVisit.service';
import { AppError } from '../middleware/errorHandler';

export interface SiteVisitControllerDeps {
  storageService: StorageService;
  siteVisitService: SiteVisitService;
}

const VALID_POTENTIAL_BANDS = new Set<PotentialBand>([
  'high',
  'medium',
  'low',
  'very_low',
]);

const VALID_SORTS = new Set<SiteVisitSort>([
  'newest',
  'oldest',
  'rental_desc',
  'rental_asc',
  'score_desc',
]);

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

function parseOptionalNumber(raw: unknown): number | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.trim().replace(/,/g, '');
  if (!cleaned) return undefined;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) {
    throw new AppError(400, 'Rental amount filter must be a non-negative number.');
  }
  return num;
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

    async getFilterOptions(
      _req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> {
      try {
        const options = await deps.siteVisitService.getFilterOptions();
        res.status(200).json(options);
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

        const search =
          typeof req.query.search === 'string' && req.query.search.trim()
            ? req.query.search.trim().slice(0, 150)
            : undefined;
        const leadOwner =
          typeof req.query.lead_owner === 'string' &&
          req.query.lead_owner.trim()
            ? req.query.lead_owner.trim().slice(0, 150)
            : undefined;
        const location =
          typeof req.query.location === 'string' && req.query.location.trim()
            ? req.query.location.trim().slice(0, 200)
            : undefined;

        const rawFrom =
          typeof req.query.date_from === 'string'
            ? req.query.date_from.trim()
            : '';
        const rawTo =
          typeof req.query.date_to === 'string' ? req.query.date_to.trim() : '';
        if (rawFrom && !isValidCalendarDate(rawFrom)) {
          throw new AppError(400, 'Invalid From Date format (use YYYY-MM-DD).');
        }
        if (rawTo && !isValidCalendarDate(rawTo)) {
          throw new AppError(400, 'Invalid To Date format (use YYYY-MM-DD).');
        }

        const rawPotential =
          typeof req.query.potential === 'string'
            ? (req.query.potential.trim() as PotentialBand)
            : undefined;
        const potential =
          rawPotential && VALID_POTENTIAL_BANDS.has(rawPotential)
            ? rawPotential
            : undefined;

        const minRental = parseOptionalNumber(req.query.min_rental);
        const maxRental = parseOptionalNumber(req.query.max_rental);

        const rawSort =
          typeof req.query.sort === 'string'
            ? (req.query.sort.trim() as SiteVisitSort)
            : 'newest';
        const sort = VALID_SORTS.has(rawSort) ? rawSort : 'newest';

        const result = await deps.siteVisitService.listSiteVisits({
          search,
          lead_owner: leadOwner,
          location,
          date_from: rawFrom || undefined,
          date_to: rawTo || undefined,
          potential,
          min_rental: minRental,
          max_rental: maxRental,
          sort,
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

    async deleteSiteVisit(
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> {
      try {
        const id = req.params.id?.trim() ?? '';
        if (!isValidUuid(id)) {
          throw new AppError(400, 'Invalid site visit ID.');
        }

        const deleted = await deps.siteVisitService.deleteSiteVisit(id);
        if (!deleted) {
          throw new AppError(404, 'Site visit report not found.');
        }

        if (deleted.site_photos.length > 0) {
          await deps.storageService
            .deletePhotos(deleted.site_photos)
            .catch(() => undefined);
        }

        res.status(200).json({
          id: deleted.id,
          deleted: true,
          message: 'Site visit report deleted successfully.',
        });
      } catch (err) {
        next(err);
      }
    },
  };
}
