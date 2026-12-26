import { act, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { INTRO_MS, LoadingPage, layoutFor } from '@/components/loading-page';
import { INTRO_MS as WEB_INTRO_MS, LoadingPage as WebLoadingPage } from '@/components/loading-page.web';
import { strings } from '@/lib/strings';

const t = strings.common;
let mockScreen = { width: 390, height: 844, scale: 1, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: () => mockScreen }));
const screenIs = (width: number, height: number) => (mockScreen = { ...mockScreen, width, height });
const { renderToStaticMarkup } = jest.requireActual<{ renderToStaticMarkup: (page: ReactElement) => string }>(
  'react-dom/server'
);

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test.each([
  ['small phone', 320, 568],
  ['phone', 390, 844],
  ['tablet', 768, 1024],
  ['phone on its side', 844, 390],
  ['laptop', 1366, 768],
])('%s: every letter stays on the screen', (_, width, height) => {
  const { size, spots } = layoutFor(width, height);
  for (const { x, y } of spots) {
    expect(x).toBeGreaterThanOrEqual(0);
    expect(y).toBeGreaterThanOrEqual(0);
    expect(x + size).toBeLessThanOrEqual(width);
    expect(y + size).toBeLessThanOrEqual(height);
  }
  expect(spots.map((s) => s.order).sort()).toEqual([0, 1, 2, 3]);
});

test('an upright phone shows the letters and no text', async () => {
  screenIs(390, 844);
  await render(<LoadingPage />);
  expect(screen.getByLabelText(t.loading)).toBeTruthy();
  for (const line of [...t.waiting, t.waitingLong]) expect(screen.queryByText(line)).toBeNull();
});

test('a wide screen shows a line, and after 6 seconds says the internet is slow', async () => {
  jest.useFakeTimers();
  jest.spyOn(Math, 'random').mockReturnValue(0);
  screenIs(844, 390);
  await render(<LoadingPage />);
  expect(screen.getByText(t.waiting[0])).toBeTruthy();
  await act(async () => jest.advanceTimersByTime(6000));
  expect(screen.getByText(t.waitingLong)).toBeTruthy();
  expect(screen.queryByText(t.waiting[0])).toBeNull();
});

test('the website page holds every line and picks none itself: its HTML is made once for everyone', () => {
  const random = jest.spyOn(Math, 'random');
  const html = renderToStaticMarkup(<WebLoadingPage />);
  for (const line of [...t.waiting, t.waitingProjector, t.waitingLong]) expect(html).toContain(line);
  expect(random).not.toHaveBeenCalled();
  expect(renderToStaticMarkup(<WebLoadingPage leaving />)).toContain('class="loading leaving"');
});

test('intro hold lets all four letters finish dropping before leaving', () => {
  expect(INTRO_MS).toBeGreaterThanOrEqual(1290);
  expect(WEB_INTRO_MS).toBe(INTRO_MS);
});
