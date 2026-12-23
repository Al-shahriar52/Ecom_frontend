/*
 * Cloudflare Worker: serves https://beautyhaat.com/sitemap.xml from the backend.
 * Route: beautyhaat.com/sitemap.xml
 *
 * Google must be able to read the sitemap at any moment. If the API is down or slow when Google asks
 * (Search Console then shows "Temporary processing error"), this Worker serves the last sitemap it
 * successfully fetched, instead of an error. It never caches or serves anything that is not a real sitemap.
 */
const SOURCE = 'https://api.beautyhaat.com/sitemap.xml';
const TIMEOUT_MS = 8000;
const KEEP_SECONDS = 7 * 24 * 3600;
const KEY = () => new Request('https://beautyhaat.com/__seo-last-good__/sitemap.xml');
const XML_HEADERS = { 'Content-Type': 'application/xml; charset=utf-8' };

export default {
    async fetch(request, env, ctx) {
        let live = null;
        let reason = 'ok';
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
        try {
            const upstream = await fetch(SOURCE, { headers: { Accept: 'application/xml' }, signal: controller.signal });
            const body = await upstream.text();
            if (upstream.ok && body.includes('<urlset') && body.includes('</urlset>')) {
                live = body;
            } else {
                reason = upstream.ok ? 'not-a-sitemap' : 'http-' + upstream.status;
            }
        } catch (e) {
            reason = e && e.name === 'AbortError' ? 'timeout' : 'network-error';
        } finally {
            clearTimeout(timer);
        }

        if (live) {
            await persist(ctx, caches.default.put(KEY(), new Response(live, {
                headers: { ...XML_HEADERS, 'Cache-Control': `public, max-age=${KEEP_SECONDS}` },
            })));
            return new Response(live, { headers: { ...XML_HEADERS, 'Cache-Control': 'public, max-age=3600', 'X-Sitemap-Source': 'live' } });
        }

        try {
            const stale = await caches.default.match(KEY());
            if (stale) {
                return new Response(stale.body, { headers: { ...XML_HEADERS, 'Cache-Control': 'public, max-age=300', 'X-Sitemap-Source': 'stale(' + reason + ')' } });
            }
        } catch (e) { /* fall through */ }

        return new Response('Sitemap temporarily unavailable', {
            status: 503,
            headers: { 'Retry-After': '300', 'Cache-Control': 'no-store', 'X-Sitemap-Source': 'none(' + reason + ')' },
        });
    },
};

async function persist(ctx, task) {
    const safe = Promise.resolve(task).catch(() => {});
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(safe); else await safe;
}
