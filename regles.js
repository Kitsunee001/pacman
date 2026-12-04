// Règles du jeu, sans affichage : partagées par jeu.js (navigateur) et test.js (node).
// Légende : # mur · x mur fissuré (vrai ou faux, tiré au sort) · . datte · D porte
//           S départ · E sortie · s scorpion · m momie
const CARTE = [
  '#########################',
  '#S....#.....D.....#.....#',
  '#.###.#.###.#.###.#.###.#',
  '#.#...D...#.#...#...#...#',
  '#.#.#####.#.###.#####.#x#',
  '#...#...x.#..m#.....#.#.#',
  '###.#.#.###.#.###.#.#.#.#',
  '#...D.#.....#.....D...#.#',
  '#.#####x#.#####.#####.#.#',
  '#.......#.......#.....x.#',
  '#.###.#.#.##x##.#.#####.#',
  '#.#s..D.#.......D.#...#.#',
  '#.#.###.###.#.###.#.#.#.#',
  '#...#.....x.#.....#.#...#',
  '#.###.###.#.#####.#.###.#',
  '#.....#...D...#s......#.E',
  '#########################',
];
const DUREE = 180, VIES = 3, RECHARGE_PORTE = 3, VENT = 20, PART_VRAIES = .65;
const SYMBOLES = ['☀', '☾', '★', '♦'];
const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]];

const signe = n => (n > 0 ? '+' : '') + n;
const EFFETS = [
  { id: 'tresor', texte: 'Trésor des caravanes', bon: true, f: p => signe(gagner(p, 150)) },
  { id: 'voleur', texte: 'Un voleur de sable !', bon: false, f: p => signe(gagner(p, -100)) },
  { id: 'chameau', texte: 'Un chameau blatère…', bon: true, son: 'chameau', f: p => signe(gagner(p, 50)) },
  { id: 'inverse', texte: 'Commandes inversées !', bon: false, duree: 8 },
  { id: 'pointsInv', texte: 'Points inversés : les gains deviennent des pertes !', bon: false, duree: 10 },
  { id: 'teleport', texte: 'Téléportation !', bon: null, f: teleporter },
  { id: 'bouclier', texte: 'Accessoire : bouclier-scarabée (encaisse un coup)', bon: true, f: p => { p.bouclier = true; } },
  { id: 'babouches', texte: 'Accessoire : babouches ailées (vitesse)', bon: true, duree: 12 },
  { id: 'tirGeant', texte: 'Tir du simoun : brise toutes les fissures', bon: true, duree: 12 },
  { id: 'tirMou', texte: 'Tir mou : tes tirs ne cassent plus rien', bon: false, duree: 10 },
  { id: 'sablier', texte: 'Sablier : les ennemis sont figés', bon: true, duree: 6 },
  { id: 'oasis', texte: 'Oasis : les ennemis ont peur, croque-les !', bon: true, duree: 8 },
  { id: 'mirage', texte: 'Mirage : tu n’y vois presque plus rien', bon: false, duree: 8 },
  { id: 'helium', texte: 'Sons d’hélium !', bon: null, duree: 15 },
  { id: 'plusTemps', texte: 'Le sablier se retourne : +10 s', bon: true, f: p => { p.temps += 10; } },
  { id: 'moinsTemps', texte: 'Le sable file : −10 s', bon: false, f: p => { p.temps -= 10; } },
];

const cle = (x, y) => y * 100 + x;
const pos = e => [e.x + (e.dir ? e.dir[0] * e.t : 0), e.y + (e.dir ? e.dir[1] * e.t : 0)];
const hasard = (p, liste) => liste[Math.floor(p.rand() * liste.length)];
const libre = (p, x, y) => { const c = p.grille[y]?.[x]; return c !== undefined && c !== '#' && c !== 'x'; };
const libreEnnemi = (p, x, y) => libre(p, x, y) && p.grille[y][x] !== 'E';

function nouvellePartie(rand = Math.random) {
  const p = {
    rand, grille: CARTE.map(l => [...l]), portes: [], fissures: new Map(), ennemis: [], tirs: [],
    score: 0, temps: DUREE, ecoule: 0, vies: VIES, nbPortes: 0, nbTirs: 0, effets: {}, bouclier: false,
    revele: false, progres: 0, sceaux: 0, vent: VENT, invuln: 0, rechargeTir: 0, veut: null, fin: null, dist: new Map(),
  };
  p.grille.forEach((ligne, y) => ligne.forEach((c, x) => {
    if (c === 'S') { p.depart = { x, y }; ligne[x] = ' '; }
    else if (c === 'E') p.sortie = { x, y };
    else if (c === 'D') p.portes.push({ x, y, recharge: 0 });
    else if (c === 'x') p.fissures.set(cle(x, y), rand() < PART_VRAIES);
    else if (c === 's' || c === 'm') { p.ennemis.push(creerEnnemi(c === 's' ? 'scorpion' : 'momie', x, y)); ligne[x] = '.'; }
  }));
  const symboles = p.portes.map((_, i) => SYMBOLES[i % SYMBOLES.length]).sort(() => rand() - .5);
  p.portes.forEach((d, i) => { d.symbole = symboles[i]; tirerEffet(p, d); });
  p.sequence = [0, 1, 2].map(() => hasard(p, SYMBOLES));
  p.joueur = { x: p.depart.x, y: p.depart.y, t: 0, dir: null, face: [1, 0] };
  return p;
}

const creerEnnemi = (type, x, y) => ({ type, x, y, t: 0, dir: null, spawn: { x, y }, fige: 2, recharge: 2 });

// Les points passent tous par ici : « points inversés » change le signe.
function gagner(p, n) {
  if (p.effets.pointsInv > 0) n = -n;
  p.score += n;
  return n;
}

// Chaque porte cache un effet ; la moitié montrent un indice (vert/rouge) qui ment une fois sur cinq.
function tirerEffet(p, d) {
  d.effet = hasard(p, EFFETS);
  const r = p.rand();
  d.indice = d.effet.bon === null || r < .45 ? null : ((r < .89) === d.effet.bon ? 'bon' : 'mauvais');
}

function teleporter(p, d) {
  const cible = hasard(p, p.portes.filter(o => o !== d));
  Object.assign(p.joueur, { x: cible.x, y: cible.y, t: 0, dir: null });
  cible.recharge = RECHARGE_PORTE;
}

function franchirPorte(p, d) {
  if (d.recharge > 0) return null;
  const e = d.effet;
  p.nbPortes++;
  d.recharge = RECHARGE_PORTE;
  if (e.duree) p.effets[e.id] = e.duree;
  const suite = e.f?.(p, d);
  let texte = suite ? `${e.texte} ${suite}` : e.texte, sceau = false;
  // Séquence secrète de 3 symboles : on la découvre en essayant les portes.
  if (d.symbole === p.sequence[p.progres]) p.progres++;
  else p.progres = d.symbole === p.sequence[0] ? 1 : 0;
  if (p.progres === 3) {
    sceau = true; p.score += 500; p.revele = true; p.sceaux++; p.progres = 0;
    p.sequence = [0, 1, 2].map(() => hasard(p, SYMBOLES));
    texte += ' — SCEAU DU SPHINX : +500, les fausses fissures sont révélées !';
  }
  tirerEffet(p, d); // la même porte ne fera pas forcément la même chose la prochaine fois
  return { texte, son: sceau ? 'sceau' : e.son || (e.bon ? 'bon' : e.bon === false ? 'mauvais' : 'porte'), bon: e.bon, sceau };
}

// Un tir du joueur touche le mur (x, y) : une vraie fissure casse (raccourci), le reste coûte du temps.
function impactTir(p, x, y) {
  const c = p.grille[y]?.[x];
  if (c === undefined) return null;
  if (c === 'x' && !p.effets.tirMou && (p.fissures.get(cle(x, y)) || p.effets.tirGeant)) {
    p.grille[y][x] = ' ';
    p.fissures.delete(cle(x, y));
    gagner(p, 20);
    return 'casse';
  }
  p.temps -= 2;
  return 'solide';
}

function tirer(p) {
  if (p.fin || p.rechargeTir > 0) return false;
  const j = p.joueur, [x, y] = pos(j);
  p.tirs.push({ x: x + .5, y: y + .5, dx: j.face[0], dy: j.face[1], v: p.effets.tirMou ? 5 : 11, joueur: true });
  p.nbTirs++;
  p.rechargeTir = .3;
  return true;
}

// Avance une entité case par case ; `choisir` donne la direction à chaque centre de case.
function avancer(e, dist, choisir) {
  const arrivees = [];
  while (dist > 0) {
    if (e.t === 0) { e.dir = choisir(e); if (!e.dir) break; }
    const pas = Math.min(dist, 1 - e.t);
    e.t += pas; dist -= pas;
    if (e.t >= 1 - 1e-9) { e.x += e.dir[0]; e.y += e.dir[1]; e.t = 0; arrivees.push([e.x, e.y]); }
  }
  return arrivees;
}

function distances(p, x, y) {
  const dist = new Map([[cle(x, y), 0]]), file = [[x, y]];
  for (let i = 0; i < file.length; i++) {
    const [cx, cy] = file[i];
    for (const [dx, dy] of DIRS) {
      const k = cle(cx + dx, cy + dy);
      if (!dist.has(k) && libre(p, cx + dx, cy + dy)) { dist.set(k, dist.get(cle(cx, cy)) + 1); file.push([cx + dx, cy + dy]); }
    }
  }
  return dist;
}

function choisirEnnemi(p, e, peur) {
  const opts = DIRS.filter(([dx, dy]) => libreEnnemi(p, e.x + dx, e.y + dy));
  if (!opts.length) return null;
  const avant = e.dir ? opts.filter(([dx, dy]) => dx !== -e.dir[0] || dy !== -e.dir[1]) : opts;
  const choix = avant.length ? avant : opts;
  const d = ([dx, dy]) => p.dist.get(cle(e.x + dx, e.y + dy)) ?? 999;
  if (peur) return choix.reduce((a, b) => (d(b) > d(a) ? b : a));
  if (p.rand() < (e.type === 'scorpion' ? .8 : .35)) return choix.reduce((a, b) => (d(b) < d(a) ? b : a));
  return hasard(p, choix);
}

function aligne(p, e, j) {
  if (e.x !== j.x && e.y !== j.y) return null;
  const dx = Math.sign(j.x - e.x), dy = Math.sign(j.y - e.y), n = Math.abs(j.x - e.x) + Math.abs(j.y - e.y);
  if (n === 0 || n > 7) return null;
  for (let i = 1; i < n; i++) if (!libre(p, e.x + dx * i, e.y + dy * i)) return null;
  return [dx, dy];
}

function toucher(p, ev) {
  if (p.invuln > 0 || p.fin) return;
  if (p.bouclier) { p.bouclier = false; p.invuln = 1.5; ev.push({ type: 'message', texte: 'Le bouclier-scarabée encaisse le coup !', son: 'bouclier' }); return; }
  p.vies--;
  p.invuln = 2;
  ev.push({ type: 'aie' });
  if (p.vies <= 0) finir(p, false, ev);
}

function finir(p, gagne, ev) {
  const bonus = gagne ? 300 + Math.ceil(Math.max(0, p.temps)) * 10 : 0;
  p.score += bonus;
  p.fin = { gagne, bonus };
  ev.push({ type: 'fin', gagne });
}

function arriver(p, x, y, ev) {
  const c = p.grille[y][x];
  if (c === '.') { p.grille[y][x] = ' '; gagner(p, 10); ev.push({ type: 'datte' }); }
  else if (c === 'D') {
    const r = franchirPorte(p, p.portes.find(d => d.x === x && d.y === y));
    if (r) ev.push({ type: 'porte', x, y, ...r });
  } else if (c === 'E') finir(p, true, ev);
}

// Une image du jeu. Renvoie les événements (sons, messages, particules) pour l'affichage.
function maj(p, dt) {
  const ev = [];
  if (p.fin) return ev;
  p.ecoule += dt; p.temps -= dt;
  p.invuln = Math.max(0, p.invuln - dt);
  p.rechargeTir = Math.max(0, p.rechargeTir - dt);
  for (const k in p.effets) if ((p.effets[k] -= dt) <= 0) delete p.effets[k];
  p.portes.forEach(d => { d.recharge = Math.max(0, d.recharge - dt); });
  if ((p.vent -= dt) <= 0) {
    p.vent = VENT;
    p.portes.forEach(d => tirerEffet(p, d));
    ev.push({ type: 'message', texte: 'Le vent tourne : les portes ont changé d’effet !', son: 'vent' });
  }
  if (p.ennemis.length < 3 + Math.floor(p.ecoule / 60)) { // difficulté : un scorpion de plus par minute
    const s = hasard(p, p.ennemis.filter(e => e.type === 'scorpion'));
    p.ennemis.push(creerEnnemi('scorpion', s.spawn.x, s.spawn.y));
    ev.push({ type: 'message', texte: 'Un nouveau scorpion sort du sable !', son: 'mauvais' });
  }

  const j = p.joueur;
  let veut = p.veut;
  if (veut && p.effets.inverse) veut = [-veut[0], -veut[1]];
  if (veut && j.dir && j.t > 0 && veut[0] === -j.dir[0] && veut[1] === -j.dir[1]) { // demi-tour immédiat
    j.x += j.dir[0]; j.y += j.dir[1]; j.t = 1 - j.t; j.dir = veut;
  }
  const choisirJoueur = e => {
    if (veut && libre(p, e.x + veut[0], e.y + veut[1])) return veut;
    return e.dir && libre(p, e.x + e.dir[0], e.y + e.dir[1]) ? e.dir : null;
  };
  for (const [x, y] of avancer(j, 5.5 * (p.effets.babouches ? 1.45 : 1) * dt, choisirJoueur)) { arriver(p, x, y, ev); if (p.fin) return ev; }
  if (j.dir) j.face = j.dir; else if (veut) j.face = veut;

  const [jx, jy] = pos(j);
  p.dist = distances(p, Math.round(jx), Math.round(jy));
  const peur = p.effets.oasis > 0, fige = p.effets.sablier > 0, rythme = 1 + p.ecoule / DUREE * .6;
  for (const e of p.ennemis) {
    e.fige = Math.max(0, e.fige - dt); e.recharge -= dt;
    if (fige || e.fige > 0) continue;
    avancer(e, (e.type === 'scorpion' ? 3.4 : 2.5) * rythme * (peur ? .6 : 1) * dt, en => choisirEnnemi(p, en, peur));
    const vise = e.type === 'momie' && !peur && e.recharge <= 0 && aligne(p, e, j);
    if (vise) {
      p.tirs.push({ x: e.x + .5, y: e.y + .5, dx: vise[0], dy: vise[1], v: 6.5, joueur: false });
      e.recharge = 2.5;
      ev.push({ type: 'son', nom: 'momie' });
    }
    const [ex, ey] = pos(e);
    if (Math.hypot(ex - jx, ey - jy) < .7) {
      if (peur) {
        gagner(p, 200);
        Object.assign(e, { x: e.spawn.x, y: e.spawn.y, t: 0, dir: null, fige: 4 });
        ev.push({ type: 'croque', x: ex, y: ey });
      } else toucher(p, ev);
    }
  }

  for (const b of p.tirs) {
    b.x += b.dx * b.v * dt; b.y += b.dy * b.v * dt;
    const tx = Math.floor(b.x), ty = Math.floor(b.y);
    if (!libre(p, tx, ty)) {
      if (b.joueur) { const r = impactTir(p, tx, ty); if (r) ev.push({ type: 'impact', r, x: tx, y: ty }); }
      b.mort = true;
    } else if (b.joueur) {
      const cible = p.ennemis.find(e => e.fige <= 0 && Math.hypot(pos(e)[0] + .5 - b.x, pos(e)[1] + .5 - b.y) < .55);
      if (cible) { cible.fige = 3; gagner(p, 50); b.mort = true; ev.push({ type: 'touche', x: b.x, y: b.y }); }
    } else if (Math.hypot(jx + .5 - b.x, jy + .5 - b.y) < .5) { toucher(p, ev); b.mort = true; }
  }
  p.tirs = p.tirs.filter(b => !b.mort);
  if (p.temps <= 0 && !p.fin) { p.temps = 0; finir(p, false, ev); }
  return ev;
}

if (typeof module !== 'undefined') module.exports = {
  CARTE, DUREE, SYMBOLES, EFFETS, cle, pos, libre, nouvellePartie, gagner, franchirPorte, impactTir, tirer, avancer, maj, distances,
};
