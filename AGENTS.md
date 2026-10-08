# DUGOUT development environment

Use Korean for user-facing explanations unless requested otherwise.

## Documentation workflow

- Start by reading `00_문서_가이드.md`, then the relevant entries in `99_해야할일..md` and `10_파일_점검_현황.md`.
- Keep the twelve numbered Korean documents at the repository root, including the exact filename `99_해야할일..md`.
- Route product scope to 01, requirements to 02, data to 03, API contracts to 04, business state transitions to 05, frontend to 06, backend to 07, operations to 08, risks to 09, evidence to 10, and tasks to 99. The document guide contains links, templates, completion criteria, and Superpowers skill mapping.
- Apply relevant Superpowers skills for discovery, planning, implementation, debugging, review, and verification. Reuse authorization already given for the task and avoid duplicate workflow execution.
- Separate confirmed facts, proposals, and unknowns. Do not invent product features or technology choices from the repository name. The development tools are not the product application.
- Link requirements, flows, entities, APIs, screens, risks, checks, and tasks by their IDs. Update affected documents alongside code or contract changes.
- Distinguish document approval, implementation progress, and executed verification. Record actual commands and outcomes in 10 before marking tasks complete in 99. Unknown product decisions remain open tasks; never claim unexecuted checks passed.
- Record user-facing dates in Asia/Seoul. Never write secret values in documentation.
- After editing the documentation, run `python scripts/check-docs.py` and record the actual result in 10. This checks document structure and links, not product behavior.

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
