import { expect, test, type Page } from '@playwright/test';

const SAVE_KEY = 'classic-arena:v2';
const YETI = 'VAN_CS2_182';
const FIREBALL = 'VAN_CS2_029';
const errors: string[] = [];

// A fixed run id makes every draft and match the same. Card art is blocked so tests never wait on the wiki.
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/hearthstone\.wiki\.gg/, (route) => route.abort());
  await page.addInitScript(() => { crypto.randomUUID = () => '00000000-0000-4000-8000-000000000002'; });
  await page.goto('/');
});
test.afterEach(() => { expect(errors).toEqual([]); });

// The same clicks without waiting for each one to settle, for tests that are not about the draft.
async function quickMatch(page: Page): Promise<void> {
  await page.evaluate(() => {
    const click = (act: string) => document.querySelector<HTMLElement>(`[data-act="${act}"]`)!.click();
    click('new-run');
    click('class');
    for (let i = 0; i < 30; i++) click('pick');
    click('fight');
    click('mulligan');
  });
}

async function newMatch(page: Page): Promise<void> {
  await page.locator('[data-act="new-run"]').click();
  await page.locator('[data-act="class"]').first().click();
  for (let i = 1; i <= 30; i++) {
    await expect(page.locator('h1')).toHaveText(`Pick ${i} of 30`);
    await page.locator('[data-act="pick"]').first().click();
  }
  await page.locator('[data-act="fight"]').click();
  await page.locator('[data-act="mulligan"]').click();
}

// Rewrites the saved match into the wanted position on the player's turn, then reloads into it.
async function setUp(page: Page, hand: string[], minions: number, mana = 10, extra: { me?: object; foe?: object } = {}): Promise<void> {
  await page.evaluate(({ key, hand, minions, mana, yeti, extra }) => {
    const saved = JSON.parse(localStorage.getItem(key)!);
    const [me, foe] = saved.game.players;
    saved.game.active = 0;
    me.hand = hand.map((cardId, i) => ({ ...me.hand[0], cardId, iid: 9000 + i }));
    me.mana = me.maxMana = mana;
    const minion = {
      cardId: yeti, baseAttack: 4, baseHealth: 5, buffAttack: 0, buffHealth: 0, auraAttack: 0, auraHealth: 0, tempAttack: 0, damage: 0,
      attack: 4, maxHealth: 5, taunt: false, charge: false, divineShield: false, stealth: false, windfury: false, frozen: false,
      silenced: false, pendingDestroy: false, cannotAttack: false, attacksThisTurn: 0, immune: false,
      summonedTurn: 0, spellDamage: 0, rushOnly: false, soulOfForest: 0, dieAtTurnEnd: false, ancestralSpirit: 0, wisdom: [],
      corruption: false, corruptionBy: -1, tempStealth: false, immuneTurn: false, borrowedFrom: -1,
    };
    me.board = Array.from({ length: minions }, (_, i) => ({ ...minion, owner: 0, iid: 9100 + i }));
    foe.board = Array.from({ length: minions }, (_, i) => ({ ...minion, owner: 1, iid: 9200 + i }));
    Object.assign(me, extra.me);
    Object.assign(foe, extra.foe);
    localStorage.setItem(key, JSON.stringify(saved));
    Storage.prototype.setItem = () => {}; // the page being left must not save over this
  }, { key: SAVE_KEY, hand, minions, mana, yeti: YETI, extra });
  await page.reload();
  await expect(page.locator('.hand-card')).toHaveCount(hand.length);
}

async function layoutProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const problems: string[] = [];
    const all = (s: string) => [...document.querySelectorAll<HTMLElement>(s)];
    const hit = (a: DOMRect, b: DOMRect) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    for (const el of all('.hand-card .face, .hero, .power, .weapon, .minion, .slot, .end-turn, .log-toggle')) {
      const r = el.getBoundingClientRect();
      const name = `${el.className} ${Math.round(r.left)},${Math.round(r.top)} to ${Math.round(r.right)},${Math.round(r.bottom)}`;
      if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) problems.push(`off screen: ${name}`);
      for (const b of all('.end-turn, .log-toggle')) if (el !== b && hit(r, b.getBoundingClientRect())) problems.push(`touches ${b.className}: ${name}`);
    }
    for (const card of all('.hand-card:not(.selected) .face')) for (const other of all('.hero, .power, .weapon, .minion')) {
      if (hit(card.getBoundingClientRect(), other.getBoundingClientRect())) problems.push(`card covers ${other.className}`);
    }
    for (const m of all('.minion, .weapon')) for (const h of all('.hero')) {
      if (hit(m.getBoundingClientRect(), h.getBoundingClientRect())) problems.push(`${m.className} covers a hero`);
    }
    if (document.documentElement.scrollWidth > innerWidth) problems.push('page scrolls sideways');
    return problems;
  });
}

async function coveredByReader(page: Page): Promise<number> {
  return page.evaluate(() => {
    const r = document.querySelector('.reader')!.getBoundingClientRect();
    return [...document.querySelectorAll('.targetable, .slot, [data-act="cancel"]')].filter((t) => {
      const b = t.getBoundingClientRect();
      return r.left < b.right - 1 && b.left < r.right - 1 && r.top < b.bottom - 1 && b.top < r.bottom - 1;
    }).length;
  });
}

test('a whole turn can be played from a new run', async ({ page }) => {
  await newMatch(page);
  await expect(page.locator('.end-turn')).toBeEnabled({ timeout: 20_000 });
  await page.locator('.end-turn').click();
  await expect(page.locator('.end-turn')).toBeDisabled();
  await expect(page.locator('.end-turn')).toBeEnabled({ timeout: 25_000 });
});

test('nothing is cut off or covered, from an empty board to a full one', async ({ page }) => {
  await quickMatch(page);
  for (const [cards, minions] of [[1, 0], [4, 2], [10, 7]]) {
    const weapon = { cardId: 'VAN_CS2_082', attack: 1, durability: 2 };
    await setUp(page, Array<string>(cards).fill(YETI), minions, 10, { me: { weapon }, foe: { weapon } });
    await expect(page.locator('.weapon .oval')).toHaveCount(2);
    expect(await layoutProblems(page), `${cards} cards, ${minions} minions`).toEqual([]);
  }
});

test('end turn sits at the middle right of the board', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI], 7);
  const end = (await page.locator('.end-turn').boundingBox())!;
  const foe = (await page.locator('.board.foe').boundingBox())!;
  const mine = (await page.locator('.board.mine').boundingBox())!;
  expect(Math.abs(end.y + end.height / 2 - (foe.y + mine.y + mine.height) / 2)).toBeLessThan(3);
  expect(foe.x + foe.width - end.x - end.width).toBeLessThan(20);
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
  await expect(panel.locator('[data-act="concede"]')).toBeInViewport();
  await page.locator('.end-turn').click();
  await expect(panel).toContainText("Opponent's turn");
  await panel.locator('[data-act="log"]').click();
  await expect(panel).toHaveCount(0);
});

test('every card in a full hand can be selected', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, Array<string>(10).fill(YETI), 0);
  for (let i = 0; i < 10; i++) {
    const box = (await page.locator('.hand-card').nth(i).boundingBox())!;
    const next = i < 9 ? (await page.locator('.hand-card').nth(i + 1).boundingBox())!.x : box.x + box.width;
    expect(next - box.x).toBeGreaterThanOrEqual(24);
    await page.mouse.click(box.x + (next - box.x) / 2, box.y + box.height / 2);
    await expect(page.locator('.hand-card').nth(i)).toHaveClass(/selected/);
    await page.keyboard.press('Escape');
    await page.mouse.move(1, 1);
  }
});

test('tapping a card on a phone enlarges it without hiding its targets', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'desktop shows cards on hover');
  await quickMatch(page);
  await setUp(page, [YETI, FIREBALL], 6, 4);
  const reader = page.locator('.reader');
  await expect(reader).toHaveCount(0);

  await page.locator('.hand-card').nth(1).tap();
  await expect(reader).toBeVisible();
  await expect(reader).toContainText('Fireball');
  expect(await coveredByReader(page)).toBe(0);
  const box = (await reader.boundingBox())!;
  const view = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(view.height);

  await page.locator('[data-act="cancel"]').tap();
  await page.locator('.hand-card').nth(0).tap();
  await expect(page.locator('.slot')).toHaveCount(7);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await coveredByReader(page)).toBe(0);
  await page.locator('[data-act="cancel"]').tap();

  await page.locator('.hand-card').nth(1).tap();
  await page.locator('.hero-row.foe .hero').tap();
  await expect(page.locator('.hand-card')).toHaveCount(1);
  await expect(reader).toHaveCount(0);
});

test('a card you cannot afford can still be read by tapping it', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'desktop shows cards on hover');
  await quickMatch(page);
  await setUp(page, [YETI, FIREBALL], 1, 0);
  await page.locator('.hand-card').nth(1).tap();
  await expect(page.locator('.reader')).toContainText('Fireball');
  await page.locator('.prompt').tap();
  await expect(page.locator('.reader')).toHaveCount(0);
});

test('a minion without full art falls back to its card picture', async ({ page }) => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await page.route(/235px-VAN_CS2_182\.png/, (route) => route.fulfill({ contentType: 'image/png', body: png }));
  await quickMatch(page);
  await setUp(page, [FIREBALL], 1);
  const tile = page.locator('.board.mine .oval');
  await expect(tile).toHaveClass(/art-ok/);
  await expect(tile.locator('img')).toHaveAttribute('src', /VAN_CS2_182\.png$/);
  await expect(tile.locator('img')).not.toHaveClass(/full/);
});

test('the opponent\'s spell is shown, aimed and logged', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI], 0, 10, { me: { hp: 4 }, foe: { hand: [{ iid: 9900, cardId: FIREBALL, costMod: 0 }], maxMana: 9, secrets: [] } });
  await page.locator('.end-turn').click();
  await expect(page.locator('.reveal')).toContainText('Opponent plays');
  await expect(page.locator('.reveal')).toContainText('Fireball');
  const box = (await page.locator('.reveal').boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  await expect(page.locator('.aim circle')).toBeVisible();
  await expect(page.locator('.result')).toContainText('Defeat');
});

test('a triggered secret is shown and explains the stopped attack', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI], 1, 0, { foe: { board: [], secrets: ['VAN_EX1_611'] } });
  await page.locator('.board.mine button.minion').click();
  await page.locator('.hero-row.foe .hero').click();
  await expect(page.locator('.reveal')).toContainText('Enemy secret triggers');
  await expect(page.locator('.reveal')).toContainText('Freezing Trap');
  await expect(page.locator('.board.mine button.minion')).toHaveCount(0);
  await page.locator('.log-toggle').click();
  await expect(page.locator('.log')).toContainText('Chillwind Yeti attacks the enemy hero');
});

test('clicking ahead skips my own animations without losing the click', async ({ page }) => {
  await quickMatch(page);
  await setUp(page, [YETI], 3, 0, { foe: { board: [], secrets: [], hp: 30, armor: 0 } });
  for (let i = 0; i < 3; i++) {
    await page.evaluate((iid) => document.querySelector<HTMLElement>(`[data-key="m:${iid}"]`)!.click(), 9100 + i);
    await expect(page.locator('.hero-row.foe .hero.targetable')).toBeVisible();
    await page.evaluate(() => document.querySelector<HTMLElement>('.hero-row.foe .hero')!.click());
  }
  await expect(page.locator('.hero-row.foe .hero .hp')).toHaveText('18');
});
