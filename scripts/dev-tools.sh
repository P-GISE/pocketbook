#!/usr/bin/env bash
set -euo pipefail
dugout_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$dugout_root"
export npm_config_cache="$dugout_root/.tools/cache/npm"
export UV_CACHE_DIR="$dugout_root/.tools/cache/uv"
export XDG_CACHE_HOME="$dugout_root/.tools/cache"
export XDG_DATA_HOME="$dugout_root/.tools/data"
export XDG_CONFIG_HOME="$dugout_root/.tools/config"
export DO_NOT_TRACK=1
export HEADROOM_CONFIG_DIR="$dugout_root/.tools/headroom-state/config"
export HEADROOM_WORKSPACE_DIR="$dugout_root/.tools/headroom-state"
export TIKTOKEN_CACHE_DIR="$dugout_root/.tools/cache/tiktoken"
tool="${1:-help}"
if [[ $# -gt 0 ]]; then shift; fi
case "$tool" in
  codegraph) exec tools/node/node_modules/.bin/codegraph "$@" ;;
  headroom) exec .tools/headroom/bin/headroom "$@" ;;
  strix) exec .tools/strix/bin/strix "$@" ;;
  omniroute)
    export DATA_DIR="$dugout_root/.tools/omniroute"
    export OMNIROUTE_SERVER_HOST=127.0.0.1
    exec tools/node/node_modules/.bin/omniroute "$@" ;;
  lazycodex) exec tools/node/node_modules/.bin/lazycodex-ai "$@" ;;
  check)
    tools/node/node_modules/.bin/codegraph --version
    tools/node/node_modules/.bin/omniroute --version
    tools/node/node_modules/.bin/lazycodex-ai --version
    .tools/headroom/bin/python -c 'from importlib.metadata import version; print("headroom-ai", version("headroom-ai"))'
    .tools/strix/bin/python -c 'from importlib.metadata import version; print("strix-agent", version("strix-agent"))'
    ;;
  *) printf 'Usage: bash scripts/dev-tools.sh {check|codegraph|headroom|strix|omniroute|lazycodex} [args...]\n' ;;
esac
