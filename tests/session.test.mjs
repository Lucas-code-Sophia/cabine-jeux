import {test} from 'node:test';import assert from 'node:assert/strict';import {createHost} from '../game/session.mjs';
const action=(id,revision,action)=>({protocol:1,type:'action',sessionId:'test',id,revision,action});
test('l’hôte protège les cartes et rejette les actions périmées',()=>{
 const host=createHost('skyjo','test');let v=host.view(1);assert.equal(v.player,1);assert.ok(v.state.boards.flat().every(c=>!c||!('value' in c)));assert.equal('pile' in v.state,false);
 assert.throws(()=>host.command(1,action('x',0,{type:'reveal',index:0})),/tour/);
 const a=action('1',0,{type:'reveal',index:0});let res=host.command(0,a);assert.equal(res.guest.revision,1);assert.equal(res.guest.state.boards[0][0].visible,true);
 assert.equal(host.command(0,a).duplicate,true);assert.throws(()=>host.command(0,action('1',0,{type:'reveal',index:1})),/réutilisé/);assert.throws(()=>host.command(0,action('2',0,{type:'reveal',index:1})),/périmé/);
});
test('UNO ne transmet ni paquet ni main adverse',()=>{const host=createHost('uno','test');const s=host.view(1).state;assert.equal(s.hand.length,7);assert.equal('hands' in s,false);assert.equal('pile' in s,false);assert.equal(s.opponentCount>=7,true)});
test('la synchronisation conserve une vue cohérente au fil des deux tours',()=>{
 const host=createHost('skyjo','test',()=>0.5); let rev=0;
 for(const [p,index] of [[0,0],[0,1],[1,0],[1,1]]){
  const r=host.command(p,action(`a${rev}`,rev,{type:'reveal',index}));rev++;
  assert.equal(r.host.revision,rev);assert.equal(r.guest.revision,rev);
  assert.deepEqual(r.host.state.boards,r.guest.state.boards);
 }
 const turn=host.view(0).state.turn; const r=host.command(turn,action('draw',rev,{type:'draw'}));
 assert.notEqual((turn===0?r.host:r.guest).state.drawn,null);
 assert.equal((turn===0?r.guest:r.host).state.drawn,null);
 assert.throws(()=>host.command(1-turn,action('bad',rev+1,{type:'draw'})),/Action impossible/);
});
test('le mode famille est partagé aux deux joueurs',()=>{const host=createHost('uno','test',()=>0.5,{rules:'family'});assert.equal(host.view(0).state.rules,'family');assert.equal(host.view(1).state.rules,'family')});
