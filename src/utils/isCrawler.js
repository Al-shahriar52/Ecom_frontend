// True when the page is being rendered by a search-engine / preview crawler (Googlebot,
// Bingbot, link-preview fetchers, Lighthouse ...). Used to skip work that only makes sense
// for a real shopper, e.g. creating a guest account.
const CRAWLER_PATTERN =
    /bot|crawl|spider|slurp|mediapartners|lighthouse|chrome-lighthouse|facebookexternalhit|whatsapp|prerender/i;

export const isCrawler = () =>
    typeof navigator !== 'undefined' && CRAWLER_PATTERN.test(navigator.userAgent || '');
