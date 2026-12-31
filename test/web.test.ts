import { describe, expect, it } from 'vitest';
import { apply, HERO_ATTACKER, legalActions } from '../src/engine/game';
import { powerTargets } from '../src/engine/resolve';
import { arrowPath, arrowSvg } from '../src/web/arrow';
import { cardUrl, fullArtUrl, HERO_ART, heroArt } from '../src/web/art';
import { dragAims, dropPosition, nextStep, withTarget } from '../src/web/interaction';
import { poisons } from '../src/web/looks';
import { soundFile, SOUNDS } from '../src/web/sound';
import { effectUrl, voiceUrl } from '../src/web/voice';
import { PATCHES } from '../src/web/art';
import { SPELLS } from '../src/web/effectFiles';
import cards from '../data/cards.json';
import { parseSettings } from '../src/web/settings';
import { cardLabel, choiceTexts, narrate } from '../src/web/text';
import { clearHand, giveCard, putMinion, setMana, startGame } from './helpers';

const YETI = 'VAN_CS2_182';
const FIREBALL = 'VAN_CS2_029';

function ready() {
  const s = startGame();
  clearHand(s, 0);
  setMana(s, 0, 10);
  return s;
}

describe('interaction steps', () => {
  it('asks for a slot only when the board has minions, and keeps it', () => {
    const s = ready();
    const iid = giveCard(s, 0, YETI);
    expect(nextStep(s, 0, legalActions(s, 0), { src: 'card', iid })).toMatchObject({ need: 'go' });
    const first = putMinion(s, 0, YETI);
    expect(nextStep(s, 0, legalActions(s, 0), { src: 'card', iid }).need).toBe('slot');
    const step = nextStep(s, 0, legalActions(s, 0), { src: 'card', iid, position: 0 });
    if (step.need !== 'go') throw new Error(step.need);
    expect(apply(s, step.action).state.players[0].board[1].iid).toBe(first.iid);
  });

  it('walks choose one cards through choice then target', () => {
    const s = ready();
    putMinion(s, 1, YETI);
    const iid = giveCard(s, 0, 'VAN_NEW1_007');
    const legal = legalActions(s, 0);
    expect(nextStep(s, 0, legal, { src: 'card', iid })).toEqual({ need: 'choice', choices: [0, 1] });
    expect(nextStep(s, 0, legal, { src: 'card', iid, choice: 0 }).need).toBe('target');
    expect(nextStep(s, 0, legal, { src: 'card', iid, choice: 1 }).need).toBe('go');
    expect(choiceTexts('VAN_NEW1_007')).toEqual(['Deal 5 damage to a minion', '2 damage to all enemy minions.']);
  });

  it('resolves spell, attack and power targets', () => {
    const s = ready();
    const iid = giveCard(s, 0, FIREBALL);
    const m = putMinion(s, 0, YETI);
    const legal = legalActions(s, 0);
    expect(withTarget(legal, { src: 'card', iid }, 'h:1')).toMatchObject({ type: 'PLAY', iid, target: { kind: 'hero', player: 1 } });
    expect(withTarget(legal, { src: 'attack', attacker: m.iid }, 'h:1')).toMatchObject({ type: 'ATTACK' });
    expect(withTarget(legal, { src: 'attack', attacker: m.iid }, 'h:0')).toBeUndefined();
    expect(nextStep(s, 0, legal, { src: 'power' }).need).toBe('target');
    expect(nextStep(s, 0, legal, { src: 'attack', attacker: HERO_ATTACKER }).need).toBe('none');
  });
});

describe('dragging', () => {
  it('aims spells and attacks, but minions only once they have a place on the board', () => {
    const s = ready();
    const m = putMinion(s, 0, YETI);
    const spell = { src: 'card', iid: giveCard(s, 0, FIREBALL) } as const;
    const archer = { src: 'card', iid: giveCard(s, 0, 'VAN_CS2_189') } as const;
    const attack = { src: 'attack', attacker: m.iid } as const;
    const aims = (sel: Parameters<typeof nextStep>[3]) => dragAims(s, 0, sel, nextStep(s, 0, legalActions(s, 0), sel));
    expect([aims(spell), aims(attack), aims({ src: 'power' }), aims(archer), aims({ ...archer, position: 0 })]).toEqual([true, true, true, false, true]);
  });

  it('finds the board position under the pointer', () => {
    expect([5, 15, 25, 99].map((x) => dropPosition([10, 20, 30], x))).toEqual([0, 1, 2, 3]);
    expect(dropPosition([], 50)).toBe(0);
  });
});

describe('narration', () => {
  it("never names an opponent's secret when it is played", () => {
    const s = startGame('secret', ['WARRIOR', 'MAGE']);
    const mine = apply(s, { type: 'END_TURN', player: 0 }).state;
    setMana(mine, 1, 10);
    const iid = giveCard(mine, 1, 'VAN_EX1_287');
    const play = { type: 'PLAY', player: 1, iid } as const;
    const r = apply(mine, play);
    const lines = narrate(r.events, mine, r.state, 0, play);
    expect(lines.map((l) => l.text)).toEqual(['Opponent plays a secret']);
    expect(JSON.stringify(lines)).not.toMatch(/287|Counterspell/);
    expect(narrate(r.events, mine, r.state, 1, play)[0].text).toBe('You play Counterspell');
  });
});

describe('rules fixed for human play', () => {
  it('enemy stealthed minions cannot be targeted by spells or hero powers', () => {
    const s = ready();
    const iid = giveCard(s, 0, FIREBALL);
    const foe = putMinion(s, 1, YETI);
    const own = putMinion(s, 0, YETI);
    foe.stealth = own.stealth = true;
    const hit = legalActions(s, 0).flatMap((a) => (a.type === 'PLAY' && a.iid === iid && a.target?.kind === 'minion' ? [a.target.iid] : []));
    expect(hit).toEqual([own.iid]);
    expect(powerTargets(s, 0)).not.toContainEqual({ kind: 'minion', iid: foe.iid });
  });

  it('Ancient of Lore draws two', () => {
    const s = ready();
    const iid = giveCard(s, 0, 'VAN_NEW1_008');
    expect(apply(s, { type: 'PLAY', player: 0, iid, choice: 0 }).state.players[0].hand).toHaveLength(2);
  });
});

describe('card art', () => {
  it('shows The Coin rather than Avatar of the Coin', () => {
    expect(cardUrl('VAN_GAME_002')).toContain('/GAME_005.png/');
    expect(cardUrl(YETI)).toContain(`/${YETI}.png/`);
  });

  it('has art for replaced hero powers and Lord Jaraxxus', () => {
    expect(cardUrl('SHADOWFORM_1')).toContain('/EX1_625t.png/');
    expect(cardUrl('SHADOWFORM_2')).toContain('/EX1_625t2.png/');
    expect(cardUrl('VAN_EX1_tk33')).toContain('/VAN_EX1_tk33.png/');
    expect(heroArt('WARLOCK').img).toContain('Mistress_Nagmara_full.jpg');
    expect(heroArt('WARLOCK', 'VAN_EX1_tk33').img).toContain('Lord_Jaraxxus_full.jpg');
  });

  it('cuts every hero portrait from inside its picture', () => {
    for (const { file, x, y, size } of Object.values(HERO_ART)) {
      expect(Math.min(x, y) - size / 2, file).toBeGreaterThanOrEqual(-0.0001);
      expect(x + size / 2, file).toBeLessThanOrEqual(1.0001);
    }
    expect(heroArt('PALADIN').img).toContain('/HERO_04bq.png'); // its backup
  });

  it('has art for the frog that Hex makes', () => {
    expect(cardUrl('hexfrog')).toContain('/Hexfrog.png/');
  });

  it('finds full art by card name', () => {
    expect(fullArtUrl(YETI)).toBe('https://hearthstone.wiki.gg/images/thumb/Chillwind_Yeti_full.jpg/235px-Chillwind_Yeti_full.jpg');
  });
});

describe('targeting arrow', () => {
  const points = (d: string) => d.slice(1, -1).split('L').map((p) => p.split(' ').map(Number));

  it('widens from its start to its head and ends on the point', () => {
    const p = points(arrowPath(100, 500, 300, 60));
    const width = (i: number) => Math.hypot(p[i][0] - p.at(-1 - i)![0], p[i][1] - p.at(-1 - i)![1]);
    expect(p).toHaveLength(7);
    expect(width(0)).toBeLessThan(width(1));
    expect(width(1)).toBeLessThan(width(2));
    expect(p[3]).toEqual([300, 60]);
  });

  it('is straight, and its point is the middle of the reticle', () => {
    const p = points(arrowPath(0, 0, 400, 0));
    expect(p.map(([, y]) => y).reduce((a, b) => a + b)).toBe(0);
    const svg = arrowSvg(0, 0, 400, 100);
    expect(svg).toContain('L400.0 100.0L');
    expect(svg.match(/<circle[^>]*cx="400.0" cy="100.0"/g)).toHaveLength(2);
  });

  it('copes with no distance and with starting inside the reticle', () => {
    expect(arrowPath(5, 5, 5, 5)).toBe('');
    expect(arrowSvg(50, 50, 50, 50)).not.toContain('NaN');
    expect(arrowSvg(50, 50, 60, 50)).not.toContain('NaN');
  });
});

describe('sounds', () => {
  it('have a file each', () => {
    expect(SOUNDS.filter((name) => !soundFile(name))).toEqual([]);
  });

  it('link a minion\'s recordings on the wiki', () => {
    expect(voiceUrl('VAN_EX1_116', 'play')).toBe('https://hearthstone.wiki.gg/images/VO_EX1_116_Play_01.wav');
    expect(voiceUrl('GVG_110', 'death')).toBe('https://hearthstone.wiki.gg/images/GVG_110_DrBoom_Death.wav');
    expect(voiceUrl('VAN_EX1_014', 'attack')).toBeUndefined();
    expect(voiceUrl('VAN_EX1_116', 'music')).toBe('https://hearthstone.wiki.gg/images/Pegasus_Stinger_Leeroy_Jenkins.wav');
    expect(voiceUrl('VAN_CS2_182', 'music')).toBeUndefined();
  });

  it('give Nefarian a line for the class he faces', () => {
    expect(voiceUrl('BRM_030', 'play', 'MAGE')).toContain('HP_MAGE');
    expect(voiceUrl('BRM_030', 'play')).toContain('HP_GENERIC');
    expect(voiceUrl('BRM_030', 'attack', 'MAGE')).toContain('BRM_030_Attack');
  });

  it('give spell effects to cards that exist', () => {
    const names = new Set(cards.map((c) => c.name));
    expect(Object.keys(SPELLS).filter((name) => !names.has(name))).toEqual([]);
    // Every spell of The Grand Tournament has one.
    expect(cards.filter((c) => c.set === 'TGT' && c.collectible && c.type === 'SPELL' && !SPELLS[c.name]).map((c) => c.name)).toEqual([]);
    expect(effectUrl('Holy Nova cast')).toBe('https://hearthstone.wiki.gg/images/Holy_Nova_cast.wav');
  });

  it('know a poisonous minion by its text', () => {
    expect(['VAN_EX1_170', 'VAN_EX1_522', 'VAN_CS2_182', 'VAN_CS2_074'].map(poisons)).toEqual([true, true, false, false]);
  });
});

describe('settings', () => {
  it('falls back to defaults for missing or damaged values', () => {
    const fresh = { scale: 2, speed: 'fast', mySpeed: 'normal', volume: 75, seen: [], tracker: false, life: 30, era: 'TGT', duels: { TGT: {}, OG: {} } };
    for (const raw of [null, '', '{', 'null', '3', '{"speed":"toString","seen":"draft"}']) expect(parseSettings(raw)).toEqual(fresh);
    expect(parseSettings('{"scale":2,"speed":"normal","mySpeed":"very fast","seen":["draft","gone"]}')).toEqual({ scale: 2, speed: 'normal', mySpeed: 'very fast', volume: 75, seen: ['draft'], tracker: false, life: 30, era: 'TGT', duels: { TGT: {}, OG: {} } });
    expect(parseSettings('{"scale":2,"volume":0}').volume).toBe(0);
    expect(['{"life":40}', '{"life":100}'].map((raw) => parseSettings(raw).life)).toEqual([40, 30]);
    expect(parseSettings('{"volume":30}').volume).toBe(75);
    expect(parseSettings('{"scale":2,"mySpeed":"slow"}').mySpeed).toBe('normal');
  });

  it('keeps the pace of speeds saved under their old names', () => {
    const pace = (speed: string, mySpeed: string) => { const s = parseSettings(JSON.stringify({ speed, mySpeed })); return [s.speed, s.mySpeed]; };
    expect(pace('slow', 'slow')).toEqual(['normal', 'normal']);
    expect(pace('normal', 'fast')).toEqual(['fast', 'very fast']);
    expect(pace('fast', 'very fast')).toEqual(['very fast', 'very fast']);
    expect(parseSettings('{"opponent":"dragon-priest"}')).toMatchObject({ era: 'TGT', duels: { TGT: { opponent: 'dragon-priest' } } });
    expect(parseSettings('{"opponent":3}').duels).toEqual({ TGT: {}, OG: {} });
    const chosen = { era: 'OG', duels: { TGT: { deck: 'a' }, OG: { deck: 'b', opponent: 'c' } } };
    expect(parseSettings(JSON.stringify(chosen))).toMatchObject(chosen);
    expect(parseSettings('{"era":"XYZ","duels":{"OG":null}}')).toMatchObject({ era: 'TGT', duels: { TGT: {}, OG: {} } });
    const once = parseSettings('{"speed":"normal"}');
    expect(parseSettings(JSON.stringify(once))).toEqual(once);
  });
});

describe('spoken card labels', () => {
  it('say what the picture shows', () => {
    expect(cardLabel(YETI)).toBe('Chillwind Yeti, 4 mana, 4 attack, 5 health');
    expect(cardLabel(FIREBALL, 2)).toBe('Fireball, 2 mana, spell. Deal 6 damage.');
    expect(cardLabel('VAN_CS2_106')).toBe('Fiery War Axe, 2 mana, weapon, 3 attack, 2 durability');
    expect(cardLabel('SHADOWFORM_1')).toBe('Mind Spike. Deal 2 damage.');
  });
});

describe('card pictures', () => {
  it('are the earlier upload for a card since reworked, where the wiki has one', () => {
    expect(cardUrl('GVG_004')).toBe('https://hearthstone.wiki.gg/images/archive/20230913150939%21GVG_004.png');
    expect(cardUrl('GVG_054')).toBe('https://hearthstone.wiki.gg/images/thumb/GVG_054.png/235px-GVG_054.png');
    expect(Object.keys(PATCHES)).toEqual(['AT_008', 'AT_019', 'AT_036t', 'AT_046', 'AT_047', 'AT_075', 'LOE_003', 'LOE_038', 'LOE_110t', 'OG_044', 'OG_044a', 'OG_150', 'OG_202c', 'OG_218', 'OG_249a', 'OG_314b', 'OG_315']);
    expect(cardUrl('AT_061')).toBe('https://hearthstone.wiki.gg/images/thumb/Lock_and_Load(92966).png/235px-Lock_and_Load(92966).png');
    expect(cardUrl('AT_001')).toBe('https://hearthstone.wiki.gg/images/archive/20230913143937%21AT_001.png');
    expect(cardUrl('AT_132_HUNTER')).toBe('https://hearthstone.wiki.gg/images/thumb/HERO_05bp2.png/235px-HERO_05bp2.png');
  });
});
