import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import {
  detectImageSignature,
  type StorageService,
} from './storage.service';
import type { SiteVisitRecord } from './siteVisit.service';
import { isSafePhotoPath } from './validation.service';

export interface GeneratePdfInput {
  title: string;
  subtitle?: string;
  filename: string;
  visits: SiteVisitRecord[];
  storageService: StorageService;
}

const BRAND_GREEN = '#15803D';
const BRAND_GREEN_LIGHT = '#F0FDF4';
const BRAND_GREEN_BORDER = '#BBF7D0';
const INK_DARK = '#111827';
const INK_MUTED = '#6B7280';
const BORDER_GRAY = '#E5E7EB';
const BG_LIGHT = '#F9FAFB';

function getScoreCategory(score: number): {
  label: string;
  bg: string;
  text: string;
} {
  if (score >= 80) {
    return { label: 'High Potential', bg: '#DCFCE7', text: '#166534' };
  }
  if (score >= 50) {
    return { label: 'Medium Potential', bg: '#FEF3C7', text: '#92400E' };
  }
  if (score >= 25) {
    return { label: 'Low Potential', bg: '#FFEDD5', text: '#9A3412' };
  }
  return { label: 'Very Low Potential', bg: '#FEE2E2', text: '#991B1B' };
}

function formatInrPlain(amount: number): string {
  const hasDecimals = Math.abs(amount - Math.round(amount)) > 0.005;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(amount);
  // Use ASCII "Rs." so PDFKit built-in Helvetica never renders a missing rupee glyph
  return `Rs. ${formatted}`;
}

function formatDatePlain(isoDate: string): string {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  const d = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

function formatGeneratedAt(): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
    timeZoneName: 'short',
  }).format(new Date());
}

const BRAND_LOGO_PATH = path.resolve(__dirname, '..', '..', 'assets', 'logo.jpg');

function drawBrandLogo(
  doc: PDFKit.PDFDocument,
  x: number,
  y: number,
  size: number
): void {
  doc.save();
  doc.roundedRect(x, y, size, size, 6).clip();

  if (fs.existsSync(BRAND_LOGO_PATH)) {
    try {
      // Overscan slightly to trim any outer hairline edge on the source JPEG
      const pad = 2;
      doc.image(BRAND_LOGO_PATH, x - pad, y - pad, {
        width: size + pad * 2,
        height: size + pad * 2,
      });
      doc.restore();
      return;
    } catch {
      // Fall back to vector badge if image fails to decode
    }
  }

  doc.rect(x, y, size, size).fill('#FFFFFF');
  const s = size / 32;
  doc
    .polygon(
      [x + 17.5 * s, y + 6 * s],
      [x + 9 * s, y + 18 * s],
      [x + 15.5 * s, y + 18 * s],
      [x + 14 * s, y + 26 * s],
      [x + 23 * s, y + 14 * s],
      [x + 16.5 * s, y + 14 * s]
    )
    .fill(BRAND_GREEN);
  doc.restore();
}

function resolveGoogleMapsUrl(visit: SiteVisitRecord): string {
  const url = visit.google_maps_link.trim();
  if (url.toLowerCase().includes('google.')) {
    return url;
  }
  if (visit.latitude !== null && visit.longitude !== null) {
    return `https://www.google.com/maps?q=${visit.latitude.toFixed(6)},${visit.longitude.toFixed(6)}`;
  }
  return url;
}

function ensureSpace(
  doc: PDFKit.PDFDocument,
  neededHeight: number,
  margin: number
): void {
  const bottomLimit = doc.page.height - margin - 26;
  if (doc.y + neededHeight > bottomLimit) {
    doc.addPage();
    doc.y = margin;
  }
}

export async function generateSiteVisitsPdf(
  input: GeneratePdfInput
): Promise<Buffer> {
  const margin = 40;
  const doc = new PDFDocument({
    size: 'A4',
    margin,
    bufferPages: true,
    info: {
      Title: input.title,
      Author: 'Halt & Charge — Site Visit Tracker',
      Creator: 'Halt & Charge Site Visit Tracker',
    },
  });

  const chunks: Buffer[] = [];
  const pdfPromise = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const pageWidth = doc.page.width - margin * 2;

  // Branded Header Banner
  const bannerHeight = 82;
  doc.roundedRect(margin, margin, pageWidth, bannerHeight, 10).fill(BRAND_GREEN);
  drawBrandLogo(doc, margin + 16, margin + 20, 42);

  doc
    .font('Helvetica-Bold')
    .fontSize(16)
    .fillColor('#FFFFFF')
    .text('Halt & Charge', margin + 66, margin + 20, {
      width: pageWidth - 200,
    });
  doc
    .font('Helvetica')
    .fontSize(9)
    .fillColor('#DCFCE7')
    .text('Site Visit Tracker  |  Lead Management & Reports', margin + 66, margin + 41, {
      width: pageWidth - 200,
    });

  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#DCFCE7')
    .text('GENERATED ON', margin + pageWidth - 155, margin + 24, {
      width: 140,
      align: 'right',
    });
  doc
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .fillColor('#FFFFFF')
    .text(formatGeneratedAt(), margin + pageWidth - 155, margin + 37, {
      width: 140,
      align: 'right',
    });

  doc.y = margin + bannerHeight + 18;

  // Report Title Block
  doc
    .font('Helvetica-Bold')
    .fontSize(15)
    .fillColor(INK_DARK)
    .text(input.title, margin, doc.y, { width: pageWidth });

  if (input.subtitle) {
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor(INK_MUTED)
      .text(input.subtitle, margin, doc.y + 3, { width: pageWidth });
  }

  doc.moveDown(0.8);

  // Executive Summary Strip for multi-visit reports
  if (input.visits.length > 1) {
    const distinctProps = new Set(
      input.visits
        .map((v) => (v.property_name ?? '').trim().toLowerCase())
        .filter(Boolean)
    );
    const totalRental = input.visits.reduce(
      (sum, v) => sum + (v.rental_amount ?? 0),
      0
    );
    const avgScore = Math.round(
      input.visits.reduce((sum, v) => sum + v.site_potential_score, 0) /
        input.visits.length
    );

    const stripY = doc.y;
    const stripHeight = 52;
    doc
      .roundedRect(margin, stripY, pageWidth, stripHeight, 8)
      .fillAndStroke(BRAND_GREEN_LIGHT, BRAND_GREEN_BORDER);

    const stats = [
      { label: 'TOTAL VISITS', value: String(input.visits.length) },
      { label: 'PROPERTIES', value: String(distinctProps.size) },
      { label: 'TOTAL RENTAL', value: formatInrPlain(totalRental) },
      { label: 'AVG SCORE', value: `${avgScore}%` },
    ];
    const colW = pageWidth / stats.length;
    stats.forEach((stat, idx) => {
      const cx = margin + idx * colW;
      if (idx > 0) {
        doc
          .moveTo(cx, stripY + 11)
          .lineTo(cx, stripY + stripHeight - 11)
          .lineWidth(0.75)
          .strokeColor(BRAND_GREEN_BORDER)
          .stroke();
      }
      doc
        .font('Helvetica-Bold')
        .fontSize(12)
        .fillColor(BRAND_GREEN)
        .text(stat.value, cx + 6, stripY + 12, {
          width: colW - 12,
          align: 'center',
        });
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor(INK_MUTED)
        .text(stat.label, cx + 6, stripY + 30, {
          width: colW - 12,
          align: 'center',
        });
    });

    doc.y = stripY + stripHeight + 16;
  }

  // Visit Sections
  for (let i = 0; i < input.visits.length; i += 1) {
    const visit = input.visits[i];
    if (i > 0) {
      // Keep multi-visit PDFs cleanly structured with a fresh page per visit
      doc.addPage();
      doc.y = margin;
    }

    // Visit Section Header Bar
    const headerY = doc.y;
    const headerH = 38;
    doc
      .roundedRect(margin, headerY, pageWidth, headerH, 7)
      .fillAndStroke(BG_LIGHT, BORDER_GRAY);

    const propTitle = visit.property_name || 'Unnamed Property';
    const badgeLabel =
      input.visits.length > 1
        ? `Visit ${i + 1} of ${input.visits.length}`
        : 'Site Visit Record';

    doc
      .font('Helvetica-Bold')
      .fontSize(11.5)
      .fillColor(INK_DARK)
      .text(propTitle, margin + 12, headerY + 8, {
        width: pageWidth - 150,
        ellipsis: true,
        lineBreak: false,
      });

    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor(INK_MUTED)
      .text(
        `${formatDatePlain(visit.visit_date)}  |  ${badgeLabel}`,
        margin + 12,
        headerY + 22,
        { width: pageWidth - 150, lineBreak: false }
      );

    // Site Potential Score pill on header right
    const score = Math.min(100, Math.max(0, Math.round(visit.site_potential_score)));
    const cat = getScoreCategory(score);
    const pillW = 132;
    const pillX = margin + pageWidth - pillW - 10;
    doc.roundedRect(pillX, headerY + 9, pillW, 20, 10).fill(cat.bg);
    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor(cat.text)
      .text(`${score}%  ${cat.label}`, pillX + 4, headerY + 14.5, {
        width: pillW - 8,
        align: 'center',
        lineBreak: false,
      });

    doc.y = headerY + headerH + 12;

    // 2-Column Metadata Grid (all required & optional fields)
    const mapsUrl = resolveGoogleMapsUrl(visit);
    const fields: Array<{
      label: string;
      value: string;
      link?: string;
      fullWidth?: boolean;
    }> = [
      { label: 'Date of Visit', value: formatDatePlain(visit.visit_date) },
      { label: 'Lead Owner', value: visit.lead_owner },
      { label: 'Hotel / Property Name', value: visit.property_name || 'Not provided' },
      {
        label: 'Rental Amount',
        value:
          visit.rental_amount !== null
            ? formatInrPlain(visit.rental_amount)
            : 'Not applicable',
      },
      { label: 'Customer Name', value: visit.customer_name || 'Not provided' },
      { label: 'Mobile Number', value: visit.mobile_number || 'Not provided' },
      { label: 'Location', value: visit.location, fullWidth: true },
      {
        label: 'GPS Coordinates',
        value:
          visit.latitude !== null && visit.longitude !== null
            ? `${visit.latitude.toFixed(6)}, ${visit.longitude.toFixed(6)}`
            : 'Not captured',
      },
      {
        label: 'Site Potential Score',
        value: `${score}% (${cat.label})`,
      },
      {
        label: 'Google Maps URL',
        value: mapsUrl,
        link: mapsUrl,
        fullWidth: true,
      },
    ];

    const colGap = 12;
    const halfWidth = (pageWidth - colGap) / 2;

    let idx = 0;
    while (idx < fields.length) {
      const f = fields[idx];
      if (f.fullWidth) {
        doc.font('Helvetica-Bold').fontSize(9.5);
        const textH = doc.heightOfString(f.value, { width: pageWidth - 20 });
        const boxH = Math.max(36, textH + 22);
        ensureSpace(doc, boxH + 6, margin);
        const y = doc.y;
        doc
          .roundedRect(margin, y, pageWidth, boxH, 6)
          .fillAndStroke('#FFFFFF', BORDER_GRAY);
        doc
          .font('Helvetica')
          .fontSize(7.5)
          .fillColor(INK_MUTED)
          .text(f.label.toUpperCase(), margin + 10, y + 7, {
            width: pageWidth - 20,
          });
        doc
          .font('Helvetica-Bold')
          .fontSize(9)
          .fillColor(f.link ? BRAND_GREEN : INK_DARK)
          .text(f.value, margin + 10, y + 18, {
            width: pageWidth - 20,
            ...(f.link ? { link: f.link, underline: true } : {}),
          });
        doc.y = y + boxH + 6;
        idx += 1;
      } else {
        const next = fields[idx + 1];
        const pair = next && !next.fullWidth ? [f, next] : [f];
        doc.font('Helvetica-Bold').fontSize(9.5);
        const rowH = Math.max(
          ...pair.map((item) => doc.heightOfString(item.value, { width: halfWidth - 20 }) + 22),
          36
        );
        ensureSpace(doc, rowH + 6, margin);
        const y = doc.y;
        pair.forEach((item, colIdx) => {
          const x = margin + colIdx * (halfWidth + colGap);
          doc
            .roundedRect(x, y, halfWidth, rowH, 6)
            .fillAndStroke('#FFFFFF', BORDER_GRAY);
          doc
            .font('Helvetica')
            .fontSize(7.5)
            .fillColor(INK_MUTED)
            .text(item.label.toUpperCase(), x + 10, y + 7, {
              width: halfWidth - 20,
            });
          doc
            .font('Helvetica-Bold')
            .fontSize(9.5)
            .fillColor(INK_DARK)
            .text(item.value, x + 10, y + 18, {
              width: halfWidth - 20,
            });
        });
        doc.y = y + rowH + 6;
        idx += pair.length;
      }
    }

    // Remarks / Site Observations
    doc.font('Helvetica').fontSize(9.5);
    const remarksH = Math.max(
      46,
      doc.heightOfString(visit.remarks || '-', { width: pageWidth - 20 }) + 26
    );
    ensureSpace(doc, remarksH + 10, margin);
    const ry = doc.y + 4;
    doc
      .roundedRect(margin, ry, pageWidth, remarksH, 6)
      .fillAndStroke(BG_LIGHT, BORDER_GRAY);
    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor(BRAND_GREEN)
      .text('REMARKS / SITE OBSERVATIONS', margin + 10, ry + 8, {
        width: pageWidth - 20,
      });
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor(INK_DARK)
      .text(visit.remarks || '-', margin + 10, ry + 20, {
        width: pageWidth - 20,
        lineGap: 2,
      });
    doc.y = ry + remarksH + 14;

    // Site Photographs Section
    if (visit.site_photos.length > 0) {
      ensureSpace(doc, 32, margin);
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor(INK_DARK)
        .text(
          `Site Photographs (${visit.site_photos.length})`,
          margin,
          doc.y
        );
      doc.moveDown(0.4);

      const photoGap = 10;
      const photoBoxW = (pageWidth - photoGap) / 2;
      const photoBoxH = 165;

      for (let p = 0; p < visit.site_photos.length; p += 2) {
        ensureSpace(doc, photoBoxH + 12, margin);
        const rowY = doc.y;

        for (let col = 0; col < 2; col += 1) {
          const photoIndex = p + col;
          if (photoIndex >= visit.site_photos.length) break;

          const x = margin + col * (photoBoxW + photoGap);
          doc
            .roundedRect(x, rowY, photoBoxW, photoBoxH, 6)
            .fillAndStroke('#F3F4F6', BORDER_GRAY);

          const storagePath = visit.site_photos[photoIndex];
          let embedded = false;
          let fallbackLabel = 'Photograph unavailable';

          if (isSafePhotoPath(storagePath)) {
            const photo = await input.storageService
              .getPhoto(storagePath)
              .catch(() => null);

            if (photo?.data?.length) {
              const sig = detectImageSignature(photo.data);
              if (
                sig &&
                (sig.mimeType === 'image/jpeg' || sig.mimeType === 'image/png')
              ) {
                try {
                  doc.save();
                  doc
                    .roundedRect(x + 4, rowY + 4, photoBoxW - 8, photoBoxH - 22, 4)
                    .clip();
                  doc.image(photo.data, x + 4, rowY + 4, {
                    fit: [photoBoxW - 8, photoBoxH - 22],
                    align: 'center',
                    valign: 'center',
                  });
                  doc.restore();
                  embedded = true;
                } catch {
                  fallbackLabel = 'Could not render image preview';
                }
              } else if (sig) {
                fallbackLabel = `Photo ${photoIndex + 1} (${sig.extension.toUpperCase()}) — view in app`;
              }
            }
          }

          if (!embedded) {
            doc
              .font('Helvetica')
              .fontSize(8.5)
              .fillColor(INK_MUTED)
              .text(fallbackLabel, x + 10, rowY + photoBoxH / 2 - 10, {
                width: photoBoxW - 20,
                align: 'center',
              });
          }

          doc
            .font('Helvetica')
            .fontSize(7.5)
            .fillColor(INK_MUTED)
            .text(`Photo ${photoIndex + 1}`, x + 8, rowY + photoBoxH - 14, {
              width: photoBoxW - 16,
              align: 'center',
            });
        }

        doc.y = rowY + photoBoxH + 10;
      }
    }

    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor('#9CA3AF')
      .text(`Record ID: ${visit.id}`, margin, doc.y + 4, {
        width: pageWidth,
      });
  }

  // Add footer page numbers across all buffered pages
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i += 1) {
    doc.switchToPage(i);
    const footerY = doc.page.height - margin + 6;
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor(INK_MUTED)
      .text(
        'Halt & Charge  |  Site Visit Tracker',
        margin,
        footerY,
        { width: pageWidth / 2, lineBreak: false }
      );
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor(INK_MUTED)
      .text(
        `Page ${i + 1} of ${range.count}`,
        margin + pageWidth / 2,
        footerY,
        { width: pageWidth / 2, align: 'right', lineBreak: false }
      );
  }

  doc.end();
  return pdfPromise;
}
