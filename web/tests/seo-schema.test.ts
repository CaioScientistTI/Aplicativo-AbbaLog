import assert from "node:assert/strict";
import test from "node:test";
import { buildLocalBusinessSchema, buildPageMetadata } from "../src/lib/seo";

interface SchemaShape {
  address: {
    postalCode: string;
    addressLocality: string;
    addressRegion: string;
    addressCountry: string;
    streetAddress: string;
  };
  geo: { "@type": string; latitude: number; longitude: number };
  hasMap: string;
  contactPoint: unknown[];
  telephone: string;
}

interface MetaShape {
  verification?: { google?: string; other?: Record<string, string> };
}

test("schema LocalBusiness: NAP completo com CEP, geo e contato", () => {
  const schema = buildLocalBusinessSchema() as unknown as SchemaShape;
  assert.equal(schema.address.postalCode, "13069-129");
  assert.equal(schema.address.addressLocality, "Campinas");
  assert.equal(schema.address.addressRegion, "SP");
  assert.equal(schema.address.addressCountry, "BR");
  assert.ok(schema.address.streetAddress.includes("R. Armando de Campos, 420"));
  assert.equal(schema.geo["@type"], "GeoCoordinates");
  assert.ok(Math.abs(schema.geo.latitude - -22.844535) < 1e-9);
  assert.ok(Math.abs(schema.geo.longitude - -47.15528) < 1e-9);
  assert.ok(schema.hasMap.includes("google.com/maps"));
  assert.equal(schema.contactPoint.length, 2);
  // NAP canônico: WhatsApp comercial primário exato, sem número antigo.
  delete process.env.NEXT_PUBLIC_WHATSAPP_PRIMARY;
  const fresh = buildLocalBusinessSchema() as unknown as SchemaShape;
  assert.equal(fresh.telephone, "+5519991689800");
});

test("metadata: sem token de verificação, nenhuma meta é emitida", () => {
  delete process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;
  delete process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION;
  const meta = buildPageMetadata({ title: "t", description: "d", path: "/" }) as MetaShape;
  assert.equal(meta.verification, undefined);
});

test("metadata: tokens por env viram meta google/msvalidate", () => {
  process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION = "token-google-teste";
  process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION = "token-bing-teste";
  try {
    const meta = buildPageMetadata({ title: "t", description: "d", path: "/" }) as MetaShape;
    assert.equal(meta.verification?.google, "token-google-teste");
    assert.equal(meta.verification?.other?.["msvalidate.01"], "token-bing-teste");
  } finally {
    delete process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;
    delete process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION;
  }
});
