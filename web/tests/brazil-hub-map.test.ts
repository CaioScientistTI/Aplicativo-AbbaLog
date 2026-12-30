import assert from "node:assert/strict";
import test from "node:test";
import {
  BRAZIL_OUTLINE,
  BRAZIL_VIEW,
  HUB_CAMPINAS,
  HUB_DESTINATIONS,
  brazilOutlinePath,
  projectBrazil,
} from "../src/lib/brazil-hub-map";

test("hub e destinos têm coordenadas reais dentro do Brasil", () => {
  for (const city of [HUB_CAMPINAS, ...HUB_DESTINATIONS]) {
    assert.ok(city.lat >= BRAZIL_VIEW.minLat && city.lat <= BRAZIL_VIEW.maxLat, city.name);
    assert.ok(city.lng >= BRAZIL_VIEW.minLng && city.lng <= BRAZIL_VIEW.maxLng, city.name);
  }
  // Campinas/SP e São Paulo/SP nas posições conhecidas (não invertidas).
  assert.ok(Math.abs(HUB_CAMPINAS.lat + 22.9056) < 0.01);
  const sp = HUB_DESTINATIONS.find((c) => c.name === "São Paulo")!;
  assert.ok(sp.lat < HUB_CAMPINAS.lat && sp.lng > HUB_CAMPINAS.lng);
  const manaus = HUB_DESTINATIONS.find((c) => c.name === "Manaus")!;
  assert.ok(manaus.lat > HUB_CAMPINAS.lat && manaus.lng < HUB_CAMPINAS.lng);
});

test("contorno cobre os extremos do país e projeta dentro do viewBox", () => {
  const lats = BRAZIL_OUTLINE.map(([lat]) => lat);
  const lngs = BRAZIL_OUTLINE.map(([, lng]) => lng);
  assert.ok(Math.max(...lats) > 5, "extremo norte");
  assert.ok(Math.min(...lats) < -33, "extremo sul");
  assert.ok(Math.min(...lngs) < -73, "extremo oeste");
  assert.ok(Math.max(...lngs) > -35, "extremo leste");
  for (const [lat, lng] of BRAZIL_OUTLINE) {
    const { x, y } = projectBrazil(lat, lng);
    assert.ok(x >= 0 && x <= 420 && y >= 0 && y <= 400, `${lat},${lng}`);
  }
  const path = brazilOutlinePath();
  assert.ok(path.startsWith("M") && path.endsWith("Z"));
  // Norte projeta acima do Sul; leste à direita do oeste.
  assert.ok(projectBrazil(5, -60).y < projectBrazil(-33, -53).y);
  assert.ok(projectBrazil(-8, -35).x > projectBrazil(-8, -73).x);
});

import { fallbackLabel } from "../src/lib/brazil-hub-map";

test("rótulos do fallback não se sobrepõem (caixa estimada do texto)", () => {
  const boxes = [HUB_CAMPINAS, ...HUB_DESTINATIONS.filter((c) => c.label)].map((city) => {
    const { x, y, anchor } = fallbackLabel(city);
    const w = city.name.length * 6.8;
    const left = anchor === "end" ? x - w : anchor === "middle" ? x - w / 2 : x;
    return { name: city.name, left, right: left + w, top: y - 11, bottom: y + 3 };
  });
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      const overlap = a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      assert.ok(!overlap, `rótulos colidem: ${a.name} x ${b.name}`);
    }
  }
});

test("tooltips Leaflet não colidem no zoom inicial (Mercator, containers reais)", () => {
  const merc = (lat: number, lng: number, z: number) => {
    const s = 256 * 2 ** z;
    const r = (lat * Math.PI) / 180;
    return {
      x: ((lng + 180) / 360) * s,
      y: (0.5 - Math.log((1 + Math.sin(r)) / (1 - Math.sin(r))) / (4 * Math.PI)) * s,
    };
  };
  const labeled = [
    { ...HUB_CAMPINAS, shortLabel: "Campinas" },
    ...HUB_DESTINATIONS.filter((c) => c.label),
  ];
  for (const [W, H] of [[584, 420], [403, 420], [390, 420], [360, 331], [320, 294], [280, 331], [240, 294]] as const) {
    const pts = BRAZIL_OUTLINE.map(([lat, lng]) => merc(lat, lng, 0));
    const bw = Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x));
    const bh = Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y));
    // fitBounds com padding 10 e zoomSnap 0.25 (floor), como no componente.
    const zFit = Math.min(Math.log2((W - 20) / bw), Math.log2((H - 20) / bh));
    const z = Math.floor(zFit / 0.25) * 0.25;
    const cx = ((Math.min(...pts.map((p) => p.x)) + Math.max(...pts.map((p) => p.x))) / 2) * 2 ** z;
    const cy = ((Math.min(...pts.map((p) => p.y)) + Math.max(...pts.map((p) => p.y))) / 2) * 2 ** z;
    const narrow = W < 400;
    const boxes = labeled
      .filter((c) => c.leafletPermanent !== false && !(narrow && (c.name === "São Paulo" || c.name === "Curitiba")))
      .map((city) => {
        const p = merc(city.lat, city.lng, z);
        const x = p.x + W / 2 - cx;
        const y = p.y + H / 2 - cy;
        const text = city.shortLabel ?? city.name;
        const w = text.length * 6.2 + 18;
        const h = 24;
        const side = city.labelSide ?? "right";
        if (side === "left") return { name: text, l: x - 6 - w, r: x - 6, t: y - h / 2, b: y + h / 2 };
        if (side === "right") return { name: text, l: x + 6, r: x + 6 + w, t: y - h / 2, b: y + h / 2 };
        if (side === "top") return { name: text, l: x - w / 2, r: x + w / 2, t: y - 6 - h, b: y - 6 };
        return { name: text, l: x - w / 2, r: x + w / 2, t: y + 6, b: y + 6 + h };
      });
    for (const box of boxes) {
      assert.ok(box.l >= -2 && box.r <= W + 2, `${W}x${H}: rótulo ${box.name} cortado no frame`);
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        assert.ok(
          !(a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b),
          `${W}x${H} zoom ${z}: tooltips colidem ${a.name} x ${b.name}`,
        );
      }
    }
  }
});
