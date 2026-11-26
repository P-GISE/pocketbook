#!/usr/bin/env bash
set -euo pipefail
dugout_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$dugout_root"
export npm_config_cache="$dugout_root/.tools/cache/npm"
export UV_CACHE_DIR="$dugout_root/.tools/cache/uv"
export UV_PYTHON_INSTALL_DIR="$dugout_root/.tools/python"
mkdir -p .tools
npm ci --prefix tools/node --no-audit --no-fund
for tool in headroom strix; do
  if [[ ! -x ".tools/$tool/bin/python" ]]; then
    uv venv --python 3.12 ".tools/$tool"
  fi
  uv pip install --python ".tools/$tool/bin/python" --require-hashes -r "tools/$tool.lock.txt"
done
printf 'DUGOUT development tools installed. Run: bash scripts/dev-tools.sh check\n'
