// Makes the Back button of a phone or browser go back one step in the game. The browser's history gets one entry for each
// step away from the main menu, so `depth` must rise by one with each screen or panel that `back` can leave.
export function watchBack(depth: () => number, back: () => void): () => void {
  let at = Number(history.state?.depth ?? 0);
  let leaving = false; // our own way back through the history has not arrived yet
  let stepping = false;
  const sync = () => {
    if (leaving || stepping) return;
    const want = depth();
    while (at < want) history.pushState({ depth: ++at }, '');
    if (at === want) return;
    leaving = true;
    history.go(want - at);
  };
  addEventListener('popstate', (e) => {
    at = Number((e.state as { depth?: number } | null)?.depth ?? 0);
    if (!leaving) {
      stepping = true;
      for (let was = Infinity; depth() > at && depth() < was;) { was = depth(); back(); }
      stepping = false;
    }
    leaving = false;
    sync();
  });
  return sync;
}
