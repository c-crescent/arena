// Installing is for phones and tablets only: a computer gets no manifest and no service worker, so its browser never offers it.
// The service worker keeps the game and its sounds, so the installed game plays offline. Card art stays online only: the wiki
// allows no cross-origin reads, and Chrome counts each unreadable picture it keeps as megabytes, so a few hundred would fill the
// space the game has. Offline, cards show their plain faces, as they do whenever a picture fails.
export const PHONE = matchMedia('(hover: none) and (pointer: coarse)').matches;
const OFFLINE = PHONE && import.meta.env.PROD && 'serviceWorker' in navigator;

let registration: ServiceWorkerRegistration | null = null;
let safe = () => false;

// `between` says when reloading cannot cut into a match. An update waits for it, so a match is always finished on the version it started on.
export function setUpInstall(between: () => boolean): void {
  safe = between;
  if (!PHONE) return;
  const link = document.createElement('link');
  link.rel = 'manifest';
  link.href = './manifest.webmanifest';
  document.head.append(link);
  if (!OFFLINE) return;
  void navigator.storage?.persist?.();
  let reloading = false;
  const hadController = navigator.serviceWorker.controller !== null;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading || !hadController) return;
    reloading = true;
    location.reload();
  });
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    registration = reg;
    const watch = (worker: ServiceWorker | null) => worker?.addEventListener('statechange', updateIfSafe);
    watch(reg.installing);
    reg.addEventListener('updatefound', () => watch(reg.installing));
    updateIfSafe();
    // A game left open for days still hears of updates.
    setInterval(() => { void reg.update().catch(() => {}); }, 60 * 60 * 1000);
  }).catch(() => { /* no offline play, the game still works */ });
}

// Called after every redraw: swaps in a waiting update once no match is under way.
// The check is repeated a moment later, outside the redraw, so a screen that only flashes past is not enough.
let checking = 0;
export function updateIfSafe(): void {
  if (!registration?.waiting || checking) return;
  checking = window.setTimeout(() => {
    checking = 0;
    const waiting = registration?.waiting;
    if (waiting && navigator.serviceWorker.controller && safe()) waiting.postMessage('activate');
  }, 1000);
}
