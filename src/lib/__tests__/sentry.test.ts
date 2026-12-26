import type { ErrorEvent } from '@sentry/react-native';
import { scrubEvent, scrubText } from '../sentry';

describe('sentry PII scrubbing', () => {
  it('removes name, email, phone, student ID, and ticket codes from an event', () => {
    const ticket = '0123456789abcdef0123456789abcdef';
    const raw: ErrorEvent = {
      type: undefined,
      message: `Check-in failed for (ravi@paruluniversity.ac.in, 25UG030303, 9876543210, ticket ${ticket})`,
      user: {
        id: 'user-123',
        email: 'ravi@paruluniversity.ac.in',
        username: 'Ravi Shah',
      },
      request: {
        url: `https://edge-parul.workers.dev/checkin/abc?c=${ticket}&email=ravi@paruluniversity.ac.in`,
        query_string: `c=${ticket}&phone=9876543210`,
      },
      extra: {
        full_name: 'Ravi Shah',
        email: 'ravi@paruluniversity.ac.in',
        ticket_code: ticket,
        note: 'safe context',
      },
      breadcrumbs: [
        {
          message: `Opened /checkin/abc?code=${ticket}`,
          data: { url: `https://example.com/?student_id=25UG030303` },
        },
      ],
    };

    const scrubbed = scrubEvent(raw);
    const json = JSON.stringify(scrubbed);

    expect(json).not.toContain('ravi@paruluniversity.ac.in');
    expect(json).not.toContain('Ravi Shah');
    expect(json).not.toContain('25UG030303');
    expect(json).not.toContain('9876543210');
    expect(json).not.toContain(ticket);
    expect(scrubbed.user?.email).toBeUndefined();
    expect(scrubbed.user?.username).toBeUndefined();
    expect(scrubbed.extra?.note).toBe('safe context');
  });

  it('redacts query params in URLs', () => {
    expect(scrubText('/checkin/123?c=secret&email=a@b.com')).toBe(
      '/checkin/123?c=[redacted]&email=[redacted]'
    );
  });
});
