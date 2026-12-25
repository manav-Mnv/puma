/** Keeps the website in the browser (public/sw.js), so the next visit does not download it again. */
export function saveSite() {
  if (__DEV__ || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker
    .register('/sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then(({ active }) => {
      // This page was loaded before the worker could watch, so tell it what was used.
      const files = performance
        .getEntriesByType('resource')
        .map(({ name }) => name)
        .filter((url) => url.startsWith(location.origin));
      active?.postMessage(files);
    })
    // Private windows and full disks: the website works the same, only slower.
    .catch(() => {});
}
