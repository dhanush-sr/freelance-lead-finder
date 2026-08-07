export function toCSV(rows) {
  const headers = [
    "Name",
    "Address",
    "Rating",
    "Reviews",
    "Phone",
    "Website",
    "Status",
    "Maps URL",
    "Tier",
    "Score",
    "Storefront",
    "Products",
    "Instagram",
    "Ad tags",
  ];
  const escape = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [headers.join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.name,
        r.address,
        r.rating,
        r.reviews,
        r.phone,
        r.website,
        r.status,
        r.mapsUrl,
        r.tier,
        r.score,
        r.signals?.platform,
        r.signals?.products,
        r.signals?.instagram,
        [r.signals?.metaPixel && "meta", r.signals?.googleAds && "google"]
          .filter(Boolean)
          .join(" "),
      ]
        .map(escape)
        .join(",")
    );
  }
  return lines.join("\n");
}

export function downloadCSV(filename, rows) {
  const blob = new Blob([toCSV(rows)], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
