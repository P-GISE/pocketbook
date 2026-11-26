# 카메라 오류·취소·재시도 검증

기준일2026-11-05 · CHK-042 · TASK-033 · FR-001/FLOW-001/UI-002. 상태: 요청한 모의 오류·취소·재시도 검증과 수정·배포 완료. 실제 휴대폰 촬영은 사용자 결정으로 보류했다. 기존 서버 회귀·빌드와 공개 사이트 모의 브라우저 시험을 구분하며 로컬 세팅/앱 실행·다른 프로젝트 DB 작업은 하지 않았다.

## 작업 전 기준과 재현

운영 소스는 e4bea12d57b6469357fb02f93b9e9c6894b34aa4, 이미지 sha256:4894737428bd90aeabf13cf7147345afaef09f7ad70448e4a29d8c3db1f3dea9다. 기존 사진·시세 작업은 [직전 검증](photo-price-validation-20261104.md)에 기록돼 있다.

공개 등록 화면에서 getUserMedia의 Promise를 모의 대기로 유지했을 때 대기 취소가 없고 시작 버튼이 활성화돼2개 요청이 생기는 문제를 재현했다. Canvas 모의 스트림의 ended를 전달한 뒤에도 활성 미리보기/자동 검사 안내가 남았다. 창 닫기 뒤 늦은 승인2건은 트랙2개가 종료되고 video가 분리되는 기존 정상 동작도 따로 확인했다. 이는 실제 장치를 켜거나 시스템 권한창을 조작한 결과가 아니다.

## 원인과 최소 수정 범위

- 권한 대기와 활성 스트림을 분리하지 않아 대기 취소·중복 시작 제어가 없다.
- getUserMedia/nextTick/play의 경계 뒤 세션·열림·단계·스트림 소유권을 확인하고 취소된 결과는 연결하지 않아야 한다.
- 언마운트로 refs가 없어져도 늦게 얻은 스트림을 정리해야 하며 이전 단계의 예약 콜백도 닫힌 등록창에서 카메라를 다시 시작하지 않아야 한다.
- 현재 스트림의 트랙 ended는 자동 검사·video·트랙을 정리하고 재시도를 안내해야 한다. 이전 스트림의 늦은 이벤트는 새 성공을 종료하면 안 된다.
- 권한 거절·장치 없음·장치 사용/재생 실패를 안내하고 사진 업로드와 재시도를 유지한다.

변경 대상은 CardRegistration.vue와 관련 프런트 회귀다. 백엔드 HTTP/DB 계약·모델·점수·사진 원본·개인 저장 형식·배포 정의는 변경 대상이 아니다. 실제 변경은 CardRegistration.vue·camera-lifecycle.test.mjs·기존 card-registration.test.mjs의3개 파일이다. 카메라 테스트 fixture의 `$nextTick`은 인자 없는 Promise 사용도 지원하도록 고쳤고 기존 촬영 복귀 fixture는 열린 dialog를 명시했다. 최종 head/후속 테스트 변경의 검토는 공개 검증·배포와 별도로 확인한다.

## 기존 서버 검증

| 항목 | 기록할 실제 결과 | 상태 |
| --- | --- | --- |
| 수정 전 RED | 기존 서버 이전 운영 소스에서 카메라14개 중7통과/7실패, 실제 실패 assertion 보존 | `red.txt` |
| 수정 후 GREEN | 카메라14/14, 전체 프런트142/142·0실패/취소/skip·18.749초. 후속 테스트 정리 대상14/14·460ms | `focused.txt`, `green.txt`, `implementation.md` |
| 독립 검토 | 최종1948bf4 CLEAR/APPROVE·차단 없음. 문자열 단정2개 제거, close/unmount 독립 검증으로 초기 지적 해결 | `review.md` 최종 재검토 절 |
| 자원·보존 기준 | 작업 전 사용 가능 RAM664MB·디스크 여유32GB, 전용8개 테이블 데이터 해시 및 다른17개 컨테이너 기준 저장 | `server-baseline.json`·후속 `append-preservation.json`; 캐시 증가 해석은 아래 참조 |

기존 서버 Vite production 빌드는1,442모듈·12.77초였고 기존 압축 표현을 풀어 원본/SRI 일치를 확인했다. 이는 실제 공개 전송 지연이나 실제 카메라 성공률을 측정한 값이 아니다.

실행은 기존 서버의 기존 의존성과 제한된 격리 환경(384MB/.5CPU·네트워크 없음·읽기 전용 임시 컨테이너)을 사용한다. 도구가 설치·설정돼 있다는 사실을 실행·통과로 대신하지 않는다. Aside는 업데이트 요구와 로컬 변경 금지 조건 때문에 업데이트하지 않고 내장 브라우저로 대체했다. Iron Laws MCP의 `pocketbook/front/src/components/pocketbook/CardRegistration.vue` 경로가 서비스에 없어 판정하지 못했으며 통과로 표시하지 않는다. 서버 회귀·소스 검토·CI와 구분한다.

## 공개 브라우저 모의 시나리오

| 시나리오 | 수정 후 실제 결과 | 상태 |
| --- | --- | --- |
| 무응답 권한 대기/중복 시작 | 대기 취소·시작 비활성·업로드 제공, 요청1개 | 통과 |
| 대기 취소/닫기 뒤 늦은 승인·거절 | 늦은 승인 트랙 종료, 옛 권한 거절이 새 성공에 영향 없음 | 통과 |
| 권한 거절·장치 없음/장치 사용 실패·조건 미지원·API 없음 | 원인별 안내·재시도·업로드 사용 가능 | 통과 |
| 영상 재생 실패/이전 재생의 늦은 거절 | 실패 트랙·video 정리, 새 성공 스트림은 보존 | 통과 |
| 장치 ended→재시도→이전 ended | 현재 종료 정리, 새 스트림 보존 | 통과 |
| 수동 끄기·Escape·창 닫기 | 종료 안내, 닫힌 상태·붙은 video 없음·살아 있는 트랙0 | 통과 |
| 업로드 대체·재촬영 단계 복귀 오류 | 원본 복원→촬영 단계 오류→다시 편집에서 canvas PNG 바이트 문자열 동일 | 통과 |
| 개인 자료/시험 주입 정리 | 원래 저장 문자열 완전 동일, 주입 제거·새로고침·기존 나오하1장 유지 | 통과 |

모의 getUserMedia·Canvas 스트림·오류/ended 주입을 공개 사이트 시험 탭에서만 사용했다. 논리 시나리오17개 통과, 모의 권한 요청14건, 종료 시 열린 등록창 없음·살아 있는 모의 트랙0·video 분리 상태였다. 최종 자산 `index-CAjOK1PZ.js`를 확인했다. 실제 카메라·마이크에는 접근하지 않았고 새로고침 후 주입 제거와 개인 저장소 동일성을 다시 확인했다. 언마운트 뒤 refs 제거와 nextTick/예약 callback 경합은 공개 기기 이탈 시험이 아니라 서버의 제어된 회귀 범위다.

원문 증거는 `.omo/evidence/camera-errors-20261105/`의 `browser-results.json`, `after-cleanup-ax.txt`, `after-pending.png`, `after-ended.png`, `after-device-error.png`, `after-photo-preserved.png`다. 시험 경계 코드는 `.omo/operations/camera-errors-20261105/browser-fixture.js`이며 서비스 코드나 영구 브라우저 설정으로 설치하지 않았다.

## 배포와 최종 자료 보존

앱 [PR #66](https://github.com/P-GISE/pocketbook/pull/66)의 최종 검토 head는1948bf4c59614b48d520c0a9df7ebd858a5eca3e다. [PR CI41962878572](https://github.com/P-GISE/pocketbook/actions/runs/41962878572) 성공 뒤 afe9f314333f33ca5dd3b925d4ae2438e9588960으로 통합했고 [push CI41963194587](https://github.com/P-GISE/pocketbook/actions/runs/41963194587)와 [정상 자동 배포41963483478](https://github.com/P-GISE/pocketbook/actions/runs/41963483478)도 성공했다. 실제 이미지 `sha256:00807553f21a203c7643f0a3ffb00c9d8c404d0622ace245013f01c3a4a04949`, receipt/OCI source afe9f314·push run41963194587 일치, healthy/OOMfalse/배포 진행표시 없음을 확인했다. 수동 승격이나 배포 정의 변경은 없었다.

최초 전체 테이블 동일성 검사는4개 캐시 테이블의 증가 때문에 실패했다. 전용 DB에 영어 Arcanine 참조22건(ID663~684)이 2026-11-05 03:44:01~03:44:27 UTC에 추가됐고, 이는 event 시작03:44:43 UTC 이전이다. 이 작업의 모의 카메라 시험은 Arcanine 조회나 원격 사진 매칭을 요청하지 않았으며 추가 요청의 주체는 확인하지 않았다. 전체 DB가 변하지 않았다고 표시하지 않고 새 참조를 삭제하지 않았다.

후속 분리 대조는 이번 작업 직전 전체8개 데이터 해시가 원래22건 기준과 같음을 먼저 확인한 뒤, 원래22건에 연결된 캐시 행·비캐시 테이블 전체를 같은 덤프 형식으로 다시 해시했다. 모두 동일했고 가격 행0·다른17개 컨테이너 ID/이미지/실행 상태도 보존됐다. 현재 참조는44건이다. `append-preservation.json`의 `wholeTableEquality:false`와 `baseline22AndAll8HashesPreserved:true`를 구분해 해석한다. 원래 개인 컬렉션도 저장 문자열이 완전히 같았다.

가이드16개와 상세 기록을 갱신했다. 기존 서버의 최종 문서 검사12개·로컬 링크275개·상태/완료/작업 참조/AGENTS 진입점 및 CRLF 공백 검사를 통과했다. main 동기화 대상 앱 트리(front/backend/Dockerfile/compose)는 운영afe9f314와 동일하며 main 워크플로를 유지한다. main 문서 병합과 실제 운영 배포의 증거는 구분한다.

## 미검증 범위와 다음 작업

실제 휴대폰 카메라·시스템 권한창·장치 분리·반사/기울기/흔들림·언어별 실사진 정확도는 검증하지 않는다. 앱 대기 취소는 브라우저 권한창을 강제로 닫거나 getUserMedia 자체를 중단하는 보장이 아니며 늦게 얻은 트랙을 정리하는 동작이다. TASK-013·026 전체는 진행 중으로 유지하고 실제 기기 검증은 사용자가 재개할 때 수행한다.

## 브라우저 API 문서와 검증 해석

[MDN getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)는 사용자가 선택하지 않으면 Promise가 정착하지 않을 수 있음을 설명한다. 따라서 앱 취소는 요청을 무효화하고 늦게 얻은 트랙을 종료하는 의미이며 시스템 권한창 강제 종료를 보장하지 않는다. [MDN ended 이벤트](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/ended_event)는 권한 회수·장치 제거와 같은 원천 종료를 설명하며 `track.stop()` 호출 자체는 ended를 발생시키지 않는다고 구분한다. 수동 종료와 장치 ended를 별도로 검증한다.
