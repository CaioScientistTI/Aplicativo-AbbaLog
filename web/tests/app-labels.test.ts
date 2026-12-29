import test from "node:test";
import assert from "node:assert/strict";
import { roleLabel, tariffLabel, tripStatusLabel } from "../src/lib/app-labels";
test("linguagem humana sem jargão interno", () => {
  assert.equal(tripStatusLabel("EM_ANDAMENTO"), "Em andamento");
  assert.equal(tripStatusLabel("CONCLUIDA"), "Concluída");
  assert.equal(roleLabel("ESCRITORIO"), "Escritório");
  assert.equal(tariffLabel(null), "Aguardando cálculo");
  assert.equal(tariffLabel(null), "Aguardando cálculo");
  assert.equal(tariffLabel("120.00"), "R$ 120.00");
});
