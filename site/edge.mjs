import { invitation } from './ai-invite.mjs';
import { connector } from './ai-mcp.mjs';
export { LukisLink } from './ai-link.mjs';

// No cookies, visitor headers or credentials go to GitHub. Only cache the public total.
async function githubStars(request, repo, ctx) {
  if (!repo || !/^[a-z0-9-]+\/[a-z0-9_.-]+$/i.test(repo)) {
    return new Response(null, { status: 404 });
  }
  const key = new Request(
    new URL('/api/github-stars?v=2&repo=' + encodeURIComponent(repo), request.url),
  );
  const cache = caches.default;
  let result = await cache.match(key);
  if (!result) {
    const url = 'https://github.com/' + repo;
    try {
      const response = await fetch('https://api.github.com/repos/' + repo, {
        headers: { 'User-Agent': 'Lukis', Accept: 'application/vnd.github+json' },
        // Workers supports manual redirects. Discard 3xx responses without following them.
        redirect: 'manual',
        signal: AbortSignal.timeout(3000),
      });
      const data = response.ok ? await response.json() : null;
      const stars = data?.stargazers_count;
      if (
        data?.private === false &&
        data.html_url === url &&
        Number.isSafeInteger(stars) &&
        stars >= 0
      ) {
        result = Response.json(
          { url, stars },
          { headers: { 'Cache-Control': 'public, max-age=900' } },
        );
      }
    } catch {
      // Retry after a short pause when the upstream service is unavailable.
    }
    result ??= new Response(null, {
      status: 204,
      headers: { 'Cache-Control': 'public, max-age=120' },
    });
    ctx.waitUntil(cache.put(key, result.clone()));
  }
  // Keep the TTL at the edge. Browsers should see the latest cached total on every load.
  const headers = new Headers(result.headers);
  headers.set('Cache-Control', 'no-store');
  return new Response(request.method === 'HEAD' ? null : result.body, {
    status: result.status,
    headers,
  });
}

// Keep the editor on one origin so that local projects survive a visit via www.
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (
      url.hostname === 'www.lukis.io' ||
      (url.hostname === 'lukis.io' && url.protocol !== 'https:')
    ) {
      return Response.redirect('https://lukis.io' + url.pathname + url.search, 308);
    }
    if (/^\/(?:mcp(?:\/|$)|oauth\/|api\/ai\/|\.well-known\/oauth-)/.test(url.pathname)) {
      try {
        if (url.pathname.startsWith('/api/ai/invite/')) return await invitation(request, env);
        return await connector(request, env);
      } catch {
        return new Response('Connection unavailable. Try again.', {
          status: 503,
          headers: { 'Cache-Control': 'no-store' },
        });
      }
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    if (url.pathname === '/api/github-stars') {
      return githubStars(request, env.LUKIS_PUBLIC_REPO, ctx);
    }
    return env.ASSETS.fetch(request);
  },
};
