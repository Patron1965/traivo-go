import { ORDER_STATUS_LABELS, type Order, type SubStep, type Deviation } from '../types';

/**
 * HTML report templates for PDF export (rendered by expo-print). All copy is in
 * Swedish to match the app. Builders take already-computed, plain data so they
 * stay decoupled from screen-local query/state shapes.
 */

function esc(value: unknown): string {
  if (value == null) return '';
  return String(value).replace(/[&<>"']/g, (c) => {
    switch (c) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      default: return '&#39;';
    }
  });
}

function formatTimestamp(d: Date): string {
  return d.toLocaleString('sv-SE', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const CSS = `
  * { box-sizing: border-box; }
  body { font-family: -apple-system, 'Helvetica Neue', Arial, sans-serif; color: #1f2933; margin: 0; padding: 32px; font-size: 13px; line-height: 1.5; }
  .doc-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #16a34a; padding-bottom: 16px; margin-bottom: 20px; }
  .doc-header h1 { font-size: 22px; margin: 0; color: #0f172a; }
  .doc-header .sub { color: #64748b; font-size: 12px; margin-top: 4px; }
  .brand { font-weight: 700; color: #16a34a; font-size: 16px; letter-spacing: 0.5px; }
  h2 { font-size: 14px; margin: 22px 0 8px; color: #0f172a; border-left: 4px solid #16a34a; padding-left: 8px; }
  .kpis { display: flex; gap: 10px; flex-wrap: wrap; }
  .kpi { flex: 1; min-width: 110px; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; }
  .kpi .v { font-size: 20px; font-weight: 700; color: #0f172a; }
  .kpi .l { color: #64748b; font-size: 10px; text-transform: uppercase; letter-spacing: 0.4px; }
  table { width: 100%; border-collapse: collapse; margin: 6px 0; }
  th, td { text-align: left; padding: 7px 10px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
  th { background: #f1f5f9; font-size: 10px; text-transform: uppercase; letter-spacing: 0.4px; color: #475569; }
  td.num, th.num { text-align: right; }
  .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; background: #ecfdf5; color: #16a34a; }
  .badge.warn { background: #fff7ed; color: #c2410c; }
  .badge.danger { background: #fef2f2; color: #dc2626; }
  .photos { display: flex; flex-wrap: wrap; gap: 8px; }
  .photo-item { width: 150px; }
  .photo-item img { width: 150px; height: 150px; object-fit: cover; border-radius: 8px; border: 1px solid #e2e8f0; }
  .photo-cap { font-size: 10px; color: #64748b; margin-top: 2px; }
  .muted { color: #94a3b8; }
  .comment-box { border: 1px solid #e2e8f0; border-left: 4px solid #16a34a; border-radius: 6px; padding: 12px; background: #f8fafc; white-space: pre-wrap; }
  .doc-footer { margin-top: 28px; padding-top: 12px; border-top: 1px solid #e2e8f0; color: #94a3b8; font-size: 10px; text-align: center; }
`;

function wrapPage(title: string, subtitle: string, body: string, generatedAt: Date): string {
  return `<!DOCTYPE html><html lang="sv"><head><meta charset="utf-8" />` +
    `<meta name="viewport" content="width=device-width, initial-scale=1" /><style>${CSS}</style></head><body>` +
    `<header class="doc-header"><div><h1>${esc(title)}</h1>` +
    (subtitle ? `<div class="sub">${esc(subtitle)}</div>` : '') +
    `</div><div class="brand">Traivo Go</div></header>` +
    body +
    `<footer class="doc-footer">Genererad ${esc(formatTimestamp(generatedAt))} · Traivo Go</footer>` +
    `</body></html>`;
}

function kpi(value: string | number, label: string): string {
  return `<div class="kpi"><div class="v">${esc(value)}</div><div class="l">${esc(label)}</div></div>`;
}

// ---------------------------------------------------------------------------
// Per-order summary
// ---------------------------------------------------------------------------

export interface OrderSummaryReportData {
  order: Order;
  subSteps: SubStep[];
  deviations: Deviation[];
  utfordaCount: number;
  ejUtfordaCount: number;
  tillagdaCount: number;
  photoUris: string[];
  docPhotos: { base64Data: string; tag: string | null; contextLabel: string | null }[];
  timeOnSiteText: string;
  performer: string;
  comment: string;
  generatedAt: Date;
}

export function buildOrderSummaryHtml(d: OrderSummaryReportData): string {
  const { order } = d;
  const addressLine = [order.address, [order.postalCode, order.city].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(', ');
  const statusLabel = ORDER_STATUS_LABELS[order.status] || order.status;
  const subtitle = [order.customerName, addressLine, `Status: ${statusLabel}`].filter(Boolean).join(' · ');

  const kpis = `<div class="kpis">` +
    kpi(d.utfordaCount, 'Utförda') +
    kpi(d.ejUtfordaCount, 'Ej utförda') +
    kpi(d.tillagdaCount, 'Tillagda') +
    kpi(d.deviations.length, 'Avvikelser') +
    kpi(d.photoUris.length + d.docPhotos.length, 'Foton') +
    kpi(d.timeOnSiteText, 'Tid på plats') +
    `</div>`;

  const metaTable = `<table><tbody>` +
    `<tr><th>Utförare</th><td>${esc(d.performer)}</td></tr>` +
    `<tr><th>Status</th><td>${esc(statusLabel)}</td></tr>` +
    `</tbody></table>`;

  let tasks = '';
  if (d.subSteps.length > 0) {
    const rows = d.subSteps
      .map((step) => {
        const badge = step.completed
          ? `<span class="badge">Utförd</span>`
          : `<span class="badge warn">Ej utförd</span>`;
        const name = step.name || step.articleName || '—';
        return `<tr><td>${esc(name)}</td><td>${esc(step.articleName || '')}</td><td>${badge}</td></tr>`;
      })
      .join('');
    tasks = `<h2>Uppgifter</h2><table><thead><tr><th>Uppgift</th><th>Artikel</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  let deviationsHtml = '';
  if (d.deviations.length > 0) {
    const rows = d.deviations
      .map((dev) => `<tr><td>${esc(dev.category || 'Avvikelse')}</td><td>${esc(dev.description || '')}</td></tr>`)
      .join('');
    deviationsHtml = `<h2>Avvikelser</h2><table><thead><tr><th>Kategori</th><th>Beskrivning</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  let photosHtml = '';
  const photoItems: string[] = [];
  for (const p of d.docPhotos) {
    const cap = [p.tag, p.contextLabel].filter(Boolean).join(' · ');
    photoItems.push(
      `<div class="photo-item"><img src="data:image/jpeg;base64,${esc(p.base64Data)}" />` +
        (cap ? `<div class="photo-cap">${esc(cap)}</div>` : '') +
        `</div>`,
    );
  }
  for (const uri of d.photoUris) {
    photoItems.push(`<div class="photo-item"><img src="${esc(uri)}" /></div>`);
  }
  if (photoItems.length > 0) {
    photosHtml = `<h2>Foton</h2><div class="photos">${photoItems.join('')}</div>`;
  }

  const commentText = d.comment.trim();
  const commentHtml = commentText
    ? `<h2>Kommentar</h2><div class="comment-box">${esc(commentText)}</div>`
    : '';

  const body = `<h2>Översikt</h2>${kpis}${metaTable}${tasks}${deviationsHtml}${photosHtml}${commentHtml}`;
  return wrapPage(`Orderrapport ${order.orderNumber}`, subtitle, body, d.generatedAt);
}

// ---------------------------------------------------------------------------
// Day report
// ---------------------------------------------------------------------------

export interface DayReportOrderRow {
  orderNumber: string;
  customerName: string;
  address: string;
  statusLabel: string;
}

export interface DayReportReportData {
  dateLabel: string;
  total: number;
  finishedCount: number;
  impossibleCount: number;
  remainingCount: number;
  plannedCount: number;
  inProgressCount: number;
  percentage: number;
  estimatedMin: number;
  actualMin: number;
  photos: number;
  signatures: number;
  typeMap: Record<string, number>;
  materials: { orderNumber: string; name: string; quantity: number; unit: string }[];
  orders: DayReportOrderRow[];
  generatedAt: Date;
}

export function buildDayReportHtml(d: DayReportReportData): string {
  const kpis = `<div class="kpis">` +
    kpi(`${d.finishedCount}/${d.total}`, 'Slutförda') +
    kpi(`${d.percentage}%`, 'Andel klara') +
    kpi(d.remainingCount, 'Kvar') +
    kpi(d.impossibleCount, 'Omöjliga') +
    `</div>`;

  const timeKpis = `<div class="kpis">` +
    kpi(d.estimatedMin > 0 ? `${d.estimatedMin} min` : '–', 'Beräknad tid') +
    kpi(d.actualMin > 0 ? `${d.actualMin} min` : '–', 'Faktisk tid') +
    kpi(d.photos, 'Foton') +
    kpi(d.signatures, 'Signaturer') +
    `</div>`;

  const typeEntries = Object.entries(d.typeMap);
  let typesHtml = '';
  if (typeEntries.length > 0) {
    const rows = typeEntries
      .map(([type, count]) => `<tr><td>${esc(type)}</td><td class="num">${esc(count)}</td></tr>`)
      .join('');
    typesHtml = `<h2>Jobbtyper</h2><table><thead><tr><th>Typ</th><th class="num">Antal</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  let materialsHtml = '';
  if (d.materials.length > 0) {
    const rows = d.materials
      .map(
        (m) =>
          `<tr><td>${esc(m.name)}</td><td>${esc(m.orderNumber)}</td><td class="num">${esc(m.quantity)} ${esc(m.unit)}</td></tr>`,
      )
      .join('');
    materialsHtml = `<h2>Material</h2><table><thead><tr><th>Artikel</th><th>Order</th><th class="num">Mängd</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  let ordersHtml = '';
  if (d.orders.length > 0) {
    const rows = d.orders
      .map(
        (o) =>
          `<tr><td>${esc(o.orderNumber)}</td><td>${esc(o.customerName)}</td><td>${esc(o.address)}</td><td>${esc(o.statusLabel)}</td></tr>`,
      )
      .join('');
    ordersHtml = `<h2>Uppdrag</h2><table><thead><tr><th>Ordernr</th><th>Kund</th><th>Adress</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  const body = `<h2>Sammanfattning</h2>${kpis}${timeKpis}${typesHtml}${materialsHtml}${ordersHtml}`;
  return wrapPage('Dagsrapport', d.dateLabel, body, d.generatedAt);
}

// ---------------------------------------------------------------------------
// Customer change-request reports
// ---------------------------------------------------------------------------

export interface CustomerReportRow {
  categoryLabel: string;
  statusLabel: string;
  severityLabel: string;
  description: string;
  customerName?: string;
  objectName?: string;
  createdAt: string;
  reviewedBy?: string;
  reviewNotes?: string;
}

export interface CustomerReportsReportData {
  rows: CustomerReportRow[];
  counts: { new: number; reviewed: number; resolved: number; rejected: number };
  generatedAt: Date;
}

export function buildCustomerReportsHtml(d: CustomerReportsReportData): string {
  const kpis = `<div class="kpis">` +
    kpi(d.counts.new, 'Nya') +
    kpi(d.counts.reviewed, 'Granskade') +
    kpi(d.counts.resolved, 'Lösta') +
    kpi(d.counts.rejected, 'Avvisade') +
    `</div>`;

  let tableHtml = '<p class="muted">Inga kundrapporter.</p>';
  if (d.rows.length > 0) {
    const rows = d.rows
      .map((r) => {
        const info = [r.customerName, r.objectName].filter(Boolean).join(' · ');
        const review = [r.reviewedBy, r.reviewNotes].filter(Boolean).join(': ');
        return (
          `<tr>` +
          `<td>${esc(r.createdAt)}</td>` +
          `<td>${esc(r.categoryLabel)}</td>` +
          `<td>${esc(r.severityLabel)}</td>` +
          `<td>${esc(r.statusLabel)}</td>` +
          `<td>${esc(r.description)}${info ? `<br /><span class="muted">${esc(info)}</span>` : ''}${review ? `<br /><span class="muted">Granskning: ${esc(review)}</span>` : ''}</td>` +
          `</tr>`
        );
      })
      .join('');
    tableHtml =
      `<table><thead><tr><th>Datum</th><th>Kategori</th><th>Allvarlighet</th><th>Status</th><th>Beskrivning</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  const body = `<h2>Översikt</h2>${kpis}<h2>Rapporter</h2>${tableHtml}`;
  return wrapPage('Kundrapporter', '', body, d.generatedAt);
}
