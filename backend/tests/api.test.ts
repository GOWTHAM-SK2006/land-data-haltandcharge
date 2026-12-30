import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import { createApp } from '../src/app';
import { AppError } from '../src/middleware/errorHandler';
import {
  extractCoordinatesFromGoogleMapsUrl,
  isValidGoogleMapsUrl,
} from '../src/services/maps.service';
import { detectImageSignature } from '../src/services/storage.service';
import {
  isDirectSupabaseDbUrl,
  isDirectSupabaseHost,
  normalizeOrigin,
} from '../src/config/env';
import { mapPgError } from '../src/config/postgres';
import {
  hashPassword,
  verifyPassword,
  type AuthService,
} from '../src/services/auth.service';
import type { StorageService } from '../src/services/storage.service';
import type {
  SiteVisitRecord,
  SiteVisitService,
} from '../src/services/siteVisit.service';
import type { FrontendRequestHandler } from '../src/app';

const VALID_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
]);

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52,
]);

function makeStubStorage(overrides: Partial<StorageService> = {}): StorageService {
  return {
    async uploadPhotos() {
      throw new Error('uploadPhotos not implemented in stub');
    },
    async verifyPhotosExist() {
      return true;
    },
    async getPhoto() {
      return null;
    },
    async deletePhotos() {
      return undefined;
    },
    ...overrides,
  };
}

function makeStubVisits(
  overrides: Partial<SiteVisitService> = {}
): SiteVisitService {
  return {
    async createSiteVisit() {
      throw new Error('createSiteVisit not implemented in stub');
    },
    async getSummary() {
      return {
        totalSiteVisits: 0,
        todaysVisits: 0,
        totalProperties: 0,
        totalRentalAmount: 0,
      };
    },
    async getFilterOptions() {
      return { owners: [], locations: [] };
    },
    async listSiteVisits({ limit, offset }) {
      return { items: [], total: 0, limit, offset, hasMore: false };
    },
    async getSiteVisitsForReport() {
      return [];
    },
    async getSiteVisitById() {
      return null;
    },
    async deleteSiteVisit() {
      return null;
    },
    ...overrides,
  };
}

const TEST_USER = {
  id: '00000000-0000-4000-8000-000000000001',
  email: 'admin@example.test',
  role: 'admin',
};

function makeAuthenticatedAuthStub(): AuthService {
  return {
    async login() {
      return null;
    },
    async verifySession() {
      return TEST_USER;
    },
    async logout() {
      return undefined;
    },
  };
}

async function withServer(
  deps: {
    authService?: AuthService;
    storageService?: StorageService;
    siteVisitService?: SiteVisitService;
    frontendHandler?: FrontendRequestHandler;
  },
  fn: (baseUrl: string) => Promise<void>
): Promise<void> {
  const app = createApp({
    authService: deps.authService ?? makeAuthenticatedAuthStub(),
    ...deps,
  });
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

describe('Google Maps URL helper (OpenStreetMap rejected for storage)', () => {
  it('validates Google Maps URLs and rejects OpenStreetMap or invalid URLs', () => {
    assert.equal(
      isValidGoogleMapsUrl('https://www.google.com/maps?q=12.918390,80.194941'),
      true
    );
    assert.equal(
      isValidGoogleMapsUrl('https://google.com/maps?q=12.9716,77.5946'),
      true
    );
    assert.equal(
      isValidGoogleMapsUrl('https://maps.google.co.in/?q=19.0760,72.8777'),
      true
    );
    assert.equal(
      isValidGoogleMapsUrl('https://maps.app.goo.gl/abc123XYZ'),
      true
    );
    assert.equal(
      isValidGoogleMapsUrl('https://goo.gl/maps/abc123XYZ'),
      true
    );
    assert.equal(
      isValidGoogleMapsUrl(
        'https://www.openstreetmap.org/?mlat=12.918390&mlon=80.194941'
      ),
      false
    );
    assert.equal(
      isValidGoogleMapsUrl('https://osm.org/go/zxX123--'),
      false
    );
    assert.equal(
      isValidGoogleMapsUrl('https://maps.google.com.evil.com/?q=1,2'),
      false
    );
    assert.equal(isValidGoogleMapsUrl('javascript:alert(1)'), false);
  });

  it('extracts coordinates from common Google Maps URL formats', () => {
    assert.deepEqual(
      extractCoordinatesFromGoogleMapsUrl(
        'https://www.google.com/maps?q=12.918390,80.194941'
      ),
      { latitude: 12.91839, longitude: 80.194941 }
    );
    assert.deepEqual(
      extractCoordinatesFromGoogleMapsUrl(
        'https://www.google.com/maps/place/Test/@28.613939,77.209021,17z/data=!3m1!4b1'
      ),
      { latitude: 28.613939, longitude: 77.209021 }
    );
    assert.deepEqual(
      extractCoordinatesFromGoogleMapsUrl(
        'https://www.google.com/maps/place/Pin/@10.0,20.0,15z/data=!3d13.082680!4d80.270718'
      ),
      { latitude: 13.08268, longitude: 80.270718 }
    );
    assert.equal(
      extractCoordinatesFromGoogleMapsUrl('https://maps.app.goo.gl/abc123XYZ'),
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

describe('Authentication & session security', () => {
  it('hashes and verifies passwords using scrypt and protects /api/site-visits', async () => {
    const hashed = hashPassword('StrongTestPass!42');
    assert.ok(hashed.startsWith('scrypt$'));
    assert.equal(verifyPassword('StrongTestPass!42', hashed), true);
    assert.equal(verifyPassword('WrongPass', hashed), false);

    const sessions = new Map<string, typeof TEST_USER>();
    const authService: AuthService = {
      async login(email, password) {
        if (
          email.toLowerCase() === TEST_USER.email &&
          verifyPassword(password, hashed)
        ) {
          const token = crypto.randomBytes(32).toString('hex');
          sessions.set(token, TEST_USER);
          return {
            user: TEST_USER,
            sessionToken: token,
            expiresAt: new Date(Date.now() + 60_000),
          };
        }
        return null;
      },
      async verifySession(token) {
        if (!token) return null;
        return sessions.get(token) ?? null;
      },
      async logout(token) {
        if (token) sessions.delete(token);
      },
    };

    await withServer(
      { authService, siteVisitService: makeStubVisits() },
      async (baseUrl) => {
        // Unauthenticated API access must be blocked with 401
        const unauthRes = await fetch(`${baseUrl}/api/site-visits/summary`);
        assert.equal(unauthRes.status, 401);

        // Wrong password returns generic 401
        const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: TEST_USER.email,
            password: 'WrongPassword',
          }),
        });
        assert.equal(badLogin.status, 401);

        // Valid login issues HttpOnly SameSite=Lax cookie
        const goodLogin = await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: TEST_USER.email,
            password: 'StrongTestPass!42',
          }),
        });
        assert.equal(goodLogin.status, 200);
        const setCookie = goodLogin.headers.get('set-cookie') ?? '';
        assert.match(setCookie, /hc_session=/);
        assert.match(setCookie, /HttpOnly/i);
        assert.match(setCookie, /SameSite=Lax/i);
        const cookieHeader = setCookie.split(';')[0];

        // Authenticated /me and /summary succeed
        const meRes = await fetch(`${baseUrl}/api/auth/me`, {
          headers: { Cookie: cookieHeader },
        });
        assert.equal(meRes.status, 200);
        const meBody = (await meRes.json()) as { user: { email: string } };
        assert.equal(meBody.user.email, TEST_USER.email);

        const summaryRes = await fetch(`${baseUrl}/api/site-visits/summary`, {
          headers: { Cookie: cookieHeader },
        });
        assert.equal(summaryRes.status, 200);

        // Logout revokes session immediately
        const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
          method: 'POST',
          headers: { Cookie: cookieHeader },
        });
        assert.equal(logoutRes.status, 200);

        const afterLogout = await fetch(`${baseUrl}/api/auth/me`, {
          headers: { Cookie: cookieHeader },
        });
        assert.equal(afterLogout.status, 401);
      }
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

  it('GET /api/site-visits/summary, list, detail, and photo endpoints work properly', async () => {
    const id = crypto.randomUUID();
    const record: SiteVisitRecord = {
      id,
      visit_date: '2026-12-30',
      lead_owner: 'Rohan Sharma',
      location: 'Medavakkam, Chennai',
      google_maps_link:
        'https://www.google.com/maps?q=12.918397,80.194948',
      latitude: 12.918397,
      longitude: 80.194948,
      customer_name: 'Ananya Nair',
      mobile_number: '9876543210',
      property_name: 'Green Valley Hotel',
      site_photos: [`${id}/front.jpg`],
      remarks: 'Main road facing corner plot.',
      rental_amount: 75000.5,
      site_potential_score: 85,
      created_at: '2026-12-30T06:00:00.000Z',
    };

    const storageService = makeStubStorage({
      async getPhoto(path) {
        if (path === `${id}/front.jpg`) {
          return { contentType: 'image/jpeg', data: VALID_JPEG };
        }
        return null;
      },
    });

    const siteVisitService = makeStubVisits({
      async getSummary(today) {
        assert.equal(today, '2026-12-30');
        return {
          totalSiteVisits: 4,
          todaysVisits: 2,
          totalProperties: 3,
          totalRentalAmount: 185000.5,
        };
      },
      async listSiteVisits({ limit, offset }) {
        assert.equal(limit, 5);
        assert.equal(offset, 0);
        return {
          items: [
            {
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
              photo_count: 1,
              remarks: record.remarks,
              rental_amount: record.rental_amount,
              site_potential_score: record.site_potential_score,
              created_at: record.created_at,
            },
          ],
          total: 1,
          limit,
          offset,
          hasMore: false,
        };
      },
      async getSiteVisitById(lookupId) {
        return lookupId === id ? record : null;
      },
    });

    await withServer({ storageService, siteVisitService }, async (baseUrl) => {
      const summaryRes = await fetch(
        `${baseUrl}/api/site-visits/summary?today=2026-12-30`
      );
      assert.equal(summaryRes.status, 200);
      assert.deepEqual(await summaryRes.json(), {
        totalSiteVisits: 4,
        todaysVisits: 2,
        totalProperties: 3,
        totalRentalAmount: 185000.5,
      });

      const listRes = await fetch(
        `${baseUrl}/api/site-visits?limit=5&offset=0`
      );
      assert.equal(listRes.status, 200);
      const listBody = (await listRes.json()) as {
        items: Array<{ id: string; photo_count: number }>;
        total: number;
      };
      assert.equal(listBody.total, 1);
      assert.equal(listBody.items[0].id, id);
      assert.equal(listBody.items[0].photo_count, 1);

      const detailRes = await fetch(`${baseUrl}/api/site-visits/${id}`);
      assert.equal(detailRes.status, 200);
      const detailBody = (await detailRes.json()) as {
        id: string;
        site_potential_score: number;
        photos: Array<{ index: number; url: string }>;
      };
      assert.equal(detailBody.site_potential_score, 85);
      assert.equal(detailBody.photos[0].url, `/api/site-visits/${id}/photos/0`);

      const photoRes = await fetch(`${baseUrl}/api/site-visits/${id}/photos/0`);
      assert.equal(photoRes.status, 200);
      assert.equal(photoRes.headers.get('content-type'), 'image/jpeg');
      assert.equal(photoRes.headers.get('x-content-type-options'), 'nosniff');

      const badIdRes = await fetch(`${baseUrl}/api/site-visits/not-a-uuid`);
      assert.equal(badIdRes.status, 400);

      const missingRes = await fetch(
        `${baseUrl}/api/site-visits/${crypto.randomUUID()}`
      );
      assert.equal(missingRes.status, 404);
    });
  });

  it('DELETE /api/site-visits/:id deletes a lead, removes its photos, and handles 400/404', async () => {
    const id = crypto.randomUUID();
    const deletedPhotoPaths: string[] = [];

    const storageService = makeStubStorage({
      async deletePhotos(paths) {
        deletedPhotoPaths.push(...paths);
      },
    });
    const siteVisitService = makeStubVisits({
      async deleteSiteVisit(lookupId) {
        if (lookupId === id) {
          return { id, site_photos: [`${id}/front.jpg`] };
        }
        return null;
      },
    });

    await withServer({ storageService, siteVisitService }, async (baseUrl) => {
      const badRes = await fetch(`${baseUrl}/api/site-visits/not-a-uuid`, {
        method: 'DELETE',
      });
      assert.equal(badRes.status, 400);

      const missingRes = await fetch(
        `${baseUrl}/api/site-visits/${crypto.randomUUID()}`,
        { method: 'DELETE' }
      );
      assert.equal(missingRes.status, 404);

      const okRes = await fetch(`${baseUrl}/api/site-visits/${id}`, {
        method: 'DELETE',
      });
      assert.equal(okRes.status, 200);
      const body = (await okRes.json()) as { id: string; deleted: boolean };
      assert.equal(body.id, id);
      assert.equal(body.deleted, true);
      assert.deepEqual(deletedPhotoPaths, [`${id}/front.jpg`]);
    });
  });

  it('supports filter-options, combined search/filter/sort params, and PDF report generation', async () => {
    const id = crypto.randomUUID();
    const record: SiteVisitRecord = {
      id,
      visit_date: '2026-12-30',
      lead_owner: 'Rohan Sharma',
      location: 'Medavakkam, Chennai',
      google_maps_link: 'https://www.google.com/maps?q=12.918397,80.194948',
      latitude: 12.918397,
      longitude: 80.194948,
      customer_name: 'Ananya Nair',
      mobile_number: '9876543210',
      property_name: 'Green Valley Hotel',
      site_photos: [`${id}/front.jpg`],
      remarks: 'Excellent EV charging visibility on main road.',
      rental_amount: 75000,
      site_potential_score: 88,
      created_at: '2026-12-30T06:00:00.000Z',
    };

    const capturedFilters: unknown[] = [];
    const storageService = makeStubStorage({
      async getPhoto(photoPath) {
        if (photoPath === `${id}/front.jpg`) {
          // Use a valid 1x1 PNG encoded buffer for PDFKit embedding test
          const png1x1 = Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
            'base64'
          );
          return { contentType: 'image/png', data: png1x1 };
        }
        return null;
      },
    });

    const siteVisitService = makeStubVisits({
      async getFilterOptions() {
        return {
          owners: ['Rohan Sharma'],
          locations: ['Medavakkam, Chennai'],
        };
      },
      async listSiteVisits(options) {
        capturedFilters.push(options);
        return { items: [], total: 0, limit: options.limit, offset: options.offset, hasMore: false };
      },
      async getSiteVisitsForReport(filters) {
        if (filters.lead_owner === 'Nobody') return [];
        return [record];
      },
    });

    await withServer({ storageService, siteVisitService }, async (baseUrl) => {
      const optsRes = await fetch(`${baseUrl}/api/site-visits/filter-options`);
      assert.equal(optsRes.status, 200);
      assert.deepEqual(await optsRes.json(), {
        owners: ['Rohan Sharma'],
        locations: ['Medavakkam, Chennai'],
      });

      const listRes = await fetch(
        `${baseUrl}/api/site-visits?search=Green&lead_owner=Rohan+Sharma&date_from=2026-12-01&date_to=2026-12-31&potential=high&min_rental=10000&max_rental=90000&location=Chennai&sort=score_desc&limit=10&offset=0`
      );
      assert.equal(listRes.status, 200);
      const parsed = capturedFilters[0] as Record<string, unknown>;
      assert.equal(parsed.search, 'Green');
      assert.equal(parsed.lead_owner, 'Rohan Sharma');
      assert.equal(parsed.date_from, '2026-12-01');
      assert.equal(parsed.date_to, '2026-12-31');
      assert.equal(parsed.potential, 'high');
      assert.equal(parsed.min_rental, 10000);
      assert.equal(parsed.max_rental, 90000);
      assert.equal(parsed.location, 'Chennai');
      assert.equal(parsed.sort, 'score_desc');

      const pdfRes = await fetch(`${baseUrl}/api/reports/pdf?type=lead&id=${id}`);
      assert.equal(pdfRes.status, 200);
      assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');
      assert.match(
        pdfRes.headers.get('content-disposition') ?? '',
        /^attachment; filename="halt-and-charge-lead-.*\.pdf"$/
      );
      const pdfBytes = Buffer.from(await pdfRes.arrayBuffer());
      assert.equal(pdfBytes.subarray(0, 5).toString('ascii'), '%PDF-');

      const allPdfRes = await fetch(`${baseUrl}/api/reports/pdf?type=all`);
      assert.equal(allPdfRes.status, 200);
      assert.equal(
        Buffer.from(await allPdfRes.arrayBuffer())
          .subarray(0, 5)
          .toString('ascii'),
        '%PDF-'
      );

      const emptyPdfRes = await fetch(
        `${baseUrl}/api/reports/pdf?type=owner&lead_owner=Nobody`
      );
      assert.equal(emptyPdfRes.status, 404);

      const badRangeRes = await fetch(
        `${baseUrl}/api/reports/pdf?type=date_range&date_from=2026-12-31&date_to=2026-12-01`
      );
      assert.equal(badRangeRes.status, 400);
    });
  });

  it('POST /api/site-visits/upload-photos uploads validated images and returns paths', async () => {
    const mockStorage = makeStubStorage({
      async uploadPhotos(files, submissionId) {
        const id = submissionId ?? crypto.randomUUID();
        assert.equal(files.length, 2);
        return {
          submissionId: id,
          paths: files.map((_, idx) => `${id}/photo-${idx + 1}.jpg`),
        };
      },
    });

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
    const mockStorage = makeStubStorage();
    const mockVisits = makeStubVisits({
      async createSiteVisit(input) {
        inserted.push(input);
        return {
          id: input.id,
          visit_date: input.visit_date,
          created_at: '2026-12-30T05:45:00.000Z',
          photo_count: input.site_photos.length,
        };
      },
    });

    await withServer(
      { storageService: mockStorage, siteVisitService: mockVisits },
      async (baseUrl) => {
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
            site_potential_score: 120,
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
        assert.ok(badBody.fieldErrors.site_potential_score);

        const floatRes = await fetch(`${baseUrl}/api/site-visits`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            submission_id: crypto.randomUUID(),
            visit_date: '2026-12-30',
            lead_owner: 'Rohan Sharma',
            location: 'MG Road, Bengaluru',
            google_maps_link:
              'https://www.google.com/maps?q=12.971600,77.594600',
            site_photos: [`${crypto.randomUUID()}/front.jpg`],
            remarks: 'Float score check.',
            site_potential_score: 50.5,
          }),
        });
        assert.equal(floatRes.status, 400);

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
              'https://www.google.com/maps?q=12.971600,77.594600',
            customer_name: 'Ananya Nair',
            mobile_number: '+91 98765 43210',
            property_name: 'Green Valley Residency',
            site_photos: [`${id}/front.jpg`],
            remarks: 'Corner plot with 40 ft road access.',
            rental_amount: '75,500.50',
            site_potential_score: 82,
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
        assert.equal(saved.site_potential_score, 82);
      }
    );
  });

  it('POST /api/site-visits returns 409 on duplicate submission ID', async () => {
    const id = crypto.randomUUID();
    const mockStorage = makeStubStorage();
    const mockVisits = makeStubVisits({
      async createSiteVisit() {
        throw new AppError(
          409,
          'This site visit report has already been submitted.'
        );
      },
    });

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
              'https://www.google.com/maps?q=12.971600,77.594600',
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
    const mockStorage = makeStubStorage({
      async verifyPhotosExist() {
        return false;
      },
    });

    await withServer({ storageService: mockStorage }, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/site-visits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submission_id: id,
          visit_date: '2026-12-30',
          lead_owner: 'Rohan Sharma',
          location: 'MG Road, Bengaluru',
          google_maps_link:
            'https://www.google.com/maps?q=12.971600,77.594600',
          site_photos: [`${id}/missing.jpg`],
          remarks: 'Missing photo test.',
        }),
      });
      assert.equal(res.status, 400);
    });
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
            'https://www.google.com/maps?q=12.971600,77.594600',
          site_photos: [`${id}/../../etc/passwd.jpg`],
          remarks: 'Traversal test.',
        }),
      });
      assert.equal(res.status, 400);
    });
  });
});
