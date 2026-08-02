import { Loader } from "@googlemaps/js-api-loader";

const API_KEY = import.meta.env.VITE_GOOGLE_API_KEY;

let librariesPromise = null;

// Loads required Maps JS libraries once and caches them.
function getLibraries() {
  if (!API_KEY) {
    return Promise.reject(
      new Error("Missing VITE_GOOGLE_API_KEY — add it to your .env file.")
    );
  }
  if (!librariesPromise) {
    const loader = new Loader({ apiKey: API_KEY, version: "weekly" });
    librariesPromise = Promise.all([
      loader.importLibrary("places"),
      loader.importLibrary("core")
    ]).then(([placesLib, coreLib]) => ({
      Place: placesLib.Place,
      LatLngBounds: coreLib.LatLngBounds,
      LatLng: coreLib.LatLng
    })).catch((err) => {
      librariesPromise = null; // allow retry on next search
      throw err;
    });
  }
  return librariesPromise;
}

function splitBounds(bounds, rows, cols, LatLngBounds, LatLng) {
  const sw = bounds.getSouthWest();
  const ne = bounds.getNorthEast();
  
  const latStep = (ne.lat() - sw.lat()) / rows;
  const lngStep = (ne.lng() - sw.lng()) / cols;
  
  const grid = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cellSw = new LatLng(sw.lat() + r * latStep, sw.lng() + c * lngStep);
      const cellNe = new LatLng(sw.lat() + (r + 1) * latStep, sw.lng() + (c + 1) * lngStep);
      grid.push(new LatLngBounds(cellSw, cellNe));
    }
  }
  return grid;
}

const FIELDS = [
  "id",
  "displayName",
  "formattedAddress",
  "location",
  "rating",
  "userRatingCount",
  "nationalPhoneNumber",
  "websiteURI",
  "googleMapsURI",
  "businessStatus",
];

// Runs a text search using Grid Tiling and returns normalized leads.
export async function searchShops({ location, shopType }) {
  const { Place, LatLngBounds, LatLng } = await getLibraries();
  
  // 1. Get the viewport of the location using Places API instead of Geocoder
  let viewport;
  try {
    const locRequest = {
      textQuery: location,
      fields: ["location", "viewport"],
      language: "en",
    };
    const { places } = await Place.searchByText(locRequest);
    if (!places || places.length === 0 || !places[0].viewport) {
      throw new Error("Could not find the bounding box for this location.");
    }
    viewport = places[0].viewport;
  } catch (err) {
    throw new Error("Location search failed: " + err.message);
  }

  // 2. Split the viewport into a 3x3 grid (9 regions)
  const gridBounds = splitBounds(viewport, 3, 3, LatLngBounds, LatLng);
  
  // Since we are strictly restricting the search to our grid cells, 
  // we just ask for the shop type (e.g. "Clothing") rather than "Clothing in Jayanagar".
  // This prevents the API from getting confused in edge cells.
  const query = shopType.label;

  // 3. Search each grid cell in parallel
  const searchPromises = gridBounds.map(async (bounds) => {
    try {
      const request = {
        textQuery: query,
        fields: FIELDS,
        includedType: shopType.type,
        locationRestriction: bounds,
        maxResultCount: 20,
        language: "en",
      };
      const { places } = await Place.searchByText(request);
      return places || [];
    } catch (e) {
      console.warn("Search failed for a grid cell:", e);
      return [];
    }
  });

  const gridResults = await Promise.all(searchPromises);
  
  // 4. Merge and Deduplicate by place ID
  const uniquePlacesMap = new Map();
  for (const placesList of gridResults) {
    for (const p of placesList) {
      if (!uniquePlacesMap.has(p.id)) {
        uniquePlacesMap.set(p.id, p);
      }
    }
  }

  return Array.from(uniquePlacesMap.values()).map(normalize);
}

function normalize(p) {
  return {
    id: p.id,
    name: p.displayName || "",
    address: p.formattedAddress || "",
    rating: p.rating ?? null,
    reviews: p.userRatingCount ?? null,
    phone: p.nationalPhoneNumber || "",
    website: p.websiteURI || "",
    status: p.businessStatus || "",
    // googleMapsURI opens the exact place on Google Maps.
    mapsUrl:
      p.googleMapsURI ||
      (p.location
        ? `https://www.google.com/maps/search/?api=1&query=${p.location.lat()},${p.location.lng()}&query_place_id=${p.id}`
        : ""),
  };
}
