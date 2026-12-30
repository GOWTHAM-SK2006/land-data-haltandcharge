import { Router } from 'express';
import { uploadSitePhotosMiddleware } from '../middleware/upload';
import {
  createSiteVisitController,
  type SiteVisitControllerDeps,
} from '../controllers/siteVisit.controller';

export function createSiteVisitRouter(deps: SiteVisitControllerDeps): Router {
  const router = Router();
  const controller = createSiteVisitController(deps);

  router.post(
    '/upload-photos',
    uploadSitePhotosMiddleware,
    controller.uploadPhotos
  );

  router.post('/', controller.createSiteVisit);

  return router;
}
