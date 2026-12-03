// 📶 JJ 갤러리 오프라인 도우미 (서비스 워커) — 와이파이·5G가 없어도 앱이 열리게
//  · 설치할 때: 모든 화면·게임·글씨체·썸네일·3D 도구(three.js)를 미리 저장해 둬요
//  · 화면(html)·데이터(json·js): 인터넷 먼저(3.5초 기다림) → 안 되거나 느리면 저장해 둔 것
//  · 그림·썸네일·글씨체·라이브러리: 저장해 둔 것 먼저 (뒤에서 새로 받아 두기)
//  · 다른 저장소 게임(아트플라이트·끝말잇기·타이쿤·운전·컬러머지·음악·말씀카드)은
//    각 저장소의 sw.js 가 따로 저장해요 (갤러리가 처음 열릴 때 함께 등록)
const V = 'agjj-v8', IMG = 'agjj-img-v2', LIB = 'agjj-lib-v1', MAX_IMG = 700;
const CORE = ['./', 'index.html', 'paint-icon.js', 'luckyball.js', 'firebase-config.js',
  'puzzle.html', 'cube.html', 'balance.html', 'nunchi.html', 'hidden.html', 'study.html', 'catch.html', 'squishy.html',
  'malang.html', 'tama.html', 'yut.html', 'game.html', 'throw.html', 'exhibit.html', 'emoticon.html',
  'thumbs/index.json', 'thumbs/mosaic.webp', 'yut-board.webp', 'files.json', 'catalog.json', 'exhibitions.json', 'verses.json',
  'culture/exhibits.json', 'data/learn.json', 'jj.woff', 'jj2.woff', 'hanna1.woff', 'hanna2.woff', 'circuit.woff'];
// 다른 곳(CDN)에서 받아 쓰는 도구들: 한 번 저장하면 인터넷 없이도 써요
const LIBS = ['https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',
  'https://unpkg.com/three@0.160.0/build/three.module.js',
  'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js'];
const LIB_HOSTS = /(^|\.)(cdnjs\.cloudflare\.com|unpkg\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.tailwindcss\.com)$/;
// 바뀌면 바로 보여야 하는 데이터(작품 목록·설명·전시·말씀): 인터넷 먼저, 안 되면 저장본
const DATA_HOSTS = /(^|\.)(raw\.githubusercontent\.com|data\.jsdelivr\.com|api\.github\.com)$/;

const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));
const keyOf = (u) => { const x = new URL(u); x.search = ''; x.hash = ''; return x.href; };   // ?v=… 은 빼고 저장

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(V);
    await Promise.all(CORE.map(u => fetch(u, { cache: 'reload' }).then(r => r.ok && c.put(keyOf(new URL(u, self.registration.scope).href), r)).catch(() => {})));
    const l = await caches.open(LIB);
    await Promise.all(LIBS.map(u => l.match(u).then(h => h || fetch(u, { mode: 'cors' }).then(r => r.ok && l.put(u, r))).catch(() => {})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keep = [V, IMG, LIB];
    const ks = await caches.keys();
    // 다른 저장소의 저장 상자(agjj-ext-…)는 지우지 않아요
    await Promise.all(ks.filter(k => k.startsWith('agjj-') && !k.startsWith('agjj-ext-') && !keep.includes(k)).map(k => caches.delete(k)));
    await self.clients.claim();
    warmThumbs();   // 썸네일은 뒤에서 천천히 전부 저장
  })());
});
// 모든 그림 썸네일(작은 것·중간 것)을 미리 저장 → 인터넷 없이도 갤러리·게임 그림이 보여요
async function warmThumbs() {
  try {
    const r = await fetch('thumbs/index.json', { cache: 'no-cache' }); const j = await r.json();
    const c = await caches.open(IMG);
    const list = [];
    (j.works || []).forEach(w => { list.push(`thumbs/${w.id}.webp`, `thumbs/m/${w.id}.webp`); });
    for (let i = 0; i < list.length; i += 6) {
      await Promise.all(list.slice(i, i + 6).map(async u => {
        const abs = new URL(u, self.registration.scope).href;
        if (await c.match(abs)) return;
        try { const res = await fetch(abs); if (res.ok) await c.put(abs, res); } catch (e) {}
      }));
    }
  } catch (e) {}
}
self.addEventListener('message', e => { if (e.data === 'warm') warmThumbs(); });

async function trim() { const c = await caches.open(IMG), ks = await c.keys(); for (let i = 0; i < ks.length - MAX_IMG; i++) await c.delete(ks[i]); }

// 인터넷 먼저 (느리면 저장본) — 받으면 저장
async function netFirst(req, cacheName, ms) {
  const k = keyOf(req.url);
  try {
    const res = await Promise.race([fetch(req), timeout(ms)]);
    if (res && (res.ok || res.type === 'opaque')) { const cp = res.clone(); caches.open(cacheName).then(c => c.put(k, cp)); }
    if (res && res.ok) return res;
    const hit = await caches.match(k); return hit || res;
  } catch (err) {
    const hit = await caches.match(k);
    if (hit) return hit;
    if (req.mode === 'navigate') { const idx = await caches.match(keyOf(new URL('index.html', self.registration.scope).href)); if (idx) return idx; }
    return new Response('', { status: 504, statusText: 'offline' });
  }
}
// 저장본 먼저 (없으면 받아서 저장)
async function cacheFirst(req, cacheName, trimAfter) {
  const k = req.url;
  const hit = await caches.match(k) || await caches.match(keyOf(k));
  const net = fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) { const cp = res.clone(); caches.open(cacheName).then(c => { c.put(k, cp); if (trimAfter) trim(); }); } return res; }).catch(() => hit);
  return hit || net;
}

self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  // 로그인·서버 저장(파이어베이스)은 저장하지 않아요. 단, 파이어베이스 프로그램 파일(js)은 저장
  if (/firestore|identitytoolkit|securetoken|googleapis\.com$/.test(u.hostname) && !/fonts\.googleapis\.com$/.test(u.hostname)) return;
  if (u.hostname === 'www.gstatic.com' && u.pathname.startsWith('/firebasejs/')) { e.respondWith(cacheFirst(r, LIB)); return; }
  if (LIB_HOSTS.test(u.hostname)) { e.respondWith(cacheFirst(r, LIB)); return; }
  const isImg = /\.(webp|jpe?g|png|gif|svg|woff2?|ttf|otf|mp3|wav|ogg)$/i.test(u.pathname);
  if (isImg && (u.origin === location.origin || DATA_HOSTS.test(u.hostname))) { e.respondWith(cacheFirst(r, IMG, true)); return; }
  if (DATA_HOSTS.test(u.hostname)) { e.respondWith(netFirst(r, V, 4000)); return; }
  if (u.origin === location.origin) { e.respondWith(netFirst(r, V, 3500)); return; }
});
