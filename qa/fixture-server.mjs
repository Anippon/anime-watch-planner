import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

// Synthetic data only. No real account, token, anime provider or territorial claim.
const series = {
  id: 'qa-fiction', title: 'Obra ficticia QA', kind: 'finalizado', category: 'QA',
  premiere: null, premiereNote: null, continuing: false, airDay: null, studio: '',
  platform: '', director: '', notes: '', hype: 0, status: 'banca', days: [], block: 'dia',
  totalEpisodes: 12, startEpisode: 1, themes: [], parts: [], anilistId: null, malId: null,
  streamUrl: null, cover: null, delays: [], isNew: false, discardReason: null, custom: true,
};
export function starter(now = new Date()) {
  // Match targetSeason(today + 21 days) so a fresh guest does not need seasonal provider requests.
  const target = new Date(now); target.setUTCDate(target.getUTCDate() + 21);
  return { state: { version: 1, series: [series], films: [], watched: {},
    settings: { weekdayTotal: 4, finishedPerDay: 1, weekendPerBlock: 4, liveActionPerDay: 1 },
    lastSeasonCheck: `${['Invierno','Primavera','Verano','Otoño'][Math.floor(target.getUTCMonth()/3)]} ${target.getUTCFullYear()}`,
  } };
}
const types = { '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css', '.json':'application/json', '.png':'image/png', '.svg':'image/svg+xml', '.woff2':'font/woff2','.ttf':'font/ttf','.wasm':'application/wasm' };
export function createFixtureServer(webRoot = null) {
  const root = webRoot && resolve(webRoot);
  let starterHits = 0;
  return createServer(async (req, res) => {
    const json = (status, data) => {res.writeHead(status, {'content-type':'application/json', 'cache-control':'no-store'});res.end(JSON.stringify(data));};
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      // No proxying and no sensitive headers logged. No write endpoints or real account endpoints.
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(405, {error:'QA fixture is read-only'});
      if (url.pathname === '/health') return json(200,{ok:true,starterHits});
      if (url.pathname === '/api/public/version') return json(200,{updateAvailable:false});
      if (url.pathname === '/api/public/starter') { starterHits++; return json(200,starter()); }
      if (url.pathname.startsWith('/api/')) return json(404,{error:'Not part of QA fixture'});
      if(!root) return json(404,{error:'Not found'});
      const candidate = resolve(root, '.' + decodeURIComponent(url.pathname));
      if(candidate !== root && !candidate.startsWith(root + sep)) return json(403,{error:'Invalid path'});
      let file = candidate;
      const info = await stat(file).catch(()=>null);
      if(!info?.isFile()) {
        if (extname(url.pathname)) return json(404,{error:'Not found'});
        file = resolve(root,'index.html'); // Expo single-page routes.
      }
      const bytes = await readFile(file);
      res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream','cache-control':'no-store'});
      res.end(req.method==='HEAD'?undefined:bytes);
    } catch { json(500,{error:'QA fixture error'}); }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const server = createFixtureServer(process.argv[2] || null);
  server.listen(4173,'127.0.0.1',()=>console.log('Synthetic QA fixture listening on 127.0.0.1:4173'));
}
