import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

interface Point { x: number; y: number; }

const SAVE_KEY = 'classic-arena:v2';
const YETI = 'VAN_CS2_182';
const FIREBALL = 'VAN_CS2_029';
const RAPTOR = 'VAN_CS2_172';
const ARCHER = 'VAN_CS2_189';
const BREWMASTER = 'VAN_EX1_057';
const WRATH = 'VAN_EX1_154';
const FROSTBOLT = 'VAN_CS2_024';
const NOVA = 'VAN_CS2_026';
const KINGS = 'VAN_CS2_092';
// The opponent holds only a Fireball, and it wins.
const LETHAL = { me: { hp: 4 }, foe: { hand: [{ iid: 9900, cardId: FIREBALL, costMod: 0 }], maxMana: 9, secrets: [] } };
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const errors: string[] = [];

// Tests that time or race the animations run them at real speed. The rest run them four times faster.
const REAL_SPEED = { tag: '@real-speed' };
// What these check does not depend on the screen's size or on touch, so they run on the desktop only.
const ONE_SIZE = { tag: '@one-size' };
const REAL_SPEED_ONE_SIZE = { tag: [REAL_SPEED.tag, ONE_SIZE.tag] };

// A fixed run id makes every draft and match the same. Card art is blocked so tests never wait on the wiki.
test.beforeEach(async ({ page }, { tags }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/hearthstone\.wiki\.gg/, (route) => route.abort());
  await page.addInitScript(() => { crypto.randomUUID = () => '00000000-0000-4000-8000-000000000002'; });
  if (!tags.includes(REAL_SPEED.tag)) await page.addInitScript(() => { localStorage['classic-arena:test-pace'] = '0.25'; });
  await page.addInitScript(() => {
    localStorage['classic-arena:settings'] ??= JSON.stringify({ scale: 2, speed: 'fast', seen: ['class', 'draft', 'record', 'match'] });
  });
  await page.goto('/');
});
test.afterEach(() => { expect(errors).toEqual([]); });

// The same clicks without waiting for each one to settle, for tests that are not about the draft.
async function quickMatch(page: Page): Promise<void> {
  await page.evaluate(() => {
    const click = (act: string) => document.querySelector<HTMLElement>(`[data-act="${act}"]`)!.click();
    click('new-run');
    click('pool');
    click('class');
    for (let i = 0; i < 30; i++) click('pick');
    click('fight');
    click('mulligan');
  });
}

// For tests that draft 30 cards one by one. The default speed has its own tests.
async function hurry(page: Page): Promise<void> {
  await page.evaluate(() => { localStorage['classic-arena:settings'] = JSON.stringify({ ...JSON.parse(localStorage['classic-arena:settings']), mySpeed: 'very fast' }); });
  await page.reload();
}

async function newMatch(page: Page): Promise<void> {
  await hurry(page);
  await page.locator('[data-act="new-run"]').click();
  await page.locator('[data-act="pool"]').first().click();
  await page.locator('[data-act="class"]').first().click();
  for (let i = 1; i <= 30; i++) {
    await expect(page.locator('h1')).toHaveText(`Pick ${i} of 30`);
    await page.locator('[data-act="pick"]').first().click();
  }
  await page.locator('[data-act="fight"]').click();
  await page.locator('[data-act="mulligan"]').click();
}

// Rewrites the saved match into the wanted position on the player's turn, then reloads into it.
async function setUp(page: Page, hand: string[], minions: number, mana = 10, extra: { me?: object; foe?: object; attack?: number } = {}): Promise<void> {
  await page.evaluate(({ key, hand, minions, mana, yeti, extra }) => {
    const saved = JSON.parse(localStorage.getItem(key)!);
    const [me, foe] = saved.game.players;
    Object.assign(saved.game, { active: 0, phase: 'PLAY', winner: null });
    me.hand = hand.map((cardId, i) => ({ costMod: 0, ...me.hand[0], cardId, iid: 9000 + i }));
    me.mana = me.maxMana = mana;
    const minion = {
      cardId: yeti, baseAttack: 4, baseHealth: 5, buffAttack: 0, buffHealth: 0, auraAttack: 0, auraHealth: 0, tempAttack: 0, damage: 0,
      attack: 4, maxHealth: 5, taunt: false, charge: false, divineShield: false, stealth: false, windfury: false, frozen: false,
      silenced: false, pendingDestroy: false, cannotAttack: false, attacksThisTurn: 0, immune: false,
      summonedTurn: 0, spellDamage: 0, rushOnly: false, soulOfForest: 0, dieAtTurnEnd: false, ancestralSpirit: 0, wisdom: [],
      corruption: false, corruptionBy: -1, tempStealth: false, immuneTurn: false, borrowedFrom: -1,
    };
    const attack = extra.attack ?? 4;
    me.board = Array.from({ length: minions }, (_, i) => ({ ...minion, baseAttack: attack, attack, owner: 0, iid: 9100 + i }));
    foe.board = Array.from({ length: minions }, (_, i) => ({ ...minion, owner: 1, iid: 9200 + i }));
    Object.assign(me, extra.me);
    Object.assign(foe, extra.foe);
    localStorage.setItem(key, JSON.stringify(saved));
    Storage.prototype.setItem = () => {}; // the page being left must not save over this
  }, { key: SAVE_KEY, hand, minions, mana, yeti: YETI, extra });
  await page.reload();
  await expect(page.locator('.hand-card')).toHaveCount(hand.length);
}

// Waits until nothing is moving, so positions can be measured.
async function settled(page: Page): Promise<void> {
  await page.waitForFunction(() => !document.querySelector('#fx .mover')
    && !document.getAnimations().some((a) => a.playState === 'running' && a.effect!.getTiming().iterations !== Infinity && (a.effect as KeyframeEffect).target?.closest('#app')));
}

async function center(page: Page, selector: string, nth = 0): Promise<Point> {
  await settled(page);
  const b = (await page.locator(selector).nth(nth).boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

// A real finger on the phone sizes, a mouse on desktop.
async function press(page: Page, at: Point): Promise<{ move(to: Point): Promise<void>; up(): Promise<void> }> {
  if (!await page.evaluate(() => matchMedia('(hover: none)').matches)) {
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    return { move: (to) => page.mouse.move(to.x, to.y, { steps: 5 }), up: () => page.mouse.up() };
  }
  const cdp = await page.context().newCDPSession(page);
  let now = at;
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await send('touchStart', [at]);
  return {
    async move(to) {
      for (let i = 1; i <= 5; i++) await send('touchMove', [{ x: now.x + (to.x - now.x) * i / 5, y: now.y + (to.y - now.y) * i / 5 }]);
      now = to;
    },
    async up() { await send('touchEnd', []); await cdp.detach(); },
  };
}

async function drag(page: Page, from: Point, to: Point): Promise<void> {
  const finger = await press(page, from);
  await finger.move(to);
  await finger.up();
}

// Unlike `center`, without waiting for things to stop moving. Measured in one go, because a redraw may replace the card.
async function cardSpot(page: Page, iid: number): Promise<Point> {
  return page.evaluate((key) => {
    const b = document.querySelector(`[data-key="${key}"]`)!.getBoundingClientRect();
    return { x: b.x + Math.min(b.width, 40) / 2, y: b.y + b.height / 2 };
  }, `c:${iid}`);
}

async function layoutProblems(page: Page): Promise<string[]> {
  await settled(page);
  return page.evaluate(() => {
    const problems: string[] = [];
    const all = (s: string) => [...document.querySelectorAll<HTMLElement>(s)];
    const hit = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    for (const el of all('.hand-card .face, .hero, .power, .weapon, .supply, .pile, .minion, .end-turn, .log-toggle, .menu-button, .tracker-toggle')) {
      const r = el.getBoundingClientRect();
      const name = `${el.className} ${Math.round(r.left)},${Math.round(r.top)} to ${Math.round(r.right)},${Math.round(r.bottom)}`;
      if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) problems.push(`off screen: ${name}`);
      for (const b of all('.end-turn, .log-toggle, .menu-button, .tracker-toggle')) if (el !== b && hit(r, b.getBoundingClientRect())) problems.push(`touches ${b.className}: ${name}`);
    }
    for (const card of all('.hand-card:not(.selected) .face')) for (const other of all('.hero, .power, .weapon, .minion')) {
      if (hit(card.getBoundingClientRect(), other.getBoundingClientRect())) problems.push(`card covers ${other.className}`);
    }
    for (const m of all('.minion, .weapon')) for (const h of all('.hero')) {
      if (hit(m.getBoundingClientRect(), h.getBoundingClientRect())) problems.push(`${m.className} covers a hero`);
    }
    for (const row of all('.hero-row')) {
      const parts = [...row.querySelectorAll<HTMLElement>('.hero, .power, .weapon, .supply, .pile')];
      parts.forEach((a, i) => parts.slice(i + 1).forEach((b) => { if (hit(a.getBoundingClientRect(), b.getBoundingClientRect())) problems.push(`${a.className} touches ${b.className}`); }));
    }
    for (const p of all('.prompt > *')) for (const other of all('.hero, .power, .weapon, .minion, .supply, .pile, .end-turn, .log-toggle, .hand-card .face')) {
      if (hit(p.getBoundingClientRect(), other.getBoundingClientRect())) problems.push(`"${p.textContent}" covers ${other.className}`);
    }
    if (document.documentElement.scrollWidth > innerWidth) problems.push('page scrolls sideways');
    return problems;
  });
}

async function coveredByReader(page: Page): Promise<number> {
  await settled(page);
  return page.evaluate(() => {
    const r = document.querySelector('.reader')!.getBoundingClientRect();
    return [...document.querySelectorAll('.targetable, [data-act="cancel"]')].filter((t) => {
      const b = t.getBoundingClientRect();
      return r.left < b.right - 1 && b.left < r.right - 1 && r.top < b.bottom - 1 && b.top < r.bottom - 1;
    }).length;
  });
}

test('the main menu leads to the Arena and back without losing the run', async ({ page }) => {
  await expect(page.locator('.modes h1')).toHaveText('Classic HS');
  await expect(page.locator('.modes .btn:enabled')).toContainText(['Arena', 'Constructed', 'Deck Building', 'Collection']);
  for (const b of await page.locator('.modes .btn').all()) await expect(b).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.menu-button, .home-button')).toHaveCount(0);
  const arena = page.locator('.modes .btn').first();
  const home = page.locator('.home-button');
  await arena.click();
  await home.click();
  await expect(arena).toHaveText('Arena'); // nothing was started
  await arena.click();
  await page.locator('[data-act="pool"]').first().click();
  await page.locator('[data-act="class"]').first().click();
  await page.locator('[data-act="pick"]').first().click();
  await home.click();
  await expect(arena).toContainText('Continue draft: 1 of 30 cards');
  await page.reload();
  await arena.click();
  await expect(page.locator('h1')).toHaveText('Pick 2 of 30');
});

test('a whole turn can be played from a new run', async ({ page }) => {
  await newMatch(page);
  await expect(page.locator('.end-turn')).toBeEnabled({ timeout: 20_000 });
  await page.locator('.end-turn').click();
  await expect(page.locator('.end-turn')).toBeDisabled();
  await expect(page.locator('.end-turn')).toBeEnabled({ timeout: 25_000 });
});

test('no screen is taller or wider than the window, so the page never scrolls', async ({ page }) => {
  const overflow = () => page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]);
  await hurry(page);
  expect(await overflow(), 'title').toEqual([0, 0]);
  await page.locator('[data-act="new-run"]').click();
  await settled(page); // the pools rise in from below
  expect(await overflow(), 'pool').toEqual([0, 0]);
  await page.locator('[data-act="pool"]').first().click();
  await settled(page); // the heroes rise in from below
  expect(await overflow(), 'class').toEqual([0, 0]);
  await page.locator('[data-act="class"]').first().click();
  for (let i = 1; i <= 30; i++) {
    await expect(page.locator('h1')).toHaveText(`Pick ${i} of 30`);
    expect(await overflow(), `pick ${i}`).toEqual([0, 0]);
    await page.locator('[data-act="pick"]').first().click();
  }
  await expect(page.locator('[data-act="fight"]')).toBeVisible();
  expect(await overflow(), 'record').toEqual([0, 0]);
  await page.locator('[data-act="fight"]').click();
  await expect(page.locator('[data-act="mulligan"]')).toBeVisible();
  expect(await overflow(), 'mulligan').toEqual([0, 0]);
  await page.locator('[data-act="mulligan"]').click();
  await expect(page.locator('.end-turn')).toBeVisible();
  expect(await overflow(), 'match').toEqual([0, 0]);
});

test('nothing is cut off or covered, from an empty board to a full one', async ({ page }) => {
  await quickMatch(page);
  for (const [cards, minions] of [[1, 0], [4, 2], [10, 7]]) {
    const weapon = { cardId: 'VAN_CS2_082', attack: 1, durability: 2 };
    await setUp(page, Array<string>(cards).fill(YETI), minions, 10, { me: { weapon, overloadPending: 2 }, foe: { weapon, maxMana: 10, mana: 10 } });
    await expect(page.locator('.weapon .oval')).toHaveCount(2);
    expect(await layoutProblems(page), `${cards} cards, ${minions} minions`).toEqual([]);
    await page.evaluate(() => document.querySelector<HTMLElement>('.hand-card')!.click());
    await expect(page.locator('.prompt')).not.toBeEmpty();
    expect(await layoutProblems(page), `hint with ${cards} cards, ${minions} minions`).toEqual([]);
  }
});

test('Log and End turn sit at the middle of the board, outside it', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI], 7);
  const end = (await page.locator('.end-turn').boundingBox())!;
  const foe = (await page.locator('.board.foe').boundingBox())!;
  const mine = (await page.locator('.board.mine').boundingBox())!;
  expect(Math.abs(end.y + end.height / 2 - (foe.y + mine.y + mine.height) / 2)).toBeLessThan(3);
  const log = (await page.locator('.log-toggle').boundingBox())!;
  expect(Math.abs(mine.y - foe.y - foe.height)).toBeLessThan(1); // the halves touch
  expect(end.x - foe.x - foe.width).toBeGreaterThan(0);
  expect(end.x - foe.x - foe.width).toBeLessThan(20);
  expect(foe.x - log.x - log.width).toBeGreaterThan(0);
});

test('a click on End turn counts even if the button changes before it is released', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI], 1, 0, { foe: { hp: 30, armor: 0, secrets: [], hand: [] } });
  const at = await center(page, '.end-turn');
  await page.locator('.board.mine button.minion').click();
  await page.locator('.hero-row.foe .hero').click();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await expect(page.locator('.end-turn .lid')).toHaveClass(/idle/);
  await page.mouse.up();
  await expect(page.locator('.end-turn')).toHaveText('Enemy turn', { timeout: 1000 });
  await page.waitForFunction(() => document.querySelector('.end-turn')!.textContent === 'End turn', null, { timeout: 20_000 });
  await page.waitForTimeout(300); // the click must not also end the next turn
  await expect(page.locator('.end-turn')).toHaveText('End turn');
});

test('the log opens on the left, stays open while playing, and closes', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI], 0);
  const panel = page.locator('.log-panel');
  await expect(panel).toHaveCount(0);
  await page.locator('.log-toggle').click();
  await expect(panel).toBeVisible();
  await expect.poll(async () => (await panel.boundingBox())!.x).toBe(0);
  expect((await panel.boundingBox())!.width).toBeLessThan(page.viewportSize()!.width * 0.7);
  await page.locator('.end-turn').click();
  await expect(panel).toContainText("Opponent's turn");
  expect(await panel.locator('li').evaluateAll((all) => new Set(all.map((el) => getComputedStyle(el).fontSize)).size)).toBe(1);
  await panel.locator('[data-act="log"]').click();
  await expect(panel).toHaveCount(0);
});

test('the deck tracker opens beside the match, follows a draw and remembers that it was open', async ({ page }) => {
  await quickMatch(page);
  const [INTELLECT, BOAR] = ['VAN_CS2_023', 'VAN_CS2_171'];
  await setUp(page, [INTELLECT], 7, 10, { me: { deck: [BOAR, RAPTOR, RAPTOR, YETI].map((cardId, i) => ({ iid: 9500 + i, cardId, costMod: 0 })) } });
  const tracker = page.locator('.tracker');
  const line = (id: string) => tracker.locator(`li[data-card="${id}"]`);
  await expect(tracker).toHaveCount(0);
  await page.locator('.tracker-toggle').click();
  await expect(tracker.locator('.count')).toHaveText('4');
  await expect(line(RAPTOR).locator('em')).toContainText('2');
  await settled(page);
  const roomy = await page.evaluate(() => matchMedia('(min-width: 1260px) and (min-height: 501px)').matches);
  if (roomy) {
    expect(await layoutProblems(page)).toEqual([]);
    const right = await page.evaluate(() => Math.max(...[...document.querySelectorAll('.pile, .end-turn, .menu-button, .tracker-toggle')].map((e) => e.getBoundingClientRect().right)));
    expect((await tracker.boundingBox())!.x).toBeGreaterThan(right);
  } else for (const b of ['.menu-button', '.tracker-toggle']) await page.locator(b).click({ trial: true });
  if (!roomy) { // it lies over the board here, like the log, and leaves End turn free
    expect((await tracker.boundingBox())!.x).toBe(0);
    await page.locator('.end-turn').click({ trial: true });
    await page.locator('.tracker').getByRole('button', { name: 'Close' }).click();
  }
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
  await expect(page.locator('.hand-card')).toHaveCount(2);
  if (!roomy) await page.locator('.tracker-toggle').click();
  await expect(tracker.locator('.count')).toHaveText('2');
  await expect(line(RAPTOR)).not.toHaveClass(/gone/);
  await expect(line(RAPTOR).locator('em')).toHaveCount(0);
  await page.evaluate(() => { delete (localStorage as { setItem?: unknown }).setItem; });
  await page.reload();
  await expect(tracker).toHaveCount(roomy ? 1 : 0);
});

for (const [width, height] of [[1260, 1000], [1280, 720], [1366, 650], [1440, 900], [1920, 945], [1920, 1200]]) {
  test(`the deck tracker covers nothing at ${width} by ${height}`, ONE_SIZE, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await quickMatch(page);
    await setUp(page, Array<string>(10).fill(YETI), 7);
    await page.locator('.tracker-toggle').click();
    expect(await layoutProblems(page)).toEqual([]);
    const at = (await page.locator('.tracker').boundingBox())!;
    expect(at.x + at.width).toBeLessThanOrEqual(width);
    expect(at.y + at.height).toBeLessThanOrEqual(height);
    const right = await page.evaluate(() => Math.max(...[...document.querySelectorAll('.pile, .end-turn, .hand-card .face, .menu-button, .tracker-toggle')].map((e) => e.getBoundingClientRect().right)));
    expect(at.x).toBeGreaterThan(right);
    expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.power')].every((e) => e.offsetWidth === e.offsetHeight))).toBe(true);
  });
}

test('every card in a full hand can be picked up', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, Array<string>(10).fill(YETI), 0);
  for (let i = 0; i < 10; i++) {
    const box = (await page.locator('.hand-card').nth(i).boundingBox())!;
    const next = i < 9 ? (await page.locator('.hand-card').nth(i + 1).boundingBox())!.x : box.x + box.width;
    expect(next - box.x).toBeGreaterThanOrEqual(24);
    const at = { x: box.x + (next - box.x) / 2, y: box.y + box.height / 2 };
    const finger = await press(page, at);
    await finger.move({ x: at.x, y: at.y - 30 });
    await expect(page.locator('.hand-card').nth(i)).toHaveClass(/dragged/);
    await finger.move(at);
    await finger.up(); // back in the hand, so it is not played
    await expect(page.locator('.dragged')).toHaveCount(0);
    await page.mouse.move(1, 1);
  }
  await expect(page.locator('.hand-card')).toHaveCount(10);
});

test('clicking or tapping a card never plays it', async ({ page, isMobile }) => {
  await quickMatch(page);
  await setUp(page, [YETI, FIREBALL], 0);
  for (const i of [0, 0, 1, 1]) {
    const card = page.locator('.hand-card').nth(i);
    if (isMobile) await card.tap({ position: { x: 20, y: 40 } });
    else await card.click({ position: { x: 20, y: 40 } });
    await expect(page.locator('.prompt')).toContainText('Drag it onto');
    await expect(page.locator('.targetable, .selected')).toHaveCount(0);
  }
  await expect(page.locator('.hand-card')).toHaveCount(2);
});

test('a minion is dragged to its place on the board', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [RAPTOR, RAPTOR], 6);
  const card = await center(page, '.hand-card');
  const third = await center(page, '.board.mine button.minion', 2);
  const finger = await press(page, card);
  await finger.move({ x: card.x, y: card.y - 40 });
  await expect(page.locator('.carried')).toBeVisible();
  expect(await layoutProblems(page)).toEqual([]);
  await finger.up();
  await expect(page.locator('.hand-card')).toHaveCount(2);

  const spot = await center(page, '.board.mine button.minion', 2);
  expect(spot).toEqual(third);
  await drag(page, card, { x: spot.x + 6, y: spot.y });
  await expect(page.locator('.hand-card')).toHaveCount(1);
  await expect(page.locator('.board.mine button.minion')).toHaveCount(7);
  await expect(page.locator('.board.mine button.minion').nth(3)).toHaveAttribute('data-card', RAPTOR);
});

test('a spell is dragged onto its target, and letting go elsewhere keeps it', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [FIREBALL], 1, 10, { foe: { hp: 30, armor: 0, secrets: [] } });
  const card = await center(page, '.hand-card');
  const hero = await center(page, '.hero-row.foe .hero');
  const field = (await page.locator('.field').boundingBox())!;
  await drag(page, card, { x: field.x + 6, y: field.y + field.height / 2 });
  await expect(page.locator('.prompt')).toContainText('Release it on a target');
  await expect(page.locator('.hand-card')).toHaveCount(1);

  const finger = await press(page, card);
  await finger.move(hero);
  await expect(page.locator('.aim .ribbon')).toBeVisible();
  await expect(page.locator('.hero-row.foe .hero')).toHaveClass(/hovered/);
  await expect(page.locator('.hovered')).toHaveCount(1);
  // The arrow follows the pointer rather than jumping to the middle of the target.
  const end = () => page.locator('.aim .ribbon').getAttribute('d');
  const middle = await end();
  await finger.move({ x: hero.x + 12, y: hero.y + 8 });
  expect(await end()).not.toBe(middle);
  await finger.up();
  await expect(page.locator('.hero-row.foe .hero .hp')).toHaveText('24');
  await expect(page.locator('.hand-card')).toHaveCount(0);
});

test('a battlecry asks for its target after the minion is dropped', async ({ page, isMobile }) => {
  await quickMatch(page);
  await setUp(page, [ARCHER], 6, 10, { foe: { hp: 30, armor: 0, secrets: [] } });
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine button.minion', 5));
  await expect(page.locator('.prompt')).toContainText('Choose a target');
  if (isMobile) {
    await expect(page.locator('.reader')).toContainText('Elven Archer');
    expect(await coveredByReader(page)).toBe(0);
  }
  await page.locator('.hero-row.foe .hero').click();
  await expect(page.locator('.hero-row.foe .hero .hp')).toHaveText('29');
  await expect(page.locator('.board.mine button.minion')).toHaveCount(7);
});

// Where the arrow starts: the middle of the two ends of its tail.
const arrowStart = (page: Page) => page.locator('#fx .aim .ribbon').first().evaluate((el) => {
  const path = el as SVGPathElement;
  const [a, b] = [path.getPointAtLength(0), path.getPointAtLength(path.getTotalLength())];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
});

test('a battlecry is aimed from the minion that was dropped', async ({ page, isMobile }) => {
  await quickMatch(page);
  await setUp(page, [BREWMASTER], 2);
  const mine = page.locator('.board.mine button.minion');
  const gap = async () => ({ x: ((await center(page, '.board.mine button.minion')).x + (await center(page, '.board.mine button.minion', 1)).x) / 2, y: (await center(page, '.board.mine button.minion')).y });
  await drag(page, await center(page, '.hand-card'), await gap());
  await expect(page.locator('.board.mine > .minion').nth(1)).toHaveClass(/placed/);
  await expect(page.locator('.hand-card')).toBeHidden();
  expect(await layoutProblems(page)).toEqual([]);

  const source = await center(page, '.minion.placed');
  const target = await center(page, '.board.mine button.minion', 1);
  const field = (await page.locator('.field').boundingBox())!;
  const nowhere = { x: field.x + 8, y: field.y + field.height / 2 };
  const finger = isMobile ? await press(page, source) : { move: (to: Point) => page.mouse.move(to.x, to.y, { steps: 5 }), up: () => page.mouse.click(target.x, target.y) };
  await finger.move(nowhere);
  const start = await arrowStart(page);
  expect(Math.hypot(start.x - source.x, start.y - source.y)).toBeLessThan(12);
  if (isMobile) {
    await finger.up();
    await expect(page.locator('.minion.placed')).toHaveCount(1);
    await expect(page.locator('#fx .aim')).toHaveCount(0);
    await drag(page, source, target);
  } else {
    await finger.move(target);
    await expect(page.locator('.hovered')).toHaveCount(1);
    await expect(page.locator('#preview')).toBeHidden(); // it would cover the arrow
    await finger.up();
  }
  await expect(page.locator('.hand-card')).toHaveAttribute('data-card', YETI);
  await expect(mine).toHaveCount(2);
  await expect(mine.nth(1)).toHaveAttribute('data-card', BREWMASTER);
  await expect(page.locator('#fx .aim')).toHaveCount(0);
});

test('a hero power is aimed from the hero power', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI], 0, 10, { me: { heroClass: 'MAGE', heroPowerId: 'VAN_HERO_08bp' }, foe: { hp: 30, armor: 0, secrets: [] } });
  const power = await center(page, '.hero-row.mine .power');
  const fromPower = async () => { const start = await arrowStart(page); return Math.hypot(start.x - power.x, start.y - power.y); };
  const finger = await press(page, power);
  await finger.move(await center(page, '.field'));
  expect(await fromPower()).toBeLessThan(12);
  await finger.move(await center(page, '.hero-row.foe .hero'));
  await page.evaluate(() => {
    new MutationObserver((_, watch) => {
      const orb = document.querySelector('#fx > [style*="radial-gradient"]')?.getBoundingClientRect();
      if (orb) { document.body.dataset.bolt = `${orb.x + orb.width / 2} ${orb.y + orb.height / 2}`; watch.disconnect(); }
    }).observe(document.getElementById('fx')!, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
  });
  await finger.up();
  await expect(page.locator('body')).toHaveAttribute('data-bolt', /./); // its fire starts there too
  const [x, y] = (await page.locator('body').getAttribute('data-bolt'))!.split(' ').map(Number);
  expect(Math.hypot(x - power.x, y - power.y)).toBeLessThan(40);
  await expect(page.locator('.hero-row.foe .hero .hp')).toHaveText('29');
});

test('cancelling a battlecry returns the minion to the hand', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [BREWMASTER], 2);
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine button.minion', 1));
  await expect(page.locator('.minion.placed')).toHaveCount(1);
  await page.locator('[data-act="cancel"]').click();
  await expect(page.locator('.minion.placed')).toHaveCount(0);
  await expect(page.locator('.hand-card')).toBeVisible();
  await expect(page.locator('#fx .aim')).toHaveCount(0);
});

test('hovering a card in hand shows it large in its own place', async ({ page, isMobile }) => {
  test.skip(isMobile, 'touch screens have no hover');
  await quickMatch(page);
  await setUp(page, [YETI, FIREBALL, YETI, YETI, YETI, YETI, YETI], 2, 4);
  for (const i of [0, 3, 6]) {
    const card = (await page.locator('.hand-card').nth(i).boundingBox())!;
    const face = (await page.locator('.hand-card .face').nth(i).evaluate((el) => (el as HTMLElement).offsetWidth));
    await page.mouse.move(card.x + 20, card.y + card.height / 2);
    await expect(page.locator('#preview')).toHaveClass('playable');
    const large = (await page.locator('#preview').boundingBox())!;
    expect(Math.abs(large.x + large.width / 2 - card.x - face / 2)).toBeLessThan(2);
    expect(large.y).toBeLessThan(card.y);
    expect(large.y + large.height).toBeGreaterThan(card.y + card.height * 0.9);
    expect(large.y + large.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  }
});

test('a card you cannot afford can still be read by tapping it', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'desktop shows cards on hover');
  await quickMatch(page);
  await setUp(page, [YETI, FIREBALL], 1, 0);
  await page.locator('.hand-card').nth(1).tap();
  await expect(page.locator('.reader')).toContainText('Fireball');
  await page.locator('.field').tap();
  await expect(page.locator('.reader')).toHaveCount(0);
});

test('a minion without full art falls back to its card picture', async ({ page }) => {
  await page.route(/235px-VAN_CS2_182\.png/, (route) => route.fulfill({ contentType: 'image/png', body: PIXEL }));
  await quickMatch(page);
  await setUp(page, [FIREBALL], 1);
  const tile = page.locator('.board.mine .oval');
  await expect(tile).toHaveClass(/art-ok/);
  await expect(tile.locator('img')).toHaveAttribute('src', /VAN_CS2_182\.png$/);
  await expect(tile.locator('img')).not.toHaveClass(/full/);
});

test('the opponent\'s spell is shown, aimed and logged', REAL_SPEED, async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI], 0, 10, LETHAL);
  await page.locator('.end-turn').click();
  await expect(page.locator('.reveal')).toContainText('Opponent plays');
  await expect(page.locator('.reveal')).toContainText('Fireball');
  const box = (await page.locator('.reveal').boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  await expect(page.locator('.aim .ribbon')).toBeVisible();
  await expect(page.locator('.result')).toContainText('Defeat');
});

test('Gnomish Experimenter shows the card it drew turning into a Chicken', ONE_SIZE, async ({ page }) => {
  await quickMatch(page);
  await setUp(page, ['GVG_092'], 0, 10, { me: { deck: [{ iid: 9800, cardId: YETI, costMod: 0 }] } });
  await page.evaluate(() => {
    const seen: string[] = ((window as unknown as { seen: string[] }).seen = []);
    new MutationObserver(() => {
      const card = document.querySelector<HTMLElement>('.hand-card[data-key="c:9800"]')?.dataset.card;
      if (card && seen.at(-1) !== card) seen.push(card);
    }).observe(document.body, { subtree: true, childList: true });
  });
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
  await expect.poll(() => page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([YETI, 'GVG_092t']);
});

test('a triggered secret is shown and explains the stopped attack', ONE_SIZE, async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI], 1, 0, { foe: { board: [], secrets: ['VAN_EX1_611'] } });
  await page.locator('.board.mine button.minion').click();
  await page.locator('.hero-row.foe .hero').click();
  await expect(page.locator('#fx')).toContainText('Enemy secret triggers');
  await expect(page.locator('#fx')).toContainText('Freezing Trap');
  await expect(page.locator('.board.mine button.minion')).toHaveCount(0);
  await page.locator('.log-toggle').click();
  await expect(page.locator('.log')).toContainText('Chillwind Yeti attacks the enemy hero');
});

test('spells show what they did and leave nothing behind', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [FROSTBOLT, NOVA, KINGS], 1, 10, { foe: { hp: 30, armor: 0, secrets: [] } });
  const foe = page.locator('.board.foe button.minion').first();
  const clean = () => expect(page.locator('#fx > *')).toHaveCount(0);
  await drag(page, await center(page, '.hand-card', 1), await center(page, '.field')); // Frost Nova
  await expect(foe.locator('.ice')).toBeVisible();
  await clean();
  await drag(page, await center(page, '.hand-card', 1), await center(page, '.board.mine button.minion')); // Blessing of Kings
  await expect(page.locator('.board.mine button.minion .atk')).toHaveText('8');
  await expect(page.locator('.board.mine button.minion b.hp')).toHaveText('9');
  await clean();
  await drag(page, await center(page, '.hand-card'), await center(page, '.hero-row.foe .hero'));
  await page.locator('.log-toggle').click();
  await expect(page.locator('.hero-row.foe .hero .hp')).toHaveText('27');
  await clean();
  expect(await layoutProblems(page)).toEqual([]);
});

test('Lord Jaraxxus becomes the hero without standing on the board', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, ['VAN_EX1_323'], 1, 10, { me: { heroClass: 'WARLOCK', heroPowerId: 'VAN_HERO_07bp', hp: 7 }, foe: { secrets: [] } });
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
  await expect(page.locator('.hero-row.mine .hero .hp')).toHaveText('15');
  await expect(page.locator('.hero-row.mine .weapon')).toBeVisible();
  await expect(page.locator('.board.mine button.minion')).toHaveCount(1);
  await expect(page.locator('#fx > *')).toHaveCount(0);
});

// Stops the page's clock, so that what is moving stays put however slowly the test acts. Needs `page.clock.install()`
// before the page loads.
const freeze = async (page: Page) => page.clock.pauseAt(await page.evaluate(() => Date.now()) + 1000);

const foeHp = '.hero-row.foe .hero .hp';
const saved = (page: Page) => page.evaluate((key) => { const g = JSON.parse(localStorage.getItem(key)!).game; return { active: g.active, board: g.players[0].board.length, hand: g.players[0].hand.length, mana: g.players[0].mana, foe: g.players[1].hp }; }, SAVE_KEY);

test('attacks made while others are still moving all happen, in order', REAL_SPEED, async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI], 3, 0, { foe: { board: [], secrets: [], hp: 30, armor: 0 } });
  const [foe, mine] = [await center(page, '.hero-row.foe .hero'), [0, 1, 2]];
  const from = await Promise.all(mine.map((i) => center(page, '.board.mine button.minion', i)));
  for (const at of from) await drag(page, at, foe);
  await page.locator('.end-turn').click();
  await expect(page.locator('.end-turn')).toBeDisabled();
  expect(Number(await page.locator(foeHp).textContent())).toBeGreaterThan(18); // still playing out
  const seen: string[] = [];
  await expect(async () => {
    const hp = (await page.locator(foeHp).textContent())!;
    if (seen.at(-1) !== hp) seen.push(hp);
    expect(hp).toBe('18');
  }).toPass({ intervals: [40], timeout: 15_000 });
  expect(seen).toEqual(expect.arrayContaining(['22', '18']));
  await expect(page.locator('.end-turn .lid')).toHaveText('Enemy turn');
});

test('cards played while another is still landing wait where they were dropped', async ({ page }) => {
  await page.clock.install();
  await quickMatch(page);
  await setUp(page, [YETI, FIREBALL, YETI], 1, 9, { foe: { board: [], secrets: [], hp: 30, armor: 0 } });
  const cards = await Promise.all([0, 1, 2].map((i) => center(page, '.hand-card', i)));
  const [board, foe] = [await center(page, '.board.mine'), await center(page, '.hero-row.foe .hero')];
  await freeze(page);
  await drag(page, cards[0], { x: board.x + 30, y: board.y });
  await drag(page, await cardSpot(page, 9001), foe);
  await expect(page.locator('#fx .ghost, .hand-card.queued').first()).toBeAttached();
  expect(await saved(page)).toMatchObject({ foe: 24, mana: 1, board: 2 }); // both settled already
  await expect(page.locator('.hand-card.playable')).toHaveCount(0); // one mana is left
  await drag(page, await cardSpot(page, 9002), board);
  await page.clock.resume();
  await expect(page.locator(foeHp)).toHaveText('24');
  await expect(page.locator('#fx > *')).toHaveCount(0);
  await expect(page.locator('.board.mine button.minion')).toHaveCount(2);
  await expect(page.locator('.hand-card')).toHaveCount(1);
  await expect(page.locator('.hand-card')).toBeVisible();
});

test('a card with an animation of its own draws it and cleans up', ONE_SIZE, async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [KINGS, 'VAN_EX1_303'], 1);
  const drawn = () => page.evaluate(() => (window as unknown as { drawn: number }).drawn);
  await page.evaluate(() => {
    const w = window as unknown as { drawn: number };
    w.drawn = 0;
    new MutationObserver((all) => { for (const { addedNodes } of all) for (const n of addedNodes) if (n instanceof Element && n.querySelector('svg[viewBox="0 0 100 100"]')) w.drawn++; }).observe(document.getElementById('fx')!, { childList: true });
  });
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine button.minion')); // Blessing of Kings: a crown
  await expect(page.locator('.board.mine button.minion .atk')).toHaveText('8');
  await settled(page);
  expect(await drawn()).toBeGreaterThan(0);
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine button.minion')); // Shadowflame
  await expect(page.locator('button.minion')).toHaveCount(0);
  await settled(page);
  await expect(page.locator('#fx > *')).toHaveCount(0);
});

test('with reduced motion a card with an animation of its own draws nothing', ONE_SIZE, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await quickMatch(page);
  await setUp(page, [KINGS], 1);
  await page.evaluate(() => new MutationObserver(() => { if (document.querySelector('#fx svg[viewBox="0 0 100 100"]')) document.body.dataset.drew = 'yes'; }).observe(document.getElementById('fx')!, { childList: true, subtree: true }));
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine button.minion'));
  await expect(page.locator('.board.mine button.minion .atk')).toHaveText('8');
  await settled(page);
  await expect(page.locator('body')).not.toHaveAttribute('data-drew', 'yes');
});

test('the Hero Power Shadowform gives can be used', ONE_SIZE, async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await quickMatch(page);
  await setUp(page, ['VAN_EX1_625'], 0, 10, { foe: { board: [], secrets: [], hp: 30, armor: 0 } });
  await drag(page, await center(page, '.hand-card'), await center(page, '.field'));
  await expect(page.locator('.hand-card')).toHaveCount(0);
  await settled(page);
  await drag(page, await center(page, '.hero-row.mine .power'), await center(page, '.hero-row.foe .hero'));
  await expect(page.locator(foeHp)).toHaveText('28');
  expect(errors).toEqual([]);
});

test('Alexstrasza breathes fire at the hero she aims at', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, ['VAN_EX1_561'], 0, 10, { foe: { board: [], secrets: [], hp: 30, armor: 0 } });
  const [board, foe] = [await center(page, '.board.mine'), await center(page, '.hero-row.foe .hero')];
  await page.evaluate(() => {
    new MutationObserver((_, watch) => {
      const [orb, alex] = ['#fx > [style*="radial-gradient"]', '.board.mine button.minion'].map((q) => document.querySelector(q)?.getBoundingClientRect());
      if (!orb || !alex || orb.width > 80) return;
      document.body.dataset.off = String(Math.hypot(orb.x + orb.width / 2 - alex.x - alex.width / 2, orb.y + orb.height / 2 - alex.y - alex.height / 2));
      watch.disconnect();
    }).observe(document.getElementById('fx')!, { childList: true, subtree: true });
  });
  await drag(page, await center(page, '.hand-card'), board);
  await drag(page, await center(page, '.minion.placed'), foe);
  await expect(page.locator(foeHp)).toHaveText('15');
  await expect(page.locator('body')).toHaveAttribute('data-off', /./);
  expect(Number(await page.locator('body').getAttribute('data-off'))).toBeLessThan(40);
});

test('a hero power tapped right after playing a card is not lost', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI], 0, 10, { me: { heroPowerId: 'VAN_HERO_01bp', heroPowerUsed: false, armor: 0 }, foe: { board: [], secrets: [] } }); // Armor Up!
  const [power, board] = [await center(page, '.hero-row.mine .power'), await center(page, '.board.mine')];
  await drag(page, await center(page, '.hand-card'), board);
  await (await press(page, power)).up();
  await expect(page.locator('.hero-row.mine .hero .armor')).toHaveText('2');
  await expect(page.locator('.board.mine button.minion')).toHaveCount(1);
});

test('an aimed hero power is chosen with one tap, or dragged while a card is landing', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI], 0, 10, { me: { heroPowerId: 'VAN_HERO_08bp', heroPowerUsed: false }, foe: { board: [], secrets: [], hp: 30, armor: 0 } }); // Fireblast
  const [power, board, foe] = [await center(page, '.hero-row.mine .power'), await center(page, '.board.mine'), await center(page, '.hero-row.foe .hero')];
  const tap = async () => (await press(page, power)).up();
  await tap();
  await expect(page.locator('.hero-row.mine .power')).toHaveClass(/selected/);
  await page.waitForTimeout(150); // a click that follows must not undo it
  await expect(page.locator('.hero-row.mine .power')).toHaveClass(/selected/);
  await tap();
  await expect(page.locator('.hero-row.mine .power')).not.toHaveClass(/selected/);
  await drag(page, await center(page, '.hand-card'), board);
  await drag(page, power, foe);
  await expect(page.locator(foeHp)).toHaveText('29');
  await expect(page.locator('.board.mine button.minion')).toHaveCount(1);
});

test('a hero power used while a card is still landing waits its turn', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI], 0, 10, { me: { heroPowerId: 'VAN_HERO_01bp', heroPowerUsed: false, armor: 0 }, foe: { board: [], secrets: [] } }); // Armor Up!
  const power = await center(page, '.hero-row.mine .power');
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
  const pressed = (await page.locator('.hero-row.mine .power').elementHandle())!;
  const finger = await press(page, power);
  // The board is drawn again under the pointer, unless a slow machine got here only after the card had landed.
  await page.waitForFunction((el) => !el.isConnected || !document.querySelector('#fx .mover'), pressed);
  await finger.up();
  await expect(page.locator('.hero-row.mine .hero .armor')).toHaveText('2');
  await expect(page.locator('.board.mine button.minion')).toHaveCount(1);
  expect(await saved(page)).toMatchObject({ mana: 4 });
});

test('a minion played during an animation keeps its place on the board', async ({ page }) => {
  await page.clock.install();
  await quickMatch(page);
  await setUp(page, [YETI, RAPTOR], 2, 10, { foe: { board: [], secrets: [], hp: 30, armor: 0 } });
  const [left, right] = [await center(page, '.board.mine button.minion'), await center(page, '.board.mine button.minion', 1)];
  const foe = await center(page, '.hero-row.foe .hero');
  await freeze(page);
  await drag(page, left, foe);
  await drag(page, await cardSpot(page, 9000), { x: right.x + 20, y: right.y });
  await drag(page, await cardSpot(page, 9001), { x: left.x - 20, y: left.y });
  await page.clock.resume();
  await expect(page.locator('.board.mine button.minion')).toHaveCount(4);
  await settled(page);
  const ids = await page.locator('.board.mine button.minion').evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset.card));
  expect(ids).toEqual([RAPTOR, YETI, YETI, YETI]);
  await expect(page.locator(foeHp)).toHaveText('26');
});

test('a target that is already as good as dead cannot be chosen', ONE_SIZE, async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [FIREBALL, FIREBALL], 1, 10);
  const enemy = await center(page, '.board.foe button.minion');
  await drag(page, await center(page, '.hand-card'), enemy);
  await expect(page.locator('.board.foe > .minion')).toHaveCount(1); // still standing
  await drag(page, await cardSpot(page, 9001), enemy);
  await expect(page.locator('.prompt')).toContainText('Release it on a target');
  await expect(page.locator('.board.foe .minion')).toHaveCount(0);
  await expect(page.locator('.hand-card')).toHaveCount(1);
  expect(await saved(page)).toMatchObject({ mana: 6, hand: 1 });
});

test('a battlecry minion can be dropped and aimed during an attack', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [ARCHER], 1, 10, { attack: 9, foe: { board: [], secrets: [], hp: 30, armor: 0 } });
  const mine = await center(page, '.board.mine button.minion');
  await drag(page, mine, await center(page, '.hero-row.foe .hero'));
  await drag(page, await cardSpot(page, 9000), { x: mine.x + 20, y: mine.y });
  await expect(page.locator('.board.mine > .minion').nth(1)).toHaveClass(/placed/);
  await page.locator('.hero-row.foe .hero').click();
  await expect(page.locator(foeHp)).toHaveText('20');
  await expect(page.locator('.board.mine button.minion')).toHaveCount(2);
  await expect(page.locator('#fx > *')).toHaveCount(0);
});

test('plays that are still waiting survive a reload', ONE_SIZE, async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI, FIREBALL], 0, 10, { foe: { secrets: [], hp: 30, armor: 0 } });
  const foe = await center(page, '.hero-row.foe .hero');
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
  await drag(page, await cardSpot(page, 9001), foe);
  await page.reload();
  await expect(page.locator(foeHp)).toHaveText('24');
  await expect(page.locator('.board.mine button.minion')).toHaveCount(1);
  await expect(page.locator('.hand-card')).toHaveCount(0);
});

// The game asks itself: an Android app's WebView answers the browser's confirm() with no, without showing it.
test('conceding and abandoning ask in the game, never with a browser dialog', async ({ page }) => {
  page.on('dialog', (d) => { errors.push(`browser dialog: ${d.message()}`); void d.dismiss(); });
  await quickMatch(page);
  await setUp(page, [YETI], 0);
  await page.locator('.menu-button').click();
  await page.locator('[data-act="concede"]').click();
  await expect(page.locator('.ask')).toContainText('Concede this match?');
  await page.locator('.ask [data-arg="close"]').click();
  await expect(page.locator('.ask')).toHaveCount(0);
  await expect(page.locator('.match')).toHaveCount(1);
  await page.locator('.menu-button').click();
  await page.locator('[data-act="concede"]').click();
  await page.locator('[data-act="concede"][data-arg="yes"]').click();
  await expect(page.locator('.match')).toHaveCount(0);
  await page.locator('[data-act="abandon"]').click();
  await expect(page.locator('.ask')).toContainText('Abandon this run?');
  await expect(page.locator('.ask [data-arg="yes"]')).toBeInViewport({ ratio: 1 });
  await page.locator('[data-act="abandon"][data-arg="yes"]').click();
  await expect(page.locator('[data-act="new-run"]')).toBeVisible();
});

test('New draft goes back to the hero pick from the gear menu, asking only about a finished deck', async ({ page }) => {
  const press = (act: string, times = 1) => page.evaluate(({ act, times }) => {
    for (let i = 0; i < times; i++) document.querySelector<HTMLElement>(`[data-act="${act}"]`)!.click();
  }, { act, times });
  const redraft = page.locator('.popup [data-act="redraft"]');
  const run = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).run, SAVE_KEY);
  await press('new-run');
  await page.locator('[data-act="pool"]').nth(1).click();
  const { pool } = await run();
  await page.locator('.menu-button').click();
  await expect(redraft).toHaveCount(0); // already at the hero pick
  await page.locator('.menu-button').click();
  await press('class');
  await press('pick', 3);
  await page.locator('.menu-button').click();
  await expect(redraft).toBeInViewport({ ratio: 1 });
  await redraft.click();
  await expect(page.locator('h1')).toHaveText('Choose your hero');
  await expect(page.locator('.menu, .ask')).toHaveCount(0);
  expect(await run()).toMatchObject({ phase: 'CLASS', deck: [], pool });
  await page.locator('[data-act="class"]').first().click();
  await expect(page.locator('h1')).toHaveText('Pick 1 of 30');
  await press('pick', 30);
  await page.locator('.menu-button').click();
  await redraft.click();
  await expect(page.locator('.ask')).toContainText('Start a new draft?');
  await page.locator('.ask [data-arg="close"]').click();
  expect((await run()).deck).toHaveLength(30);
  await page.locator('.menu-button').click();
  await redraft.click();
  await page.locator('.ask [data-arg="yes"]').click();
  await expect(page.locator('h1')).toHaveText('Choose your hero');
});

test('conceding drops the plays that are still waiting', ONE_SIZE, async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI, YETI], 1, 10);
  const board = await center(page, '.field');
  await drag(page, await center(page, '.hand-card'), board);
  await drag(page, await cardSpot(page, 9001), board);
  await page.locator('.menu-button').click();
  await expect(page.locator('[data-act="concede"]')).toBeInViewport({ ratio: 1 });
  await page.locator('[data-act="concede"]').click();
  await page.locator('[data-act="concede"][data-arg="yes"]').click();
  await expect(page.locator('.match')).toHaveCount(0);
  await expect(page.locator('#fx > *')).toHaveCount(0);
  await page.locator('[data-act="fight"]').click();
  await page.locator('[data-act="mulligan"]').click();
  await expect(page.locator('.board.mine .minion')).toHaveCount(0);
  await expect(page.locator('.end-turn')).toBeVisible();
});

test('text cannot be selected', async ({ page }) => {
  await page.locator('h1').first().dblclick();
  await page.keyboard.press('Control+a');
  expect(await page.evaluate(() => getSelection()!.toString())).toBe('');
  await quickMatch(page);
  await setUp(page, [YETI], 1);
  for (const at of ['.supply', '.hero-row.foe .hero', '.field']) await page.locator(at).first().dblclick();
  await page.keyboard.press('Control+a');
  expect(await page.evaluate(() => getSelection()!.toString())).toBe('');
});

test('first-run tips appear once each, where they are needed', REAL_SPEED, async ({ page }) => {
  await page.evaluate(() => { localStorage['classic-arena:settings'] = '{}'; });
  await page.reload();
  const tip = page.locator('.tip');
  const inView = async () => {
    // Measured in one go inside the page: the end of the draft draws the screen again twice, which replaces the tip.
    const b = await page.evaluate(() => document.querySelector('.tip')!.getBoundingClientRect().toJSON() as DOMRect);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.width).toBeGreaterThan(0);
    expect(b.x + b.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.y + b.height).toBeLessThanOrEqual(page.viewportSize()!.height);
    // A tip floats over the screen and never pushes the rest of it out of view, once the screen has slid in.
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(1);
  };
  // Not even while the pools and heroes rise in does the page grow taller than the screen.
  await page.evaluate(() => { const w = window as unknown as { over: number }; w.over = 0; const look = () => { w.over = Math.max(w.over, document.documentElement.scrollHeight - innerHeight); requestAnimationFrame(look); }; look(); });
  await page.locator('[data-act="new-run"]').click();
  await page.locator('[data-act="pool"]').first().click();
  await expect(tip).toContainText('12 wins or 3 losses');
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => (window as unknown as { over: number }).over)).toBeLessThanOrEqual(1);
  await inView();
  await tip.locator('button').click();
  await expect(tip).toHaveCount(0);
  await page.locator('[data-act="class"]').first().click();
  await expect(tip).toContainText('Take one card');
  await inView();
  await tip.locator('button').click();
  await page.evaluate(() => { for (let i = 0; i < 30; i++) document.querySelector<HTMLElement>('[data-act="pick"]')!.click(); });
  await expect(tip).toContainText('3rd loss');
  await inView();
  await page.reload();
  await page.locator('[data-act="resume"]').click();
  await tip.locator('button').click();
  await page.locator('[data-act="fight"]').click();
  await page.locator('[data-act="mulligan"]').click();
  await setUp(page, [YETI], 0);
  await expect(tip).toContainText('Drag a card onto the board');
  await inView();
  const b = (await tip.boundingBox())!;
  expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.y + b.height).toBeLessThanOrEqual((await page.locator('.hand').boundingBox())!.y);
  await drag(page, await center(page, '.hand-card'), await center(page, '.field'));
  await expect(page.locator('.board.mine button.minion')).toHaveCount(1);
  await expect(tip).toHaveCount(0);
});

test('settings open from the bottom right everywhere, fit the screen and close', async ({ page, isMobile }) => {
  const menu = page.locator('.menu-panel');
  // The main menu has no gear: Settings is in its list.
  const check = async (opener = '.menu-button') => {
    await page.locator(opener).click();
    await expect(menu).toContainText('Opponent speed');
    await settled(page);
    const b = (await menu.boundingBox())!;
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.y + b.height).toBeLessThanOrEqual(page.viewportSize()!.height);
    expect(await menu.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    expect(await menu.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1); // all of it shows at once
    const gear = (await page.locator('.menu-button').boundingBox())!;
    const { width, height } = page.viewportSize()!;
    expect(height - gear.y - gear.height).toBe(8);
    // On a computer it keeps nearer the middle, and in a match nearer still.
    const [least, most] = isMobile ? [8, 8] : [8, 140];
    expect(width - gear.x - gear.width).toBeGreaterThanOrEqual(least);
    expect(width - gear.x - gear.width).toBeLessThanOrEqual(most);
    expect(b.y + b.height <= gear.y || b.x + b.width <= gear.x).toBe(true); // above the gear, or beside it on phones
    const inner = await menu.evaluate((el) => el.clientWidth - parseFloat(getComputedStyle(el).paddingLeft) * 2);
    // Two beside each other on a phone, which has no height to spare. Concede and New draft keep a line of their own.
    for (const el of await menu.locator('select, :scope > .btn').all()) {
      const half = isMobile && !await el.evaluate((e) => e.classList.contains('danger'));
      expect((await el.boundingBox())!.width).toBeCloseTo(half ? (inner - 5) / 2 : inner, 0);
    }
    await page.locator('.menu [data-arg="help"]').click();
    await expect(menu).toContainText('Playing cards');
    expect(await menu.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    await menu.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await expect(page.locator('.menu [data-arg="close"]')).toBeInViewport({ ratio: 1 });
    await page.locator('.menu [data-arg="close"]').click();
    await expect(menu).toHaveCount(0);
    await page.locator(opener).click(); // the gear closes what is open, and so does a click beside it
    await page.locator('.menu-button').click();
    await expect(menu).toHaveCount(0);
    await page.locator(opener).click();
    await page.mouse.click(20, height / 2);
    await expect(menu).toHaveCount(0);
  };
  await check('.modes [data-arg="settings"]');
  await page.locator('[data-act="new-run"]').click();
  await page.locator('[data-act="pool"]').first().click();
  await check();
  await page.locator('[data-act="class"]').first().click();
  await check();
  await page.evaluate(() => {
    for (let i = 0; i < 30; i++) document.querySelector<HTMLElement>('[data-act="pick"]')!.click();
    document.querySelector<HTMLElement>('[data-act="fight"]')!.click();
  });
  await check();
});

test('40 life applies to the next match and is locked during one', async ({ page }) => {
  const life = page.getByLabel('40 life');
  await page.locator('.modes [data-arg="settings"]').click();
  await expect(life).toHaveValue('30');
  await life.selectOption('40');
  await page.locator('.menu [data-arg="close"]').click();
  await quickMatch(page);
  await expect(page.locator('.hero .hp')).toHaveText(['40', '40']);
  await page.reload();
  await page.locator('.menu-button').click();
  await expect(life).toBeDisabled();
  await expect(life).toHaveValue('40');
  await page.locator('.menu [data-act="concede"]').click();
  await page.locator('.menu [data-arg="yes"]').click();
  await expect(page.locator('.table')).toHaveCount(0);
  await page.locator('.menu-button').click();
  await expect(life).toBeEnabled();
});

test('the opponent waits while help is open', ONE_SIZE, async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI], 0, 10, LETHAL);
  await page.locator('.end-turn').click();
  await expect(page.locator('.reveal')).toBeVisible();
  await page.locator('.menu-button').click();
  await expect(page.locator('.menu-panel')).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(page.locator('.result')).toHaveCount(0);
  await page.locator('.menu-button').click();
  await expect(page.locator('.result')).toContainText('Defeat');
});

test('opponent speed is remembered and changes the pace', REAL_SPEED_ONE_SIZE, async ({ page }) => {
  await quickMatch(page);
  const time = async (speed: string) => {
    await setUp(page, [YETI], 0, 10, LETHAL);
    await page.locator('.menu-button').click();
    await page.getByLabel('Opponent speed').selectOption(speed);
    await page.locator('.menu-button').click();
    const start = Date.now();
    await page.locator('.end-turn').click();
    await expect(page.locator('.result')).toBeVisible({ timeout: 10_000 });
    return Date.now() - start;
  };
  const fast = await time('very fast');
  expect(await page.evaluate(() => JSON.parse(localStorage['classic-arena:settings']).speed)).toBe('very fast');
  const slow = await time('normal');
  expect(slow).toBeGreaterThan(fast * 1.6);
});

async function audit(page: Page, screen: string, wording = false): Promise<void> {
  // This rule wants labels to repeat the visible text in the same order. Two cases break it harmlessly: cards
  // without art, whose text is in printed order, and bare stat numbers in a match. Labels name and explain both.
  const { violations } = await new AxeBuilder({ page }).disableRules(wording ? [] : ['label-content-name-mismatch']).analyze();
  expect(violations.map((x) => `${screen}: ${x.id} at ${x.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

for (const art of [true, false]) test(`every screen passes an accessibility audit ${art ? 'with' : 'without'} card art`, async ({ page }) => {
  if (art) {
    await page.route(/hearthstone\.wiki\.gg/, (r) => r.fulfill({ contentType: 'image/png', body: PIXEL }));
    await page.reload();
  }
  const check = async (screen: string) => {
    if (['pool choice', 'hero choice', 'draft', 'run'].includes(screen)) {
      await expect(page.locator('h1')).toBeVisible();
      await expect(page.locator('.pool-pick, .hero-pick, .pick, [data-act="fight"]').first()).toBeVisible();
    }
    await settled(page); // text that is still fading in fails the contrast rule
    if (art) await expect(page.locator('.face.art:not(.art-ok)')).toHaveCount(0);
    await audit(page, screen, art && !['match', 'choice'].includes(screen));
  };
  const press = (act: string, times = 1) => page.evaluate(({ act, times }) => {
    for (let i = 0; i < times; i++) document.querySelector<HTMLElement>(`[data-act="${act}"]`)!.click();
  }, { act, times });
  await check('start');
  await page.locator('.modes [data-arg="settings"]').click();
  await check('settings');
  await page.locator('.menu [data-arg="help"]').click();
  await check('help');
  await page.locator('.menu [data-arg="close"]').click();
  await press('new-run');
  await check('pool choice');
  await press('pool');
  await check('hero choice');
  await press('class');
  await press('pick', 12);
  await check('draft');
  await press('pick', 18);
  await check('run');
  await press('fight');
  await expect(page.locator('[data-act="mulligan"]')).toBeVisible();
  await settled(page);
  await check('mulligan');
  await press('mulligan');
  const weapon = { cardId: 'VAN_CS2_082', attack: 1, durability: 2 };
  await setUp(page, [YETI, FIREBALL, WRATH], 3, 10, { me: { weapon }, foe: { weapon, hp: 4, armor: 0, secrets: ['VAN_EX1_287'] } });
  await page.locator('.log-toggle').click();
  await check('match');
  await page.locator('.log-panel [data-act="log"]').click();
  await setUp(page, [WRATH], 1, 10);
  await drag(page, await center(page, '.hand-card'), await center(page, '.field'));
  await expect(page.locator('.modal .choice')).toHaveCount(2);
  await check('choice');
  await setUp(page, [SCARAB], 1, 10);
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
  await expect(page.locator('.discover .pick')).toHaveCount(3);
  await check('discover');
});

test('losing for the third time shows the new record and then the congratulations', ONE_SIZE, async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI], 0, 10, LETHAL);
  await page.evaluate((key) => {
    const saved = JSON.parse(localStorage.getItem(key)!);
    Object.assign(saved.run, { wins: 4, losses: 2 });
    localStorage.setItem(key, JSON.stringify(saved));
  }, SAVE_KEY);
  await page.reload();
  await page.locator('.end-turn').click();
  await expect(page.locator('.result')).toContainText('4 wins, 3 losses');
  await expect(page.locator('.result .btn')).toBeVisible();
  await settled(page);
  await audit(page, 'result');
  await page.locator('.result .btn').click();
  await expect(page.locator('h1')).toHaveText('Congratulations!');
  await expect(page.locator('.laurel')).toContainText('4');
  await expect(page.locator('.score')).toContainText('4 wins, 3 losses');
  const seen = () => page.evaluate(() => ({ over: document.documentElement.scrollHeight - innerHeight, wide: document.documentElement.scrollWidth - innerWidth }));
  await expect(page.locator('[data-act="new-run"]')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.summary')).toBeInViewport({ ratio: 1 });
  expect((await seen()).over).toBeLessThanOrEqual(1);
  expect((await seen()).wide).toBeLessThanOrEqual(0);
  await settled(page);
  await audit(page, 'congratulations');
});

test('an upright phone is asked to turn, and the match waits for it', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'for phones');
  const wide = page.viewportSize()!;
  await quickMatch(page);
  await setUp(page, [YETI], 0, 10);
  await expect(page.locator('#turn')).toBeHidden();
  await page.locator('.end-turn').click();
  await page.setViewportSize({ width: wide.height, height: wide.width });
  await expect(page.locator('#turn')).toBeVisible();
  expect(await page.evaluate(() => document.elementFromPoint(innerWidth / 2, innerHeight / 2)!.closest('#turn') !== null)).toBe(true);
  await page.waitForTimeout(3000);
  await expect(page.locator('.end-turn .lid')).toHaveText('Enemy turn');
  await page.setViewportSize(wide);
  await expect(page.locator('#turn')).toBeHidden();
  await expect(page.locator('.end-turn .lid')).toHaveText('End turn', { timeout: 20_000 });
});

const visibility = (page: Page, selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).visibility);
const drafted = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).run.deck.length, SAVE_KEY);

test('the next picks wait until the card is in the deck list, and an early tap neither hurries it nor picks another', REAL_SPEED, async ({ page }) => {
  await page.locator('[data-act="new-run"]').click();
  await page.locator('[data-act="pool"]').first().click();
  await page.locator('[data-act="class"]').first().click();
  await expect(page.locator('.summary .portrait')).toBeVisible();
  await settled(page);
  const pick = page.locator('[data-act="pick"]').nth(1);
  const id = (await pick.getAttribute('data-id'))!;
  const at = await center(page, '[data-act="pick"]', 1);
  await pick.click();
  // Half way there: saved, but neither counted nor followed by new cards.
  expect(await drafted(page)).toBe(1);
  expect(await visibility(page, '.offer')).toBe('hidden');
  await expect(page.locator('h1')).toHaveText('Pick 1 of 30');
  await expect(page.locator('.deck .count')).toHaveText('0/30');
  expect((await page.locator('.curve em').allTextContents()).join('')).toBe('');
  await expect(page.locator('.deck .count')).toHaveText('1/30');
  expect((await page.locator('.curve em').allTextContents()).join('')).toBe('1');
  expect(await visibility(page, `.deck li[data-card="${id}"]`)).toBe('visible');
  await expect(page.locator('h1')).toHaveText('Pick 2 of 30');
  expect(await visibility(page, '.offer')).toBe('visible');
  await settled(page);

  await pick.click();
  await page.mouse.click(at.x, at.y);
  expect(await visibility(page, '.offer')).toBe('hidden');
  await expect(page.locator('h1')).toHaveText('Pick 2 of 30');
  await expect(page.locator('h1')).toHaveText('Pick 3 of 30');
  expect(await drafted(page)).toBe(2);
  await pick.click(); // and the next click counts again
  await expect(page.locator('.deck .count')).toHaveText('3/30');
});

test('the deck list fills the height, and its scrollbar covers nothing', async ({ page, isMobile }) => {
  await page.evaluate(() => {
    const click = (act: string) => document.querySelector<HTMLElement>(`[data-act="${act}"]`)!.click();
    click('new-run');
    click('pool');
    click('class');
    for (let i = 0; i < 29; i++) click('pick');
  });
  await page.reload();
  await page.locator('[data-act="resume"]').click();
  await page.mouse.move(0, 0); // or the card left under the pointer lifts out of the row
  const fits = async () => {
    await settled(page);
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(1);
    await expect(page.locator('.curve')).toBeInViewport({ ratio: 1 });
    const [hero, curve, deck, help] = await Promise.all(['.summary .portrait', '.curve', '.deck', '.menu-button'].map(async (s) => (await page.locator(s).boundingBox())!));
    expect(hero.x).toBeGreaterThanOrEqual(0);
    expect(curve.x + curve.width).toBeLessThanOrEqual(deck.x);
    expect(deck.x + deck.width).toBeLessThanOrEqual(help.x);
  };
  await fits();
  const size = page.viewportSize()!;
  for (const [width, height] of isMobile ? [] : [[900, 640], [1000, 700], [1920, 1080], [2560, 1440]]) {
    await page.setViewportSize({ width, height });
    await fits();
    const tops = await page.locator('.pick').evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1); // in one row
  }
  await page.setViewportSize(size);
  const list = await page.locator('.deck ul').evaluate((ul) => {
    const right = ul.getBoundingClientRect().left + ul.clientWidth;
    const rows = [...ul.children] as HTMLElement[];
    return {
      clear: Math.min(...rows.map((el) => right - el.getBoundingClientRect().right)),
      cut: rows.map((el) => el.querySelector('strong')!).filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent),
      cards: rows.reduce((n, el) => n + Number(el.querySelector('em')?.textContent!.match(/\d+/)?.[0] ?? 1), 0),
    };
  });
  expect(list).toEqual({ clear: 8, cut: [], cards: 29 });
  const place = async () => { const b = (await page.locator('.summary').boundingBox())!; return [b.x, b.y, b.width, b.height].map(Math.round); };
  const before = await place();
  await page.locator('[data-act="pick"]').first().click();
  await expect(page.locator('[data-act="fight"]')).toBeVisible();
  await fits();
  expect(await place()).toEqual(before); // the hero and the curve have not moved
});

test('reloading while a picked card is on its way keeps the pick, and the last one leads to the run', REAL_SPEED_ONE_SIZE, async ({ page }) => {
  await page.evaluate(() => {
    const click = (act: string) => document.querySelector<HTMLElement>(`[data-act="${act}"]`)!.click();
    click('new-run');
    click('pool');
    click('class');
    for (let i = 0; i < 28; i++) click('pick');
  });
  await page.reload();
  await page.locator('[data-act="resume"]').click();
  await expect(page.locator('h1')).toHaveText('Pick 29 of 30');
  await expect(page.locator('.deck .count')).toHaveText('28/30');
  await page.locator('[data-act="pick"]').first().click();
  await expect(page.locator('h1')).toHaveText('Pick 30 of 30');
  await page.locator('[data-act="pick"]').first().click();
  expect(await visibility(page, '[data-act="fight"]')).toBe('hidden');
  await expect(page.locator('[data-act="fight"]')).toBeVisible();
  await expect(page.locator('.deck .count')).toHaveText('30/30');
  await settled(page);
  await expect(page.locator('#fx > *')).toHaveCount(0);
});

test('with reduced motion drafting only fades', async ({ page }) => {
  await hurry(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => {
    const seen = window as unknown as { flew: number };
    seen.flew = 0;
    new MutationObserver((all) => { seen.flew += all.flatMap((m) => [...m.addedNodes]).length; }).observe(document.getElementById('fx')!, { childList: true });
  });
  await page.locator('[data-act="new-run"]').click();
  await page.locator('[data-act="pool"]').first().click();
  await page.locator('[data-act="class"]').first().click();
  for (let i = 1; i <= 30; i++) {
    await expect(page.locator('h1')).toHaveText(`Pick ${i} of 30`);
    await page.locator('[data-act="pick"]').first().click();
  }
  await expect(page.locator('[data-act="fight"]')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { flew: number }).flew)).toBe(0);
});

test('a match opens with both heroes and deals the hand, and a tap does not skip it', async ({ page }) => {
  await page.locator('[data-act="new-run"]').click();
  await page.locator('[data-act="pool"]').first().click();
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('[data-act="class"]')!.click();
    for (let i = 0; i < 30; i++) document.querySelector<HTMLElement>('[data-act="pick"]')!.click();
  });
  await page.locator('[data-act="fight"]').click();
  const keep = page.locator('[data-act="mulligan"]');
  await expect(page.locator('.versus')).toContainText('VS');
  await page.mouse.click(5, page.viewportSize()!.height / 2);
  await page.waitForTimeout(100);
  await expect(keep).toBeHidden();
  await expect(keep).toBeVisible();
  await settled(page);
  await expect(page.locator('#fx .mover')).toHaveCount(0);
  const picks = page.locator('button.pick');
  const count = await picks.count();
  const labels = await picks.evaluateAll((all) => all.map((el) => el.getAttribute('aria-label')!.replace('Replace ', '')));
  expect(await layoutProblems(page)).toEqual([]);
  await picks.first().click();
  await expect(keep).toHaveText('Replace 1');
  await expect(picks.first()).toHaveAttribute('aria-pressed', 'true');
  await keep.click();
  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).game.players[0].hand.length, SAVE_KEY);
  expect(saved).toBeGreaterThanOrEqual(count);
  await expect(page.locator('.opening')).toHaveCount(0, { timeout: 8000 });
  const hand = await page.locator('.hand-card').evaluateAll((all) => all.map((el) => el.getAttribute('aria-label')!));
  for (const label of labels.slice(1)) expect(hand.some((h) => h.startsWith(label.split(',')[0]))).toBe(true);
  await expect(page.locator('.hand-card')).toHaveCount(saved);
});

test('a turn shows its ribbon, locks overloaded crystals and turns the hero power back', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI], 0, 5, { me: { overloadPending: 2, heroPowerUsed: true }, foe: { hand: [], deck: [], board: [], maxMana: 0, mana: 0, hp: 30, armor: 0, secrets: [] } });
  await expect(page.locator('.hero-row.mine .power')).toHaveClass(/used/);
  // The ribbon is there for a quarter of a second here. expect() looks only once a second after its first tries, so it can miss it.
  const ribbon = page.waitForFunction(() => document.querySelector('.banner')?.textContent === 'Your turn', null, { timeout: 15_000 });
  await page.locator('.end-turn').click();
  await ribbon;
  await expect(page.locator('.hero-row.mine .mana .lock')).toHaveCount(2);
  for (const lock of await page.locator('.hero-row.mine .mana .lock').all()) await expect(lock).toBeVisible();
  expect(await layoutProblems(page)).toEqual([]);
  await expect(page.locator('.hero-row.mine .mana .on')).toHaveCount(4);
  await expect(page.locator('.hero-row.mine .power')).not.toHaveClass(/used/);
  await expect(page.locator('.end-turn')).toHaveText('End turn');
  await expect(page.locator('#fx > *')).toHaveCount(0, { timeout: 8000 });
});

test('a win plays out, and a tap does not skip it', REAL_SPEED, async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI], 1, 0, { foe: { hp: 3, armor: 0, board: [], secrets: [] } });
  await page.locator('.board.mine button.minion').click();
  await page.locator('.hero-row.foe .hero').click();
  const more = page.locator('.result .btn');
  await expect(page.locator('.result')).toContainText('Victory');
  await expect(more).toBeHidden();
  const middle = page.viewportSize()!;
  await page.mouse.click(middle.width / 2, middle.height / 2);
  await page.waitForTimeout(100);
  await expect(more).toBeHidden();
  await expect(more).toBeVisible();
  await expect(page.locator('.pips .win.fresh')).toHaveCount(1);
  await more.click();
  await expect(page.locator('.result')).toHaveCount(0);
  await expect(page.locator('#fx > *')).toHaveCount(0);
  await expect(page.locator('[data-act="fight"]')).toBeVisible();
});

test('Deadly Poison coats the weapon and raises its attack', ONE_SIZE, async ({ page }) => {
  await quickMatch(page);
  await setUp(page, ['VAN_CS2_074'], 0, 5, { me: { weapon: { cardId: 'VAN_CS2_082', attack: 1, durability: 2 } } });
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
  await expect(page.locator('#fx .coat')).toHaveCount(1);
  await expect(page.locator('.hero-row.mine .weapon .atk')).toHaveText('3');
  await expect(page.locator('#fx > *')).toHaveCount(0);
});

test('with reduced motion a match still starts, turns and ends', ONE_SIZE, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await newMatch(page);
  await expect(page.locator('.opening')).toHaveCount(0, { timeout: 8000 });
  await setUp(page, [YETI], 0, 10, LETHAL);
  await page.locator('.end-turn').click();
  await expect(page.locator('.result')).toContainText('Defeat');
  await page.locator('.result .btn').click();
  await expect(page.locator('.result')).toHaveCount(0);
});

const INTELLECT = 'VAN_CS2_023';
const SOULFIRE = 'VAN_EX1_308';
const movers = (page: Page) => page.locator('#fx .mover');

test('the board is as wide as seven minions and the mana stays readable beside the deck', async ({ page, isMobile }) => {
  await quickMatch(page);
  await setUp(page, [YETI], 7);
  const box = async (selector: string) => (await page.locator(selector).first().boundingBox())!;
  const [field, first, last] = [await box('.field'), await box('.board.mine button.minion'), (await page.locator('.board.mine button.minion').last().boundingBox())!];
  expect(first.x).toBeGreaterThanOrEqual(field.x);
  expect(last.x + last.width).toBeLessThanOrEqual(field.x + field.width);
  if (!isMobile) expect(field.width - (last.x + last.width - first.x)).toBeLessThan(first.width);
  for (const row of ['mine', 'foe']) {
    const [mana, deck] = [await box(`.hero-row.${row} .supply`), await box(`.hero-row.${row} .deck-pile`)];
    expect(deck.x - mana.x - mana.width).toBeGreaterThanOrEqual(0);
    expect(deck.x - mana.x - mana.width).toBeLessThan(20);
    if (isMobile) continue;
    for (const width of [1366, 1000]) {
      await page.setViewportSize({ width, height: 768 });
      await page.mouse.move(5, 300);
      await page.locator(`.hero-row.${row} .power`).hover();
      await expect(page.locator('#preview')).toBeVisible();
      const [card, now] = [await box('#preview'), await box(`.hero-row.${row} .supply`)];
      expect(card.x + card.width <= now.x || card.y + card.height <= now.y || card.y >= now.y + now.height).toBe(true);
    }
  }
  expect(await layoutProblems(page)).toEqual([]);
});

test('decks sit at the right, no farther out than End turn on a computer, and drawn cards land in the hand', async ({ page, isMobile }) => {
  await quickMatch(page);
  await setUp(page, [INTELLECT, YETI], 0);
  for (const row of ['mine', 'foe']) {
    const deck = (await page.locator(`.hero-row.${row} .deck-pile`).boundingBox())!;
    if (isMobile) expect(page.viewportSize()!.width - deck.x - deck.width).toBeLessThan(20);
    else {
      const end = (await page.locator('.end-turn').boundingBox())!;
      expect(Math.abs(end.x + end.width - deck.x - deck.width)).toBeLessThan(10);
    }
  }
  if (!isMobile) {
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: 1920, height: 910 });
    for (const selector of ['.hero-row.mine .deck-pile', '.hero-row.foe .deck-pile', '.menu-button']) {
      const box = (await page.locator(selector).boundingBox())!;
      expect(1920 - box.x - box.width).toBeGreaterThan(350);
    }
    expect(await layoutProblems(page)).toEqual([]);
    await page.setViewportSize(size);
  }
  const count = Number(await page.locator('.hero-row.mine .deck-pile b').textContent());
  await drag(page, await center(page, '.hand-card'), await center(page, '.field'));
  await expect(movers(page).first()).toBeAttached();
  await expect(page.locator('.hand-card')).toHaveCount(3);
  await settled(page);
  for (const card of await page.locator('.hand-card').all()) await expect(card).toBeVisible();
  await expect(page.locator('.hero-row.mine .deck-pile b')).toHaveText(String(count - 2));
  await expect(page.locator('#fx > *')).toHaveCount(0);
});

test('a card drawn with a full hand burns, and a discarded card is torn', REAL_SPEED, async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [INTELLECT, ...Array<string>(9).fill(YETI)], 0);
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
  await expect(page.locator('.caption')).toContainText('burned');
  await expect(page.locator('.ember').first()).toBeAttached();
  await settled(page);
  await expect(page.locator('.hand-card')).toHaveCount(10);

  await setUp(page, [SOULFIRE, YETI, YETI], 0, 10, { foe: { hp: 30, armor: 0, secrets: [] } });
  await drag(page, await center(page, '.hand-card'), await center(page, '.hero-row.foe .hero'));
  await expect(page.locator('.caption')).toContainText('discarded');
  await settled(page);
  await expect(page.locator('.hand-card')).toHaveCount(1);
  await expect(page.locator('#fx > *')).toHaveCount(0);
});

test('tapping the table does not hurry the opponent', REAL_SPEED, async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI], 0, 10, LETHAL);
  const board = await center(page, '.board.mine');
  await page.evaluate(() => { // timed in the page, as a busy machine can notice the card late
    const shown: number[] = [];
    Object.assign(window, { shown });
    new MutationObserver(() => { if (Boolean(document.querySelector('.reveal')) !== (shown.length % 2 === 1)) shown.push(performance.now()); }).observe(document.body, { childList: true, subtree: true });
  });
  await page.locator('.end-turn').click();
  await expect(page.locator('.reveal')).toBeVisible();
  while (await page.locator('.reveal').count()) await page.mouse.click(board.x, board.y);
  const [from, to] = await page.evaluate(() => (window as unknown as { shown: number[] }).shown);
  expect(to - from).toBeGreaterThan(700);
  await expect(page.locator('.result')).toContainText('Defeat');
});

test('reduced motion plays the same match without anything flying', ONE_SIZE, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await quickMatch(page);
  await setUp(page, [YETI, INTELLECT], 1);
  await page.evaluate(() => {
    const w = window as unknown as { flew: number };
    w.flew = 0;
    new MutationObserver(() => { w.flew = Math.max(w.flew, document.querySelectorAll('#fx .turner, #fx .specks, #fx .orb, #fx .shard, #fx .hurt-flash, #fx .beam, #fx .wave, #fx .pillar').length); }).observe(document.getElementById('fx')!, { childList: true });
  });
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
  await expect(page.locator('.board.mine button.minion')).toHaveCount(2);
  await drag(page, await center(page, '.hand-card'), await center(page, '.field'));
  await expect(page.locator('.hand-card')).toHaveCount(2);
  await drag(page, await center(page, '.board.mine button.minion.ready'), await center(page, '.board.foe button.minion'));
  await expect(page.locator('.board.foe button.minion .hp')).toHaveText('1');
  await settled(page);
  expect(await page.evaluate(() => (window as unknown as { flew: number }).flew)).toBe(0);
});

async function countShakes(page: Page): Promise<void> {
  await page.evaluate(() => {
    // A shake goes on after a redraw with the same frames, so equal ones count once.
    const seen = new Set<string>();
    const w = window as unknown as { shakes: number };
    w.shakes = 0;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) { if (this.classList.contains('field')) w.shakes = seen.add(JSON.stringify(args[0])).size; else if (this.contains(document.querySelector('.field'))) w.shakes = NaN; // only the board may shake
      return animate.apply(this, args); };
  });
}
const shakes = (page: Page) => page.evaluate(() => (window as unknown as { shakes: number }).shakes);

test('a costly minion lands harder than a cheap one', ONE_SIZE, async ({ page }) => {
  await quickMatch(page);
  const shaken = async (cardId: string) => {
    await setUp(page, [cardId], 1);
    await countShakes(page);
    await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
    await expect(page.locator('.board.mine button.minion')).toHaveCount(2);
    await settled(page);
    await expect(page.locator('.board.mine button.minion').last()).toBeVisible();
    await expect(page.locator('#preview')).toBeHidden(); // it would cover the landing
    return shakes(page);
  };
  expect(await shaken(RAPTOR)).toBe(0);
  expect(await shaken('VAN_CS2_186')).toBe(1);
});

test('your own animation speed starts at normal, is remembered and changes only your actions', REAL_SPEED_ONE_SIZE, async ({ page }) => {
  await quickMatch(page);
  const chosen = page.getByLabel('Your animation speed');
  await page.locator('.menu-button').click();
  await expect(chosen).toHaveValue('normal');
  for (const name of ['Your animation speed', 'Opponent speed']) await expect(page.getByLabel(name).locator('option')).toHaveText(['Normal', 'Fast', 'Very fast']);
  await expect(page.getByLabel('Sound').locator('option')).toHaveText(['0', '25', '50', '75', '100']);
  await page.locator('.menu-button').click();
  const time = async (speed: string) => {
    await setUp(page, [INTELLECT, YETI], 0);
    await page.locator('.menu-button').click();
    await chosen.selectOption(speed);
    await expect(page.getByLabel('Opponent speed')).toHaveValue('fast');
    await page.locator('.menu-button').click();
    const card = await center(page, '.hand-card');
    const board = await center(page, '.board.mine');
    const start = Date.now();
    await drag(page, card, board);
    await expect(page.locator('.hand-card')).toHaveCount(3);
    await settled(page);
    return Date.now() - start;
  };
  const slow = await time('normal');
  const fastest = await time('very fast');
  expect(slow).toBeGreaterThan(fastest + 600);
  await page.reload();
  await page.locator('.menu-button').click();
  await expect(chosen).toHaveValue('very fast');
});

test('an attack shakes the board only when it hits hard, and the dead break apart', ONE_SIZE, async ({ page }) => {
  await quickMatch(page);
  for (const [attack, left, shaken] of [[2, 3, 0], [7, 0, 1]]) {
    await setUp(page, [], 1, 10, { attack });
    await countShakes(page);
    await drag(page, await center(page, '.board.mine button.minion'), await center(page, '.board.foe button.minion'));
    await expect(page.locator('.burst b')).toHaveText([`−${attack}`, '−4']);
    if (!left) await expect(page.locator('.shard').first()).toBeAttached();
    await settled(page);
    expect(await shakes(page)).toBe(shaken);
    await expect(page.locator('.board.foe button.minion')).toHaveCount(left ? 1 : 0);
    if (left) await expect(page.locator('.board.foe button.minion .hp')).toHaveText(String(left));
    await expect(page.locator('.board.mine button.minion .hp')).toHaveText('1');
    await expect(page.locator('#fx > *')).toHaveCount(0);
  }
});

test('a weapon is equipped, and breaks on its last charge', async ({ page }) => {
  const AXE = 'VAN_CS2_106';
  const weapon = page.locator('.hero-row.mine .weapon:not(.none)');
  const foe = { hp: 30, armor: 0, board: [], secrets: [] };
  await quickMatch(page);
  await setUp(page, [AXE], 0, 10, { foe });
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
  await expect(weapon.locator('.hp')).toHaveText('2');
  await settled(page);
  await expect(weapon).toBeVisible();

  await setUp(page, [], 0, 10, { foe, me: { weapon: { cardId: AXE, attack: 3, durability: 1 } } });
  await drag(page, await center(page, '.hero-row.mine .hero'), await center(page, '.hero-row.foe .hero'));
  await expect(page.locator('.shard').first()).toBeAttached();
  await expect(weapon).toHaveCount(0);
  await expect(page.locator('.hero-row.foe .hero .hp')).toHaveText('27');
  await settled(page);
  await expect(page.locator('#fx > *')).toHaveCount(0);
});

test('numbers on the board are green above the card and red once damaged', async ({ page }) => {
  await quickMatch(page);
  const board = [
    { cardId: YETI, attack: 4, maxHealth: 5, damage: 0 },
    { cardId: YETI, attack: 6, maxHealth: 8, damage: 0 },
    { cardId: YETI, attack: 4, maxHealth: 8, damage: 1 }, // 7 is still above its 5
    { cardId: 'VAN_EX1_165t2', attack: 4, maxHealth: 6, baseHealth: 6, damage: 0 }, // Bear Form
  ];
  await setUp(page, [YETI], board.length);
  await page.evaluate(({ key, board }) => {
    const saved = JSON.parse(localStorage.getItem(key)!);
    const [me] = saved.game.players;
    me.board = me.board.map((m: object, i: number) => ({ ...m, ...board[i] }));
    me.weapon = { cardId: 'VAN_CS2_106', attack: 5, durability: 1 };
    localStorage[key] = JSON.stringify(saved);
  }, { key: SAVE_KEY, board });
  await page.reload();
  const kinds = (selector: string) => page.locator(selector).evaluateAll((all) => all.map((el) => ['up', 'hurt'].find((c) => el.classList.contains(c)) ?? ''));
  expect(await kinds('.board.mine .atk')).toEqual(['', 'up', '', '']);
  expect(await kinds('.board.mine b.hp')).toEqual(['', 'up', 'hurt', '']);
  expect(await kinds('.mine .weapon b')).toEqual(['up', 'hurt']);
  const color = (nth: number) => page.locator('.board.mine b.hp').nth(nth).evaluate((el) => getComputedStyle(el).color.match(/\d+/g)!.map(Number));
  const [[r1, g1], [r2, g2]] = [await color(1), await color(2)];
  expect(g1).toBeGreaterThan(r1 + 80);
  expect(r2).toBeGreaterThan(g2 + 80);
});

// Notes the name of every sound that starts.
async function listen(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const names = new WeakMap<object, string>();
    const heard: string[] = [];
    Object.assign(window, { heard });
    const [load, decode, start] = [Response.prototype.arrayBuffer, AudioContext.prototype.decodeAudioData, AudioBufferSourceNode.prototype.start];
    Response.prototype.arrayBuffer = async function () { const data = await load.call(this); names.set(data, /(\w+)\.mp3/.exec(this.url)?.[1] ?? ''); return data; };
    AudioContext.prototype.decodeAudioData = async function (data: ArrayBuffer) { const name = names.get(data)!; const sound = await decode.call(this, data); names.set(sound, name); return sound; };
    AudioBufferSourceNode.prototype.start = function (...when) { heard.push(names.get(this.buffer!)!); start.apply(this, when); };
  });
  await page.reload();
  return () => page.evaluate(() => (window as unknown as { heard: string[] }).heard);
}

test('a poisonous kill sounds like a dropped flask, and no sound plays at 0', ONE_SIZE, async ({ page }) => {
  const heard = await listen(page);
  await quickMatch(page);
  await setUp(page, [YETI], 1, 10, { attack: 2 });
  await page.evaluate((key) => {
    const saved = JSON.parse(localStorage.getItem(key)!);
    Object.assign(saved.game.players[0].board[0], { cardId: 'VAN_EX1_170', baseAttack: 2, baseHealth: 3, maxHealth: 3 });
    localStorage.setItem(key, JSON.stringify(saved));
  }, SAVE_KEY);
  await page.reload();
  await page.locator('.menu-button').click(); // the first click allows sound
  await page.waitForTimeout(700);
  await page.locator('.menu-button').click();
  await page.locator('.board.mine button.minion').click();
  await page.locator('.board.foe .targetable').click();
  await expect(page.locator('.board.foe > .minion')).toHaveCount(0);
  await expect.poll(heard).toEqual(expect.arrayContaining(['button', 'hit', 'poison', 'death']));
  await page.locator('.menu-button').click();
  await page.getByLabel('Sound').selectOption('0');
  const before = (await heard()).length;
  await page.locator('.menu-button').click();
  await page.locator('.end-turn').click();
  await page.waitForTimeout(1500);
  expect((await heard()).length).toBe(before);
  await page.locator('.menu-button').click();
  await expect(page.getByLabel('Sound')).toHaveValue('0');
  await page.getByLabel('Sound').selectOption('100');
  await expect.poll(async () => (await heard()).length).toBeGreaterThan(before);
  expect(await page.evaluate(() => JSON.parse(localStorage['classic-arena:settings']).volume)).toBe(100);
});

test('minions are heard from the wiki when played, attacking and dying', ONE_SIZE, async ({ page }) => {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { spoken });
    HTMLMediaElement.prototype.play = function () { if (this.src.startsWith('https:')) spoken.push(this.src.split('/').pop()!); return Promise.resolve(); };
  });
  await quickMatch(page);
  await setUp(page, [YETI], 1, 10, { attack: 6 });
  const spoken = () => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken);
  await page.locator('.board.mine button.minion').click();
  await page.locator('.board.foe .targetable').click();
  await expect.poll(spoken).toEqual(expect.arrayContaining(['CS2_182_ChillwindYeti_Attack1.wav', 'CS2_182_ChillwindYeti_Death4.wav']));
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
  await expect.poll(spoken).toContain('CS2_182_ChillwindYeti_EnterPlay1.wav');
});

test('summoned tokens are heard, once for a pair of the same', ONE_SIZE, async ({ page }) => {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { spoken });
    HTMLMediaElement.prototype.play = function () { if (this.src.startsWith('https:')) spoken.push(this.src.split('/').pop()!); return Promise.resolve(); };
  });
  await quickMatch(page);
  await setUp(page, ['VAN_CS2_027'], 0);
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
  await expect(page.locator('.board.mine button.minion')).toHaveCount(2);
  await page.waitForTimeout(1500);
  const spoken = await page.evaluate(() => (window as unknown as { spoken: string[] }).spoken);
  expect(spoken.filter((file) => file.startsWith('CS2_'))).toEqual(['CS2_mirror_EnterPlay.wav']);
});

test('a legendary arrives with its music as well as its quote', ONE_SIZE, async ({ page }) => {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { spoken });
    HTMLMediaElement.prototype.play = function () { if (this.src.startsWith('https:')) spoken.push(this.src.split('/').pop()!); return Promise.resolve(); };
  });
  await quickMatch(page);
  await setUp(page, ['VAN_EX1_116'], 0);
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
  await expect.poll(() => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken))
    .toEqual(expect.arrayContaining(['VO_EX1_116_Play_01.wav', 'Pegasus_Stinger_Leeroy_Jenkins.wav']));
});

test('a spell has its own sounds from the wiki, as it is cast and as it lands', ONE_SIZE, async ({ page }) => {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { spoken });
    HTMLMediaElement.prototype.play = function () { if (this.src.startsWith('https:')) spoken.push(this.src.split('/').pop()!); return Promise.resolve(); };
  });
  await quickMatch(page);
  await setUp(page, [FIREBALL], 1);
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.foe button.minion'));
  await expect.poll(() => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken))
    .toEqual(expect.arrayContaining(['FX_FireballEvent01_BirthStart_01.wav', 'FX_FireballEvent04_SpellImpact_01.wav']));
});

test('End turn clicks and flips over, and the opponent handing back has its own sound', ONE_SIZE, async ({ page }) => {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { spoken });
    HTMLMediaElement.prototype.play = function () { if (this.src.startsWith('https:')) spoken.push(this.src.split('/').pop()!); return Promise.resolve(); };
  });
  await quickMatch(page);
  await setUp(page, [], 0);
  await page.locator('.end-turn').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken), { timeout: 30_000 })
    .toEqual(expect.arrayContaining(['FX_EndTurn_Down.wav', 'FX_EndTurnFlip.wav', 'FX_EndTurn_Enemy.wav']));
});

test('damage to a hero sounds like any other, but Life Tap only as itself, and cards and buttons are heard under the mouse', ONE_SIZE, async ({ page }) => {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { spoken });
    HTMLMediaElement.prototype.play = function () { if (this.src.startsWith('https:')) spoken.push(this.src.split('/').pop()!); queueMicrotask(() => this.dispatchEvent(new Event('playing'))); return Promise.resolve(); };
  });
  const spoken = () => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken);
  const blow = 'FX_Minion_AttackImpact.wav';
  await quickMatch(page);
  await setUp(page, [YETI], 0, 10, { me: { heroClass: 'WARLOCK', heroPowerId: 'VAN_HERO_07bp', heroPowerUsed: false, powerUses: 0 } });
  await page.locator('.power[data-act="power"]').click();
  await expect(page.locator('.hero-row.mine .hp')).toHaveText('28');
  await settled(page);
  expect(await spoken()).toContain('Warlock_LifeTap_Cast_1.wav');
  expect(await spoken()).not.toContain(blow);
  await page.locator('.hand-card').first().hover();
  await expect.poll(spoken).toContain('Card_mouse_over.wav');
  await page.locator('.end-turn').hover();
  await expect.poll(spoken).toContain('Small_Mouseover.wav');
  await setUp(page, [], 1);
  await page.locator('.menu-button').click();
  await page.locator('.menu-button').click();
  await drag(page, await center(page, '.board.mine button.minion'), await center(page, '.hero-row.foe .hero'));
  await expect.poll(spoken).toContain(blow);
});

// Every wiki file played, by name. Each counts as started, so nothing falls back to a recording.
async function wikiSounds(page: Page): Promise<(pattern: RegExp) => Promise<number>> {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { spoken });
    HTMLMediaElement.prototype.play = function () { if (this.src.startsWith('https:')) spoken.push(this.src.split('/').pop()!); queueMicrotask(() => this.dispatchEvent(new Event('playing'))); return Promise.resolve(); };
  });
  return async (pattern) => (await page.evaluate(() => (window as unknown as { spoken: string[] }).spoken)).filter((file) => pattern.test(file)).length;
}

test('picking up, putting back, playing and refusing a card are each heard once', ONE_SIZE, async ({ page }) => {
  const heard = await wikiSounds(page);
  const [pickUp, putBack, play, spend, refused] = [/DrawFromHand/, /^Card_mouse_away/, /^Play_card_from_hand/, /^Mana_crystal_expend/, /^UI_no_can_do/];
  await quickMatch(page);
  await setUp(page, [YETI, 'VAN_EX1_561'], 0, 4, { foe: { board: [], secrets: [] } });
  await page.mouse.click(5, 5); // a page is silent until it is clicked
  await drag(page, await center(page, '.hand-card'), await center(page, '.hand-card', 1));
  await expect.poll(() => heard(putBack)).toBe(1);
  expect([await heard(pickUp), await heard(play), await heard(spend)]).toEqual([1, 0, 0]);
  await drag(page, await center(page, '.hand-card', 1), await center(page, '.field')); // costs 9
  await expect.poll(() => heard(refused)).toBe(1);
  expect(await heard(pickUp)).toBe(1);
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
  await expect(page.locator('.board.mine button.minion')).toHaveCount(1);
  await settled(page);
  expect([await heard(pickUp), await heard(putBack), await heard(play), await heard(spend), await heard(refused)]).toEqual([2, 1, 1, 1, 1]);
});

test('an attack, a Hero Power and Fatigue have their own sounds', ONE_SIZE, async ({ page }) => {
  const heard = await wikiSounds(page);
  await quickMatch(page);
  await setUp(page, [], 1, 10, { me: { heroClass: 'WARLOCK', heroPowerId: 'VAN_HERO_07bp', heroPowerUsed: false, powerUses: 0, deck: [], fatigue: 0 }, foe: { secrets: [] } });
  await drag(page, await center(page, '.board.mine button.minion'), await center(page, '.hero-row.foe .hero'));
  await expect.poll(() => heard(/^FX_Minion_AttackLaunch/)).toBe(1);
  await settled(page);
  const blows = await heard(/^FX_Minion_AttackImpact/);
  await page.locator('.power[data-act="power"]').click(); // Life Tap, with no card left to draw
  await expect.poll(() => heard(/^Fatigue_ReaperStrike/)).toBe(1);
  await settled(page);
  expect(await heard(/^Hero_power_icon_flip_off/)).toBe(1);
  expect(await heard(/^FX_Minion_AttackImpact/)).toBe(blows);
});

test('windows and panels are heard opening and closing, and nothing is at volume 0', ONE_SIZE, async ({ page }) => {
  const heard = await wikiSounds(page);
  await quickMatch(page);
  await setUp(page, [], 0);
  const gear = page.locator('.menu-button');
  await gear.click();
  await expect.poll(() => heard(/^Pop_up_dialogue_window_open/)).toBe(1);
  await page.locator('[data-setting="mySpeed"]').selectOption({ index: 0 });
  await expect.poll(() => heard(/^UI_MouseClick/)).toBe(1);
  await gear.click();
  await expect.poll(() => heard(/^Pop_up_dialogue_window_close/)).toBe(1);
  await page.locator('.log-toggle').click();
  await expect.poll(() => heard(/^Hero_panel_slide_on/)).toBe(1);
  await page.locator('.log-toggle').click();
  await expect.poll(() => heard(/^Hero_panel_slide_off/)).toBe(1);
  expect(await heard(/^Tiny_button_press/)).toBe(0);
  await gear.click();
  await page.locator('[data-setting="volume"]').evaluate((el: HTMLInputElement) => { el.value = '0'; el.dispatchEvent(new Event('change', { bubbles: true })); });
  const before = await heard(/./);
  await gear.click();
  await page.locator('.log-toggle').click();
  await page.waitForTimeout(200);
  expect(await heard(/./)).toBe(before);
});

test('the draft and the Collection have sounds of their own', ONE_SIZE, async ({ page }) => {
  const heard = await wikiSounds(page);
  await page.reload();
  await page.locator('[data-act="go"][data-arg="collection"]').click();
  await expect.poll(() => heard(/book_open/)).toBe(1);
  await page.locator('[data-act="page"][data-arg="1"]').click();
  await expect.poll(() => heard(/page_flip_forward/)).toBe(1);
  await page.locator('[data-act="page"][data-arg="-1"]').click();
  await expect.poll(() => heard(/page_flip_back/)).toBe(1);
  await page.locator('[data-act="home"]').click();
  await expect.poll(() => heard(/book_close/)).toBe(1);
  await page.locator('[data-act="new-run"]').click();
  await page.locator('[data-act="pool"]').first().click();
  await page.locator('[data-act="class"]').first().click();
  await expect.poll(() => heard(/^Collection_manager_select_hero/)).toBe(1);
  await expect.poll(() => heard(/^Forge_normal_card_appears/)).toBe(1);
  await page.locator('[data-act="pick"]').first().click();
  await expect.poll(() => heard(/^Forge_select_card/)).toBe(1);
  await expect.poll(() => heard(/^Forge_normal_card_appears/)).toBe(2);
});

test('a weapon that wears, one that breaks and a lost Taunt each have their own sound', ONE_SIZE, async ({ page }) => {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { spoken });
    HTMLMediaElement.prototype.play = function () { if (this.src.startsWith('https:')) spoken.push(this.src.split('/').pop()!); queueMicrotask(() => this.dispatchEvent(new Event('playing'))); return Promise.resolve(); };
  });
  const spoken = () => page.evaluate(() => (window as unknown as { spoken: string[] }).spoken);
  const [worn, broken, taunt] = ['Weapon_Durability_Hit_01.wav', 'Weapon_Destruction_01.wav', 'Taunt_shield_break.wav'];
  await quickMatch(page);
  for (const [durability, heard, silent] of [[2, worn, broken], [1, broken, worn]] as const) {
    await setUp(page, [], 0, 10, { me: { weapon: { cardId: 'VAN_CS2_106', attack: 3, durability }, heroAttacksThisTurn: 0, heroFrozen: false } });
    await drag(page, await center(page, '.hero-row.mine .hero'), await center(page, '.hero-row.foe .hero'));
    await expect.poll(spoken).toContain(heard);
    await settled(page);
    expect(await spoken()).not.toContain(silent);
  }
  await setUp(page, ['VAN_EX1_332'], 1); // Silence
  await page.evaluate((key) => {
    const saved = JSON.parse(localStorage.getItem(key)!);
    Object.assign(saved.game.players[1].board[0], { cardId: 'VAN_CS1_042', baseAttack: 1, baseHealth: 2, attack: 1, maxHealth: 2, taunt: true });
    localStorage.setItem(key, JSON.stringify(saved));
  }, SAVE_KEY);
  await page.reload();
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.foe button.minion'));
  await expect.poll(spoken).toContain(taunt);
});

test('a defeated hero is heard cracking, then exploding', ONE_SIZE, async ({ page }) => {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { spoken });
    HTMLMediaElement.prototype.play = function () { if (this.src.startsWith('https:')) spoken.push(this.src.split('/').pop()!); queueMicrotask(() => this.dispatchEvent(new Event('playing'))); return Promise.resolve(); };
  });
  await quickMatch(page);
  await setUp(page, [FIREBALL], 0, 10, { foe: { hp: 1 } });
  await drag(page, await center(page, '.hand-card'), await center(page, '.hero-row.foe .hero'));
  await expect(page.locator('.result')).toContainText('Victory');
  const spoken = await page.evaluate(() => (window as unknown as { spoken: string[] }).spoken);
  expect(spoken.filter((file) => file.startsWith('Hero_portrait'))).toEqual(['Hero_portrait_crack_1.wav', 'Hero_portrait_explode_1.wav']);
});

test('a Battlecry is shouted once the minion has landed, and not when its condition is not met', ONE_SIZE, async ({ page }) => {
  await page.addInitScript(() => {
    const spoken: string[] = [];
    Object.assign(window, { spoken, cries: 0 });
    HTMLMediaElement.prototype.play = function () { if (this.src.startsWith('https:')) spoken.push(this.src.split('/').pop()!); queueMicrotask(() => this.dispatchEvent(new Event('playing'))); return Promise.resolve(); };
    const look = () => { if (document.querySelector('.cry')) Object.assign(window, { cries: 1 }); requestAnimationFrame(look); };
    look();
  });
  const cried = () => page.evaluate(() => { const w = window as unknown as { spoken: string[]; cries: number }; return [w.cries, w.spoken.includes('Battlecry_1.wav')]; });
  await quickMatch(page);
  for (const [hand, attack, expected] of [[['BRM_033'], '2', [0, false]], [['BRM_033', 'VAN_EX1_561'], '3', [1, true]]] as const) { // Blackwing Technician, then with a Dragon in hand
    await setUp(page, [...hand], 0);
    await page.locator('.menu-button').click(); // the first click allows sound
    await page.locator('.menu-button').click();
    await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
    await expect(page.locator('.board.mine .minion b.atk')).toHaveText(attack);
    await settled(page);
    expect(await cried()).toEqual(expected);
  }
});

test('a Classic to Goblins vs Gnomes run drafts and plays, and the pool screen offers it first next time', ONE_SIZE, async ({ page }) => {
  await page.locator('[data-act="new-run"]').click();
  await expect(page.locator('.pool-pick').first()).toHaveAttribute('data-arg', 'CLASSIC');
  await page.locator('[data-act="pool"][data-arg="GVG"]').click();
  await page.evaluate(() => {
    const click = (act: string) => document.querySelector<HTMLElement>(`[data-act="${act}"]`)!.click();
    click('class');
    for (let i = 0; i < 30; i++) click('pick');
    click('fight');
    click('mulligan');
  });
  await expect(page.locator('.end-turn')).toBeVisible();
  const saved = await page.evaluate((key) => JSON.parse(localStorage[key]) as { run: { pool: string; deck: string[] } }, SAVE_KEY);
  expect(saved.run.pool).toBe('GVG');
  expect(saved.run.deck).toHaveLength(30);
  await page.evaluate((key) => { localStorage.removeItem(key); }, SAVE_KEY);
  await page.reload();
  await page.locator('[data-act="new-run"]').click();
  await expect(page.locator('.pool-pick').first()).toHaveAttribute('data-arg', 'GVG');
  await expect(page.locator('.pool-pick.last')).toContainText('Your last choice');
});

for (const [won, mine, theirs] of [[true, 'VAN_EX1_284', 'VAN_CS2_231'], [false, 'VAN_CS2_231', 'VAN_EX1_284']] as const) {
  test(`a Joust that ${won ? 'works lights up its card' : 'fails only shows both cards'}, and both go back to the decks`, async ({ page }) => {
    const deck = (cardId: string, iid: number) => [{ iid, cardId, costMod: 0 }];
    await quickMatch(page);
    await setUp(page, ['AT_133'], 0, 10, { me: { deck: deck(mine, 9800) }, foe: { deck: deck(theirs, 9900) } });
    await page.evaluate(() => {
      const seen = { most: 0, winners: 0, right: true, inside: true };
      Object.assign(window, { seen });
      const look = () => {
        const cards = [...document.querySelectorAll<HTMLElement>('.jouster')];
        seen.most = Math.max(seen.most, cards.length);
        seen.winners = Math.max(seen.winners, cards.filter((c) => c.classList.contains('winner')).length);
        for (const c of cards) {
          const b = c.getBoundingClientRect();
          seen.right &&= b.left > innerWidth / 2;
          seen.inside &&= b.top >= 0 && b.bottom <= innerHeight && b.right <= innerWidth;
        }
        requestAnimationFrame(look);
      };
      look();
    });
    await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
    await expect(page.locator('.jouster')).toHaveCount(2);
    await expect(page.locator('.board.mine .minion b.atk')).toHaveText('1'); // the result is not given away
    await expect(page.locator('.jouster')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { seen: object }).seen)).toEqual({ most: 2, winners: won ? 1 : 0, right: true, inside: true });
    await expect(page.locator('.board.mine .minion b.atk')).toHaveText(won ? '2' : '1');
    for (const row of ['mine', 'foe']) await expect(page.locator(`.hero-row.${row} .deck-pile b`)).toHaveText('1');
  });
}

test('the bolt of a trigger lights up when it happens, and only then', ONE_SIZE, async ({ page }) => {
  const minion = {
    owner: 0, baseAttack: 5, baseHealth: 5, buffAttack: 0, buffHealth: 0, auraAttack: 0, auraHealth: 0, tempAttack: 0, damage: 0, attack: 5, maxHealth: 5,
    attacksThisTurn: 0, summonedTurn: 0, spellDamage: 0, soulOfForest: 0, ancestralSpirit: 0, wisdom: [], corruptionBy: -1, borrowedFrom: -1,
  };
  await quickMatch(page);
  await setUp(page, [YETI], 0, 10, { me: { board: [{ ...minion, cardId: 'BRM_028', iid: 9100 }, { ...minion, cardId: 'VAN_CS2_142', iid: 9101, spellDamage: 1 }] } });
  await expect(page.locator('[data-key="m:9101"] .spell-light')).toBeVisible();
  await expect(page.locator('[data-key="m:9100"] .bolt')).toBeVisible();
  const lit = () => page.evaluate(() => (document.querySelector('[data-key="m:9100"] .bolt')?.getAnimations().length ?? 0) > 0);
  expect(await lit()).toBe(false);
  await page.locator('[data-act="end"]').click();
  await expect.poll(lit, { intervals: [20] }).toBe(true);
});

const SCARAB = 'LOE_029';
const FINLEY = 'LOE_076';
async function askForCard(page: Page, card = SCARAB, minions = 3): Promise<void> {
  await quickMatch(page);
  await setUp(page, [card, YETI], minions);
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
  await expect(page.locator('.discover .pick')).toHaveCount(3);
  await settled(page);
}

test('Discover shows three whole cards, and the chosen one goes to the hand', async ({ page, isMobile }) => {
  await askForCard(page);
  const problems = await page.evaluate(() => {
    const found: string[] = [];
    const boxes = [...document.querySelectorAll('.discover .pick, .discover .btn, .menu-button')].map((e) => ({ name: e.className, b: e.getBoundingClientRect() }));
    for (const { name, b } of boxes) if (b.left < 0 || b.top < 0 || b.right > innerWidth || b.bottom > innerHeight || b.width < 40 || b.height < 30) found.push(`${name} is cut off or small`);
    boxes.forEach((x, i) => boxes.slice(i + 1).forEach((y) => { if (x.b.left < y.b.right && y.b.left < x.b.right && x.b.top < y.b.bottom && y.b.top < x.b.bottom) found.push(`${x.name} touches ${y.name}`); }));
    const modal = document.querySelector('.discover')!;
    if (modal.scrollHeight > modal.clientHeight || document.documentElement.scrollHeight > innerHeight) found.push('scrolls');
    return found;
  });
  expect(problems).toEqual([]);
  if (isMobile) { // press and hold enlarges, and does not choose
    const card = await press(page, await center(page, '.discover .pick', 1));
    await expect(page.locator('#preview')).toBeVisible();
    expect((await page.locator('#preview .face').boundingBox())!.width).toBeGreaterThan((await page.locator('.discover .pick').first().boundingBox())!.width);
    await card.up();
    await expect(page.locator('#preview')).toBeHidden();
    await expect(page.locator('.discover .pick')).toHaveCount(3);
  }
  const id = (await page.locator('.discover .pick').nth(1).getAttribute('data-id'))!;
  await page.locator('.discover .pick').nth(1).click();
  await expect(page.locator('.discover')).toHaveCount(0);
  await expect(page.locator(`.hand-card[data-card="${id}"]`)).toBeVisible();
  await expect(page.locator('.hand-card')).toHaveCount(2);
  await settled(page);
  await expect(page.locator('.end-turn')).toBeEnabled();
  await page.locator('.log-toggle').click();
  await expect(page.locator('.log li').first()).toContainText('You discover');
});

test('a Discover can be put aside to read the board, but not escaped', async ({ page }) => {
  await askForCard(page);
  await page.goBack();
  await expect(page.locator('.menu-panel')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.menu-panel')).toHaveCount(0);
  await expect(page.locator('.discover .pick')).toHaveCount(3);
  const offered = await page.locator('.discover .pick').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.id));
  await page.locator('.discover [data-act="look"]').click();
  await expect(page.locator('.discover')).toHaveCount(0);
  await expect(page.locator('.end-turn')).toBeDisabled();
  await expect(page.locator('.hand-card.playable, .minion.ready')).toHaveCount(0);
  expect(await layoutProblems(page)).toEqual([]);
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine')); // nothing else can be played
  await expect(page.locator('.board.mine button.minion')).toHaveCount(4);
  await page.locator('.prompt [data-act="look"]').click();
  expect(await page.locator('.discover .pick').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.id))).toEqual(offered);
  await page.reload(); // the same cards are still there
  expect(await page.locator('.discover .pick').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.id))).toEqual(offered);
});

test('Sir Finley\'s choice becomes the Hero Power', ONE_SIZE, async ({ page }) => {
  await askForCard(page, FINLEY, 0);
  const id = (await page.locator('.discover .pick').first().getAttribute('data-id'))!;
  await page.locator('.discover .pick').first().click();
  await expect(page.locator('.mine .power')).toHaveAttribute('data-card', id);
  await expect(page.locator('.hand-card')).toHaveCount(1);
});

test('the opponent chooses face down, and the log does not name the card', REAL_SPEED, async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI], 0, 1, { foe: { hand: [{ iid: 9900, cardId: SCARAB, costMod: 0 }], maxMana: 1, secrets: [] } });
  // What was offered is only in the saved match, so the page is searched for it all along.
  await page.evaluate((key) => {
    const seen = { leaked: [] as string[], backs: 0 };
    Object.assign(window, { seen });
    const save = Storage.prototype.setItem;
    let options: string[] = [];
    Storage.prototype.setItem = function (k: string, value: string) { if (k === key) options = JSON.parse(value).game?.discovery?.options ?? options; save.call(this, k, value); };
    const look = () => {
      seen.backs = Math.max(seen.backs, document.querySelectorAll('.choosing .back').length);
      for (const id of options) if (document.body.innerHTML.includes(`"${id}"`)) seen.leaked.push(id);
      requestAnimationFrame(look);
    };
    look();
  }, SAVE_KEY);
  await page.locator('.end-turn').click();
  await expect(page.locator('.choosing .back')).toHaveCount(3);
  await expect(page.locator('.end-turn')).toBeEnabled({ timeout: 15_000 });
  await page.locator('.log-toggle').click();
  await expect(page.locator('.log')).toContainText('Opponent discovers a card');
  const seen = await page.evaluate(() => (window as unknown as { seen: { leaked: string[]; backs: number } }).seen);
  expect(seen).toEqual({ leaked: [], backs: 3 });
});

test('with reduced motion a Discover only fades', ONE_SIZE, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await askForCard(page);
  await page.locator('.discover .pick').first().click();
  await expect(page.locator('.hand-card')).toHaveCount(2);
  await expect(page.locator('#fx .mover')).toHaveCount(0);
});

for (const [card, line, target] of [
  ['LOE_019t2', 'Golden Monkey turns your hand and deck into Legendary minions'],
  ['LOE_079', 'Map to the Golden Monkey goes into your deck'],
  ['LOE_007', "Cursed! goes into the opponent's hand"],
  ['LOE_104', "The enemy Chillwind Yeti is shuffled into your deck", '.board.foe .minion'],
  ['LOE_011', 'You play Reno Jackson'],
  ['LOEA16_5', 'Mummy Zombie comes for you'],
] as const) test(`${card} plays out on the board and in the log`, ONE_SIZE, async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [card, YETI], 1, 10, { me: { hp: 5, deck: [{ iid: 9800, cardId: RAPTOR, costMod: 0 }] } });
  await drag(page, await center(page, '.hand-card'), await center(page, target ?? '.board.mine'));
  await page.locator('.log-toggle').click();
  await expect(page.locator('.log')).toContainText(line);
  await settled(page);
  await expect(page.locator('.hero-row.mine .deck-pile b')).toHaveText(['LOE_079', 'LOE_104'].includes(card) ? '2' : '1');
  await expect(page.locator('.hand-card:visible')).toHaveCount(1);
  if (card === 'LOE_011') await expect(page.locator('.hero-row.mine .hero b.hp')).toHaveText('30');
  if (card === 'LOE_019t2') await expect(page.locator(`.hand-card[data-card="${YETI}"]`)).toHaveCount(0);
});

test('Cursed! and Ancient Curse strike at the start of the turn', ONE_SIZE, async ({ page }) => {
  await quickMatch(page);
  const card = (cardId: string, iid: number) => ({ iid, cardId, costMod: 0 });
  await setUp(page, ['LOE_007t'], 0, 1, { me: { hp: 30, deck: [card('LOE_110t', 9800), card(YETI, 9801)] }, foe: { hand: [], deck: [card(YETI, 9900)], maxMana: 0, secrets: [] } });
  await page.locator('.end-turn').click();
  await expect(page.locator('.hero-row.mine .hero b.hp')).toHaveText('21', { timeout: 15_000 });
  await expect(page.locator('.hand-card')).toHaveCount(2);
  await page.locator('.log-toggle').click();
  await expect(page.locator('.log')).toContainText('Cursed! deals 2 damage to your hero');
  await expect(page.locator('.log')).toContainText('You draw Ancient Curse, which strikes');
});

const [CTHUN, YOGG] = ['OG_280', 'OG_134'];
// Keeps what was shown beside the board, with whether all of it was on the screen.
async function watchReveals(page: Page): Promise<() => Promise<{ label: string; cls: string; atk: string; hp: string; fits: boolean }[]>> {
  await page.evaluate(() => {
    const seen = new Map<string, unknown>();
    Object.assign(window, { reveals: seen });
    const look = () => {
      const el = document.querySelector('.reveal');
      const label = el?.querySelector('em')?.textContent;
      if (el && label) {
        const boxes = [el.querySelector('em')!, el.querySelector('.face')!].map((e) => e.getBoundingClientRect());
        const fits = boxes.every((b) => b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight);
        seen.set(label, { label, cls: el.className, atk: el.querySelector('.now.atk')?.textContent ?? '', hp: el.querySelector('.now.hp')?.textContent ?? '', fits });
      }
      requestAnimationFrame(look);
    };
    look();
  });
  return () => page.evaluate(() => [...(window as unknown as { reveals: Map<string, never> }).reveals.values()]);
}

test('C\'Thun appears with his new numbers when he grows, and his card in hand shows them', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, ['OG_281', CTHUN], 2, 10, { me: { cthun: { attack: 2, health: 2, seen: true } } });
  const card = page.locator(`.hand-card[data-card="${CTHUN}"]`);
  await expect(card).toHaveAccessibleName(/8 attack, 8 health/);
  const seen = await watchReveals(page);
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
  await expect(card).toHaveAccessibleName(/10 attack, 10 health/);
  await settled(page);
  await expect(page.locator('.reveal')).toHaveCount(0);
  const shown = await seen();
  expect(shown.at(-1)).toMatchObject({ label: "Your C'Thun: 10/10", atk: '10', hp: '10' });
  expect(shown.every((r) => r.fits)).toBe(true);
  expect(await layoutProblems(page)).toEqual([]);
  await page.locator('.log-toggle').click();
  await expect(page.locator('.log')).toContainText("Your C'Thun grows to 10/10");
});

for (const calm of [false, true]) test(`Yogg-Saron shows each spell he casts, and the log lists them${calm ? ', also with reduced motion' : ''}`, calm ? ONE_SIZE : {}, async ({ page }) => {
  if (calm) await page.emulateMedia({ reducedMotion: 'reduce' });
  await quickMatch(page);
  await setUp(page, [YOGG, YETI], 2, 10, { me: { spellsCastThisGame: 6 } });
  const seen = await watchReveals(page);
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
  await expect.poll(async () => (await seen()).at(-1)?.label, { timeout: 20_000 }).toBe('Yogg-Saron casts 6 of 6');
  await expect(page.locator('.reveal')).toHaveCount(0);
  await expect(page.locator('#fx .mover')).toHaveCount(0);
  const shown = await seen();
  expect(shown.map((r) => r.label)).toEqual([1, 2, 3, 4, 5, 6].map((n) => `Yogg-Saron casts ${n} of 6`));
  expect(shown.every((r) => r.fits)).toBe(true);
  await page.locator('.log-toggle').click();
  await expect(page.locator('.log li', { hasText: 'Yogg-Saron casts' })).toHaveCount(6);
});

for (const [card, line, extra, count] of [
  ['OG_122', 'You get 2 copies of Bananas', {}, 3],
  ['OG_090', 'You get ', {}, 4],
  ['OG_254', 'Opponent loses 2 secrets', { foe: { secrets: ['VAN_EX1_289', 'VAN_EX1_295'] } }, 1],
  ['OG_118', 'Your Hero Power becomes', {}, 1],
  ['OG_027', 'Your Chillwind Yeti becomes', {}, 1],
  ['OG_101', 'spending 10 Mana', {}, 1],
  ['OG_239', 'Chillwind Yeti dies', {}, 5],
] as const) test(`${card} plays out on the board and in the log`, ONE_SIZE, async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [card, YETI], 2, 10, extra);
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
  await page.locator('.log-toggle').click();
  await expect(page.locator('.log')).toContainText(line);
  await settled(page);
  await expect(page.locator('.hand-card:visible')).toHaveCount(count);
  await expect(page.locator('.foe .secret')).toHaveCount(0);
});

test('a spell after Cho\'gall shows its cost in red and is paid with Health', ONE_SIZE, async ({ page }) => {
  await quickMatch(page);
  await setUp(page, ['OG_121', FIREBALL], 1);
  await drag(page, await center(page, '.hand-card'), await center(page, '.board.mine'));
  await expect(page.locator('.hand-card .cost-now.blood')).toHaveText('4');
  await drag(page, await center(page, '.hand-card'), await center(page, '.hero-row.foe .hero'));
  await expect(page.locator('.hero-row.mine .hero b.hp')).toHaveText('26');
  await expect(page.locator('.hero-row.mine .mana > span')).toHaveText('3/10');
});
