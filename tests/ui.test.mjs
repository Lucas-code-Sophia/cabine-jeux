import {test} from 'node:test';
import assert from 'node:assert/strict';
class Node {
 constructor(tag='div'){this.tag=tag;this.children=[];this.handlers={};this.attributes={};this.textContent='';this.disabled=false;this.className='';}
 append(...nodes){this.children.push(...nodes)} replaceChildren(...nodes){this.children=[...nodes]}
 setAttribute(k,v){this.attributes[k]=v} addEventListener(k,fn){this.handlers[k]=fn}
 click(){assert.equal(this.disabled,false);this.handlers.click?.()}
 all(){return [this,...this.children.flatMap(n=>n instanceof Node?n.all():[])]}
}
const root=new Node('main');globalThis.document={querySelector:s=>s==='#app'?root:null,createElement:t=>new Node(t)};
globalThis.window={addEventListener(){},confirm(){return true}};
await import('../web/app.mjs');
function find(text){const node=root.all().find(n=>n.textContent===text||n.attributes['aria-label']===text);assert.ok(node,`Introuvable : ${text}`);return node}
test('accueil et parcours SKYJO sur un téléphone',()=>{
 find('Jouer à SKYJO').click();find('Je suis prêt·e  →').click();find('Carte cachée 1').click();find('Carte cachée 2').click();
 assert.ok(find('Voici vos deux cartes retournées. Prenez le temps de les regarder.'));
 assert.equal(root.all().filter(n => n.attributes['aria-label']?.startsWith('Carte ') && !n.attributes['aria-label'].startsWith('Carte cachée')).length,2);
 find('Passer au joueur suivant').click();find('Je suis prêt·e  →').click();find('Carte cachée 1').click();find('Carte cachée 2').click();
 assert.ok(find('Voici vos deux cartes retournées. Prenez le temps de les regarder.'));
 (root.all().find(n=>['Continuer à jouer','Passer au joueur suivant'].includes(n.textContent))).click();
 // Selon le tirage, le premier joueur peut être l’autre personne.
 const ready=root.all().find(n=>n.textContent==='Je suis prêt·e  →');if(ready)ready.click();
 assert.ok(root.all().some(n=>n.textContent==='La table'));find('Quitter la partie').click();assert.ok(find('Jouer à UNO'));
});
test('ouverture de UNO et protection au passage du téléphone',()=>{
 find('Jouer à UNO').click();root.all().find(n=>n.children.some(c=>c.textContent==='Règles traditionnelles')).click();assert.ok(find('Je suis prêt·e  →'));find('Je suis prêt·e  →').click();
 assert.ok(root.all().some(n=>n.textContent==='La table'||n.textContent?.includes('joker ouvre')));
});
test('les règles sont accessibles depuis le jeu',()=>{find('Règles').click();assert.ok(find('Comment jouer ?'));assert.ok(find('Le joker +4'));});
