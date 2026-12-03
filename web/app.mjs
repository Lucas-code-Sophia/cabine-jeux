import * as sky from '../game/skyjo.mjs';
import * as uno from '../game/uno.mjs';
import { createHost } from '../game/session.mjs';

const root = document.querySelector('#app');
let game = null, state = null, player = 0, mode = 'menu', pending = null, notice = '', announce = false, lastAction = null;
let selectedUnoRules = 'traditional';
let network = false, role = null, connected = false, arbiter = null, sessionId = null, revision = 0, awaiting = false, connectionStatus = '';
const native = window.webkit?.messageHandlers?.bluetooth;
function sendNative(cmd, extra = {}) { native?.postMessage({cmd, ...extra}); }
function transmit(object) { if (!connected) { notice = 'Connexion interrompue.'; render(); return false; } sendNative('send', {data: JSON.stringify(object)}); return true; }
function showSnapshot(snapshot) { game = snapshot.game; state = snapshot.state; player = snapshot.player; revision = snapshot.revision; sessionId = snapshot.sessionId; awaiting = false; pending = null; notice = ''; mode = state.phase === 'finished' ? 'result' : 'play'; render(); }
function broadcast(result) { showSnapshot(result.host); transmit(result.guest); }
window.addEventListener('cabine-bluetooth', event => {
  const d = event.detail;
  if (d.type === 'status') {
    const was = connected; connected = !!d.connected; connectionStatus = d.status;
    if (!connected) awaiting = false;
    if (connected && !was && role === 'guest') transmit({protocol:1,type:'sync'});
    if (connected && !was && role === 'host' && arbiter) transmit(arbiter.view(1));
    render(); return;
  }
  if (d.type === 'error') { awaiting = false; notice = d.status; render(); return; }
  if (d.type !== 'message') return;
  try {
    const msg = JSON.parse(d.data); if (msg.protocol !== 1) throw Error('Version incompatible');
    if (role === 'host' && msg.type === 'sync') { if (arbiter) transmit(arbiter.view(1)); return; }
    if (role === 'host' && msg.type === 'action' && arbiter) { try { broadcast(arbiter.command(1,msg)); } catch (e) { transmit({protocol:1,type:'error',message:e.message}); transmit(arbiter.view(1)); } return; }
    if (role === 'guest' && msg.type === 'snapshot' && msg.player === 1) { showSnapshot(msg); return; }
    if (role === 'guest' && msg.type === 'error') { awaiting = false; notice = msg.message; render(); }
  } catch { notice = 'Message reçu invalide.'; render(); }
});
const names = { skyjo: 'SKYJO', uno: 'UNO' };
function el(tag, text = '', cls = '') { const node = document.createElement(tag); node.textContent = text; node.className = cls; return node; }
function button(text, fn, cls = '', disabled = false) { const node = el('button', text, cls); node.type = 'button'; node.disabled = disabled; node.addEventListener('click', fn); return node; }
function passTo(next) { player = next; pending = null; notice = ''; announce = false; mode = 'pass'; render(); }
function perform(p, action) {
  lastAction = action;
  if (network) {
    if (!connected || awaiting) return;
    const msg = {protocol:1,type:'action',sessionId,id:`${Date.now()}-${Math.random().toString(36).slice(2)}`,revision,action};
    if (role === 'host') { try { broadcast(arbiter.command(0, msg)); } catch (e) { notice=e.message; render(); } }
    else {
      awaiting = transmit(msg); render();
      if (awaiting) setTimeout(() => { if (awaiting && connected && revision === msg.revision) { awaiting = false; notice = 'Synchronisation demandée.'; transmit({protocol:1,type:'sync'}); render(); } }, 5000);
    }
    return;
  }
  try {
    state = (game === 'skyjo' ? sky : uno).apply(state, p, action);
    notice = ''; pending = null; announce = false;
    if (state.phase === 'finished') mode = 'result';
    else if (game === 'skyjo' && action.type === 'reveal' && state.reveals[p] === 2) { mode = 'reveal-confirm'; render(); return; }
    else if (game === 'skyjo' && state.phase === 'reveal') { /* Le même joueur retourne sa seconde carte. */ }
    else if (state.turn !== p) { passTo(state.turn); return; }
    render();
  } catch (error) { notice = error.message; render(); }
}
function start(id, next = false, rules = selectedUnoRules) {
  if (id === 'uno' && !next) selectedUnoRules = rules;
  if (network) {
    if (role !== 'host' || !connected) return;
    if (next) { try { broadcast(arbiter.nextRound(0)); } catch(e) { notice=e.message; render(); } return; }
    sessionId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    arbiter = createHost(id, sessionId, Math.random, {rules: selectedUnoRules}); game = id; broadcast({host:arbiter.view(0),guest:arbiter.view(1)}); return;
  }
  game = id;
  if (id === 'skyjo') state = sky.newRound(next ? { scores: state.scores, first: state.result.finisher } : {});
  else state = uno.newRound(next ? { scores: state.scores, dealer: 1 - state.dealer, rules: state.rules } : { rules: selectedUnoRules });
  passTo(id === 'skyjo' ? 0 : state.turn);
}
function chooseGame(id) { if (id === 'uno') { game = 'uno'; mode = 'uno-rules'; render(); } else start(id); }
function header() {
  const head = el('header', '', 'topbar');
  const brand = el('div', '', 'brand'); brand.append(el('span', '✳', 'brand-mark'), el('span', 'cabine', 'brand-name'));
  head.append(brand, button('Règles', showRules, 'rules-link')); return head;
}
const rulesContent = {
  skyjo: [
    ['Le but', 'Terminer la partie avec le moins de points. Après une manche où un joueur atteint 100 points, le total le plus bas gagne.'],
    ['Mise en place', 'Chaque joueur reçoit 12 cartes cachées en 4 colonnes de 3 et en retourne 2. La plus grande somme commence.'],
    ['À votre tour', 'Prenez la défausse visible et échangez-la avec une carte de votre grille. Ou piochez : gardez cette carte en l’échangeant, ou défaussez-la puis retournez une carte cachée.'],
    ['Trois identiques', 'Trois cartes visibles identiques dans une colonne sont retirées.'],
    ['Fin de manche', 'Quand un joueur a révélé toutes ses cartes restantes, l’autre joue encore une fois. On révèle et additionne les cartes. Si le joueur qui termine n’a pas strictement le plus petit score, son score positif est doublé.']
  ],
  uno: [
    ['Le but', 'Débarrassez-vous de vos cartes. Le vainqueur marque les points restés dans la main adverse ; le premier à 500 points gagne.'],
    ['À votre tour', 'Posez une carte de même couleur, chiffre ou symbole, ou un joker. Vous pouvez aussi piocher ; seule la carte piochée peut être jouée immédiatement.'],
    ['Cartes spéciales', 'Passe et Inversion font rejouer le même joueur à deux. Le +2 fait piocher deux cartes à l’adversaire et lui fait passer son tour. Les jokers permettent de choisir la couleur.'],
    ['Le joker +4', 'Il ne doit être posé que si vous ne possédez aucune carte de la couleur active. Votre adversaire peut contester : si le coup est illégal, vous piochez 4 cartes ; sinon, il en pioche 6.'],
    ['Annonce UNO', 'Cochez « Annoncer UNO » avant de jouer votre avant-dernière carte. Un oubli peut être signalé et entraîne deux cartes de pénalité.']
  ]
};
function showRules() {
  const overlay = el('div', '', 'rules-overlay');
  const dialog = el('section', '', 'rules-sheet'); dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-modal', 'true'); dialog.setAttribute('aria-label', 'Règles des jeux');
  const top = el('div', '', 'rules-top'); top.append(el('h2', 'Comment jouer ?'), button('Fermer', () => overlay.remove(), 'rules-close')); dialog.append(top);
  for (const id of game ? [game] : ['skyjo', 'uno']) {
    dialog.append(el('h3', names[id]));
    for (const [title, body] of rulesContent[id]) {
      if(id==='uno' && state?.rules==='family' && ['Cartes spéciales','Le joker +4'].includes(title)) continue;
      const block=el('div','','rules-block'); block.append(el('strong',title),el('p',body)); dialog.append(block);
    }
  }
  if (game === 'uno' && state?.rules === 'family') dialog.append(el('p', 'Règles famille : cumulez les +2 entre eux et les +4 entre eux ; les couleurs ne comptent pas. +4 toujours autorisé, sans contestation. Sinon piochez le total et passez votre tour.', 'rules-disclaimer')); else dialog.append(el('p', 'Version classique à deux : 108 cartes à UNO et 150 à SKYJO. Les variantes maison ne sont pas activées.', 'rules-disclaimer'));
  overlay.append(dialog); root.append(overlay);
}
function pill(text, cls = '') { return el('span', text, `pill ${cls}`); }
function menu() {
  root.append(header());
  if (native) {
    const connect = el('div', '', 'network-panel');
    connect.append(el('strong', 'Jouer sur deux iPhone'), el('p', 'Activez le Bluetooth sur les deux appareils.'));
    const row = el('div', '', 'actions');
    for (const [r,label] of [['host','Créer une partie'],['guest','Rejoindre']]) row.append(button(label,()=>{network=true;role=r;player=r==='host'?0:1;mode='lobby';sendNative('start',{role:r});render()},r==='host'?'primary':'outline'));
    connect.append(row);root.append(connect);
  }
  const hero = el('section', '', 'hero');
  hero.append(pill('LE PLAISIR DE JOUER ENSEMBLE', 'eyebrow'), el('h1', 'La partie commence ici.'), el('p', 'Deux joueurs, quelques cartes et tout le temps devant vous. Choisissez votre jeu et installez-vous confortablement.'));
  const illustration = el('div', '', 'hero-art'); illustration.setAttribute('aria-hidden', 'true'); illustration.innerHTML = '<div class="art-orbit orbit-one"></div><div class="art-orbit orbit-two"></div><div class="art-card art-card-one"><span>✦</span></div><div class="art-card art-card-two"><span>7</span></div><div class="art-spark spark-one">✳</div><div class="art-spark spark-two">✦</div>';
  hero.append(illustration); root.append(hero);
  const title = el('div', '', 'section-heading'); title.append(el('div', '01 / CHOISISSEZ VOTRE JEU', 'overline'), el('span', '2 jeux', 'muted')); root.append(title);
  const list = el('div', '', 'game-list');
  for (const [id, subtitle, desc, number] of [['skyjo', 'LE JEU DES PETITS SCORES', 'Retournez, échangez et visez le score le plus bas.', '01'], ['uno', 'LE CLASSIQUE HAUT EN COULEUR', 'Jouez vos cartes et soyez le premier à vider votre main.', '02']]) {
    const card = button('', () => chooseGame(id), `game-choice choice-${id}`);
    const art = el('span', '', 'choice-art'); art.setAttribute('aria-hidden', 'true'); art.append(el('span', id === 'skyjo' ? '−2' : '7', 'mini-card mini-one'), el('span', id === 'skyjo' ? '4' : '↻', 'mini-card mini-two'));
    const copy = el('span', '', 'choice-copy'); copy.append(el('span', subtitle, 'choice-kicker'), el('strong', names[id]), el('span', desc, 'choice-description'));
    card.append(art, copy, el('span', '↗', 'choice-arrow')); card.setAttribute('aria-label', `Jouer à ${names[id]}`); list.append(card);
  }
  root.append(list);
  const foot = el('aside', '', 'prototype-note'); foot.append(el('span', '✳', 'note-icon'), el('p', 'Pour le moment, jouez à deux sur un seul téléphone en vous le passant à tour de rôle. La connexion Bluetooth est en cours de développement.')); root.append(foot);
  root.append(el('footer', 'FAIT POUR LES MOMENTS PARTAGÉS  ·  VERSION DE TEST', 'footer'));
}
function lobby() {
  root.append(header()); const panel=el('section','','center-screen');
  panel.append(el('div','✳','pass-symbol'),el('h1',role==='host'?'Créer une partie':'Rejoindre une partie'),el('p',connectionStatus || 'Initialisation du Bluetooth…'));
  if (connected && role==='host') { panel.append(el('p','Choisissez un jeu pour commencer.')); for(const id of ['skyjo','uno']) panel.append(button(names[id],()=>chooseGame(id),'primary wide')); }
  if (connected && role==='guest') panel.append(el('p','En attente du choix de votre partenaire.'));
  if (!connected && connectionStatus && !connectionStatus.includes('Initialisation')) panel.append(button('Réessayer',()=>sendNative('start',{role}),'outline wide'));
  panel.append(button('Annuler',()=>{sendNative('stop');network=false;role=null;arbiter=null;connected=false;mode='menu';render()},'text-action'));root.append(panel);
}
function unoRulesChoice() {
  root.append(header()); const section = el('section', '', 'rules-choice');
  section.append(el('div', 'UNO · CHOISISSEZ VOS RÈGLES', 'overline'), el('h1', 'Comment voulez-vous jouer ?', 'game-title'), el('p', 'Le choix s’applique aux deux joueurs pour toute la partie.'));
  for (const [value, title, description] of [
    ['traditional', 'Règles traditionnelles', 'Pas de cumul : le +2 fait piocher 2 cartes. Le +4 se joue sans carte de la couleur active et peut être contesté.'],
    ['family', 'Règles famille', 'Cumulez les +2 entre eux et les +4 entre eux, même de couleurs différentes. Vous pouvez jouer un +4 à tout moment ; il ne se conteste pas. Sinon, piochez le total et passez votre tour.']
  ]) { const choice=button('',()=>start('uno',false,value),'choice rule-option'); choice.append(el('strong',title),el('span',description)); section.append(choice); }
  section.append(button('Retour',()=>{ mode=network?'lobby':'menu';render(); },'text-action'));root.append(section);
}
function renderRevealConfirmation() {
  const section = el('section', '', 'reveal-summary');
  section.append(el('div', 'SKYJO · MISE EN PLACE', 'overline'), el('h1', `Joueur ${player + 1}`, 'game-title'), el('p', 'Voici vos deux cartes retournées. Prenez le temps de les regarder.', 'reveal-explanation'));
  const grid = el('div', '', 'sky-grid');
  sky.view(state, player).boards[player].forEach((card, index) => grid.append(skyCard(card, index, false)));
  section.append(grid);
  const next = state.phase === 'reveal' ? 1 - player : state.turn;
  section.append(button(next === player ? 'Continuer à jouer' : 'Passer au joueur suivant', () => passTo(next), 'primary wide'));
  root.append(section);
}
function renderPass() {
  const section = el('section', '', 'center-screen');
  section.append(el('div', '✳', 'pass-symbol'), pill(names[game], 'eyebrow'), el('h1', `À toi, joueur ${player + 1}.`), el('p', 'Passez le téléphone à votre partenaire. Les cartes restent à l’abri des regards.'));
  section.append(button('Je suis prêt·e  →', () => { mode = 'play'; render(); }, 'primary wide'));
  root.append(section);
}
function scoreHeader() {
  const bar = el('div', '', 'score-header'); const left = el('div'); left.append(el('div', names[game], 'overline'), el('h1', `Joueur ${player + 1}`, 'game-title'));
  const score = el('div', '', 'score-box'); score.append(el('span', 'SCORES', 'overline'), el('strong', `${state.scores[0]}  ·  ${state.scores[1]}`)); bar.append(left, score); root.append(bar);
}
function prompt(text) { const box = el('div', '', 'prompt'); box.append(el('span', '✦', 'prompt-icon'), el('span', text)); root.append(box); }
function sectionTitle(title, detail = '') { const row = el('div', '', 'board-heading'); row.append(el('h2', title), el('span', detail, 'muted')); root.append(row); }
function skyCard(card, index, own, readOnly = false) {
  const label = card === null ? '' : card.visible ? String(card.value) : '✳';
  const cls = `sky-card ${lastAction?.index === index && ['reveal','swapDrawn','takeDiscard','discardDrawn'].includes(lastAction?.type) && own ? 'card-flip' : ''} ${card === null ? 'removed' : card.visible ? `value value-${Math.max(-2, Math.min(12, card.value))}` : 'face-down'} ${own ? '' : 'opponent-card'}`;
  const b = button(label, () => {
    if (state.phase === 'reveal') perform(player, { type: 'reveal', index });
    else if (pending === 'discard') perform(player, { type: 'takeDiscard', index });
    else if (pending === 'swap') perform(player, { type: 'swapDrawn', index });
    else if (pending === 'throw') perform(player, { type: 'discardDrawn', index });
    else { notice = 'Choisissez d’abord une action au centre de la table.'; render(); }
  }, cls, !own || card === null || readOnly);
  b.setAttribute('aria-label', card === null ? 'Emplacement vide' : card.visible ? `Carte ${card.value}` : `Carte cachée ${index + 1}`);
  return b;
}
function skyjo(readOnly = false) {
  const v = network ? state : sky.view(state, player);
  const instruction = readOnly ? 'Au tour de votre partenaire.' : notice || (state.phase === 'reveal' ? `Retournez deux cartes de votre choix (${state.reveals[player]}/2).` : pending === 'discard' ? 'Choisissez une carte à échanger avec la défausse.' : pending === 'swap' ? 'Choisissez une carte à remplacer par votre pioche.' : pending === 'throw' ? 'Choisissez une carte cachée à retourner.' : state.phase === 'choose' ? 'Prenez une carte dans la pioche ou la défausse.' : 'Gardez la carte piochée ou défaussez-la.');
  prompt(instruction);
  sectionTitle('La table', `${v.pileCount} cartes restantes`);
  const table = el('div', '', 'table-row');
  const draw = button('', () => perform(player, { type: 'draw' }), 'pile pile-draw', readOnly || state.phase !== 'choose'); draw.append(el('span', '✳', 'pile-symbol'), el('span', 'PIOCHE', 'pile-label'));
  const discard = button('', () => { pending = 'discard'; notice = ''; render(); }, `pile pile-discard ${pending === 'discard' ? 'selected' : ''}`, readOnly || state.phase !== 'choose'); discard.append(el('span', String(v.discard), 'pile-number'), el('span', 'DÉFAUSSE', 'pile-label'));
  table.append(draw, discard);
  if (state.phase === 'drawn' && !readOnly) { const drawn = el('div', '', `drawn-card ${lastAction?.type === 'draw' ? 'card-deal' : ''}`); drawn.append(el('span', String(v.drawn), 'pile-number'), el('span', 'PIOCHÉE', 'pile-label')); table.append(drawn); }
  root.append(table);
  if (state.phase === 'drawn' && !readOnly) { const actions = el('div', '', 'actions'); actions.append(button('Échanger', () => { pending = 'swap'; notice = ''; render(); }, `primary ${pending === 'swap' ? 'selected' : ''}`), button('Défausser', () => { pending = 'throw'; notice = ''; render(); }, `outline ${pending === 'throw' ? 'selected' : ''}`)); root.append(actions); }
  sectionTitle('Votre jeu', readOnly ? 'EN ATTENTE' : state.phase === 'reveal' ? 'TOUCHEZ POUR RETOURNER' : '12 CARTES AU DÉPART');
  const grid = el('div', '', 'sky-grid'); v.boards[player].forEach((c, i) => grid.append(skyCard(c, i, true, readOnly))); root.append(grid);
  sectionTitle('Jeu adverse', 'CARTES VISIBLES'); const other = el('div', '', 'sky-grid opponent-grid'); v.boards[1 - player].forEach((c, i) => other.append(skyCard(c, i, false))); root.append(other);
}
function colors(fn) { const row = el('div', '', 'color-picker'); for (const c of ['rouge', 'jaune', 'vert', 'bleu']) row.append(button(c, () => fn(c), `color-choice ${c}`)); root.append(row); }
function unoGame(readOnly = false) {
  const v = network ? state : uno.view(state, player);



  prompt(readOnly ? (awaiting ? 'Envoi du coup…' : 'Au tour de votre partenaire.') : notice || (state.phase === 'openingColor' ? 'Choisissez la couleur de départ.' : state.phase === 'stack' ? `Pénalité : ${v.stack.count} cartes. Posez un ${v.stack.value} ou piochez le total.` : state.phase === 'challenge' ? 'Acceptez le +4 ou contestez son coup.' : state.phase === 'challengeResult' ? (v.challengeResult.legal ? 'Le +4 était valide : vous piochez six cartes.' : 'Le +4 était interdit : votre partenaire pioche quatre cartes.') : state.phase === 'drawn' ? 'Jouez la carte piochée si possible, ou passez votre tour.' : 'Posez une carte de la même couleur, du même symbole ou un joker.'));
  sectionTitle('Main adverse', `${v.opponentCount} carte${v.opponentCount === 1 ? '' : 's'}`);
  const opponent = el('div', '', 'opponent-hand'); opponent.setAttribute('aria-label', `${v.opponentCount} cartes chez votre partenaire`);
  for (let i = 0; i < v.opponentCount; i++) { const back = el('span', '✳', 'opponent-back'); back.setAttribute('aria-hidden', 'true'); opponent.append(back); } root.append(opponent);
  sectionTitle('La table');
  const table = el('div', '', 'uno-table');
  const top = el('div', '', `uno-top ${v.top.color ?? 'joker'}`); top.append(el('small', v.top.color ?? 'joker'), el('strong', v.top.value));
  const meta = el('div', '', 'table-meta'); meta.append(el('span', 'COULEUR EN JEU', 'overline'), el('strong', v.color ?? 'À choisir'), el('span', `${v.pileCount} cartes dans la pioche`, 'muted')); table.append(top, meta); root.append(table);
  if (!readOnly && state.phase === 'stack') { const row=el('div','','actions'); row.append(button(`Piocher ${v.stack.count} cartes`,()=>perform(player,{type:'acceptStack'}),'primary')); root.append(row); }
  else if (!readOnly && state.phase === 'openingColor') colors(color => perform(player, { type: 'openingColor', color }));
  else if (!readOnly && state.phase === 'challenge') { const row = el('div', '', 'actions'); row.append(button('Accepter le +4', () => perform(player, { type: 'acceptFour' }), 'primary'), button('Contester', () => perform(player, { type: 'challengeFour' }), 'outline')); root.append(row); }
  else if (!readOnly && state.phase === 'challengeResult') { const result = v.challengeResult; sectionTitle('Main montrée lors de la contestation'); const shown = el('div', '', 'uno-hand'); if (!result.hand.length) shown.append(el('p', 'Aucune carte restante.')); result.hand.forEach(card => { const tile=el('div','',`uno-card ${card.color ?? 'joker'}`); tile.append(el('small',card.color ?? 'joker'),el('strong',card.value)); shown.append(tile); }); root.append(shown,button('Continuer',()=>perform(player,{type:'ackChallenge'}),'primary')); }
  else { const actions = el('div', '', 'actions'); actions.append(button('Piocher', () => perform(player, { type: 'draw' }), 'primary', readOnly || state.phase !== 'play'), button('Passer', () => perform(player, { type: 'pass' }), 'outline', readOnly || state.phase !== 'drawn')); root.append(actions); }
  if (!awaiting && state.unoWindow?.player !== player && state.unoWindow) root.append(button('Signaler l’oubli de UNO', () => perform(player, { type: 'catchUno' }), 'text-action'));
  sectionTitle('Votre main', `${v.hand.length} CARTE${v.hand.length === 1 ? '' : 'S'}`);
  const hand = el('div', '', 'uno-hand'); v.hand.forEach((card, index) => {
    const b = button('', () => { if (card.color === null) { pending = index; render(); } else perform(player, { type: 'play', index, sayUno: announce }); }, `uno-card ${card.color ?? 'joker'} ${lastAction?.type === 'draw' && v.drawnIndex === index ? 'card-deal' : ''} ${pending === index ? 'selected' : ''}`, readOnly || !['play','drawn','stack'].includes(state.phase) || (state.phase === 'stack' && card.value !== v.stack.value));
    b.append(el('small', card.color ?? 'joker'), el('strong', card.value)); b.setAttribute('aria-label', `${card.color ?? 'joker'} ${card.value}`); hand.append(b);
  }); root.append(hand);
  const label = el('label', '', 'uno-toggle'); const input = document.createElement('input'); input.type = 'checkbox'; input.checked = announce; input.disabled = readOnly || !['play','drawn','stack'].includes(state.phase); input.addEventListener('change', () => { announce = input.checked; }); label.append(input, el('span', 'Annoncer UNO en jouant cette carte')); root.append(label);
  if (!readOnly && pending !== null && ['play','drawn','stack'].includes(state.phase)) { sectionTitle('Choisissez une couleur'); colors(color => perform(player, { type: 'play', index: pending, color, sayUno: announce })); }
}
function result() {
  const winner = state.result.gameOver ? (state.scores[0] === state.scores[1] ? null : (game === 'skyjo' ? (state.scores[0] < state.scores[1] ? 0 : 1) : (state.scores[0] > state.scores[1] ? 0 : 1))) : game === 'skyjo' ? (state.result.points[0] === state.result.points[1] ? null : state.result.points[0] < state.result.points[1] ? 0 : 1) : state.result.winner;
  const section = el('section', '', 'center-screen result-screen'); section.append(el('div', '✳', 'pass-symbol'), pill(state.result.gameOver ? 'FIN DE PARTIE' : 'FIN DE MANCHE', 'eyebrow'), el('h1', winner === null ? 'Égalité parfaite.' : `Bravo, joueur ${winner + 1} !`), el('p', game === 'skyjo' ? `Points de la manche : ${state.result.points.join(' · ')}` : `Vous remportez ${state.result.points} points.`));
  const score = el('div', '', 'final-score'); score.append(el('span', 'SCORE TOTAL', 'overline'), el('strong', state.scores.join('  ·  '))); section.append(score);
  if (state.result.gameOver) section.append(el('p', 'La partie est terminée. Revenez à l’accueil pour rejouer.'));
  else if (!network || (role === 'host' && connected)) section.append(button('Manche suivante  →', () => start(game, true), 'primary wide')); else section.append(el('p', 'En attente de la prochaine manche.'));
  section.append(button('Retour à l’accueil', () => { if(network) sendNative('stop'); network=false; role=null; arbiter=null; mode = 'menu'; render(); }, 'text-action')); root.append(section);
}
function render() {
  root.replaceChildren(); root.className = mode === 'menu' ? 'app app-home' : 'app app-game';
  if (mode === 'menu') { menu(); return; }
  if (mode === 'lobby') { lobby(); return; }
  if (mode === 'uno-rules') { unoRulesChoice(); return; }
  root.append(header()); if (mode === 'reveal-confirm') { renderRevealConfirmation(); return; } if (mode === 'pass') { renderPass(); return; } if (mode === 'result') { result(); return; }
  scoreHeader();
  if(network && !connected) { prompt('Connexion interrompue. Quittez et rejoignez à nouveau pour reprendre.'); root.append(button('Rejoindre à nouveau',()=>sendNative('start',{role}), 'primary')); return; }
  const waiting = network && (awaiting || (game === 'skyjo' && state.phase === 'reveal' ? (state.reveals[0] < 2 ? player !== 0 : player !== 1 || state.reveals[1] >= 2) : state.turn !== player));
  if (game === 'skyjo') skyjo(waiting); else unoGame(waiting);
  root.append(button('Quitter la partie', () => { if (window.confirm('Quitter la partie en cours ?')) { if(network) sendNative('stop'); network=false;role=null;arbiter=null; mode = 'menu'; pending = null; render(); } }, 'quit-button'));
}
render();
