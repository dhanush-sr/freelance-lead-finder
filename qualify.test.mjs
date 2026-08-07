// node qualify.test.mjs
import assert from "node:assert/strict";
import { scoreLead } from "./src/qualify.js";
import { SHOP_TYPES, categoryFit } from "./src/shopTypes.js";

const saree = SHOP_TYPES.find((t) => t.label === "Sarees / Ethnic Wear");
const grocery = SHOP_TYPES.find((t) => t.label === "Grocery / Supermarket");
const lead = (name) => ({ id: "x", name, website: "https://example.com" });

// Ideal customer: real store, big catalog, already paying Meta, right category.
const hot = scoreLead(
  lead("Anjali Silks"),
  { fetched: true, platform: "shopify", instagram: "anjalisilks", products: 420, metaPixel: true },
  saree
);
assert.equal(hot.tier, "Hot");
assert.equal(hot.score, 100);

// Instagram-only boutique with a modest catalog and no ad tags: worth a call, not a priority.
const warm = scoreLead(
  lead("Neha Boutique"),
  { fetched: true, platform: null, instagram: "nehaboutique", products: 60 },
  saree
);
assert.equal(warm.tier, "Warm");

// No website at all — never reaches the network, never above Cold.
assert.equal(scoreLead(lead("Lakshmi Cloth Store"), null, saree).tier, "Cold");

// Wrong category can't be rescued by a perfect storefront — fit multiplies.
assert.equal(
  scoreLead(lead("FreshMart"), { fetched: true, platform: "shopify", products: 800, metaPixel: true }, grocery).tier,
  "Cold"
);

// Unknown catalog gets partial credit, never a zero that buries a real store.
const unknown = scoreLead(lead("Zari Studio"), { fetched: true, platform: "wix", products: null }, saree);
assert.ok(unknown.parts.catalog > 0 && unknown.parts.catalog < 18);

// Name overrides the category the search happened to run under.
assert.ok(categoryFit(saree, "Sri Uniform House") < categoryFit(saree, "Sri Silks"));
assert.equal(categoryFit(grocery, "Anything"), 0);

console.log("ok");
