import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient } from '@tanstack/react-query';

import { forgetData, restoreData, saveData } from '@/lib/saved-data';

const clients: QueryClient[] = [];
const client = () => {
  const c = new QueryClient();
  clients.push(c);
  return c;
};
const reopened = async () => {
  const c = client();
  await restoreData(c);
  return c;
};
beforeEach(() => AsyncStorage.clear());
afterEach(() => clients.splice(0).forEach((c) => c.clear()));

it('opens the next time with what was seen last', async () => {
  const c = client();
  c.setQueryData(['events', ''], [{ id: 'e1' }]);
  c.setQueryData(['profile', 'u1'], { onboarded_at: '2026-12-01' });
  await saveData(c);
  const next = await reopened();
  expect(next.getQueryData(['events', ''])).toEqual([{ id: 'e1' }]);
  expect(next.getQueryData(['profile', 'u1'])).toEqual({ onboarded_at: '2026-12-01' });
});

it('never saves staff data, searches or an unfinished profile', async () => {
  const c = client();
  c.setQueryData(['admin-profiles', 'asha'], [{ phone: '9876543210' }]);
  c.setQueryData(['review-queue'], [1]);
  c.setQueryData(['checkin-code', 'e1'], 'secret');
  c.setQueryData(['events', 'robot'], [1]);
  c.setQueryData(['profile', 'u1'], { onboarded_at: null });
  await saveData(c);
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
});

it('survives a refresh that failed', async () => {
  const c = client();
  c.setQueryData(['events', ''], [{ id: 'e1' }]);
  await c.fetchQuery({ queryKey: ['events', ''], queryFn: () => Promise.reject(new Error('offline')), retry: false }).catch(() => {});
  expect(c.getQueryState(['events', ''])?.status).toBe('error');
  await saveData(c);
  const state = (await reopened()).getQueryState(['events', '']);
  expect(state).toMatchObject({ status: 'success', error: null, data: [{ id: 'e1' }] });
});

it('is gone after signing out', async () => {
  const c = client();
  c.setQueryData(['certificates', 'u1'], [1]);
  await saveData(c);
  await AsyncStorage.setItem('edge.tickets.u1', '[]');
  await forgetData();
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
  expect((await reopened()).getQueryData(['certificates', 'u1'])).toBeUndefined();
});

it('ignores data older than a week', async () => {
  const c = client();
  c.setQueryData(['clubs', 'u1'], [1]);
  await saveData(c);
  const now = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 8 * 24 * 60 * 60 * 1000);
  expect((await reopened()).getQueryData(['clubs', 'u1'])).toBeUndefined();
  now.mockRestore();
});
