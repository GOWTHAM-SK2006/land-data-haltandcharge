import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { createApp } from '../src/app';
import { AppError } from '../src/middleware/errorHandler';
import {
  extractCoordinatesFromOpenStreetMapUrl,
  isValidOpenStreetMapUrl,
} from '../src/services/maps.service';
import { detectImageSignature } from '../src/services/storage.service';
import {
  isDirectSupabaseDbUrl,
  isDirectSupabaseHost,
  normalizeOrigin,
} from '../src/config/env';
import { mapPgError } from '../src/config/postgres';
import type { StorageService } from '../src/services/storage.service';
import type { SiteVisitService } from '../src/services/siteVisit.service';
import type { FrontendRequestHandler } from '../src/app';

// Minimal valid 1x1 JPEG header + bytes
const VALID_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
]);

// Minimal valid PNG header
const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52,
]);

async function withServer(
  deps: {
    storageService?: StorageService;
    siteVisitService?: SiteVisitService;
    frontendHandler?: FrontendRequestHandler;
  },
  fn: (baseUrl: string) => Promise<void>
): Promise<void> {
  const app = createApp(deps);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
}

describe('OpenStreetMap URL helper', () => {
  it('validates legitimate OpenStreetMap URLs and rejects invalid ones', () => {
    assert.equal(
      isValidOpenStreetMapUrl(
        'https://www.openstreetmap.org/?mlat=12.971600&mlon=77.594600#map=17/12.971600/77.594600'
      ),
      true
    );
    assert.equal(
      isValidOpenStreetMapUrl('https://openstreetmap.org/#map=16/19.0760/72.8777'),
      true
    );
    assert.equal(
      isValidOpenStreetMapUrl('https://osm.org/go/zxX123--'),
      true
    );
    assert.equal(
      isValidOpenStreetMapUrl('https://www.google.com/maps?q=12.9716,77.5946'),
      false
    );
    assert.equal(
      isValidOpenStreetMapUrl('https://openstreetmap.org.evil.com/#map=15/1,2'),
      false
    );
    assert.equal(isValidOpenStreetMapUrl('https://example.com'), false);
    assert.equal(isValidOpenStreetMapUrl('javascript:alert(1)'), false);
  });

  it('extracts coordinates from common OpenStreetMap URL formats', () => {
    assert.deepEqual(
      extractCoordinatesFromOpenStreetMapUrl(
        'https://www.openstreetmap.org/?mlat=12.971600&mlon=77.594600#map=17/12.971600/77.594600'
      ),
      { latitude: 12.9716, longitude: 77.5946 }
    );
    assert.deepEqual(
      extractCoordinatesFromOpenStreetMapUrl(
        'https://www.openstreetmap.org/#map=17/28.613939/77.209021'
      ),
      { latitude: 28.613939, longitude: 77.209021 }
    );
    assert.deepEqual(
      extractCoordinatesFromOpenStreetMapUrl(
        'https://www.openstreetmap.org/export/embed.html?bbox=80.2,13.0,80.3,13.1&marker=13.082680,80.270718'
      ),
      { latitude: 13.08268, longitude: 80.270718 }
    );
    assert.equal(
      extractCoordinatesFromOpenStreetMapUrl('https://osm.org/go/zxX123--'),
      null
    );
  });
});

describe('Image magic-byte detection', () => {
  it('identifies JPEG and PNG headers and rejects fake text files', () => {
    assert.deepEqual(detectImageSignature(VALID_JPEG), {
      mimeType: 'image/jpeg',
      extension: 'jpg',
    });
    assert.deepEqual(detectImageSignature(VALID_PNG), {
      mimeType: 'image/png',
      extension: 'png',
    });
    assert.equal(
      detectImageSignature(Buffer.from('<html>not an image</html>')),
      null
    );
  });
});

describe('Site Visit Tracker REST API', () => {
  it('GET /api/health returns service status without leaking secrets', async () => {
    await withServer({}, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/health`);
      assert.equal(res.status, 200);
      const body = (await res.json()) as Record<string, unknown>;
      assert.equal(body.status, 'ok');
      assert.equal(typeof body.databaseMode, 'string');
      assert.equal('supabaseServiceRoleKey' in body, false);
      assert.equal('databaseUrl' in body, false);
      assert.equal('pg' in body, false);
    });
  });

  it('maps PostgreSQL error codes to clear HTTP responses', () => {
    assert.equal(mapPgError({ code: '23505' }, 'fallback').statusCode, 409);
    const ipv6Err = mapPgError({ code: 'ENETUNREACH' }, 'fallback');
    assert.equal(ipv6Err.statusCode, 502);
    assert.match(ipv6Err.message, /Session pooler/i);
    assert.equal(mapPgError({ code: '28P01' }, 'fallback').statusCode, 502);
    assert.equal(
      isDirectSupabaseHost('db.udvcwruveabwcwmrqevt.supabase.co'),
      true
    );
    assert.equal(
      isDirectSupabaseHost('aws-0-ap-south-1.pooler.supabase.com'),
      false
    );
  });

  it('serves Next.js routes same-origin without Helmet CSP while isolating /api 404s', async () => {
    const frontendHandler: FrontendRequestHandler = (req, res) => {
      res.status(200).send(`FRONTEND:${req.path}`);
    };

    await withServer({ frontendHandler }, async (baseUrl) => {
      const pageRes = await fetch(`${baseUrl}/`);
      assert.equal(pageRes.status, 200);
      assert.equal(await pageRes.text(), 'FRONTEND:/');
      assert.equal(pageRes.headers.get('content-security-policy'), null);

      const healthRes = await fetch(`${baseUrl}/api/health`);
      assert.equal(healthRes.status, 200);
      assert.ok(healthRes.headers.get('content-security-policy'));

      const missingApiRes = await fetch(`${baseUrl}/api/does-not-exist`);
      assert.equal(missingApiRes.status, 404);
      const body = (await missingApiRes.json()) as { error: string };
      assert.match(body.error, /Route not found/);
    });
  });

  it('normalizes trailing slashes in CORS origins and detects direct Supabase DB URLs', () => {
    assert.equal(
      normalizeOrigin(' https://site-visit-tracker.vercel.app/// '),
      'https://site-visit-tracker.vercel.app'
    );
    assert.equal(
      isDirectSupabaseDbUrl(
        'postgresql://postgres:secret@db.udvcwruveabwcwmrqevt.supabase.co:5432/postgres'
      ),
      true
    );
    assert.equal(
      isDirectSupabaseDbUrl(
        'postgresql://postgres:[YOUR-DATABASE-PASSWORD]@db.udvcwruveabwcwmrqevt.supabase.co:5432/postgres'
      ),
      false
    );
    assert.equal(
      isDirectSupabaseDbUrl(
        'postgresql://postgres.udvcwruveabwcwmrqevt:secret@aws-0-ap-south-1.pooler.supabase.com:5432/postgres'
      ),
      false
    );
  });

  it('POST /api/site-visits/upload-photos uploads validated images and returns paths', async () => {
    const mockStorage: StorageService = {
      async uploadPhotos(files, submissionId) {
        const id = submissionId ?? crypto.randomUUID();
        assert.equal(files.length, 2);
        return {
          submissionId: id,
          paths: files.map((_, idx) => `${id}/photo-${idx + 1}.jpg`),
        };
      },
      async verifyPhotosExist() {
        return true;
      },
    };

    await withServer({ storageService: mockStorage }, async (baseUrl) => {
      const submissionId = crypto.randomUUID();
      const form = new FormData();
      form.append('submissionId', submissionId);
      form.append(
        'photos',
        new Blob([VALID_JPEG], { type: 'image/jpeg' }),
        'site-1.jpg'
      );
      form.append(
        'photos',
        new Blob([VALID_PNG], { type: 'image/png' }),
        'site-2.png'
      );

      const res = await fetch(`${baseUrl}/api/site-visits/upload-photos`, {
        method: 'POST',
        body: form,
      });
      assert.equal(res.status, 201);
      const data = (await res.json()) as {
        submissionId: string;
        paths: string[];
      };
      assert.equal(data.submissionId, submissionId);
      assert.equal(data.paths.length, 2);
    });
  });

  it('POST /api/site-visits/upload-photos rejects unsupported MIME types', async () => {
    await withServer({}, async (baseUrl) => {
      const form = new FormData();
      form.append(
        'photos',
        new Blob(['hello world'], { type: 'text/plain' }),
        'notes.txt'
      );

      const res = await fetch(`${baseUrl}/api/site-visits/upload-photos`, {
        method: 'POST',
        body: form,
      });
      assert.equal(res.status, 400);
    });
  });

  it('POST /api/site-visits validates required and optional fields thoroughly', async () => {
    const inserted: unknown[] = [];
    const mockStorage: StorageService = {
      async uploadPhotos() {
        throw new Error('not called');
      },
      async verifyPhotosExist() {
        return true;
      },
    };
    const mockVisits: SiteVisitService = {
      async createSiteVisit(input) {
        inserted.push(input);
        return {
          id: input.id,
          visit_date: input.visit_date,
          created_at: '2026-12-30T05:45:00.000Z',
          photo_count: input.site_photos.length,
        };
      },
    };

    await withServer(
      { storageService: mockStorage, siteVisitService: mockVisits },
      async (baseUrl) => {
        // Missing required fields + invalid optional values
        const badRes = await fetch(`${baseUrl}/api/site-visits`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            visit_date: '2026-02-31',
            lead_owner: '',
            location: '  ',
            google_maps_link: 'https://example.com',
            mobile_number: '12345',
            site_photos: [],
            remarks: '',
            rental_amount: '-500',
          }),
        });
        assert.equal(badRes.status, 400);
        const badBody = (await badRes.json()) as {
          fieldErrors: Record<string, string>;
        };
        assert.ok(badBody.fieldErrors.visit_date);
        assert.ok(badBody.fieldErrors.lead_owner);
        assert.ok(badBody.fieldErrors.location);
        assert.ok(badBody.fieldErrors.google_maps_link);
        assert.ok(badBody.fieldErrors.mobile_number);
        assert.ok(badBody.fieldErrors.site_photos);
        assert.ok(badBody.fieldErrors.remarks);
        assert.ok(badBody.fieldErrors.rental_amount);

        // Valid full submission
        const id = crypto.randomUUID();
        const okRes = await fetch(`${baseUrl}/api/site-visits`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            submission_id: id,
            visit_date: '2026-12-30',
            lead_owner: 'Rohan Sharma',
            location: 'MG Road, Bengaluru',
            google_maps_link:
              'https://www.openstreetmap.org/?mlat=12.971600&mlon=77.594600#map=17/12.971600/77.594600',
            customer_name: 'Ananya Nair',
            mobile_number: '+91 98765 43210',
            property_name: 'Green Valley Residency',
            site_photos: [`${id}/front.jpg`],
            remarks: 'Corner plot with 40 ft road access.',
            rental_amount: '75,500.50',
          }),
        });
        assert.equal(okRes.status, 201);
        const okBody = (await okRes.json()) as {
          id: string;
          photo_count: number;
        };
        assert.equal(okBody.id, id);
        assert.equal(okBody.photo_count, 1);
        assert.equal(inserted.length, 1);

        const saved = inserted[0] as Record<string, unknown>;
        assert.equal(saved.latitude, 12.9716);
        assert.equal(saved.longitude, 77.5946);
        assert.equal(saved.mobile_number, '+919876543210');
        assert.equal(saved.rental_amount, 75500.5);
      }
    );
  });

  it('POST /api/site-visits returns 409 on duplicate submission ID', async () => {
    const id = crypto.randomUUID();
    const mockStorage: StorageService = {
      async uploadPhotos() {
        throw new Error('not called');
      },
      async verifyPhotosExist() {
        return true;
      },
    };
    const mockVisits: SiteVisitService = {
      async createSiteVisit() {
        throw new AppError(
          409,
          'This site visit report has already been submitted.'
        );
      },
    };

    await withServer(
      { storageService: mockStorage, siteVisitService: mockVisits },
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/site-visits`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            submission_id: id,
            visit_date: '2026-12-30',
            lead_owner: 'Rohan Sharma',
            location: 'MG Road, Bengaluru',
            google_maps_link:
              'https://www.openstreetmap.org/?mlat=12.971600&mlon=77.594600',
            site_photos: [`${id}/front.jpg`],
            remarks: 'Duplicate test.',
          }),
        });
        assert.equal(res.status, 409);
      }
    );
  });

  it('POST /api/site-visits rejects unverified photo paths', async () => {
    const id = crypto.randomUUID();
    const mockStorage: StorageService = {
      async uploadPhotos() {
        throw new Error('not called');
      },
      async verifyPhotosExist() {
        return false;
      },
    };
    const mockVisits: SiteVisitService = {
      async createSiteVisit() {
        throw new Error('should not insert when photos missing');
      },
    };

    await withServer(
      { storageService: mockStorage, siteVisitService: mockVisits },
      async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/site-visits`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            submission_id: id,
            visit_date: '2026-12-30',
            lead_owner: 'Rohan Sharma',
            location: 'MG Road, Bengaluru',
            google_maps_link:
              'https://www.openstreetmap.org/?mlat=12.971600&mlon=77.594600',
            site_photos: [`${id}/missing.jpg`],
            remarks: 'Missing photo test.',
          }),
        });
        assert.equal(res.status, 400);
      }
    );
  });

  it('POST /api/site-visits rejects path traversal attempts', async () => {
    await withServer({}, async (baseUrl) => {
      const id = crypto.randomUUID();
      const res = await fetch(`${baseUrl}/api/site-visits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submission_id: id,
          visit_date: '2026-12-30',
          lead_owner: 'Rohan Sharma',
          location: 'MG Road',
          google_maps_link:
            'https://www.openstreetmap.org/?mlat=12.971600&mlon=77.594600',
          site_photos: [`${id}/../../etc/passwd.jpg`],
          remarks: 'Traversal test.',
        }),
      });
      assert.equal(res.status, 400);
    });
  });
});
