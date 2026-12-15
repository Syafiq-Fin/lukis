// Keep the editor on one origin so that local projects survive a visit via www.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === 'www.lukis.io' || (url.hostname === 'lukis.io' && url.protocol !== 'https:')) {
      return Response.redirect('https://lukis.io' + url.pathname + url.search, 308);
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, {status: 405, headers: {Allow: 'GET, HEAD'}});
    }
    return env.ASSETS.fetch(request);
  },
};
