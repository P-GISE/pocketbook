# Pocketbook 프로젝트 가이드

## 2026-11-11 사진 인식 후속 배포

마지막 확인 배포는 543a2c0 / sha256:522a7753 (15:40:13 한국 시간)이다. 보정 사진에서 후보를 찾지 못하면 원본으로 재시도하고, 인식 요청에는 크기 제한 내에서 PNG를 우선 사용해 비교용 픽셀을 보존한다. 배포 영수증과 검증 범위는 [CHK-056](10_파일_점검_현황.md#chk-056) 참조.

## 2026-11-11 한국 공식 검색·사진 후보 복구 · TASK-043/CHK-055

최종5bbc6bc/3e8e543f를02:45:53 한국 시간에 배포하고 실제 Aside 공개 한·일·영 사진3/3 첫 수용 후보·나옹 이름/세트 검색·기준 이미지를 확인했다. 최초b3ea의 일본어 세트 오인 실패와 후속 수정은 [CHK-055](10_파일_점검_현황.md#chk-055)에 보존한다. 구현은04·07, 상태는99가 원본이며 공개API 후 최종 감사·백업SHA 재대조·서버 가이드 검사까지 통과해 요청 표본 범위에서 완료했다. 실제 저장·MobileNet·실휴대폰은 이번 검증이 아니며 TASK-021/026 진행 중·TASK-013 보류를 유지한다.

## 2026-11-11 카드 중심 열린 바인더 · TASK-042/CHK-054

PR #94/3ebb78e9의 카드 중심 바인더를11월11일00:10:06 한국 시간에 이미지871ab5e2로 배포했다. 서버196/196·PR CI와 실제 Aside PC/모바일·북마크 저장/새로고침·소유 시험 계정 정리·최종 백업/실제 복원·최종 감사를 확인했다. 구현은06, 상세 증거와 문서 검사 결과는 [CHK-054](10_파일_점검_현황.md#chk-054), 작업 상태는99를 따른다. [작성자 로컬191개·렌더 이력](card-focused-binder-validation-20261110.md)과 실휴대폰TASK-013 보류를 유지한다.

## 2026-11-10 PR #91 운영 반영 · 다중 단서 인식 검증

CHK-052의 [PR #91 운영 검증](pr91-server-deployment-20261110.md)은 배포·Aside PC/모바일·북마크·정리·실제 복원까지 완료했다. TASK-041/CHK-053의 [다중 단서 인식](recognition-evidence-validation-20261110.md)은 PR #92/65832a58 통합·서버 회귀·사진 재검증을 거쳐15:14:58 한국 시간에 배포했다. Aside 한일영5장 등록·저장·새로고침과 소유 계정 탈퇴도 통과했으며 15:56:55 한국 시간 정리 후 최종 백업·실제 복원도 통과해 요청 표본 범위에서 완료했다. 아래 이력의 운영 SHA는 당시 기록으로 보존한다. 최신 상태는 10과 99를 따르며 실휴대폰 TASK-013은 보류 상태다.

## 2026-11-09 자동 비교 시간 초과 개선 · CHK-051 표본 범위 완료

PR #88 배포 뒤 남은 초기 로딩·추가 비교 시간 초과를 PR #89로 보완해 `bddcdac6/114be052`를21:40:01 한국 시간에 기존 서버에 배포했다. 강한 서버 후보 우선 표시, 준비45초·비교15초 분리와 실제 완료 후보 경고를 서버188개 검사·성공 PR CI42616020480으로 확인했다. Aside 한일영 공개 원천3장의 등록·저장·재로그인 복원, 소유 계정 탈퇴·다른 자료 보존 및21:59:47 실제 백업 복원을 통과해 TASK-039/CHK-051을 이 표본 범위에서 완료했다. 자동 테두리 추출 실패는 TASK-040으로 남기며 실휴대폰 촬영·전체 인식 정확도를 완료한 것은 아니다. [실제 결과와 남은 한계](comparison-timeout-validation-20261109.md)를 최신 근거로 따르고 아래 날짜별 결과는 당시 이력으로 보존한다.

## 2026-11-09 Aside 실제 로그인·디자인 재검증 · CHK-050 요청 범위 완료

PR #85의 `a84d5b5e/cf57cdb1`을11월9일00:37:02 한국 시간에 기존 서버에 실제 배포했다. Aside에서 합성2계정으로 로그인해 빈 상세 패널의 모바일 전체폭, 확대 닫기44×44px·사진 편집 버튼44px, 흰색 바인더·북마크·PC/모바일 주요 화면을 재검증했다. 실제 PNG110장과 수정 후19개 화면 측정 파일52행에서 페이지/대화상자 가로 넘침 없음을 확인했다. 소유2계정만 정리하고 다른3계정·기존8개 테이블/68건·다른17개 컨테이너를 보존했으며00:56:39 실제 백업 복원까지 통과했다.

이번 요청의 디자인 수정·배포·Aside 검증 범위는 완료다. 합성 이미지 자동 비교 준비 시간 초과는 수정 전후 남아 수동 등록 대체를 확인했으며, TASK-038의 이메일·비밀번호 변경·탈퇴 성공 UI와 실물 촬영·터치는 별도 미검증이다. 이전 CHK-049/PR #84와 작성자 이력은 보존한다. [정확한 표본·배포·복원·남은 한계](aside-design-validation-20261109.md).

## 2026-11-08 PR #79 중복 정리 · CHK-049

최신 main과 운영6e8의 front/backend 전체·실행 설정·배포/보안 scripts가 같아 PR #79는 앱 중복으로 종료한다. 빠진 backend/data 제외와 운영의 MySQL 계정 격리 CI 설정은 main에 보존하며 main 전용 계약 CI·최신 문서·도구는 유지한다. #77/#78 흰색 디자인은 실제 운영6e8/e2a와 공개 CSS/JS5개 해시 일치로 재확인했다. 이번에는 로그인 후 바인더 재검증·재배포·DB 변경을 하지 않았으며 직전 동일 이미지의 공개 화면 증거와 구분한다. TASK-037 표본 완료·TASK-038 성공 credential/탈퇴 UI 미실행 상태는 유지한다. [전체 비교·의도적 차이·검증 한계](pr79-integration-audit-20261108.md).

## 2026-11-08 계정 관리·반응형 · 배포·검증 완료 범위와 남은 UI 확인

최종 운영은 PR #81의 `6e8a0e47/e2a665d3`이며 2026-11-08 22:38:06 한국 시간에 기존 서버에서 실제 배포했다. 공통1920px·흰색 바인더, 모바일 서랍 전체폭·44px 페이지 버튼, 북마크 대상 표시를 수정했고 공개 홈320~2560px의9개 폭과 계정·검색·등록 대화상자 표본에서 페이지 가로 넘침 없음을 확인했다. 프로필 변경·유지와 잘못된 탈퇴 확인 이메일의 비활성화도 실제 UI에서 확인했다. 계정 관리 API61건은 기존 서버 loopback의 직전586 운영에서 통과했으며 최종판과 백엔드/AccountView 동일성 및 최종 이미지 격리8건을 별도로 확인했다.

23:00:14 한국 시간 최종 감사와23:00:35 정리 후 실제 백업 복원을 통과했다. 소유 UI 시험 계정만 정리하고 다른3계정·원래8개 테이블/68건·다른17개 컨테이너를 보존했다. 전용 MySQL512MiB OOM 자동 재시작1회는640MiB 조치 후 추가 OOM 없이 복원됐으며 앱은 healthy/restarts0이다. TASK-037 디자인은 이 공개 표본 범위에서 배포·검증을 마쳤고 작성자 CHK-046/047 이력은 보존한다. TASK-038/CHK-048의 배포·API·반응형·정리·감사는 완료했지만 **이메일·비밀번호 변경·탈퇴의 실제 브라우저 성공 제출은 미실행으로 남아 진행 중**이다. 실물 촬영·터치, 전체 접근성 인증을 뜻하지 않는다. [정확한 검증 표본·한계·후속 작업](account-management-responsive-20261108.md).


## 2026-11-08 · 디자인 릴리스 artifact 정리와 재시도

다음은 동시 작업자가 origin/main@9259216에 반영한 artifact 경로의 당시 조사 이력이다. 해당 작성자의 로컬 Git·정리 작업을 이번 서버 전용 실행자의 작업으로 집계하지 않는다. 정상 artifact/event 경로의 용량 차단은 유지되지만, 별도 명시 승인·새 검토 manifest를 거친 실제 서버 이미지 배포 상태는 위 TASK-038/CHK-048 및 상세 실행 기록이 우선한다.

TASK-037 디자인은 PR #77로 `main@3d2c6b8`, PR #78과 모바일 북마크 후속 PR #80으로 운영 브랜치 `feature/cardbook@586312f`까지 반영됐다. GitHub Actions의 이전 운영 이미지 artifact `13396525920`(226,694,373바이트)는 서버 백업 사본을 확인한 뒤 사용자 승인으로 삭제했다. 저장소에는 서로 다른 실행 근거인 `pocketbook-runtime-evidence` 21개, 합계 11,027바이트만 남겼다. Actions cache는 artifact와 별도 저장 영역이므로 삭제하지 않았다.

최신 push CI `42482830582` attempt2는 소스·프런트/백엔드·이미지·보안 검사와 패키징을 통과했지만 `upload-artifact`에서 저장 용량 재계산 대기로 실패했다. GitHub 안내는 삭제 반영까지 6~12시간이며 실제 해제 시각은 미정이다. 새 artifact와 event 배포가 없으므로 디자인의 공개 운영 반영을 완료로 표시하지 않는다. 기존 자동 배포 정책을 우회하거나 이전 계정 배포용 일회성 서버 빌드 경로를 재사용하지 않았다. 상세는 CHK-047·TASK-037·RISK-020을 따른다.

## 2026-11-08 19:56 한국 시간 · 계정 저장 실제 배포

최종20:21:59 한국 시간 감사와 후속 백업 실제 복원에서 합성 계정A/B만 정리·원래8개 테이블/68건·다른17개 컨테이너·DB 환경/네트워크/권한·정상 배포 설정 보존을 확인했다. 운영 healthy/OOMfalse/restarts0이며 TASK-036은 요청 계정 저장·격리·배포 범위에서 완료다. 검증 원문은 `post-deploy.json`, `post-deploy-backup.json`, `public-cleanup-a.json`, `public-cleanup-b.json`이다.

사용자의 기존 서버 직접 빌드·배포 요청에 따라 검토한 소스 `0f12809b6f8a9b16175b6a980c70db0db84abd95`를 그대로 빌드하고 이미지 `sha256:a8f8a8ba9debd1d981cf1950c2de5734fd9948d79a165f0f615d19352507a3bc`를 배포했다. receipt 시각은2026-11-08 10:56:57UTC(한국 시간19:56:57)다. 배포 출처는 `reviewed-server-image`, `run_id:null`이며 실패한 GitHub CI42467590424를 이미지 출처나 성공한 배포 run으로 사용하지 않았다.

공개 HTTPS에서 합성2계정의 가입·로그인, 바인더·북마크 UI 저장, 합성 사진 API 저장 후 UI 복원, 독립 세션 격리·소유자 위조·revision 충돌, 로그아웃·재로그인을 확인했다. 기존 브라우저 원문은 보존했다. GitHub 용량 오류는 남아 있지만 이번 계정 기능의 배포 차단은 별도로 검토·승인한 일회 서버 이미지 경로로 해소했다. 정상 자동배포 정책·설정·root 진입점 핀은 변경하지 않았다. [최종 실행 근거와 검증 한계](accounts-server-build-20261108.md).

아래 업로드 대기·구버전 운영 기록은 직접 빌드 요청 전의 이력이다. 실제 휴대폰 촬영·실물 카드 인식 정확도, 프로필/이메일·비밀번호 변경·탈퇴 UI, 외부 백업까지 완료한 것은 아니다.


## 2026-11-08 19:19 이전 이력 · DB 준비 완료, 배포 차단

재확인(한국 시간19:19): push42467590424 attempt3도 업로드 용량 오류로 실패했고 해당 run의 artifact는0개다.19:17 기존 서버 재감사에서 원래8개 테이블·68건/다른17개 컨테이너·기존 운영16db8e8 보존과 내부 health를 확인했다. 새 배포·공개 계정 검증은 여전히 미완료다. [재확인 근거](accounts-validation-20261108.md#2026-11-08-1919-용량-재확인).

TASK-036/CHK-045: PR #72를 `feature/cardbook@0f12809b`에 통합했다. 기존 서버에서 전용 DB의 변경 전후 백업·실제 격리 복원, 새 계정 테이블 3개와 앱 CRUD 권한, 백엔드215·프런트167개(건너뜀0), 빌드·합성 계정2개의 저장·격리8개 검사를 확인했다. 앱에 CREATE 권한을 주지 않고 관리자 경로로 필요한 테이블을 준비했다.

현재 차단 원인은 DB 권한이 아니라 GitHub artifact 저장 용량이다. PR CI42467314532는 성공했지만 통합 후 push CI42467590424는 attempt1과 재시도 attempt2 모두 검사·이미지 패키징 뒤 업로드에서 실패했다. 사용자 승인에 따라 이전25개 이미지 ZIP 4,178,144,616바이트를 기존 서버에 검증·보관한 뒤 GitHub 사본만 삭제했지만 용량 재계산은 아직 반영되지 않았다. GitHub 안내는6~12시간 재계산 주기이며 해제 시각은 확정하지 않는다. 운영 앱은 기존 `16db8e81/a1e9d1e6`이며 새 계정 기능의 공개 사이트 검증은 아직 수행하지 않았다. 이 PR #73으로 main 앱 소스32개 경로·가이드를 동기화하고 main CI는 보존한다. 이 문서 변경을 실제 배포로 집계하지 않는다. [계정 저장 검증 기록](accounts-validation-20261108.md) · [운영 절차](accounts-production.md).

로컬 앱 설정·실행 및 다른 프로젝트 DB 변경은 하지 않았다. 기존 브라우저 자료는 보존하고 임의 계정으로 자동 이전하지 않는다. 이하 날짜별 기록의 완료 주장은 해당 작업 당시 범위다.

## 2026-11-05 한국어·저화질 인식과 페이지 북마크 · 요청 범위 완료

최근 작업: TASK-034/CHK-043 인식과 TASK-035/CHK-044 페이지 북마크의 요청 범위 완료. 기존 서버·개인 v2 자료·API 최소 캐시 경계를 유지했다.

기존 서버 front152/backend195·빌드1442모듈12.79초·압축/SRI·독립 검토를 통과했다. 운영 16db8e81/a1e9d1e6, CI 41986355108·event 41986703089 성공과 실제 receipt/healthy를 확인했다. 공개 저화질4장 등록·새로고침, 북마크 이동·복원·모바일 및 원래68건/개인 자료 보존의 정확한 범위와 한계는 검증 보고서를 따른다.

실제 휴대폰 촬영은 사용자 결정으로 보류하며 TASK-013·021·026 전체는 진행 중이다. 합성 표본 성공은 실물 전체 정확도의 증거가 아니다. 기존 서버에서만 작업했고 로컬 앱·의존성 설정/실행 및 다른 프로젝트 DB는 변경하지 않았다. [한국어·저화질 인식과 페이지 북마크 검증](ko-quality-bookmarks-validation-20261105.md)

이하 기존 본문은 당시 검증 이력이며 최신 운영 기준은 위 결과와 연결된 검증 보고서를 따른다.


## 작업 시작·종료 규칙

- `docs/AGENTS.md`와 같은 폴더의 `00`~`10`, `99_해야할일..md` 전체를 **프로젝트 가이드**라고 지칭한다. 사용자 요청에 따라 모두 `docs/`에 둔다.
- 모든 작업을 시작하기 전에 `docs/AGENTS.md`와 프로젝트 가이드를 읽고 현재 규칙, 작업 상태, 관련 문서를 확인한다. 하위 디렉터리의 `AGENTS.md`가 있으면 해당 작업 범위의 규칙도 읽는다.
- 작업을 끝내기 전에 프로젝트 가이드를 업데이트한다. 이번 작업에서 확정된 결정, 작업 방식·구조의 변경, 검증 결과와 미완료 사항, 다음 작업에 필요한 정보를 반영한다.
- 상세 설계는 해당 번호 문서, 검증 근거는 `10_파일_점검_현황.md`, 작업 상태는 `99_해야할일..md`에 기록하고 프로젝트 가이드에서는 연결한다. 변경할 상시 규칙이 없는 작업도 아래 최근 작업 기록을 갱신한다.
- 프로젝트 가이드와 관련 문서의 내용이 실제 작업 결과와 일치하는지 확인한 뒤 작업 종료 결과를 보고한다.

## 대화와 프로젝트 가이드 업데이트의 기본 의미

- 일반 대화·기획·개발에서도 저장소에 있는 MCP, 스킬, 플러그인, 에이전트 구성과 MVP 관련 기획 자료를 먼저 확인하고 작업에 맞는 기능을 활용한다. 사용자가 매번 도구 사용을 재요청할 필요는 없다.
- 시작점은 `.agents/skills/`, `.codex/config.toml`, `tools/sources.json`, `docs/development-tools.md`다. 관련 스킬의 실제 지침을 읽고 적용하며, 호스트가 같은 스킬을 제공하면 중복 실행하지 않는다.
- 설치·설정 파일의 존재와 현재 세션의 실행 가능 여부를 구분한다. 사용할 수 없는 MCP·플러그인·에이전트는 실행했다고 표현하지 않고 제한과 대체 방법을 기록한다. 모든 도구를 매 대화마다 일괄 실행하는 의미는 아니다.
- “프로젝트 가이드 업데이트”는 대상 GitHub 저장소의 폴더·문서·코드·도구 구성을 읽고 현재 상태와 사용자 결정에 맞춰 방향성, 우선순위, 다음 작업을 갱신하라는 요청이다. 문서 위치를 다시 묻기 전에 현재 체크아웃과 저장소에서 대상을 찾는다. 여러 후보가 있어 식별할 수 없을 때만 질문한다.
- 원격 브랜치와 로컬 변경을 구분하고 기존 작업을 보존한다. 조사한 경로·리비전과 확인하지 못한 범위를 10에 남기며, 확정된 방향은 해당 번호 문서에, 다음 행동은 99에 반영한다. 이 요청만으로 미확정 MVP 범위를 확정하거나 도구 설치·앱 병합·배포가 완료되었다고 처리하지 않는다.

## 최근 작업 기록

- 2026-11-08 · TASK-037/CHK-046 자연광 바인더 디자인의 동시 작업자 작성 이력(당시 로컬 검증 보고이며 이번 서버 전용 실행 아님). 밝은 중성 화이트·아주 옅은 회색·저채도 녹색 토큰, 좌우 카드 패널 최대228~240px와 동일 높이, 중앙 바인더 최대1120px, 상단44px 도구, 중앙480px 북마크 편집창을 적용했다. 카드 이미지·저장 계약과 기존 사용자 테마는 변경하지 않았다. 로컬 회귀·빌드·데스크톱/390px 격리 렌더를 확인했으며 push·배포·공개 계정 검증은 미실행이다.

- 2026-11-05 · CHK-042/TASK-033 요청 모의 범위 완료. 기존 서버 RED14중7실패→대상14/전체142·빌드/압축과 최종 CLEAR/APPROVE, 공개 모의17건을 확인하고 운영 afe9f314/00807553·push41963194587/event41963483478 성공·receipt/healthy를 대조했다. 원래 개인 저장 문자열·트랙 정리·시험 주입 제거를 확인했다. 전용 DB 전체 해시 동일성은 추가 캐시22건으로 실패했고 최초22건의8개 해시·비캐시 테이블·가격0·다른17개 컨테이너 보존을 따로 확인했다. 새 캐시는 배포 event 시작 이전이며 행위자는 미확인으로 삭제하지 않았다. [카메라 오류·취소·재시도 검증](camera-errors-validation-20261105.md). 실제 휴대폰 촬영은 사용자 결정으로 보류하고 TASK-013·026 전체는 진행 중이다. 로컬 세팅·다른 프로젝트 DB·모델·점수·배포 정의는 변경하지 않았다.

- 2026-11-04 · CHK-040/041, TASK-031/032 요청 표본 범위 완료. 사진 준비의 비동기15초·원본 계속과 정적 자산 압축/캐시, 실제 외국 시장 가격·45초 상세 캐시/강제 조회/미지원 표시를 기존 FR에 반영했다. 기존 서버190/129·후보 빌드와 원천 표본, 보호 Dockerfile 검토·운영3595a716/fa9b401 배포·push41789996927/공식 재시도41792221172 성공을 확인했다. 공개 한일영3장 등록/새로고침 보존·JA7 EUR/EN22 EUR·USD/KO미지원0·강제/캐시/강제 조회·DB22/가격0/다른17 보존을 확인했다. 일본어는 원본 복원·직접 검색으로 복구했다. 후속 front134/문구12 회귀를 통과한 PR #64/e4bea12 후보 보존 보완도 이미지48947374로 정상 배포됐고 push41794023550/event41794341584 성공·실제 receipt/healthy를 확인했다. [사진 도구·시세 검증](photo-price-validation-20261104.md)를 완료 판단의 원본으로 삼는다. 모델/기하/점수·개인 저장소·DB 대량 적재·다른 프로젝트 범위는 변경하지 않는다.

- 2026-11-04 · CHK-039. 후보 정정, 독립 사본과 위치, 위시리스트·검증된 세트 목록 수집률의 기준을 FR-011~013과 TASK-028~030에 연결했다. 판본 별칭은 집계에만 사용하고 개인 v2 백업을 보존한다. [수집 기능 검증 기록](collection-tools-validation-20261104.md).

- 2026-11-04 일본어 OCR·자동 API 조회 보완: [일본어 OCR 자동 탐색 검증](ja-ocr-auto-validation-20261104.md) (CHK-038). 모델·설정·매칭 기준 유지, 기존20건 보존·필요2참조 추가, 한일영 회귀와 공개 등록 흐름의 실제 범위를 기록했다.

- 2026-11-04 공통 API 기준 이미지 탐색·등록 복구: [API 기준 이미지 검증](photo-api-discovery-validation-20261104.md) (CHK-037). 한일영 자동/선택 검증과 원천·OCR 한계를 구분하며 기존12건 및 다른 프로젝트를 보존했다.

- 2026-11-04 한국어 S9 015/100 첨부본. 제목 원문과 좁은 영역의 이름 힌트를 구분하고, 공식 메타데이터 누락 시 검수한 한 판본의 PNG를 해시로 확인한다. 검색·등록 경고와 최종 운영 화면의 검증 범위는 [리자몽 사진 검증](charizard-photo-validation-20261104.md) (CHK-036).

- 2026-11-03: 한국어 깊은 페이지는 요청당 15초 안에 결과 또는 재개할 진행 상태를 반환한다. 처음 조회할 때 여러 번 요청할 수 있으며, 진행 중 응답을 무결과로 처리하지 않는다. 검증·배포 상태는 [깊은 페이지 검증](deep-search-validation-20261103.md) (CHK-035)을 따른다.

- 2026-11-03: 한국어 번호·세트·제품명은 공식 검색과 상세 인쇄 정보를 직접 대조한다. 기존 72개는 TCGdex 이미지 대응과 이름 검색 실패 시의 제한적 대체에 쓴다. 서버 검증·배포 기준은 [번호·세트 검색 검증](korean-number-set-validation-20261103.md) (CHK-034)을 따른다.

- 2026-11-03 한국어원천보완: TCGdex피카츄빈원천과 공식72개이름제한을확인하고 공개공식검색→현재페이지상세대조로전환했다. 프로모/미러/ID공백·부분실패대체·동일인쇄본공식이미지우선을 서버backend108·실원천/이미지4종·독립검토로검증해PR48통합했다. [근거](korean-live-search-validation-20261103.md), CHK-033. 메타DB재적재/로컬설정/다른DB/모델/의존성변경없으며 숫자·세트단독공식범위·실사진평가는남는다.

- 2026-11-03 후속 실행: 실제 IAB 나오하 업로드/후보/등록/새로고침 보존을 확인했다. 개인JSON백업·원자복원과 언어 선필터, TCGdex 주소별 연결 대기1초 보완을 서버front87/backend90·빌드·독립검토 후 운영PR46으로 통합했다. [검증 기록](remaining-work-validation-20261103.md), CHK-032 참조. [의존성](dependency-triage-20261103.md)은 분류, [외부 백업](external-backup-options-20261103.md)은 기존 저장소 없음/후보 우선까지다. 실휴대폰 촬영·한국어 원천누락·큰 의존성 전환·외부 복원은 미완료이며 로컬설정/다른DB 변경없음.

- 2026-11-03 일정 갱신: PR #44 main f62dcb2 통합과 열린 의존성 PR6개를 GitHub에서 재확인했다. [진행 일정](progress-20261102.md)을 실제 기기 검증→누락/OCR 보완→개인 복구→의존성/외부 백업 순서로 정리했다. 4.5~7작업일은 조건부 예상이며 착수·예약이 아니다. 문서만 수정하고 서버/DB/로컬 설정은 변경하지 않았다. CHK-031 참조.

- 2026-11-03 API 전환: 최신 사용자 정정으로640건 보존 대신 삭제를 실행했다. 검색/가격/표시이미지는 원격 API를 조회하고 사진 인식에 필요한 최소128개 캐시만 남긴다. 실제 삭제 전후 복원·640identity 이중 대조·부모640/종속/가격5525 삭제·새캐시/source/audit/다른17 보존을 확인했다. 최종 운영4d14bae/8e26f852·88backend/79front/build·빈검증DB+운영/공개3언어·사용자나오하 통과, 현재6캐시/가격0/전체원문0. [API 전환 검증](live-api-validation-20261103.md), CHK-030, TASK-027 참조. 이전640확대 기록은 과거 상태이며 bulk 수집기를 재실행하지 않는다. 로컬설정/다른DB/모델/의존성/스키마/배포정책 변경 없음.

- 2026-11-03 카탈로그 확대: 기존 서버 전용DB에631장을 추가해 한국어72·일본어208·영어360, 이미지/색인 각640을 확보했다. 전체 이미지 무결성·시각81건·기존9/다른17 보존·사후복원 통과. 공식 나오하SVAM004와 API 이름/번호 오류3건을 대조하고 source/시세미지원 결함을 서버59회귀로 수정했다. [실행 기록과 사용자 후속 방향](catalog-expansion-20261103.md), CHK-029 참조. 이후 사용자 요청으로 추가적재는중단하고 정보검색을 API직접조회로 전환하는 방향을 기록했다. 해당전환·실기기촬영은 아직미구현/미검증이며 로컬설정·다른DB변경없음.

- 2026-11-02 ex·촬영 흐름 후속: 밝은 제목 추가 읽기와 검증한 한일 SV5K-100 배지의 시각 근거를 분리했다. 업로드 디코딩 경합·손상 저장소/포켓 배치 덮어쓰기를 수정했고 서버 프런트72·백엔드54 검사 및 합성 픽셀 흐름3건·후보API15건을 통과했다. [촬영·배지 검증](ex-camera-validation-20261102.md), CHK-028 참조. 운영8e235cd/d16ffde6·정상 CI/event·운영API7건·사후복원과 다른17컨테이너 보존까지 확인했다. 실제 카메라·실브라우저 최종 인식은 미검증이며 다른DB·로컬 설정 변경은 없다.

- 2026-11-02 한국어 이미지·일본어 실패 후속: 공식 상세와 번호를 대조해 한국어 3장의 이미지·색인을 추가했고, 표본 9장 모두 이미지·색인을 갖췄다. 낮은 신뢰도의 테두리 제목 추가 읽기와 엄격한 일본어 한 글자 오독 대조를 구현했다. 서버 회귀 검사 44개와 원본·축소 표본 18건을 통과했고, 실제 운영083175c/b738049f 및 공개 응답을 확인했다. [후속 검증](ko-reference-ja-ocr-20261102.md), CHK-027 참조. OCR 원문 오독·ex 배지·실사진 한계는 남으며 다른 DB·로컬 설정 변경은 없다.

- 2026-11-02 한일 OCR: 오프라인 eng/kor/jpn 단일 작업자와 Unicode 이름 비교를 구현했다. 서버 backend37개·다국어37개 회귀, 한일 합성6개 이름/번호, 후보앱 원본6개 top1을 확인했다. 운영 d154575/967ef212 반영·공식 재검증까지 완료했다. 한국어 원본 이미지 부족·실사진 평가는 미완료다. [OCR 검증](ocr-ko-ja-20261102.md), CHK-026, TASK-026 참조. 다른 프로젝트 DB·로컬 설정 변경 없음.

- 2026-11-02 기준 이미지: 기존 서버에서 일본어·영어 각3장과 색인6건을 추가했다. 원본/축소 JPEG12검사·운영 매칭6검사·공개 이미지6개·백업 실제 복원 통과. 한국어3건 이미지 누락은 별도 유지하며 실사진/MobileNet/한일 OCR은 미검증이다. [표본 검증](reference-images-20261102.md), CHK-025 참조. 다른 프로젝트 DB·로컬 설정 변경 없음.

- 2026-11-02 진행 브리핑: PR #29/main3b07fe4 병합·계약검사 완료와 운영3888bab 기준으로 [진행 상황](progress-20261102.md)을 갱신했다. 이미지/인식색인0·eng 전용 OCR을 전체 언어 인식 완료로 오인하지 않도록 TASK-026을 추가했고 README 요청·의존성 PR6개와 후속 순서를 정리했다. 이번 작업은 문서·코드 읽기이며 서버·DB·로컬 설치/설정을 변경하지 않는다.

- 2026-11-02 PR #29 통합 정리: PR #31 운영 런북 원문을 유지하고 상세 DB 기록은 [검증 이력](catalog-provisioning-20261102.md)으로 분리했다. 새 push CI41398436386·event41398697013 성공과 실제3888bab/da47cb09, DB·다른17 보존, 앱 polling만 비활성/DB 백업 활성에 맞춰 TASK-024를 완료했다. [운영 런북](pocketbook-catalog-operations.md)과 10 CHK-023이 원본이다. 이번 검증·main 통합은 로컬 설치·설정 및 서버·DB 변경을 하지 않는다.

- 2026-11-02 전용 DB 승인 후: TASK-022를 기존 서버의 Pocketbook 전용 MySQL·백업·실제 복원·9건 반영 및 운영 PR #30/6cdc68c 공개 표시 검증으로 완료했다. [운영 기록](pocketbook-catalog-operations.md), 10 CHK-019~021 참조. 다른 DB·로컬 설정·신규 유료 자원은 변경하지 않았다. 서버 쓰기창을 인프라 채팅에 반환했고 자동event 실패 조사는 별도다.

- 2026-11-02 후속: TASK-021 소량 언어별 누락을 조사하고 TASK-022 기존 서버 DB 미설정을 확인했다. 서버에 9개 원본 JSON만 별도 보관했으며 DB 쓰기·설정·배포·로컬 설치는 하지 않았다. [누락·서버 점검 보고서](catalog-coverage-20261102.md), 10 CHK-016/017, 99의 다음 단계를 따른다.

- 한·일·영 데이터 방향성·가이드 현행화(2026-11-02): main d322098·운영 브랜치 bb70b62와 기존 통합 5430f6b/PR #23을 구분했다. 8개 사이트 검수는 [소스 선정](catalog-sources.md), 메타데이터 조회 보완은 FR-010·CHK-014·TASK-020으로 연결했다. 다음은 TASK-021 언어별 완전성 측정과 TASK-022 DB 소유권·백업 확인 후 제한 수집이다. 설치·대량 수집·운영 배포는 이번에 수행하지 않았다. 최신 검증은 10_파일_점검_현황.md, 작업 상태는 99_해야할일..md를 따른다.

- 저장소 이름 확인·문서 갱신(2026-10-18): GitHub API에서 P-GISE/pocketbook과 기본 브랜치 main을 확인했다. origin·README·현재 문서 URL과 브랜치 상태를 갱신했다. TASK-017 완료, 다음은 TASK-013 동작 검증과 TASK-015 앱 통합 검토다.

- main 통합(2026-10-18): 사용자 승인에 따라 개발 도구와 가이드 변경 7baca6f를 main에 fast-forward로 통합했다. 앱 브랜치 병합·배포는 별도다. 검증 기록은 10 참조.

- 대화·가이드 갱신 원칙(2026-10-18): 저장소 도구 구성을 먼저 확인·활용하고, 가이드 업데이트를 폴더 조사에 근거한 방향성·우선순위 갱신으로 정의했다. 사용자 지시를 00의 DEC-005와 TASK-018에 연결했다.

- 이전 이름 변경 시도 기록(이후 완료 확인, 2026-10-18): 프로젝트 표기를 Pocketbook, README 제목을 `Pocketbook · 나의 카드 바인더`로 변경했다. GitHub 저장소 목표 이름은 `P-GISE/pocketbook`이지만 GitHub API PATCH가 Forbidden으로 거부되어 당시 원격과 origin은 `P-GISE/DUGOUT`을 유지했다. 후속 작업은 TASK-017, 검증 기록은 10 참조.

- 날짜: 2026-10-18 (한국 시간).
- 원격 `main@0fcb68d`, `codex/development-tools@06df3b8`, `feature/cardbook@bd6eb02`를 확인했다.
- 카드 앱의 화면·저장·이미지 처리·API·실행 설정을 읽고 01~09를 코드 현황으로 갱신했다. 개발 도구 설치와 제품 구현을 구분한다.
- 프로젝트 가이드를 docs로 이동하고 README·문서 검사기의 경로를 맞췄다. 파일별 근거는 `file-inventory.md`, 검증은 `10_파일_점검_현황.md` 참조.
- 앱 코드는 문서 작업 브랜치에 병합하지 않았다. 제품 동작·빌드·외부 연동·도구 재설치는 이번에 실행하지 않았다.
- 다음 작업: `99_해야할일..md`의 TASK-013~016과 제품 범위 확인. 최신 검증 결과는 10을 원본으로 사용한다.

Use Korean for user-facing explanations unless requested otherwise.

## Documentation workflow

- Start by reading `00_문서_가이드.md`, then the relevant entries in `99_해야할일..md` and `10_파일_점검_현황.md`.
- Keep AGENTS.md and the twelve numbered Korean documents in docs/, including the exact filename `99_해야할일..md`.
- Route product scope to 01, requirements to 02, data to 03, API contracts to 04, business state transitions to 05, frontend to 06, backend to 07, operations to 08, risks to 09, evidence to 10, and tasks to 99. The document guide contains links, templates, completion criteria, and Superpowers skill mapping.
- Apply relevant Superpowers skills for discovery, planning, implementation, debugging, review, and verification. Reuse authorization already given for the task and avoid duplicate workflow execution.
- Separate confirmed facts, proposals, and unknowns. Do not invent product features or technology choices from the repository name. The development tools are not the product application.
- Link requirements, flows, entities, APIs, screens, risks, checks, and tasks by their IDs. Update affected documents alongside code or contract changes.
- Distinguish document approval, implementation progress, and executed verification. Record actual commands and outcomes in 10 before marking tasks complete in 99. Unknown product decisions remain open tasks; never claim unexecuted checks passed.
- Record user-facing dates in Asia/Seoul. Never write secret values in documentation.
- After editing the documentation, run `python scripts/check-docs.py` and record the actual result in 10. This checks document structure and links, not product behavior.

## Setup and checks

- Install pinned development tools: `bash scripts/setup-dev-tools.sh`.
- Check CLI versions: `bash scripts/dev-tools.sh check`.
- Verify the MCP tools: `.tools/headroom/bin/python scripts/verify-dev-tools.py`.
- Initialize code navigation: `bash scripts/dev-tools.sh codegraph init`.
- The cloud task already has an isolated checkout. Use it; create a worktree only when the user requests one.

## Tool selection

- Product discovery, strategy, PRDs, roadmaps: use the relevant PM skill in `.agents/skills/`.
- Development planning, debugging, and verification: use Superpowers. When already supplied by the host, use that installation and avoid duplicate workflow execution.
- Small changes and simplification: use Ponytail skills when relevant. Task requirements and correctness take priority over reducing code.
- Code navigation: prefer CodeGraph for indexed source; use normal file search when the graph is empty or incomplete.
- Large repetitive tool output: use Headroom compression and retrieve originals before relying on omitted details. MCP mode compresses explicit calls; it does not automatically proxy all model traffic.
- OmniRoute: run `bash scripts/dev-tools.sh omniroute serve --no-open`; data stays under `.tools/omniroute/`. Select and authenticate a provider before relying on remote inference.
- Strix: installed CLI and security skills are available. A live scan needs a selected LLM provider/key and Docker. Use a scoped project target and a budget chosen for the task.
- LazyCodex: `init-deep`, `ulw-plan`, and `review-work` are installed as project skills; the pinned CLI is available via `bash scripts/dev-tools.sh lazycodex`. Full integration uses `install --no-tui --no-codex-autonomous` in a writable local Codex installation. This cloud host protects its Codex home, so full hooks and agent roles are not installed here.

Read `docs/development-tools.md` (repository-root relative) for tool roles and limitations. Versions and upstream revisions are recorded in `tools/`.

## 브랜치와 문서 경로

앱·도구·가이드는 main에 통합돼 있다. 조사 시 main과 feature/cardbook 리비전을 각각 확인하고 작업 브랜치·원격 반영·실제 서버 배포를 구분한다. 과거 기록의 경로·리비전을 최신 상태로 가정하지 않는다. 모든 명령은 별도 표시가 없으면 저장소 루트 기준이다. 이 파일을 이동한 이후 루트 AGENTS 자동 탐색은 보장하지 않으므로 작업 시작 시 명시적으로 읽는다.
