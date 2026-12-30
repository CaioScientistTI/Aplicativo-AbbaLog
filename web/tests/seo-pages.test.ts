import assert from "node:assert/strict";
import test from "node:test";
import { ALL_SEO_PAGES, GUIDE_PAGES, ROUTE_PAGES } from "../src/lib/seo-pages";

test("páginas SEO: hub, frete, 6 rotas e 4 guias com paths únicos", () => {
  assert.equal(ROUTE_PAGES.length, 6);
  assert.equal(GUIDE_PAGES.length, 4);
  assert.equal(ALL_SEO_PAGES.length, 12);
  assert.equal(new Set(ALL_SEO_PAGES.map((p) => p.path)).size, 12);
  for (const page of ALL_SEO_PAGES) {
    assert.ok(page.title.length > 20, page.path);
    assert.ok(page.description.length > 60, page.path);
    assert.ok(page.faqs.length >= 1, page.path);
    assert.doesNotMatch(`${page.title} ${page.lead}`, /R\$\s?\d/, `sem preço inventado: ${page.path}`);
  }
});
