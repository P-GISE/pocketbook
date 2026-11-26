# 통합 포켓몬 UI 구현 계획 — 2026-11-27

요청 원문은 사용자가 실행을 지시한 첨부 리디자인 사양이다. 기존 Vue/Vite 구조와 최근 배포9dc136f를 기준으로 구현한다.

1. 공통: 기존 토큰을 문서화하고 공유 진행 계산을 단일 순수 함수로 추출한다. 조건 경계와36~39/40 구분을 테스트한다.
2. 병렬 소유권: AccountNav/헤더 장식, AccountView/트레이너 요약, PocketbookView/갤러리 모달을 별도 담당자가 구현한다. 루트는 진행 배경·공통토큰·통합·검증·배포를 담당한다.
3. 메인: 장식 레이어만 덧붙이고 기존 챔피언 로드·바인더·서랍·50:50 영역 치수를 비교한다. 삭제버튼을 기존 삭제 함수에 연결한다.
4. 검증: 전체frontend tests, production build, six viewport captures, portrait/landscape/square, opt-in effects/reset/reduced motion, market mock real values/empty/loading/error, ownership stale-request guard. 신규 테스트 계정에서 등록·삭제·실제 마우스 dragTo·새로고침·프로필실데이터·계정편집/비밀번호/로그아웃/탈퇴를 검증한다. 실제 사용자 컬렉션은 접근하지 않는다.
5. 리뷰 및 출시: 단일 독립 리뷰, 발견 수정 후 최종 재검증. 기존 런타임 위에 frontend-only 이미지, 이전 이미지 보존·health·마운트 및 다른컨테이너 보존·공개자산 해시 일치 확인. 미검증항목은 최종보고에 표시한다.

기존에 재사용 가능한 자산만 사용하고 누워있는 새 포즈 등 없는 리소스를 변형해서 만들지 않는다. 실제 카메라·실기기 터치와 모든 외부 거래처/모든 카드 시세 커버리지는 별도 한계로 남긴다.
