# Community and Self-hosted Grading Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** QA에서 바인더 링크 공유·카드 문의·채팅·예약·양측 완료를 제공하고 자체 서버 손상 모델의 실행 가능성을 검증한다.
**Architecture:** 기존 Vue/Express/PostgreSQL 확장. 커뮤니티 데이터는 컬렉션과 분리하고 소유자 잠금으로 실물 카드 예약을 직렬화한다. 모델 가중치·검증 근거 없는 자동 등급은 제공하지 않는다.
**Tech Stack:** Vue 3, Express, Node, pg/mysql 어댑터, 기존 QA Linux 서버.
**Spec:** `docs/superpowers/specs/2026-12-03-grading-community-design.md` (사용자가 설계대로 진행 승인, 2026-12-03).

## Global Constraints

- 외부 AI API 없이 자체 서버 모델만 사용한다.
- 운영 서버는 이번 구현 단계에서 변경하지 않는다. QA의 기존 컨테이너/DB도 변경하지 않는다.
- 최신 원격 소스 60a44d2 기준 별도 브랜치에서 작업. 기존 브랜치와 미추적 파일 보존.
- 실제 세션 쿠키 Path가 `/api/auth`이므로 커뮤니티 API는 `/api/auth/community` 아래 연결한다. 쿠키 경로 변경 없이 기존 세션을 재사용한다.
- 현재 DESIGN.md의 네이비 버튼, 중성 표면, 44px 터치 영역과 반응형을 따른다.

## Review Focus

- 공유 응답·로그에 이메일/메모/토큰 노출 금지.
- 세션 변경 및 철회와 거래 쓰기의 경쟁.
- 카드 삭제와 동시 예약, PostgreSQL UNIQUE 예외의 트랜잭션 중단.
- 오래된 revision/동의와 가격 변경의 충돌.
- 사진 품질과 실제 카드 상태의 혼동 및 근거 없는 추정가.

## Task 1: 커뮤니티 저장/API/권한

**Owner:** backend worker. backend 전체 커뮤니티 관련 파일만 소유.
**Files:** community-store.js/community.js, accounts.js, personal-collections.js, app.js, 신규 MySQL/PostgreSQL 마이그레이션, DB init/fixture, backend 커뮤니티 테스트.
**Interfaces:** `/api/auth/community` 아래 spec의 API. 공개 GET `{share:{id,binderId},owner:{id,nickname},binder:{id,name,cols,rows,pages,theme},cards:[공개카드]}`. 대화 목록 `{conversations:[]}`, 단건 `{conversation}`, 메시지 `{messages:[],nextCursor}`. 생성 응답 `{share:{id,binderId},token}`. 문의 생성 `{conversation}`. 대화 카드 요약은 `{id,name,image,catalogId}`. 대화에는 id/ownerId/buyerId/card/state/revision/amountMinor/currency/ownerConfirmedAt/buyerConfirmedAt 포함.

- [ ] 권한·공개 필드·공유 철회·메시지 중복·예약 경쟁·양측 확인·삭제 경쟁 실패 테스트 작성/실행.
- [ ] 독립 마이그레이션과 기존 세션/Origin/계정 검증을 연결하고 서버 저장 구현.
- [ ] 트랜잭션/유일키/소유자 잠금으로 동시성 보장.
- [ ] 기존 테스트 및 새 테스트 실행. QA 실제 PostgreSQL에서 SKIP 없이 통합 검증.

## Task 2: 공유 화면·채팅·거래 UI

**Owner:** frontend worker. front 커뮤니티 파일/라우터/바인더 버튼만 소유.
**Files:** community-api.js, SharedBinderView.vue, ConversationsView.vue, router, PocketbookView.vue/CollectionWorkspace.vue의 공유·채팅 진입, tests/community.test.mjs.
**Interfaces:** Task 1 응답 계약을 사용. 인증 요청은 현재 accountState.user.id와 기존 쿠키/헤더 사용. 공개 GET은 계정 헤더 불필요.

- [ ] API 인코딩·페이지 취소·계정 전환·로그인 복귀·상태별 UI 테스트 작성/실행.
- [ ] 공유 링크 생성/철회/복사와 공개 읽기 전용 바인더·카드 문의 구현.
- [ ] 대화 목록·메시지·판매자 예약·양측 완료/취소 및 충돌 재조회 구현.
- [ ] 5초 polling 중복 방지, 비활성화 중단, 계정 변경/화면 이탈 시 취소 구현.
- [ ] QA 빌드 후 Aside에서 비로그인/두 계정/모바일 실검증.

## Task 3: 자체 서버 손상 모델 실행 가능성

**Owner:** root. 모델 조사·결과 문서·QA 실행 실험. 커뮤니티 제품 파일 수정 금지.

- [ ] Aside로 공개 1차 자료의 가중치·학습자료·라이선스·CPU 실행 가능성을 확인.
- [ ] 사용 가능한 손상 모델이 있으면 QA 별도 디렉터리에서 무결성과 실행 자원 측정. 정확도 표본/데이터 누수 확인.
- [ ] 적합 모델이 없으면 누락된 데이터/가중치/라이선스를 구체적으로 기록하고 자동 감정을 구현 완료로 표시하지 않음.
- [ ] 다음 실제 학습 단계에 필요한 사진·손상 라벨·등급/가격 근거의 입력 계약을 문서화.

## Task 4: QA 통합 검증·검토

- [ ] QA에 유일한 작업 디렉터리/DB 이름/포트로 앱 준비. 운영 비밀·사용자 데이터 복사 금지.
- [ ] 두 합성 계정으로 공유→문의→채팅→예약→양측 완료, 철회·제3자 접근 차단·재시작 보존 검증.
- [ ] Aside 실제 화면 확인 및 결과 기록. 임시 계정만 정리.
- [ ] 한 명의 독립 검토자에게 코드·QA 증거 검토 요청. 실패 수정 후 필요한 검사만 재실행.
- [ ] 운영 변경은 하지 않고 QA 결과, 모델 실체와 남은 조건을 구분해 보고.

## 실행 결과 — 2026-12-03

- 커뮤니티 저장/API/권한 및 공유·채팅·거래 화면을 QA에 구현했다.
- 최종 QA frontend 232 pass, backend 380 pass/15 skip, 실패 0. 실제 PostgreSQL 관련17/17 및 Aside 두 계정 흐름·모바일 폭 측정을 확인했다.
- 최종 LazyCodex gate APPROVE. 코드27개 로컬/QA SHA-256 일치.
- 손상 데이터가 없다는 사용자 확인과 '필요한 데이터 기준 정리' 선택에 따라 현재 모델 작업은 조사·수집 기준까지 완료했다. 가중치 설치·학습·자동 등급·자체 추정가는 수행하지 않았다.
- 운영 배포·MySQL 실행·픽셀 스크린샷 검증은 미실행이며 완료로 간주하지 않는다.
- 상세 결과: [QA 검증 기록](../../community-qa-validation-20261203.md), [데이터 수집 기준](../../grading-dataset-guide-20261203.md).
