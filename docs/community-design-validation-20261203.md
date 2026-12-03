# 공유·대화·거래 디자인 통일 검증

2026-12-03 Asia/Seoul. 기존 Pocketbook 전체 디자인에 맞추라는 사용자 요청으로 QA 화면을 수정했다. 운영 배포는 하지 않았다.

## 변경

- 기존 `assets/pocketbook/style.css`의 종이색·흰 표면·차콜 글자·회색 선, DM Sans/Noto Sans KR을 재사용했다.
- 제목 22/15px, 패널 12px·입력 8px·모달 16px 모서리, 간격과 상태 표기를 커뮤니티 토큰으로 통일했다. 오류색은 기존 계정 화면에서 가져왔다.
- 공유 창을 제목/바인더 요약·공개 상태/링크/동작/안내로 나눴다. 기존 modal의 중앙 정렬·배경 흐림·그림자를 사용한다.
- 공개 바인더는 사용자의 페이지색·표지색과 5:7 카드 비율을 유지하며 빈 포켓과 문의 상태를 정돈했다.
- 대화는 목록·메시지·거래 정보로 구분했다. 데스크톱은 248px 목록/가변 메시지/264px 거래 정보, 모바일은 메시지 우선 순서로 표시한다.
- API/상태 변경 함수는 건드리지 않았다. 이전 QA 소스와 현재 세 Vue 컴포넌트의 script 내용이 모두 일치한다. `script-comparison.json`으로 대조했다.

## 실행한 검증

| 항목 | 결과 | 근거 |
|---|---|---|
| 관련 로컬 회귀 | 28 pass / 0 fail | 실제 실행 결과 |
| QA frontend 전체 | 232 pass / 0 fail / 0 skip | `.omo/evidence/community-design/tests-build.log` |
| QA Vite 빌드 | 초기 디자인 및 최종 CSS 토큰/순서 수정 후 성공 | `tests-build.log`, `final-build.log` |
| 실제 Aside 대화 화면 | 카드·메시지 3개·예약 금액·양측 확인 상태 표시 | `conversation-desktop.png`, `conversation-mobile.png` |
| 실제 공유 화면·모달 | 공개 상태·바인더·빈 포켓·요약·모달 정렬 확인 | `shared-binder.png`, `share-dialog.webp` |
| 반응형 | 390/1180/1440px에서 문서 가로 넘침 없음 | `layout-final.json`, `shared-metrics.json` |
| 실제 스타일 | DM Sans/Noto, 22px 제목(모바일20px), 12px 패널,16px 간격,새 버튼44px | `layout-final.json` |
| 모달 | 실제 width520px·radius16px·화면 중앙, 바인더 헤더 공유 버튼 radius8px | Aside DOM 측정 |
| 정리 | 이번 디자인용 합성 계정3개 삭제·세션 무효화, credential 파일 삭제 | QA cleanup API 결과 |

위 근거 파일은 `.omo/evidence/community-design/` 아래에 있다. 스크린샷에는 실제 사용자의 카드가 아닌 QA 합성 카드와 계정을 사용했다.

Aside의 반복 캡처 시간 초과는 Windows에서 해당 창이 최소화된 상태였던 것이 원인이었다. Computer Use로 반환된 Aside 창 하나를 선택해 복원한 뒤 Aside 캡처를 완료했다. 최종 스크린샷은 구현된 웹 페이지에서 생성한 것이며 이미지로 화면을 대체하지 않았다.

실휴대폰 터치·Lighthouse 점수는 이번 검증에 포함하지 않았다. 빌드의 기존 대형 chunk 경고는 남아 있다.
