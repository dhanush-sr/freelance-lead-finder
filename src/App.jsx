import { useState } from "react";
import { SHOP_TYPES } from "./shopTypes";
import { searchShops } from "./googlePlaces";
import { downloadCSV } from "./csv";
import { qualifyLeads, adLibraryUrl } from "./qualify";

export default function App() {
  const [location, setLocation] = useState("");
  const [typeIndex, setTypeIndex] = useState(0);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const [filterQuery, setFilterQuery] = useState("");
  const [strictArea, setStrictArea] = useState(true);
  const [searchedLocation, setSearchedLocation] = useState("");
  const [qualifying, setQualifying] = useState("");
  const [hotOnly, setHotOnly] = useState(false);

  async function handleSearch(e) {
    e.preventDefault();
    if (!location.trim()) {
      setError("Enter an area or address first.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const shopType = SHOP_TYPES[typeIndex];
      const leads = await searchShops({ location: location.trim(), shopType });
      setResults(leads);
      setSearchedLocation(location.trim());
      setFilterQuery("");
      setSearched(true);
    } catch (err) {
      setError(err.message || "Search failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleQualify(leads) {
    setQualifying(`Qualifying 0/${leads.length}…`);
    const scored = await qualifyLeads(leads, SHOP_TYPES[typeIndex], (done, total) =>
      setQualifying(`Qualifying ${done}/${total}…`)
    );
    // Only the visible (area-filtered) leads get enriched, so merge them back
    // instead of replacing — toggling "strict area" off must not lose the rest.
    const byId = new Map(scored.map((r) => [r.id, r]));
    setResults((prev) =>
      prev.map((r) => byId.get(r.id) ?? r).sort((a, b) => (b.score ?? -1) - (a.score ?? -1))
    );
    setQualifying("");
  }

  return (
    <div className="app">
      <header>
        <h1>🛍️ Shop Leads Finder</h1>
        <p className="sub">
          Find shops in an area to reach out to. Click a name to open it in
          Google Maps.
        </p>
      </header>

      <form className="search" onSubmit={handleSearch}>
        <div className="field grow">
          <label>Area / Address</label>
          <input
            type="text"
            placeholder="e.g. Koramangala, Bangalore"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
        </div>
        <div className="field">
          <label>Shop type</label>
          <select
            value={typeIndex}
            onChange={(e) => setTypeIndex(Number(e.target.value))}
          >
            {SHOP_TYPES.map((t, i) => (
              <option key={t.type + i} value={i}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" disabled={loading}>
          {loading ? "Searching…" : "Search"}
        </button>
      </form>

      {error && <div className="error">{error}</div>}

      {results.length > 0 && (() => {
        // Client-side area filter: only keep results whose address mentions the searched location
        const areaFiltered = strictArea && searchedLocation
          ? results.filter((r) => {
              const addr = (r.address || "").toLowerCase();
              // Match the first word/phrase of the location (e.g. "Jayanagar" from "Jayanagar, Bangalore")
              const areaKeyword = searchedLocation.split(",")[0].trim().toLowerCase();
              return addr.includes(areaKeyword);
            })
          : results;

        // Search bar filter
        const tierFiltered = hotOnly
          ? areaFiltered.filter((r) => r.tier === "Hot" || r.tier === "Warm")
          : areaFiltered;

        const fq = filterQuery.toLowerCase();
        const filtered = fq
          ? tierFiltered.filter((r) =>
              (r.name || "").toLowerCase().includes(fq) ||
              (r.address || "").toLowerCase().includes(fq) ||
              (r.phone || "").toLowerCase().includes(fq)
            )
          : tierFiltered;

        return (
          <>
            <div className="toolbar">
              <span>{filtered.length} of {results.length} shops shown</span>
              <div className="toolbar-actions">
                <label className="area-toggle">
                  <input
                    type="checkbox"
                    checked={strictArea}
                    onChange={(e) => setStrictArea(e.target.checked)}
                  />
                  Strict area only
                </label>
                <label className="area-toggle">
                  <input
                    type="checkbox"
                    checked={hotOnly}
                    onChange={(e) => setHotOnly(e.target.checked)}
                  />
                  Hot + Warm only
                </label>
                <button
                  className="ghost"
                  disabled={Boolean(qualifying)}
                  onClick={() => handleQualify(areaFiltered)}
                >
                  {qualifying || "⚡ Qualify leads"}
                </button>
                <button
                  className="ghost"
                  onClick={() =>
                    downloadCSV(
                      `leads-${SHOP_TYPES[typeIndex].type}.csv`,
                      filtered
                    )
                  }
                >
                  ⬇ Export CSV
                </button>
              </div>
            </div>

            <div className="filter-bar">
              <input
                type="text"
                placeholder="🔍 Filter results by name, address, or phone…"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
              />
            </div>

            <div className="results">
              {filtered.map((r) => (
                <div className="card" key={r.id}>
                  <div className="card-head">
                    <a href={r.mapsUrl} target="_blank" rel="noreferrer">
                      {r.name}
                    </a>
                    {r.tier && (
                      <span className={`tier tier-${r.tier.toLowerCase()}`}>
                        {r.tier} · {r.score}
                      </span>
                    )}
                    {r.rating != null && (
                      <span className="rating">
                        ★ {r.rating} <small>({r.reviews})</small>
                      </span>
                    )}
                  </div>
                  <div className="addr">{r.address}</div>
                  <div className="meta">
                    {r.phone && <span>📞 {r.phone}</span>}
                    {r.website && (
                      <a href={r.website} target="_blank" rel="noreferrer">
                        🌐 Website
                      </a>
                    )}
                    {r.signals?.instagram && (
                      <a
                        href={`https://instagram.com/${r.signals.instagram}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        📸 @{r.signals.instagram}
                      </a>
                    )}
                    {r.tier && (
                      <a href={adLibraryUrl(r.name)} target="_blank" rel="noreferrer">
                        📣 Ad Library
                      </a>
                    )}
                    {r.status && r.status !== "OPERATIONAL" && (
                      <span className="closed">{r.status}</span>
                    )}
                  </div>
                  {r.why && <div className="why">{r.why}</div>}
                </div>
              ))}
            </div>

            {filtered.length === 0 && (
              <p className="empty">No results match your filter.</p>
            )}
          </>
        );
      })()}



      {searched && !loading && results.length === 0 && !error && (
        <p className="empty">No shops found. Try a broader area or type.</p>
      )}
    </div>
  );
}
