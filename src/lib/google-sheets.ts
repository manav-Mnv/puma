/**
 * Makes a Google Sheet in the person's own Drive, from the browser (ADR-026). Website only.
 * The access token is used for one export and is never saved.
 */
const CLIENT_ID = '187394151795-tihs27gvdqll7q6t8utu027tem2h9hl2.apps.googleusercontent.com';
/** Only files this app makes, never the rest of the person's Drive. */
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const SCRIPT = 'https://accounts.google.com/gsi/client';
const CREATE = 'https://sheets.googleapis.com/v4/spreadsheets?fields=spreadsheetUrl';

export type SheetProblem = 'unreachable' | 'popup_blocked' | 'popup_closed' | 'denied' | 'failed';

export class SheetError extends Error {
  problem: SheetProblem;
  constructor(problem: SheetProblem) {
    super(problem);
    this.problem = problem;
  }
}

type TokenReply = { access_token?: string; error?: string };
type Oauth = {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    include_granted_scopes: boolean;
    callback: (reply: TokenReply) => void;
    error_callback: (error: { type: string }) => void;
  }): { requestAccessToken(): void };
  hasGrantedAllScopes(reply: TokenReply, scope: string): boolean;
};

const oauth = () => (globalThis as { google?: { accounts?: { oauth2?: Oauth } } }).google?.accounts?.oauth2;

let loading: Promise<void> | null = null;

/** Loads Google's script ahead of the press. A failed load can be tried again. */
export function loadGoogle(): Promise<void> {
  if (oauth()) return Promise.resolve();
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new SheetError('unreachable'));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/**
 * Opens Google's window and gives back the token. Call it straight from the press,
 * with no wait before it, or the browser blocks the window.
 */
export function askGoogle(): Promise<string> {
  const google = oauth();
  if (!google) {
    loadGoogle().catch(() => {});
    return Promise.reject(new SheetError('unreachable'));
  }
  return new Promise((resolve, reject) => {
    google
      .initTokenClient({
        client_id: CLIENT_ID,
        scope: SCOPE,
        include_granted_scopes: false,
        callback: (reply) => {
          if (reply.access_token && google.hasGrantedAllScopes(reply, SCOPE)) resolve(reply.access_token);
          else reject(new SheetError(!reply.error || reply.error === 'access_denied' ? 'denied' : 'failed'));
        },
        error_callback: ({ type }) =>
          reject(
            new SheetError(
              type === 'popup_failed_to_open' ? 'popup_blocked' : type === 'popup_closed' ? 'popup_closed' : 'failed',
            ),
          ),
      })
      .requestAccessToken();
  });
}

/** `stringValue` keeps text as text, so "=1+1" typed by a student is never run as a formula. */
const cell = (value: unknown) => ({
  userEnteredValue: typeof value === 'number' ? { numberValue: value } : { stringValue: String(value ?? '') },
});

/** Makes one sheet with a header row and gives back its address. */
export async function createSheet(token: string, title: string, rows: Record<string, unknown>[]): Promise<string> {
  const headers = Object.keys(rows[0]);
  const rowData = [headers, ...rows.map((row) => headers.map((h) => row[h]))].map((values) => ({
    values: values.map(cell),
  }));
  const response = await fetch(CREATE, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      properties: { title },
      sheets: [
        {
          properties: {
            gridProperties: { rowCount: rowData.length, columnCount: headers.length, frozenRowCount: 1 },
          },
          data: [{ rowData }],
        },
      ],
    }),
  });
  if (!response.ok) throw new SheetError('failed');
  const { spreadsheetUrl } = (await response.json()) as { spreadsheetUrl?: string };
  if (!spreadsheetUrl) throw new SheetError('failed');
  return spreadsheetUrl;
}

/** False when the browser blocks the new tab. */
export function openInNewTab(url: string): boolean {
  const tab = window.open('', '_blank');
  if (!tab) return false;
  tab.opener = null;
  tab.location.href = url;
  return true;
}
