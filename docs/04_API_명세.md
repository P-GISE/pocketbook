# 04 API 명세

## 2026-11-11 한국 공식 검색과 사진 대체 질의 · TASK-043

기존 검색·API-005 사진 비교 응답 계약을 유지한다. 한국 공식 목록/상세의 같은 인쇄본을PNG↔WebP 전환에도 대조하고, 이름 질의가 후보를 찾지 못하면 OCR 인쇄 세트·번호로 제한된 대체 질의를 수행한다. 한국어 이외의 세트가 공유 판별식에서 미지원이면 분수 번호로 대체한다. 대체 검색은 사용자가 세트와 언어를 확인하도록 기존 warnings로 알리며 이름 OCR 성공이나 자동 정답 확정을 뜻하지 않는다. 검색 최대3회·이미지24개·전체60초와 취소 상한은 유지한다. 원천 오류를 정상0건으로 숨기지 않는다. 최종5bbc의 공개3언어 사진·검색·이미지 API 통과 범위와 한계는 [CHK-055](10_파일_점검_현황.md#chk-055)를 따른다.

## 2026-11-10 API-005 사진 비교 응답 보완

기존 `/api/cards/catalog/match`에 `recognition.transform`(rotation:0/90/180/270, mirrored/enhanced:boolean), `recognition.evidenceLimited:boolean`을 추가한다. 카드별 `evidence`는 numberMatch/numberConflict/nameConflict/setMatch/setConflict/hpMatch/bodyMatch와 iconScore(0~1), queryHp/refHp를 제공할 수 있다. `evidenceStatus`는 complete/limited이며 complete도 모든 글자 판독 성공을 뜻하지 않는다. 누락 항목은 확정하지 않는다.

기존 필드·원본 등록 계약은 유지한다. 전체60초·추가 분석15초·원천3페이지/24개 제한과 취소를 유지하며 후보 점수는 일치 확률이 아니다. FR-010·FLOW-001·TASK-041/CHK-053의 [실행 근거](recognition-evidence-validation-20261110.md)를 따른다.

## 2026-11-09 자동 비교 시간 초과 개선 · CHK-051 표본 범위 완료

PR #88 배포 뒤 남은 초기 로딩·추가 비교 시간 초과를 PR #89로 보완해 `bddcdac6/114be052`를21:40:01 한국 시간에 기존 서버에 배포했다. 강한 서버 후보 우선 표시, 준비45초·비교15초 분리와 실제 완료 후보 경고를 서버188개 검사·성공 PR CI42616020480으로 확인했다. Aside 한일영 공개 원천3장의 등록·저장·재로그인 복원, 소유 계정 탈퇴·다른 자료 보존 및21:59:47 실제 백업 복원을 통과해 TASK-039/CHK-051을 이 표본 범위에서 완료했다. 자동 테두리 추출 실패는 TASK-040으로 남기며 실휴대폰 촬영·전체 인식 정확도를 완료한 것은 아니다. [실제 결과와 남은 한계](comparison-timeout-validation-20261109.md)를 최신 근거로 따르고 아래 날짜별 결과는 당시 이력으로 보존한다.

TASK-039는 기존 API-005 응답의 이미지·윤곽 점수를 사용하며 서버 요청·응답 계약을 변경하지 않는다. 프런트가 이미 강한 후보를 직접 확인 대상으로 먼저 보여주고, 선택적 신경망의 부분 완료는 비교 장수와 경고로 구분한다. 준비45초·비교15초는 프런트 단계 제한이며 서버 API 요청 제한이나 전체 사진 등록 시간을 바꾸는 계약이 아니다.

## 2026-11-09 Aside 실제 로그인·디자인 재검증 · CHK-050 요청 범위 완료

PR #85의 `a84d5b5e/cf57cdb1`을11월9일00:37:02 한국 시간에 기존 서버에 실제 배포했다. Aside에서 합성2계정으로 로그인해 빈 상세 패널의 모바일 전체폭, 확대 닫기44×44px·사진 편집 버튼44px, 흰색 바인더·북마크·PC/모바일 주요 화면을 재검증했다. 실제 PNG110장과 수정 후19개 화면 측정 파일52행에서 페이지/대화상자 가로 넘침 없음을 확인했다. 소유2계정만 정리하고 다른3계정·기존8개 테이블/68건·다른17개 컨테이너를 보존했으며00:56:39 실제 백업 복원까지 통과했다.

이번 요청의 디자인 수정·배포·Aside 검증 범위는 완료다. 합성 이미지 자동 비교 준비 시간 초과는 수정 전후 남아 수동 등록 대체를 확인했으며, TASK-038의 이메일·비밀번호 변경·탈퇴 성공 UI와 실물 촬영·터치는 별도 미검증이다. 이전 CHK-049/PR #84와 작성자 이력은 보존한다. [정확한 표본·배포·복원·남은 한계](aside-design-validation-20261109.md).

## 2026-11-08 PR #79 중복 정리 · CHK-049

최신 main과 운영6e8의 front/backend 전체·실행 설정·배포/보안 scripts가 같아 PR #79는 앱 중복으로 종료한다. 빠진 backend/data 제외와 운영의 MySQL 계정 격리 CI 설정은 main에 보존하며 main 전용 계약 CI·최신 문서·도구는 유지한다. #77/#78 흰색 디자인은 실제 운영6e8/e2a와 공개 CSS/JS5개 해시 일치로 재확인했다. 이번에는 로그인 후 바인더 재검증·재배포·DB 변경을 하지 않았으며 직전 동일 이미지의 공개 화면 증거와 구분한다. TASK-037 표본 완료·TASK-038 성공 credential/탈퇴 UI 미실행 상태는 유지한다. [전체 비교·의도적 차이·검증 한계](pr79-integration-audit-20261108.md).

## 2026-11-08 계정 관리·반응형 · 배포·검증 완료 범위와 남은 UI 확인

최종 운영은 PR #81의 `6e8a0e47/e2a665d3`이며 2026-11-08 22:38:06 한국 시간에 기존 서버에서 실제 배포했다. 공통1920px·흰색 바인더, 모바일 서랍 전체폭·44px 페이지 버튼, 북마크 대상 표시를 수정했고 공개 홈320~2560px의9개 폭과 계정·검색·등록 대화상자 표본에서 페이지 가로 넘침 없음을 확인했다. 프로필 변경·유지와 잘못된 탈퇴 확인 이메일의 비활성화도 실제 UI에서 확인했다. 계정 관리 API61건은 기존 서버 loopback의 직전586 운영에서 통과했으며 최종판과 백엔드/AccountView 동일성 및 최종 이미지 격리8건을 별도로 확인했다.

23:00:14 한국 시간 최종 감사와23:00:35 정리 후 실제 백업 복원을 통과했다. 소유 UI 시험 계정만 정리하고 다른3계정·원래8개 테이블/68건·다른17개 컨테이너를 보존했다. 전용 MySQL512MiB OOM 자동 재시작1회는640MiB 조치 후 추가 OOM 없이 복원됐으며 앱은 healthy/restarts0이다. TASK-037 디자인은 이 공개 표본 범위에서 배포·검증을 마쳤고 작성자 CHK-046/047 이력은 보존한다. TASK-038/CHK-048의 배포·API·반응형·정리·감사는 완료했지만 **이메일·비밀번호 변경·탈퇴의 실제 브라우저 성공 제출은 미실행으로 남아 진행 중**이다. 실물 촬영·터치, 전체 접근성 인증을 뜻하지 않는다. [정확한 검증 표본·한계·후속 작업](account-management-responsive-20261108.md).


## 2026-11-08 계정·개인 저장 API · TASK-036/CHK-045

PR #72/`0f12809b`의 구현 계약이며 검토한 서버 이미지 `a8f8a8ba`로 운영 반영했다. GitHub 업로드 실패와 별개로 공개 계정 UI/API 저장·격리를 확인했다. [최종 검증](accounts-server-build-20261108.md).

| ID | 방식·경로 | 계약 |
| --- | --- | --- |
| API-007 계정 | `POST /api/auth/register`, `/login`, `/logout`; `GET/PATCH/DELETE /api/auth/me`; `POST /api/auth/password` | 가입201 뒤 로그인 화면, 로그인200·세션 쿠키, 로그아웃/탈퇴204. 내 정보 조회는 비로그인 시 `user:null`. 수정·비밀번호 변경·탈퇴는 인증된 본인만 가능 |
| API-008 개인 컬렉션 | `GET/PUT /api/auth/collection` | GET은 `{ownerId,revision,collection}`, 첫 저장 전 revision0·collection null. PUT은 `{revision,collection}`을 받아 `{ownerId,revision}` 반환. 세션의 소유자로만 조회·저장 |

운영 세션 쿠키는 `HttpOnly; Secure; SameSite=Lax; Path=/api/auth`이며 응답은 `Cache-Control: no-store`다. 쓰기는 정확한 HTTPS `ACCOUNT_ORIGIN`, JSON, `X-Pocketbook-Request: 1`을 요구한다. 컬렉션 요청의 `X-Pocketbook-Account`는 현재 세션 사용자와 같아야 한다. 본문의 가짜 ownerId/user_id로 저장 대상을 바꿀 수 없다.

컬렉션 인증 실패401, 다른 계정 힌트·오래된 revision409, 허용되지 않은 출처403, 입력 오류400, 요청 상한429를 구분한다. 소유자·세션·revision을 DB 트랜잭션 안에서도 대조해 충돌 시 기존 사진·배치·북마크를 덮어쓰지 않는다. 계정 요청은16KiB JSON, 컬렉션 파서는12MiB·실제 스냅샷은10MiB 이하로 제한한다. 인증 요청 제한은 프록시의 공유 주소와 이메일/세션을 함께 사용하고 컬렉션 제한은 유효 사용자별이다.

합성 계정2개의 저장·격리·재로그인·충돌·위조 요청 차단8건은 실제 운영 앱 DB 권한을 사용하는 후보 서버에서 확인했다. 배포 후 공개 HTTPS에서도 실제 가입·로그인·바인더/북마크 UI, API로 저장한 합성 사진 복원·독립 계정 격리·소유자 위조·revision409·로그아웃401·재로그인을 확인했다. 프로필/이메일·비밀번호 변경·탈퇴 UI는 이번 공개 검증 대상이 아니다. 기존 카드 검색·시세 API 직접 조회와 최소 인식 캐시는 유지한다.

## 2026-11-05 한국어·저화질 인식과 페이지 북마크 · 요청 범위 완료

한 글자 한국어 이름과 수용한 titleHint를 후보 순위·DB shortlist에 사용하고 raw OCR을 보존한다. 불분명한 제목에만 강한 한국어 하단 언어 근거를 적용하며 명확한 영·일 제목을 유지한다. 원문 제목과 수용한 primary/titleHint의 한국어·일본어 문자 근거가 충돌하면 titleLanguage를 null(불확실)로 두어 한 언어로 강제 선필터하지 않는다. 검색어별 문자 근거로 원천을 탐색하고 시각 후보를 비교하며 한국어로 강제하지 않는다. MobileNet .75 이상 후보가 없을 때만 유한한 서버 visual .9~1·edge .75~1을 모두 만족하는 최대3개를 needsReview·직접 확인 경고로 제공한다. 자동 확정 임계값을 바꾸지 않으며 OCR 충돌을 숨기지 않는다. 북마크는 개인 저장 자료이며 새 서버 API가 없다. 원천 직접 조회·필요 인식 참조 캐시 계약을 유지한다.

기존 서버 front152/backend195·빌드1442모듈12.79초·압축/SRI·독립 검토를 통과했다. 운영 16db8e81/a1e9d1e6, CI 41986355108·event 41986703089 성공과 실제 receipt/healthy를 확인했다. 공개 저화질4장 등록·새로고침, 북마크 이동·복원·모바일 및 원래68건/개인 자료 보존의 정확한 범위와 한계는 검증 보고서를 따른다.

실제 휴대폰 촬영은 사용자 결정으로 보류하며 TASK-013·021·026 전체는 진행 중이다. 합성 표본 성공은 실물 전체 정확도의 증거가 아니다. 기존 서버에서만 작업했고 로컬 앱·의존성 설정/실행 및 다른 프로젝트 DB는 변경하지 않았다. [한국어·저화질 인식과 페이지 북마크 검증](ko-quality-bookmarks-validation-20261105.md)

이하 기존 본문은 당시 검증 이력이며 최신 운영 기준은 위 결과와 연결된 검증 보고서를 따른다.


문서 상태: 계정 저장 실제 배포·공개 검증 반영 · 기준일: 2026-11-08 (한국 시간) · CHK-045 요청 계정 저장·격리 범위 완료

[문서 가이드](00_문서_가이드.md) · [점검 현황](10_파일_점검_현황.md) · [할 일](99_해야할일..md)

## 브라우저 카메라 API 경계 (2026-11-05)

TASK-033은 기존 getUserMedia·video.play·MediaStreamTrack ended 처리이며 서버 HTTP API를 추가하거나 응답 계약을 바꾸지 않았다. 권한 대기 취소는 앱 요청 무효화·늦은 트랙 정리이며 브라우저 권한창 강제 종료가 아니다. 공개 모의17건에서4종 오류·미지원 API·재생 실패·늦은 승인/거절·장치 종료·재시도를 확인하고 주입을 제거했다. 실제 장치 접근은 하지 않았다. CHK-042·[카메라 오류·취소·재시도 검증](camera-errors-validation-20261105.md); 운영 afe9f314/00807553 반영 완료.

## 기존 카드 시세 경로의 현행 계약 (CHK-041, 표본 검증 완료)

`GET /api/cards/catalog/remote/:encodedKey/prices`와 구형 `/:id/prices`는 같은 계약을 사용한다. `refresh=1`이면45초 상세 RAM 캐시를 건너뛰어 실제 원천을 조회한다. 응답은 HTTP `Cache-Control: no-store`이며 아래 `cached`는 서버 상세 캐시 여부다.

| 필드 | 의미 |
| --- | --- |
| `prices` | 금액·통화·판본·`observedAt`·거래처 상품 링크를 원천대로 보존한 가격 목록 |
| `status` | 가격 있음 `live`, 지원 원천의 가격 없음 `no_data`, 한국 공식 시세 미지원 `unsupported_source` |
| `checkedAt`, `cached` | 실제 상세 원천 조회 시각과45초 캐시 사용 여부. 가격 관측 시각과 다름 |
| `lastSuccessAt` | 가격이 있을 때만 조회 시각, 가격0건/미지원은 null |
| `stale`, `preferredVariant`, `source` | 기존 응답 호환 필드. 원천 실패는 성공한 빈 가격으로 바꾸지 않음 |

강제 조회 실패는 오류로 반환하고 기존 상세 캐시는 보존한다. UI는 마지막 가격을 경고와 함께 유지한다. 초기 영어 base1-4 14개 표본과 별도로 공개 등록 카드의 실제 API를 확인했다. 영어 sv05-002 22개 EUR/USD, 일본어 SV5K-002 7개 EUR, 한국 공식 BS2023002005 미지원0이었다. 강제 조회→캐시 적중→강제 재조회에서 cached·조회 시각·no-store를 확인했다. 가격은 원천 시점에 따라 달라지며 전체 카드나 국내 시세 보장이 아니다. FR-008·TASK-032·[사진 도구·시세 검증](photo-price-validation-20261104.md)

## API-006 실물 세트 목록 조회

`GET /api/cards/catalog/set?language=ja&setCode=SV5K&limit=24&offset=0`은 한 언어·세트의 목록을 읽는다. 언어는 ko·ja·en, limit은 1~100, offset은 0~10000 범위다. 요청마다 15초 상한과 취소 신호를 적용한다.

- `cards`는 현재 페이지, `set`은 언어·코드·이름이다. `hasMore/nextOffset`으로 다음 페이지를 요청하고 `pending`은 같은 offset에서 재개한다.
- `prefixIds`는 현재 원천 순서에서 offset 앞의 원래 판본 ID다. 다음 페이지를 합치기 전 이미 가져온 ID·순서·길이와 대조한다. 확인된 별칭이라도 원천 ID가 바뀌면 처음부터 조회한다.
- `total`은 검증된 목록 수이며 미확인은 null이다. `partial/errors`, 세트·언어 불일치, 부분 또는 총수 불일치에서는 확정 백분율을 보류한다. 한국어 SVAM의 실원천 목록 28종과 카드의 인쇄 분모 23은 다른 값이다.
- TCGdex 전송·JSON 단계의 일시 실패는 `pending:true`, `total:null`, 같은 `nextOffset`과 `errors[].reason=upstream-unavailable`로 재개한다. 오류 상태를 캐시하지 않으며 취소·전체15초 제한·잘못된 판본 검증은 성공으로 바꾸지 않는다.

FR-013 · FLOW-006 · UI-005 · TASK-030 · CHK-039. [수집 기능 검증 기록](collection-tools-validation-20261104.md).

## 2026-11-02 현재 기준

| ID | 방식·경로 | 현재 계약 |
| --- | --- | --- |
| API-004 | GET `/api/cards/catalog` | q·limit·offset으로 목록. 이미지 없는 메타데이터도 포함하며 image·edgeImage는 null. 기존 이미지 보유 항목은 버전 해시 URL 유지 |
| API-005 | POST `/api/cards/catalog/match` | 기존 OCR·윤곽선·MobileNet 후보 비교. 이미지 보유 카드만 반환하며 클라이언트도 이미지 없는 후보를 제외 |

`GET /api/cards/catalog/status`의 `cards`는 기존 계약대로 기준 이미지 수이며 전체 메타데이터 수로 바꾸지 않았다. DB 연결·설정 오류는 503이다. 기본 health 200은 카탈로그 준비 성공을 뜻하지 않는다. `/:id/image`, `/:id/edges`, `/:id/prices` 경로가 있고 이미지 미보유 바이너리 요청은 404다.

현재 `backend/app.js`는 `/api/cards` 요청 제한·3mb JSON 제한과 운영 정적 SPA 경로를 갖는다. 아래의 속도 제한 없음·API 없음 설명은 과거 기록이다. FR-010 ↔ FLOW-005 ↔ ENT-005/UI-004 ↔ CHK-014/TASK-020.

이하 2026-10-18 조사 내용은 과거 기록이다. 현재 상태는 이 절과 연결된 최신 점검·작업을 우선하며, 과거의 DB 없음·미통합·미검증 서술을 현재 사실로 해석하지 않는다.

## 공통 계약

다음 문단은 계정 API 추가 전 카드 API 조사 기록이다. PR #72의 인증·개인 저장 계약과 배포 상태는 이 문서 맨 위의 CHK-045를 따른다.

2026-10-18의 `backend/app.js`, `routes/cards.js`, `lib/card-search.js` 조사 당시 로그인·인증·API 버전 접두사·속도 제한과 카드 CRUD API는 없었다. 당시 프런트 Axios baseURL은 `/api`, 개발 프록시는3000 포트였고 오류는 `{ "error": "한국어 메시지" }` 형식이었다. 이후 요청 제한과 계정 API 추가를 이 과거 조사 내용으로 부정하지 않는다.

| ID | 방식·경로 | 요청·성공 | 오류·제한 |
| --- | --- | --- | --- |
| API-001 | GET `/`, `/api/health` | 200 `{"service":"Pocketbook API","status":"ok"}` | 외부 검색·DB 준비 상태를 검사하지 않음 |
| API-002 | GET `/api/cards/search?q=...` | q는 문자열, trim 후 2~180자. 200 `{results,provider,message}`, provider는 `Bing 이미지 검색` | 잘못된 q 400, 외부 요청 실패 502. 검색 타임아웃 15초. Cache-Control no-store |
| API-003 | GET `/api/cards/image?url=...` | 허용 썸네일의 이미지 바이너리 | URL 위반 400, fetch·콘텐츠 실패 502. 타임아웃 10초·리다이렉트 차단 |

## 검색 결과 항목

```json
{"title":"이미지 검색 후보","source":"https://example.com/card","original":"https://example.com/card.jpg","thumb":"/api/cards/image?url=인코딩한_허용_URL"}
```

`title` 최대 180자, source/original은 HTTP 또는 HTTPS. 원본 URL 중복 제거, 최대 16개. 정상 검색이라도 빈 results 배열이면 200과 안내 문구를 반환한다. 클라이언트가 추가하는 score는 API 필드가 아니다.

## 이미지 프록시 제한

- HTTPS, `ts1`~`ts4.mm.bing.net` 또는 `tse1`~`tse4.mm.bing.net`, 경로 `/th`만 허용한다.
- 포트·사용자명·비밀번호가 있으면 거부한다. 쿼리는 허용한다.
- 콘텐츠 타입은 jpeg/png/webp 접두사 검사, 실제 응답이 정상이어야 한다.
- 전체 arrayBuffer 수신 후 3MiB 초과를 거부한다. 수신 중 메모리 상한은 보장하지 않는다(RISK-008).
- 성공 시 원격 Content-Type, `private, max-age=3600`, `nosniff`를 설정한다.

## 기타 응답과 검증 상태

미등록 경로는 404 한국어 JSON, 공통 오류 처리기는 error.status 또는 500을 반환한다. JSON 파서 오류도 공통 처리 대상이다. API 런타임·실제 Bing 연동은 이번 문서 작업에서 실행하지 않았다(TASK-006, TASK-013).

## 완료 기준

- [x] 확인한 코드와 브랜치 출처를 기준으로 현재 구현을 기록했다.
- [x] 구현, 제안, 미확정 사항과 동작 검증을 구분했다.
- [ ] 연결된 후속 작업의 검증 결과를 확인한다.

## 2026-11-03 카탈로그 수집 확대

API-004/005의 카드 `source`는 최초 메타데이터 공급자를 나타낸다. TCGdex와 포켓몬코리아 고정 URL을 구분하고, 복수 source link로 행을 중복하지 않는다. `/:id/prices`는 존재하지만 시세 공급자가 지원하지 않는 카드에200·`prices:[]`·`status:unsupported_source`를 반환한다. 카드 자체가 없을 때만404다. [검증 기록](catalog-expansion-20261103.md)을 따른다.

## 2026-11-03 API 직접 조회·최소 캐시 (최신)

API-004의 GET /cards/catalog는 q/language/limit/offset으로 원격 조회하며 DB 쓰기를 하지 않는다. id는 tcgdex:ja:SV1a-004 같은 안정된 키다. /remote/:encodedKey/image|edges|prices 경로를 사용하고 옛 숫자 주소도 호환한다. 이미지 표시는 캐시 읽기/원격 프록시, 가격은 실시간 API, edges/사진 비교만 필요한 참조를 캐시한다. API-005의 POST /match는 선택 비교에 referenceId를 받을 수 있고 warnings를 정상 미일치와 구분한다. 상세는 [기술 계약](live-api-mode.md), [API 전환 검증](live-api-validation-20261103.md).

## 한국어 원천 검색 후속 (2026-11-03)

카탈로그 GET에서 `language=ko`와 `q=SV2a 025/165`를 보내면 실제 세트·번호·분모가 모두 일치하는 공식 인쇄본을 반환한다. `085/M-P`의 `printedDenominator`는 문자열 `M-P`, `setTotal`은 null이다. 공식 원격키의 미러 접미사와 기존 `partial/errors`·`offset/nextOffset` 계약을 유지한다. 검색·표시·시세는 DB에 적재하지 않는다. [번호·세트 검색 검증](korean-number-set-validation-20261103.md) (CHK-034).

깊은 페이지의 공식 원천 대조에는 요청당 9초를 배정한다(HTTP 제한 15초). 완료 전에는 `pending=true`, `scanned`(확인한 참조 수), `cards=[]`, `hasMore=true`, `nextOffset=요청한 offset`을 반환한다. 이때 같은 검색어·offset으로 재요청한다. 무결과·마지막 페이지·원천 오류와 구별한다. 처음 접근하는 깊은 페이지의 최종 결과까지는 여러 요청이 필요할 수 있다. [깊은 페이지 검증](deep-search-validation-20261103.md) (CHK-035).

공식 상세 조회가 404·410·5xx로 실패해 검수 자료를 사용한 카드에는 `metadataFallback=true`, `referenceVerifiedAt`, `verifiedImageSha256`이 포함된다. 검색은 `partial/errors`로 상태를 알리고 사진 비교 응답은 `warnings`를 전달한다. 보완 카드 하나를 검증할 수 없어도 다른 정상 카드는 반환한다. [리자몽 사진 검증](charizard-photo-validation-20261104.md) (CHK-036).

## CHK-037 · 2026-11-04 API 기준 이미지 탐색

POST /api/cards/catalog/match의 referenceId는 원격 키를 검증·준비한 뒤 그 숫자 ID 한 장만 직접 점수화한다. 일반 검색이나 전체 후보 순위가 선택 카드를 밀어내지 않는다. 다른 ID·언어는 거부하고 원본 OCR과 기존 점수 기준을 유지한다. [API 기준 이미지 검증](photo-api-discovery-validation-20261104.md) (CHK-037)를 따른다.

## CHK-038 · 2026-11-04 일본어 OCR 자동 탐색

기존 POST /match 계약을 유지한다. referenceId 없는 요청이 원래 OCR·추가 titleHint 또는 인쇄 접두어로 API를 조회해 자동 비교한다. 원래 title/footer/confidence와 검색3회/24이미지/60초 및 취소 상한은 유지한다. [일본어 OCR 자동 탐색 검증](ja-ocr-auto-validation-20261104.md) (CHK-038)을 따른다.
