/**
 * Makes a Google Sheet in the person's own Drive, from the browser (ADR-026). Website only.
 * The access token is used for one export and is never saved.
 */
const CLIENT_ID = '187394151795-tihs27gvdqll7q6t8utu027tem2h9hl2.apps.googleusercontent.com';
/** Only files this app makes, never the rest of the person's Drive. */
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const SCRIPT = 'https://accounts.google.com/gsi/client';
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';

const rgb = (hex: string) => ({
  rgbColor: {
    red: parseInt(hex.slice(1, 3), 16) / 255,
    green: parseInt(hex.slice(3, 5), 16) / 255,
    blue: parseInt(hex.slice(5, 7), 16) / 255,
  },
});
const HEADER = rgb('#FFD60A');
const STRIPES = { firstBandColorStyle: rgb('#FFFFFF'), secondBandColorStyle: rgb('#FFF8D9') };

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

/** Wide enough for the longest text and the header's filter button, within limits. */
const width = (values: unknown[]) => ({
  pixelSize: Math.min(320, Math.max(90, 40 + 7 * values.reduce<number>((n, v) => Math.max(n, String(v ?? '').length), 0))),
});

/**
 * Stripes and filter buttons can only be added to a sheet that exists. A failure here
 * leaves a plain sheet with all its rows, which is still worth opening.
 */
async function decorate(headers: Record<string, string>, id: string, rows: number, columns: number) {
  const range = { sheetId: 0, startRowIndex: 0, endRowIndex: rows, startColumnIndex: 0, endColumnIndex: columns };
  await fetch(`${SHEETS}/${id}:batchUpdate`, {
    method: 'POST',
    headers,
    // The sheet already exists, so a slow answer here must not hold up opening it.
    signal: AbortSignal.timeout?.(3000),
    body: JSON.stringify({
      requests: [
        { addBanding: { bandedRange: { range, rowProperties: { headerColorStyle: HEADER, ...STRIPES } } } },
        { setBasicFilter: { filter: { range } } },
      ],
    }),
  }).catch(() => {});
}

/** Makes one sheet laid out as a table, with a header row, and gives back its address. */
export async function createSheet(token: string, title: string, rows: Record<string, unknown>[]): Promise<string> {
  const columns = Object.keys(rows[0]);
  const table = [columns, ...rows.map((row) => columns.map((c) => row[c]))];
  const rowData = table.map((values, i) => ({
    values: values.map((value) =>
      i ? cell(value) : { ...cell(value), userEnteredFormat: { backgroundColorStyle: HEADER, textFormat: { bold: true } } },
    ),
  }));
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  const response = await fetch(`${SHEETS}?fields=spreadsheetId,spreadsheetUrl`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      properties: { title },
      sheets: [
        {
          properties: {
            sheetId: 0,
            gridProperties: { rowCount: rowData.length, columnCount: columns.length, frozenRowCount: 1 },
          },
          data: [{ rowData, columnMetadata: columns.map((_, i) => width(table.map((values) => values[i]))) }],
        },
      ],
    }),
  });
  if (!response.ok) throw new SheetError('failed');
  const made = (await response.json()) as { spreadsheetId?: string; spreadsheetUrl?: string };
  if (!made.spreadsheetUrl) throw new SheetError('failed');
  if (made.spreadsheetId) await decorate(headers, made.spreadsheetId, rowData.length, columns.length);
  return made.spreadsheetUrl;
}

/** False when the browser blocks the new tab. */
export function openInNewTab(url: string): boolean {
  const tab = window.open('', '_blank');
  if (!tab) return false;
  tab.opener = null;
  tab.location.href = url;
  return true;
}
