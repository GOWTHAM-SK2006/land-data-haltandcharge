import { Router } from 'express';
import { createReportController } from '../controllers/report.controller';
import type { SiteVisitService } from '../services/siteVisit.service';
import type { StorageService } from '../services/storage.service';

export function createReportRouter(deps: {
  storageService: StorageService;
  siteVisitService: SiteVisitService;
}): Router {
  const router = Router();
  const controller = createReportController(deps);

  router.get('/pdf', controller.downloadPdf);

  return router;
}
