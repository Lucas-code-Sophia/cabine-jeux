// UNO classique à deux : paquet de 108 cartes, sans cartes personnalisables.
const colors = ['rouge','jaune','vert','bleu'];
export function deck() {
  const cards=[]; for (const color of colors) {
    cards.push({color,value:'0'});
    for (const value of ['1','2','3','4','5','6','7','8','9','passe','inverse','+2'])
      for(let i=0;i<2;i++) cards.push({color,value});
  }
  for(const value of ['joker','+4']) for(let i=0;i<4;i++) cards.push({color:null,value});
  return cards;
}
function shuffle(cards,random) { const a=[...cards]; for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a; }
function check(c,m){if(!c)throw new Error(m)}
function draw(s,n,random){for(let i=0;i<n;i++){if(!s.pile.length){check(s.discard.length>1,'Pioche épuisée');const top=s.discard.pop();s.pile=shuffle(s.discard,random);s.discard=[top]}s.hands[s.turn].push(s.pile.pop())}}
export function newRound({scores=[0,0],dealer=1,random=Math.random,rules='traditional'}={}){
 check(['traditional','family'].includes(rules),'Règles invalides');
 let pile=shuffle(deck(),random);const hands=[[],[]];for(let i=0;i<7;i++)for(let p=0;p<2;p++)hands[p].push(pile.pop());
 // Les cartes d'ouverture spéciales sont traitées selon la notice.
 let first=pile.pop();while(first.value==='+4'){pile.unshift(first);first=pile.pop()}
 let s={pile,hands,discard:[first],color:first.color,turn:1-dealer,dealer,scores:[...scores],rules,phase:'play',drawnIndex:null,pending:null,stack:null,challengeResult:null,unoWindow:null,result:null};
 if(first.value==='joker'){s.phase='openingColor'}
 else if(first.value==='inverse'||first.value==='passe')s.turn=dealer;
 else if(first.value==='+2'){if(rules==='family'){s.stack={value:'+2',count:2,player:dealer,last:false};s.phase='stack'}else{draw(s,2,random);s.turn=dealer}}
 return s;
}
function playable(s,c){return c.color===null||c.color===s.color||c.value===s.discard.at(-1).value}
function settle(s,winner){
 const points=s.hands[1-winner].reduce((n,c)=>n+(c.color===null?50:['passe','inverse','+2'].includes(c.value)?20:Number(c.value)),0);
 s.scores[winner]+=points;s.phase='finished';s.turn=null;s.pending=null;s.result={winner,points,scores:[...s.scores],gameOver:s.scores[winner]>=500};
}
function next(s,player,skip=false){s.turn=skip?player:1-player;s.phase='play';s.drawnIndex=null}
// Action immuable ; +4 illégal permis pour permettre le bluff et sa contestation.
export function apply(state,player,action,random=Math.random){
 const s=structuredClone(state);check(player===0||player===1,'Joueur invalide');
 if(action.type==='catchUno'){
   check(s.unoWindow && s.unoWindow.player!==player,'Aucun oubli à signaler');
   const old=s.turn;s.turn=s.unoWindow.player;draw(s,2,random);s.turn=old;s.unoWindow=null;return s;
 }
 if(action.type==='sayUno') {check(s.unoWindow?.player===player,'Annonce impossible');s.unoWindow=null;return s}
 check(s.turn===player,'Ce n’est pas votre tour');
 if(s.unoWindow?.player!==player)s.unoWindow=null;
 if(action.type==='openingColor') {check(s.phase==='openingColor'&&colors.includes(action.color),'Couleur invalide');s.color=action.color;s.phase='play';return s}
 if(action.type==='acceptFour'||action.type==='challengeFour'){
  check(s.phase==='challenge'&&s.pending,'Aucun +4 à résoudre');const p=s.pending;
  if(action.type==='challengeFour') {
    if (!p.legal) { s.turn=p.player; draw(s,4,random); s.turn=player; }
    else draw(s,6,random);
    s.challengeResult={challenger:player, player:p.player, legal:p.legal, last:p.last, hand:p.hand};
    s.pending=null; s.phase='challengeResult'; return s;
  }
  draw(s,4,random);s.pending=null;
  if(p.last){settle(s,p.player);return s}next(s,p.player,true);return s;
 }
 if(action.type==='ackChallenge') {
  check(s.phase==='challengeResult' && s.challengeResult?.challenger===player,'Aucun résultat à confirmer');
  const result=s.challengeResult;s.challengeResult=null;
  if(!result.legal){s.phase='play';s.turn=player;return s}
  if(result.last){settle(s,result.player);return s}next(s,result.player,true);return s;
 }
 if(action.type==='acceptStack') {
  check(s.rules==='family'&&s.phase==='stack'&&s.stack,'Aucune pénalité à accepter');
  const stack=s.stack;draw(s,stack.count,random);s.stack=null;
  if(stack.last){settle(s,stack.player);return s}next(s,stack.player,true);return s;
 }
 if(action.type==='draw') {check(s.phase==='play','Pioche impossible');draw(s,1,random);s.drawnIndex=s.hands[player].length-1;s.phase='drawn';return s}
 if(action.type==='pass') {check(s.phase==='drawn','Impossible de passer');next(s,player);return s}
 check(action.type==='play'&&(s.phase==='play'||s.phase==='drawn'||(s.rules==='family'&&s.phase==='stack')),'Action impossible');
 check(Number.isInteger(action.index)&&action.index>=0&&action.index<s.hands[player].length,'Carte invalide');
 if(s.phase==='drawn')check(action.index===s.drawnIndex,'Seule la carte piochée peut être jouée');
 const c=s.hands[player][action.index];
 if(s.phase==='stack') check(c.value===s.stack.value,'Posez une carte de même pénalité ou piochez');
 else check(playable(s,c),'Carte non jouable');
 if(c.color===null)check(colors.includes(action.color),'Choisissez une couleur');
 const legal=c.value!=='+4'||!s.hands[player].some((x,i)=>i!==action.index&&x.color===s.color);
 s.hands[player].splice(action.index,1);s.discard.push(c);s.color=c.color??action.color;
 if(s.hands[player].length===1&&!action.sayUno)s.unoWindow={player};else s.unoWindow=null;
 const last=s.hands[player].length===0;
 if(s.rules==='family'&&(c.value==='+2'||c.value==='+4')){const count=(s.stack?.count ?? 0)+(c.value==='+2'?2:4);s.stack={value:c.value,count,player,last};s.turn=1-player;s.phase='stack';s.drawnIndex=null;return s}
 if(c.value==='+4'){s.pending={player,legal,last,hand:[...s.hands[player]]};s.turn=1-player;s.phase='challenge';return s}
 if(c.value==='+2'){s.turn=1-player;draw(s,2,random);if(last)settle(s,player);else next(s,player,true);return s}
 if(last){settle(s,player);return s}
 next(s,player,['passe','inverse'].includes(c.value));return s;
}
export function view(s,player){check(player===0||player===1,'Joueur invalide');return {hand:s.hands[player],opponentCount:s.hands[1-player].length,top:s.discard.at(-1),color:s.color,pileCount:s.pile.length,turn:s.turn,phase:s.phase,scores:s.scores,rules:s.rules,stack:s.stack,unoWindow:s.unoWindow,result:s.result,drawnIndex:s.turn===player?s.drawnIndex:null,challengeResult:s.challengeResult?.challenger===player?s.challengeResult:null};}
