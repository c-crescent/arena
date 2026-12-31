export type PlayerId = 0 | 1;
export type CardClass =
  | 'DRUID' | 'HUNTER' | 'MAGE' | 'PALADIN' | 'PRIEST'
  | 'ROGUE' | 'SHAMAN' | 'WARLOCK' | 'WARRIOR' | 'NEUTRAL';
type CardType = 'MINION' | 'SPELL' | 'WEAPON' | 'HERO_POWER' | 'HERO';
export type Rarity = 'FREE' | 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';

export interface CardDef {
  id: string;
  name: string;
  cardClass: CardClass;
  type: CardType;
  rarity?: Rarity;
  cost: number;
  attack?: number;
  health?: number;
  durability?: number;
  text?: string;
  mechanics?: string[];
  overload?: number;
  spellDamage?: number;
  race?: string;
  collectible?: boolean;
  set?: string;
}

export interface CardInstance {
  iid: number;
  cardId: string;
  costMod: number;
  // Stats a minion card gained while in hand, added when it is played.
  handAttack?: number;
  handHealth?: number;
  // Old Gods: a 1/1 copy (Shadowcaster), a Shifter Zerus that has begun to change, and C'Thun bonuses from before this card was one.
  oneOne?: true;
  shifting?: true;
  cthunFrom?: { attack: number; health: number };
  // `costMod` when Naga Sea Witch arrived: only what came after it still counts.
  costBefore?: number;
}

export interface Weapon {
  cardId: string;
  attack: number;
  durability: number;
}

export interface Minion {
  iid: number;
  cardId: string;
  owner: PlayerId;
  baseAttack: number;
  baseHealth: number;
  buffAttack: number;
  buffHealth: number;
  auraAttack: number;
  auraHealth: number;
  tempAttack: number;
  damage: number;
  attack: number;
  maxHealth: number;
  taunt: boolean;
  charge: boolean;
  divineShield: boolean;
  stealth: boolean;
  windfury: boolean;
  frozen: boolean;
  silenced: boolean;
  pendingDestroy: boolean;
  cannotAttack: boolean;
  immune: boolean;
  attacksThisTurn: number;
  summonedTurn: number;
  spellDamage: number;
  rushOnly: boolean;
  soulOfForest: number;
  dieAtTurnEnd: boolean;
  ancestralSpirit: number;
  // Deathrattles other cards gave it, by the id of the card whose Deathrattle it is.
  deathrattles?: string[];
  wisdom: PlayerId[];
  corruption: boolean;
  corruptionBy: number;
  tempStealth: boolean;
  immuneTurn: boolean;
  borrowedFrom: number;
  // Power Word: Glory, one entry per caster.
  glory?: PlayerId[];
  // Dragonhawk Rider: Windfury until the turn ends.
  tempWindfury?: boolean;
  // Echoing Ooze: copy this minion at the end of the turn.
  echo?: boolean;
  // Wee Spellstopper beside it.
  auraElusive?: boolean;
}

export interface PlayerState {
  heroClass: CardClass;
  heroPowerId: string;
  heroPowerUsed: boolean;
  hp: number;
  maxHp: number;
  armor: number;
  weapon: Weapon | null;
  heroAttack: number;
  heroImmune: boolean;
  heroAttacksThisTurn: number;
  heroFrozen: boolean;
  deck: CardInstance[];
  hand: CardInstance[];
  board: Minion[];
  secrets: string[];
  // For each set secret, the secrets it has been shown not to be: public knowledge an opponent can reason from.
  ruledOut?: string[][];
  mana: number;
  maxMana: number;
  tempMana: number;
  overloadLocked: number;
  overloadPending: number;
  fatigue: number;
  cardsPlayedThisTurn: number;
  minionsPlayedThisTurn: number;
  spellsCastThisTurn: number;
  preparationActive: boolean;
  nextSpellCostMod: number;
  enemySpellsCostZero: boolean;
  spellDamageTotal: number;
  nextSecretCostZero: boolean;
  mulliganDone: boolean;
  headcrackReturn: number;
  shoutActive: boolean;
  // Loatheb: added to the cost of this player's spells until the end of their turn.
  spellsCostMore?: number;
  // Friendly minions that died this turn, in order, for Kel'Thuzad.
  diedThisTurn?: string[];
  // Friendly minions that died this game, for Resurrect.
  graveyard?: string[];
  // Hero Power uses this turn and this game, its discount until it is next used, and Saboteur's charge for this turn.
  powerUses?: number;
  powerUsesGame?: number;
  powerDiscount?: number;
  powerTax?: number;
  // Lock and Load casts in effect this turn.
  lockAndLoad?: number;
  // Dragon Consort: taken off the next Dragon played.
  dragonDiscount?: number;
  // Old Gods. Replace `cthun` and `renounced` rather than changing them, as copies of the state share them.
  // What C'Thun has gained, and whether this player has had one.
  cthun?: { attack: number; health: number; taunt?: true; seen?: true };
  // This game: spells played and not countered (Yogg-Saron), and Totems summoned (Thing from Below).
  spellsCastThisGame?: number;
  totemsSummoned?: number;
  // Until the end of the turn: Cho'gall and Embrace the Shadow.
  nextSpellCostsHealth?: boolean;
  healingHurts?: boolean;
  // Renounce Darkness: cards of these classes cost 1 less when drawn.
  renounced?: CardClass[];
  // The newest Naga Sea Witch whose arrival `costBefore` has been noted for.
  seaWitch?: number;
}

export type Target =
  | { kind: 'minion'; iid: number }
  | { kind: 'hero'; player: PlayerId };

export type Action =
  | { type: 'MULLIGAN'; player: PlayerId; replace: number[] }
  | { type: 'PLAY'; player: PlayerId; iid: number; target?: Target; choice?: number; position?: number }
  | { type: 'ATTACK'; player: PlayerId; attacker: number; target: Target }
  | { type: 'POWER'; player: PlayerId; target?: Target; choice?: number }
  // Answers the choice in `GameState.discovery`: an index into its options.
  | { type: 'DISCOVER'; player: PlayerId; index: number }
  | { type: 'END_TURN'; player: PlayerId };

export interface GameEvent {
  type: string;
  [key: string]: unknown;
}

// Which card pool a run drafts from. Random cards in a game come from it too.
export type PoolId = 'CLASSIC' | 'GVG' | 'TGT' | 'LOE' | 'OG' | 'STANDARD';

// A play that stopped because its player has to choose. The rest of the state shows the table as it stood at that moment;
// the answer plays `action` again from `from`, so changes made to that state in between are lost.
export interface Discovery {
  player: PlayerId;
  // Card ids, or a Hero Power's. Only `player` may see them.
  options: string[];
  // What was chosen earlier in the same play.
  picks: string[];
  action: Action;
  // Its log is left empty: the events up to the play are still in the state's own.
  from: GameState;
  // How many events the play has logged so far, and whether triggers were reported.
  shown: number;
  showTriggers: boolean;
}

export interface GameState {
  rngState: number;
  turn: number;
  active: PlayerId;
  players: [PlayerState, PlayerState];
  nextIid: number;
  phase: 'MULLIGAN' | 'PLAY' | 'ENDED';
  winner: PlayerId | null;
  log: GameEvent[];
  spellMult: number;
  pool?: PoolId;
  // Constructed: both players may read the other's deck list, though not the hand or the draw order.
  openLists?: true;
  // Constructed: each player's deck by id, so the opponent can play an AI deck to its own plan.
  deckIds?: readonly [string | null, string | null];
  // Stalagg and Feugen, once either has died this game.
  fallen?: string[];
  discovery?: Discovery;
}

export interface ApplyResult {
  state: GameState;
  events: GameEvent[];
}
