import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../middleware/errorHandler';
import {
  isValidCalendarDate,
  isValidUuid,
} from '../services/validation.service';
import type { SiteVisitService } from '../services/siteVisit.service';
import type { StorageService } from '../services/storage.service';
import { generateSiteVisitsPdf } from '../services/pdf.service';

export type ReportType =
  | 'lead'
  | 'single'
  | 'date_range'
  | 'owner'
  | 'location'
  | 'all';

const VALID_REPORT_TYPES = new Set<ReportType>([
  'lead',
  'single',
  'date_range',
  'owner',
  'location',
  'all',
]);

function safeSlug(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'report'
  );
}

export function createReportController(deps: {
  storageService: StorageService;
  siteVisitService: SiteVisitService;
}) {
  return {
    async downloadPdf(
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> {
      try {
        const rawType =
          typeof req.query.type === 'string'
            ? (req.query.type.trim() as ReportType)
            : 'all';

        if (!VALID_REPORT_TYPES.has(rawType)) {
          throw new AppError(400, 'Invalid report type requested.');
        }

        let title = 'All Site Visits Report';
        let subtitle = 'Complete site visit history';
        let filename = `halt-and-charge-all-visits-${new Date().toISOString().slice(0, 10)}.pdf`;
        let visits;

        if (rawType === 'lead' || rawType === 'single') {
          const id =
            typeof req.query.id === 'string' ? req.query.id.trim() : '';
          if (!isValidUuid(id)) {
            throw new AppError(400, 'Please select a valid lead or site visit.');
          }
          visits = await deps.siteVisitService.getSiteVisitsForReport({
            id,
            maxRecords: 1,
          });
          if (visits.length === 0) {
            throw new AppError(404, 'Selected site visit report was not found.');
          }
          const target = visits[0];
          const label = target.property_name || target.customer_name || target.location;
          title =
            rawType === 'lead'
              ? 'Individual Lead Report'
              : 'Single Site Visit Report';
          subtitle = `${label} — Visited on ${target.visit_date}`;
          filename = `halt-and-charge-${rawType}-${safeSlug(label)}.pdf`;
        } else if (rawType === 'date_range') {
          const dateFrom =
            typeof req.query.date_from === 'string'
              ? req.query.date_from.trim()
              : '';
          const dateTo =
            typeof req.query.date_to === 'string'
              ? req.query.date_to.trim()
              : '';
          if (!dateFrom && !dateTo) {
            throw new AppError(
              400,
              'Select at least a From Date or To Date for the Date Range Report.'
            );
          }
          if (dateFrom && !isValidCalendarDate(dateFrom)) {
            throw new AppError(400, 'Invalid From Date format (use YYYY-MM-DD).');
          }
          if (dateTo && !isValidCalendarDate(dateTo)) {
            throw new AppError(400, 'Invalid To Date format (use YYYY-MM-DD).');
          }
          if (dateFrom && dateTo && dateFrom > dateTo) {
            throw new AppError(400, 'From Date cannot be after To Date.');
          }

          visits = await deps.siteVisitService.getSiteVisitsForReport({
            date_from: dateFrom || undefined,
            date_to: dateTo || undefined,
            sort: 'newest',
          });
          title = 'Date Range Site Visits Report';
          subtitle = `Period: ${dateFrom || 'Start'} to ${dateTo || 'Latest'}`;
          filename = `halt-and-charge-visits-${dateFrom || 'start'}-to-${dateTo || 'latest'}.pdf`;
        } else if (rawType === 'owner') {
          const owner =
            typeof req.query.lead_owner === 'string'
              ? req.query.lead_owner.trim()
              : '';
          if (!owner) {
            throw new AppError(400, 'Please select a Lead Owner.');
          }
          visits = await deps.siteVisitService.getSiteVisitsForReport({
            lead_owner: owner,
            sort: 'newest',
          });
          title = 'Lead Owner-wise Report';
          subtitle = `Lead Owner: ${owner}`;
          filename = `halt-and-charge-owner-${safeSlug(owner)}.pdf`;
        } else if (rawType === 'location') {
          const location =
            typeof req.query.location === 'string'
              ? req.query.location.trim()
              : '';
          if (!location) {
            throw new AppError(400, 'Please enter or select a Location.');
          }
          visits = await deps.siteVisitService.getSiteVisitsForReport({
            location,
            sort: 'newest',
          });
          title = 'Location-wise Site Visits Report';
          subtitle = `Location filter: ${location}`;
          filename = `halt-and-charge-location-${safeSlug(location)}.pdf`;
        } else {
          visits = await deps.siteVisitService.getSiteVisitsForReport({
            sort: 'newest',
          });
        }

        if (visits.length === 0) {
          throw new AppError(
            404,
            'No site visits found for the selected report criteria.'
          );
        }

        const pdfBuffer = await generateSiteVisitsPdf({
          title,
          subtitle,
          filename,
          visits,
          storageService: deps.storageService,
        });

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${filename}"`
        );
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Length', String(pdfBuffer.length));
        res.status(200).send(pdfBuffer);
      } catch (err) {
        next(err);
      }
    },
  };
}
