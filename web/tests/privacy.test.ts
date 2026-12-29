import assert from "node:assert/strict";
import test from "node:test";
import { maskPhone } from "../src/lib/privacy";

test("mascara telefone mantendo só final", () => {
  assert.equal(maskPhone("(19) 98765-4321"), "•• •••••-4321");
  assert.equal(maskPhone("123"), "Telefone protegido");
});
