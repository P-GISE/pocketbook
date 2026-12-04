# 자체 등급·시세 제품 준비와 공유·대화 품질 개선

사용자 승인 범위: 외부 AI 없이 자체 서버 모델, 실제 데이터 없이 준비 가능한 기능부터 개발하고 기존 공유·거래 대화의 품질을 개선한다. 이전 데이터 반입 전용 계획의 제품 API 확장 보류를 이번 요청 범위에서 갱신한다.

## 구현 경계

- 실제 모델·학습 데이터·검증 가격이 없으면 grade/amount는 null이며 보류 이유를 표시한다. 카드 식별 유사도를 감정 점수로 바꾸지 않는다.
- 새 사진은 계정 확인 후 제한된 JSON으로 받아 sharp로 형식/전체 디코딩·해상도·중복·면별 누락을 점검한다. 저장·학습 사용·외부 전송하지 않는다. 이를 손상 판정이라고 표현하지 않는다.
- GET `/api/auth/grading/status`, POST `/api/auth/grading/photo-check`를 계정 router의 기존 작은 JSON parser 전에 mount한다. 세션/계정 일치, CSRF, 제한·취소·동시처리 상한을 지킨다.
- status 계약: `{mode:'self-hosted-only', model:{status:'not_configured',version:null}, grading:{status:'withheld',grade:null,reasons:['model_not_ready']},pricing:{status:'withheld',amountMinor:null,reasons:['verified_price_data_missing']}}`. 필요 촬영 views는 front/back/front_angled/back_angled.
- photo-check 요청 `{photos:[{view,dataUrl}]}`. 응답은 `{status:'photos_checked',checks:[{view,width,height,sha256,issues:[]}],missingViews:[],grading:{status:'withheld',grade:null,reasons:[]},pricing:{status:'withheld',amountMinor:null,reasons:[]}}`. 오류는 기존 `{error:문자열}`. 필드 계약은 담당자끼리 변경 합의 후 문서화한다.
- 카드 정보 패널에 사진 점검 진입과 native dialog를 추가한다. 네 테마 토큰/Pretendard/44px/focus/취소·재시도·계정변경/사진해제 상태를 포함한다. 기존 등록 사진은 새 감정용 원본으로 자동 사용하지 않는다.
- 오프라인 모델 산출물과 가격 증거 검수 CLI를 제공한다. 모델 checksum/사람 검토/실물 검증·실행 측정 기록과 가격 provenance·통화·판본·중복·합성 제외를 검증한다. 구조 검증과 실제 모델 성능/상용 가격 승인을 구분한다.
- 공유·대화는 기존 실제 사용 중 발견한 재시도/가시성 복귀/빈 상태를 테스트하고 원인 확인된 결함만 고친다. 새로운 거래·결제 범위는 추가하지 않는다.

## 소유와 검증

1. backend worker: 인증 사진 API·service·관련 test와 mount. 실제 이미지/잘못된 파일/익명·계정불일치/CSRF/한도/에러로 보류 유지 검증.
2. frontend worker: 새 grading client/dialog·CardDetailPanel 진입·관련 test 및 DESIGN. 외부 AI 없이 요청, 실제 grade null 표시, close/abort/계정 변경 검증.
3. offline worker: 모델/가격 증거 도구와 관련 test/docs. 경로/중복/합성/누락·통화 혼합·정수 오버플로·검증과 출시 구분 검증.
4. root: 공유·대화 품질 조사·통합·실제 QA·독립 검토·배포. 관련 테스트/전체 빌드/정확한 runtime scan, 운영 설정·자료·타서비스 보존. 학습 및 실물 정확도는 수행한 것으로 보고하지 않는다.
