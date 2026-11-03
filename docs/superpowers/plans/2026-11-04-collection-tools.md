# 추천 수집 기능 구현 계획

사용자가 승인한 후보 비교·수정 → 중복·수량 → 위시리스트·세트 수집률을 기존 서버에서 검증·배포한다. 로컬 설치/설정/앱 실행·다른 프로젝트 DB 변경 금지.

## 수용 기준 (PM WWA)
- FR-011/TASK-028 후보 비교·정정: 등록 후보의 언어·세트·번호·이미지를 비교해 선택하고, 기존 카드의 잘못 연결된 참조를 API 검색으로 수정한다. 카드 ID·스캔/원본 사진·메모·바인더 위치를 보존하고 저장 실패는 원복한다.
- FR-012/TASK-029 중복·수량: 같은 판본의 보유 수량과 각 실물 카드 위치를 표시하고 독립 사본1장을 추가한다. 언어·판본이 다른 카드나 이름만 같은 직접입력 카드를 합치지 않는다. 기존 카드/배치를 삭제하거나 합치는 마이그레이션은 없다.
- FR-013/TASK-030 위시리스트·수집률: API 카드를 위시리스트에 넣고 제거하며 새로고침/백업복원 후 유지한다. 관심 세트의 실제 원격 목록을 조회해 중복 실물 수를 제외한 보유 종류/목록 종류와 누락 카드를 표시한다. 부분/원천오류/포켓카드/언어·세트 불일치에서는 완전 수집률을 확정하지 않는다. 전체 카탈로그나 가격을 DB로 가져오지 않는다.

## 구현 책임
1. 카드 후보/정정: cardCatalog.js 메타데이터 보존·정정 helper, CardRegistration 후보선택, CardReferenceEditor dialog, 해당 tests.
2. 개인 컬렉션: PocketbookView 수량/위치·사본추가·정정저장·관리 dialog 연결, pocketbook.js 선택적wishlist/trackedSets 보존·백업검증, collectionTools.js 판본키/중복·위치/진행률 순수연산, 해당 tests.
3. 수집관리 UI: CollectionTracker dialog, API 검색/위시리스트/관심세트 목록·누락표시·부분상태·취소, 해당 tests.
4. 루트: 라이브 세트 API를 기존 원천/검증/취소 경계로 제공하고 서버 API fixture·보존·전체 검사·빌드·독립검토·배포·공개 QA를 책임진다.

## 공유 계약
- CardReferenceEditor.open(card), finish(), emits save {id,match}; correctCardReference(card,match)는 id/개인사진/메모를 보존한다.
- CollectionTracker props cards,wishlist,trackedSets,disabled; open()/finish(), emits update:wishlist, update:trackedSets (전체 배열). 위시 항목은 remote id/name/language/setCode/setName/number/image/source. 관심 세트는 language,setCode,setName만 저장하고 전체 목록은 저장하지 않는다.
- GET /api/cards/catalog/set?language=ko|ja|en&setCode=...&limit=24&offset=0 → cards,total,hasMore,nextOffset,pending,partial,errors,set. 한일영 실제 물리카드 목록. total은 원천이 제공한 전체 목록 수 또는 조회완료 시 확인된 수이며 없으면 null.
- 개인 저장 version2 유지, optional wishlist/trackedSets 추가(기존 파일 defaults []). 트랜잭션/내보내기/복원은 두 필드를 모두 보존하고 손상/용량초과 때 원래 데이터를 보존한다.

## 실행/검증 순서
1. 기존 서버 자원·source·DB22건·다른17컨테이너 baseline 기록.
2. 담당별 실패 가능한 회귀 검사를 먼저 추가하고 기존 서버에서 이전 코드 RED/수정 GREEN 확인. 로컬 앱 실행 금지.
3. 전체 backend/front와 서버 후보 빌드·실원천 한일영 API를 검증. 백업복원/손상/중복·다른언어·정정/취소/저장실패를 확인한다.
4. 독립 소스 검토 지적을 해결하고 PR CI→운영 push CI→event 배포. 실제 source/image/receipt와 DB/다른17 보존 확인.
5. 공개 브라우저에서 별도 시험 컬렉션을 사용해 기능/새로고침/화면폭 검증하고 실제 사용자 컬렉션은 덮어쓰지 않는다. 가이드 전체와 main 동기화 후 결과와 미검증 한계를 보고한다.
