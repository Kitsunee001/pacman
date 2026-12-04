// Affichage, clavier, sons et classement. Les règles sont dans regles.js.
'use strict';
const $ = id => document.getElementById(id);
const T = 32, cv = $('jeu'), cx = cv.getContext('2d');
const SERVEUR = location.protocol.startsWith('http'), CLE_SCORES = 'portesDuSable.scores';
let p = null, enJeu = false, pause = false, sonActif = localStorage.getItem('portesDuSable.son') !== '0', fond = null, fondSale = true;
let messages = [], flottants = [], parts = [], secousse = 0, temps = 0, dernier = performance.now(), dernierScore = null;
$('pseudo').value = localStorage.getItem('portesDuSable.pseudo') || '';

// ---------- Sons (synthétisés, donc libres de droits) ----------
let ac = null, maitre = null, pasMusique = 0, prochaineNote = 0;
function audio() {
  if (ac) return ac.resume();
  ac = new AudioContext();
  maitre = ac.createGain();
  maitre.gain.value = sonActif ? .5 : 0;
  maitre.connect(ac.destination);
}
function note(f, d, type = 'square', vol = .12, quand = 0, vers = 0) {
  if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + quand, k = p?.effets.helium ? 2.3 : 1;
  o.type = type;
  o.frequency.setValueAtTime(f * k, t);
  if (vers) o.frequency.exponentialRampToValueAtTime(vers * k, t + d);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(.001, t + d);
  o.connect(g).connect(maitre);
  o.start(t); o.stop(t + d + .02);
}
function bruit(d, vol, freq, quand = 0) {
  if (!ac) return;
  const b = ac.createBuffer(1, ac.sampleRate * d, ac.sampleRate), data = b.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + quand;
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq * (p?.effets.helium ? 2.3 : 1);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
  s.connect(f).connect(g).connect(maitre); s.start(t);
}
let alterne = false;
const SONS = {
  datte: () => note((alterne = !alterne) ? 640 : 520, .06, 'square', .05),
  bon: () => [523, 659, 784].forEach((f, i) => note(f, .18, 'triangle', .15, i * .07)),
  mauvais: () => note(320, .4, 'sawtooth', .1, 0, 90),
  porte: () => { bruit(.4, .25, 900); note(880, .3, 'sine', .1, .05, 1400); },
  sceau: () => [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => note(f, .3, 'triangle', .15, i * .08)),
  chameau: () => { for (let i = 0; i < 6; i++) note(190 - i * 12, .16, 'sawtooth', .18, i * .13, 120 - i * 8); },
  tir: () => note(900, .1, 'square', .06, 0, 280),
  casse: () => { bruit(.45, .4, 350); note(90, .3, 'triangle', .2, 0, 40); },
  solide: () => note(130, .15, 'square', .12, 0, 60),
  aie: () => note(420, .45, 'sawtooth', .15, 0, 70),
  croque: () => note(180, .2, 'square', .14, 0, 900),
  touche: () => note(700, .12, 'triangle', .1, 0, 200),
  momie: () => { note(140, .3, 'triangle', .1, 0, 80); bruit(.2, .1, 500); },
  vent: () => bruit(1.3, .18, 650),
  bouclier: () => note(1200, .25, 'sine', .12, 0, 500),
  gagne: () => [392, 494, 587, 784, 988].forEach((f, i) => note(f, .35, 'triangle', .16, i * .12)),
  perdu: () => [392, 330, 262, 196].forEach((f, i) => note(f, .4, 'sawtooth', .1, i * .18)),
};
const jouer = nom => SONS[nom]?.();

// Musique originale : mode hijaz sur ré, oud pincé + darbouka, plus rapide quand le temps presse.
const HIJAZ = [293.66, 311.13, 369.99, 392, 440, 466.16, 523.25, 587.33];
const MELODIE = [4, -1, 5, 4, 3, -1, 2, -1, 3, 2, 1, -1, 2, -1, -1, -1, 4, -1, 5, 6, 7, -1, 6, 5, 4, 5, 4, 3, 2, 1, 0, -1];
const DARBOUKA = 'D.t.D.t.Dtt.D.t.'; // D = doum (grave), t = tek (aigu)
function musique() {
  if (!ac || !p || p.fin || pause) return;
  const pas = (p.temps < 30 ? .2 : .26);
  if (prochaineNote < ac.currentTime) prochaineNote = ac.currentTime + .05;
  while (prochaineNote < ac.currentTime + .3) {
    const q = prochaineNote - ac.currentTime, i = pasMusique % MELODIE.length, m = MELODIE[i], r = DARBOUKA[pasMusique % DARBOUKA.length];
    if (m >= 0) { note(HIJAZ[m], .35, 'triangle', .07, q); note(HIJAZ[m] * 2, .12, 'sine', .02, q); }
    if (i % 8 === 0) note(HIJAZ[0] / 2, pas * 8, 'sine', .05, q);
    if (r === 'D') note(95, .18, 'sine', .22, q, 50);
    if (r === 't') bruit(.05, .07, 3500, q);
    prochaineNote += pas;
    pasMusique++;
  }
}

// ---------- Dessin ----------
const graine = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const estMur = (x, y) => { const c = p.grille[y]?.[x]; return c === '#' || c === 'x'; };

function dessinerFond() {
  fond ??= Object.assign(document.createElement('canvas'), { width: cv.width, height: cv.height });
  const g = fond.getContext('2d');
  g.fillStyle = '#e8c387'; g.fillRect(0, 0, fond.width, fond.height);
  p.grille.forEach((l, y) => l.forEach((c, x) => {
    const X = x * T, Y = y * T;
    if (!estMur(x, y)) { // sable ridé
      g.strokeStyle = '#d9ab6a88'; g.lineWidth = 1.5;
      for (let i = 0; i < 2; i++) { const yy = Y + 9 + i * 13 + graine(x, y + i) * 6; g.beginPath(); g.moveTo(X + 3, yy); g.quadraticCurveTo(X + 16, yy - 4, X + 29, yy); g.stroke(); }
      return;
    }
    g.fillStyle = '#b8632f'; g.fillRect(X, Y, T, T);
    g.fillStyle = '#9a4f24'; // joints de briques
    for (let r = 0; r < 4; r++) { g.fillRect(X, Y + r * 8 + 7, T, 1); g.fillRect(X + ((r % 2) ? 8 : 22), Y + r * 8, 1, 8); }
    g.fillStyle = '#e8925066';
    if (!estMur(x, y - 1)) { g.fillStyle = '#e89250'; g.fillRect(X, Y, T, 4); }
    if (!estMur(x - 1, y)) { g.fillStyle = '#d27a3f'; g.fillRect(X, Y, 3, T); }
    if (!estMur(x, y + 1)) { g.fillStyle = '#6e3416'; g.fillRect(X, Y + T - 5, T, 5); }
    if (!estMur(x + 1, y)) { g.fillStyle = '#7d3a18'; g.fillRect(X + T - 3, Y, 3, T); }
    if (c === 'x') { // fissure (vraie ou fausse : identiques… sauf après le Sceau du Sphinx)
      const vraie = p.fissures.get(cle(x, y));
      g.strokeStyle = p.revele ? (vraie ? '#ffd36b' : '#3a1206') : '#3a1206'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(X + 6, Y + 4); g.lineTo(X + 14, Y + 13); g.lineTo(X + 10, Y + 19); g.lineTo(X + 19, Y + 28); g.moveTo(X + 14, Y + 13); g.lineTo(X + 25, Y + 10); g.stroke();
      if (p.revele && !vraie) { g.strokeStyle = '#e60012'; g.lineWidth = 3; g.beginPath(); g.moveTo(X + 7, Y + 7); g.lineTo(X + 25, Y + 25); g.moveTo(X + 25, Y + 7); g.lineTo(X + 7, Y + 25); g.stroke(); }
    }
  }));
  fondSale = false;
}

function dessinerPorte(d) {
  const X = d.x * T, Y = d.y * T, horiz = !estMur(d.x - 1, d.y), ouverte = d.recharge > 0;
  if (d.indice) { // lueur indice (peut mentir)
    const a = .35 + .25 * Math.sin(temps * 4 + d.x);
    cx.fillStyle = d.indice === 'bon' ? `rgba(91,227,122,${a})` : `rgba(255,70,60,${a})`;
    cx.beginPath(); cx.arc(X + 16, Y + 16, 20, 0, 7); cx.fill();
  }
  cx.save();
  cx.globalAlpha = ouverte ? .3 : 1;
  cx.fillStyle = '#7b4a24';
  const [w, h] = horiz ? [12, 30] : [30, 12];
  cx.fillRect(X + (T - w) / 2, Y + (T - h) / 2, w, h);
  cx.fillStyle = '#5a3216';
  for (let i = 1; i < 3; i++) horiz ? cx.fillRect(X + 10, Y + 1 + i * 10, 12, 1.5) : cx.fillRect(X + 1 + i * 10, Y + 10, 1.5, 12);
  cx.fillStyle = '#21242e'; cx.beginPath(); cx.arc(X + 16, Y + 16, 9, 0, 7); cx.fill();
  cx.strokeStyle = '#ecab37'; cx.lineWidth = 2; cx.stroke();
  cx.fillStyle = '#ecab37'; cx.font = '900 12px Arial'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  cx.fillText(d.symbole, X + 16, Y + 17);
  cx.restore();
}

function dessinerSortie() {
  const X = p.sortie.x * T + 16, Y = p.sortie.y * T + 16, a = .6 + .3 * Math.sin(temps * 3);
  const g = cx.createRadialGradient(X, Y, 2, X, Y, 22);
  g.addColorStop(0, `rgba(160,240,255,${a})`); g.addColorStop(1, 'rgba(60,160,200,0)');
  cx.fillStyle = g; cx.beginPath(); cx.arc(X, Y, 22, 0, 7); cx.fill();
  cx.fillStyle = '#2aa6c9'; cx.beginPath(); cx.ellipse(X, Y + 6, 12, 6, 0, 0, 7); cx.fill();
  cx.strokeStyle = '#2f6b1f'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(X - 4, Y + 4); cx.quadraticCurveTo(X - 2, Y - 6, X + 2, Y - 12); cx.stroke();
  cx.fillStyle = '#3fae3a';
  for (let i = 0; i < 5; i++) { cx.save(); cx.translate(X + 2, Y - 12); cx.rotate(-2.6 + i * .9); cx.beginPath(); cx.ellipse(7, 0, 8, 2.6, 0, 0, 7); cx.fill(); cx.restore(); }
}

// Grain : esprit des dunes original, avec un chapeau de sorcier pointu (générique).
function dessinerGrain(X, Y) {
  const j = p.joueur, [fx, fy] = j.face, bouge = !!j.dir;
  if (p.invuln > 0 && Math.floor(temps * 12) % 2) return;
  if (p.effets.babouches) { cx.strokeStyle = '#fff8'; cx.lineWidth = 2; for (let i = 1; i < 4; i++) { cx.beginPath(); cx.moveTo(X - fx * (10 + i * 5) - fy * 6, Y - fy * (10 + i * 5) - fx * 6); cx.lineTo(X - fx * (16 + i * 5) - fy * 6, Y - fy * (16 + i * 5) - fx * 6); cx.stroke(); } }
  const corps = cx.createRadialGradient(X - 4, Y - 4, 2, X, Y, 13);
  corps.addColorStop(0, '#ffe2a0'); corps.addColorStop(1, '#e0913a');
  cx.fillStyle = corps; cx.beginPath(); cx.arc(X, Y, 13, 0, 7); cx.fill();
  cx.strokeStyle = '#8a4f16'; cx.lineWidth = 2; cx.stroke();
  cx.fillStyle = '#c47a2a'; [[-6, 5], [5, 7], [-2, 9], [8, -1]].forEach(([a, b]) => { cx.beginPath(); cx.arc(X + a, Y + b, 1.2, 0, 7); cx.fill(); });
  const ouv = bouge ? Math.abs(Math.sin(temps * 14)) * .5 : .1, ang = Math.atan2(fy, fx); // bouche qui croque
  cx.fillStyle = '#5a2a0e'; cx.beginPath(); cx.moveTo(X + fx * 3, Y + fy * 3 + 2); cx.arc(X + fx * 3, Y + fy * 3 + 2, 8, ang - ouv, ang + ouv); cx.fill();
  for (const s of [-1, 1]) { // yeux qui regardent où l'on va
    const ex = X + fx * 4 + (fy ? s * 5 : s * 4), ey = Y - 3 + fy * 3;
    cx.fillStyle = '#fff'; cx.beginPath(); cx.ellipse(ex, ey, 3.4, 4.2, 0, 0, 7); cx.fill();
    cx.fillStyle = '#21242e'; cx.beginPath(); cx.arc(ex + fx * 1.4, ey + fy * 1.4, 1.8, 0, 7); cx.fill();
  }
  const b = bouge ? Math.sin(temps * 14) * 1.2 : 0; // chapeau
  cx.fillStyle = '#2c2a5a'; cx.beginPath(); cx.ellipse(X, Y - 11 + b, 15, 4, 0, 0, 7); cx.fill();
  cx.beginPath(); cx.moveTo(X - 10, Y - 12 + b); cx.quadraticCurveTo(X - 2, Y - 26 + b, X + 9, Y - 34 + b); cx.quadraticCurveTo(X + 6, Y - 22 + b, X + 10, Y - 12 + b); cx.fill();
  cx.fillStyle = '#ecab37'; cx.fillRect(X - 10, Y - 15 + b, 20, 3);
  cx.font = '9px Arial'; cx.textAlign = 'center'; cx.fillText('★', X + 1, Y - 20 + b);
  if (p.bouclier) { cx.strokeStyle = '#5ee0c8'; cx.lineWidth = 2; cx.setLineDash([4, 4]); cx.lineDashOffset = -temps * 20; cx.beginPath(); cx.arc(X, Y, 18, 0, 7); cx.stroke(); cx.setLineDash([]); }
  if (p.effets.inverse) { cx.fillStyle = '#e60012'; cx.font = '900 14px Arial'; cx.fillText('⇄', X - 15, Y - 22); }
}

function dessinerEnnemi(e) {
  const [ex, ey] = pos(e), X = ex * T + 16, Y = ey * T + 16, peur = p.effets.oasis > 0, fige = e.fige > 0 || p.effets.sablier > 0;
  cx.save(); cx.translate(X, Y);
  if (fige) cx.globalAlpha = .55;
  const ton = peur ? (p.effets.oasis < 2 && Math.floor(temps * 8) % 2 ? '#fff' : '#9fbee7') : null;
  if (e.type === 'scorpion') {
    const d = e.dir || [1, 0];
    cx.rotate(Math.atan2(d[1], d[0]));
    const c = ton || '#3b2010', pat = Math.sin(temps * 20) * 2;
    cx.strokeStyle = c; cx.lineWidth = 2;
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { cx.beginPath(); cx.moveTo(-2 + i * 4, 0); cx.lineTo(-4 + i * 4 + (i % 2 ? pat : -pat), s * 11); cx.stroke(); }
    cx.fillStyle = c;
    for (const s of [-1, 1]) { cx.beginPath(); cx.moveTo(6, s * 3); cx.lineTo(12, s * 7); cx.stroke(); cx.beginPath(); cx.ellipse(14, s * 8, 4, 2.5, s * .5, 0, 7); cx.fill(); }
    cx.beginPath(); cx.ellipse(0, 0, 9, 6, 0, 0, 7); cx.fill();
    cx.lineWidth = 3.5; cx.beginPath(); cx.moveTo(-8, 0); cx.quadraticCurveTo(-18, 0, -15, -9); cx.quadraticCurveTo(-11, -14, -6, -10); cx.stroke();
    cx.fillStyle = '#e60012'; cx.beginPath(); cx.arc(-6, -10, 2, 0, 7); cx.fill();
    cx.fillStyle = '#ffd36b'; cx.fillRect(5, -2.5, 2, 2); cx.fillRect(5, .5, 2, 2);
  } else {
    const o = Math.sin(temps * 6) * 1.5;
    cx.fillStyle = ton || '#e9dfc4';
    cx.beginPath(); cx.roundRect(-10, -13 + o, 20, 26, 8); cx.fill();
    cx.fillRect(-15, -3 + o, 6, 4); cx.fillRect(9, -3 + o, 6, 4);
    cx.strokeStyle = '#b9aa86'; cx.lineWidth = 1.5;
    for (let i = 0; i < 5; i++) { cx.beginPath(); cx.moveTo(-10, -8 + i * 5 + o); cx.lineTo(10, -6 + i * 5 + o); cx.stroke(); }
    cx.fillStyle = peur ? '#21242e' : '#ff3b2f';
    cx.beginPath(); cx.arc(-4, -6 + o, 2.2, 0, 7); cx.arc(4, -6 + o, 2.2, 0, 7); cx.fill();
  }
  cx.restore();
}

function dessiner() {
  if (!p) return;
  if (fondSale) dessinerFond();
  cx.save();
  if (secousse > 0) cx.translate((Math.random() - .5) * 8, (Math.random() - .5) * 8);
  cx.drawImage(fond, 0, 0);
  p.grille.forEach((l, y) => l.forEach((c, x) => { if (c === '.') {
    cx.fillStyle = '#6b3416'; cx.beginPath(); cx.ellipse(x * T + 16, y * T + 16, 3.5, 5, .4, 0, 7); cx.fill();
    cx.fillStyle = '#b06a34'; cx.beginPath(); cx.arc(x * T + 15, y * T + 14, 1.3, 0, 7); cx.fill();
  } }));
  dessinerSortie();
  p.portes.forEach(dessinerPorte);
  p.ennemis.forEach(dessinerEnnemi);
  const [jx, jy] = pos(p.joueur);
  dessinerGrain(jx * T + 16, jy * T + 16);
  for (const b of p.tirs) {
    const r = b.joueur ? (p.effets.tirGeant ? 7 : 4) : 5;
    cx.fillStyle = b.joueur ? (p.effets.tirMou ? '#fff3' : '#ffd36b') : '#8a1a10';
    cx.shadowColor = b.joueur ? '#f68d1f' : '#e60012'; cx.shadowBlur = 10;
    cx.beginPath(); cx.arc(b.x * T, b.y * T, r, 0, 7); cx.fill();
    cx.shadowBlur = 0;
  }
  for (const q of parts) { cx.globalAlpha = Math.max(0, q.vie); cx.fillStyle = q.c; cx.fillRect(q.x - q.s / 2, q.y - q.s / 2, q.s, q.s); }
  cx.globalAlpha = 1;
  cx.textAlign = 'center'; cx.font = '900 14px Arial';
  for (const f of flottants) { cx.globalAlpha = Math.min(1, f.vie); cx.fillStyle = f.c; cx.strokeStyle = '#21242e'; cx.lineWidth = 3; cx.strokeText(f.t, f.x, f.y); cx.fillText(f.t, f.x, f.y); }
  cx.globalAlpha = 1;
  if (p.effets.mirage) {
    const X = jx * T + 16, Y = jy * T + 16, g = cx.createRadialGradient(X, Y, 40, X, Y, 110);
    g.addColorStop(0, 'rgba(40,20,10,0)'); g.addColorStop(1, 'rgba(40,20,10,.97)');
    cx.fillStyle = g; cx.fillRect(0, 0, cv.width, cv.height);
  }
  cx.restore();
  if (messages.length) {
    const m = messages[0];
    cx.globalAlpha = Math.min(1, m.vie * 2);
    cx.font = '900 18px Arial'; const w = Math.min(cv.width - 40, cx.measureText(m.t).width + 40);
    const haut = pos(p.joueur)[1] < 8 ? cv.height - 46 : 10; // l'annonce se pose loin de Grain
    cx.fillStyle = '#21242ee6'; cx.fillRect((cv.width - w) / 2, haut, w, 36);
    cx.strokeStyle = m.c; cx.lineWidth = 3; cx.strokeRect((cv.width - w) / 2, haut, w, 36);
    cx.fillStyle = m.c; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(m.t, cv.width / 2, haut + 19, w - 20);
    cx.globalAlpha = 1; cx.textBaseline = 'alphabetic';
  }
  cx.textAlign = 'center';
  if (pause) { cx.fillStyle = '#151a3acc'; cx.fillRect(0, 0, cv.width, cv.height); cx.fillStyle = '#ecab37'; cx.font = '900 48px "Arial Black", Arial'; cx.fillText('PAUSE', cv.width / 2, cv.height / 2); }
}

// ---------- Événements du jeu → effets visuels et sons ----------
const annoncer = (t, c = '#ecab37') => { messages = [{ t, c, vie: 3 }]; };
const flotter = (t, x, y, c = '#ecab37') => flottants.push({ t, x: x * T + 16, y: y * T + 8, c, vie: 1.2 });
function eclats(x, y, c, n = 14) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 7, v = 30 + Math.random() * 90; parts.push({ x: x * T + 16, y: y * T + 16, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vie: .8, c, s: 3 + Math.random() * 3 }); }
}
function traiter(ev) {
  for (const e of ev) {
    if (e.type === 'datte') jouer('datte');
    else if (e.type === 'porte') {
      jouer(e.son); annoncer(e.texte, e.sceau ? '#ffd36b' : e.bon ? '#7cf29a' : e.bon === false ? '#ff6a5e' : '#9fbee7');
      eclats(e.x, e.y, e.sceau ? '#ffd36b' : '#ecab37', e.sceau ? 40 : 16);
      if (e.sceau) fondSale = true;
    } else if (e.type === 'impact') {
      jouer(e.r);
      if (e.r === 'casse') { eclats(e.x, e.y, '#c9773d', 26); flotter('Raccourci ! +20', e.x, e.y); fondSale = true; }
      else { eclats(e.x, e.y, '#7d3a18', 5); flotter('Mur solide −2 s', e.x, e.y, '#ff6a5e'); }
    } else if (e.type === 'touche') { jouer('touche'); eclats(e.x - .5, e.y - .5, '#9fbee7', 10); flotter('Figé ! +50', e.x - .5, e.y - .5, '#9fbee7'); }
    else if (e.type === 'croque') { jouer('croque'); flotter('Croqué ! +200', e.x, e.y, '#7cf29a'); }
    else if (e.type === 'aie') { jouer('aie'); secousse = .3; annoncer(`Aïe ! Plus que ${p.vies} vie${p.vies > 1 ? 's' : ''}`, '#ff6a5e'); }
    else if (e.type === 'message') { annoncer(e.texte, '#9fbee7'); jouer(e.son); }
    else if (e.type === 'son') jouer(e.nom);
    else if (e.type === 'fin') { jouer(e.gagne ? 'gagne' : 'perdu'); setTimeout(terminer, 1200); }
  }
}

// ---------- HUD ----------
const NOMS = { inverse: '⇄ Commandes inversées', pointsInv: '± Points inversés', babouches: '🥿 Babouches', tirGeant: '🌪 Simoun', tirMou: '🫧 Tir mou', sablier: '⏳ Figés', oasis: '🌴 Oasis', mirage: '🌫 Mirage', helium: '🎈 Hélium' };
const MAL = new Set(['inverse', 'pointsInv', 'tirMou', 'mirage']);
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function hud() {
  $('hScore').textContent = Math.round(p.score);
  $('hTemps').textContent = mmss(Math.max(0, Math.ceil(p.temps)));
  $('hTemps').style.color = p.temps < 30 ? '#ff6a5e' : '';
  $('hVies').textContent = '❤'.repeat(Math.max(0, p.vies)) || '—';
  $('hPortes').textContent = p.nbPortes;
  $('hTirs').textContent = p.nbTirs;
  $('hSceau').textContent = p.sequence.map((s, i) => (i < p.progres ? s : '?')).join(' ');
  const puces = Object.entries(p.effets).map(([k, v]) => `<span class="puce${MAL.has(k) ? ' mal' : ''}">${NOMS[k]} ${Math.ceil(v)}</span>`);
  if (p.bouclier) puces.push('<span class="puce">🪲 Bouclier</span>');
  puces.push(`<span class="puce" title="Les portes changent d’effet quand le vent tourne">VENT ${Math.ceil(p.vent)} s</span>`);
  $('effets').innerHTML = puces.join('');
}

// ---------- Boucle ----------
function boucle(t) {
  const dt = Math.min(.05, (t - dernier) / 1000);
  dernier = t; temps += dt;
  if (p && enJeu && !pause) {
    if (!p.fin) traiter(maj(p, dt));
    musique();
    hud();
  }
  secousse = Math.max(0, secousse - dt);
  for (const m of messages) m.vie -= dt;
  messages = messages.filter(m => m.vie > 0);
  for (const f of flottants) { f.vie -= dt; f.y -= 25 * dt; }
  flottants = flottants.filter(f => f.vie > 0);
  for (const q of parts) { q.vie -= dt * 1.4; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= .94; q.vy *= .94; }
  parts = parts.filter(q => q.vie > 0);
  dessiner();
  requestAnimationFrame(boucle);
}

// ---------- Clavier / souris ----------
const DIR_TOUCHES = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] }; // codes physiques : ZQSD en AZERTY
addEventListener('keydown', e => {
  if (document.activeElement === $('pseudo')) { if (e.key === 'Enter') demarrer(); return; }
  if (e.code === 'KeyM') { sonActif = !sonActif; localStorage.setItem('portesDuSable.son', sonActif ? '1' : '0'); if (maitre) maitre.gain.value = sonActif ? .5 : 0; annoncer(sonActif ? 'Son activé' : 'Son coupé'); }
  if (!enJeu || p.fin) return;
  if (DIR_TOUCHES[e.code]) { p.veut = DIR_TOUCHES[e.code]; e.preventDefault(); }
  else if (e.code === 'Space') { if (!pause && tirer(p)) jouer('tir'); e.preventDefault(); }
  else if (e.code === 'KeyP') pause = !pause;
});
cv.addEventListener('mousedown', () => { if (enJeu && !p.fin && !pause && tirer(p)) jouer('tir'); });

// ---------- Parties et classement ----------
const ouvrir = id => document.querySelectorAll('.ecran').forEach(el => el.classList.toggle('ouvert', el.id === id));
function demarrer() {
  const pseudo = $('pseudo').value.trim().slice(0, 16);
  if (!pseudo) { $('pseudo').focus(); $('pseudo').placeholder = 'Entre un pseudo !'; return; }
  localStorage.setItem('portesDuSable.pseudo', pseudo);
  audio();
  p = nouvellePartie();
  enJeu = true;
  fondSale = true; pause = false; messages = []; flottants = []; parts = [];
  ouvrir(null);
  annoncer('Trouve l’oasis ! Les portes cachent des surprises…');
}

async function lireScores() {
  if (SERVEUR) try { const r = await fetch('/api/scores'); if (r.ok) return { liste: await r.json(), serveur: true }; } catch { /* hors ligne : classement local */ }
  return { liste: JSON.parse(localStorage.getItem(CLE_SCORES) || '[]'), serveur: false };
}
async function envoyerScore(s) {
  if (SERVEUR) try { const r = await fetch('/api/scores', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s) }); if (r.ok) return; } catch { /* repli local */ }
  const liste = JSON.parse(localStorage.getItem(CLE_SCORES) || '[]');
  liste.push(s);
  localStorage.setItem(CLE_SCORES, JSON.stringify(liste.sort((a, b) => b.score - a.score).slice(0, 200)));
}
const echap = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
function tableau(titre, liste, valeur) {
  const lignes = liste.slice(0, 8).map((s, i) => {
    const moi = dernierScore && s.pseudo === dernierScore.pseudo && s.score === dernierScore.score && s.portes === dernierScore.portes;
    return `<tr class="${moi ? 'moi' : ''}"><td>${i + 1}. ${echap(s.pseudo)}</td><td>${valeur(s)}</td></tr>`;
  }).join('') || '<tr><td>Personne encore…</td><td></td></tr>';
  return `<table><caption>${titre}</caption>${lignes}</table>`;
}
async function afficherClassements(cible) {
  const { liste, serveur } = await lireScores();
  $(cible).innerHTML = `<div class="tableaux">
    ${tableau('🏆 Meilleurs scores', [...liste].sort((a, b) => b.score - a.score), s => s.score)}
    ${tableau('🚪 Le plus de portes', [...liste].sort((a, b) => b.portes - a.portes), s => s.portes)}
    ${tableau('⏱ Plus rapides (oasis atteinte)', liste.filter(s => s.gagne).sort((a, b) => a.temps - b.temps), s => mmss(s.temps))}
  </div><p id="source">${serveur ? 'Classement partagé du serveur.' : 'Classement local à ce navigateur. Lance <b>node serveur.js</b> puis ouvre http://localhost:3000 pour un classement partagé.'}</p>`;
}
async function terminer() {
  const g = p.fin.gagne;
  dernierScore = { pseudo: localStorage.getItem('portesDuSable.pseudo'), score: Math.round(p.score), portes: p.nbPortes, tirs: p.nbTirs, temps: Math.round(p.ecoule), gagne: g, sceaux: p.sceaux, date: Date.now() };
  $('finTitre').textContent = g ? 'OASIS ATTEINTE !' : p.vies <= 0 ? 'LE DÉSERT T’A EU…' : 'LE SABLIER EST VIDE…';
  $('finTexte').textContent = g ? `Bonus de temps : +${p.fin.bonus}. Les dunes chantent ton nom, ${dernierScore.pseudo} !` : 'Les portes t’attendent pour une revanche.';
  $('finStats').innerHTML = [['SCORE', dernierScore.score], ['PORTES', dernierScore.portes], ['TIRS (CLICS)', dernierScore.tirs], ['TEMPS', mmss(dernierScore.temps)], ['SCEAUX', dernierScore.sceaux]]
    .map(([n, v]) => `<span class="plaque">${n}<b>${v}</b></span>`).join('');
  ouvrir('fin');
  await envoyerScore(dernierScore);
  afficherClassements('tableaux');
}

$('btnJouer').onclick = demarrer;
$('btnRejouer').onclick = demarrer;
$('btnMenu').onclick = () => ouvrir('menu');
$('btnClassement').onclick = () => { ouvrir('classement'); afficherClassements('tableaux2'); };
$('btnRetour').onclick = () => ouvrir('menu');
p = nouvellePartie(); // décor derrière le menu
requestAnimationFrame(boucle);
