# Pocketbook 개발 도구

2026-10-08 기준으로 요청한 8개 저장소의 README, 설치 안내, 패키지 정의 및 Codex 연동 방식을 확인했다. 당시 개발 도구 브랜치에는 애플리케이션 코드가 없었으며, 개발 도구와 프로젝트 스킬을 사용할 기반을 구성했다. API 키 없이 사용할 로컬 기능이 이번 설정 범위다.

| 도구 | 역할 | 설정 |
| --- | --- | --- |
| [Strix](https://github.com/usestrix/strix) | AI 보안 검사 | CLI 1.7.0, 보안 스킬 9개. 실제 검사는 Docker와 LLM 인증 필요 |
| [OmniRoute](https://github.com/diegosouzapw/OmniRoute) | 모델 라우팅 게이트웨이 | CLI 3.8.51, 로컬 실행 및 데이터 경로 구성 |
| [PM Skills](https://github.com/phuryn/pm-skills) | 제품 발견·전략·PRD·실행 | 프로젝트 스킬 69개. Claude 전용 슬래시 명령은 설치하지 않음 |
| [Ponytail](https://github.com/DietrichGebert/ponytail) | 작은 변경·코드 단순화·리뷰 | 프로젝트 스킬 6개 |
| [CodeGraph](https://github.com/colbymchenry/codegraph) | 코드 구조·참조 탐색 | CLI 1.6.2, 프로젝트 인덱스 및 Codex MCP |
| [LazyCodex](https://github.com/code-yeongyu/lazycodex) | 프로젝트 메모리·계획·리뷰 | 공식 배포 기반 CLI 5.1.24 및 `init-deep`, `ulw-plan`, `review-work` 스킬 |
| [Superpowers](https://github.com/obra/superpowers) | 계획·디버깅·검증 워크플로 | 프로젝트 스킬 15개. 호스트가 이미 제공하면 기존 설치를 사용 |
| [Headroom](https://github.com/headroomlabs-ai/headroom) | 반복 출력 압축·원문 복원 | CLI 0.40.0, MCP 모드 |

총 102개 스킬이 `.agents/skills/`에 있다. 새 Codex 세션에서 프로젝트 스킬을 검색할 수 있다. 원본 라이선스는 `tools/licenses/`, 확인한 Git 리비전과 스킬 목록은 `tools/sources.json`에 기록했다. LazyCodex 스킬은 해당 저장소가 안내하는 `oh-my-openagent` 배포 패키지 5.1.24에서 가져왔다.

## 설치 및 확인

필수 도구: Node.js 24 이상과 npm, uv, Python 3.12. Strix 실제 검사에는 실행 중인 Docker가 추가로 필요하다.

```bash
bash scripts/setup-dev-tools.sh
bash scripts/dev-tools.sh check
bash scripts/dev-tools.sh codegraph init
.tools/headroom/bin/python scripts/verify-dev-tools.py
```

Node 의존성은 `tools/node/package-lock.json`, Python 의존성은 `tools/headroom.lock.txt`, `tools/strix.lock.txt`로 고정했다. Python 설치는 SHA-256 해시를 검사한다. Headroom과 Strix는 서로 다른 가상환경을 사용한다.

런타임·캐시·로그·생성 키는 `.tools/`, Node 패키지는 무시된 `tools/node/node_modules/`, 인덱스는 `.codegraph/`에 저장된다. 이 디렉터리는 Git에 올리지 않는다. 소스 코드를 추가하면 CodeGraph 인덱스를 초기화하거나 갱신한다.

## Codex MCP

`.codex/config.toml`에 CodeGraph와 Headroom을 등록했다. pocketbook 저장소 루트에서 Codex를 실행하고 프로젝트를 신뢰한 새 세션에서 적용된다. 이 대화에 실행 중인 에이전트의 도구 목록은 자동 변경되지 않는다.

Headroom은 `headroom_compress`, `headroom_retrieve`, `headroom_stats`를 제공한다. 큰 출력을 명시적으로 압축하는 MCP 방식이며, 모든 모델 트래픽을 자동 압축하는 프록시는 이번에 설치하지 않았다. ONNX/ML 모델 없이 Python 압축 기능을 사용한다. 토큰 수는 MCP 서버의 측정치다.

## OmniRoute 실행

```bash
bash scripts/dev-tools.sh omniroute serve --no-open
```

서비스는 루프백 20128 포트에서 실행된다. 상태 API는 `/api/health`, 대시보드는 `/dashboard`, OpenAI 호환 API 경로는 `/v1`이다. 모델 카탈로그·추론 API에 사용하는 인증 키는 대시보드 Endpoints에서 관리한다. 키를 Git이나 채팅에 기록하지 않는다. 모델 호출을 사용할 때 대시보드에서 제공자를 연결하고 해당 제공자의 네트워크 접근을 설정한다.

## Strix 실행

```bash
bash scripts/dev-tools.sh strix --help
# LLM 제공자 인증을 설정한 뒤 필요한 대상에 실행:
bash scripts/dev-tools.sh strix --target ./ --max-budget 5
```

`STRIX_LLM`과 해당 제공자의 인증이 필요하다. 이번 범위는 키 없는 로컬 설정이므로 유료 호출·보안 스캔·샌드박스 이미지 다운로드는 실행하지 않았다. 결과는 `strix_runs/`에 생성된다.

## LazyCodex 범위

현재 패키지는 문서 예시의 `omo` 별칭 대신 `lazycodex-ai` 실행 파일을 제공하므로 실행 스크립트가 이를 사용한다.

```bash
bash scripts/dev-tools.sh lazycodex --version
bash scripts/dev-tools.sh lazycodex install --help
# 쓰기 가능한 개인 Codex 환경에서 전체 훅·역할을 설치할 때:
bash scripts/dev-tools.sh lazycodex install --no-tui --no-codex-autonomous
```

전체 훅 설치를 시도했지만 클라우드 호스트의 `/run/codex-environment/codex-home/plugins` 경로는 보호되어 적용되지 않았다. 여기서는 CLI와 독립적인 프로젝트 스킬 3개를 제공한다. 자동 반복 실행·전역 훅·추가 에이전트 역할의 동작은 검증되지 않았다. 전체 플러그인 설치 시 Codex의 자체 훅 검토가 필요하다.

## 검증 결과

- CLI 버전: CodeGraph, OmniRoute, LazyCodex, Headroom, Strix 실행 확인.
- CodeGraph: 프로젝트 인덱스 생성, MCP를 통한 Python 함수 검색 확인.
- Headroom: MCP 출력 압축, FATAL 항목 보존, 원문과 동일한 내용 복원 확인.
- OmniRoute: 상태 API와 대시보드 HTTP 200, 무인증 모델 API HTTP 401 확인.
- 두 Python 환경의 의존성 호환성 검사 통과.
- LLM 호출·Strix 실제 검사·LazyCodex 전체 훅은 검증 대상에서 제외.

## 2026-10-18 현황 보충

카드 앱은 별도 `feature/cardbook` 브랜치에서 확인했다. [시스템 개요](01_시스템_개요.md)와 [프로젝트 가이드](00_문서_가이드.md)를 참조한다. 위 검증 결과는 2026-10-08 작업 기록이며 이번 세션에서 도구를 재설치하거나 재실행한 결과가 아니다. 요청된 Iron Laws는 현재 8개 도구 출처 목록과 설치 정의에 없으며 TASK-016으로 추적한다.
