// Moteur SKYJO classique à deux joueurs. Aucune dépendance à l'interface ou au transport.
export function deck() {
  return [ ...Array(5).fill(-2), ...Array(15).fill(0), ...[-1,1,2,3,4,5,6,7,8,9,10,11,12].flatMap(n => Array(10).fill(n)) ];
}
export function shuffle(cards, random = Math.random) {
  const a = [...cards];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export function newRound({ scores = [0,0], first = null, random = Math.random } = {}) {
  const pile = shuffle(deck(), random);
  const boards = [0,1].map(() => Array.from({length:12}, () => ({ value: pile.pop(), visible: false })));
  return { boards, pile, discard: [pile.pop()], scores: [...scores], phase: 'reveal', reveals: [0,0], first, turn: null, drawn: null, finisher: null, result: null };
}
function assert(ok, message) { if (!ok) throw new Error(message); }
function cell(s, player, index) { assert(Number.isInteger(index) && index >= 0 && index < 12, 'Case invalide'); const c = s.boards[player][index]; assert(c !== null, 'Case retirée'); return c; }
function removeColumns(s, player) {
  for (let col = 0; col < 4; col++) {
    const ids = [col, col + 4, col + 8], cells = ids.map(i => s.boards[player][i]);
    if (cells.every(c => c && c.visible && c.value === cells[0].value)) {
      for (const i of ids) { s.discard.push(s.boards[player][i].value); s.boards[player][i] = null; }
    }
  }
}
function turnCheck(s, player, phase) { assert(player === 0 || player === 1, 'Joueur invalide'); assert(s.phase === phase && s.turn === player, 'Action impossible'); }
function refill(s, random) {
  if (s.pile.length === 0) { assert(s.discard.length > 1, 'Pioche épuisée'); const top = s.discard.pop(); s.pile = shuffle(s.discard, random); s.discard = [top]; }
}
function endTurn(s, player) {
  removeColumns(s, player);
  if (s.finisher !== null) {
    for (let p = 0; p < 2; p++) { for (const c of s.boards[p]) if (c) c.visible = true; removeColumns(s, p); }
    const raw = s.boards.map(b => b.reduce((sum,c) => sum + (c?.value ?? 0), 0));
    const points = [...raw]; if (points[s.finisher] > 0 && raw[s.finisher] >= raw[1-s.finisher]) points[s.finisher] *= 2;
    s.scores = s.scores.map((n,p) => n + points[p]);
    s.result = { raw, points, finisher: s.finisher, gameOver: s.scores.some(n => n >= 100) };
    s.phase = 'finished'; s.turn = null; return;
  }
  if (s.boards[player].every(c => !c || c.visible)) s.finisher = player;
  s.turn = 1-player; s.phase = 'choose';
}
// Renvoie une copie : l'état d'origine reste intact même si l'action est refusée.
export function apply(state, player, action, random = Math.random) {
  const s = structuredClone(state);
  assert(player === 0 || player === 1, 'Joueur invalide');
  if (action.type === 'reveal') {
    assert(s.phase === 'reveal' && s.reveals[player] < 2, 'Révélation impossible');
    const c = cell(s, player, action.index); assert(!c.visible, 'Carte déjà visible'); c.visible = true; s.reveals[player]++;
    if (s.reveals.every(n => n === 2)) {
      const sums = s.boards.map(b => b.reduce((n,c) => n + (c.visible ? c.value : 0), 0));
      s.turn = s.first ?? (sums[0] === sums[1] ? 0 : sums[0] > sums[1] ? 0 : 1); s.phase = 'choose';
    }
  } else if (action.type === 'takeDiscard') {
    turnCheck(s, player, 'choose'); const c = cell(s, player, action.index); const v = s.discard.pop(); s.discard.push(c.value); c.value = v; c.visible = true; endTurn(s, player);
  } else if (action.type === 'draw') {
    turnCheck(s, player, 'choose'); refill(s, random); s.drawn = s.pile.pop(); s.phase = 'drawn';
  } else if (action.type === 'swapDrawn') {
    turnCheck(s, player, 'drawn'); const c = cell(s, player, action.index); s.discard.push(c.value); c.value = s.drawn; c.visible = true; s.drawn = null; endTurn(s, player);
  } else if (action.type === 'discardDrawn') {
    turnCheck(s, player, 'drawn'); const c = cell(s, player, action.index); assert(!c.visible, 'Choisissez une carte cachée'); s.discard.push(s.drawn); s.drawn = null; c.visible = true; endTurn(s, player);
  } else throw new Error('Action inconnue');
  return s;
}
export function view(s, player) {
  assert(player === 0 || player === 1, 'Joueur invalide');
  return { boards: s.boards.map(b => b.map(c => c === null ? null : c.visible ? { visible: true, value: c.value } : { visible: false })), discard: s.discard.at(-1), pileCount: s.pile.length, scores: [...s.scores], phase: s.phase, turn: s.turn, reveals: [...s.reveals], drawn: s.phase === 'drawn' && s.turn === player ? s.drawn : null, finisher: s.finisher, result: s.result };
}
