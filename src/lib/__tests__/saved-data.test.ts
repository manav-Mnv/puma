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

it('persists public catalog lists cleanly across restarts', async () => {
  const c = client();
  c.setQueryData(['events', ''], [{ id: 'e1' }]);
  c.setQueryData(['clubs', 'all'], [{ id: 'c1' }]);
  c.setQueryData(['institutes'], [{ id: 1, name: 'PIET' }]);
  await saveData(c);
  const next = await reopened();
  expect(next.getQueryData(['events', ''])).toEqual([{ id: 'e1' }]);
  expect(next.getQueryData(['clubs', 'all'])).toEqual([{ id: 'c1' }]);
  expect(next.getQueryData(['institutes'])).toEqual([{ id: 1, name: 'PIET' }]);
});

it('never saves personal PII, tickets, certificates, staff data, or searches in AsyncStorage', async () => {
  const c = client();
  c.setQueryData(['profile', 'u1'], { full_name: 'Asha', phone: '9876543210', onboarded_at: '2026-12-01' });
  c.setQueryData(['tickets', 'u1'], { tickets: [{ ticketCode: 'secret' }], offline: false });
  c.setQueryData(['certificates', 'u1'], [{ serial: 'EDGE-123' }]);
  c.setQueryData(['notifications', 'u1'], [{ id: 'n1' }]);
  c.setQueryData(['admin-profiles', 'asha'], [{ phone: '9876543210' }]);
  c.setQueryData(['review-queue'], [1]);
  c.setQueryData(['checkin-code', 'e1'], 'secret');
  c.setQueryData(['events', 'robot'], [1]);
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

it('removes persisted catalog and legacy sensitive caches on startup and sign-out', async () => {
  const c = client();
  c.setQueryData(['events', ''], [{ id: 'e1' }]);
  await saveData(c);
  await AsyncStorage.setItem('edge.data.1', '{"legacy":true}');
  await AsyncStorage.setItem('edge.tickets.u1', '[{"ticketCode":"old"}]');

  // Legacy plaintext keys are scrubbed automatically even before explicit sign-out.
  const next = await reopened();
  expect(await AsyncStorage.getItem('edge.data.1')).toBeNull();
  expect(await AsyncStorage.getItem('edge.tickets.u1')).toBeNull();
  expect(next.getQueryData(['events', ''])).toEqual([{ id: 'e1' }]);

  await forgetData();
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
  expect((await reopened()).getQueryData(['events', ''])).toBeUndefined();
});

it('ignores data older than a week', async () => {
  const c = client();
  c.setQueryData(['clubs', 'u1'], [1]);
  await saveData(c);
  const now = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 8 * 24 * 60 * 60 * 1000);
  expect((await reopened()).getQueryData(['clubs', 'u1'])).toBeUndefined();
  now.mockRestore();
});
