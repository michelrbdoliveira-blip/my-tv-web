/* MY TV web — reserva de vídeo (Cloudflare Worker, conta do Michel).
 *
 * Por quê: a página é HTTPS e o Safari bloqueia vídeo HTTP (conteúdo
 * misto). Se a fonte redirecionar o stream/segmentos para HTTP, só um
 * intermediário HTTPS resolve. Este worker é esse intermediário: ele
 * busca o stream no servidor e entrega em HTTPS, reescrevendo a
 * playlist para os segmentos passarem por ele também.
 *
 * Como ligar (uma vez): criar conta grátis na Cloudflare, criar um
 * Worker com este código, definir o segredo PROXY_SECRET no Worker
 * (Settings > Variables and Secrets), copiar o endereço
 * https://…workers.dev e colar em Preferências > Reserva de vídeo no
 * MY TV web. O endereço fica só no aparelho; usuário/senha nunca vão
 * no link público nem neste código — passam só na hora de assistir, do
 * aparelho para o worker do próprio Michel e dele para a fonte.
 *
 * Travas: só GET/HEAD, só vindo da página do MY TV web (Origin/Referer),
 * pedido inicial só para caminho de stream em host público (o host que o
 * painel anuncia pode não ser gt21.eu; host privado sempre recusado)
 * e segmentos reescritos assinados com PROXY_SECRET (validade 6h).
 * v7: busca com o mesmo User-Agent dos apps aprovados (VLC) — o painel
 * recusou a playlist do navegador com 405 — e, se o endereço pedido
 * recusar (403/404/405), tenta o caminho aprovado: HTTP no host da
 * fonte e a variante de caminho sem /live (e vice-versa).
 * Não é um proxy aberto para o mundo e não guarda nada.
 */
const ALLOWED_ORIGIN = 'https://michelrbdoliveira-blip.github.io';
const SOURCE_HOST = 'gt21.eu';

const cors = (extra) => Object.assign({
  'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
  'Cache-Control': 'no-store'
}, extra || {});

const isPrivateHost = (host) => {
  const h = String(host || '').toLowerCase();
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true;
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return false;
  const p = m.slice(1).map(Number);
  return p[0] === 10 || p[0] === 127 || p[0] === 0 ||
    (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
    (p[0] === 192 && p[1] === 168) ||
    (p[0] === 169 && p[1] === 254);
};

async function hmac(secret, text) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign(
    'HMAC', key, new TextEncoder().encode(text));
  return [...new Uint8Array(sig)]
    .map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const referer = request.headers.get('Referer') || '';
    const fromApp = origin === ALLOWED_ORIGIN ||
      referer.startsWith(ALLOWED_ORIGIN + '/');
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: cors({
          'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
          'Access-Control-Allow-Headers': 'Range'
        })
      });
    }
    if (!fromApp || (request.method !== 'GET' && request.method !== 'HEAD')) {
      return new Response('não', { status: 403, headers: cors() });
    }
    if (url.searchParams.get('health') === '1') {
      return new Response('ok', { status: 200, headers: cors() });
    }
    const target = url.searchParams.get('u');
    if (!target) return new Response('endereço ruim', { status: 400, headers: cors() });
    let dest;
    try { dest = new URL(target); } catch (e) {
      return new Response('endereço ruim', { status: 400, headers: cors() });
    }
    if ((dest.protocol !== 'http:' && dest.protocol !== 'https:') ||
        isPrivateHost(dest.hostname)) {
      return new Response('endereço ruim', { status: 400, headers: cors() });
    }
    const secret = env && env.PROXY_SECRET;
    const exp = url.searchParams.get('exp') || '';
    const sig = url.searchParams.get('sig') || '';
    if (sig || exp) {
      // segmento reescrito pela playlist: exige assinatura válida
      if (!secret || !/^\d+$/.test(exp) || Number(exp) < Date.now() ||
          sig !== await hmac(secret, exp + '\n' + target)) {
        return new Response('assinatura vencida', { status: 403, headers: cors() });
      }
    } else {
      // pedido inicial do app: só caminho de stream em host público
      if (!/^\/(live|movie|series)\//.test(dest.pathname) &&
          !/^\/[^/]+\/[^/]+\/\d+(\.[a-z0-9]+)?$/i.test(dest.pathname)) {
        return new Response('não', { status: 403, headers: cors() });
      }
    }
    const headers = new Headers();
    const range = request.headers.get('Range');
    if (range) headers.set('Range', range);
    headers.set('User-Agent', 'VLC/3.0.20 LibVLC/3.0.20');
    headers.set('Accept', '*/*');
    // Caminhos a tentar na fonte, sem repetir: o pedido, o mesmo em HTTP
    // (caminho aprovado dos apps) e a variante de caminho do painel.
    const attempts = [dest.href];
    const variant = (u) => {
      const x = new URL(u);
      const m = x.pathname.match(/^\/live\/(.+)$/);
      if (m) { x.pathname = '/' + m[1]; return x.href; }
      const r = x.pathname.match(/^\/([^/]+\/[^/]+\/\d+(?:\.[a-z0-9]+)?)$/i);
      if (r) { x.pathname = '/live/' + r[1]; return x.href; }
      return null;
    };
    if (!sig && !exp) {
      const http = new URL(dest.href);
      if (http.protocol === 'https:') {
        http.protocol = 'http:';
        if (http.port === '443') http.port = '';
        attempts.push(http.href);
      }
      const v1 = variant(attempts[attempts.length - 1]);
      if (v1) attempts.push(v1);
      const v2 = variant(dest.href);
      if (v2) attempts.push(v2);
    }
    let upstream = null;
    for (const target of [...new Set(attempts)]) {
      try {
        upstream = await fetch(target, {
          method: request.method, headers, redirect: 'follow'
        });
      } catch (e) { upstream = null; continue; }
      if (upstream.ok || ![403, 404, 405].includes(upstream.status)) break;
      try { await upstream.body?.cancel(); } catch (e) {}
    }
    if (!upstream) {
      return new Response('fonte não respondeu', { status: 502, headers: cors() });
    }
    const type = upstream.headers.get('Content-Type') || '';
    const isPlaylist = type.includes('mpegurl') ||
      dest.pathname.endsWith('.m3u8') ||
      new URL(upstream.url || dest.href).pathname.endsWith('.m3u8');
    if (isPlaylist && upstream.ok && request.method === 'GET') {
      const text = await upstream.text();
      if (!text.includes('#EXTM3U')) {
        return new Response(text, {
          status: upstream.status,
          headers: cors({ 'Content-Type': type || 'text/plain' })
        });
      }
      const finalUrl = upstream.url || dest.href;
      const exp2 = String(Date.now() + 6 * 3600000);
      const proxied = async (u) => {
        const abs = new URL(u, finalUrl).href;
        if (!secret) return url.origin + '/?u=' + encodeURIComponent(abs);
        const s = await hmac(secret, exp2 + '\n' + abs);
        return url.origin + '/?u=' + encodeURIComponent(abs) +
          '&exp=' + exp2 + '&sig=' + s;
      };
      const lines = text.split(/\r?\n/);
      const outLines = [];
      for (const line of lines) {
        const s = line.trim();
        if (!s) { outLines.push(line); continue; }
        if (s.startsWith('#')) {
          let replaced = line;
          const matches = [...line.matchAll(/URI="([^"]+)"/g)];
          for (const m of matches) {
            replaced = replaced.replace(m[0], 'URI="' + await proxied(m[1]) + '"');
          }
          outLines.push(replaced);
        } else {
          outLines.push(await proxied(s));
        }
      }
      return new Response(outLines.join('\n'), {
        status: 200,
        headers: cors({ 'Content-Type': 'application/vnd.apple.mpegurl' })
      });
    }
    const out = cors();
    for (const h of ['Content-Type', 'Content-Length', 'Content-Range',
                     'Accept-Ranges', 'ETag', 'Last-Modified']) {
      const v = upstream.headers.get(h);
      if (v) out[h] = v;
    }
    return new Response(request.method === 'HEAD' ? null : upstream.body, {
      status: upstream.status, headers: out
    });
  }
};
