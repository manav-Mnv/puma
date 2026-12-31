// The words of one line of the change log, for both looks.
import type { LogEntry } from '@/lib/api/admin';
import { formatDateTime } from '@/lib/datetime';
import { strings } from '@/lib/strings';

const t = strings.log;
const roles: Record<string, string> = strings.admin.roles;
type Change = { from?: string; to?: string };

/** Changes that are about a person; their name stands before what it is about. */
const ABOUT_PERSON = [
  'role_changed',
  'student_id_changed',
  'batch_changed',
  'team_added',
  'team_removed',
  'club_member_added',
  'club_member_removed',
  'helper_added',
  'helper_removed',
  'helper_role_changed',
  'admin_scope_added',
  'admin_scope_removed',
  'certificate_give',
  'certificate_withhold',
  'certificate_decision_cleared',
];

/** Who or what the change is about. */
export function aboutLine(entry: LogEntry): string {
  const person = ABOUT_PERSON.includes(entry.action) ? (entry.person_name ?? t.deleted) : null;
  // A download stores the word "event" where other changes store a name.
  const subject = entry.action === 'list_downloaded' ? null : entry.subject;
  return [person, subject].filter(Boolean).join(', ');
}

/** What changed, one line for each thing. */
export function describe(entry: LogEntry): string[] {
  const d = entry.details as Record<string, unknown>;
  const lines: string[] = [];
  if (entry.action === 'role_changed') {
    lines.push(t.change(roles[String(d.from)] ?? '', roles[String(d.to)] ?? ''));
    if (d.department) lines.push(String(d.department));
  } else if (entry.action === 'student_id_changed') {
    lines.push(d.freed ? t.freedId : t.updatedId(String(d.from_ending ?? ''), String(d.to_ending ?? '')));
  } else if (['club_department_changed', 'batch_changed', 'helper_limit_changed'].includes(entry.action)) {
    lines.push(t.change(String(d.from ?? t.none), String(d.to ?? t.none)));
  } else if (entry.action.startsWith('helper_')) {
    if (d.role) lines.push(t.teamRoles[String(d.role)] ?? String(d.role));
    if (d.team_lead) lines.push(t.teamLead);
  } else if (entry.action === 'list_downloaded') {
    lines.push(t.listed(Number(d.rows ?? 0)));
  } else if (entry.action === 'event_edited') {
    for (const [field, label] of Object.entries(t.fields)) {
      const change = d[field] as Change | true | undefined;
      if (change === true) lines.push(label);
      else if (change) {
        const show = (v = '') => (field.endsWith('_at') ? formatDateTime(v) : v);
        lines.push(`${label}: ${t.change(show(change.from), show(change.to))}`);
      }
    }
  }
  if (d.reason) lines.push(String(d.reason));
  if (d.remarks) lines.push(String(d.remarks));
  return lines;
}
