/*
 * Cloudflare Worker: server-side SEO for product pages (https://beautyhaat.com/product/<slug>)
 *
 * WHY
 *   The site is a client-side React app. The HTML the server returns for every product URL is the
 *   same empty shell (homepage title/description, no content). Google has to download the
 *   JavaScript, run it, wait for the API and only then sees the product. That is slow, unreliable
 *   and is the main reason product pages sit in "Discovered / Crawled - currently not indexed".
 *
 *   This Worker sits in front of the site and, for product URLs only:
 *     1. fetches the product from the API,
 *     2. injects the real <title>, meta description, canonical, Open Graph tags, Product JSON-LD
 *        and the product text into the HTML the crawler receives (React replaces it on load),
 *     3. answers a REAL HTTP 404 when the product does not exist (no more soft 404s),
 *     4. answers a REAL 301 redirect from the old /product/<id> URLs to /product/<slug>.
 *   If the API is slow or down the original page is returned untouched, so it can never break
 *   the site.
 *
 * SETUP (Cloudflare dashboard)
 *   1. Workers & Pages -> Create -> Worker -> paste this file -> Deploy.
 *   2. Worker -> Settings -> Domains & Routes -> Add -> Route
 *        Zone:  beautyhaat.com
 *        Route: beautyhaat.com/product/*
 *      (beautyhaat.com DNS record must be proxied = orange cloud.)
 *   3. Check: open a product URL, "View page source" must now show the product name in <title>
 *      and an <h1>. Then run "Test live URL" in Search Console.
 *
 * The tags are marked data-rh="true". With React 19 / react-helmet-async v3 nothing removes them
 * automatically, so ProductDetailPage.jsx deletes every [data-rh="true"] element as soon as it
 * has rendered its own identical tags: no duplicates in the final page.
 */

const SITE = 'https://beautyhaat.com';
const API = 'https://api.beautyhaat.com';
const API_TIMEOUT_MS = 3000;
const RETRY_TIMEOUT_MS = 3000;
// Search-engine crawlers. If the API is unavailable they get a temporary 503 ("come back later")
// instead of the generic, product-less page, which Google would otherwise file as a duplicate of the homepage.
// If the API is down when a page is requested, the last successfully rendered copy of that product page is
// served instead (best effort: Cloudflare's cache is per location, so it helps wherever the page was rendered before).
const STALE_TTL_SECONDS = 7 * 24 * 3600;
const BOT_PATTERN = /googlebot|bingbot|yandexbot|duckduckbot|baiduspider|applebot|slurp/i;

// Must match src/pages/ProductDetailPage.jsx (and the Shipping & Delivery / Return & Refund pages).
const MERCHANT_RETURN_POLICY = {
    '@type': 'MerchantReturnPolicy',
    applicableCountry: 'BD',
    returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
    merchantReturnDays: 3,
    returnMethod: 'https://schema.org/ReturnByMail',
    returnFees: 'https://schema.org/FreeReturn',
    merchantReturnLink: SITE + '/refund-policy',
};

// Delivery times are the ones published on the Shipping & Delivery page:
//   Dhaka 1-2 days in total, outside Dhaka 3-5 days in total.
// Google wants them split into "handling" (order -> dispatched) and "transit" (dispatched -> delivered):
//   handling 0-1 day + transit 1 day  = 1-2 days (Dhaka)
//   handling 0-1 day + transit 3-4 days = 3-5 days (outside Dhaka)
// If your real dispatch time is different, change HANDLING_TIME (and keep the totals matching the policy page).
const HANDLING_TIME = { '@type': 'QuantitativeValue', minValue: 0, maxValue: 1, unitCode: 'DAY' };

const SHIPPING_DETAILS = [
    {
        '@type': 'OfferShippingDetails',
        shippingRate: { '@type': 'MonetaryAmount', value: '79', currency: 'BDT' },
        shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'BD', addressRegion: 'Dhaka' },
        deliveryTime: {
            '@type': 'ShippingDeliveryTime',
            handlingTime: HANDLING_TIME,
            transitTime: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 1, unitCode: 'DAY' },
        },
    },
    {
        '@type': 'OfferShippingDetails',
        shippingRate: { '@type': 'MonetaryAmount', value: '119', currency: 'BDT' },
        shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'BD' },
        deliveryTime: {
            '@type': 'ShippingDeliveryTime',
            handlingTime: HANDLING_TIME,
            transitTime: { '@type': 'QuantitativeValue', minValue: 3, maxValue: 4, unitCode: 'DAY' },
        },
    },
];

export default {
    async fetch(request, env, ctx) {
        const url = new URL(request.url);
        const match = url.pathname.match(/^\/product\/([^/]+)\/?$/);

        if (request.method !== 'GET' || !match) {
            return fetch(request);
        }

        let slug;
        try {
            slug = decodeURIComponent(match[1]);
        } catch (e) {
            return fetch(request);
        }

        const isBot = BOT_PATTERN.test(request.headers.get('User-Agent') || '');

        // Old numeric URLs (/product/6): real 301 to the slug URL.
        if (/^\d+$/.test(slug)) {
            const legacy = await loadProduct(`/api/v1/product/detail/${slug}`);
            if (legacy.status === 200 && legacy.data && legacy.data.slug) {
                const redirect = new Response(null, {
                    status: 301,
                    headers: { Location: `${SITE}/product/${encodeURIComponent(legacy.data.slug)}` },
                });
                return finalize(redirect, 'legacy-301', legacy);
            }
            if (legacy.status === 404 || (legacy.status === 200 && !legacy.data)) {
                return finalize(withStatus(await fetch(request), 404), 'legacy-404', legacy);
            }
            return finalize(await fetch(request), 'legacy-' + legacy.reason, legacy); // API unavailable: let the app handle it
        }

        const [shell, result] = await Promise.all([
            fetch(request),
            loadProduct(`/api/v1/product/detail/slug/${encodeURIComponent(slug)}`),
        ]);

        const contentType = shell.headers.get('Content-Type') || '';
        if (!contentType.includes('text/html')) {
            return finalize(shell, 'shell-not-html', result);
        }

        // Product does not exist (or is a draft): real HTTP 404.
        if (result.status === 404 || (result.status === 200 && !result.data)) {
            await persist(ctx, deleteLastGood(slug)); // the product is gone: never serve an old copy of it
            return finalize(withStatus(shell, 404), 'api-404', result);
        }

        // API slow/down/blocked. People still get the normal app (it will load the product itself).
        // Crawlers get a temporary 503 so Google retries later instead of storing a product-less page.
        if (result.status !== 200) {
            const stale = await readLastGood(slug);
            if (stale) {
                return finalize(stale, 'stale-copy(' + result.reason + ')', result);
            }
            if (isBot) {
                return finalize(withStatus(shell, 503, { 'Retry-After': '300', 'Cache-Control': 'no-store' }), result.reason + '+bot-503', result);
            }
            return finalize(shell, result.reason, result);
        }

        const html = renderProductHtml(await shell.text(), result.data, slug);
        const headers = new Headers(shell.headers);
        headers.set('Content-Type', 'text/html; charset=utf-8');
        headers.set('Cache-Control', 'public, max-age=300');
        headers.delete('Content-Length');
        headers.delete('ETag');
        await persist(ctx, saveLastGood(slug, html));
        return finalize(new Response(html, { status: 200, headers }), 'rendered', result);
    },
};

// ---- last-good copy (Cloudflare Cache API) ----
function lastGoodKey(slug) {
    return new Request(`${SITE}/__seo-last-good__/product/${encodeURIComponent(slug)}`);
}

async function saveLastGood(slug, html) {
    const copy = new Response(html, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': `public, max-age=${STALE_TTL_SECONDS}` },
    });
    await caches.default.put(lastGoodKey(slug), copy);
}

async function readLastGood(slug) {
    try {
        const hit = await caches.default.match(lastGoodKey(slug));
        if (!hit) return null;
        return new Response(hit.body, {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=60' },
        });
    } catch (e) {
        return null;
    }
}

async function deleteLastGood(slug) {
    await caches.default.delete(lastGoodKey(slug));
}

// Runs a cache task without ever breaking the page; in production it continues after the response is sent.
async function persist(ctx, task) {
    const safe = Promise.resolve(task).catch(() => {});
    if (ctx && typeof ctx.waitUntil === 'function') {
        ctx.waitUntil(safe);
    } else {
        await safe;
    }
}

// Adds two diagnostic headers to every product response, visible with `curl -I <url>`:
//   X-SEO-Worker: rendered | api-404 | api-http-500 | api-timeout | api-network-error | api-bad-json | legacy-301 ...
//   X-SEO-API-Ms: how long the API calls took (milliseconds), "+retry" if a second attempt was needed
function finalize(response, reason, result) {
    const headers = new Headers(response.headers);
    headers.set('X-SEO-Worker', reason);
    if (result && typeof result.ms === 'number') {
        headers.set('X-SEO-API-Ms', String(result.ms) + (result.retried ? '+retry' : ''));
    }
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function withStatus(response, status, extraHeaders) {
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'public, max-age=60');
    headers.delete('Content-Length');
    for (const [k, v] of Object.entries(extraHeaders || {})) headers.set(k, v);
    return new Response(response.body, { status, headers });
}

// One quick retry for temporary problems (timeout, network error, 5xx). 4xx answers are final.
async function loadProduct(path) {
    let result = await attemptLoad(path, API_TIMEOUT_MS);
    if (result.status === 0 || result.status >= 500) {
        const retry = await attemptLoad(path, RETRY_TIMEOUT_MS);
        retry.ms += result.ms;
        retry.retried = true;
        result = retry;
    }
    return result;
}

async function attemptLoad(path, timeoutMs) {
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(API + path, {
            headers: { Accept: 'application/json' },
            signal: controller.signal,
            cf: { cacheTtl: 600, cacheEverything: true },
        });
        const ms = Date.now() - started;
        if (res.status === 404) return { status: 404, ms, reason: 'api-404' };
        if (!res.ok) return { status: res.status, ms, reason: 'api-http-' + res.status };
        let json;
        try {
            json = await res.json();
        } catch (e) {
            return { status: 0, ms, reason: 'api-bad-json' };
        }
        return { status: 200, ms, reason: 'ok', data: json && json.data ? json.data : null };
    } catch (e) {
        return { status: 0, ms: Date.now() - started, reason: e && e.name === 'AbortError' ? 'api-timeout' : 'api-network-error' };
    } finally {
        clearTimeout(timer);
    }
}

function renderProductHtml(html, product, urlSlug) {
    const name = String(product.name || 'Product');
    const title = `${name} | BeautyHaat`;
    const description = (product.description
        ? String(product.description).replace(/\s+/g, ' ').trim().substring(0, 160)
        : '') || 'Buy quality beauty products at BeautyHaat.';
    const canonical = `${SITE}/product/${encodeURIComponent(product.slug || urlSlug)}`;
    const images = Array.isArray(product.imageUrls) ? product.imageUrls.filter(Boolean) : [];
    const image = images[0];
    const price = product.discountedPrice || product.originalPrice;
    const inStock = Number(product.quantity) > 0;

    const schema = {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name,
        image: images.length ? images : undefined,
        description,
        sku: product.sku || undefined,
        brand: product.brandName ? { '@type': 'Brand', name: product.brandName } : undefined,
        offers: {
            '@type': 'Offer',
            url: canonical,
            priceCurrency: 'BDT',
            price: price !== undefined && price !== null ? String(price) : undefined,
            availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            itemCondition: 'https://schema.org/NewCondition',
            hasMerchantReturnPolicy: MERCHANT_RETURN_POLICY,
            shippingDetails: SHIPPING_DETAILS,
        },
        aggregateRating: Number(product.rating) > 0 && Number(product.numReviews) > 0
            ? { '@type': 'AggregateRating', ratingValue: product.rating, reviewCount: product.numReviews }
            : undefined,
        review: Array.isArray(product.reviews) && product.reviews.length
            ? product.reviews.map((r) => ({
                '@type': 'Review',
                author: { '@type': 'Person', name: r.author },
                datePublished: r.datePublished || undefined,
                reviewBody: r.comment,
                reviewRating: { '@type': 'Rating', ratingValue: r.rating, bestRating: 5, worstRating: 1 },
            }))
            : undefined,
    };

    const headTags = [
        `<title data-rh="true">${esc(title)}</title>`,
        `<meta data-rh="true" name="description" content="${esc(description)}">`,
        `<link data-rh="true" rel="canonical" href="${esc(canonical)}">`,
        `<meta data-rh="true" property="og:type" content="product">`,
        `<meta data-rh="true" property="og:title" content="${esc(title)}">`,
        `<meta data-rh="true" property="og:description" content="${esc(description)}">`,
        `<meta data-rh="true" property="og:url" content="${esc(canonical)}">`,
        image ? `<meta data-rh="true" property="og:image" content="${esc(image)}">` : '',
        price ? `<meta data-rh="true" property="product:price:amount" content="${esc(price)}">` : '',
        `<meta data-rh="true" property="product:price:currency" content="BDT">`,
        `<meta data-rh="true" name="twitter:title" content="${esc(title)}">`,
        `<meta data-rh="true" name="twitter:description" content="${esc(description)}">`,
        image ? `<meta data-rh="true" name="twitter:image" content="${esc(image)}">` : '',
        `<script data-rh="true" type="application/ld+json">${jsonForHtml(schema)}</script>`,
        // The product itself, for the app's first render (src/utils/preloadedProduct.js). No data-rh on
        // purpose: it must survive until React has read it. It is the same JSON the API returns.
        `<script id="__PRODUCT_DATA__" type="application/json">${jsonForHtml({ ...product, slug: product.slug || urlSlug })}</script>`,
    ].filter(Boolean).join('\n');

    const bodyParts = [
        `<h1>${esc(name)}</h1>`,
        image ? `<p><img src="${esc(image)}" alt="${esc(name)}" width="320" height="320"></p>` : '',
        product.brandName ? `<p>Brand: ${esc(product.brandName)}</p>` : '',
        product.categoryNames ? `<p>Category: ${esc(product.categoryNames)}</p>` : '',
        price ? `<p>Price: ৳${esc(price)} ${inStock ? '(In stock)' : '(Out of stock)'}</p>` : '',
        product.description ? `<p>${esc(product.description)}</p>` : '',
    ].filter(Boolean).join('\n');
    const bodyHtml = `<main style="max-width:960px;margin:24px auto;padding:0 16px;font-family:Arial,Helvetica,sans-serif">${bodyParts}</main>`;

    let out = html
        // remove the generic homepage tags of the shell; the product ones replace them
        .replace(/<title>[\s\S]*?<\/title>/i, '')
        .replace(/<meta\b[^>]*\bname=["']description["'][^>]*>/gi, '')
        .replace(/<meta\b[^>]*\bproperty=["']og:(?:type|url|title|description|image)["'][^>]*>/gi, '')
        .replace(/<meta\b[^>]*\bname=["']twitter:(?:title|description|image)["'][^>]*>/gi, '')
        .replace(/<link\b[^>]*\brel=["']canonical["'][^>]*>/gi, '');

    out = out.includes('</head>')
        ? out.replace('</head>', () => `${headTags}\n</head>`)
        : out;

    out = out.replace(/<div id="root"><\/div>/, () => `<div id="root">${bodyHtml}</div>`);
    return out;
}

function esc(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// JSON placed inside <script>: make sure the data can never close the tag.
function jsonForHtml(obj) {
    return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}
