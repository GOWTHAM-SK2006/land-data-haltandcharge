import type { Request, Response, NextFunction } from 'express';
import {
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
  };
}
