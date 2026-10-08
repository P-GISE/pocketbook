# DUGOUT development environment

Use Korean for user-facing explanations unless requested otherwise.

## Setup and checks

- Install pinned development tools: `bash scripts/setup-dev-tools.sh`.
- Check CLI versions: `bash scripts/dev-tools.sh check`.
- Verify the MCP tools: `.tools/headroom/bin/python scripts/verify-dev-tools.py`.
- Initialize code navigation: `bash scripts/dev-tools.sh codegraph init`.
- The cloud task already has an isolated checkout. Use it; create a worktree only when the user requests one.

## Tool selection

- Product discovery, strategy, PRDs, roadmaps: use the relevant PM skill in `.agents/skills/`.
- Development planning, debugging, and verification: use Superpowers. When already supplied by the host, use that installation and avoid duplicate workflow execution.
- Small changes and simplification: use Ponytail skills when relevant. Task requirements and correctness take priority over reducing code.
- Code navigation: prefer CodeGraph for indexed source; use normal file search when the graph is empty or incomplete.
- Large repetitive tool output: use Headroom compression and retrieve originals before relying on omitted details. MCP mode compresses explicit calls; it does not automatically proxy all model traffic.
- OmniRoute: run `bash scripts/dev-tools.sh omniroute serve --no-open`; data stays under `.tools/omniroute/`. Select and authenticate a provider before relying on remote inference.
- Strix: installed CLI and security skills are available. A live scan needs a selected LLM provider/key and Docker. Use a scoped project target and a budget chosen for the task.
- LazyCodex: `init-deep`, `ulw-plan`, and `review-work` are installed as project skills; the pinned CLI is available via `bash scripts/dev-tools.sh lazycodex`. Full integration uses `install --no-tui --no-codex-autonomous` in a writable local Codex installation. This cloud host protects its Codex home, so full hooks and agent roles are not installed here.

Read `docs/development-tools.md` for tool roles and limitations. Versions and upstream revisions are recorded in `tools/`.
