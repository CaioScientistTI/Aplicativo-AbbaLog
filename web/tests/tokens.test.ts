import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

// cwd = web/ ao rodar npm run test:offline
const css = readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8");
const ts = readFileSync(join(process.cwd(), "src/design-system/tokens.ts"), "utf8");

test("tokens.ts e tokens.css concordam na paleta da marca", () => {
  for (const hex of ["#ffd400", "#06264d", "#0b1f38", "#0877b8", "#0b131e", "#f7faff"]) {
    assert.ok(css.toLowerCase().includes(hex), `tokens.css sem ${hex}`);
    assert.ok(ts.toLowerCase().includes(hex), `tokens.ts sem ${hex}`);
  }
});

test("um único amarelo: nenhum segundo amarelo no src", () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
    );
  for (const file of walk(join(process.cwd(), "src"))) {
    if (!/\.(tsx|css)$/.test(file)) continue;
    const body = readFileSync(file, "utf8").toLowerCase();
    assert.ok(!body.includes("#ffe45c"), `${file} com segundo amarelo`);
  }
});

test("sem hex solto em telas (só tokens, themeColor e vitrine documentada)", () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
    );
  const allow = ["layout.tsx", "VitrineA2.tsx", "tokens.css"];
  for (const file of walk(join(process.cwd(), "src"))) {
    if (!/\.(tsx|css)$/.test(file)) continue;
    if (allow.some((a) => file.endsWith(a))) continue;
    const body = readFileSync(file, "utf8");
    // fallback do Leaflet resolve token em runtime: tokenColor("--x","#hex")
    const withoutFallback = body.replace(/tokenColor\("[^"]+",\s*"#[0-9a-fA-F]+"\)/g, "");
    const loose = withoutFallback.match(/#[0-9a-fA-F]{3,8}\b/g);
    assert.equal(loose, null, `${file} hex solto: ${loose}`);
  }
});
