#!/usr/bin/env python3
"""Varredura de segredos em arquivos versionados (gratuita, sem rede).

Falha se encontrar chave privada, token conhecido ou atribuição de segredo
com valor real. Placeholders de teste/exemplo são ignorados por allowlist
explícita e curta.
"""
from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PATTERNS = [
    ("private-key", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")),
    ("aws-access-key", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("github-token", re.compile(r"\bgh[pousr]_[A-Za-z0-9]{36,}\b")),
    ("generic-secret", re.compile(
        r"(?i)\b(?:api[_-]?key|secret|password|passwd|token)\b\s*[:=]\s*[\"']([^\"'\s]{16,})[\"']")),
]
ALLOW = ("test-only", "ci-test-only", "example", "placeholder", "xxxx", "[PREENCHER]",
         "process.env", "os.environ", "getenv", "BOOTSTRAP_TEST_SECRET", "example.com")
SKIP_SUFFIXES = {".png", ".jpg", ".jpeg", ".webp", ".ico", ".pdf", ".lock"}
SKIP_FILES = {"package-lock.json", "secret_scan.py"}


def main() -> int:
    files = subprocess.check_output(
        ["git", "ls-files"], cwd=ROOT, text=True).splitlines()
    findings = []
    for rel in files:
        path = ROOT / rel
        if path.suffix.lower() in SKIP_SUFFIXES or path.name in SKIP_FILES:
            continue
        try:
            text = path.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        for lineno, line in enumerate(text.splitlines(), 1):
            if any(marker in line for marker in ALLOW):
                continue
            for name, pattern in PATTERNS:
                if pattern.search(line):
                    findings.append(f"{rel}:{lineno} [{name}]")
    if findings:
        print("Segredos potenciais encontrados (valor omitido):")
        print("\n".join(findings))
        return 1
    print(f"secret-scan: nenhum segredo em {len(files)} arquivos versionados.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
