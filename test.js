// node test.js
const test = require('node:test');
const assert = require('node:assert');
const R = require('./regles.js');

const fixe = v => () => v; // hasard prévisible
const porte = (p, effet) => { const d = p.portes[0]; d.effet = R.EFFETS.find(e => e.id === effet); return d; };

test('carte : rectangle fermé, tout est accessible sans casser de mur, la sortie aussi', () => {
  assert.ok(R.CARTE.every(l => l.length === R.CARTE[0].length));
  const p = R.nouvellePartie();
  const dist = R.distances(p, p.depart.x, p.depart.y);
  p.grille.forEach((l, y) => l.forEach((c, x) => { if (R.libre(p, x, y)) assert.ok(dist.has(R.cle(x, y)), `case (${x},${y}) isolée`); }));
});

test('chaque fissure relie deux allées : la casser fait un raccourci', () => {
  const p = R.nouvellePartie();
  for (const k of p.fissures.keys()) {
    const x = k % 100, y = Math.floor(k / 100);
    assert.ok((R.libre(p, x - 1, y) && R.libre(p, x + 1, y)) || (R.libre(p, x, y - 1) && R.libre(p, x, y + 1)), `(${x},${y})`);
  }
});

test('points inversés : un gain devient une perte', () => {
  const p = R.nouvellePartie();
  p.effets.pointsInv = 5;
  assert.equal(R.gagner(p, 150), -150);
  assert.equal(p.score, -150);
});

test('porte : compte le passage, applique l’effet, se recharge puis peut changer d’effet', () => {
  const p = R.nouvellePartie(fixe(.1));
  const d = porte(p, 'inverse');
  const r = R.franchirPorte(p, d);
  assert.equal(p.nbPortes, 1);
  assert.ok(p.effets.inverse > 0 && /inversées/.test(r.texte));
  assert.equal(R.franchirPorte(p, d), null, 'pas de second effet pendant la recharge');
});

test('commandes inversées : appuyer à droite fait aller à gauche', () => {
  const p = R.nouvellePartie();
  Object.assign(p.joueur, { x: 3, y: 1 });
  p.effets.inverse = 5; p.veut = [1, 0];
  R.maj(p, .05);
  assert.deepEqual(p.joueur.dir, [-1, 0]);
});

test('séquence du Sphinx : trois bons symboles d’affilée donnent +500 et révèlent les fausses fissures', () => {
  const p = R.nouvellePartie();
  p.sequence = ['☀', '☾', '★'];
  for (const s of p.sequence) { const d = porte(p, 'chameau'); d.symbole = s; d.recharge = 0; R.franchirPorte(p, d); }
  assert.equal(p.sceaux, 1);
  assert.ok(p.revele && p.score >= 500);
});

test('tir : une vraie fissure casse (raccourci), un mur solide coûte 2 s', () => {
  const p = R.nouvellePartie();
  const [k] = p.fissures.keys(), x = k % 100, y = Math.floor(k / 100);
  p.fissures.set(k, true);
  assert.equal(R.impactTir(p, x, y), 'casse');
  assert.ok(R.libre(p, x, y));
  const t = p.temps;
  assert.equal(R.impactTir(p, 0, 0), 'solide');
  assert.equal(p.temps, t - 2);
});

test('tir du simoun : même une fausse fissure casse', () => {
  const p = R.nouvellePartie();
  const [k] = p.fissures.keys();
  p.fissures.set(k, false); p.effets.tirGeant = 5;
  assert.equal(R.impactTir(p, k % 100, Math.floor(k / 100)), 'casse');
});

test('arriver à la sortie termine la partie gagnée avec un bonus de temps', () => {
  const p = R.nouvellePartie();
  Object.assign(p.joueur, { x: p.sortie.x - 1, y: p.sortie.y });
  p.veut = [1, 0];
  for (let i = 0; i < 20 && !p.fin; i++) R.maj(p, .05);
  assert.ok(p.fin?.gagne && p.fin.bonus > 300);
});

test('toucher un scorpion coûte une vie, le bouclier encaisse d’abord', () => {
  const p = R.nouvellePartie();
  const s = p.ennemis[0];
  p.bouclier = true;
  Object.assign(s, { x: p.joueur.x, y: p.joueur.y, fige: 0 });
  R.maj(p, .01);
  assert.equal(p.vies, 3);
  assert.equal(p.bouclier, false);
  p.invuln = 0;
  Object.assign(s, { x: p.joueur.x, y: p.joueur.y, t: 0, dir: null, fige: 0 });
  p.effets.sablier = 0; delete p.effets.sablier;
  R.maj(p, .01);
  assert.equal(p.vies, 2);
});

test('partie simulée de 3 minutes sans plantage, finie par le temps ou les vies', () => {
  let n = 0;
  const p = R.nouvellePartie();
  for (let i = 0; i < 4000 && !p.fin; i++) {
    if (i % 25 === 0) p.veut = [[0, -1], [0, 1], [-1, 0], [1, 0]][n++ % 4];
    if (i % 7 === 0) R.tirer(p);
    R.maj(p, 1 / 20);
  }
  assert.ok(p.fin);
  assert.ok(Number.isFinite(p.score));
});
