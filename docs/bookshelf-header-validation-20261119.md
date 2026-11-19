# 책장형 헤더와 5색 북마크 검증 — 2026-11-19

## 적용 범위

- 상단 소개 문구 제거 및 세로 책등형 바인더 선반 배치
- 선택 바인더의 돌출 상태와 내부 가로 이동
- 상단 작업 버튼과 백업 도구 축소
- 데스크톱 세 패널 동일 높이 및 중앙 바인더 확대
- 로즈·세이지·스카이·라벤더·옐로 5색 페이지 북마크
- 기존 색상 없는 북마크의 로즈 기본값 호환

## 자동 검증

- `node --test front/tests/binder-bookmarks.test.mjs`: 14개 통과
- `node --test front/tests/binder-design.test.mjs`: 8개 통과
- `node --test front/tests/card-detail.test.mjs front/tests/collection-recovery.test.mjs`: 26개 통과
- `node --test --test-reporter=dot front/tests/*.test.mjs`: 192개 통과
- `npm run build --prefix front`: Vite 프로덕션 빌드 성공
- `git diff --check`: 공백 오류 없음

## 실제 화면 측정

### 데스크톱 1920×1080

- 문서: 1920×1080px — 페이지 전체 세로·가로 넘침 없음
- 바인더 선반: 720×76px
- 작업 영역: 1824×918px
- 카드 서랍·중앙 바인더·카드 상세: 각각 918px 높이
- 열린 책: 약 951×752px
- 카드 상세의 긴 내용은 패널 내부에서 스크롤

### 모바일 390×844

- 문서 폭과 본문 폭: 390px — 페이지 전체 가로 넘침 없음
- 바인더 선반은 271px 폭 안에서 `overflow-x:auto`
- 로고, 책등 선반, 새 바인더·카드 등록·수집 관리 버튼을 독립된 명확한 칸으로 표시
- 모바일에서는 문서 세로 스크롤을 허용하고 바인더 표지와 작업 버튼을 화면 폭 안에 유지

## 화면 증거

- 데스크톱: `/private/tmp/pocketbook-bookshelf-desktop-20261119.png`
- 북마크 색상 대화상자: `/private/tmp/pocketbook-bookmark-colors-20261119.png`
- 모바일: `/private/tmp/pocketbook-bookshelf-mobile-20261119.png`

이 검증은 로컬 개발 환경에서 수행했으며 프로덕션 배포를 의미하지 않는다.
