import QRCode from 'qrcode';

import { verifyUrl } from '@/constants/links';
import type { Certificate } from '@/lib/api/certificates';
import { formatEventDate } from '@/lib/datetime';
import { badgeFor, badgeSvg } from '@/lib/design/badge';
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
  const studentId = snapshot.student_id ? `<p class="id">${escapeHtml(snapshot.student_id)}</p>` : '';

  return `<!doctype html>
<html><head><meta charset="utf-8"><title>${escapeHtml(t.title)} – ${escapeHtml(snapshot.event_title)}</title>
<style>
  @page { size: A4 landscape; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: 'Rubik', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #101010; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { width: 297mm; height: 210mm; padding: 16mm 20mm 14mm; display: flex; flex-direction: column; border: 6mm solid #FFD60A; }
  .top { display: flex; justify-content: space-between; align-items: flex-start; }
  .seal { width: 44mm; height: 44mm; }
  .seal svg { display: block; width: 100%; height: 100%; }
  .kind { font-size: 14pt; font-weight: 500; margin: 7mm 0 1mm; }
  .name { font-size: 44pt; line-height: 1; letter-spacing: -0.045em; margin: 0 0 3mm; font-weight: 900; overflow-wrap: anywhere; }
  .id { font-size: 13pt; font-weight: 700; margin: 0 0 4mm; }
  .lead { font-size: 15pt; margin: 0; }
  .meta { font-size: 12pt; margin: 1.5mm 0 0; }
  .footer { margin-top: auto; display: flex; justify-content: space-between; align-items: flex-end; }
  .sign { border-top: 1px solid #101010; width: 70mm; padding-top: 2mm; font-size: 11pt; }
  .verify { text-align: center; font-size: 8pt; }
  .brand { text-align: right; font-size: 11pt; font-weight: 500; }
  .brand b { display: block; font-size: 24pt; font-weight: 900; letter-spacing: -0.06em; line-height: 1; }
</style></head>
<body><div class="page">
  <div class="top">
    <div class="seal">${badgeSvg(badgeFor(snapshot.event_title))}</div>
    <div class="brand"><b>${strings.appName}</b>${strings.university}</div>
  </div>
  <p class="kind">${escapeHtml(t.title)}. ${escapeHtml(t.presentedTo)}</p>
  <h1 class="name">${name}</h1>
  ${studentId}<p class="lead">${escapeHtml(t.forAttending)} <strong>${escapeHtml(snapshot.event_title)}</strong></p>
  <p class="meta">${escapeHtml(formatEventDate(snapshot.event_starts_at))}, ${escapeHtml(snapshot.venue)}</p>
  <div class="footer">
    <div class="sign">${escapeHtml(snapshot.issuer)}<br>${escapeHtml(t.organizer)}</div>
    <div class="verify">${qrSvg}<br>${escapeHtml(t.verifyAt)}<br>${escapeHtml(serial)}</div>
  </div>
</div></body></html>`;
}
