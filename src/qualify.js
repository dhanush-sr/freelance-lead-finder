import { categoryFit } from "./shopTypes.js";

// Scoring model: three "can they buy" signals add up to a readiness score,
// then category fit multiplies it. Fit has to multiply rather than add — a
// supermarket with a 900-SKU Shopify store and live Meta ads is maximally
// ready to buy software and still has zero use for visual clothing search.
// ponytail: these numbers are a first guess against real shops, not a fitted
// model. They are meant to be edited after you call 20 leads and see who bites.
export const WEIGHTS = { storefront: 30, catalog: 25, marketing: 25 };
const MAX_READINESS = WEIGHTS.storefront + WEIGHTS.catalog + WEIGHTS.marketing;
const TIERS = { hot: 60, warm: 35 };

// Meta's Ad Library API needs a token and, outside the EU, only exposes
// political ads — so non-political Indian ads are not scriptable. This URL is
// the human fallback: one click, eyeball it, done.
const AD_LIBRARY_COUNTRY = "IN";
export const adLibraryUrl = (name) =>
  `https://www.facebook.com/ads/library/?active_status=all&ad_type=all&country=${AD_LIBRARY_COUNTRY}&q=${encodeURIComponent(name)}&search_type=keyword_unordered`;

function storefrontPoints(s) {
  if (s.platform && s.platform !== "payment-page") return 30;
  if (s.platform === "payment-page") return 18;
  if (s.instagram) return 20;
  return s.fetched ? 5 : 0; // a site that isn't a store still beats no site
}

function catalogPoints(products) {
  if (products == null) return 6; // unknown ≠ small: partial credit, don't bury it
  if (products >= 200) return 25;
  if (products >= 50) return 18;
  if (products >= 15) return 8;
  return 0;
}

export function scoreLead(lead, signals, shopType) {
  const s = signals ?? { fetched: false, platform: null, instagram: null, products: null };
  const fit = categoryFit(shopType, lead.name);

  const parts = {
    storefront: storefrontPoints(s),
    catalog: catalogPoints(s.products),
    marketing: s.metaPixel ? 25 : s.googleAds ? 10 : 0,
    fit,
  };
  const readiness = parts.storefront + parts.catalog + parts.marketing;
  const score = Math.round((readiness / MAX_READINESS) * 100 * fit);

  return {
    ...lead,
    signals: s,
    score,
    tier: score >= TIERS.hot ? "Hot" : score >= TIERS.warm ? "Warm" : "Cold",
    parts,
    why: [
      s.platform ? `${s.platform} store` : s.instagram ? "Instagram only" : "no storefront",
      s.products == null ? "catalog ?" : `~${s.products} products`,
      s.metaPixel ? "Meta pixel" : s.googleAds ? "Google Ads" : "no ad tags",
      `fit ${Math.round(fit * 100)}%`,
    ].join(" · "),
  };
}

// Runs after the Places pull, over the results already on screen. Cheap local
// checks first; a lead with no website never costs a network call.
export async function qualifyLeads(leads, shopType, onProgress, concurrency = 4) {
  const out = new Array(leads.length);
  let next = 0;
  let done = 0;

  async function worker() {
    while (next < leads.length) {
      const i = next++;
      const lead = leads[i];
      let signals = null;
      if (lead.website) {
        try {
          const res = await fetch(`/api/enrich?url=${encodeURIComponent(lead.website)}`);
          signals = await res.json();
        } catch {
          signals = null; // dev server down or offline: score on local signals alone
        }
      }
      out[i] = scoreLead(lead, signals, shopType);
      onProgress?.(++done, leads.length);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker));
  return out.sort((a, b) => b.score - a.score);
}
