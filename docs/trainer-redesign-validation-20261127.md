# Pocketbook 통합 트레이너 리디자인 검증

2026-11-27 한국 시간. 기존5323b1a(앱9dc136f)를 기준으로 첨부40개 항목을 적용했다.

## 구현과 재사용

- 공통: App.vue에서 trainer-theme.css 로드. 기존네이비/노랑·주황/파스텔/골드·글꼴을 재사용하고 button,secondary,kicker 토큰 통일.
- 헤더: AccountNav.vue + TrainerRestingPlace.vue. 기존48px 행과 하단선 유지, 기존투명 이미지5개를 서로다른 높이·겹침·접촉그림자로 배치. 가용폭에따라5→4→2→0, 장식은 aria-hidden/pointer-events:none. 새 포즈를 왜곡해서 만들지 않았고 정적 장식으로 보유포켓몬 의미를 부여하지 않았다. 진행도별 헤더 캐릭터 변경은 선택항목으로 이번 구현에 포함하지 않았다.
- 중앙: trainerJourney.js의 기존1/3/5/8/12/18/26/36조건과40챔피언 계산을 JourneyBackdrop.vue가 읽는다.16장→초련,36~39→FINAL BATTLE,40부터챔피언. 기존배지색 기반9종배경, 닫힌책의 충분한가용폭에서만 목표·캐릭터 표시. 절대위치배경이라 바인더설정/크기/포켓/사진/북마크는 변경하지 않는다.
- 갤러리: PocketbookView.vue + CardShowcase.vue + card-gallery.css.1160px·90dvh·고정헤더·약45:55전시/정보. 데스크톱우측내부스크롤,모바일1열. 원본contain·별도확대dialog·기본off감상효과. 미세tilt는mouse/fine/hover/no-reduced에서만,leave/cancel/reset·ESC지원. 시각효과는원본파일과분리.
- CARD MARKET: 기존최저가/배송국가/등급/매물/매입가/거래처링크·경고/시세선택·캐시·실패·제공안함상태및요청methods를유지하고한영역으로묶음.국내미제공상태에임의가격생성없음.
- 삭제: 이전검증에서발견한미연결deleteCard함수를명확한삭제버튼에연결.기존확인·transaction·실패시보존유지.
- 계정: AccountView.vue와TrainerProfileCard.vue.로그인WELCOME BACK/가입A NEW ADVENTURE,기존2단구조·캡슐탭.프로필은인증된본인의기존collectionGET으로닉네임/가입일/카드/바인더/배지/다음목표/챔피언을표시.로딩/오류와0을분리,소유자·요청세대·언마운트가드.기존폼/보안/인증/저장methods불변.

## 실행한 검증

- frontend node tests223/223,production Vite build성공.기존500kB chunk경고유지.
- Edge의실제production preview에서1920×1080,1440×900,1366×768,1024×900,768×1024,390×844의메인·갤러리·프로필·로그인·가입30화면캡처.가로넘침없음,header48px,sidebar50:50,서랍이미지최소110px,모달90dvh확인.
- 브라우저감상효과toggle/leave복귀,확대dialog ESC후기존모달유지,정보수정,삭제취소/확정,16→15장,진행도0/16/36/39/40확인.
- 시세는브라우저mock로실제숫자형식USD12.50/EUR9.25·빈상태·조회실패를분리검증.외부거래처의실제전체가격커버리지주장은하지않는다.
- 프로필의다른소유자늦은응답/실패/언마운트데이터격리테스트포함.단일독립리뷰APPROVE/차단문제0.

## 검증 한계

실기기카메라·실기기터치,모든포켓몬/포토카드의인식,외부거래처모든시세,전체접근성인증과Lighthouse100측정은수행하지않았다.프런트의시각리디자인범위이며API/DB/schema/인증정책/저장프로토콜을바꾸지않았다.기존사용자컬렉션은실행·검증에사용하지않는다.

배포와운영테스트계정결과는아래에추가한다.
