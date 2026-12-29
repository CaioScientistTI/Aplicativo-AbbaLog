import assert from "node:assert/strict";
import test from "node:test";
import { normalizeBrazilWhatsappDigits } from "../src/lib/site-data";

test("normaliza WhatsApp BR sem DDI e sem nono digito", () => {
  assert.equal(normalizeBrazilWhatsappDigits("19991689800"), "5519991689800");
  assert.equal(normalizeBrazilWhatsappDigits("1994784183"), "5519994784183");
  assert.equal(normalizeBrazilWhatsappDigits("+55 (19) 99168-9800"), "5519991689800");
});
