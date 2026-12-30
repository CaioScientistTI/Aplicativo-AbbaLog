#!/usr/bin/env python3
"""SBOM CycloneDX mínimo a partir de requirements.txt + package-lock.json.

Sem rede e sem ferramenta paga: lista componentes declarados/versionados.
Uso: python3 scripts/generate_sbom.py [saida.json]
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def python_components() -> list[dict]:
    out = []
    for line in (ROOT / "api/requirements.txt").read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        name = re.split(r"[<>=!~\[]", line)[0].strip()
        out.append({"type": "library", "name": name, "purl": f"pkg:pypi/{name.lower()}",
                    "properties": [{"name": "abbalog:declared", "value": line}]})
    return out


def node_components() -> list[dict]:
    lock = json.loads((ROOT / "web/package-lock.json").read_text())
    out = []
    for path, meta in sorted((lock.get("packages") or {}).items()):
        if not path.startswith("node_modules/") or not meta.get("version"):
            continue
        name = path.removeprefix("node_modules/")
        out.append({"type": "library", "name": name, "version": meta["version"],
                    "purl": f"pkg:npm/{name}@{meta['version']}"})
    return out


def main() -> int:
    components = python_components() + node_components()
    sbom = {
        "bomFormat": "CycloneDX", "specVersion": "1.5", "version": 1,
        "metadata": {"component": {"type": "application", "name": "abba-log",
                                   "description": "Site + app PWA + gestor + API Django"}},
        "components": components,
    }
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "sbom.cdx.json"
    target.write_text(json.dumps(sbom, indent=2, ensure_ascii=False) + "\n")
    print(f"SBOM: {len(components)} componentes -> {target}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
