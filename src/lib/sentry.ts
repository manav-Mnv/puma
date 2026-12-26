import * as Sentry from '@sentry/react-native';

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RE = /(?:\+?\d[\d\s-]{8,14}\d)/g;
const STUDENT_ID_RE = /\b\d{2}[A-Z]{2,4}\d{5,8}\b/gi;
const TICKET_CODE_RE = /\b[0-9a-f]{32}\b/gi;
const QUERY_SECRET_RE = /([?&](?:c|code|ticket|token|email|phone|name|student_?id)=)[^&#]*/gi;

const SENSITIVE_KEYS = /^(?:name|full_?name|email|personal_?email|parul_?email|phone|mobile|student_?id|enrollment|ticket_?code|code|checkin_?code)$/i;

/** Scrub emails, phone numbers, student IDs, and ticket codes from a string. */
export function scrubText(value: string): string {
  return value
    .replace(QUERY_SECRET_RE, '$1[redacted]')
    .replace(EMAIL_RE, '[redacted-email]')
    .replace(TICKET_CODE_RE, '[redacted-ticket]')
    .replace(STUDENT_ID_RE, '[redacted-id]')
    .replace(PHONE_RE, '[redacted-phone]');
}

function scrubValue(value: unknown, depth = 0): unknown {
  if (depth > 6) return '[redacted]';
  if (typeof value === 'string') return scrubText(value);
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.test(k)) {
        out[k] = '[redacted]';
      } else {
        out[k] = scrubValue(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

/** Remove student details (name, email, phone, student ID, ticket codes) before sending to Sentry. */
export function scrubEvent<T extends Sentry.ErrorEvent>(event: T): T {
  const next: T = { ...event };

  // Never attach identifying user fields.
  if (next.user) {
    next.user = next.user.id ? { id: '[redacted]' } : undefined;
  }

  if (next.message) next.message = scrubText(next.message);

  if (next.request) {
    next.request = {
      ...next.request,
      url: next.request.url ? scrubText(next.request.url) : next.request.url,
      query_string: typeof next.request.query_string === 'string'
        ? scrubText(next.request.query_string)
        : next.request.query_string,
      headers: undefined,
      cookies: undefined,
      data: next.request.data ? scrubValue(next.request.data) : undefined,
    };
  }

  if (next.exception?.values) {
    next.exception = {
      ...next.exception,
      values: next.exception.values.map((ex) => ({
        ...ex,
        value: ex.value ? scrubText(ex.value) : ex.value,
      })),
    };
  }

  if (next.breadcrumbs) {
    next.breadcrumbs = next.breadcrumbs.map((b) => ({
      ...b,
      message: b.message ? scrubText(b.message) : b.message,
      data: b.data ? (scrubValue(b.data) as Record<string, unknown>) : b.data,
    }));
  }

  if (next.extra) {
    next.extra = scrubValue(next.extra) as Record<string, unknown>;
  }

  if (next.tags) {
    next.tags = scrubValue(next.tags) as Record<string, string | number | boolean>;
  }

  return next;
}

let initialized = false;

/** Start Sentry only when EXPO_PUBLIC_SENTRY_DSN is set. Safe on web and Android. */
export function initSentry(): boolean {
  if (initialized) return true;
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim();
  if (!dsn) return false;

  Sentry.init({
    dsn,
    sendDefaultPii: false,
    beforeSend: (event) => scrubEvent(event),
  });
  initialized = true;
  return true;
}

export { Sentry };
