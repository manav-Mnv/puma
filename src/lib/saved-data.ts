import AsyncStorage from '@react-native-async-storage/async-storage';
import { dehydrate, hydrate, type QueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

// The last things you saw are kept on the device, so EDGE opens with them at once and
// refreshes behind your back. Raise the number when the shape of this data changes.
const KEY = 'edge.data.1';
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
/** Only the signed-in person's own pages and public lists. Never rosters or admin data. */
const KEPT = ['profile', 'events', 'tickets', 'certificates', 'clubs', 'notifications', 'institutes'];

export async function restoreData(client: QueryClient) {
  const saved = await AsyncStorage.getItem(KEY);
  if (!saved) return;
  const { at, data } = JSON.parse(saved);
  if (Date.now() - at < MAX_AGE) hydrate(client, data);
}

export async function saveData(client: QueryClient) {
  const data = dehydrate(client, {
    shouldDehydrateMutation: () => false,
    shouldDehydrateQuery: ({ queryKey: [name, detail], state }) =>
      state.data !== undefined &&
      KEPT.includes(name as string) &&
      // Search results are not worth keeping, only the full list.
      !(name === 'events' && detail) &&
      // A half-finished profile must be checked again: it may be finished on another device.
      !(name === 'profile' && !(state.data as { onboarded_at?: string } | null)?.onboarded_at),
  });
  // A refresh that failed (no internet) says nothing about the data we already had.
  for (const query of data.queries) query.state = { ...query.state, status: 'success', error: null, fetchStatus: 'idle' };
  if (data.queries.length) await AsyncStorage.setItem(KEY, JSON.stringify({ at: Date.now(), data }));
  else await AsyncStorage.removeItem(KEY);
}

/** On sign-out: the next person on this device must not see any of it, saved tickets included. */
export async function forgetData() {
  const keys = await AsyncStorage.getAllKeys();
  await AsyncStorage.multiRemove(keys.filter((k) => k === KEY || k.startsWith('edge.tickets.')));
}

/** Loads the saved data, then keeps it up to date. True once loading is over, also when there was none. */
export function useSavedData(client: QueryClient) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Broken or missing storage only costs speed.
    restoreData(client)
      .catch(() => {})
      .finally(() => setReady(true));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = client.getQueryCache().subscribe(({ type }) => {
      if (type !== 'updated' && type !== 'removed') return;
      clearTimeout(timer);
      timer = setTimeout(() => saveData(client).catch(() => {}), 1000);
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [client]);

  return ready;
}
