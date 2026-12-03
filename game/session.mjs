// Protocole d'arbitrage : l'hôte conserve le paquet et les données cachées.
import * as sky from './skyjo.mjs';
import * as uno from './uno.mjs';
const games = { skyjo: sky, uno };
const MAX_ID_LENGTH = 100;
export function createHost(game, sessionId, random = Math.random, options = {}) {
  if (!games[game] || typeof sessionId !== 'string' || !sessionId || sessionId.length > MAX_ID_LENGTH) throw new Error('Partie invalide');
  let state = games[game].newRound({random, ...(game === 'uno' ? {rules:options.rules ?? 'traditional'} : {})}), revision = 0;
  const seen = new Map();
  const view = p => ({ protocol: 1, type: 'snapshot', sessionId, game, revision, player: p, state: games[game].view(state, p) });
  function command(player, request) {
    if (![0,1].includes(player)) throw new Error('Joueur invalide');
    if (!request || request.protocol !== 1 || request.sessionId !== sessionId || request.type !== 'action' || typeof request.id !== 'string' || !request.id || request.id.length > MAX_ID_LENGTH || !request.action || typeof request.action.type !== 'string') throw new Error('Message invalide');
    const key = `${player}:${request.id}`;
    if (seen.has(key)) {
      if (seen.get(key) !== JSON.stringify(request)) throw new Error('Identifiant de coup réutilisé');
      return { duplicate: true, host: view(0), guest: view(1) };
    }
    if (request.revision !== revision) throw new Error('État périmé : resynchronisation nécessaire');
    // Les deux joueurs révèlent à tour de rôle : empêche un joueur de prendre les deux rôles.
    if (game === 'skyjo' && state.phase === 'reveal' && ((state.reveals[0] < 2 ? 0 : 1) !== player)) throw new Error('Attendez votre tour');
    state = games[game].apply(state, player, request.action, random);
    revision++; seen.set(key, JSON.stringify(request));
    if (seen.size > 2048) seen.delete(seen.keys().next().value);
    return { duplicate: false, host: view(0), guest: view(1) };
  }
  function nextRound(player) {
    if (player !== 0 || state.phase !== 'finished' || state.result.gameOver) throw new Error('Nouvelle manche impossible');
    const options = game === 'skyjo' ? { scores: state.scores, first: state.result.finisher, random } : { scores: state.scores, dealer: 1 - state.dealer, rules: state.rules, random };
    state = games[game].newRound(options); revision++;
    return { host: view(0), guest: view(1) };
  }
  return { view, command, nextRound };
}
