// Dev-server enrichment endpoint.
//
// This runs in Node, not the browser, because every fetch below is cross-origin
// and CORS blocks all of them from the page. It mounts on the Vite dev server so
// there is no second process to run: `npm run dev` and it's there.
//
// ponytail: dev-only. `vite build` output has no /api/enrich. Port to a real
// serverless function when this needs to run outside your laptop.

const TIMEOUT_MS = 8000;
const UA = "Mozilla/5.0 (compatible; LeadRadar/0.1; lead qualification)";
const cache = new Map(); // origin -> signals

async function get(url, json = false) {
  try {
    const res = await fetch(url, {
      headers: { "user-agent": UA, accept: json ? "application/json" : "text/html,*/*" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: "follow",
    });
    if (!res.ok) return null;
    if (json) {
      const ct = res.headers.get("content-type") || "";
      if (!ct.includes("json")) return null; // shop returned an HTML 404 page
      return { body: await res.json(), headers: res.headers };
    }
    return { body: (await res.text()).slice(0, 400_000), headers: res.headers };
  } catch {
    return null; // timeout, DNS failure, dead site — all mean "no signal"
  }
}

// --- signal 1: storefront platform ---------------------------------------
const PLATFORMS = [
  [/cdn\.shopify\.com|myshopify\.com|\/cdn\/shop\/|Shopify\.shop/i, "shopify"],
  [/woocommerce|wp-content\/plugins\/woocommerce/i, "woocommerce"],
  [/wixstores|wix-stores|_wixCIDX/i, "wix"],
  [/mydukaan\.io|dukaan\.app/i, "dukaan"],
  [/bigcartel|magento|opencart|prestashop|squarespace.*commerce/i, "other-cart"],
  [/instamojo\.com|razorpay\.com\/payment-(button|link)/i, "payment-page"],
];

const IG_RE = /(?:instagram\.com|instagr\.am)\/(?!p\/|reel|reels|explore|accounts|stories)([A-Za-z0-9._]{2,30})/i;

// --- signal 3: marketing spend proxies -----------------------------------
const META_PIXEL = /connect\.facebook\.net|fbq\s*\(\s*['"]init|facebook\.com\/tr\?/i;
const GOOGLE_ADS = /gtag\/js\?id=AW-|googleads\.g\.doubleclick\.net|googleadservices/i;

// --- signal 2: catalog size ----------------------------------------------
// Returns { products, method } or { products: null } when genuinely unknowable.
async function countCatalog(origin, platform, html) {
  if (platform === "shopify") {
    let total = 0;
    for (let page = 1; page <= 4; page++) {
      const r = await get(`${origin}/products.json?limit=250&page=${page}`, true);
      const list = r?.body?.products;
      if (!Array.isArray(list)) return page === 1 ? sitemapCount(origin, html) : { products: total, method: "shopify" };
      total += list.length;
      if (list.length < 250) break;
    }
    return { products: total, method: "shopify" };
  }

  if (platform === "woocommerce") {
    // Store API reports the exact total in a header, so one request is enough.
    const r = await get(`${origin}/wp-json/wc/store/products?per_page=1`, true);
    const total = Number(r?.headers.get("x-wp-total"));
    if (Number.isFinite(total) && total > 0) return { products: total, method: "woo" };
  }

  return sitemapCount(origin, html);
}

async function sitemapCount(origin, html) {
  const root = await get(`${origin}/sitemap.xml`);
  if (root) {
    const productMap = root.body.match(/<loc>([^<]*product[^<]*\.xml[^<]*)<\/loc>/i);
    const target = productMap ? await get(productMap[1]) : root;
    if (target) {
      const urls = target.body.match(/<loc>/g)?.length ?? 0;
      // A product sitemap counts products; a generic one counts pages, so it is
      // only a ceiling — still useful for telling a 12-page site from a 900-page one.
      if (urls > 0) return { products: urls, method: productMap ? "sitemap" : "sitemap-pages" };
    }
  }
  // Last resort: distinct product links on the homepage. A floor, never a total.
  const links = new Set(html?.match(/href="[^"]*\/(?:products?|collections)\/[^"]+"/gi) ?? []);
  return links.size >= 6 ? { products: links.size, method: "homepage-links" } : { products: null, method: null };
}

// -------------------------------------------------------------------------
export async function enrich(website) {
  let origin = null;
  let instagram = null;

  try {
    const u = new URL(website);
    if (/instagram\.com|instagr\.am/i.test(u.host)) instagram = u.pathname.split("/").filter(Boolean)[0] ?? null;
    else if (/facebook\.com|linktr\.ee|wa\.me/i.test(u.host)) origin = null; // link-in-bio, nothing to crawl
    else origin = u.origin;
  } catch {
    return { fetched: false };
  }

  if (!origin) return { fetched: true, instagram, platform: null, products: null, metaPixel: false, googleAds: false };
  if (cache.has(origin)) return cache.get(origin);

  const page = await get(origin);
  const html = page?.body ?? "";
  const platform = PLATFORMS.find(([re]) => re.test(html))?.[1] ?? null;
  const signals = {
    fetched: Boolean(page),
    platform,
    instagram: instagram ?? html.match(IG_RE)?.[1] ?? null,
    metaPixel: META_PIXEL.test(html),
    googleAds: GOOGLE_ADS.test(html),
    products: null,
    countMethod: null,
  };

  // Gate: only pay for catalog counting once we know there's a storefront to count.
  if (page && (platform || signals.instagram)) {
    const { products, method } = await countCatalog(origin, platform, html);
    signals.products = products;
    signals.countMethod = method;
  }

  cache.set(origin, signals);
  return signals;
}

export function enrichPlugin() {
  return {
    name: "leadradar-enrich",
    configureServer(server) {
      server.middlewares.use("/api/enrich", async (req, res) => {
        const website = new URL(req.url, "http://x").searchParams.get("url");
        const body = website ? await enrich(website) : { fetched: false };
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify(body));
      });
    },
  };
}
