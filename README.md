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

카드 바인더 앱은 [feature/cardbook](https://github.com/P-GISE/DUGOUT/tree/feature/cardbook)에 있습니다. 프로젝트 가이드와 개발 도구는 `main`에 통합했습니다. 앱 코드 병합·배포는 별도 작업입니다.
