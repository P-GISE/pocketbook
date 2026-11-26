# Aside 실제 로그인·디자인 검증 · 2026-11-09

문서 상태: **CHK-050 요청 범위 완료**. 최종 운영은 PR #85의 `a84d5b5ef6bf0c92a911704be72f86be04a5167b`/image `sha256:cf57cdb1a5f3f59f8927ed595fd13a624f7c48ea5c5bc16105d6f91a8753b68a`이며11월9일00:37:02 한국 시간 실제 배포했다. 기존 서버 빌드·검토된 이미지 승격,실제 Aside 로그인 후 수정 검증,소유2계정 정리·최종 감사·후속 실제 복원을 완료했다. TASK-038의 이메일·비밀번호 변경·탈퇴 성공 UI 미실행은 그대로 남긴다. 아래 배포 전 관측과 준비 이력은 마지막 완료 절과 구분한다.

## 실제 사용한 브라우저와 표본

Aside CLI 갱신 시도는 Windows 실행 파일 경로 문제로 실패했지만 기존 Aside MCP는 동작했다. 처음에는 최소화된 창에서 CDP 캡처가 실패했고 native CUA로 Aside 창을 올려 Pocketbook 탭만 선택한 뒤 캡처를 복구했다. 이후 기록은 실제 Aside의 PNG 화면·측정값이다. 이전 인앱 브라우저 결과를 Aside 재검증으로 바꾸어 쓰지 않는다.

공개 UI에서 소유 합성 계정의 가입·로그인,북마크1/2/5쪽,400×560 Canvas 합성 카드의 수동 등록→1쪽1번 배치,긴 한·일 카드명과 바인더 이름 저장을 확인했다. 실제 카드나 OCR 정확도 표본이 아니다. 카메라 요청 취소를 확인했으며 합성 이미지의 비교 준비는 시간 초과였고 수동 등록 경로는 동작했다. 이 제한을 자동 인식 성공으로 집계하지 않는다. 이메일·비밀번호 변경·탈퇴 성공 UI는 이번에도 아직 확인하지 않았다.

원문 위치는 `.omo/evidence/aside-browser-design-20261109/`다. `home-before-matrix.json`의 실제 폭은320/390/700/**702**/1179/1180/1440/1920px이며 요청701px가 DPR1.25 환경에서702px로 관측됐다. 마이페이지 요청901px도 실제902px로 관측되므로 파일 이름을 정확한 CSS 측정 폭으로 간주하지 않는다. 캡처의 물리 픽셀과 CSS px도 구분한다.

| 배포 전 실제 시나리오 | 관측 결과·한계 | 원문 |
| --- | --- | --- |
| 로그인 후 흰색 바인더·홈8개 폭 | 페이지 가로 넘침 없음.1180/1440/1920px 좌우 패널 폭과 높이 같음. 모바일 빈 상세 패널은 축소되어 아래 결함으로 기록 | `home-before-matrix.json`, `home-before-390.png`, `home-before-1440.png` |
| 표지→2쪽·왼쪽1쪽·다른 펼침5쪽 | 대상이 책 영역에1px 허용 오차 안에서 표시됨 | `bookmarks-before.json` |
| 바인더·북마크·기준정보·수집/세트·확대·등록3단계 |390/1440px 실제 PNG·페이지/대화상자 폭 관측. 버튼 목표 미달은 별도 결함이며 넘침 없음과 혼동하지 않음 | `*-before-matrix.json` |
| 마이페이지·탈퇴 펼침 | 계정 배치/안내 화면 관측. 정상 비밀번호·이메일 변경·탈퇴 제출 결과 아님 | `mypage-before-matrix.json`, `withdrawal-expanded-before-matrix.json` |

카탈로그·로그인·가입·카드 화면과 수정 후 표본은 마지막 최종 검증 절에 기록했다. 실제 휴대폰·실물 촬영·모든 접근성/디자인 인증을 완료한 것이 아니다.

## 재현한 결함과 최소 CSS 수정

1. 390px의 빈 카드 상세 패널은234.725px인데 작업 영역·왼쪽 서랍은343.200px였다.320/700px에서도 재현됐다. 열 방향 flex에서 `.detail`의 align-self:start가 너비를 축소하므로 모바일 상세 패널을 stretch로 바꾼다.
2. 확대 이미지 닫기의41.0375×44px 목표 미달을 재확인해 최소폭44px를 추가한다.
3. 데스크톱 사진 편집 보조 버튼3개의 높이40px를44px로 올린다.

[PR #85](https://github.com/P-GISE/pocketbook/pull/85)는 CSS3개 파일4줄 추가/3줄 삭제뿐이며 JavaScript·DB·의존성·기존 흰색 디자인 체계는 변경하지 않는다. [CI42494259579](https://github.com/P-GISE/pocketbook/actions/runs/42494259579)의 security/verify가 성공했고2026-11-08 15:24:15UTC(11월9일00:24:15 한국 시간) `a84d5b5ef6bf0c92a911704be72f86be04a5167b`로 통합됐다. 이후 기존 서버 native 빌드·검사와 승인된 이미지 배포를 완료했으며 실제 결과는 아래 receipt를 따른다.

## 기존 서버 준비·실제 백업 복원

`.omo/evidence/aside-design-20261109/runtime.json`은2026-11-08 15:23:50UTC(11월9일00:23:50 한국 시간)에 실제 운영6e8/e2a·앱 running/OOMfalse/restarts0를 기록한다. 기존 자료/권한·다른17개 컨테이너 보존을 확인한 서버 준비 증거이며 다른 프로젝트 DB는 작업 대상이 아니다.

`backup-restore.json`의 기존 `/etc/pocketbook-catalog/backup.sh --restore-check`는15:23:39UTC(11월9일00:23:39 한국 시간)에 통과했다. `/var/backups/pocketbook-catalog/catalog-20261108T152329472091366Z.sql.gz`는32,012,848바이트,SHA256 `2ca7c9906fcbe410007fe752e32259e610f201bfeb6e78a97787ba97050f1243`이며 실제 복원 덤프SHA256 `55ed2acb0b9329f922e65ef5addaacb24478c3d5959ffd23b62c58d3f3fcba6e`가 일치했다. 임시 복원 스키마0,MySQL640MiB·같은PID/시작/과거 재시작1회 유지·새 OOM 없음,복원 후 관측 peak524,574,720바이트다. 소유 UI 시험 계정이 남은 시점의 백업이며 정리 후 백업이나 외부 백업으로 표시하지 않는다.

## 최종 실제 배포

`execution.json`과 `post-deploy.json`의 source/image가 위 a84/cf57와 일치한다. 실제 배포2026-11-08 15:37:02UTC는 한국 시간11월9일00:37:02이며 systemd exit0·65.038초다. 출처는 `reviewed-server-image`, `run_id:null`, 승인 manifest SHA256 `33c5ddfcc168d586678b73dffa34627d4890e34f05bf88e57ece05bba59ee514`, 정규화 소스 tree SHA256 `914e731b17ffe8de2433ef0694c0a34f974d1d63765fabbe516f5aba6af4085f`다. 소스·manifest 독립 검토를 거쳤으며 성공한 PR CI42494259579는 참고이지 이미지 출처가 아니다. push CI42494636704는 artifact 저장량 제한의 업로드 단계에서 실패했으며 성공한 배포 run으로 기록하지 않는다. Aside 새로고침 후 `/assets/index-CK3RPXSJ.css`와 실제 교정된 크기를 확인했다. 정상 배포 정책·핀·설정은 보존했다.

## 수정 후 실제 Aside 수용 결과

`.omo/evidence/aside-browser-design-20261109/qa-summary.json`, `manual-qa.md`, `capture-hygiene.json`과 개별 원문을 기준으로 실제 PNG110장,수정 후19개 `*-after-matrix.json`의52개 측정행을 확인했다. `qa-card.png`는 업로드용 합성 자료라 화면 캡처 수에서 제외한다. 아래 PASS는 각 실제 표본의 결과이며 전체 디자인·접근성 인증을 뜻하지 않는다.

| 시나리오 | 실제 관측·범위 | 원문 |
| --- | --- | --- |
| 빈 계정·카드가 있는 계정의 흰색 홈 | 각각320/390/700/실측702/1179/1180/1440/1920px. 페이지 넘침 없음,데스크톱 좌우 패널 정렬. 빈 상세 폭이320/390/700에서272.8/343.2/636.85px로 작업 영역·왼쪽과 일치 | `empty-after-matrix.json`, `populated-after-matrix.json`, `desktop-final.png`, `mobile-final.png` |
| 북마크·표지·뒤표지 | PC3회·모바일4회 표본의1/2/5쪽 표시,뒤표지에서2쪽 이동 성공. 대상 경계1CSSpx 허용. 같은 펼침Y709.6 유지이며 표지 열기의 모든Y 고정 보장은 아님 | `bookmarks-after-desktop.json`, `bookmarks-after-mobile.json`, `back-cover-bookmark-after.json` |
| 바인더 배치·저장 |390/1440px에서2×2·3×2 확인 후3×3 복구. 최종 합성 카드1개·1쪽1번 배치·북마크1/2/5 유지. display/original/scanned 사진 존재,API참조 없는 선택적 sourceImage는 없음 | `layout-2x2-after-matrix.json`, `layout-3x2-after-matrix.json`, `final-owned-state.json` |
| 확대 닫기 |390/1440px 모두44×44px | `zoom-controls-after.json` |
| 사진 편집·낮은 화면 |390×844/1440×1000/390×600/1440×600에서 보이는 버튼6개 높이44px 이상·화면 안 표시 | `editor-controls-after.json`, `editor-after-*.png` |
| 등록·편집·수집 도구 | 촬영/보정/정보,바인더/북마크/기준정보/수집/세트 주요 대화상자390/1440px 넘침 없음. 카메라 요청 취소·수동 등록 성공,두 번째 등록 취소 후 카드1개 유지 | `registration-*-after-matrix.json`, `binder-editor-after-matrix.json`, `bookmark-dialog-after-matrix.json`, `reference-editor-after-matrix.json`, `tracker*-after-matrix.json` |
| 계정·전체 경로 | /,/cards,/catalog,/login,/signup,/mypage 확인. 마이페이지390/900/실측902/1440,탈퇴 안내 펼침390/1440. 계정 변경·탈퇴 성공 제출은 미실행 | `mypage-after-matrix.json`, `withdrawal-expanded-after-matrix.json`, `cards-after-matrix.json`, `login-after-matrix.json`, `signup-after-matrix.json` |
| 검색·계정 격리·로그아웃 | 피카츄24결과,빈 계정0건과 원래 시험계정1건 구분. 최종 me.user null·collection401·health200 | `catalog-results-after-matrix.json`, `empty-persistence-after.json`, `logout-after.json` |

사진 편집 원시 측정은 visibility:hidden인 비활성 촬영 단계 버튼까지 포함해 낮은 화면의 실패처럼 보였다. 계산된 가시성과 화면을 확인하고 보이는6개 컨트롤만 다시 측정한 결과가 위 PASS이며 `editor-controls-after-raw.json`도 보존했다. 앱 결함을 숨긴 것이 아니라 비활성 요소를 집계한 측정 오류를 정정한 것이다.

## 소유 계정 정리·최종 보존 감사·실제 복원

2026-11-08 15:55:18UTC(한국 시간11월9일00:55:18) 정확한 소유 ID·이메일로 시험2계정만 기존 앱 DB CRUD를 통해 정리했다. 잔여 사용자/세션/컬렉션0·다른3계정 보존을 확인했다. 이는 시험 자료 정리이며 탈퇴 UI 성공 검증이 아니다.

`post-deploy.json`의15:56:21UTC(한국 시간00:56:21) 감사는 실제 a84/cf57·node 사용자·내부 health/running·앱OOMfalse/restarts0,원래8개 테이블/카탈로그68건·DB 환경/사설 네트워크/CRUD권한·다른17개 컨테이너·정상 poller/config 보존을 확인한다. 최종 기존 사용자3/세션5/컬렉션3이며 새 DDL 권한은 부여하지 않았다. 임시 자격증명 사본·recovery marker 없음,성공한 일회 승격 marker 보존을 확인했다.

정리 후 `/etc/pocketbook-catalog/backup.sh --restore-check`는15:56:39UTC(한국 시간11월9일00:56:39)에 실제 복원까지 통과했다. `/var/backups/pocketbook-catalog/catalog-20261108T155630202822910Z.sql.gz`는31,996,005바이트,SHA256 `9a61073f43599a4da4eac5e3962d314e7ed49fac017eba17a9e375059965d89a`,복원 덤프SHA256 `397f1a4ee91e294875a7905da836d0978d5bb2fd086e8ccf54d2a0bbba81d521` 일치다. 임시 스키마0,MySQL640MiB·동일PID921527·과거 자동 재시작1회 유지·추가 OOM 없음,복원 후 peak529,707,008바이트를 기록했다(`post-deploy-backup-restore.json`). 같은 서버 백업이므로 외부 백업 완료는 아니다.

## 남은 문제와 검증 한계

- 합성 이미지 자동 비교 준비 시간 초과는 수정 전후 모두 발생했다. 첫 카드는 수동 등록 성공·두 번째는 취소했으며 이번 CSS가 OCR/비교 성능 문제를 해결했다고 주장하지 않는다.
- 수정 전 첫 피카츄 조회의 일시 오류는 명시적 UI 재시도로24개 결과를 반환했다. CSS 수정으로 검색 오류를 고쳤다는 의미는 아니다.
- TASK-038의 이메일·비밀번호 변경·탈퇴 성공 브라우저 제출,실제 휴대폰·터치·카메라 권한 허용/하드웨어 촬영·실물 인식 정확도는 미검증이다. 독립 다크 테마·전체 WCAG/HIG·Lighthouse100·모든 테마/배치/가격 표본도 주장하지 않는다.
- Aside 탭 닫기가 실패해 소유 탭은 **로그아웃된 가입 화면**으로 남았다. 원래 about:blank는 건드리지 않았다. 탭 닫힘·viewport 초기화를 완료로 표시하지 않는다.
- 기존41.04×44 확대 닫기·40px 편집 버튼의 미달은 이번 실제44px 측정으로 해소했다. 과거 보고서의 미달 값은 당시 이력으로 보존한다.

독립 최종 `final-gate.md`는 정확한 a84/cf57의 실제 화면·52개 배치 기록·PNG110개 해시·배포·복원 증거 범위에서 APPROVE, 차단 없음이다. 미검증인 실제 휴대폰·인식 정확도·credential/탈퇴 성공 UI와 미게시 문서 전체의 인증으로 확대하지 않는다.

로컬 앱 설정·실행 및 다른 프로젝트 DB 변경은 하지 않았다. 과거 CHK-049/PR #84와 다른 작성자 검증 이력은 보존한다. main에는 이번 운영본의 CSS3파일과 검증 가이드를 함께 동기화한다. 실제 운영 전환은00:37:02 receipt로 별도 확인했으며 main 동기화 자체를 새로운 서버 배포로 집계하지 않는다.

[프로젝트 가이드](00_문서_가이드.md) · [할 일](99_해야할일..md) · [점검](10_파일_점검_현황.md) · [디자인 기준](../DESIGN.md).
