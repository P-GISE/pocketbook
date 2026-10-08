# DUGOUT 프로젝트 가이드

## 작업 시작·종료 규칙

- 이 저장소의 루트 `AGENTS.md`를 **프로젝트 가이드**라고 지칭한다. 파일명은 Codex가 읽는 `AGENTS.md`로 유지한다.
- 모든 작업을 시작하기 전에 프로젝트 가이드를 읽고 현재 규칙, 작업 상태, 관련 문서를 확인한다. 하위 디렉터리의 `AGENTS.md`가 있으면 해당 작업 범위의 규칙도 읽는다.
- 작업을 끝내기 전에 프로젝트 가이드를 업데이트한다. 이번 작업에서 확정된 결정, 작업 방식·구조의 변경, 검증 결과와 미완료 사항, 다음 작업에 필요한 정보를 반영한다.
- 상세 설계는 해당 번호 문서, 검증 근거는 `10_파일_점검_현황.md`, 작업 상태는 `99_해야할일..md`에 기록하고 프로젝트 가이드에서는 연결한다. 변경할 상시 규칙이 없는 작업도 아래 최근 작업 기록을 갱신한다.
- 프로젝트 가이드와 관련 문서의 내용이 실제 작업 결과와 일치하는지 확인한 뒤 작업 종료 결과를 보고한다.

## 최근 작업 기록

- 날짜: 2026-10-08 (한국 시간).
- 반영 내용: `AGENTS.md`의 명칭을 프로젝트 가이드로 정하고 작업 시작 전 읽기·종료 전 업데이트 규칙을 추가했다.
- 검증: `python scripts/check-docs.py` 통과(문서 12개·로컬 링크 74개), `git diff --check` 통과. 상세 기록은 `10_파일_점검_현황.md`에 있다.
- 다음 작업: `99_해야할일..md`의 TASK-001부터 제품 목적과 대상 사용자를 정한다. 제품 설계는 아직 미정이다.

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
