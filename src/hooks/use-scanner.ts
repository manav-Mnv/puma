// The door scanner's logic, shared by the phone screen and the staff page.
import { useRef, useState } from 'react';

import { useCheckIn, type ScanResult } from '@/lib/api/tickets';
import { buzz } from '@/lib/haptics';
import { errorMessage, strings } from '@/lib/strings';

const TICKET_PREFIX = 'edge:ticket:';

export type ScanOutcome =
  | { kind: 'result'; result: ScanResult }
  /** `code` is the server's error name, or `not_ticket` for another kind of QR code. */
  | { kind: 'error'; code: string; message: string };

export function useScanner(eventId: string) {
  const checkIn = useCheckIn(eventId);
  const [outcome, setOutcome] = useState<ScanOutcome | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [revoked, setRevoked] = useState(false);
  // Camera fires many events per second for the same code; only handle one at a time.
  const busy = useRef(false);

  function finish(next: ScanOutcome) {
    buzz(next.kind === 'error' ? 'error' : next.result.status === 'ok' ? 'success' : 'warning');
    setOutcome(next);
  }

  function submit(code: string) {
    if (busy.current) return;
    busy.current = true;
    checkIn.mutate(code, {
      onSuccess: (result) => finish({ kind: 'result', result }),
      onError: (error) => {
        const name = error instanceof Error ? error.message : '';
        if (name === 'not_event_organizer') {
          setRevoked(true);
          buzz('error');
          return;
        }
        finish({ kind: 'error', code: name, message: errorMessage(error) });
      },
    });
  }

  function onCode(data: string) {
    if (busy.current || outcome) return;
    if (data.toLowerCase().startsWith(TICKET_PREFIX)) return submit(data);
    busy.current = true;
    finish({ kind: 'error', code: 'not_ticket', message: strings.scan.notTicket });
  }

  function next() {
    setOutcome(null);
    setManualCode('');
    busy.current = false;
  }

  return {
    outcome,
    revoked,
    manualCode,
    setManualCode,
    submit,
    onCode,
    next,
    pending: checkIn.isPending,
    /** The send is waiting for the connection to come back. */
    paused: checkIn.isPaused,
  };
}
