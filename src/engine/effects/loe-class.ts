// The League of Explorers, class cards.
import { refreshAll } from '../state';
import { reg, tm } from './cards';
import * as P from './primitives';

// Explorer's Hat
reg('LOE_105', {
  spell: (c) => { const m = tm(c); if (m) { P.buff(m, 1, 1); P.giveDeathrattle(m, 'LOE_105'); refreshAll(c.state); } },
  deathrattle: (c) => P.addCardToHand(c.state, c.player, 'LOE_105'),
});

// Unearthed Raptor
reg('LOE_019', { battlecry: (c) => { const m = tm(c); if (m && c.source) P.copyDeathrattles(c.source, m); } });
