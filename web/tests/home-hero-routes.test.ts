import assert from "node:assert/strict";
import test from "node:test";
import { HOME_HERO_ROUTES } from "../src/lib/home-hero-routes";
import { ROUTE_PAGES } from "../src/lib/seo-pages";

test("hero Rota Viva aponta só para páginas de rota existentes", () => {
  const routePaths = new Set(ROUTE_PAGES.map((page) => page.path));

  assert.equal(HOME_HERO_ROUTES.length, 6);
  assert.equal(new Set(HOME_HERO_ROUTES.map((route) => route.id)).size, 6);
  assert.equal(new Set(HOME_HERO_ROUTES.map((route) => route.href)).size, 6);

  for (const route of HOME_HERO_ROUTES) {
    assert.ok(routePaths.has(route.href), route.href);
    assert.match(route.path, /^M356 252 Q/);
    assert.ok(route.x > 0 && route.x < 640, route.id);
    assert.ok(route.y > 0 && route.y < 360, route.id);
    assert.doesNotMatch(route.note, /R\$\s?\d|prazo garantido|entrega em \d/i);
  }
});
