import { test } from 'node:test';
import assert from 'node:assert/strict';
import {deck,newRound,apply,view} from '../game/skyjo.mjs';
test('composition et cartes cachées', () => {
 const d=deck(); assert.equal(d.length,150); assert.equal(d.filter(x=>x===-2).length,5); assert.equal(d.filter(x=>x===0).length,15);
 const s=newRound(); assert.equal(s.pile.length,125); assert.equal('value' in view(s,0).boards[0][0],false); assert.equal(JSON.stringify(view(s,0)).includes('pile"'),false);
});
test('révélations, tours et coup invalide', () => {
 let s=newRound({first:0}); for(const p of [0,1]) for(const i of [0,1]) s=apply(s,p,{type:'reveal',index:i});
 assert.equal(s.turn,0); assert.throws(()=>apply(s,1,{type:'draw'}));
 s=apply(s,0,{type:'draw'}); assert.equal(view(s,1).drawn,null); assert.notEqual(view(s,0).drawn,null);
 s=apply(s,0,{type:'discardDrawn',index:2}); assert.equal(s.turn,1); assert.equal(s.boards[0][2].visible,true);
});
test('colonne et dernier tour avec pénalité', () => {
 let s=newRound({first:0}); for(const p of [0,1]) for(const i of [0,1]) s=apply(s,p,{type:'reveal',index:i});
 s.boards[0]=Array.from({length:12},(_,i)=>({value:i===0||i===4?5:Math.floor(i/4)+1,visible:true})); s.boards[0][8]={value:9,visible:false}; s.discard=[5];
 s=apply(s,0,{type:'takeDiscard',index:8}); assert.equal(s.boards[0][0],null); assert.equal(s.discard.at(-1),5); assert.equal(s.finisher,0);
 s.boards[1]=Array.from({length:12},()=>({value:-2,visible:true})); s.boards[1][0].visible=false;
 s=apply(s,1,{type:'draw'}); s=apply(s,1,{type:'discardDrawn',index:0}); assert.equal(s.phase,'finished'); assert.equal(s.result.raw[0],18); assert.equal(s.result.points[0],36);
});
test('la pioche vide est reconstituée sans déplacer la carte visible',()=>{let s=newRound({first:0});for(const p of [0,1]) for(const i of [0,1]) s=apply(s,p,{type:'reveal',index:i});s.pile=[];s.discard=[3,7,9];s=apply(s,0,{type:'draw'},()=>0);assert.equal(s.discard.at(-1),9);assert.equal(s.pile.length,1);assert.ok([3,7].includes(s.drawn))});
