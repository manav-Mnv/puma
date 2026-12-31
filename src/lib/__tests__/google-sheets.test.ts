import { askGoogle, createSheet, loadGoogle, openInNewTab } from '../google-sheets';

type Config = {
  client_id: string;
  scope: string;
  include_granted_scopes: boolean;
  callback: (reply: { access_token?: string; error?: string }) => void;
  error_callback: (error: { type: string }) => void;
};

const scope = 'https://www.googleapis.com/auth/drive.file';
const global_ = globalThis as unknown as Record<string, unknown>;

/** A stand-in for Google's script; `reply` answers as the person in Google's window would. */
function google(reply: (config: Config) => void, granted = true) {
  const request = jest.fn();
  const init = jest.fn((config: Config) => ({
    requestAccessToken: () => {
      request();
      reply(config);
    },
  }));
  global_.google = { accounts: { oauth2: { initTokenClient: init, hasGrantedAllScopes: () => granted } } };
  return { init, request };
}

const original = { fetch: global_.fetch, document: global_.document, window: global_.window };
afterEach(() => {
  delete global_.google;
  Object.assign(global_, original);
});

test('the script is added once, and a failed load can be tried again', async () => {
  const added: { src: string; onerror: () => void; onload: () => void; remove: jest.Mock }[] = [];
  global_.document = {
    createElement: () => ({ remove: jest.fn() }),
    head: { appendChild: (s: (typeof added)[number]) => added.push(s) },
  };
  const first = loadGoogle();
  expect(loadGoogle()).toBe(first);
  expect(added).toHaveLength(1);
  expect(added[0].src).toBe('https://accounts.google.com/gsi/client');
  added[0].onerror();
  await expect(first).rejects.toMatchObject({ problem: 'unreachable' });
  expect(added[0].remove).toHaveBeenCalled();
  const second = loadGoogle();
  added[1].onload();
  await expect(second).resolves.toBeUndefined();
});

test('asks only for files this app makes, before any wait', async () => {
  const { init, request } = google((c) => c.callback({ access_token: 'token-1' }));
  const token = askGoogle();
  // Google's window has to open in the same turn as the press.
  expect(request).toHaveBeenCalledTimes(1);
  await expect(token).resolves.toBe('token-1');
  expect(init.mock.calls[0][0]).toMatchObject({ scope, include_granted_scopes: false });
  expect(init.mock.calls[0][0].client_id).toMatch(/\.apps\.googleusercontent\.com$/);
});

test.each([
  ['popup_failed_to_open', 'popup_blocked'],
  ['popup_closed', 'popup_closed'],
  ['unknown', 'failed'],
])('%s is reported as %s', async (type, problem) => {
  google((c) => c.error_callback({ type }));
  await expect(askGoogle()).rejects.toMatchObject({ problem });
});

test('a refusal and a permission left unticked give no token', async () => {
  google((c) => c.callback({ error: 'access_denied' }));
  await expect(askGoogle()).rejects.toMatchObject({ problem: 'denied' });
  google((c) => c.callback({ access_token: 'token-1' }), false);
  await expect(askGoogle()).rejects.toMatchObject({ problem: 'denied' });
});

test('formula-like text is sent as plain text, with a frozen header row', async () => {
  const fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ spreadsheetId: 'sheet-1', spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/1' }),
  });
  global_.fetch = fetch;
  const rows = ['=1+1', '+91', '-2', '@SUM(A1)', '250303105001'].map((text) => ({ Name: text, Semester: 2 }));
  await expect(createSheet('token-1', 'People', rows)).resolves.toBe('https://docs.google.com/spreadsheets/d/1');
  const [url, options] = fetch.mock.calls[0];
  expect(url).toContain('https://sheets.googleapis.com/v4/spreadsheets');
  expect(options.headers.Authorization).toBe('Bearer token-1');
  const body = JSON.parse(options.body);
  expect(body.properties.title).toBe('People');
  expect(body.sheets[0].properties.gridProperties).toEqual({ rowCount: 6, columnCount: 2, frozenRowCount: 1 });
  expect(body.sheets[0].data[0].columnMetadata).toEqual([{ pixelSize: 124 }, { pixelSize: 96 }]);
  // Stripes and filter buttons over the whole table.
  const [styleUrl, style] = fetch.mock.calls[1];
  expect(styleUrl).toBe('https://sheets.googleapis.com/v4/spreadsheets/sheet-1:batchUpdate');
  expect(style.signal).toBeDefined();
  const [banding, filter] = JSON.parse(style.body).requests;
  const range = { sheetId: 0, startRowIndex: 0, endRowIndex: 6, startColumnIndex: 0, endColumnIndex: 2 };
  expect(banding.addBanding.bandedRange.range).toEqual(range);
  expect(filter.setBasicFilter.filter.range).toEqual(range);
  const [head, ...data] = body.sheets[0].data[0].rowData;
  expect(head.values[0]).toMatchObject({
    userEnteredValue: { stringValue: 'Name' },
    userEnteredFormat: { textFormat: { bold: true } },
  });
  expect(data.map((r: { values: unknown[] }) => r.values[0])).toEqual(
    rows.map((r) => ({ userEnteredValue: { stringValue: r.Name } })),
  );
  expect(data[0].values[1]).toEqual({ userEnteredValue: { numberValue: 2 } });
  expect(options.body).not.toContain('formulaValue');
});

test('a sheet that cannot be decorated is still given back', async () => {
  global_.fetch = jest
    .fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ spreadsheetId: '1', spreadsheetUrl: 'https://docs.google.com/x' }) })
    .mockRejectedValueOnce(new TypeError('Failed to fetch'));
  await expect(createSheet('t', 'People', [{ Name: 'A' }])).resolves.toBe('https://docs.google.com/x');
});

test('a request Google turns down is a failure', async () => {
  global_.fetch = jest.fn().mockResolvedValue({ ok: false, status: 403 });
  await expect(createSheet('t', 'People', [{ Name: 'A' }])).rejects.toMatchObject({ problem: 'failed' });
});

test('a new tab is opened without a way back, and a blocked one is reported', () => {
  const tab = { opener: {} as unknown, location: { href: '' } };
  global_.window = { open: () => tab };
  expect(openInNewTab('https://docs.google.com/x')).toBe(true);
  expect(tab).toEqual({ opener: null, location: { href: 'https://docs.google.com/x' } });
  global_.window = { open: () => null };
  expect(openInNewTab('https://docs.google.com/x')).toBe(false);
});
