// UI label → primary Google Places type.
// The label is also used as a keyword in the text query for better matches.
//
// `fit` (0–1) is signal 4: how much visual variety the category carries, i.e.
// how much a visual-search product is worth to them. Ethnic/designer wear has
// huge design variety; uniforms and innerwear do not.
export const SHOP_TYPES = [
  { label: "Sarees / Ethnic Wear", type: "clothing_store", fit: 1 },
  { label: "Boutique / Designer Wear", type: "clothing_store", fit: 1 },
  { label: "Western Wear", type: "clothing_store", fit: 0.9 },
  { label: "Footwear", type: "shoe_store", fit: 0.85 },
  { label: "Jewellery / Accessories", type: "jewelry_store", fit: 0.8 },
  { label: "Clothing", type: "clothing_store", fit: 0.6 },
  { label: "Grocery / Supermarket", type: "grocery_store", fit: 0 },
  { label: "Supermarket", type: "supermarket", fit: 0 },
  { label: "Pharmacy / Medical", type: "pharmacy", fit: 0 },
  { label: "Electronics", type: "electronics_store", fit: 0 },
  { label: "Hardware", type: "hardware_store", fit: 0 },
  { label: "Restaurant", type: "restaurant", fit: 0 },
  { label: "Cafe", type: "cafe", fit: 0 },
  { label: "Convenience Store", type: "convenience_store", fit: 0 },
  { label: "Beauty Salon", type: "beauty_salon", fit: 0 },
  { label: "Furniture", type: "furniture_store", fit: 0 },
  { label: "Bakery", type: "bakery", fit: 0 },
  { label: "Book Store", type: "book_store", fit: 0 },
  { label: "Pet Store", type: "pet_store", fit: 0 },
  { label: "Any Store", type: "store", fit: 0.3 },
];

// The shop's own name is free evidence and often sharper than the category the
// search was run under — "Uniform House" under "Clothing" is not a lead.
const NAME_UP = /saree|salwar|lehenga|kurti|ethnic|boutique|designer|couture|fashion|style|trend|apparel|collection|wardrobe|closet|attire|silk|bridal|footwear|shoe|handbag|jewel/i;
const NAME_DOWN = /uniform|hosiery|innerwear|banian|wholesale|mill|fabric|cloth house|tailor|dry clean|alteration|laundry/i;

export function categoryFit(shopType, name = "") {
  let fit = shopType?.fit ?? 0;
  if (NAME_UP.test(name)) fit += 0.25;
  if (NAME_DOWN.test(name)) fit -= 0.4;
  return Math.max(0, Math.min(1, fit));
}
