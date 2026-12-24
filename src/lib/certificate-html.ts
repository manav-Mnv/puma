import QRCode from 'qrcode';

import { verifyUrl } from '@/constants/links';
import type { Certificate } from '@/lib/api/certificates';
import { weaveSvg } from '@/lib/design/weave';
import { formatEventDate } from '@/lib/datetime';
import { strings } from '@/lib/strings';

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/**
 * Printable A4-landscape certificate (PRD §11: name, ID, event, date, issuer,
 * signature line, verification QR). Used for "Download PDF" on web and native.
 */
export async function certificateHtml(certificate: Certificate): Promise<string> {
  const { snapshot, serial } = certificate;
  const t = strings.certificate;
  const qrSvg = await QRCode.toString(verifyUrl(serial), { type: 'svg', margin: 0, width: 120 });
  const name = escapeHtml(snapshot.student_name ?? '');
  const studentId = snapshot.student_id ? ` (${escapeHtml(snapshot.student_id)})` : '';

  return `<!doctype html>
<html><head><meta charset="utf-8"><title>${escapeHtml(t.title)} – ${escapeHtml(snapshot.event_title)}</title>
<style>
  @page { size: A4 landscape; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: 'Anek Latin', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1B1446; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { width: 297mm; height: 210mm; display: flex; flex-direction: column; }
  .cloth { height: 37mm; flex: none; }
  .cloth svg { display: block; width: 100%; height: 100%; }
  .frame { flex: 1; padding: 14mm 20mm; display: flex; flex-direction: column; }
  .brand { font-weight: 700; font-size: 14pt; }
  h1 { font-size: 30pt; margin: 6mm 0 4mm; font-weight: 700; }
  .lead { font-size: 13pt; margin: 0; }
  .name { font-size: 28pt; margin: 3mm 0; font-weight: 800; }
  .event { font-size: 18pt; margin: 1mm 0; font-weight: 700; color: #A8102F; }
  .meta { font-size: 11pt; color: #444; margin: 0; }
  .footer { margin-top: auto; display: flex; justify-content: space-between; align-items: flex-end; }
  .sign { border-top: 1px solid #1B1446; width: 70mm; padding-top: 2mm; font-size: 11pt; }
  .verify { text-align: center; font-size: 8pt; color: #444; }
</style></head>
<body><div class="page"><div class="cloth">${weaveSvg(serial, 64, 8)}</div><div class="frame">
  <div class="brand">${strings.appName}, ${strings.university}</div>
  <h1>${escapeHtml(t.title)}</h1>
  <p class="lead">${escapeHtml(t.presentedTo)}</p>
  <p class="name">${name}${studentId}</p>
  <p class="lead">${escapeHtml(t.forAttending)}</p>
  <p class="event">${escapeHtml(snapshot.event_title)}</p>
  <p class="meta">${escapeHtml(formatEventDate(snapshot.event_starts_at))}, ${escapeHtml(snapshot.venue)}</p>
  <div class="footer">
    <div class="sign">${escapeHtml(snapshot.issuer)}<br>${escapeHtml(t.organizer)}</div>
    <div class="verify">${qrSvg}<br>${escapeHtml(t.verifyAt)}<br>${escapeHtml(serial)}</div>
  </div>
</div></div></body></html>`;
}
