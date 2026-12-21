/**
 * TMDB metadata lookup. A static, server-less demo cannot call TMDB safely: the read token would have to ship inside the page.
 * So the title editor offers local sample suggestions only. To use live TMDB, call it from your own backend and return the same shape.
 */
const FIXTURES = [
  { externalId: "fx-1", name: "Monsoon Letters", synopsis: "Fixture suggestion: a postman carries letters across a flooded district.", year: 2024, genres: ["Drama"], language: "Hindi", type: "movie" },
  { externalId: "fx-2", name: "Harbour Nights", synopsis: "Fixture suggestion: dockworkers uncover a smuggling ring.", year: 2023, genres: ["Crime", "Thriller"], language: "English", type: "series" },
  { externalId: "fx-3", name: "The Kite Season", synopsis: "Fixture suggestion: two rival kite-makers fall for each other.", year: 2022, genres: ["Romance"], language: "Hindi", type: "movie" },
];

export const tmdbEnabled = () => false;

export async function tmdbSearch(q) {
  const items = FIXTURES.filter((f) => !q || f.name.toLowerCase().includes(q.toLowerCase())).slice(0, 5);
  return { source: "fixture", note: "Live TMDB search needs a backend, so this demo shows local sample suggestions.", items };
}
