// Open-Food-Facts-Mock für E2E: node tests/e2e/support/off-mock.mjs, dann OPEN_FOOD_FACTS_BASE_URL=http://127.0.0.1:4010 und E2E_OFF_MOCK=1.
import http from "node:http";
const prods = [
  { code: "4000000000011", product_name_de: "Haferflocken zart", brands: "Testmühle", countries_tags: ["en:germany"], serving_quantity: 40, serving_size: "40 g", nutriments: { "energy-kcal_100g": 372, proteins_100g: 13.5, carbohydrates_100g: 58.7, fat_100g: 7, fiber_100g: 10 } },
  { code: "4000000000028", product_name_de: "Haferflocken kernig", brands: "Testmühle", countries_tags: ["en:germany"], nutriments: { "energy-kcal_100g": 368, proteins_100g: 13.1, carbohydrates_100g: 59, fat_100g: 6.7, fiber_100g: 9.8 } },
  { code: "8690000000035", product_name_de: "Bio Haferflocken Vollkorn", brands: "Beispiel Bio", countries_tags: ["en:turkey"], nutriments: { "energy-kcal_100g": 360, proteins_100g: 12.5, carbohydrates_100g: 60, fat_100g: 6.5, fiber_100g: 10 } },
];
http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  res.setHeader("content-type", "application/json");
  if (u.pathname === "/cgi/search.pl") { const q = (u.searchParams.get("search_terms") || "").toLowerCase(); return res.end(JSON.stringify({ products: prods.filter(p => (p.product_name_de + " " + p.brands).toLowerCase().includes(q.split(" ")[0])) })); }
  const m = u.pathname.match(/\/api\/v2\/product\/(\d+)\.json/);
  if (m) { const p = prods.find(x => x.code === m[1]); if (!p) { res.statusCode = 404; return res.end("{}"); } return res.end(JSON.stringify({ status: 1, product: p })); }
  res.statusCode = 404; res.end("{}");
}).listen(4010);
