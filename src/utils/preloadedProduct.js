// The Cloudflare worker (deploy/cloudflare-seo-worker.js) embeds the product it already fetched from
// the API into the page it serves, as <script id="__PRODUCT_DATA__" type="application/json">.
// ProductDetailPage uses it as its first render, so the product is on screen immediately and the page
// does not depend on a second API round-trip. This matters for Googlebot: if that call is slow or
// fails while Google renders the page, every product page would end up showing the same loading
// skeleton / error, and Google then treats unrelated products as duplicates of each other.
//
// Returns the product object only when it belongs to the page's own slug, otherwise null.
export const readPreloadedProduct = (slug) => {
    try {
        if (typeof document === 'undefined' || !slug) return null;
        const el = document.getElementById('__PRODUCT_DATA__');
        if (!el) return null;
        const data = JSON.parse(el.textContent);
        if (data && typeof data.name === 'string' && data.slug === slug) return data;
        return null;
    } catch (e) {
        return null;
    }
};
