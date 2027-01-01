/* 極（きわみ） service worker, at the site's root (scope /): the app (/app/) works offline after the first visit, and the site's
   pages (the home /, /ranking/…) open offline once seen.
   - the pages: network first, so a new version arrives as soon as you are online; on a weak signal (no answer in 3 s)
     the saved page opens. Whatever the network answers in
     time is what opens, a 404 or other error page included (no saved home in place of a page that is not there).
     A page not in PAGES (a ranking…) is saved when it arrives, late or not. PAGES (the home, the app) are saved at install
     only, together with the data the app's page names; a newer app page whose data are not all saved yet does not open,
     the saved one does (page and data are always of one version)
   - audio sprites (words sNNN, example sentences eNNN): cached on first play (the words also all at once from 設定).
     A sprite file never changes (tools/pack_*.py put new audio in new files), so this cache keeps one name and is never cleared
   - the login / sync library (Firebase, one fixed version): cached on first use, so an offline start still syncs later
   - Google Fonts: served from cache, refreshed in the background
   - the page's data (d/: each deck, the audio indexes…): named by a hash of what they hold, so a file never changes; saved
     at install, served from the cache, and a file the current page no longer names is dropped */
const APP = 'kyokutan-app-e802edac3d';
const AUDIO = 'kyokutan-audio';
const AUDIO_OLD = 'kyokutan-audio-f026ca2bc4';   // the last name that changed with the audio set: the same files, so they move over
const FONTS = 'kyokutan-fonts-v1';
const DATA = 'kyokutan-data';
const DATA_FILES = ["./d/deck_j1.3e85d1912a.js", "./d/deck_j2.5b2d46a0ae.js", "./d/deck_j3.f545bdd517.js", "./d/deck_idioms.78410724bf.js", "./d/deck_toeic.ee62a5ac76.js", "./d/deck_junior.b556b0c816.js", "./d/deck_tagi.b90815c6fc.js", "./d/deck_theme.f265608363.js", "./d/gram_g01.a45b54808a.js", "./d/gram_g04.011903d12a.js", "./d/gram_g19.05b10d4e64.js", "./d/gram_g02.f579a86b00.js", "./d/gram_g03.304a296445.js", "./d/gram_g05.1c0f5690fa.js", "./d/gram_g06.4e1fe7a6b4.js", "./d/gram_g07.35d649a3ce.js", "./d/gram_g08.889b7beffb.js", "./d/gram_g09.f93282532a.js", "./d/gram_g10.b05f739be0.js", "./d/gram_g11.ec74d258c5.js", "./d/gram_g12.464c4bc39e.js", "./d/gram_g13.4367794f61.js", "./d/gram_g14.908dd6656a.js", "./d/gram_g20.813832bc0b.js", "./d/gram_g15.744ca9e3a7.js", "./d/gram_g16.4bb6fe4042.js", "./d/gram_g17.90d527f88e.js", "./d/gram_g18.2d1b64e15d.js", "./d/gram_g21.2a5b55114f.js", "./d/gram_g22.1ded25a7eb.js", "./d/gram_g23.f968c0b922.js", "./d/gram_g24.58e4b01733.js", "./d/gram_g25.d883977d0b.js", "./d/gram_g26.23bb9481c8.js", "./d/gram_g27.09f27b3b00.js", "./d/gram_g28.606745a07a.js", "./d/gram_g29.f1984cd000.js", "./d/gram_g30.0a432e3760.js", "./d/eis_p.c7413c8ce7.js", "./d/eis_w.c8722afd7b.js", "./d/eis_s.24ba9b9bf2.js", "./d/eis_m.22c009f8c5.js", "./d/eis_c.e625e9b6aa.js", "./d/aud.f253f5ab5b.js", "./d/exi.a35b9fbd6e.js", "./d/mekuru.80e52ef710.js", "./d/extra.b883a8d577.js", "./d/kaiwa.b10bc3b6fb.js", "./d/gram.5bb51ff6c9.js", "./d/eis.0827ec40c7.js"];
const LIB = 'kyokutan-lib-10.12.2';
const PAGE_WAIT = 3000;
const PAGES = ["./", "./app/"];   // the pages saved at install (the site's home and the app at ./app/; build.py fills it in)
const SHELL = [...PAGES, './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(Promise.all([caches.open(APP).then(c => Promise.all([   // the pages: asked of the server (a copy the browser kept could be the page before this version's data), not saved yet
    Promise.all(PAGES.map(p => fetch(p, {cache: 'no-cache'}))), c.addAll(SHELL.slice(PAGES.length))]).then(r => r[0])), caches.open(DATA).then(async c => {
    const have = new Set((await c.keys()).map(r => new URL(r.url).pathname.split('/').pop()));
    await c.addAll(DATA_FILES.filter(f => !have.has(f.split('/').pop())));   // only the files this version added
  })]).then(async ([got]) => {
    // the pages name exactly this version's data files, or nothing is saved (caught mid-publish: the next check installs it)
    const named = new Set((await Promise.all(got.map(r => r.clone().text()))).flatMap(dataOf));
    if (got.some(r => !r.ok) || named.size !== DATA_FILES.length || !DATA_FILES.every(f => named.has(f.split('/').pop()))) throw new Error('page and data of different versions');
    const c = await caches.open(APP);
    await Promise.all(PAGES.map((p, i) => c.put(p, got[i])));
  }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    if ((await caches.keys()).includes(AUDIO_OLD)) {
      const from = await caches.open(AUDIO_OLD), to = await caches.open(AUDIO);
      for (const req of await from.keys()) { const res = await from.match(req); if (res) await to.put(req, res); }
    }
    for (const k of await caches.keys()) if (k.startsWith('kyokutan-') && ![APP, AUDIO, FONTS, LIB, DATA].includes(k)) await caches.delete(k);
    const keep = new Set(DATA_FILES.map(f => f.split('/').pop())), dc = await caches.open(DATA);
    for (const r of await dc.keys()) if (!keep.has(new URL(r.url).pathname.split('/').pop())) await dc.delete(r);
    await self.clients.claim();
  })());
});

async function cacheFirst(req, name) {
  const c = await caches.open(name);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) c.put(req, res.clone());
  return res;
}

/* the data files (d/) a page names (build.py's <script src="d/…"> tags), and whether they are all saved */
const dataOf = html => [/<script src="(?:\.\.\/)?d\/([^"]+)"/g, /"(?:\.\.\/)?d\/((?:gram_g\d+|eis_\w+)\.\w+\.js)"/g].flatMap(r => [...html.matchAll(r)].map(m => m[1]));   // the second: 文法's units and 英作's parts, read when needed (GRAM_B, EIS_B)
async function hasData(res) {
  const have = new Set((await (await caches.open(DATA)).keys()).map(r => new URL(r.url).pathname.split('/').pop()));
  return dataOf(await res.clone().text()).every(f => have.has(f));
}
const ownPage = url => { const p = new URL(url).pathname.replace(/index\.html$/, ''); return PAGES.some(q => new URL(q, self.registration.scope).pathname === p); };

/* the page from the network, saved for next time; the event stays alive until it is saved even if the cache answered first.
   Not PAGES: saved here, a new app page would sit beside the old version's data until every new file had come (a deck
   gone from the app when offline); install saves them, once this version's data are all in */
function fetchPage(e) {
  let saved;
  const net = fetch(e.request, {cache: 'no-cache'}).then(res => {   // revalidate, so a new version is never held back by the HTTP cache
    if (res.ok && !ownPage(e.request.url)) { const copy = res.clone(); saved = caches.open(APP).then(c => c.put(e.request, copy)); }
    return res;
  });
  e.waitUntil(net.then(() => saved, () => {}).catch(() => {}));
  return net;
}

async function networkFirst(req, net) {
  const c = await caches.open(APP);
  // the saved copy of this page (with or without its ?query), else the saved page it belongs under (the app for /app/…, else the home)
  const path = new URL(req.url).pathname, base = PAGES.map(p => new URL(p, self.registration.scope).pathname).filter(p => path.startsWith(p)).sort((a, b) => b.length - a.length)[0];
  const hit = (await c.match(req)) || (await c.match(req, {ignoreSearch: true})) || (base && (await c.match(base))) || (await c.match('./')) || (await c.match('./index.html'));
  if (!hit) return net.catch(() => Response.error());
  const late = new Promise(r => setTimeout(r, PAGE_WAIT, null));
  try {
    const res = await Promise.race([ownPage(req.url) ? net.then(async r => !r.ok || await hasData(r) || !await hasData(hit) ? r : null) : net, late]);
    return res || hit;                               // the network's answer, even a 404; no answer within 3 s, or an app page ahead of its data: the saved page
  } catch (err) {
    return hit;
  }
}

async function staleWhileRevalidate(req) {
  const c = await caches.open(FONTS);
  const hit = await c.match(req);
  const update = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
  return hit || update;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') return e.respondWith(staleWhileRevalidate(req));
  if (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) return e.respondWith(cacheFirst(req, LIB));
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate' || url.pathname.endsWith('/index.html')) return e.respondWith(networkFirst(req, fetchPage(e)));
  if (url.pathname.includes('/audio/')) return e.respondWith(cacheFirst(req, AUDIO));
  if (url.pathname.includes('/d/')) return e.respondWith(cacheFirst(req, DATA));
  e.respondWith(cacheFirst(req, APP));
});
