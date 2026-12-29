import AsyncStorage from '@react-native-async-storage/async-storage';
import { dehydrate, hydrate, type QueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

// Only public catalog lists are kept in persistent storage for fast startup;
// sensitive user data (profile, tickets, certificates, notifications) stays in-memory in React Query.
const KEY = 'edge.data.2';
const LEGACY_KEY = 'edge.data.1';
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const KEPT = ['events', 'clubs', 'institutes'];

async function clearLegacySensitiveKeys() {
  const keys = await AsyncStorage.getAllKeys();
  const sensitive = keys.filter((k) => k === LEGACY_KEY || k.startsWith('edge.tickets.'));
  if (sensitive.length) await AsyncStorage.multiRemove(sensitive);
}

export async function restoreData(client: QueryClient) {
  await clearLegacySensitiveKeys();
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
      !(name === 'events' && detail),
  });
  // A refresh that failed (no internet) says nothing about the data we already had.
  for (const query of data.queries) query.state = { ...query.state, status: 'success', error: null, fetchStatus: 'idle' };
  if (data.queries.length) await AsyncStorage.setItem(KEY, JSON.stringify({ at: Date.now(), data }));
  else await AsyncStorage.removeItem(KEY);
}

/** On sign-out: remove all persisted keys and any legacy cached ticket keys. */
export async function forgetData() {
  const keys = await AsyncStorage.getAllKeys();
  await AsyncStorage.multiRemove(
    keys.filter((k) => k === KEY || k === LEGACY_KEY || k.startsWith('edge.tickets.'))
  );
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
