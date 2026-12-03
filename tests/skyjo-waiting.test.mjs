import { test } from 'node:test';
import assert from 'node:assert/strict';
class Node {
 constructor(tag='div'){this.tag=tag;this.children=[];this.handlers={};this.attributes={};this.textContent='';this.disabled=false;this.className='';}
 append(...nodes){this.children.push(...nodes)} replaceChildren(...nodes){this.children=[...nodes]}
 setAttribute(k,v){this.attributes[k]=v} addEventListener(k,fn){this.handlers[k]=fn}
 click(){assert.equal(this.disabled,false);this.handlers.click?.()}
 all(){return [this,...this.children.flatMap(n=>n instanceof Node?n.all():[])]}
}
const root=new Node('main'), listeners={}, sent=[];
globalThis.document={querySelector:s=>s==='#app'?root:null,createElement:t=>new Node(t)};
globalThis.window={webkit:{messageHandlers:{bluetooth:{postMessage:m=>sent.push(m)}}},addEventListener:(name,fn)=>listeners[name]=fn,confirm:()=>true};
await import('../web/app.mjs');
const find=text=>{const n=root.all().find(n=>n.textContent===text||n.attributes['aria-label']===text);assert.ok(n,`Introuvable : ${text}`);return n};
const send=detail=>listeners['cabine-bluetooth']({detail});
function snapshot(state){send({type:'message',data:JSON.stringify({protocol:1,type:'snapshot',player:1,game:'skyjo',revision:1,sessionId:'test',state})});}
const cards=()=>Array.from({length:12},()=>({visible:false}));
function state(phase,turn){return {boards:[cards(),cards()],discard:9,pileCount:80,scores:[0,0],phase,turn,reveals:[2,2],drawn:null,finisher:null,result:null}}
test('en attente, plateau visible, contrôles désactivés et pioche adverse cachée',()=>{
 find('Rejoindre').click();send({type:'status',connected:true,status:'Connecté'});
 const s=state('drawn',0);s.boards[1][0]={visible:true,value:4};snapshot(s);
 find('Au tour de votre partenaire.');find('Votre jeu');find('Jeu adverse');find('Carte 4');
 assert.ok(find('Carte 4').disabled);assert.ok(find('Carte cachée 2').disabled);
 assert.equal(root.all().some(n=>n.className.includes('drawn-card')),false);
 assert.equal(root.all().some(n=>n.textContent==='Échanger'),false);
 assert.ok(root.all().filter(n=>n.tag==='button' && n.className.includes('pile-')).every(n=>n.disabled));
 const active=state('choose',1);snapshot(active);assert.equal(find('Carte cachée 2').disabled,false);
});
test('pendant la mise en place, le second joueur attend le premier',()=>{
 const s=state('reveal',null);s.reveals=[1,0];snapshot(s);
 find('Au tour de votre partenaire.');assert.equal(find('Carte cachée 1').disabled,true);
 s.reveals=[2,0];snapshot(s);assert.equal(find('Carte cachée 1').disabled,false);
});
