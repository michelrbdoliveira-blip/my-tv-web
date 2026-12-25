/* MY TV web — reserva de vídeo (Cloudflare Worker, conta do Michel).
 *
 * Por quê: a página é HTTPS e o Safari bloqueia vídeo HTTP (conteúdo
 * misto). Se a fonte redirecionar o stream/segmentos para HTTP, só um
 * intermediário HTTPS resolve. Este worker é esse intermediário: ele
 * busca o stream no servidor e entrega em HTTPS, reescrevendo a
 * playlist para os segmentos passarem por ele também.
 *
 * Como ligar (uma vez): criar conta grátis na Cloudflare, criar um
 * Worker com este código, copiar o endereço https://…workers.dev e
 * colar em Preferências > Reserva de vídeo no MY TV web. O endereço
 * fica só no aparelho; usuário/senha nunca vão no link público nem
 * neste código — passam só na hora de assistir, do aparelho para o
 * worker do próprio Michel e dele para a fonte.
 *
 * Travas: só GET, só vindo da página do MY TV web (Origin/Referer) e
 * só endereços http/https. Não é um proxy aberto para o mundo.
 */
const ALLOWED_ORIGIN = 'https://michelrbdoliveira-blip.github.io';

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const target = url.searchParams.get('u');
    const origin = request.headers.get('Origin') || '';
    const referer = request.headers.get('Referer') || '';
    if (request.method !== 'GET' || !target ||
        (origin !== ALLOWED_ORIGIN && !referer.startsWith(ALLOWED_ORIGIN + '/'))) {
      return new Response('não', { status: 403 });
    }
    let dest;
    try { dest = new URL(target); } catch (e) {
      return new Response('endereço ruim', { status: 400 });
    }
    if (dest.protocol !== 'http:' && dest.protocol !== 'https:') {
      return new Response('endereço ruim', { status: 400 });
    }
    const headers = new Headers();
    const range = request.headers.get('Range');
    if (range) headers.set('Range', range);
    headers.set('User-Agent', 'MYTV-web/1.0');
    const upstream = await fetch(dest.href, { headers, redirect: 'follow' });
    const type = upstream.headers.get('Content-Type') || '';
    const isPlaylist = type.includes('mpegurl') || dest.pathname.endsWith('.m3u8');
    const out = new Headers();
    out.set('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
    out.set('Cache-Control', 'no-store');
    if (isPlaylist && upstream.ok) {
      const text = await upstream.text();
      const finalUrl = upstream.url || dest.href;
      const proxied = (u) => url.origin + '/?u=' +
        encodeURIComponent(new URL(u, finalUrl).href);
      const rewritten = text.split(/\r?\n/).map((line) => {
        const s = line.trim();
        if (!s) return line;
        if (s.startsWith('#')) {
          return line.replace(/URI="([^"]+)"/g, (m, u) => 'URI="' + proxied(u) + '"');
        }
        return proxied(s);
      }).join('\n');
      out.set('Content-Type', 'application/vnd.apple.mpegurl');
      return new Response(rewritten, { status: 200, headers: out });
    }
    for (const h of ['Content-Type', 'Content-Length', 'Content-Range',
                     'Accept-Ranges', 'ETag', 'Last-Modified']) {
      const v = upstream.headers.get(h);
      if (v) out.set(h, v);
    }
    return new Response(upstream.body, { status: upstream.status, headers: out });
  }
};
