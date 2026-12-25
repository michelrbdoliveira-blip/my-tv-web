'use strict';
/* MY TV web (iPhone) — mesma fonte aprovada dos apps; usuário e senha
   são digitados por ele e ficam só neste aparelho (localStorage).
   Nenhuma credencial embutida nesta página pública. */
const WEB_VERSION = 'v7';
const FONTE_HOSTS = ['https://gt21.eu', 'http://gt21.eu'];
const $ = (s, r) => (r || document).querySelector(s);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => String(s == null ? '' : s).normalize('NFD')
  .replace(/[̀-ͯ]/g, '').toLowerCase().trim();

function showVersionChip() {
  let el = document.getElementById('webversion');
  if (!el) { el = document.createElement('div'); el.id = 'webversion'; document.body.appendChild(el); }
  el.textContent = 'MY TV web ' + WEB_VERSION;
  el.setAttribute('style', 'position:fixed;top:calc(env(safe-area-inset-top) + 6px);right:10px;z-index:9998;' +
    'background:rgba(32,8,64,.82);color:#e6d9ff;border:1px solid rgba(220,190,255,.55);border-radius:999px;' +
    'padding:3px 10px;font:700 12px Nunito,sans-serif;pointer-events:none');
}
/* Atualização forçada: confere version.json sem cache ao abrir/voltar;
   versão maior limpa casca+SW e recarrega já na nova (login fica). */
async function checkForUpdate() {
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const v = String((await r.json()).version || '');
    const num = (x) => parseInt(String(x).replace(/\D/g, ''), 10) || 0;
    if (num(v) <= num(WEB_VERSION)) return;
    if (sessionStorage.getItem('mytv_upd') === v) return;
    sessionStorage.setItem('mytv_upd', v);
    if ('caches' in window) { const ks = await caches.keys(); await Promise.all(ks.map((k) => caches.delete(k))); }
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((reg) => reg.unregister()));
    }
    location.replace(location.pathname + '?v=' + encodeURIComponent(v) + '&t=' + Date.now());
  } catch (e) {}
}
const store = {
  get(k, d) { try { const v = localStorage.getItem('mytv_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('mytv_' + k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem('mytv_' + k); } catch (e) {} }
};

let creds = store.get('creds', null); // {user, pass} só neste aparelho
let base = store.get('base', FONTE_HOSTS[0]);
let prefs = Object.assign({
  appLang: 'pt', audioPref: 'pt', subtitlePref: 'off',
  subtitleFont: 'padrao', subtitleSize: 'medio', startup: 'ultimo'
}, store.get('prefs', {}));
let favorites = store.get('favorites', []);       // só canais: stream_id
let lastChannel = store.get('lastChannel', null); // {stream_id,name,cat_id}
let continueList = store.get('continue', []);     // até 40
let pinStored = store.get('pin', null);           // {salt,hash} ou null = padrão
const unlocked = { filmes: false, series: false };

const I18N = {
  pt: { hello: 'Olá, Usuário', live: 'TV AO VIVO', channels: 'Canais', movies: 'FILMES', series: 'SÉRIES',
    user: 'Usuário', pass: 'Senha', enter: 'ENTRAR', checking: 'Conferindo usuário e senha...',
    badLogin: 'Usuário ou senha não conferem.', noNet: 'Não consegui falar com a fonte. Confira a internet e tente de novo.',
    searchM: 'Pesquisar filmes', searchS: 'Pesquisar séries', favorites: 'FAVORITOS', guide: 'GUIA DE HORÁRIOS',
    cont: 'Continuar assistindo', forYou: 'Para você', loading: 'Carregando...', empty: 'Nada por aqui ainda.',
    noGuide: 'Sem guia neste canal', now: 'Agora', next: 'A seguir', prefs: 'Preferências',
    appLang: 'Idioma do app', audioPref: 'Áudio preferido', subPref: 'Legendas',
    subFont: 'Fonte da legenda', subSize: 'Tamanho da legenda', startup: 'Abrir sempre em',
    lastCh: 'Último canal', off: 'Desligadas', changePin: 'Trocar PIN', logout: 'Sair da conta',
    install: 'Adicionar à Tela de Início', season: 'Temporada', episode: 'Episódio',
    protectedCat: 'Categoria protegida', pinTitle: 'Digite o PIN', wrongPin: 'PIN não confere.',
    cancel: 'Cancelar', back: 'Voltar', playErr: 'Não consegui tocar este vídeo.',
    retry: 'Tentar de novo', close: 'Fechar', example: 'Exemplo de legenda',
    fontNames: { padrao: 'Padrão', classica: 'Clássica', forte: 'Forte' },
    sizeNames: { pequeno: 'Pequeno', medio: 'Médio', grande: 'Grande' },
    installHow: 'No Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”. O MY TV abre como app, com o ícone dele.' },
  en: { hello: 'Hello, User', live: 'LIVE TV', channels: 'Channels', movies: 'MOVIES', series: 'SERIES',
    user: 'Username', pass: 'Password', enter: 'SIGN IN', checking: 'Checking username and password...',
    badLogin: 'Username or password does not match.', noNet: 'Could not reach the source. Check your connection and try again.',
    searchM: 'Search movies', searchS: 'Search series', favorites: 'FAVORITES', guide: 'TV GUIDE',
    cont: 'Continue watching', forYou: 'For you', loading: 'Loading...', empty: 'Nothing here yet.',
    noGuide: 'No guide for this channel', now: 'Now', next: 'Up next', prefs: 'Preferences',
    appLang: 'App language', audioPref: 'Preferred audio', subPref: 'Subtitles',
    subFont: 'Subtitle font', subSize: 'Subtitle size', startup: 'Always open in',
    lastCh: 'Last channel', off: 'Off', changePin: 'Change PIN', logout: 'Sign out',
    install: 'Add to Home Screen', season: 'Season', episode: 'Episode',
    protectedCat: 'Protected category', pinTitle: 'Enter PIN', wrongPin: 'Wrong PIN.',
    cancel: 'Cancel', back: 'Back', playErr: 'Could not play this video.',
    retry: 'Try again', close: 'Close', example: 'Subtitle example',
    fontNames: { padrao: 'Standard', classica: 'Classic', forte: 'Strong' },
    sizeNames: { pequeno: 'Small', medio: 'Medium', grande: 'Large' },
    installHow: 'In Safari, tap Share, then “Add to Home Screen”. MY TV opens like an app, with its own icon.' },
  es: { hello: 'Hola, Usuario', live: 'TV EN VIVO', channels: 'Canales', movies: 'PELÍCULAS', series: 'SERIES',
    user: 'Usuario', pass: 'Contraseña', enter: 'ENTRAR', checking: 'Comprobando usuario y contraseña...',
    badLogin: 'El usuario o la contraseña no coinciden.', noNet: 'No pude hablar con la fuente. Revisa internet e inténtalo de nuevo.',
    searchM: 'Buscar películas', searchS: 'Buscar series', favorites: 'FAVORITOS', guide: 'GUÍA DE HORARIOS',
    cont: 'Seguir viendo', forYou: 'Para ti', loading: 'Cargando...', empty: 'Nada por aquí todavía.',
    noGuide: 'Sin guía en este canal', now: 'Ahora', next: 'A continuación', prefs: 'Preferencias',
    appLang: 'Idioma de la app', audioPref: 'Audio preferido', subPref: 'Subtítulos',
    subFont: 'Fuente del subtítulo', subSize: 'Tamaño del subtítulo', startup: 'Abrir siempre en',
    lastCh: 'Último canal', off: 'Apagados', changePin: 'Cambiar PIN', logout: 'Salir de la cuenta',
    install: 'Añadir a la pantalla de inicio', season: 'Temporada', episode: 'Episodio',
    protectedCat: 'Categoría protegida', pinTitle: 'Escribe el PIN', wrongPin: 'PIN incorrecto.',
    cancel: 'Cancelar', back: 'Volver', playErr: 'No pude reproducir este vídeo.',
    retry: 'Intentar de nuevo', close: 'Cerrar', example: 'Ejemplo de subtítulo',
    fontNames: { padrao: 'Estándar', classica: 'Clásica', forte: 'Fuerte' },
    sizeNames: { pequeno: 'Pequeño', medio: 'Mediano', grande: 'Grande' },
    installHow: 'En Safari, toca Compartir y luego “Añadir a la pantalla de inicio”. MY TV se abre como app, con su icono.' }
};
const t = (k) => (I18N[prefs.appLang] || I18N.pt)[k] || I18N.pt[k] || k;
const LANGS = [['pt', 'Português'], ['en', 'English'], ['es', 'Español'], ['fr', 'Français'],
  ['de', 'Deutsch'], ['it', 'Italiano'], ['ja', '日本語'], ['ko', '한국어']];
const langName = (c) => (LANGS.find((l) => l[0] === c) || [c, c])[1];

/* ---------- conteúdo adulto: canais fora; filmes/séries com PIN ---------- */
function normAdult(s) {
  return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9+]+/g, ' ').replace(/ +/g, ' ').trim();
}
const ADULT_PRE = ['adult', 'erot', 'porn'];
const ADULT_WORDS = ['xxx', 'onlyfans', 'playboy', 'penthouse', 'hustler', 'prive'];
const ADULT_CAT = ADULT_WORDS.concat(['hot', 'venus', 'sexy', 'sex', 'sexo', 'sexual', 'sensual', 'nude', 'nudez']);
const VOD_WORDS = ['adulto', 'adultos', 'adulta', 'adultas', 'adult', 'adults', 'xxx', 'erotico',
  'erotica', 'eroticos', 'eroticas', 'erotic', 'sexo', 'sexual', 'sexy', 'sensual', 'prive',
  'onlyfans', 'playboy', 'penthouse', 'hustler'];
function adultName(name, isCat, vod) {
  const s = normAdult(name);
  if (!s) return false;
  if (/(?<!\d)\+\s*18(?!\d)/.test(s) || /(?<!\d)18\s*\+(?!\d)/.test(s)) return true;
  if (/\b18\s+anos\b/.test(s) || /\bmaiores\s+(de\s+)?18\b/.test(s)) return true;
  const words = vod ? (isCat ? VOD_WORDS.concat(['hot', 'venus', 'porno']) : VOD_WORDS)
    : (isCat ? ADULT_CAT : ADULT_WORDS);
  for (const tok of s.split(' ')) {
    if (!tok) continue;
    for (const pre of ADULT_PRE) if (tok.startsWith(pre)) return true;
    if (words.includes(tok)) return true;
  }
  return false;
}
const isAdultLiveCat = (n) => adultName(n, true, false);
const isAdultLiveItem = (it) => isAdultLiveCat(it.cat || '') || adultName(it.name, false, false);
const isAdultVodCat = (n) => adultName(n, true, true);
const isAdultVodItem = (it) => isAdultVodCat(it.cat || '') || adultName(it.name, false, true);

async function sha256(txt) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function verifyPin(pin) {
  if (!/^\d{4}$/.test(pin)) return false;
  if (!pinStored) return pin === '0000';
  return (await sha256(pinStored.salt + ':' + pin)) === pinStored.hash;
}
async function savePin(pin) {
  const salt = [...crypto.getRandomValues(new Uint8Array(12))]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
  pinStored = { salt, hash: await sha256(salt + ':' + pin) };
  store.set('pin', pinStored);
}

/* ---------- rede / API Xtream ---------- */
async function apiFetch(host, user, pass, action, extra) {
  const url = host + '/player_api.php?username=' + encodeURIComponent(user) +
    '&password=' + encodeURIComponent(pass) +
    (action ? '&action=' + action : '') + (extra || '');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(url, { signal: ctl.signal, credentials: 'omit' });
    if (!r.ok) throw new Error('http ' + r.status);
    const j = await r.json();
    if (typeof noteServerInfo === 'function') noteServerInfo(j);
    return j;
  } finally { clearTimeout(timer); }
}
async function api(action, extra) {
  try { return await apiFetch(base, creds.user, creds.pass, action, extra); }
  catch (e) {
    const other = FONTE_HOSTS.find((h) => h !== base);
    const r = await apiFetch(other, creds.user, creds.pass, action, extra);
    base = other; store.set('base', base);
    return r;
  }
}
/* Vídeo sempre em HTTPS: a página é HTTPS e o Safari bloqueia vídeo HTTP
   (conteúdo misto) — era uma das causas de "não toca". Se um dia houver
   uma reserva HTTPS própria (proxy-worker.js), o endereço dela fica só
   neste aparelho e o login nunca vai no link público nem no código. */
let proxyBase = store.get('proxyBase', '');
/* O painel anuncia em server_info o host e as portas do stream. A versão
   anterior só guardava isso se a porta HTTPS fosse diferente de 443 e
   nunca relia o server_info de quem já estava logado — se o stream mora
   em outro host, o iPhone tentava só gt21.eu e morria no redirect.
   Guardamos só host/portas (nunca credencial a mais) e tentamos cada
   endereço HTTPS anunciado, um de cada vez. */
let streamHosts = store.get('streamHosts', []);
const legacyStreamHost = store.get('streamHost', '');
if (legacyStreamHost && !streamHosts.includes(legacyStreamHost)) {
  streamHosts = [legacyStreamHost].concat(streamHosts);
}
let serverInfoAt = store.get('serverInfoAt', 0);
const validStreamHost = (host) => {
  if (!host || host.length > 253) return false;
  if (/^(localhost|.*\.local)$/i.test(host)) return false;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    const p = host.split('.').map(Number);
    if (p.some((n) => n > 255)) return false;
    // nunca mandar o login para endereço privado/local anunciado
    if (p[0] === 10 || p[0] === 127 || p[0] === 0 ||
        (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
        (p[0] === 192 && p[1] === 168) ||
        (p[0] === 169 && p[1] === 254)) return false;
    return true;
  }
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i.test(host);
};
function noteServerInfo(r) {
  const si = r && r.server_info;
  if (!si) return;
  const host = String(si.url || '').replace(/^https?:\/\//, '')
    .split('/')[0].split(':')[0].trim().toLowerCase();
  if (!validStreamHost(host)) return;
  const httpsPort = String(si.https_port || '');
  const port = String(si.port || '');
  const found = [];
  if (/^\d+$/.test(httpsPort)) {
    found.push('https://' + host + (httpsPort === '443' ? '' : ':' + httpsPort));
  }
  found.push('https://' + host);
  // alguns painéis servem TLS na mesma porta customizada do stream
  if (/^\d+$/.test(port) && port !== '80' && port !== '443') {
    found.push('https://' + host + ':' + port);
  }
  const merged = [...new Set(found.concat(streamHosts))].slice(0, 5);
  if (JSON.stringify(merged) !== JSON.stringify(streamHosts)) {
    streamHosts = merged;
    store.set('streamHosts', streamHosts);
  }
  serverInfoAt = Date.now();
  store.set('serverInfoAt', serverInfoAt);
}
let serverInfoPromise = null;
function refreshServerInfo(force) {
  if (!creds) return Promise.resolve();
  if (!force && streamHosts.length && Date.now() - serverInfoAt < 6 * 3600000) {
    return Promise.resolve();
  }
  if (!serverInfoPromise) {
    serverInfoPromise = api('')
      .catch(() => null)
      .finally(() => { serverInfoPromise = null; });
  }
  return serverInfoPromise;
}
/* v7 (foto 2026-12-25: "fonte recusou a playlist (405)"): o caminho
   aprovado no Android/PC é HTTP no host da fonte com User-Agent VLC.
   No navegador a página é HTTPS, então o stream precisa de um endereço
   HTTPS que o painel realmente sirva — gt21.eu em HTTPS responde 405
   ao /live (é a frente da API, não do stream). Ordem nova: endereço
   anunciado pelo painel (server_info) primeiro, variantes de caminho
   que painéis Xtream aceitam (/live/u/p/id.m3u8, /u/p/id.m3u8 e sem
   extensão), rota que já tocou lembrada no aparelho e, se tudo falhar,
   descoberta pela playlist que o próprio painel gera (get.php). */
let streamTemplate = store.get('streamTemplate', null); // {origin,style} sem credencial
const directStreamUrl = (kind, id, ext, host, style) =>
  (host || 'https://gt21.eu') +
  (style === 'rewrite' && kind === 'live'
    ? '/' + encodeURIComponent(creds.user) + '/' + encodeURIComponent(creds.pass)
    : '/' + kind + '/' + encodeURIComponent(creds.user) + '/' +
      encodeURIComponent(creds.pass)) +
  '/' + id + (ext ? '.' + ext : '');
const viaProxy = (direct) => proxyBase
  ? proxyBase.replace(/\/+$/, '') + '/?u=' + encodeURIComponent(direct)
  : direct;
const streamUrl = (kind, id, ext, altHost) =>
  viaProxy(directStreamUrl(kind, id, ext, altHost));
function rememberRoute(url, kind) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || (proxyBase && url.startsWith(proxyBase))) return;
    const style = u.pathname.startsWith('/live/') || u.pathname.startsWith('/movie/') ||
      u.pathname.startsWith('/series/') ? 'padrao' : 'rewrite';
    store.set('streamRoute', { host: u.origin, style, kind });
  } catch (e) {}
}
/* Endereços a tentar, sem repetir: reserva própria primeiro (buscando o
   caminho HTTP aprovado, com o User-Agent dos apps), depois a rota que
   já tocou, o host anunciado pelo painel e as variantes de caminho. */
function streamCandidates(kind, id, ext, noExtToo) {
  const hosts = [...new Set(streamHosts.concat(['https://gt21.eu']))].slice(0, 4);
  const out = [];
  if (proxyBase) {
    const tplHost = (streamTemplate && (streamTemplate.httpOrigin ||
      (streamTemplate.origin || '').replace(/^https:/, 'http:'))) || 'http://gt21.eu';
    out.push(viaProxy(directStreamUrl(kind, id, ext, tplHost,
      streamTemplate && streamTemplate.style)));
  }
  const route = store.get('streamRoute', null);
  if (route && route.kind === kind && /^https:\/\//.test(route.host || '')) {
    out.push(directStreamUrl(kind, id, ext, route.host, route.style));
  }
  if (streamTemplate && streamTemplate.origin) {
    out.push(directStreamUrl(kind, id, ext, streamTemplate.origin, streamTemplate.style));
  }
  hosts.forEach((h) => out.push(directStreamUrl(kind, id, ext, h)));
  if (kind === 'live') {
    hosts.slice(0, 2).forEach((h) => out.push(directStreamUrl(kind, id, ext, h, 'rewrite')));
    if (noExtToo) {
      hosts.slice(0, 2).forEach((h) => out.push(directStreamUrl(kind, id, '', h)));
      out.push(directStreamUrl(kind, id, '', hosts[0], 'rewrite'));
    }
  }
  return [...new Set(out)].slice(0, 10);
}
/* Descoberta pelo painel: get.php gera a playlist com o endereço real
   do stream (host/porta/caminho que a fonte usa). Lê em fluxo até achar
   a linha deste canal, guarda só o molde (host+estilo, sem credencial)
   e devolve candidatos HTTPS desse molde. Não abre conexão de vídeo. */
async function discoverStreamTemplate(id) {
  const bases = [...new Set(['https://gt21.eu'].concat(streamHosts))].slice(0, 3);
  const needle = new RegExp('/' + String(id).replace(/[^0-9]/g, '') + '(\\.|\\?|$)');
  for (const host of bases) {
    try {
      const url = host + '/get.php?username=' + encodeURIComponent(creds.user) +
        '&password=' + encodeURIComponent(creds.pass) +
        '&type=m3u_plus&output=m3u8';
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 12000);
      let text = '';
      try {
        const r = await fetch(url, { method: 'GET', credentials: 'omit',
          cache: 'no-store', referrerPolicy: 'no-referrer', signal: ctl.signal });
        if (!r.ok) continue;
        if (r.body && r.body.getReader) {
          const reader = r.body.getReader();
          const dec = new TextDecoder();
          let read = 0;
          while (read < 8000000) {
            const { done, value } = await reader.read();
            if (done) break;
            read += value.length;
            text += dec.decode(value, { stream: true });
            if (needle.test(text)) { try { await reader.cancel(); } catch (e) {} break; }
            if (text.length > 200000) text = text.slice(-100000);
          }
        } else {
          text = (await r.text()).slice(0, 8000000);
        }
      } finally { clearTimeout(timer); }
      const line = text.split(/\r?\n/).map((x) => x.trim())
        .find((x) => /^https?:\/\//.test(x) && needle.test(x));
      if (!line) continue;
      const u = new URL(line);
      if (!validStreamHost(u.hostname)) continue;
      const style = u.pathname.startsWith('/live/') ? 'padrao' : 'rewrite';
      const httpsOrigin = 'https://' + u.hostname +
        (u.port && u.port !== '80' && u.port !== '443' ? ':' + u.port : '');
      streamTemplate = { origin: httpsOrigin, style,
        httpOrigin: u.protocol + '//' + u.host };
      store.set('streamTemplate', streamTemplate);
      const out = [directStreamUrl('live', id, 'm3u8', httpsOrigin, style)];
      if (u.port && u.port !== '80' && u.port !== '443') {
        out.push(directStreamUrl('live', id, 'm3u8', 'https://' + u.hostname, style));
      }
      if (proxyBase) {
        out.unshift(viaProxy(directStreamUrl('live', id, 'm3u8',
          u.protocol + '//' + u.host, style)));
      }
      return [...new Set(out)];
    } catch (e) { /* tenta o próximo endereço */ }
  }
  return [];
}

const cache = { liveCats: null, liveByCat: {}, vodCats: {}, vodByCat: {}, vodAll: {}, epg: {} };

async function liveCategories() {
  if (cache.liveCats) return cache.liveCats;
  const r = await api('get_live_categories');
  cache.liveCats = (Array.isArray(r) ? r : [])
    .map((c) => ({ id: String(c.category_id), name: c.category_name || '' }))
    .filter((c) => !isAdultLiveCat(c.name));
  return cache.liveCats;
}
async function liveChannels(catId) {
  if (cache.liveByCat[catId]) return cache.liveByCat[catId];
  const cats = await liveCategories();
  const cat = cats.find((c) => c.id === String(catId));
  const r = await api('get_live_streams', '&category_id=' + encodeURIComponent(catId));
  const list = (Array.isArray(r) ? r : []).map((s) => ({
    stream_id: s.stream_id, name: s.name || '', cat_id: String(s.category_id),
    cat: cat ? cat.name : '', epg_id: s.epg_channel_id || '', num: s.num || ''
  })).filter((s) => !isAdultLiveItem(s));
  cache.liveByCat[catId] = list;
  return list;
}
async function allLiveChannels() {
  const cats = await liveCategories();
  const out = [];
  for (const c of cats) out.push(...await liveChannels(c.id));
  return out;
}
async function vodCategories(kind) {
  if (cache.vodCats[kind]) return cache.vodCats[kind];
  const r = await api(kind === 'filmes' ? 'get_vod_categories' : 'get_series_categories');
  cache.vodCats[kind] = (Array.isArray(r) ? r : [])
    .map((c) => ({ id: String(c.category_id), name: c.category_name || '' }));
  return cache.vodCats[kind];
}
function vodItem(kind, s, catName) {
  return {
    kind, stream_id: s.stream_id != null ? s.stream_id : s.series_id,
    name: s.name || '', cat_id: String(s.category_id), cat: catName || '',
    cover: s.stream_icon || s.cover || '', ext: s.container_extension || 'mp4',
    plot: s.plot || '', year: s.releaseDate || s.year || '', rating: s.rating || ''
  };
}
async function vodItems(kind, catId) {
  const key = kind + ':' + catId;
  if (cache.vodByCat[key]) return cache.vodByCat[key];
  const cats = await vodCategories(kind);
  const cat = cats.find((c) => c.id === String(catId));
  const r = await api(kind === 'filmes' ? 'get_vod_streams' : 'get_series',
    '&category_id=' + encodeURIComponent(catId));
  const list = (Array.isArray(r) ? r : []).map((s) => vodItem(kind, s, cat ? cat.name : ''));
  cache.vodByCat[key] = list;
  return list;
}
async function vodAll(kind) {
  if (cache.vodAll[kind]) return cache.vodAll[kind];
  const cats = await vodCategories(kind);
  const catName = {};
  cats.forEach((c) => { catName[c.id] = c.name; });
  let list = [];
  try {
    const r = await api(kind === 'filmes' ? 'get_vod_streams' : 'get_series');
    if (Array.isArray(r) && r.length) list = r.map((s) => vodItem(kind, s, catName[String(s.category_id)] || ''));
  } catch (e) { /* junta por categoria abaixo */ }
  if (!list.length) {
    for (const c of cats) list.push(...await vodItems(kind, c.id));
  }
  cache.vodAll[kind] = list;
  return list;
}
function b64decode(s) {
  try { return decodeURIComponent(escape(atob(s))); } catch (e) { try { return atob(s); } catch (e2) { return s; } }
}
async function shortEpg(streamId) {
  if (cache.epg[streamId]) return cache.epg[streamId];
  let progs = [];
  try {
    const r = await api('get_short_epg', '&stream_id=' + encodeURIComponent(streamId) + '&limit=12');
    const list = (r && r.epg_listings) || [];
    progs = list.map((p) => ({
      title: b64decode(p.title || ''),
      start: Number(p.start_timestamp) * 1000,
      end: Number(p.stop_timestamp) * 1000
    })).filter((p) => p.start && p.end > p.start).sort((a, b) => a.start - b.start);
  } catch (e) { progs = []; }
  cache.epg[streamId] = progs;
  return progs;
}
const nowNext = (progs) => {
  const now = Date.now();
  return {
    now: progs.find((p) => p.start <= now && now < p.end) || null,
    next: progs.find((p) => p.start > now) || null
  };
};
const hhmm = (ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const fmtTime = (s) => {
  if (!isFinite(s) || s < 0) s = 0;
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60);
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(sec).padStart(2, '0');
};

/* ---------- ícones desenhados (SVG) ---------- */
const SVG = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>',
  left: '<svg viewBox="0 0 24 24"><path d="M14.5 5L8 12l6.5 7"/></svg>',
  right: '<svg viewBox="0 0 24 24"><path d="M9.5 5L16 12l-6.5 7"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="4.5" width="4.2" height="15" rx="1.2"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.2"/></svg>',
  audio: '<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z"/><path d="M15.5 9a4.4 4.4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/></svg>',
  subs: '<svg viewBox="0 0 24 24"><rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M6.5 12h5M13.5 12h4M6.5 15.5h8"/></svg>',
  full: '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  guide: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 5v15"/></svg>',
  list: '<svg viewBox="0 0 24 24"><path d="M8.5 6.5h12M8.5 12h12M8.5 17.5h12"/><circle cx="4.5" cy="6.5" r="1.3"/><circle cx="4.5" cy="12" r="1.3"/><circle cx="4.5" cy="17.5" r="1.3"/></svg>'
};

let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}
function modal(html) { $('#modal').innerHTML = '<div class="modalwrap">' + html + '</div>'; }
function closeModal() { $('#modal').innerHTML = ''; }

function askPin(title, onOk) {
  let pin = '';
  modal('<div class="modalbox"><h3>' + esc(title || t('pinTitle')) + '</h3>' +
    '<div class="pindots" id="pindots">' + '<i></i>'.repeat(4) + '</div>' +
    '<p class="err" id="pinerr" style="text-align:center"></p>' +
    '<div class="pinpad" id="pinpad">' +
    [1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map((n) =>
      '<button data-n="' + n + '">' + n + '</button>').join('') +
    '</div><div class="rowbtns" style="margin-top:14px">' +
    '<button id="pincancel">' + esc(t('cancel')) + '</button></div></div>');
  const draw = () => {
    [...$('#pindots').children].forEach((d, i) => d.classList.toggle('on', i < pin.length));
  };
  $('#pincancel').onclick = closeModal;
  $('#pinpad').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const n = b.dataset.n;
    if (n === '⌫') pin = pin.slice(0, -1);
    else if (n !== '' && pin.length < 4) pin += n;
    draw();
    if (pin.length === 4) {
      if (await verifyPin(pin)) { closeModal(); onOk(); }
      else { $('#pinerr').textContent = t('wrongPin'); pin = ''; draw(); }
    }
  };
}

/* ---------- abertura (uma vez por abertura do app) ---------- */
function splash(done) {
  const app = $('#app');
  app.innerHTML = '<div id="splash"><video id="splashv" src="assets/abertura.mp4" ' +
    'autoplay muted playsinline></video></div>';
  let finished = false;
  const finish = () => { if (!finished) { finished = true; done(); } };
  const v = $('#splashv');
  v.addEventListener('ended', finish);
  v.addEventListener('error', () => {
    $('#splash').innerHTML = '<div class="fallback"><img src="icon-512.png" alt="">' +
      '<h1>MY TV</h1><p>@minerandus</p></div>';
    setTimeout(finish, 1400);
  });
  $('#splash').addEventListener('click', finish);
  setTimeout(finish, 4500); // teto duro, como nos apps
  const p = v.play(); if (p) p.catch(() => {});
}

/* ---------- login ---------- */
function screenLogin() {
  $('#app').innerHTML =
    '<div class="center"><img class="logo" src="icon-512.png" alt="">' +
    '<div class="brand">MY TV</div><p class="tagline">@minerandus</p>' +
    '<form class="loginbox glass" id="loginform">' +
    '<label>' + esc(t('user')) + '</label>' +
    '<input id="inuser" autocomplete="username" autocapitalize="none" autocorrect="off" required>' +
    '<label>' + esc(t('pass')) + '</label>' +
    '<input id="inpass" type="password" autocomplete="current-password" required>' +
    '<p class="err" id="loginerr"></p>' +
    '<button class="bigbtn" type="submit" id="loginbtn">' + esc(t('enter')) + '</button></form>' +
    installButton() + '</div>';
  bindInstall();
  $('#loginform').onsubmit = async (e) => {
    e.preventDefault();
    const user = $('#inuser').value.trim(), pass = $('#inpass').value;
    const btn = $('#loginbtn'), err = $('#loginerr');
    btn.disabled = true; btn.textContent = t('checking'); err.textContent = '';
    let lastErr = null;
    for (const host of FONTE_HOSTS) {
      try {
        const r = await apiFetch(host, user, pass, '', '');
        if (r && r.user_info && Number(r.user_info.auth) === 1) {
          creds = { user, pass }; base = host;
          store.set('creds', creds); store.set('base', base);
          routeAfterLogin();
          return;
        }
        lastErr = 'auth';
      } catch (e2) { lastErr = e2; }
    }
    btn.disabled = false; btn.textContent = t('enter');
    err.textContent = lastErr === 'auth' ? t('badLogin') : t('noNet');
  };
}

const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches ||
  window.navigator.standalone === true;
function installButton() {
  if (isStandalone()) return '';
  return '<button class="linkbtn" id="installbtn" style="margin-top:22px">' +
    esc(t('install')) + '</button>';
}
function bindInstall() {
  const b = $('#installbtn');
  if (b) b.onclick = () => {
    modal('<div class="modalbox"><h3>' + esc(t('install')) + '</h3><p>' +
      esc(t('installHow')) + '</p><div class="rowbtns">' +
      '<button class="primary" onclick="closeModal()">' + esc(t('close')) +
      '</button></div></div>');
  };
}

/* ---------- início ---------- */
function screenHome() {
  unlocked.filmes = false; unlocked.series = false; // retranca ao voltar
  $('#app').innerHTML =
    '<div class="topbar"><div style="flex:1"><p class="hello">' + esc(t('hello')) + '</p>' +
    '<p class="version">MY TV web ' + WEB_VERSION + '</p></div>' +
    '<button class="iconbtn" id="gearbtn" aria-label="' + esc(t('prefs')) + '">' + SVG.gear + '</button></div>' +
    '<div class="center" style="justify-content:flex-start;padding-top:8px">' +
    '<div class="cards">' +
    card('live', 'assets/icons/icone-tv.png', t('live'), t('channels')) +
    card('filmes', 'assets/icons/icone-filmes.png', t('movies'), '') +
    card('series', 'assets/icons/icone-series.png', t('series'), '') +
    '</div>' +
    '<div class="homefoot"><button class="linkbtn" id="logoutbtn">' + esc(t('logout')) +
    '</button><span class="signature">@minerandus</span></div>' +
    installButton() + '</div>';
  bindInstall();
  $('#gearbtn').onclick = screenPrefs;
  $('#logoutbtn').onclick = () => {
    modal('<div class="modalbox"><h3>' + esc(t('logout')) + '?</h3><div class="rowbtns">' +
      '<button onclick="closeModal()">NÃO</button>' +
      '<button class="primary" id="logoutyes">SIM</button></div></div>');
    $('#logoutyes').onclick = () => {
      creds = null; store.del('creds'); store.del('lastChannel');
      streamHosts = []; serverInfoAt = 0;
      store.del('streamHosts'); store.del('streamHost'); store.del('serverInfoAt');
      store.del('streamRoute'); store.del('streamTemplate');
      Object.keys(cache).forEach((k) => { cache[k] = Array.isArray(cache[k]) ? [] : (typeof cache[k] === 'object' ? {} : null); });
      cache.liveCats = null;
      closeModal(); screenLogin();
    };
  };
  $('#app').querySelectorAll('.card').forEach((c) => {
    c.onclick = () => {
      const k = c.dataset.k;
      if (k === 'live') openLive();
      else screenVod(k);
    };
  });
}
const card = (k, icon, title, sub) =>
  '<button class="card glass" data-k="' + k + '"><img src="' + icon + '" alt="">' +
  '<span><span class="t">' + esc(title) + '</span>' +
  (sub ? '<span class="s" style="display:block">' + esc(sub) + '</span>' : '') +
  '</span></button>';

/* ---------- preferências ---------- */
function screenPrefs() {
  const rows = [
    ['appLang', t('appLang'), [['pt', 'Português'], ['en', 'English'], ['es', 'Español']]],
    ['audioPref', t('audioPref'), LANGS],
    ['subtitlePref', t('subPref'), [['off', t('off')]].concat(LANGS)],
    ['subtitleFont', t('subFont'), ['padrao', 'classica', 'forte'].map((f) => [f, t('fontNames')[f]])],
    ['subtitleSize', t('subSize'), ['pequeno', 'medio', 'grande'].map((f) => [f, t('sizeNames')[f]])],
    ['startup', t('startup'), [['ultimo', t('lastCh')], ['canais', t('channels')],
      ['filmes', t('movies')], ['series', t('series')]]]
  ];
  $('#app').innerHTML =
    '<div class="topbar"><button class="iconbtn" id="backbtn">' + SVG.back + '</button>' +
    '<h2>' + esc(t('prefs')) + '</h2></div>' +
    '<div class="scroll" style="flex:1;padding-top:6px">' +
    rows.map(([key, label, opts]) => {
      const cur = opts.find((o) => o[0] === prefs[key]) || opts[0];
      return '<div class="prefrow glass"><span class="pl">' + esc(label) + '</span>' +
        '<button class="arrowbtn" data-k="' + key + '" data-d="-1">' + SVG.left + '</button>' +
        '<span class="pv" id="pv-' + key + '">' + esc(cur[1]) + '</span>' +
        '<button class="arrowbtn" data-k="' + key + '" data-d="1">' + SVG.right + '</button></div>';
    }).join('') +
    '<div class="subexample ' + prefs.subtitleFont + ' ' + prefs.subtitleSize + '" id="subex">' +
    esc(t('example')) + '</div>' +
    '<div class="prefrow glass"><span class="pl">' + esc(t('changePin')) + '</span>' +
    '<button class="pillbtn" id="pinbtn">' + SVG.lock + ' PIN</button></div>' +
    '<div class="prefrow glass"><span class="pl">Reserva de vídeo</span>' +
    '<input id="proxyin" type="url" inputmode="url" autocapitalize="none" ' +
    'autocorrect="off" placeholder="https://…" value="' + esc(proxyBase) + '" ' +
    'style="flex:1;min-width:0;background:transparent;border:0;color:#fff;' +
    'font:inherit;text-align:right;outline:none">' +
    '<button class="pillbtn" id="proxytest">Testar</button></div>' +
    '<div style="height:30px"></div></div>';
  $('#backbtn').onclick = screenHome;
  $('#app').querySelectorAll('[data-k]').forEach((b) => {
    b.onclick = () => {
      const key = b.dataset.k, d = Number(b.dataset.d);
      const opts = rows.find((r) => r[0] === key)[2];
      let i = opts.findIndex((o) => o[0] === prefs[key]);
      i = (i + d + opts.length) % opts.length;
      prefs[key] = opts[i][0];
      store.set('prefs', prefs);
      if (key === 'appLang') { screenPrefs(); return; }
      $('#pv-' + key).textContent = opts[i][1];
      const ex = $('#subex');
      ex.className = 'subexample ' + prefs.subtitleFont + ' ' + prefs.subtitleSize;
    };
  });
  $('#proxyin').onchange = (e) => {
    const v = e.target.value.trim();
    proxyBase = /^https:\/\//.test(v) ? v : '';
    store.set('proxyBase', proxyBase);
    e.target.value = proxyBase;
    toast(proxyBase ? 'Reserva de vídeo guardada neste aparelho.' : 'Reserva de vídeo desligada.');
  };
  $('#proxytest').onclick = async () => {
    const input = $('#proxyin');
    const v = input.value.trim().replace(/\/+$/, '');
    if (!/^https:\/\//.test(v)) { toast('Cole o endereço HTTPS da reserva.'); return; }
    proxyBase = v; store.set('proxyBase', proxyBase); input.value = proxyBase;
    toast('Testando a reserva...');
    try {
      const r = await fetchTimeout(proxyBase + '/?health=1', 8000);
      toast(r.ok ? 'Reserva de vídeo respondendo ✓' : 'A reserva respondeu ' + r.status + '.');
    } catch (e) {
      toast('Não consegui falar com a reserva.');
    }
  };
  $('#pinbtn').onclick = () => {
    askPin(t('pinTitle'), () => {
      // pede o novo PIN duas vezes
      let first = null;
      const askNew = (title) => {
        let pin = '';
        modal('<div class="modalbox"><h3>' + esc(title) + '</h3>' +
          '<div class="pindots" id="pindots">' + '<i></i>'.repeat(4) + '</div>' +
          '<div class="pinpad" id="pinpad">' +
          [1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map((n) =>
            '<button data-n="' + n + '">' + n + '</button>').join('') +
          '</div><div class="rowbtns" style="margin-top:14px">' +
          '<button id="pincancel">' + esc(t('cancel')) + '</button></div></div>');
        $('#pincancel').onclick = closeModal;
        $('#pinpad').onclick = async (e) => {
          const btn = e.target.closest('button'); if (!btn) return;
          const n = btn.dataset.n;
          if (n === '⌫') pin = pin.slice(0, -1);
          else if (n !== '' && pin.length < 4) pin += n;
          [...$('#pindots').children].forEach((dd, i) => dd.classList.toggle('on', i < pin.length));
          if (pin.length === 4) {
            if (first === null) { first = pin; askNew(t('pinTitle')); }
            else if (pin === first) { await savePin(pin); closeModal(); toast('PIN ✓'); }
            else { first = null; toast(t('wrongPin')); askNew(t('pinTitle')); }
          }
        };
      };
      askNew(t('changePin'));
    });
  };
}

/* ---------- tocador Safari (iPhone) ----------
   HLS nativo do Safari (sem hls.js: iPhone não tem MSE de verdade).
   Causas tratadas: conteúdo misto HTTP em página HTTPS, autoplay com som
   fora do gesto, .ts que o Safari não toca, redirect/segmentos HTTP na
   playlist e formato de filme que o Safari não conhece. */
function tryPlay(video) {
  const p = video.play();
  if (p && p.catch) p.catch((e) => {
    if (e && e.name === 'NotAllowedError' && !video.muted) {
      // autoplay com som barrado: toca mudo e oferece o som num toque
      video.muted = true;
      const p2 = video.play(); if (p2 && p2.catch) p2.catch(() => {});
      showUnmute(video);
    }
  });
}
function showUnmute(video) {
  const stage = video.parentElement; if (!stage || $('#unmutebtn', stage)) return;
  const b = document.createElement('button');
  b.id = 'unmutebtn'; b.className = 'pillbtn unmute';
  b.textContent = 'Ativar som';
  b.onclick = (e) => { e.stopPropagation(); video.muted = false; b.remove(); tryPlay(video); };
  stage.appendChild(b);
}
const upgradeHttp = (u) => {
  try {
    const x = new URL(u);
    if (x.protocol === 'http:' && (!x.port || x.port === '80')) {
      x.protocol = 'https:'; x.port = ''; return x.href;
    }
  } catch (e) {}
  return u;
};
function rewritePlaylist(text, finalUrl) {
  return text.split(/\r?\n/).map((line) => {
    const s = line.trim();
    if (!s) return line;
    if (s.startsWith('#')) {
      return line.replace(/URI="([^"]+)"/g, (m, u) =>
        'URI="' + upgradeHttp(new URL(u, finalUrl).href) + '"');
    }
    return upgradeHttp(new URL(s, finalUrl).href);
  }).join('\n');
}
/* Reserva ao vivo: busca a playlist, sobe os segmentos para HTTPS e toca
   a cópia. Playlist ao vivo em blob não se renova sozinha, então o vigia
   busca de novo quando ela acaba/trava. */
async function fetchTimeout(url, ms) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms || 8000);
  try { return await fetch(url, { method: 'GET', credentials: 'omit',
      cache: 'no-store', referrerPolicy: 'no-referrer', signal: ctl.signal }); }
  finally { clearTimeout(timer); }
}
async function blobPlaylist(url) {
  const r = await fetchTimeout(url, 8000);
  if (!r.ok) throw new Error('http ' + r.status);
  const text = await r.text();
  if (!text.includes('#EXTM3U')) throw new Error('sem playlist');
  const blob = new Blob([rewritePlaylist(text, r.url || url)],
    { type: 'application/vnd.apple.mpegurl' });
  return URL.createObjectURL(blob);
}
async function blobPlaylistAny(urls) {
  let last = null;
  for (const u of urls.slice(0, 5)) {
    try { return await blobPlaylist(u); } catch (e) { last = e; }
  }
  throw last || new Error('sem playlist');
}
/* Diagnóstico limpo na falha (sem login na tela): classifica a origem —
   playlist recusada, segmentos HTTP, busca barrada (misto/CORS/redirect)
   ou playlist boa com codec que o iOS não toca. Chrome no iPhone usa o
   mesmo motor do Safari, então a causa é origem/formato, não o navegador. */
async function probeLive(url) {
  try {
    const r = await fetchTimeout(url, 5000);
    if (!r.ok) return { status: r.status };
    const finalUrl = r.url || url;
    if (finalUrl.startsWith('http://')) {
      return { why: 'A fonte manda o canal para um endereço HTTP e o iPhone barra vídeo HTTP dentro de página HTTPS.' };
    }
    const text = await r.text();
    if (!text.includes('#EXTM3U')) return { why: 'A fonte não entregou a playlist HLS deste canal.' };
    const lines = text.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    const seg = lines.find((x) => !x.startsWith('#'));
    if (seg) {
      const u = new URL(seg, finalUrl);
      if (u.protocol === 'http:') {
        return { why: 'Os pedaços do vídeo vêm em HTTP' +
          (u.port && u.port !== '80' ? ' com porta própria' : '') +
          ' e o iPhone barra em página HTTPS. Só uma reserva HTTPS resolve.' };
      }
    }
    const codecs = (text.match(/CODECS="([^"]+)"/) || [])[1] || '';
    if (/hev1|hvc1/i.test(codecs)) {
      return { why: 'A playlist veio boa, mas o canal está em HEVC, que este iPhone não tocou aqui.' };
    }
    return { why: 'A playlist veio boa em HTTPS; o iPhone recusou o formato/codec deste canal.' };
  } catch (e) {
    return { status: e && e.name === 'AbortError' ? 'demora' : 'barrado' };
  }
}
async function probeCandidates(urls) {
  const codes = [];
  for (const u of [...new Set(urls)].slice(0, 6)) {
    const r = await probeLive(u);
    if (r.why) return r.why;
    codes.push(String(r.status));
  }
  if (codes.length && codes.every((c) => c === '405')) {
    return 'A fonte recusou a playlist do canal (405) em todos os caminhos ' +
      'do navegador. O caminho que os apps usam é HTTP com outra ' +
      'identificação, que o iPhone não deixa a página imitar — a reserva ' +
      'de vídeo faz esse caminho e entrega em HTTPS.';
  }
  return 'A fonte recusou a playlist do canal (' + codes.join(', ') +
    ') nos caminhos do navegador. A reserva de vídeo faz o caminho dos ' +
    'apps e entrega em HTTPS.';
}
/* Causa fixa na tela, com tentar de novo — toast some rápido demais e
   ele só via o erro genérico (foto de 2026-12-25). Sem login na tela. */
function playBox() {
  let box = document.getElementById('playerr');
  if (!box) { box = document.createElement('div'); box.id = 'playerr'; document.body.appendChild(box); }
  box.setAttribute('style', 'position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom) + 104px);' +
    'transform:translateX(-50%);z-index:9999;width:min(88vw,420px);padding:16px 18px;text-align:center;' +
    'background:linear-gradient(180deg,rgba(75,29,143,.98),rgba(32,8,64,.98));border-radius:22px;color:#fff;' +
    'border:1px solid rgba(220,190,255,.8);box-shadow:0 14px 40px rgba(0,0,0,.55);font-family:Nunito,sans-serif');
  return box;
}
/* Texto SEMPRE visível enquanto tenta: antes ele só via tela preta por
   até um minuto (tentativas + sonda) e relatou "nenhum texto". */
function showPlayStatus(video, text) {
  const box = playBox();
  box.innerHTML = '<p style="margin:0;font-size:16px;font-weight:700;line-height:1.45">' +
    esc(text) + '</p><p style="margin:6px 0 0;font-size:13px;color:#e6d9ff">MY TV web ' +
    WEB_VERSION + '</p>';
  clearInterval(box._watch);
  box._watch = setInterval(() => { if (!video.isConnected) hidePlayError(video); }, 1000);
}
function showPlayError(video, why, retry) {
  const box = playBox();
  box.innerHTML = '<p style="margin:0 0 6px;font-size:16px;font-weight:700;line-height:1.45">' +
    esc(t('playErr')) + '</p><p style="margin:0;font-size:14px;font-weight:600;color:#e6d9ff;line-height:1.45">' +
    esc(why) + '</p><p style="margin:6px 0 0;font-size:13px;color:#cdb4f5">MY TV web ' + WEB_VERSION + '</p>' +
    '<div style="display:flex;gap:10px;margin-top:12px">' +
    '<button id="playerrclose" style="flex:1;padding:12px;border-radius:14px;font-weight:700;font-size:15px;background:rgba(88,44,168,.55);border:1px solid rgba(220,190,255,.6);color:#fff">' + esc(t('close')) + '</button>' +
    (proxyBase ? '' : '<button id="playerrreserve" style="flex:1;padding:12px;border-radius:14px;font-weight:700;font-size:15px;background:rgba(88,44,168,.55);border:1px solid rgba(220,190,255,.6);color:#fff">Reserva</button>') +
    '<button id="playerrretry" style="flex:1;padding:12px;border-radius:14px;font-weight:700;font-size:15px;background:linear-gradient(180deg,#8b46e8,#6d28c9);border:1px solid #fff;color:#fff">Tentar de novo</button></div>';
  clearInterval(box._watch);
  box._watch = setInterval(() => { if (!video.isConnected) hidePlayError(video); }, 1000);
  box.querySelector('#playerrclose').onclick = (e) => { e.stopPropagation(); hidePlayError(video); };
  const reserve = box.querySelector('#playerrreserve');
  if (reserve) reserve.onclick = (e) => {
    e.stopPropagation();
    try { video.pause(); } catch (err) {}
    hidePlayError(video);
    screenPrefs();
    toast('Cole aqui o endereço HTTPS da reserva de vídeo.');
  };
  box.querySelector('#playerrretry').onclick = (e) => {
    e.stopPropagation(); hidePlayError(video); if (retry) retry();
  };
}
function hidePlayError(video) {
  const box = document.getElementById('playerr');
  if (box) { clearInterval(box._watch); box.remove(); }
}
/* Fila de endereços, um de cada vez. A versão anterior pulava etapas
   quando não havia host alternativo (caía no erro sem tentar o resto) e
   sondava a playlist em paralelo com o vídeo — numa conta com limite de
   conexões, a sonda podia derrubar o próprio canal. Agora a sonda só
   roda no fim, com o vídeo parado, para escrever a causa na tela. */
function attachLive(video, ch) {
  let candidates = streamCandidates('live', ch.stream_id, 'm3u8', true);
  let index = -1, attempt = 0, alive = true, watchdog = null, blobUrl = null;
  let played = false, stallRetries = 0, finished = false, deadline = null;
  let discovered = false;
  /* Sem listener de 'emptied': remover o src entre tentativas dispara
     emptied e matava o fluxo (alive=false) antes do diagnóstico. */
  const isAlive = () => alive && video.isConnected;
  showPlayStatus(video, 'Tentando tocar o canal…');
  deadline = setTimeout(() => { if (!played) finish(); }, 45000);
  const setSrc = (u) => {
    attempt++;
    const mine = attempt;
    video.dataset.attempt = String(mine);
    video.removeAttribute('src');
    video.innerHTML = '';
    const source = document.createElement('source');
    source.src = u;
    source.type = 'application/vnd.apple.mpegurl';
    source.dataset.attempt = String(mine);
    video.appendChild(source);
    video.load();
    clearTimeout(watchdog);
    showPlayStatus(video, 'Tentando tocar o canal… (caminho ' + attempt + ')');
    watchdog = setTimeout(() => {
      if (isAlive() && attempt === mine && video.readyState < 3) next();
    }, 6000);
    tryPlay(video);
  };
  const finish = () => {
    if (finished || played) return;
    finished = true;
    clearTimeout(watchdog); clearTimeout(deadline);
    showPlayStatus(video, 'Não tocou. Descobrindo a causa…');
    try { video.pause(); } catch (e) {}
    // sonda com teto: a causa aparece em até ~6s, nunca fica sem texto
    Promise.race([
      probeCandidates(candidates.filter((u) => u.startsWith('https://') &&
        (!proxyBase || !u.startsWith(proxyBase)))),
      new Promise((r) => setTimeout(() => r(
        'A fonte não entregou o canal a tempo para o iPhone (playlist/segmentos barrados ou lentos).'), 20000))
    ]).then((why) => {
      if (!video.isConnected) return;
      showPlayError(video, why, () => {
        index = -1; played = false; stallRetries = 0; finished = false;
        candidates = streamCandidates('live', ch.stream_id, 'm3u8', true);
        deadline = setTimeout(() => { if (!played) finish(); }, 45000);
        discovered = false;
        next();
      });
    });
  };
  const next = () => {
    if (!isAlive() || finished) return;
    index++;
    if (index < candidates.length) { setSrc(candidates[index]); return; }
    if (!discovered) {
      // endereço real do stream segundo o próprio painel (get.php)
      discovered = true;
      showPlayStatus(video, 'Procurando o caminho do canal na fonte…');
      discoverStreamTemplate(ch.stream_id).then((found) => {
        if (!isAlive() || finished) return;
        const fresh = found.filter((u) => !candidates.includes(u));
        if (fresh.length) { candidates = candidates.concat(fresh); next(); return; }
        next();
      }).catch(() => { if (isAlive() && !finished) next(); });
      return;
    }
    if (!proxyBase && !blobUrl) {
      // último caminho direto: playlist buscada e segmentos subidos p/ HTTPS
      blobPlaylistAny(candidates.filter((u) => u.startsWith('https://'))).then((u) => {
        if (!isAlive()) { URL.revokeObjectURL(u); return; }
        blobUrl = u; setSrc(u);
      }).catch(finish);
      return;
    }
    finish();
  };
  video.addEventListener('playing', () => {
    played = true; stallRetries = 0;
    if (candidates[index]) rememberRoute(candidates[index], 'live');
    clearTimeout(watchdog); clearTimeout(deadline); hidePlayError(video);
  });
  video.addEventListener('waiting', () => {
    if (!played || !isAlive()) return;
    const mine = attempt;
    clearTimeout(watchdog);
    watchdog = setTimeout(() => {
      if (!isAlive() || attempt !== mine || video.readyState >= 3) return;
      if (stallRetries < 1 && index >= 0 && candidates[index]) {
        stallRetries++; setSrc(candidates[index]);
      } else next();
    }, 12000);
  });
  video.addEventListener('error', (e) => {
    const src = e.target;
    if (src && src.dataset && src.dataset.attempt &&
        src.dataset.attempt !== video.dataset.attempt) return; // erro velho
    if (isAlive() && !finished && video.readyState < 3) next();
  }, true);
  video.addEventListener('ended', () => {
    if (!isAlive()) return;
    if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = null; index = -1; next(); }
    else if (played) { stallRetries = 0; setSrc(candidates[Math.max(0, index)]); }
  });
  // host/porta anunciados podem ter chegado depois do login guardado
  Promise.race([refreshServerInfo(false), new Promise((r) => setTimeout(r, 2500))]).then(() => {
    if (!isAlive()) return;
    candidates = streamCandidates('live', ch.stream_id, 'm3u8', true);
    next();
  });
}
function attachVod(video, kind, id, ext) {
  const safariExts = ['mp4', 'm4v', 'mov'];
  const order = safariExts.includes(String(ext).toLowerCase())
    ? [ext] : ['mp4', ext]; // mkv/avi o Safari não toca: tenta a variante mp4
  let candidates = [];
  order.forEach((e) => candidates.push(...streamCandidates(kind, id, e, false)));
  candidates = [...new Set(candidates)];
  let index = -1, attempt = 0, alive = true, watchdog = null, finished = false, deadline = null;
  const isAlive = () => alive && video.isConnected;
  showPlayStatus(video, 'Tentando tocar o vídeo…');
  deadline = setTimeout(() => { if (!finished) { index = candidates.length - 1; next(); } }, 32000);
  const next = () => {
    if (!isAlive() || finished) return;
    index++;
    if (index >= candidates.length) {
      finished = true;
      clearTimeout(watchdog); clearTimeout(deadline);
      const code = video.error && video.error.code;
      showPlayError(video,
        'Formato ' + String(ext).toUpperCase() +
        (code ? ' (erro ' + code + ')' : '') +
        ': o iPhone não tocou este arquivo direto da fonte.',
        () => { index = -1; finished = false;
          deadline = setTimeout(() => { if (!finished) { index = candidates.length - 1; next(); } }, 32000);
          next(); });
      return;
    }
    attempt++;
    const mine = attempt;
    video.dataset.attempt = String(mine);
    showPlayStatus(video, 'Tentando tocar o vídeo… (caminho ' + attempt + ')');
    video.src = candidates[index];
    clearTimeout(watchdog);
    watchdog = setTimeout(() => {
      if (isAlive() && attempt === mine && video.readyState < 2) next();
    }, 12000);
    tryPlay(video);
  };
  video.addEventListener('loadeddata', () => { clearTimeout(watchdog); hidePlayError(video); });
  video.addEventListener('playing', () => { clearTimeout(deadline); hidePlayError(video);
    if (candidates[index]) rememberRoute(candidates[index], kind); });
  video.addEventListener('error', () => {
    if (isAlive() && !finished && video.readyState < 2) next();
  }, true);
  Promise.race([refreshServerInfo(false), new Promise((r) => setTimeout(r, 4000))]).then(() => {
    if (!isAlive()) return;
    candidates = [];
    order.forEach((e) => candidates.push(...streamCandidates(kind, id, e, false)));
    candidates = [...new Set(candidates)];
    next();
  });
}

/* ---------- TV AO VIVO ---------- */
let live = null; // {channel, list, catId}
async function openLive(channel) {
  $('#app').innerHTML = '<div class="loading"><div class="spinner"></div>' + esc(t('loading')) + '</div>';
  try {
    const cats = await liveCategories();
    let ch = channel;
    if (!ch && lastChannel) {
      // último canal só se ainda existir e não for adulto (filtrado na origem)
      const list = await liveChannels(lastChannel.cat_id).catch(() => []);
      ch = list.find((c) => String(c.stream_id) === String(lastChannel.stream_id));
    }
    if (!ch) {
      const first = cats[0];
      const list = first ? await liveChannels(first.id) : [];
      ch = list[0];
    }
    if (!ch) { screenHome(); toast(t('empty')); return; }
    playLive(ch);
  } catch (e) {
    $('#app').innerHTML = '<div class="empty">' + esc(t('noNet')) +
      '<br><br><button class="pillbtn" onclick="screenHome()">' + esc(t('back')) + '</button></div>';
  }
}

function playLive(ch) {
  live = { channel: ch };
  lastChannel = { stream_id: ch.stream_id, name: ch.name, cat_id: ch.cat_id };
  store.set('lastChannel', lastChannel);
  $('#app').innerHTML =
    '<div class="stage" id="stage"><video id="video" playsinline autoplay></video>' +
    '<div class="controls" id="controls">' +
    '<div class="ctl-top"><button class="iconbtn" id="backbtn">' + SVG.back + '</button>' +
    '<span class="title">' + esc(ch.name) + '</span>' +
    '<button class="iconbtn" id="favbtn" aria-label="★">' + SVG.star + '</button></div>' +
    '<div class="ctl-mid"><button class="roundbtn" id="prevch">' + SVG.left + '</button>' +
    '<button class="roundbtn main" id="playbtn">' + SVG.pause + '</button>' +
    '<button class="roundbtn" id="nextch">' + SVG.right + '</button></div>' +
    '<div class="ctl-actions">' +
    '<button class="pillbtn" id="listbtn">' + SVG.list + esc(t('channels')) + '</button>' +
    '<button class="pillbtn" id="guidebtn">' + SVG.guide + esc(t('guide')) + '</button>' +
    '<button class="pillbtn" id="fullbtn">' + SVG.full + '</button>' +
    '</div></div>' +
    '<div class="infobar glass" id="infobar"><div class="ch">' + esc(ch.name) + '</div>' +
    '<div class="pr" id="infoprog">' + esc(t('loading')) + '</div></div></div>';
  const video = $('#video');
  attachLive(video, ch); // HLS nativo; .ts o Safari não toca, sem essa reserva

  const controls = $('#controls'), infobar = $('#infobar');
  let idle = null;
  const wake = () => {
    controls.classList.remove('hidden'); infobar.classList.remove('hidden');
    clearTimeout(idle);
    idle = setTimeout(() => {
      controls.classList.add('hidden'); infobar.classList.add('hidden');
    }, 4000);
  };
  wake();
  $('#stage').addEventListener('click', (e) => {
    if (e.target === video) {
      if (controls.classList.contains('hidden')) wake();
      else { controls.classList.add('hidden'); infobar.classList.add('hidden'); }
    } else wake();
  });
  $('#backbtn').onclick = () => { video.pause(); video.removeAttribute('src'); screenHome(); };
  const favBtn = $('#favbtn');
  const drawFav = () => {
    const fav = favorites.map(String).includes(String(ch.stream_id));
    favBtn.innerHTML = SVG.star;
    favBtn.style.color = fav ? '#fbbf24' : '';
    favBtn.querySelector('svg').style.fill = fav ? '#fbbf24' : 'none';
    favBtn.querySelector('svg').style.stroke = fav ? '#fbbf24' : '#fff';
  };
  drawFav();
  favBtn.onclick = () => {
    const id = String(ch.stream_id);
    favorites = favorites.map(String).includes(id)
      ? favorites.filter((f) => String(f) !== id) : favorites.concat([ch.stream_id]);
    store.set('favorites', favorites); drawFav();
  };
  const playBtn = $('#playbtn');
  playBtn.onclick = () => { video.paused ? tryPlay(video) : video.pause(); };
  video.addEventListener('play', () => { playBtn.innerHTML = SVG.pause; });
  video.addEventListener('pause', () => { playBtn.innerHTML = SVG.play; wake(); });
  const zap = async (d) => {
    const list = await liveChannels(ch.cat_id).catch(() => []);
    const i = list.findIndex((c) => String(c.stream_id) === String(ch.stream_id));
    if (i < 0 || !list.length) return;
    playLive(list[(i + d + list.length) % list.length]);
  };
  $('#prevch').onclick = () => zap(-1);
  $('#nextch').onclick = () => zap(1);
  $('#fullbtn').onclick = () => {
    const st = $('#stage');
    if (st.requestFullscreen) st.requestFullscreen().catch(() => {});
    else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
  };
  $('#listbtn').onclick = () => liveSheet(ch);
  $('#guidebtn').onclick = () => guideSheet(ch);

  shortEpg(ch.stream_id).then((progs) => {
    const el = $('#infoprog'); if (!el) return;
    const { now, next } = nowNext(progs);
    if (!now && !next) { el.textContent = t('noGuide'); return; }
    let html = '';
    if (now) {
      const pct = Math.min(100, Math.max(0,
        (Date.now() - now.start) / (now.end - now.start) * 100));
      html += esc(now.title) + ' · ' + hhmm(now.start) + '–' + hhmm(now.end) +
        '<div class="bar"><i style="width:' + pct + '%"></i></div>';
    }
    if (next) html += '<div class="nx">' + esc(t('next')) + ': ' + esc(next.title) +
      ' · ' + hhmm(next.start) + '</div>';
    el.innerHTML = html;
  });
}

async function liveSheet(current) {
  const cats = await liveCategories();
  let catId = current.cat_id;
  const render = async () => {
    let list;
    if (catId === 'fav') {
      const all = await allLiveChannels().catch(() => []);
      list = all.filter((c) => favorites.map(String).includes(String(c.stream_id)));
    } else list = await liveChannels(catId).catch(() => []);
    const catName = catId === 'fav' ? t('favorites')
      : (cats.find((c) => c.id === catId) || {}).name || '';
    modal('<div class="sheet" style="position:fixed"><div class="panel">' +
      '<div class="head"><button class="arrowbtn" id="catprev">' + SVG.left + '</button>' +
      '<h3>' + esc(catName) + '</h3>' +
      '<button class="arrowbtn" id="catnext">' + SVG.right + '</button>' +
      '<button class="iconbtn" id="sheetclose">' + SVG.back + '</button></div>' +
      '<div class="chanlist" id="chanlist">' +
      (list.length ? list.map((c) =>
        '<div class="chan glass' + (String(c.stream_id) === String(current.stream_id) ? ' now' : '') +
        '" data-id="' + c.stream_id + '"><button class="cn" data-play="' + c.stream_id +
        '" style="text-align:left"><b>' + esc(c.name) + '</b><span data-epg="' + c.stream_id +
        '"></span></button>' +
        '<button class="star' + (favorites.map(String).includes(String(c.stream_id)) ? ' fav' : '') +
        '" data-fav="' + c.stream_id + '">' + SVG.star + '</button></div>').join('')
        : '<div class="empty">' + esc(t('empty')) + '</div>') +
      '</div></div></div>');
    $('#sheetclose').onclick = closeModal;
    const order = ['fav'].concat(cats.map((c) => c.id));
    const step = (d) => {
      const i = order.indexOf(catId);
      catId = order[(i + d + order.length) % order.length];
      render();
    };
    $('#catprev').onclick = () => step(-1);
    $('#catnext').onclick = () => step(1);
    $('#chanlist').onclick = (e) => {
      const fav = e.target.closest('[data-fav]');
      if (fav) {
        const id = fav.dataset.fav;
        favorites = favorites.map(String).includes(id)
          ? favorites.filter((f) => String(f) !== id) : favorites.concat([Number(id) || id]);
        store.set('favorites', favorites);
        fav.classList.toggle('fav');
        return;
      }
      const play = e.target.closest('[data-play]');
      if (play) {
        const ch = list.find((c) => String(c.stream_id) === play.dataset.play);
        if (ch) { closeModal(); playLive(ch); }
      }
    };
    // programa atual dos visíveis, sem travar a lista
    list.slice(0, 30).forEach((c) => {
      shortEpg(c.stream_id).then((progs) => {
        const el = document.querySelector('[data-epg="' + c.stream_id + '"]');
        if (!el) return;
        const { now } = nowNext(progs);
        el.textContent = now ? now.title : t('noGuide');
      });
    });
  };
  render();
}

async function guideSheet(current) {
  const cats = await liveCategories();
  let catId = current.cat_id, offsetH = 0;
  const render = async () => {
    const list = (await liveChannels(catId).catch(() => [])).slice(0, 40);
    const catName = (cats.find((c) => c.id === catId) || {}).name || '';
    const when = new Date(Date.now() + offsetH * 3600000);
    modal('<div class="sheet" style="position:fixed"><div class="panel">' +
      '<div class="head"><button class="arrowbtn" id="catprev">' + SVG.left + '</button>' +
      '<h3>' + esc(catName) + '</h3>' +
      '<button class="arrowbtn" id="catnext">' + SVG.right + '</button>' +
      '<button class="iconbtn" id="sheetclose">' + SVG.back + '</button></div>' +
      '<div class="head" style="padding-top:0"><button class="arrowbtn" id="timeprev">' + SVG.left + '</button>' +
      '<h3 style="text-align:center;font-size:16px">' + esc(hhmm(when.getTime())) + '</h3>' +
      '<button class="arrowbtn" id="timenext">' + SVG.right + '</button></div>' +
      '<div class="guide" id="guide">' +
      list.map((c) =>
        '<div class="grow"><button class="gchan glass" data-play="' + c.stream_id + '">' +
        esc(c.name) + '</button>' +
        '<div class="gcell glass" data-cell="' + c.stream_id + '">' +
        '<span>' + esc(t('loading')) + '</span></div></div>').join('') +
      '</div></div></div>');
    $('#sheetclose').onclick = closeModal;
    const order = cats.map((c) => c.id);
    const stepCat = (d) => {
      const i = order.indexOf(catId);
      catId = order[(i + d + order.length) % order.length];
      render();
    };
    $('#catprev').onclick = () => stepCat(-1);
    $('#catnext').onclick = () => stepCat(1);
    $('#timeprev').onclick = () => { offsetH = Math.max(-6, offsetH - 1); render(); };
    $('#timenext').onclick = () => { offsetH = Math.min(24, offsetH + 1); render(); };
    $('#guide').onclick = (e) => {
      const play = e.target.closest('[data-play]');
      if (!play) return;
      const ch = list.find((c) => String(c.stream_id) === play.dataset.play);
      if (ch) { closeModal(); playLive(ch); }
    };
    const at = Date.now() + offsetH * 3600000;
    list.forEach((c) => {
      shortEpg(c.stream_id).then((progs) => {
        const el = document.querySelector('[data-cell="' + c.stream_id + '"]');
        if (!el) return;
        const cur = progs.find((p) => p.start <= at && at < p.end);
        const nxt = progs.find((p) => p.start > at);
        if (!cur && !nxt) { el.innerHTML = '<span>' + esc(t('noGuide')) + '</span>'; return; }
        let html = '';
        if (cur) {
          const pct = Math.min(100, Math.max(0, (at - cur.start) / (cur.end - cur.start) * 100));
          html += '<b>' + esc(cur.title) + '</b><span>' + hhmm(cur.start) + '–' + hhmm(cur.end) +
            '</span><div class="bar"><i style="width:' + pct + '%"></i></div>';
        }
        if (nxt) html += '<div style="margin-top:6px"><b style="font-size:13px;opacity:.85">' +
          esc(nxt.title) + '</b><span>' + hhmm(nxt.start) + '</span></div>';
        el.innerHTML = html;
      });
    });
  };
  render();
}

/* ---------- FILMES / SÉRIES ---------- */
function posterHtml(it, dedicated) {
  const cont = continueList.find((c) => c.kind === it.kind &&
    String(c.stream_id) === String(it.stream_id));
  const pct = cont && cont.duration ? Math.min(100, cont.position / cont.duration * 100) : 0;
  const inner = (it.cover
    ? '<img loading="lazy" src="' + esc(it.cover) + '" alt="" onerror="this.remove()">'
    : '') +
    (pct ? '<span class="prog" style="width:' + pct + '%"></span>' : '');
  if (dedicated) {
    return '<button class="poster" data-id="' + it.stream_id + '">' +
      '<span class="cover" style="display:block">' + inner + '</span>' +
      '<span class="pt">' + esc(it.name) + '</span></button>';
  }
  return '<button class="poster" data-id="' + it.stream_id + '">' + inner +
    '<span class="pt">' + esc(it.name) + '</span></button>';
}
function lockedPoster() {
  return '<div class="poster"><span class="lock">' + SVG.lock + '</span>' +
    '<span class="pt">' + esc(t('protectedCat')) + '</span></div>';
}

async function screenVod(kind) {
  const title = kind === 'filmes' ? t('movies') : t('series');
  $('#app').innerHTML =
    '<div class="topbar"><button class="iconbtn" id="backbtn">' + SVG.back + '</button>' +
    '<h2>' + esc(title) + '</h2></div>' +
    '<div class="searchbar glass">' + SVG.search +
    '<input id="search" type="search" placeholder="' +
    esc(kind === 'filmes' ? t('searchM') : t('searchS')) + '" autocomplete="off"></div>' +
    '<div class="vodbody"><div class="catcol" id="catcol">' +
    '<div class="loading"><div class="spinner"></div></div></div>' +
    '<div class="gridwrap" id="gridwrap"><div class="loading">' + esc(t('loading')) + '</div></div></div>';
  $('#backbtn').onclick = screenHome;

  let cats = [];
  try { cats = await vodCategories(kind); }
  catch (e) { $('#gridwrap').innerHTML = '<div class="empty">' + esc(t('noNet')) + '</div>'; return; }

  const special = [];
  if (continueList.some((c) => c.kind === kind)) special.push({ id: '__cont', name: t('cont') });
  if (continueList.some((c) => c.kind === kind)) special.push({ id: '__foryou', name: t('forYou') });
  const allCats = special.concat(cats);
  let currentCat = allCats[0] ? allCats[0].id : null;
  let currentItems = [];
  let debounce = null;

  const visibleItems = (items) => items.filter((it) =>
    unlocked[kind] || !isAdultVodItem(it));

  const drawGrid = (items, dedicated) => {
    currentItems = items;
    const gw = $('#gridwrap');
    if (!gw) return;
    gw.innerHTML = items.length
      ? '<div class="grid' + (dedicated ? ' dedicated' : '') + '">' +
        items.map((it) => posterHtml(it, dedicated)).join('') + '</div>'
      : '<div class="empty">' + esc(t('empty')) + '</div>';
    gw.scrollTop = 0;
    gw.querySelector('.grid') && (gw.querySelector('.grid').onclick = (e) => {
      const b = e.target.closest('[data-id]'); if (!b) return;
      const it = currentItems.find((x) => String(x.stream_id) === b.dataset.id);
      if (it) openVodItem(it);
    });
  };

  const loadCat = async (catId, dedicated) => {
    const gw = $('#gridwrap');
    if (catId === '__cont') {
      const items = continueList.filter((c) => c.kind === kind)
        .filter((c) => unlocked[kind] || !isAdultVodItem(c));
      drawGrid(items, dedicated);
      return;
    }
    if (catId === '__foryou') {
      gw.innerHTML = '<div class="loading"><div class="spinner"></div>' + esc(t('loading')) + '</div>';
      const watchedCats = [...new Set(continueList.filter((c) => c.kind === kind)
        .map((c) => c.cat_id))];
      const watchedIds = new Set(continueList.map((c) => String(c.stream_id)));
      let recs = [];
      for (const cid of watchedCats.slice(0, 4)) {
        const items = await vodItems(kind, cid).catch(() => []);
        recs.push(...items.filter((it) => !watchedIds.has(String(it.stream_id))));
      }
      drawGrid(visibleItems(recs).slice(0, 60), dedicated);
      return;
    }
    const cat = cats.find((c) => c.id === catId);
    if (cat && isAdultVodCat(cat.name) && !unlocked[kind]) {
      currentItems = [];
      gw.innerHTML = '<div class="grid">' + lockedPoster() + '</div>' +
        '<div class="empty"><button class="pillbtn" id="unlockbtn">' + SVG.lock +
        esc(t('protectedCat')) + '</button></div>';
      $('#unlockbtn').onclick = () => askPin(t('pinTitle'), () => {
        unlocked[kind] = true; loadCat(catId, dedicated);
      });
      return;
    }
    gw.innerHTML = '<div class="loading"><div class="spinner"></div>' + esc(t('loading')) + '</div>';
    const items = await vodItems(kind, catId).catch(() => []);
    if (currentCat !== catId && !dedicated) return; // já trocou de categoria
    drawGrid(visibleItems(items), dedicated);
  };

  const drawCats = () => {
    $('#catcol').innerHTML = allCats.map((c) => {
      const locked = !c.id.startsWith('__') && isAdultVodCat(c.name) && !unlocked[kind];
      return '<button class="cat' + (c.id === currentCat ? ' on' : '') +
        '" data-cat="' + c.id + '">' + esc(locked ? t('protectedCat') : c.name) + '</button>';
    }).join('');
    $('#catcol').onclick = (e) => {
      const b = e.target.closest('[data-cat]'); if (!b) return;
      const catId = b.dataset.cat;
      if (catId === currentCat) { dedicatedPage(kind, catId, cats, loadCat, drawCats, () => currentCat); return; }
      currentCat = catId;
      drawCats();
      clearTimeout(debounce);
      debounce = setTimeout(() => loadCat(catId, false), 350); // parou na categoria, carrega ao lado
    };
    // toque longo / duplo toque na categoria abre a dedicada
    $('#catcol').ondblclick = (e) => {
      const b = e.target.closest('[data-cat]'); if (!b) return;
      dedicatedPage(kind, b.dataset.cat, cats, loadCat, drawCats, () => currentCat);
    };
  };
  drawCats();
  if (currentCat) loadCat(currentCat, false);

  // busca em todo o conteúdo da área
  let searchTimer = null;
  $('#search').addEventListener('input', (e) => {
    const q = norm(e.target.value);
    clearTimeout(searchTimer);
    if (!q) { if (currentCat) loadCat(currentCat, false); return; }
    searchTimer = setTimeout(async () => {
      const gw = $('#gridwrap');
      gw.innerHTML = '<div class="loading"><div class="spinner"></div>' + esc(t('loading')) + '</div>';
      const all = await vodAll(kind).catch(() => []);
      const found = visibleItems(all).filter((it) => norm(it.name).includes(q)).slice(0, 120);
      drawGrid(found, false);
    }, 300);
  });
}

/* página dedicada da categoria: capas inteiras, título abaixo */
async function dedicatedPage(kind, catId, cats, loadCat, drawCats, getCurrent) {
  const cat = cats.find((c) => c.id === catId);
  const locked = cat && isAdultVodCat(cat.name) && !unlocked[kind];
  const prevHtml = $('#app').innerHTML;
  $('#app').innerHTML =
    '<div class="topbar"><button class="iconbtn" id="backbtn">' + SVG.back + '</button>' +
    '<h2>' + esc(locked ? t('protectedCat')
      : catId === '__cont' ? t('cont') : catId === '__foryou' ? t('forYou')
      : cat ? cat.name : '') + '</h2></div>' +
    '<div class="gridwrap" id="gridwrap" style="padding:4px 14px 40px"></div>';
  $('#backbtn').onclick = () => screenVod(kind);
  await loadCat(catId, true);
}

function openVodItem(it) {
  if (it.kind === 'filmes') playVod(it, null);
  else screenSeries(it);
}

async function screenSeries(it) {
  $('#app').innerHTML =
    '<div class="topbar"><button class="iconbtn" id="backbtn">' + SVG.back + '</button>' +
    '<h2>' + esc(it.name) + '</h2></div>' +
    '<div class="scroll" style="flex:1" id="seriesbody">' +
    '<div class="loading"><div class="spinner"></div>' + esc(t('loading')) + '</div></div>';
  $('#backbtn').onclick = () => screenVod('series');
  let info;
  try { info = await api('get_series_info', '&series_id=' + encodeURIComponent(it.stream_id)); }
  catch (e) { $('#seriesbody').innerHTML = '<div class="empty">' + esc(t('noNet')) + '</div>'; return; }
  const episodes = (info && info.episodes) || {};
  const seasons = Object.keys(episodes).sort((a, b) => Number(a) - Number(b));
  const meta = (info && info.info) || {};
  let season = seasons[0];
  const cont = continueList.find((c) => c.kind === 'series' &&
    String(c.stream_id) === String(it.stream_id));
  if (cont && cont.season && episodes[cont.season]) season = String(cont.season);

  const draw = () => {
    const eps = episodes[season] || [];
    $('#seriesbody').innerHTML =
      '<div class="detailhead">' +
      (it.cover ? '<img src="' + esc(it.cover) + '" alt="" onerror="this.remove()">' : '') +
      '<div><h3>' + esc(it.name) + '</h3><p>' + esc(meta.plot || it.plot || '') + '</p></div></div>' +
      '<div class="seasons">' + seasons.map((s) =>
        '<button class="chip' + (s === season ? ' on' : '') + '" data-season="' + s + '">' +
        esc(t('season')) + ' ' + esc(s) + '</button>').join('') + '</div>' +
      '<div class="eplist">' + eps.map((ep, i) => {
        const isCont = cont && String(cont.episode_id) === String(ep.id);
        const pct = isCont && cont.duration ? Math.min(100, cont.position / cont.duration * 100) : 0;
        return '<button class="ep glass" data-ep="' + i + '"><span class="num">' +
          esc(ep.episode_num || (i + 1)) + '</span><span class="et">' +
          esc(ep.title || (t('episode') + ' ' + (ep.episode_num || i + 1))) +
          (pct ? '<span class="progbar"><i style="width:' + pct + '%"></i></span>' : '') +
          '</span>' + SVG.play.replace('<svg', '<svg width="22" height="22" fill="#fff"') + '</button>';
      }).join('') + '</div>';
    $('#seriesbody').querySelector('.seasons').onclick = (e) => {
      const b = e.target.closest('[data-season]'); if (!b) return;
      season = b.dataset.season; draw();
    };
    $('#seriesbody').querySelector('.eplist').onclick = (e) => {
      const b = e.target.closest('[data-ep]'); if (!b) return;
      const ep = eps[Number(b.dataset.ep)];
      playVod(it, { season, episode: ep, episodes, seasons });
    };
  };
  draw();
}

/* ---------- player de filme / episódio ---------- */
function saveContinue(it, epCtx, position, duration) {
  if (!duration || position < 20 || position > duration - 30) {
    if (duration && position > duration - 30) {
      continueList = continueList.filter((c) => !(c.kind === it.kind &&
        String(c.stream_id) === String(it.stream_id)));
      store.set('continue', continueList);
    }
    return;
  }
  const entry = {
    kind: it.kind, stream_id: it.stream_id, name: it.name, cat: it.cat,
    cat_id: it.cat_id, cover: it.cover, ext: it.ext, position, duration,
    season: epCtx ? epCtx.season : null,
    episode_id: epCtx ? epCtx.episode.id : null,
    episode_title: epCtx ? epCtx.episode.title : null,
    at: Date.now()
  };
  continueList = [entry].concat(continueList.filter((c) =>
    !(c.kind === it.kind && String(c.stream_id) === String(it.stream_id)))).slice(0, 40);
  store.set('continue', continueList);
}

function playVod(it, epCtx) {
  const isSeries = it.kind === 'series';
  const title = isSeries && epCtx
    ? it.name + ' · ' + (epCtx.episode.title || (t('episode') + ' ' + epCtx.episode.episode_num))
    : it.name;
  const ext = isSeries && epCtx
    ? (epCtx.episode.container_extension || 'mp4') : (it.ext || 'mp4');
  const id = isSeries && epCtx ? epCtx.episode.id : it.stream_id;
  const cont = continueList.find((c) => c.kind === it.kind &&
    String(c.stream_id) === String(it.stream_id) &&
    (!isSeries || String(c.episode_id) === String(id)));

  $('#app').innerHTML =
    '<div class="stage sub-' + prefs.subtitleFont + ' sub-' + prefs.subtitleSize + '" id="stage">' +
    '<video id="video" playsinline autoplay></video>' +
    '<div class="credits" id="credits" hidden></div>' +
    '<div class="controls" id="controls">' +
    '<div class="ctl-top"><button class="iconbtn" id="backbtn">' + SVG.back + '</button>' +
    '<span class="title">' + esc(title) + '</span></div>' +
    '<div class="ctl-mid">' +
    '<button class="roundbtn" id="rwbtn"><span class="lbl">−30s</span></button>' +
    '<button class="roundbtn main" id="playbtn">' + SVG.pause + '</button>' +
    '<button class="roundbtn" id="ffbtn"><span class="lbl">+30s</span></button></div>' +
    '<div class="ctl-bottom">' +
    '<div class="seekrow"><span id="curtime">0:00</span>' +
    '<input type="range" id="seek" min="0" max="1000" value="0">' +
    '<span id="durtime">0:00</span></div>' +
    '<div class="ctl-actions">' +
    '<button class="pillbtn" id="audiobtn" hidden>' + SVG.audio + '<span></span></button>' +
    '<button class="pillbtn" id="subbtn" hidden>' + SVG.subs + '<span></span></button>' +
    (isSeries ? '<button class="pillbtn" id="nextbtn">' + esc(t('next')) + ' ' + SVG.right + '</button>' : '') +
    '<button class="pillbtn" id="fullbtn">' + SVG.full + '</button>' +
    '</div></div></div></div>';

  const video = $('#video');
  let resumed = false;
  video.addEventListener('loadedmetadata', () => {
    $('#durtime').textContent = fmtTime(video.duration);
    if (cont && cont.position > 20 && cont.position < video.duration - 30) {
      try { video.currentTime = cont.position; } catch (e) {}
    }
    resumed = true;
    setupTracks(video);
  });
  attachVod(video, isSeries ? 'series' : 'movie', id, ext);

  const controls = $('#controls');
  let idle = null;
  const wake = () => {
    controls.classList.remove('hidden');
    clearTimeout(idle);
    idle = setTimeout(() => controls.classList.add('hidden'), 4000);
  };
  wake();
  $('#stage').addEventListener('click', (e) => {
    if (e.target === video) {
      if (controls.classList.contains('hidden')) wake();
      else controls.classList.add('hidden');
    } else wake();
  });

  const leave = () => {
    saveContinue(it, epCtx, video.currentTime, video.duration);
    video.pause(); video.removeAttribute('src');
    if (isSeries) screenSeries(it); else screenVod('filmes');
  };
  $('#backbtn').onclick = leave;
  const playBtn = $('#playbtn');
  playBtn.onclick = () => { video.paused ? tryPlay(video) : video.pause(); };
  video.addEventListener('play', () => { playBtn.innerHTML = SVG.pause; });
  video.addEventListener('pause', () => {
    playBtn.innerHTML = SVG.play; wake();
    saveContinue(it, epCtx, video.currentTime, video.duration);
  });
  $('#rwbtn').onclick = () => { video.currentTime = Math.max(0, video.currentTime - 30); wake(); };
  $('#ffbtn').onclick = () => { video.currentTime = Math.min(video.duration || 0, video.currentTime + 30); wake(); };
  $('#fullbtn').onclick = () => {
    const st = $('#stage');
    if (st.requestFullscreen) st.requestFullscreen().catch(() => {});
    else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
  };

  const seek = $('#seek');
  let seeking = false;
  seek.addEventListener('input', () => {
    seeking = true;
    const target = Number(seek.value) / 1000 * (video.duration || 0);
    $('#curtime').textContent = fmtTime(target);
    seek.style.setProperty('--fill', (Number(seek.value) / 10) + '%');
    wake();
  });
  seek.addEventListener('change', () => {
    video.currentTime = Number(seek.value) / 1000 * (video.duration || 0);
    seeking = false;
  });

  let creditsShown = false, creditsDismissed = false, saveTick = 0;
  video.addEventListener('timeupdate', () => {
    if (!seeking && video.duration) {
      const pct = video.currentTime / video.duration * 1000;
      seek.value = pct;
      seek.style.setProperty('--fill', (pct / 10) + '%');
      $('#curtime').textContent = fmtTime(video.currentTime);
    }
    if (++saveTick % 20 === 0) saveContinue(it, epCtx, video.currentTime, video.duration);
    // indicações nos créditos: 3, sobre o filme, sem parar
    if (!isSeries && !creditsShown && !creditsDismissed && video.duration >= 300) {
      const windowS = Math.min(120, Math.max(45, video.duration * 0.04));
      if (video.duration - video.currentTime <= windowS &&
          video.duration - video.currentTime > 8) {
        creditsShown = true;
        showCredits(it, video, () => { creditsDismissed = true; });
      }
    }
  });

  const nextEpisode = () => {
    if (!isSeries || !epCtx) return false;
    const eps = epCtx.episodes[epCtx.season] || [];
    const i = eps.findIndex((e) => String(e.id) === String(epCtx.episode.id));
    if (i >= 0 && i + 1 < eps.length) {
      playVod(it, { season: epCtx.season, episode: eps[i + 1],
        episodes: epCtx.episodes, seasons: epCtx.seasons });
      return true;
    }
    const si = epCtx.seasons.indexOf(epCtx.season);
    if (si >= 0 && si + 1 < epCtx.seasons.length) {
      const ns = epCtx.seasons[si + 1];
      const first = (epCtx.episodes[ns] || [])[0];
      if (first) {
        playVod(it, { season: ns, episode: first,
          episodes: epCtx.episodes, seasons: epCtx.seasons });
        return true;
      }
    }
    return false;
  };
  const nextBtn = $('#nextbtn');
  if (nextBtn) nextBtn.onclick = () => { if (!nextEpisode()) toast(t('empty')); };

  video.addEventListener('ended', () => {
    saveContinue(it, epCtx, video.duration, video.duration);
    if (isSeries && nextEpisode()) return; // próximo capítulo automático
    showEndSuggestions(it);
  });
}

/* áudio/legendas quando o Safari expõe as faixas */
function setupTracks(video) {
  const audioBtn = $('#audiobtn'), subBtn = $('#subbtn');
  const audioTracks = video.audioTracks;
  if (audioBtn && audioTracks && audioTracks.length > 1) {
    audioBtn.hidden = false;
    const label = () => {
      const cur = [...audioTracks].find((a) => a.enabled) || audioTracks[0];
      audioBtn.querySelector('span').textContent =
        (cur && (cur.label || cur.language)) || 'Áudio';
    };
    // preferência de idioma
    const pref = [...audioTracks].findIndex((a) =>
      norm(a.language).startsWith(prefs.audioPref) || norm(a.label).includes(langName(prefs.audioPref).toLowerCase()));
    if (pref >= 0) [...audioTracks].forEach((a, i) => { a.enabled = i === pref; });
    label();
    audioBtn.onclick = () => {
      const list = [...audioTracks];
      const i = list.findIndex((a) => a.enabled);
      const n = (i + 1) % list.length;
      list.forEach((a, j) => { a.enabled = j === n; });
      label(); toast(audioBtn.querySelector('span').textContent);
    };
  }
  const textTracks = video.textTracks;
  if (subBtn && textTracks && textTracks.length) {
    const subs = [...textTracks].filter((x) => x.kind === 'subtitles' || x.kind === 'captions');
    if (subs.length) {
      subBtn.hidden = false;
      const applyPref = () => {
        subs.forEach((x) => { x.mode = 'disabled'; });
        if (prefs.subtitlePref !== 'off') {
          const m = subs.find((x) => norm(x.language).startsWith(prefs.subtitlePref));
          if (m) m.mode = 'showing';
        }
      };
      const label = () => {
        const cur = subs.find((x) => x.mode === 'showing');
        subBtn.querySelector('span').textContent = cur
          ? (cur.label || cur.language || 'Legenda') : t('off');
        subBtn.classList.toggle('on', !!cur);
      };
      applyPref(); label();
      subBtn.onclick = () => {
        const i = subs.findIndex((x) => x.mode === 'showing');
        subs.forEach((x) => { x.mode = 'disabled'; });
        const n = i + 1;
        if (n < subs.length) subs[n].mode = 'showing'; // depois da última, desliga
        label();
      };
    }
  }
}

async function suggestionsFor(it) {
  const items = await vodItems(it.kind, it.cat_id).catch(() => []);
  return items.filter((x) => String(x.stream_id) !== String(it.stream_id))
    .filter((x) => unlocked[it.kind] || !isAdultVodItem(x)).slice(0, 3);
}
async function showCredits(it, video, onDismiss) {
  const recs = await suggestionsFor(it);
  const box = $('#credits');
  if (!box || !recs.length) return;
  box.hidden = false;
  box.innerHTML = '<div class="glass"><h4>' + esc(t('next')) + '</h4>' +
    '<button class="x" id="creditsx">×</button><div class="row">' +
    recs.map((r) => posterHtml(r, false)).join('') + '</div></div>';
  const hide = () => { box.hidden = true; box.innerHTML = ''; };
  $('#creditsx').onclick = () => { hide(); onDismiss(); };
  box.querySelector('.row').onclick = (e) => {
    const b = e.target.closest('[data-id]'); if (!b) return;
    const r = recs.find((x) => String(x.stream_id) === b.dataset.id);
    if (r) { saveContinue(it, null, video.currentTime, video.duration); playVod(r, null); }
  };
  setTimeout(() => { if (!box.hidden) hide(); }, 25000);
}
async function showEndSuggestions(it) {
  const recs = await suggestionsFor(it);
  modal('<div class="modalbox"><h3>' + esc(t('next')) + '</h3>' +
    (recs.length
      ? '<div style="display:flex;gap:10px;margin-bottom:16px">' +
        recs.map((r) => posterHtml(r, false)).join('') + '</div>'
      : '<p>' + esc(t('empty')) + '</p>') +
    '<div class="rowbtns"><button id="endback">' + esc(t('back')) + '</button></div></div>');
  $('#endback').onclick = () => {
    closeModal();
    if (it.kind === 'series') screenSeries(it); else screenVod('filmes');
  };
  const row = $('#modal').querySelector('div[style]');
  if (row) row.onclick = (e) => {
    const b = e.target.closest('[data-id]'); if (!b) return;
    const r = recs.find((x) => String(x.stream_id) === b.dataset.id);
    if (r) { closeModal(); openVodItem(r); }
  };
}

/* ---------- abertura do app ---------- */
function routeAfterLogin() {
  if (prefs.startup === 'canais') openLive();
  else if (prefs.startup === 'filmes') screenVod('filmes');
  else if (prefs.startup === 'series') screenVod('series');
  else if (lastChannel) openLive();
  else screenHome();
}
function boot() {
  splash(() => {
    if (!creds) screenLogin();
    else routeAfterLogin();
  });
}
showVersionChip();
checkForUpdate();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) checkForUpdate();
});
window.addEventListener('pageshow', checkForUpdate);
if ('serviceWorker' in navigator) {
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!reloaded) { reloaded = true; location.reload(); }
  });
  navigator.serviceWorker.register('sw.js?v=7', { updateViaCache: 'none' })
    .then((reg) => {
      reg.update();
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update(); });
    }).catch(() => {});
}
boot();
