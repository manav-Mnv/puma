import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { night, Themes } from '@/constants/theme';

/** One choice per device. +html.tsx reads the same key before the app starts. */
const KEY = 'edge.dark';

let dark = false;
/** Counts choices made, so a slow read never undoes a newer tap. */
let changes = 0;
const listeners = new Set<() => void>();

function show(value: boolean) {
  dark = value;
  // Website only: the page behind the app (global.css) and the browser's own bar.
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.look = value ? 'dark' : 'light';
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', (value ? night : Themes.day).background);
  }
  listeners.forEach((listener) => listener());
}

export function setDarkMode(value: boolean) {
  changes++;
  show(value);
  // Without storage the choice only lasts until the app closes.
  AsyncStorage.setItem(KEY, value ? '1' : '0').catch(() => {});
}

export async function loadDarkMode() {
  const before = changes;
  try {
    const saved = await AsyncStorage.getItem(KEY);
    if (changes === before) show(saved === '1');
  } catch {
    // Broken or missing storage: stay light.
  }
}

// Read at once. Not while pages are pre-rendered, where there is no device to ask.
if (typeof window !== 'undefined') loadDarkMode();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** False in pre-rendered pages and in the first render over them, so the two always match. */
export const useDarkMode = () =>
  useSyncExternalStore(
    subscribe,
    () => dark,
    () => false
  );
