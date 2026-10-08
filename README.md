# DUGOUT

AI 개발 도구와 Codex 프로젝트 스킬을 구성한 작업 저장소입니다.

문서 기반 작업은 [00 문서 가이드](00_문서_가이드.md)에서 시작하세요. [99 해야 할 일](99_해야할일..md)에서 진행할 작업을 고르고, [10 파일 점검 현황](10_파일_점검_현황.md)에 검증 근거를 기록합니다. 시스템·기능·데이터·API·업무 흐름·구조·운영 문서의 작성 순서와 Superpowers 적용 기준은 가이드에 정리되어 있습니다.

```bash
bash scripts/setup-dev-tools.sh
bash scripts/dev-tools.sh check
bash scripts/dev-tools.sh codegraph init
.tools/headroom/bin/python scripts/verify-dev-tools.py
```

Strix, OmniRoute, PM Skills, Ponytail, CodeGraph, LazyCodex, Superpowers, Headroom의 설치 범위와 사용법은 [개발 도구 안내](docs/development-tools.md)를 참고하세요. API 키 없이 사용하는 로컬 도구와 스킬을 설정했으며, 모델 호출 인증은 추후 연결합니다.
