import {test} from 'node:test';import assert from 'node:assert/strict';import {deck,newRound,apply,view} from '../game/uno.mjs';
const c=(color,value)=>({color,value});
function setup(){let s=newRound();s.turn=0;s.phase='play';s.color='rouge';s.discard=[c('rouge','7')];s.pile=[c('bleu','0'),c('bleu','1'),c('bleu','2'),c('bleu','3'),c('bleu','4'),c('bleu','5')];return s}
test('paquet et secret',()=>{assert.equal(deck().length,108);const s=newRound();assert.equal(s.hands[0].length,7);assert.equal(view(s,0).opponentCount,7);assert.equal('hands' in view(s,0),false)});
test('inverse donne un nouveau tour à deux',()=>{let s=setup();s.hands[0]=[c('rouge','inverse'),c('bleu','1')];s=apply(s,0,{type:'play',index:0,sayUno:true});assert.equal(s.turn,0)});
test('contestation du +4 illégal',()=>{let s=setup();s.hands[0]=[c(null,'+4'),c('rouge','1')];s=apply(s,0,{type:'play',index:0,color:'vert'});s=apply(s,1,{type:'challengeFour'});assert.equal(s.hands[0].length,5);assert.equal(s.turn,1)});
test('contestation du +4 légal donne six cartes',()=>{let s=setup();s.hands[0]=[c(null,'+4'),c('bleu','1')];s.hands[1]=[c('vert','3')];s=apply(s,0,{type:'play',index:0,color:'vert'});s=apply(s,1,{type:'challengeFour'});assert.equal(s.hands[1].length,7);assert.equal(s.turn,0)});
test('seule la carte piochée peut être jouée',()=>{let s=setup();s.hands[0]=[c('rouge','1')];s=apply(s,0,{type:'draw'});assert.throws(()=>apply(s,0,{type:'play',index:0}));s=apply(s,0,{type:'pass'});assert.equal(s.turn,1)});
