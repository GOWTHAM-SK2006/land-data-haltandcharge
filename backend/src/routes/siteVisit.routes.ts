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

  // Register static /summary route before /:id so Express never treats it as a UUID
  router.get('/summary', controller.getSummary);
  router.get('/:id/photos/:index', controller.getSiteVisitPhoto);
  router.get('/:id', controller.getSiteVisitById);
  router.get('/', controller.listSiteVisits);
  router.post('/', controller.createSiteVisit);

  return router;
}
