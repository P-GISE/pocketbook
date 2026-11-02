# Pocketbook · 나의 카드 바인더

카드·포토카드 사진을 등록하고 나만의 바인더에 정리하는 브라우저 로컬 앱입니다. 사진 업로드·카메라 촬영, 이미지 검색, 바인더 꾸미기를 지원하며 카드와 바인더는 브라우저에 저장합니다. 실시간 시세와 AI 이미지 복원은 아직 연결하지 않았습니다.

Codex 중심의 AI 개발 도구와 프로젝트 스킬도 함께 관리합니다.

현재 완료 범위와 다음 우선순위는 [진행 브리핑](docs/progress-20261102.md)을 참고하세요.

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

카드 바인더 최종 통합본은 `main`의 `front/`와 `backend/`에 있습니다. 실행 방법은 [로컬 실행 안내](POCKETBOOK-LOCAL.md)를 참고하세요. 공개 사이트의 운영 브랜치는 `feature/cardbook`이며, main 병합만으로 사이트가 배포되지는 않습니다. 배포 절차는 [운영 안내](docs/deployment.md)를 따릅니다.

## 저장소 기준 작업 방식

저장소는 [P-GISE/pocketbook](https://github.com/P-GISE/pocketbook), 기본 브랜치는 `main`입니다. 대화와 작업은 저장소의 가이드·MCP 설정·스킬·플러그인·에이전트 구성을 먼저 확인하고 관련 기능을 활용합니다. 도구 설정과 현재 세션의 실행 가능 여부는 구분합니다.

“프로젝트 가이드 업데이트”는 저장소 폴더와 파일을 조사해 현재 상태·방향성·우선순위·다음 작업을 문서에 반영하는 요청입니다. 세부 규칙은 [프로젝트 가이드](docs/AGENTS.md)를 따릅니다.

한·일·영 카드 데이터는 [소스 선정과 실행 순서](docs/catalog-sources.md)를 따릅니다. TCGdex를 기본 소스로 사용하며 이미지 없는 카드도 정보 조회에 포함합니다. [전용 DB·백업·9개 표본 운영 반영](docs/pocketbook-catalog-operations.md)(TASK-022)을 완료했습니다. 다음은 더 넓은 실물/Pocket·이미지·시세 누락 측정(TASK-021), 실제 촬영·저장/복원 수용 시험(TASK-013), 외부 백업 대안(TASK-025)입니다. 앱 통합(TASK-015)과 새 커밋 이벤트 자동배포 검증(TASK-024)은 완료했습니다. 최신 운영 문서는 PR #31/3888bab의 DB 보존·백업·복구 기준을 따르며 main 가이드와 운영 배포를 구분합니다. 제품 전체 MVP 범위는 별도 확정이 필요합니다.


# [수정사항] 최신 날짜가 위로 오게 

## 수정희망_현비 (261029)
- 포켓몬 카드 등급 (PSA) 추가하기, 다만 실제로 가지고 올 수 없으니 가상의 우리만의 감정평가를 만들기 (온라인 등급제) -> 스캐닝 해주는 그런 액션? 같이 넣으면 좋을듯 / 관련 AI로 Google Vision 예시로 사용할 수 있을 듯. 추가적인 확인 필요 
- 카드 바인더에 원하는 북마크 (예시: 아이돌, 야구, 포켓몬 등) 넣어서 정리할 수 있도록 수정.
- 원하는 북마크에 정렬 기능 (등록순, 가격순, 이름순) 추가하기
- 전반적인 UI/UX 깔끔하게 처리하기
- 최종으로 만든 후, 금융 결제 가능할 경우 기능 추가해보기 (필수는 아님, 선택)
- 언어 한국어 지원 필요 + 일본어도 인식 가능하도록
..
