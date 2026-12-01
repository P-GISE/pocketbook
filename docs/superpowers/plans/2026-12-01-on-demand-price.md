# 카드별 필요 시 가격 갱신 구현 계획

> **For agentic workers:** Use superpowers:subagent-driven-development; implement and verify only on AWS. Local editing/Git/file transport/hashes are allowed; local app/runtime/tests/build/data analysis and SSH forwarding are forbidden.

**Goal:** 등록·상세 조회한 카드의 최신 가격 캐시는 즉시 표시하고, 캐시 미스·만료 시 해당 판본만 서버에서 비동기 조회한다.

**Architecture:** 인증 쿠키 경로에 맞춰 `/api/auth/market-reference` POST/GET을 추가한다. 기존 계정·Origin·요청 헤더·계정 전환 가드를 사용한다. 앱은 키별 native 증거 테이블과 요청 상태를 조회하고, POST를 빠르게 응답한 뒤 제한된 비동기 작업을 수행한다. API 키는 서버의 단독 읽기 전용 비밀 파일로만 전달한다. 기존 가격 읽기 GET은 계속 DB 캐시만 읽는다.

**Tech Stack:** 기존 Express/CommonJS·PostgreSQL·Vue, 새 패키지 없음.

**Spec:** 사용자가 캐시 우선·카드별 조회·등록 지연 방지·중복 요청 방지·무료 한도·상태 표시·AWS QA 및 운영 배포의 남은 작업 진행을 승인했다. 반복 승인 질문 없이 이 범위로 실행한다.

## 제약과 결정

- 기존 워크트리·사용자 데이터·디자인·인식 색인57,627건·기존 판매처 일일 갱신을 유지한다.
- 새 PokéWallet 전수 수집은 요청형 전환 시 비활성화하되 예약·차단·커서를 삭제하거나 초기화하지 않는다. 기존 시세 일일 갱신은 별개로 유지한다.
- source primary 전체를 앱 메모리에 올리지 않는다. 검증된 native manifest와 `/sets` 스냅샷을 운영자 도구로 키별 증거 테이블에 넣고 앱에는 SELECT만 허용한다. 유일한 영문 positive set ID와 기존 native 상품 ID·이름·번호/분모·마감 가드가 확인된 키만 허용한다. 한국어 번역·디지털·수동 포토카드·모호한 판본은 API 호출 없이 미지원 처리한다.
- 무료 카드 상세 조회를 사용한다. 이미 검증된 opaque ID가 있으면 `/cards/:id`로 요청한다. 미연결·404이면 `/sets/:id`의 제한된 메타데이터 페이지에서 native 상품 ID·번호·분모·마감이 일치하는 하나의 ID를 찾아 상세를 요청한다. 응답 판본 검증과 금액·원천 시각 규칙은 기존 함수 그대로 재사용한다. 원시 미감정 참고가이며 구매가·매입가·10등급 가격과 섞지 않는다.
- 요청 전 공유 예산을 별도의 짧은 DB 트랜잭션·행 잠금으로 차감한다. 기존90회/시간·900회/일 및401/429 대기를 유지한다. 벌크의 세션 잠금이 사용자 요청을 막지 않도록 예산 잠금과 커서 잠금을 분리한다.
- 가격 저장 공통 부분을 분리한다. 카드별 저장은 벌크 커서·예약·차단 상태를 덮어쓰지 않는다. 명시적인 판본 모순 철회와 빈 가격 보존을 유지한다.
- 요청 상태는 키별 공유·lease·retryAt으로 중복 제거한다. 서버의 동시 작업 수를 제한하고, 대기 작업은 클라이언트의 제한된 재시도로 다시 접수할 수 있다. 인증 POST와 읽기 GET을 분리해 폴링이 계정 변경 제한을 소모하지 않게 한다.
- 공개 결과 계약: `{key,grade,status,quotes,retryAt,checkedAt,reason}`. status는 `cached`, `pending`, `ready`, `no_data`, `unsupported`, `rate_limited`, `unavailable`, `busy`. unsupported/실패/대기를 빈 구매 매물·0원으로 표현하지 않는다.
- POST body `{key,grade:'raw'}`; GET query `{key,grade}`. 인증 세션과 `X-Pocketbook-Account` 일치를 확인한다. 기존 Origin·JSON·요청 헤더 검사를 적용한다. 게스트의 기존 등록·가격 기능은 유지하며 새 갱신은 로그인 상태에서만 요청한다.
- API 키는 브라우저·응답·로그·Git·이미지에 넣지 않는다. 서버 앱에는 API 키 하나만 담은 읽기 전용 secret 파일을 추가한다. DB 자격증명이 든 기존 collector.env 전체를 앱에 노출하지 않는다.

## 작업과 소유권

1. Backend 담당: `backend/lib/pokewallet-demand.js`, 전용 라우터, `backend/routes/accounts.js`, migration033, native ingest 스크립트와 관련 테스트. 기존 collector의 요청 예산 예약·공통 가격 저장을 분리하고 회귀를 확인한다. 실패 테스트→최소 구현→AWS GREEN 순서로 진행한다.
2. Frontend 담당: 공용 가격 갱신 클라이언트, CardRegistration.vue, PocketbookView.vue와 관련 테스트. 기존 가격 조회와 독립적으로 비동기 요청·제한된 상태 폴링·계정/카드/등급 변경 취소·명확한 메시지·출처 링크를 재사용한다. 등록 제출을 가격 대기로 막지 않는다. 이전 가격 필드는 덮어쓰지 않는다.
3. Root 담당: 서버 접속·단일 API 호출 소유권·비밀·운영자 native 적재·QA 환경·실제 API·브라우저 QA·독립 검토·기존 잠금/롤백 승격·운영 검증·증거 기록. backend/frontend 파일을 병행 편집하지 않는다.

## 검증 초점

Ruling: 문서의 숫자 세트 ID+번호 검색은 실제 `605 2` 요청에서245건을 반환해 판본 한 건 검색으로 사용할 수 없었다. 호출1회는 예산에 보존하고, 검증된 ID 상세와 제한된 세트 메타데이터 탐색으로 전환한다. API 응답을 느슨하게 허용하거나 다른 판본을 대신 쓰지 않는다. 세트 메타데이터 최대2페이지와 상세 요청을 사용하며, 기존 ID404까지 포함해 최대4회로 제한한다. 최악 네트워크 시간보다 긴120초 lease와 attempt token 검증을 적용한다.

- 캐시 hit0호출, 같은 키 동시 요청1회, 서로 다른 키 동시 예산 초과 없음.
- 401/429·일일/시간 예산 소진·HTTP404/네트워크 오류·빈 가격·stale/future timestamp·미지원 언어/등급·잘못된 sourceID·일반/리버스 모호성.
- 새 요청이 벌크 커서·예약을 초기화하지 않음. 가격만 등록되고 사용자 컬렉션 저장·기존 값·다른 계정 가격 상태가 오염되지 않음.
- 새 카드 선택·계정 전환·등급 변경·모달 닫기·컴포넌트 해제 후 오래된 응답 무시, 폴링 종료, 등록 버튼 사용 가능.
- 실제 AWS QA 등록→캐시 미스→외부 한정 조회→참고가 표시→저장/재조회, 재요청은API 추가 호출 없음. unsupported·한도·실패는 테스트 데이터로 검증하고 운영 실제 API 제한을 일부러 소진하지 않음.
- 1440/768/390px에서 기존 레이아웃·이미지·원천/마감 라벨 유지. 기존 카드 검색·가격·컬렉션 회귀 확인.
- 단일 최종 검토 후 배포. 기존 마운트+의도한 비밀 파일 하나만 변경, 이전 이미지·환경·compose 복구 가능. 운영 health·실제 등록/상세·API 사용량·기존 일일 갱신 활성 상태 확인.
