# Pocketbook · 나의 카드 바인더

카드·포토카드 사진을 등록하고 나만의 바인더에 정리하는 브라우저 로컬 앱입니다. 사진 업로드·카메라 촬영, 이미지 검색, 바인더 꾸미기를 지원하며 카드와 바인더는 브라우저에 저장합니다. 실시간 시세와 AI 이미지 복원은 아직 연결하지 않았습니다.

Codex 중심의 AI 개발 도구와 프로젝트 스킬도 함께 관리합니다.

문서 기반 작업은 [00 문서 가이드](docs/00_문서_가이드.md)에서 시작하세요. [99 해야 할 일](docs/99_해야할일..md)에서 진행할 작업을 고르고, [10 파일 점검 현황](docs/10_파일_점검_현황.md)에 검증 근거를 기록합니다. 시스템·기능·데이터·API·업무 흐름·구조·운영 문서의 작성 순서와 Superpowers 적용 기준은 가이드에 정리되어 있습니다.

```bash
bash scripts/setup-dev-tools.sh
bash scripts/dev-tools.sh check
bash scripts/dev-tools.sh codegraph init
.tools/headroom/bin/python scripts/verify-dev-tools.py
```

Strix, OmniRoute, PM Skills, Ponytail, CodeGraph, LazyCodex, Superpowers, Headroom의 설치 범위와 사용법은 [개발 도구 안내](docs/development-tools.md)를 참고하세요. API 키 없이 사용하는 로컬 도구와 스킬을 설정했으며, 모델 호출 인증은 추후 연결합니다.

## 프로젝트 가이드와 앱 소스

[프로젝트 가이드 규칙](docs/AGENTS.md)과 번호 문서는 모두 `docs/`에 있습니다. [시스템 개요](docs/01_시스템_개요.md)에 브랜치별 구현 상태를, [파일 점검 목록](docs/file-inventory.md)에 조사 범위를 기록했습니다.

카드 바인더 앱 소스는 `front/`와 `backend/`에 있습니다. 로컬 실행 방법은 [실행 안내](POCKETBOOK-LOCAL.md), MySQL 설정과 카드 데이터 준비는 [카탈로그 안내](backend/CATALOG.md)를 참고하세요. Node.js와 MySQL을 준비한 뒤 각 폴더에서 `npm install`을 실행합니다. 백엔드는 `npm start`, 프론트엔드는 `npm run serve`로 실행하고 http://localhost:8080 에 접속합니다. `backend/.env.example`을 참고해 로컬 `.env`를 설정하며, 비밀번호가 포함된 `.env`는 저장소에 올리지 않습니다.

## 저장소 기준 작업 방식

저장소는 [P-GISE/pocketbook](https://github.com/P-GISE/pocketbook), 기본 브랜치는 `main`입니다. 대화와 작업은 저장소의 가이드·MCP 설정·스킬·플러그인·에이전트 구성을 먼저 확인하고 관련 기능을 활용합니다. 도구 설정과 현재 세션의 실행 가능 여부는 구분합니다.

“프로젝트 가이드 업데이트”는 저장소 폴더와 파일을 조사해 현재 상태·방향성·우선순위·다음 작업을 문서에 반영하는 요청입니다. 세부 규칙은 [프로젝트 가이드](docs/AGENTS.md)를 따릅니다.

다음 우선 작업은 카드 앱 설치·빌드·API·저장/복원 검증(TASK-013)과 앱 통합 검토(TASK-015)입니다. 제품 MVP 범위는 별도 확정이 필요합니다.
