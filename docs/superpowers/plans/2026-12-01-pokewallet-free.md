# 무료 PokéWallet 참고시세 연결 계획

> For agentic workers: use Superpowers subagent-driven development with AWS-only verification. Do not run the application, tests, builds or data analysis locally.

**Goal:** 무료 API에서 검증된 영어·일본 판본의 참고시세를 캐시하고 실제 구매가·매입가와 분리해 Pocketbook에 표시한다.

**Architecture:** 기존 Cardmarket 전용 스키마는 변경하지 않는다. PokéWallet 전용 판본 연결·가격 캐시·수집 상태를 추가한다. 사용자 조회는 캐시만 읽고, 별도 제한된 수집기가 무료 API를 호출한다. 기존 일일 가격 작업·인식 색인·사용자 데이터는 보존한다.

**Tech Stack:** 기존 Node/CommonJS, PostgreSQL, Vue. 새 패키지는 추가하지 않는다.

**Spec:** 사용자가 무료 API 조사 결과를 바탕으로 연결을 승인했다. 무료 PokéWallet을 우선하며 유료 플랜·체험·결제·외부 문의는 진행하지 않는다. 이전 반복 확인 질문 대신 아래 범위로 구현한다.

## 범위와 보존 조건

- 승인된 무료 계정/API 키만 사용하고 비밀은 로그·채팅·Git·프런트·URL에 노출하지 않는다.
- 원래 세트 언어 en/ja를 확인한다. `lang=ko` 번역을 한국판 가격으로 연결하지 않는다.
- native primary의 공급자 ID, 원어 이름, 세트, 실제 번호·분모, typed finish와 고유성을 확인한다. listing 번호 추정, 일반/리버스/스탬프/대체 인쇄판 대체를 금지한다.
- 디지털 Pocket·봉입 상품·무번호·모호한 후보는 보류하고 보류 이유를 집계한다.
- 원시 미감정 참고시세만 연결한다. 배송비 포함 최저가·매입가·PSA10·완료 거래로 해석하지 않는다. Cardmarket은 혼합 거래 언어를 표시한다.
- 무료 제한 100회/시간·1,000회/일을 넘기지 않도록 요청 전 영속 예약·단일 수집 소유권·429 대기 상태를 사용한다. 유료 endpoint는 호출하지 않는다.
- 가격 API 장애·예산 소진·응답 불완전은 기존 유효 스냅샷을 보존하고 사용자 조회에서 추가 API를 호출하지 않는다.
- 기존 워크트리와 무관한 Clutch 파일, 운영 DB·색인 57,627키, 기존 출처와 일일 갱신·다른 서비스는 보존한다.

## 작업 순서

- [x] Aside에서 무료 계정과 키를 안전하게 준비한다. 사용자가 무료 계정 로그인을 완료했고, API 키는 보호된 수집기 전용 비밀 파일에 저장했다.
- [x] backend 전용 migration 032와 엄격한 identity/price parser·캐시 조회·무료 quota/cursor 수집을 AWS RED→GREEN으로 구현한다.
- [x] 검증된 EN primary를 대량 조인할 수 있게 하고 JA primary provenance가 없는 행은 보류한다. 실제 응답에서 세트 목록 페이지에는 가격이 없음을 확인해 무료 `/search` 100개 배치로 전환했다. 잘린 코드 검색은 전체 세트명으로 한 번 재시도한다. 실제 연결/가격/보류 수를 구분한다.
- [x] `purchaseOffers`의 `apiReferenceQuotes`에 별도 참고가를 추가한다. 공급자 실패는 기존 구매가·매입가·Cardmarket에 영향을 주지 않는다.
- [x] 기존 디자인의 참고가 박스를 재사용하고 `Data by PokéWallet` 링크를 표시한다. 이전 응답·다른 카드·등급 변경 시 누출을 방지한다.
- [x] AWS 별도 QA DB에 migration을 적용하고 실제 무료 API로 수집·재조회·예산·차단·기존 경로 회귀와 모바일/태블릿/데스크톱 브라우저를 검증한다.
- [x] 독립 검토 후 실제 검증된 범위만 기존 승격 절차로 운영에 연결한다. 키는 서버 비밀로 설치하고 운영 health·실가격·출처 표시·기존 일일 설정을 확인한다.
- [x] 연결 키/새 가격/현재 참고 근거 증가와 미연결 사유를 집계해 운영 가이드에 기록한다. 전체 가격 연결이나 cold OCR 검증으로 과장하지 않는다.

## 검토 초점

잘못된 언어 번역, source ID 충돌, 분모/인쇄판 모호성, 돈의 소수점 반올림, 새 API 장애의 기존 공급자 전파, 키 노출, 다중 수집기 quota 우회, 비어 있는 가격의 기존 값 삭제, 캐시 만료, 출처 누락을 실패 사례로 확인한다.
