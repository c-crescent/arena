import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { OPPONENTS as ALL } from '../src/decks/opponents';

const OPPONENTS = ALL.filter((o) => o.era === 'TGT');
const OLD_GODS = ALL.filter((o) => o.era === 'OG');
const [SHAMAN] = OPPONENTS;
const RUN = 'classic-arena:v2';
const DECKS = 'classic-arena:decks';
const ONE_SIZE = { tag: '@one-size' };
const errors: string[] = [];
const TOTEMS = { id: 'totems', name: 'My Totems', heroClass: 'SHAMAN', cards: [...SHAMAN.cards] };
const HALF = { id: 'half', name: 'Half a deck', heroClass: 'MAGE', cards: ['VAN_CS2_182', 'VAN_CS2_029'] };

test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/hearthstone\.wiki\.gg/, (route) => route.abort());
  await page.addInitScript(() => {
    localStorage['classic-arena:test-pace'] = '0.25';
    localStorage['classic-arena:settings'] ??= JSON.stringify({ scale: 2, speed: 'fast', seen: ['class', 'draft', 'record', 'match', 'constructed'] });
  });
  await page.goto('/');
});
test.afterEach(() => { expect(errors).toEqual([]); });

const act = (page: Page, name: string, arg?: string) => page.locator(`[data-act="${name}"]${arg === undefined ? '' : `[data-arg="${arg}"]`}`);
const go = (page: Page, place: string) => act(page, 'go', place).click();
const saved = (page: Page) => page.evaluate((key) => JSON.parse(localStorage[key] ?? '{"decks":[]}').decks, DECKS);
const run = (page: Page) => page.evaluate((key) => JSON.parse(localStorage[key]), RUN);

async function withDecks(page: Page, ...decks: object[]): Promise<void> {
  await page.evaluate(([key, all]) => { localStorage[key as string] = JSON.stringify({ version: 1, decks: all }); }, [DECKS, decks] as const);
  await page.reload();
}

async function fits(page: Page): Promise<void> {
  expect(await page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth])).toEqual([0, 0]);
}

async function duel(page: Page): Promise<void> {
  await go(page, 'constructed');
  await act(page, 'duel').click();
  await expect(act(page, 'mulligan')).toBeVisible();
}

// Ends the saved match and shows its result.
async function endWith(page: Page, winner: number | null): Promise<void> {
  await expect(page.locator('.opening h1')).toHaveText('Your opening hand');
  await page.evaluate(([key, won]) => {
    const save = JSON.parse(localStorage[key as string]);
    Object.assign(save.game, { phase: 'ENDED', winner: won });
    localStorage[key as string] = JSON.stringify(save);
  }, [RUN, winner] as const);
  await page.reload();
  await expect(page.locator('.result')).toBeVisible();
}

test('no new screen is taller or wider than the window, and each passes the accessibility check', async ({ page }) => {
  await withDecks(page, TOTEMS, HALF);
  const check = async () => {
    await fits(page);
    // Cards without art show their text in printed order, which the labels do not repeat.
    expect((await new AxeBuilder({ page }).disableRules(['label-content-name-mismatch']).analyze()).violations.map((x) => [x.id, x.nodes.map((n) => n.html.slice(0, 160))])).toEqual([]);
  };
  await go(page, 'collection');
  await check();
  await act(page, 'zoom').first().click();
  await check();
  await page.locator('.zoom .close').click();
  await act(page, 'home').click();
  await go(page, 'decks');
  await check();
  await go(page, 'hero');
  await check();
  await act(page, 'home').click();
  await go(page, 'decks');
  await act(page, 'edit', 'half').click();
  await check();
  await act(page, 'home').click();
  await go(page, 'constructed');
  await check();
  await act(page, 'list', '0').click();
  await check();
});

test('the Collection filters, searches, turns pages and shows a card large', async ({ page, isMobile }) => {
  await go(page, 'collection');
  const size = isMobile ? 5 : 10;
  await expect(page.locator('.shelved')).toHaveCount(size);
  await expect(page.locator('.pager')).toContainText(`877 cards · Page 1 of ${Math.ceil(877 / size)}`);
  const first = await page.locator('.shelved').first().getAttribute('data-id');
  await act(page, 'page', '1').click();
  await expect(page.locator('.pager')).toContainText('Page 2 of');
  await expect(act(page, 'zoom', first!)).toHaveCount(0);

  if (isMobile) {
    await page.locator('select[data-filter="cls"]').selectOption('SHAMAN');
    await act(page, 'filters').click();
  } else await act(page, 'tab', 'SHAMAN').click();
  await expect(page.locator('.pager')).toContainText('57 cards · Page 1 of');
  await act(page, 'cost', '7').click();
  if (isMobile) await act(page, 'filters').click();
  await expect(act(page, 'zoom', 'VAN_NEW1_010')).toBeVisible();

  const search = page.locator('input[type=search]');
  await search.click();
  await search.pressSequentially('zzz');
  await expect(search).toBeFocused();
  await expect(page.locator('.nothing')).toContainText('No cards match.');
  await act(page, 'clear').click();
  await expect(page.locator('.pager')).toContainText('877 cards');
  await search.fill('dr. boom');
  await act(page, 'zoom', 'GVG_110').click();
  await expect(page.locator('.about')).toContainText('Goblins vs Gnomes');
  await expect(page.locator('.about')).toContainText('Legendary');
  await expect(act(page, 'step', '1')).toBeDisabled();
  await page.locator('.zoom .close').click();
  await expect(page.locator('.zoom')).toHaveCount(0);
});

test('a swipe turns the page and opens nothing', async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await go(page, 'collection');
  const box = (await page.locator('.shelf').boundingBox())!;
  const touch = await page.context().newCDPSession(page);
  const at = (x: number) => [{ x, y: box.y + box.height / 2 }];
  const swipe = async (from: number, to: number) => {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(from) });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at((from + to) / 2) });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(to) });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await swipe(box.x + box.width * 0.7, box.x + box.width * 0.2);
  await expect(page.locator('.pager')).toContainText('Page 2 of');
  await swipe(box.x + box.width * 0.2, box.x + box.width * 0.7);
  await expect(page.locator('.pager')).toContainText('Page 1 of');
  await expect(page.locator('.zoom')).toHaveCount(0);
});

test('a deck is built, named, saved as it changes, copied and deleted', async ({ page }) => {
  await go(page, 'decks');
  await go(page, 'hero');
  await act(page, 'deck-class', 'MAGE').click();
  await expect(page.locator('.deck-name')).toHaveValue('Mage deck');
  expect(await saved(page)).toEqual([]);

  const search = page.locator('input[type=search]');
  await search.fill('chillwind yeti');
  const yeti = act(page, 'add', 'VAN_CS2_182');
  await yeti.click();
  await yeti.click();
  await expect(page.locator('.deck .count')).toHaveText('2/30');
  await yeti.click();
  await expect(page.locator('.notice')).toContainText('Only two of each card');
  await search.fill('dr. boom');
  await act(page, 'add', 'GVG_110').click();
  await act(page, 'add', 'GVG_110').click();
  await expect(page.locator('.notice')).toContainText('Only one of each Legendary');
  await act(page, 'remove', 'VAN_CS2_182').click();
  await expect(page.locator('.deck .count')).toHaveText('2/30');
  expect((await saved(page))[0].cards).toEqual(['VAN_CS2_182', 'GVG_110']);

  // The click on Done takes the focus from the name and still counts.
  await page.locator('.deck-name').fill('Boom & <b>Yeti</b>');
  await act(page, 'done').click();
  await expect(page.locator('.shelf-decks strong')).toHaveText('Boom & <b>Yeti</b>');
  await expect(page.locator('.shelf-decks li')).toContainText('2/30 cards');

  await page.reload();
  await go(page, 'decks');
  await act(page, 'copy').click();
  await expect(page.locator('.shelf-decks li')).toHaveCount(2);
  await act(page, 'delete').first().click();
  await expect(page.getByRole('dialog')).toContainText('Delete this deck?');
  await act(page, 'delete', 'yes').click();
  await expect(page.locator('.shelf-decks li')).toHaveCount(1);
  expect(await saved(page)).toHaveLength(1);
});

test('a refused save says so until one works, and nothing is lost', ONE_SIZE, async ({ page }) => {
  await withDecks(page, HALF, TOTEMS);
  await go(page, 'decks');
  await act(page, 'edit', 'half').click();
  await page.evaluate(() => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); };
    Object.assign(window, { mend: () => { Storage.prototype.setItem = real; } });
  });
  await act(page, 'add').first().click();
  await expect(page.locator('.unsaved')).toBeVisible();
  await act(page, 'done').click();
  await expect(page.locator('.unsaved')).toBeVisible();
  await expect(page.locator('.shelf-decks li').first()).toContainText('3/30 cards');
  // Any later change that is saved takes the earlier one with it.
  await page.evaluate(() => (window as unknown as { mend: () => void }).mend());
  await act(page, 'delete', 'totems').click();
  await act(page, 'delete', 'yes').click();
  await expect(page.locator('.unsaved')).toHaveCount(0);
  expect((await saved(page)).map((d: { cards: string[] }) => d.cards.length)).toEqual([3]);
});

test('Constructed offers only AI decks until you have built one', async ({ page }) => {
  await go(page, 'constructed');
  await expect(act(page, 'use')).toHaveCount(OPPONENTS.length);
  await expect(page.locator('.choices hr')).toHaveCount(0);
  await expect(page.locator('.rival .tier')).toHaveCount(OPPONENTS.filter((o) => o.winRate !== undefined).length);
  await expect(act(page, 'opponent', 'dragon-priest').getByRole('img', { name: 'S tier' })).toBeVisible();
  await go(page, 'decks');
  await expect(page.getByRole('heading', { name: 'Deck Building' })).toBeVisible();
  await withDecks(page, HALF);
  await go(page, 'constructed');
  await expect(act(page, 'use', 'half')).toHaveCount(0);
  await page.locator('.own [data-act="edit"]').click();
  await expect(page.locator('.deck-name')).toHaveValue('Half a deck');
});

test('both sides list your own decks, a line and the AI decks, and either can play any of them', async ({ page }) => {
  const ai = OPPONENTS[OPPONENTS.length - 1];
  const ids = ['totems', 'half', ...OPPONENTS.map((o) => o.id)];
  await withDecks(page, TOTEMS, HALF);
  await go(page, 'constructed');
  for (const side of ['.own', '.rival']) {
    expect(await page.locator(`${side} .choose`).evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset.arg))).toEqual(ids);
    await expect(page.locator(`${side} ul + hr + ul`)).toHaveCount(1);
    await expect(page.locator(`${side} ul:first-child .tier`)).toHaveCount(0); // your own decks have no tier
  }
  await expect(act(page, 'opponent', SHAMAN.id)).toHaveAttribute('aria-pressed', 'true');
  await act(page, 'use', ai.id).click();
  await act(page, 'opponent', 'totems').click();
  await fits(page);
  await act(page, 'list', '0').click();
  await expect(page.locator('.listing li')).toHaveCount(new Set(ai.cards).size);
  await page.locator('.listing').getByRole('button', { name: 'Close' }).last().click();
  await act(page, 'list', '1').click();
  await expect(page.locator('.listing li')).toHaveCount(new Set(TOTEMS.cards).size);
  await page.locator('.listing').getByRole('button', { name: 'Close' }).last().click();
  await page.reload();
  await go(page, 'constructed');
  await expect(act(page, 'use', ai.id)).toHaveAttribute('aria-pressed', 'true');
  await expect(act(page, 'use', ai.id)).toBeInViewport({ ratio: 0.9 });
  await expect(act(page, 'opponent', 'totems')).toHaveAttribute('aria-pressed', 'true');
  await act(page, 'duel').click();
  await expect(act(page, 'mulligan')).toBeVisible();
  expect((await run(page)).duel).toEqual({ deckId: ai.id, lists: [ai.cards, TOTEMS.cards] });
  await endWith(page, 0);
  await expect(page.locator('.score')).toHaveCount(0);
  await act(page, 'again').click();
  await expect(act(page, 'mulligan')).toBeVisible();
  expect((await run(page)).duel).toEqual({ deckId: ai.id, lists: [ai.cards, TOTEMS.cards] });
  expect((await saved(page))[0]).not.toHaveProperty('record');
});

test('the era decides the decks on both sides and the cards of a new deck', async ({ page }) => {
  const era = page.getByRole('combobox', { name: 'Era' });
  await withDecks(page, TOTEMS); // saved before decks had an era
  await go(page, 'constructed');
  await expect(act(page, 'use', 'totems')).toBeVisible();
  const last = OPPONENTS[OPPONENTS.length - 1].id;
  await act(page, 'opponent', last).click();
  await era.selectOption('OG');
  await fits(page);
  expect(await page.locator('.rival .choose').evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset.arg))).toEqual(OLD_GODS.map((o) => o.id));
  await expect(act(page, 'use', 'totems')).toHaveCount(0);
  await act(page, 'opponent', 'reno-mage').click();
  await go(page, 'decks');
  await expect(era).toHaveValue('OG');
  await expect(page.locator('.shelf-decks')).toHaveCount(0);
  await go(page, 'hero');
  await act(page, 'deck-class', 'MAGE').click();
  expect(await page.locator('select[data-filter="set"] option').count()).toBe(6);
  const search = page.locator('input[type=search]');
  await search.fill('dr. boom');
  await expect(page.locator('.nothing')).toBeVisible();
  await search.fill('reno jackson');
  await act(page, 'add', 'LOE_011').click();
  expect((await saved(page)).map((d: { era?: string }) => d.era)).toEqual(['OG', 'TGT']);
  await act(page, 'home').click();
  await page.reload();
  await go(page, 'constructed');
  await expect(era).toHaveValue('OG');
  await expect(act(page, 'opponent', 'reno-mage')).toHaveAttribute('aria-pressed', 'true');
  await act(page, 'duel').click();
  await expect(act(page, 'mulligan')).toBeVisible();
  expect((await run(page)).game.pool).toBe('STANDARD');
  await endWith(page, 0);
  await act(page, 'finish').click();
  await era.selectOption('TGT');
  await expect(act(page, 'opponent', last)).toHaveAttribute('aria-pressed', 'true');
  await expect(act(page, 'opponent', last)).toBeInViewport({ ratio: 0.9 });
});

test('the enemy deck can be read from the opening hand on, in the place of the log', async ({ page }) => {
  await withDecks(page, TOTEMS);
  await duel(page);
  await page.locator('.opening [data-act="foe"]').click();
  await expect(page.locator('.foe-deck li')).toHaveCount(new Set(SHAMAN.cards).size);
  await page.locator('.foe-deck').getByRole('button', { name: 'Close' }).click();
  await page.locator('.tracker-toggle').click();
  await expect(page.locator('.tracker li')).toHaveCount(new Set(TOTEMS.cards).size);
  await expect(page.locator('.tracker .count')).toHaveText(/2[67]/);
  await page.locator('.tracker-toggle').click();
  await act(page, 'mulligan').click();
  await expect(page.locator('.end-turn')).toBeEnabled({ timeout: 20_000 });
  await page.locator('.toggles .foe-toggle').click();
  await expect(page.locator('.foe-deck')).toBeVisible();
  await fits(page);
  await page.locator('.foe-deck').getByRole('button', { name: 'Close' }).click();
  await page.locator('.log-toggle').click();
  await expect(page.locator('.log-panel')).toHaveCount(1);
  await expect(page.locator('.foe-deck')).toHaveCount(0);
});

for (const [winner, record] of [[0, { wins: 1, losses: 0, ties: 0 }], [1, { wins: 0, losses: 1, ties: 0 }], [null, { wins: 0, losses: 0, ties: 1 }]] as const) {
  test(`a constructed ${winner === null ? 'tie' : winner ? 'loss' : 'win'} goes to the deck and leaves the waiting run alone`, ONE_SIZE, async ({ page }) => {
    await withDecks(page, TOTEMS);
    await page.evaluate((key) => { localStorage[key] = JSON.stringify({ run: { seed: 's', pool: 'TGT', phase: 'DONE', heroClass: 'MAGE', deck: [], wins: 3, losses: 3, ties: 0 }, game: null, log: [] }); }, RUN);
    await page.reload();
    const before = (await run(page)).run;
    await duel(page);
    await endWith(page, winner);
    await expect(page.locator('.score')).toContainText('My Totems');
    await expect(page.locator('.result')).not.toContainText('does not count');
    await act(page, 'finish').click();
    await expect(page.getByRole('heading', { name: 'Constructed' })).toBeVisible();
    expect((await saved(page))[0].record).toMatchObject(record);
    expect((await run(page)).run).toEqual(before);
    expect((await run(page)).game).toBeNull();
  });
}

test('conceding counts as a loss, and Play again starts the same deck', ONE_SIZE, async ({ page }) => {
  await withDecks(page, HALF, TOTEMS);
  await duel(page);
  await endWith(page, 0);
  await act(page, 'again').click();
  await expect(act(page, 'mulligan')).toBeVisible();
  expect((await saved(page))[1].record).toMatchObject({ wins: 1, losses: 0 });
  await expect(page.locator('.opening h1')).toHaveText('Your opening hand');
  await act(page, 'menu').click();
  await act(page, 'concede').click();
  await act(page, 'concede', 'yes').click();
  await expect(page.getByRole('heading', { name: 'Constructed' })).toBeVisible();
  expect((await saved(page))[1].record).toMatchObject({ wins: 1, losses: 1 });
});

test('a match whose deck was deleted can still be finished', ONE_SIZE, async ({ page }) => {
  await withDecks(page, TOTEMS);
  await duel(page);
  await page.evaluate((key) => { localStorage[key] = JSON.stringify({ version: 1, decks: [] }); }, DECKS);
  await endWith(page, 0);
  await expect(act(page, 'again')).toHaveCount(0);
  await act(page, 'finish').click();
  await expect(page.getByRole('heading', { name: 'Constructed' })).toBeVisible();
  expect(await saved(page)).toEqual([]);
});

test('the Constructed tip appears once', ONE_SIZE, async ({ page }) => {
  await page.evaluate(() => { localStorage['classic-arena:settings'] = JSON.stringify({ scale: 2, speed: 'fast', seen: ['class', 'draft', 'record', 'match'] }); });
  await page.reload();
  await go(page, 'constructed');
  await expect(page.locator('.tip')).toContainText('deck list');
  await page.locator('.tip button').first().click();
  await expect(page.locator('.tip')).toHaveCount(0);
  await page.reload();
  await go(page, 'constructed');
  await expect(page.locator('.tip')).toHaveCount(0);
});

test('the arrows stand beside the cards, and a mouse over a card in the editor shows no second one', async ({ page, isMobile }) => {
  await withDecks(page, HALF);
  await go(page, 'decks');
  await act(page, 'edit', 'half').click();
  const [left, right, first, last] = await Promise.all([act(page, 'page', '-1'), act(page, 'page', '1'), page.locator('.shelved').first(), page.locator('.shelved').nth((await page.locator('.shelved').count()) - 1)].map((l) => l.boundingBox()));
  expect(left!.x + left!.width).toBeLessThanOrEqual(first!.x);
  expect(right!.x).toBeGreaterThanOrEqual(last!.x + last!.width);
  if (isMobile) return;
  await page.locator('.shelved').nth(1).hover();
  await page.locator('.shelved').nth(1).click();
  await page.locator('.shelved').nth(2).hover();
  await expect(page.locator('#preview')).toBeHidden();
  await page.locator('.deck li').first().hover();
  await expect(page.locator('#preview')).toBeVisible();
});

test('Back leaves one screen or panel at a time, and never a match', async ({ page, isMobile }) => {
  const heading = (name: string) => expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  await withDecks(page, TOTEMS);
  await go(page, 'constructed');
  await go(page, 'decks');
  await go(page, 'hero');
  await page.goBack();
  await heading('Deck Building');
  await go(page, 'hero');
  await act(page, 'back').click(); // the game's own arrow does the same
  await heading('Deck Building');
  await act(page, 'edit', 'totems').click();
  await page.locator('.deck-name').fill('Renamed');
  await page.goBack();
  await expect(page.locator('.shelf-decks strong')).toHaveText('Renamed');
  await page.goBack();
  await heading('Constructed');
  await act(page, 'list', '0').click();
  await page.goBack();
  await expect(page.locator('.listing')).toHaveCount(0);
  await act(page, 'duel').click();
  await expect(page.locator('.opening h1')).toHaveText('Your opening hand');
  if (isMobile) {
    await page.locator('.tracker-toggle').click();
    await page.goBack();
    await expect(page.locator('.tracker')).toHaveCount(0);
  }
  await page.goBack();
  await expect(act(page, 'concede')).toBeVisible();
  await page.goBack();
  await expect(act(page, 'concede')).toHaveCount(0);
  await expect(page.locator('.match')).toHaveCount(1);
  await endWith(page, 0);
  await page.goBack();
  await heading('Constructed');
  await page.goBack();
  await expect(page.locator('.modes')).toBeVisible();
  await go(page, 'collection');
  await act(page, 'home').click();
  await expect(page.locator('.modes')).toBeVisible();
  await expect.poll(() => page.evaluate(() => history.state?.depth ?? 0)).toBe(0); // the next Back leaves the game
});

test('a card taken out of a deck can be put back', async ({ page }) => {
  await withDecks(page, HALF);
  await go(page, 'decks');
  await act(page, 'edit', 'half').click();
  await act(page, 'remove', 'VAN_CS2_182').click();
  await expect(page.locator('.deck .count')).toHaveText('1/30');
  await act(page, 'undo').click();
  await expect(page.locator('.deck .count')).toHaveText('2/30');
  await expect(page.locator('.notice span')).toHaveCount(0);
  expect((await saved(page))[0].cards.sort()).toEqual([...HALF.cards].sort());
});

test('controls are large enough for a finger, and tapping a field never zooms in', async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await withDecks(page, TOTEMS, HALF);
  const check = async (screen: string) => expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('button, select, input')]
    .filter((el) => el.offsetWidth && !el.closest('[inert]') && !el.matches('.dim, .take'))
    .filter((el) => el.offsetHeight < 40 || (el.matches('select, input') && parseFloat(getComputedStyle(el).fontSize) < 16)).map((el) => el.outerHTML.slice(0, 120))), screen).toEqual([]);
  await check('menu');
  for (const place of ['collection', 'decks', 'constructed']) {
    await go(page, place);
    await check(place);
    if (place !== 'collection') { await act(page, 'home').click(); continue; }
    await act(page, 'filters').click();
    await check('filters');
    await act(page, 'filters').click();
    await act(page, 'zoom').first().click();
    await check('zoom');
    await page.locator('.zoom .close').click();
    await act(page, 'home').click();
  }
  await go(page, 'decks');
  await act(page, 'edit', 'totems').click();
  await check('editor');
});

test('an upright tablet shows every hero, and the editor keeps its cards off the deck', ONE_SIZE, async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await withDecks(page, HALF);
  await go(page, 'decks');
  await go(page, 'hero');
  for (const hero of await page.locator('.hero-pick').all()) await expect(hero).toBeInViewport({ ratio: 1 });
  await act(page, 'back').click();
  await act(page, 'edit', 'half').click();
  const [cards, pager, deck] = await Promise.all([page.locator('.shelved').first(), page.locator('.pager'), page.locator('.deck')].map((l) => l.boundingBox()));
  expect(cards!.y + cards!.height).toBeLessThanOrEqual(pager!.y);
  expect(pager!.y + pager!.height).toBeLessThanOrEqual(deck!.y);
});
