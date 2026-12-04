// Scénario dans un vrai navigateur (Playwright), serveur lancé : node test-navigateur.js <url> <dossier captures>
const { chromium } = require('playwright');
const path = require('path');
const [, , url = 'http://localhost:3000', dossier = '.'] = process.argv;

(async () => {
  const navigateur = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await navigateur.newPage({ viewport: { width: 1280, height: 860 } });
  const erreurs = [];
  page.on('pageerror', e => erreurs.push(e.message));
  page.on('console', m => m.type() === 'error' && erreurs.push(m.text()));
  const verif = (ok, nom) => { console.log((ok ? '✔ ' : '✘ ') + nom); if (!ok) process.exitCode = 1; };
  const ev = f => page.evaluate(f);
  const photo = n => page.screenshot({ path: path.join(dossier, n + '.png') });

  await page.goto(url);
  await page.waitForTimeout(400);
  verif(await page.isVisible('#menu.ouvert'), 'menu affiché');
  verif(await ev(() => !enJeu && p.ecoule === 0), 'rien ne bouge derrière le menu');
  await photo('1-menu');
  await page.click('#btnJouer');
  verif(await ev(() => !enJeu), 'pas de partie sans pseudo');
  await page.fill('#pseudo', 'Testeur');
  await page.click('#btnJouer');
  verif(await ev(() => enJeu && !p.fin), 'partie lancée');

  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(900);
  verif(await ev(() => p.score > 0 && p.joueur.x > 1), 'Grain avance et croque des dattes');
  await page.keyboard.press('Space');
  await page.waitForTimeout(100);
  verif(await ev(() => p.nbTirs === 1), 'Espace tire (compté)');
  await page.waitForTimeout(350);
  await page.mouse.click(400, 400);
  verif(await ev(() => p.nbTirs === 2), 'le clic tire aussi');

  // Porte : on place Grain juste avant et on y entre
  await ev(() => { const d = p.portes[0], o = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => libre(p, d.x + dx, d.y + dy)); Object.assign(p.joueur, { x: d.x + o[0], y: d.y + o[1], t: 0, dir: null }); p.veut = [-o[0], -o[1]]; p.ennemis.forEach(e => { e.fige = 99; }); });
  await page.waitForFunction(() => p.nbPortes === 1, null, { timeout: 3000 }).catch(() => {});
  verif(await ev(() => p.nbPortes === 1 && messages.length === 1), 'franchir une porte déclenche son effet et une annonce');
  await photo('2-porte');

  // Vraie fissure : on tire dessus depuis la case voisine
  await ev(() => { p.effets = {}; const [k] = [...p.fissures.keys()]; p.fissures.set(k, true); const x = k % 100, y = Math.floor(k / 100);
    const o = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => libre(p, x + dx, y + dy)); Object.assign(p.joueur, { x: x + o[0], y: y + o[1], t: 0, dir: null, face: [-o[0], -o[1]] }); p.veut = null; window.__f = [x, y]; });
  await page.keyboard.press('Space');
  await page.waitForTimeout(400);
  verif(await ev(() => libre(p, ...__f)), 'un tir casse une vraie fissure (raccourci)');
  await page.keyboard.press('KeyP');
  await photo('3-jeu');
  await page.keyboard.press('KeyP');

  // Sortie
  await ev(() => { Object.assign(p.joueur, { x: p.sortie.x - 1, y: p.sortie.y, t: 0, dir: null }); p.veut = [1, 0]; });
  await page.waitForSelector('#fin.ouvert', { timeout: 5000 }).catch(() => {});
  verif(await page.isVisible('#fin.ouvert'), 'atteindre l’oasis termine la partie');
  await page.waitForTimeout(600);
  verif(await page.locator('#tableaux tr.moi').count() >= 1, 'le score est enregistré et surligné au classement');
  verif(await page.isVisible('text=Classement partagé du serveur'), 'classement servi par le serveur');
  await photo('4-fin');
  verif(erreurs.length === 0, 'aucune erreur console' + (erreurs.length ? ' : ' + erreurs.join(' | ') : ''));
  await navigateur.close();
})();
