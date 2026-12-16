import { invitation } from './ai-invite.mjs';
import { connector } from './ai-mcp.mjs';
export { LukisLink } from './ai-link.mjs';

// The Worker never passes through cookies, visitor headers or credentials.
async function githubRequest(url, accept) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'Lukis', Accept: accept },
    redirect: 'manual',
    signal: AbortSignal.timeout(3000),
  });
  if ([403, 429].includes(response.status) || response.status >= 500) {
    throw new Error('GitHub temporarily unavailable');
  }
  return response;
}

// Only a temporary failure permits another source or a previously verified total.
// A repository that moved, disappeared or became private must not show a count.
async function publicStars(repo, url) {
  try {
    const response = await githubRequest(
      'https://api.github.com/repos/' + repo,
      'application/vnd.github+json',
    );
    if (!response.ok) return null;
    const data = await response.json();
    return data.private === false && data.html_url === url ? data.stargazers_count : null;
  } catch {
    // The anonymous API quota can be shared by many Workers. GitHub also includes
    // the exact integer (even zero) in the public repository page's JSON.
    const page = await githubRequest(url, 'text/html');
    if (!page.ok) return null;
    const script = (await page.text()).match(
      /<script\b[^>]*\bdata-target="react-app\.embeddedData"[^>]*>([^<]*)<\/script>/,
    );
    if (!script) throw new Error('GitHub repository data unavailable');
    const { payload } = JSON.parse(script[1]);
    const info = payload?.codeViewLayoutRoute?.repo;
    const about = payload?.sidebarAbout ?? payload?.codeViewRepoRoute?.overview?.sidebarAboutData;
    if (
      info?.public !== true ||
      info.private !== false ||
      info.ownerLogin + '/' + info.name !== repo ||
      about?.stargazersPath !== '/' + repo + '/stargazers'
    )
      return null;
    return about.stargazerCount;
  }
}

async function githubStars(request, repo, ctx) {
  if (!repo || !/^[a-z0-9-]+\/[a-z0-9_.-]+$/i.test(repo)) {
    return new Response(null, { status: 404 });
  }
  const key = new Request(
    new URL('/api/github-stars?v=3&repo=' + encodeURIComponent(repo), request.url),
  );
  const cache = caches.default;
  let result = await cache.match(key);
  if (!result) {
    const url = 'https://github.com/' + repo;
    const backup = new Request(key.url + '&last=1');
    const total = (stars, seconds) =>
      Response.json({ url, stars }, { headers: { 'Cache-Control': 'public, max-age=' + seconds } });
    try {
      const stars = await publicStars(repo, url);
      if (Number.isSafeInteger(stars) && stars >= 0) {
        result = total(stars, 900);
        ctx.waitUntil(cache.put(backup, total(stars, 86400)));
      } else {
        ctx.waitUntil(cache.delete(backup));
      }
    } catch {
      // Retry in two minutes. Never extend the lifetime of the last good reading.
      const saved = await cache.match(backup);
      if (saved) result = total((await saved.json()).stars, 120);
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
