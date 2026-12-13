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
const API_TIMEOUT_MS = 4000;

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

const SHIPPING_DETAILS = [
    {
        '@type': 'OfferShippingDetails',
        shippingRate: { '@type': 'MonetaryAmount', value: '79', currency: 'BDT' },
        shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'BD', addressRegion: 'Dhaka' },
        deliveryTime: {
            '@type': 'ShippingDeliveryTime',
            transitTime: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 2, unitCode: 'DAY' },
        },
    },
    {
        '@type': 'OfferShippingDetails',
        shippingRate: { '@type': 'MonetaryAmount', value: '119', currency: 'BDT' },
        shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'BD' },
        deliveryTime: {
            '@type': 'ShippingDeliveryTime',
            transitTime: { '@type': 'QuantitativeValue', minValue: 3, maxValue: 5, unitCode: 'DAY' },
        },
    },
];

export default {
    async fetch(request) {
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

        // Old numeric URLs (/product/6): real 301 to the slug URL.
        if (/^\d+$/.test(slug)) {
            const legacy = await loadProduct(`/api/v1/product/detail/${slug}`);
            if (legacy.status === 200 && legacy.data && legacy.data.slug) {
                return Response.redirect(`${SITE}/product/${encodeURIComponent(legacy.data.slug)}`, 301);
            }
            if (legacy.status === 404 || (legacy.status === 200 && !legacy.data)) {
                return withStatus(await fetch(request), 404);
            }
            return fetch(request); // API unavailable: let the app handle it
        }

        const [shell, result] = await Promise.all([
            fetch(request),
            loadProduct(`/api/v1/product/detail/slug/${encodeURIComponent(slug)}`),
        ]);

        const contentType = shell.headers.get('Content-Type') || '';
        if (!contentType.includes('text/html')) {
            return shell;
        }

        // Product does not exist (or is a draft): real HTTP 404.
        if (result.status === 404 || (result.status === 200 && !result.data)) {
            return withStatus(shell, 404);
        }

        // API slow/down/blocked: never risk the page, return it as it is.
        if (result.status !== 200) {
            return shell;
        }

        const html = renderProductHtml(await shell.text(), result.data, slug);
        const headers = new Headers(shell.headers);
        headers.set('Content-Type', 'text/html; charset=utf-8');
        headers.set('Cache-Control', 'public, max-age=300');
        headers.delete('Content-Length');
        headers.delete('ETag');
        return new Response(html, { status: 200, headers });
    },
};

function withStatus(response, status) {
    const headers = new Headers(response.headers);
    headers.set('Cache-Control', 'public, max-age=60');
    headers.delete('Content-Length');
    return new Response(response.body, { status, headers });
}

async function loadProduct(path) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
    try {
        const res = await fetch(API + path, {
            headers: { Accept: 'application/json' },
            signal: controller.signal,
            cf: { cacheTtl: 600, cacheEverything: true },
        });
        if (res.status === 404) return { status: 404 };
        if (!res.ok) return { status: res.status };
        const json = await res.json();
        return { status: 200, data: json && json.data ? json.data : null };
    } catch (e) {
        return { status: 0 };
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
