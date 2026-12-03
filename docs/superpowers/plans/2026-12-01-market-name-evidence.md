# 원문 이름 증거 기반 판본 연결

> REQUIRED: Superpowers subagent-driven-development/TDD. 실행·분석·테스트·브라우저는 AWS만 사용한다. 로컬 편집·읽기·Git·해시·전송만 허용한다.

목표: 기존 strict 매핑에서 이름/clean_name 부가 표기로 누락된 판본을 정확한 증거 조합으로 연결한다. 운영 색인57,627·기존 사용자 데이터·다중 판매처 일일 갱신·무료 API 예산을 유지한다.

범위: 기존 matchIdentity/identityConflict에 공통 exact-name evidence를 적용한다. 원문 캡처 SHA,opaque ID,언어,세트,번호/분모,마감,검증된 provider product ID를 모두 묶은 허용 증거만 사용한다. suffix 일반 제거·상품 ID만으로 이름 우회·Staff 등 변형 대체를 금지한다. 먼저 실제 Palkia-EX bw10-100 및 Volcarona bw10-13의 저장된 원문과 native 근거를 대조한다. 원문 증거 없는 판본은 계속 no_data 처리한다.

- [x] AWS 읽기 전용 운영 상태와 연결 집계를 다시 확인한다. 현재 저장 가격과 구매 재고·현금 매입·10등급 거래를 혼합하지 않는다.
- [x] 담당 worker가 실제 fixture로 RED→공통 증거 검사 구현→GREEN/기존 회귀를 수행한다. matchIdentity와 identityConflict 모두 검사한다.
- [x] Root가 별도 AWS QA 앱/DB를 준비한다. 운영 API 단일 소유권과 기존 사용량/차단을 보존한다. 실제 API와 브라우저에서 두 판본의 등록·가격·저장/재조회·기존 안전 거부를 확인한다.
- [x] 독립 리뷰 후 검증된 작은 런타임 overlay만 기존 잠금/롤백 절차로 운영 승격한다. 운영 이미지/health/브라우저·DB·기존 갱신과 색인 보존을 확인한다.
- [x] 결과/증가 건수/남은 미지원 범위를 기록한다. 전체57,627건 시세 완료 또는 전부10초 이내라고 주장하지 않는다.

