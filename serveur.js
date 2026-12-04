// Serveur du jeu + classement partagé, sans dépendance : node serveur.js  →  http://localhost:3000
const http = require('http');
const fs = require('fs');
const path = require('path');

const DOSSIER = __dirname, FICHIER = path.join(DOSSIER, 'scores.json'), PORT = process.env.PORT || 3000, MAX = 500;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
let scores = [];
try { scores = JSON.parse(fs.readFileSync(FICHIER, 'utf8')); } catch { /* premier lancement */ }

const entier = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : null);
// shortcut: le score est calculé côté navigateur, donc falsifiable ; recalculer côté serveur si le classement devient un enjeu.
function valider(o) {
  const pseudo = typeof o?.pseudo === 'string' ? o.pseudo.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16) : '';
  const s = { pseudo, score: entier(o?.score, -1e6, 1e6), portes: entier(o?.portes, 0, 10000), tirs: entier(o?.tirs, 0, 1e5),
    temps: entier(o?.temps, 0, 3600), gagne: o?.gagne === true, sceaux: entier(o?.sceaux, 0, 1000) };
  return pseudo && Object.values(s).every(v => v !== null) ? s : null;
}

function repondre(res, code, corps, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof corps === 'string' || Buffer.isBuffer(corps) ? corps : JSON.stringify(corps));
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/scores') {
    if (req.method === 'GET') return repondre(res, 200, scores);
    if (req.method !== 'POST') return repondre(res, 405, { erreur: 'méthode' });
    let corps = '';
    req.on('data', c => { corps += c; if (corps.length > 2000) req.destroy(); });
    req.on('end', () => {
      let s;
      try { s = valider(JSON.parse(corps)); } catch { s = null; }
      if (!s) return repondre(res, 400, { erreur: 'score invalide' });
      scores.push({ ...s, date: Date.now() });
      scores = scores.sort((a, b) => b.score - a.score).slice(0, MAX);
      fs.writeFile(FICHIER + '.tmp', JSON.stringify(scores), e => (e ? console.error(e) : fs.rename(FICHIER + '.tmp', FICHIER, () => {})));
      repondre(res, 201, { ok: true });
    });
    return;
  }
  let fichier;
  try { fichier = path.join(DOSSIER, path.normalize(decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname))); } catch { return repondre(res, 400, 'URL'); }
  if (!fichier.startsWith(DOSSIER + path.sep) || !TYPES[path.extname(fichier)]) return repondre(res, 404, 'Introuvable', 'text/plain');
  fs.readFile(fichier, (e, data) => (e ? repondre(res, 404, 'Introuvable', 'text/plain') : repondre(res, 200, data, TYPES[path.extname(fichier)])));
}).listen(PORT, () => console.log(`Les Portes du Sable : http://localhost:${PORT}`));
