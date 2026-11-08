# 계정 관리·반응형 개선 검증 · 2026-11-08

문서 상태: TASK-038/CHK-048은 **배포·API·반응형·정리·감사 완료, 실제 이메일·비밀번호 변경·탈퇴 성공 UI 제출은 미실행으로 진행 중**이다. 최종 운영은 `6e8a0e47/e2a665d3`, 배포 시각은2026-11-08 13:38:06UTC(한국 시간22:38:06)다. TASK-037의 흰색 디자인도 아래 공개 표본에서 확인했다. 기존 [TASK-036 계정 저장·격리 배포](accounts-server-build-20261108.md)와 구분한다. 아래 초기·중간 단계의 보류/미완료 문장은 당시 이력이며 최신 확정 결과는 이 절과 마지막 최종 검증 절을 따른다.

## 1차 소스·검증·배포 이력

[PR #76](https://github.com/P-GISE/pocketbook/pull/76)은 `a3166beafb2a25afa0bae97f840ab44c2ba23ecf`에 통합됐다. PR CI[42479048628](https://github.com/P-GISE/pocketbook/actions/runs/42479048628)는 head`74bd80403ca10ea7b879cc344fae15273fcfa15a`에서 성공했다. PR CI 성공을 운영 배포로 집계하지 않는다. 백엔드·SQL·계정 API 로직은 변경하지 않았으며 프런트 레이아웃·설명·문서와 계정 메서드 회귀6건을 추가했다. main의 별도 CI는 보존한다.

기존 서버의 최종 프런트 표본은173/pass173/fail0/skip0,20,201.09ms,exit0이며 변경한 프런트 파일의 서버 전송 해시가 일치했다. 명령·기존 캐시 이미지·384MiB/추가 swap 없음/0.5CPU 제한과 임시 컨테이너 제거 결과는 `.omo/evidence/accounts-management-20261108/front-tests-final.json`에 있다. 계정 메서드를 실행하고 API/상태/라우터 경계를 모의한 테스트이며 Vue 템플릿 마운트·실제 폼 검증을 대신하지 않는다. GitHub CI의 백엔드215와 이미지 보안 결과도 배포 이미지 자체의 후속 검증과 구분한다.

## 새 서버 이미지 빌드·후보 검증

기존 서버의 native systemd 실행으로 원래 Dockerfile을 빌드했다. `build-result.json`은2026-11-08 12:22:06~12:24:40UTC의 exit0,source`a3166beafb2a25afa0bae97f840ab44c2ba23ecf`,후보 image`sha256:d3049ea1b3ac853d107cc25d493392b11a0a03bcd5d1348784eb6a750074c7ef`(229,445,882바이트)를 기록한다. Docker RUN은448MiB·memory+swap 동일·0.5CPU,CLI unit는128MiB·swap0로 분리했다. 관측한 RUN2개와 중간 컨테이너3개의 제한이 일치했고 모든 RUN을 관측한 것은 아니다. 로그 소유 중간 컨테이너12개는0개로 정리됐다. 폐기된 이전 자동 제어기를 재사용한 것이 아니라 실행자의 수동 수명 관리이며 취소 자동복구를 검증했다고 주장하지 않는다.

원본 archive SHA256은 `89af4b04e5abff0c162874eac22ffee94c253832ab3d1e5ad4fa50518586becd`, 정규화 소스 tree SHA256은 `f2f285114e0b56c550102a0bbd7353ac29031c793707e74e4e89c599bf0181ca`다. Git216개 blob/mode·정확한 이미지·원래 Dockerfile을 고정한다.

| 후보 확인 | 실제 결과·한계 | 원문 |
| --- | --- | --- |
| 정확한 이미지 새 보안 검사 | OS21/Node108,HIGH0/CRITICAL0,허용 OS MEDIUM1; exit0. MemoryMax469,762,048바이트,관측 MemoryPeak469,766,144바이트를 그대로 기록하며 상한보다 항상 낮았다고 하지 않음 | `scan-result.json` |
| 실제 이미지 runtime 검증 | assets/압축/SRI·health·동일 출처·빈 OCR 가용성 통과,소유 컨테이너 제거. 실물 OCR 정확도 아님 | `validation.json` |
| 운영 앱 권한의 후보 격리 | 계정2개의 저장·소유자/출처·충돌·세션/삭제 격리8건·소유 시험 자료/컨테이너 정리 | `candidate-isolation.json` |
| 후보 뒤 보존 검사 |12:29:52UTC 원래8개/계정 스키마·권한/다른17/정상 poller·설정/소유 시험 컨테이너·자격증명 사본 제거 확인. 배포 미실행 | `post-candidate-preservation.json` |
| 새 승격 경로 | 정확한 최종 모듈14개 시나리오 통과. 실제 설치 transaction/게이트,외부 Docker·health·보존 IO 모의 | `promotion-fixture-attempt2.json`, `server-promotion-tests.json` |

독립 최종 manifest 검토는 `.omo/evidence/accounts-responsive-20261108/manifest-review.md`다. 앱 Compose는 이미 정확한 ACCOUNT_ORIGIN을 포함하므로 이번 승격의 before/after는 같은 바이트이며 기존 DB640MiB 조치와 구분한다. PR CI42479048628은 성공한 pull_request 참고일 뿐 `used_as_image_provenance:false`다. 실제 승격은 `execution.json`의 SSH/원격 exit0·systemd success·63.745초 실행과 receipt로 확인했다. 배포 시각2026-11-08 12:35:44UTC(한국 시간21:35:44),source`a3166beafb2a25afa0bae97f840ab44c2ba23ecf`,image`sha256:d3049ea1b3ac853d107cc25d493392b11a0a03bcd5d1348784eb6a750074c7ef`,승인 manifest SHA256 `dcc18a03a92db091091a270b35cb85c9bd43683518a7aa8fdc002365dff91bba`다. `deployment_source:reviewed-server-image`, `run_id:null`이며 이전`0f12809b/a8f8a8ba`에서 전환했다. DB·다른 컨테이너 보존 guard와 정상 poller 불변을 확인했다. 공개 화면·정리·최종 감사까지 완료한 것은 아니다.

## 계정 관리 검증의 접속 경로와 범위

실행자는 공개 브라우저에서 자신의 합성 UI 계정 닉네임 변경과 새로고침 후 유지까지 확인했다. 이메일·비밀번호 변경·탈퇴 폼의 실제 브라우저 성공/실패 검증은 아직 완료로 기록하지 않는다. 당시 해당 UI 계정은 배포 후 검증용으로 남겼고 아래 API 시험A/B 정리와 구분했다. 이후 최종 공개 검증을 마친 뒤 정확한 소유 ID·이메일로만 정리했다.

서버에서 공개 HTTPS에 접근한 요청은 Cloudflare1010으로 계정 생성 전에 거절됐다. 보호를 변경하거나 공개 접속 성공으로 표시하지 않고, 기존 서버의 `127.0.0.1:3505` HTTP에 운영 Host/Origin을 사용한 API 검증으로 범위를 제한했다. `api-qa.json`의 transport 필드가 이 경계를 명시한다.

| 실제 API 시나리오 | 관측 결과 |
| --- | --- |
| 닉네임 변경·새 GET·다른 세션 조회 | 정확한 새 닉네임 유지, 같은 계정과 기존 다른 세션 유지 |
| 이메일 변경 실패 | 틀린 현재 비밀번호401, 다른 계정과 중복409; 이메일·컬렉션·다른 세션 보존 |
| 정상 이메일 변경 | 현재 세션 유지, 이전 다른 세션 무효/컬렉션401, 구주소 로그인401·새주소200, 컬렉션 보존 |
| 비밀번호 변경 실패 | 틀린 현재 비밀번호401, 짧은 새 비밀번호400; 다른 세션·컬렉션 보존 |
| 정상 비밀번호 변경 | 현재 세션 유지, 다른 세션 무효, 구비밀번호401·새비밀번호200, 저장 자료 복원 |
| 탈퇴 거부·성공 | 틀린 확인 이메일400·비밀번호401은 자료 보존; 정확한 자기 계정 탈퇴204 후 모든 자기 세션·로그인 차단, 사용자/세션/컬렉션 잔여0 |
| 다른 계정 격리·정리 | A탈퇴 후B세션·자료 보존, 마지막에 시험B만 정상 탈퇴. 시험A/B만 정리 |

총61개 HTTP·의미 확인 항목이 통과했다. 원문 `.omo/evidence/accounts-management-20261108/api-qa.json`, 서버 원문 위치는 JSON의 serverEvidencePath 필드다. 호출은 기존 SSH 전달 도구로 `qa-public-api.py`를 기존 서버에서 실행한 것이며 로컬 앱 실행이 아니다. 사진 자료는 합성 data URL로 저장 계약만 검증했으며 실제 이미지 렌더링·인식 검증으로 집계하지 않는다. 시험 계정 ID는 소유 범위를 확인할 때만 사용했고 자격증명 값은 문서에 기록하지 않는다.

## 반응형 개선과 남은 화면 검증

이전 운영 화면의360px 표본에서 header scrollWidth368/clientWidth345의 가로 넘침,768px 계정 화면의 좁은 배치, 작은 바인더 포켓을 관측했다. 첫 배포a316은 당시 종이·초록·바인더 디자인에서 공통 최대폭1440px·좌우 여백과 동일한 양쪽 패널,1024/900/700px 분기, 모바일 바인더 내부520px 스크롤을 적용했다. 좁은 화면의 포켓에는 `touch-action:auto`를 적용했고 자식 다이얼로그 컨트롤에도44px 터치 목표를 명시했다. 탈퇴 영향 설명도 실제 서버 계정 자료 삭제와 기존 브라우저 원문 보존을 구분하도록 보완했다.

독립 검토 `.omo/evidence/accounts-responsive-20261108/source-review.md`는 WATCH/APPROVE·남은 차단 없음이다. 처음 발견한 포켓 touch-action 충돌과 자식 컴포넌트44px 누락은 소스로 수정했지만 실제 터치·크기 검증은 별도다. 모바일 표지 열기→오른쪽 스크롤→닫기→다시 열기, reduced-motion에서 너비 변화/스크롤 위치와 페이지 이동, 폼 긴 문구·오류·대화상자·터치 배치는 배포 후 실제 화면에서 확인해야 한다. 소스 검토나 메서드 테스트로 모든 화면·터치 대칭이 통과했다고 주장하지 않는다.

## 배포 보류와 DB 자원 조치

새 배포 전 백업 실제 복원 중 Pocketbook MySQL512MiB cgroup의 mysqld가 메모리 부족으로 종료돼2026-11-08 12:13:03UTC(한국 시간21:13:03) 자동 재시작1회가 발생했다. `db-restart-inspect.json`의 커널 memcg OOM/mysqld 종료와 MySQL 재기동 로그, `mysql-memory-fix.json`의 같은 컨테이너·시작 시각을 대조했다. 앱 코드 오류와 구분하며 이 사고를 숨기거나 이전 OOMfalse 상태를 현재로 재사용하지 않는다.

사용자가 승인한 Pocketbook 전용 DB 범위에서 메모리와 memory+swap 상한을512→640MiB(671,088,640바이트)로 실행 중·영속 Compose에 반영했다. 추가 swap은0으로 유지했고 별도 수동 재시작은 하지 않았다. 같은 컨테이너 ID·PID·startedAt·재시작 횟수1, 환경·네트워크·마운트·포트·권한 해시 보존을 확인했다. 실패한 복원 작업이 만든 정확한 임시 스키마만 정리했다. 원래8개 테이블 데이터/스키마·계정 스키마/권한을 보존했으며 다른 프로젝트 DB는 대상이 아니다.

기존 `/etc/pocketbook-catalog/backup.sh --restore-check` 재실행은12:19:29UTC에 exit0이었다. `/var/backups/pocketbook-catalog/catalog-20261108T121920915187670Z.sql.gz`는31,340,516바이트,SHA256 `83889fcb09f2b60b0b11c9466ba122c73dbba8dad22b84b0f4ca30173cbec9f5`이며 실제 복원 덤프 SHA256 `118762e877e3b67682d52fab264de6c9589f7043e1261aa943d75af874d55362`가 일치했다. 임시 스키마 정리도 통과했다(`backup-restore.json`). UI 시험 계정이 남아 있는 시점의 백업이므로 이전 정리 후 백업과 해시가 다르다고 자료 훼손을 뜻하지 않는다.

12:20:23UTC의 `db-after-backup.json`에서 healthy,동일 PID·시작 시각·재시작 횟수1,조치 후 oom/oom_kill0,임시 복원 스키마0을 확인했다. 공개 브라우저의 `public-after-db-recovery.json`도 로그인 유지·collection200·닉네임/합성사진/북마크 보존을 확인했다. 이 시점까지의 관측이며 장기 부하나 무제한 복원 안정성을 보장하지 않는다.

기존 결함이 있던 빌드 제어기는 재사용하지 않는다. 새 systemd 기반 수동 빌드·후보 이미지 검사는 위 증거로 확인했으며 실제 배포 receipt도 위에서 확인했다. 공개 검증·시험 계정 정리·배포 후 최종 감사는 후속 증거를 확인하기 전 완료로 집계하지 않는다. 새 승격 도구의14개 모의 픽스처는 실제 transaction/검증 모듈을 호출하지만 Docker·health·보존 IO는 모의이며 실제 배포 증거가 아니다.

## 첫 배포의 실제 실패와 통합 수정 후보

첫 배포a316/d3049의 실제 모바일 화면에서2쪽 북마크는 선택·초점을 옮겼지만 가로 스크롤 위치0을 유지했다. 대상 페이지 경계302..556px가 책 영역30..345px 밖으로 남았으며 `bookmark-right-page-failure.json`/`.png`에 실패를 기록했다. 정상 선택 표시만으로 완료 처리하지 않고 offsetParent 레이아웃 좌표로 책 영역의 가로 위치만 조정하도록 수정했다. 같은 펼침에서 버튼이 보이는 상태의 문서 Y 보존과 표지 열기 때 레이아웃·브라우저 스크롤 앵커링의 영향을 구분한다. stale callback·왼쪽/오른쪽 이동·넘침 없음·transform 독립성 등6개 동작 회귀를 추가했다.

동시 작업자의 흰색 바인더 디자인 PR #77/#78과 이 수정 PR #80은 모두 보존했다. 공개된 자연광 디자인은 TASK-037/CHK-046,별도 Actions 정리 이력은 CHK-047/RISK-020,이번 계정 관리·반응형 실제 운영 검증은 TASK-038/CHK-048로 구분한다. 작성자가 보고한 로컬168/대상12·격리 시각 하네스 결과는 그 작성자의 과거 범위이며 이번 실행자가 로컬 앱을 실행한 증거가 아니다.

2차 통합 소스는 PR #80의 `586312fc1c63de5f756bdedc9c08b063dd54185e`다. 최신 [디자인 기준](../DESIGN.md)의 중성 화이트,양쪽 패널/중앙 바인더 비율·높이 정렬,공통1920px 토큰을 따른다. 독립 검토에서1920/2560 화면의 헤더/내용48px 대288px 불일치를 발견해 공유1920 토큰으로 수정했고 `source-review-final.md`에서 차단 사항을 해소했다. 소스 좌표 계산의 통과가 실제 넓은 화면 검증을 대신하지 않는다.

기존 서버 `front-tests-combined.json`은 CSS 토큰 최종3줄 수정 전 통합ef1b868의180/pass180/fail0/skip0·21.202초를 기록한다. 이후3줄은 DESIGN/AccountNav/style의 최대폭만 변경했고 JavaScript는 그대로이며, 정확한 최종 head d77c1fd의 CI[42482535694](https://github.com/P-GISE/pocketbook/actions/runs/42482535694)가 성공했다. 이전173개와 최신180개, 최종 CI 표본을 혼동하지 않는다. 최종 source216개 정규화 tree SHA256은 `42c49b5fe6d3a481a7a7867acef510cec6cbfe06bfb9780dd535b8c37cc3d82f`이며 새 이미지 배포는 아래 실제 receipt로 확인했다.

실제 브라우저 키보드 가로 이동은0→228.8px(최대229px),CSS touch-action:auto를 확인했다. 사용 가능한 인앱 브라우저에서 Input.dispatchTouchEvent가 지원되지 않아 실제 터치나 합성 터치 제스처는 검증하지 못했다. 키보드 이동·CSS 선언을 터치 성공으로 표시하지 않는다.

새 배포 전 백업 `catalog-20261108T124521567823938Z.sql.gz`는31,340,588바이트,SHA256 `f7318f2fc6effa6c1fa97cf25945e0c763626a5c8e2a57b4bfd4d100fc627558`다.12:45:30UTC 실제 복원 덤프 `6edfd6aedd1f917e877700811f6a9ab839927c4a31770172e287ed91b19cce8e` 일치·임시 스키마 정리,DB640MiB/PID/시작시각/재시작1 유지·추가 OOM 없음을 확인했다. 원문은 `.omo/evidence/accounts-responsive-bookmark-20261108/backup-restore.json`이다. 최종 새 이미지·배포·공개 검증·정리·감사는 후속 증거가 필요하다.

## 통합586 이미지 검증과 실제 배포

기존 서버의 원래 Dockerfile native 빌드는13:02:23~13:04:55UTC(152초),exit0으로 끝났다. 정확한 후보는 `sha256:5f6961353487a88f7a9240ba4be41343b1ce9b76cc0ce20e70ca810872845f52`(229,450,188바이트),source`586312fc1c63de5f756bdedc9c08b063dd54185e`다. archive SHA256 `bf9f6afc66ca836732f409dce6dae839fba126f2a6f094218b0b8b2fbc0b722f`,tree SHA256은 위42c49b5f다. 실제 관측 RUN1개의448MiB/추가 swap0/0.5CPU 제한,CLI128MiB/추가 swap0,로그 소유 중간 컨테이너12개 정리0개를 확인했다. 모든 RUN 관측이나 자동 취소 보장을 주장하지 않는다.

새 이미지 검사는OS21/Node108,HIGH0/CRITICAL0/허용 OS MEDIUM1,exit0으로 통과했고 scan MemoryPeak261,181,440바이트다. 실제 이미지의 network-none runtime(assets·압축/SRI·health·동일 출처·빈 OCR 가용성)과 운영 앱 권한의 계정 격리8건,최종 고정 승격14개 모의 픽스처가 통과했다.13:08:34UTC 후보 뒤 원래8개/계정 스키마·권한·정상 poller/config·다른17개·소유 시험 계정/컨테이너/자격증명 사본 정리를 확인했으며 root의 공개 UI 시험 계정은 보존했다. 앱 Compose는 전후 같은 바이트다.

원문은 `.omo/evidence/accounts-responsive-bookmark-20261108/`의 `build-result.json`, `scan-result.json`, `validation.json`, `candidate-isolation.json`, `promotion-fixture-attempt2.json`, `post-candidate-preservation.json`, `manifest-supplement.json`이다. 독립 최종 manifest 검토는 WATCH/APPROVE이며 실제 `execution.json`은 SSH/원격 exit0·systemd success·66.203초 실행을 기록한다.2026-11-08 13:13:25UTC(한국 시간22:13:25),source`586312fc1c63de5f756bdedc9c08b063dd54185e`,image`sha256:5f6961353487a88f7a9240ba4be41343b1ce9b76cc0ce20e70ca810872845f52`로 이전a316/d3049에서 전환했다. 승인 manifest SHA256 `df2c426ea9bfe2c495b468138b66bf960a306a7d9d4a8b7742b7770c0d473c9f`가 실제 receipt와 일치한다. `deployment_source:reviewed-server-image`, `run_id:null`이며 성공한 PR CI42482535694도 이미지 출처로 사용하지 않았다. 전환 guard의 DB·다른17개·정상 배포 설정 보존을 확인했다. 공개 흰색 화면·모바일 북마크·계정 관리 재검증과 최종 정리·감사는 아직 후속 확인 중이다.

## 통합586 공개 검증과 마지막 CSS 보완

`accounts-responsive-bookmark-20261108/bookmark-final.json`은 실제 공개 표지에서 오른쪽2쪽으로 바로 이동한 직후와 애니메이션 후 모두 대상 페이지가 보이는 것,왼쪽1쪽·오른쪽2쪽 이동을 통과했다. 문서 세로 위치는 클릭할 버튼을 먼저 화면 안으로 옮긴 뒤 측정한709.5999755859375px로 유지됐다. 표지 초기0→740px 변화는 자동화 도구가 화면 밖 클릭 대상을 먼저 스크롤한 구간이므로 북마크 핸들러의 세로 이동 결함이나 세로 위치 무조건0 유지로 해석하지 않는다. 실제/합성 터치 미검증 제한은 계속 유지한다.

같은 실제 운영586/5f696에서 `account-management-final.json`으로 서버 loopback 계정 관리61건을 다시 통과했고 그 API 합성A/B만 정리했다. 공개 HTTPS 요청을 우회한 것으로 표시하지 않는다. 공개 UI의 `accounts-responsive-20261108/profile-ui-proof.json`은 프로필 저장·닉네임 유지와 잘못된 탈퇴 확인 이메일에서 버튼 비활성화를 확인한다. 실제 비밀번호 변경·탈퇴 성공 UI는 false이며 API 성공과 구분한다. AccountView JavaScript는 이번 CSS 단계에서도 변경하지 않았다.

후속 실제 모바일 화면에서 카드 서랍이 부모343.2px에 비해243.5px로 좁고,페이지 이동 버튼이36×44px인 것을 발견했다(`mobile-rail-and-footer-before.json`, `mobile-rail-before.png`). PR #81은 모바일 workspace의 align-items:stretch와 footer 버튼 min-width44px 두 CSS 선언만 보완하며 JavaScript/API/DB 계약은 변경하지 않는다. 이 발견을 숨기거나 전 화면 대칭·44px 검증이 이미 끝났다고 주장하지 않는다. 마지막 CSS는 PR #81의 `6e8a0e47285d17a935a7fefeaadd973aec18edef`로 통합했고 PR CI42484490582(head727ec16)가 성공했다. 독립 mobile-css-review.md는 CLEAR/APPROVE·차단 없음이며 최종 source216개 정규화 tree SHA256은 `111e79842ba1a8fb658ef97daed2e43e38823fdb836f096a843231513d7f8d9b`다. 새 빌드·배포·공개 재검증·시험 계정 정리·최종 감사는 남아 있다.

## 마지막 CSS의6e8 후보 검증 이력

source`6e8a0e47285d17a935a7fefeaadd973aec18edef`를 원래 Dockerfile로13:26:25~13:29:01UTC(156초) 빌드해 후보 image`sha256:e2a665d31a3725b84fdc74af138a1e5d7322afba012aefdfc2ff7a82dfd5affc`(229,448,294바이트)를 얻었다. archive SHA256은 `f5cf770f95e56773e95e47ec1b7f7bab82d7fb2ccc1d4c90c7e885ab39b7f032`다. RUN448MiB/추가 swap0/0.5CPU의 실제1개 표본,CLI128MiB,서버 최소 가용629,051,392바이트,로그 소유 중간 컨테이너12개 정리0개를 기록했다.

정확한 후보의 새 보안 검사HIGH0/CRITICAL0/허용 OS MEDIUM1·peak251,629,568바이트,network-none runtime·자산/SRI·health/동일 출처·빈 OCR 가용성,운영 앱 권한의 계정 격리8건과 소유 시험 정리가 통과했다.13:32:52UTC 후보 뒤 원래8개·계정 스키마/권한·다른17개·정상 배포 설정 보존을 확인했다. 이는 배포 전 후보 단계의 관측이며 실제 전환은 다음 최종 절의 receipt로 확인했다.

직전 백업 `/var/backups/pocketbook-catalog/catalog-20261108T132218930344605Z.sql.gz`는31,340,979바이트,SHA256 `757c816e0be6673addd8d6386dfa3e44d0efed700c864d26bbde657315f93243`다.13:22:28UTC 실제 복원 덤프SHA256 `99bb4714c25a40a2db9bbe563a83d65cb9d4bd7f2300fb4f4c1a91c632a095bb` 일치·임시 스키마0을 확인했고 DB640MiB·같은 PID/시작/재시작1·추가 OOM0·복원 후 peak484,110,336바이트를 기록했다. 원문은 `.omo/evidence/accounts-responsive-final-20261108/`의 `build-result.json`, `scan-result.json`, `validation.json`, `candidate-isolation.json`, `post-candidate-preservation.json`, `backup-restore.json`이다. 최종 manifest 승인·실제 배포·공개 검증·정리 증거는 다음 절에 기록한다.

## 최종 실제 배포와 공개 검증 · 23:00 한국 시간 종료

[PR #81](https://github.com/P-GISE/pocketbook/pull/81)의 최종 소스 `6e8a0e47285d17a935a7fefeaadd973aec18edef`와 image `sha256:e2a665d31a3725b84fdc74af138a1e5d7322afba012aefdfc2ff7a82dfd5affc`를 2026-11-08 13:38:06UTC(한국 시간22:38:06)에 기존 서버에 실제 배포했다. `execution.json`의 systemd exit0·66.267초·receipt를 확인했고 승인 manifest SHA256은 `790fe1f1863794cd2b4cb549a8a0f61233cf4934f3889527becba0e5b98aeff8`다. 출처는 `reviewed-server-image`, `run_id:null`이며 성공한 PR CI[42484490582](https://github.com/P-GISE/pocketbook/actions/runs/42484490582)는 참고일 뿐 이미지 출처가 아니다. 정상 배포 정책·핀·설정을 변경하지 않았다.

다음 원문은 `.omo/evidence/accounts-responsive-final-20261108/`에 있다. 실제 공개 브라우저 측정·화면이며 로컬 앱을 실행한 결과가 아니다. 캡처72개의 JPEG 바이트 서명에 맞춰 확장자만 `.jpg`로 정정했으며 픽셀을 재인코딩하지 않았다(`capture-hygiene.json`).

| 실제 공개 시나리오 | 관측 결과 | 원문 |
| --- | --- | --- |
| 홈·흰색 바인더 |320/360/390/768/1024/1180/1440/1920/2560px9개 폭에서 페이지 넘침 없음,모바일 서랍 전체폭·넓은 화면 좌우 여백/패널 대칭 | `home-final-matrix.json`, `home-final-390.jpg`, `home-final-1920.jpg` |
| 계정·가입·로그인 | 마이페이지7개 폭,로그인/가입320/390/768/1440px에서 넘침 없음; 실제 닉네임 변경·새로고침 유지; 잘못된 탈퇴 확인 이메일에서 제출 불가 | `mypage-final-matrix.json`, `login-final-matrix.json`, `signup-final-matrix.json`, `account-ui-final.json`, `browser-preservation.json` |
| 카드·카탈로그 | /cards320/1440px,카탈로그7개 폭·피카츄24개 결과 표본 확인 | `cards-final-matrix.json`, `catalog-final-matrix.json`, `catalog-results-final-matrix.json` |
| 편집·등록 대화상자 | 바인더/북마크/기준정보/추적·촬영/보정/정보·이미지 확대320/390/1440px 표본에서 페이지/대화상자 넘침 없음 | `binder-editor-final-matrix.json`, `bookmark-dialog-final-matrix.json`, `reference-editor-final-matrix.json`, `tracker-final-matrix.json`, `registration-*-final-matrix.json`, `image-zoom-final-matrix.json` |
| 모바일 북마크 | 표지→오른쪽2쪽 및 같은 펼침의 왼쪽1쪽/오른쪽2쪽 대상이 보임. 같은 펼침에서 클릭 대상을 미리 보이게 한 뒤 문서Y 유지. 표지 열기는 레이아웃/브라우저 스크롤 앵커링으로 Y가 달라질 수 있음 | `bookmark-final.json` |
| 이동·환경 선호 | 키보드 가로 이동·reduced-motion 전환0초/대상 표시; 어두운 OS 선호에서도 기존 밝은 UI 확인 | `keyboard-scroll-final.json`은 가로 이동량198.4px이며 전체 대상 표시 검증은 북마크 클릭을 따름; `reduced-motion.json`, `dark-preference.json` |
| 최종 로그아웃 | 공개 health200,개인 컬렉션401,로그인 화면 | `browser-logout-final.json` |

정상 이메일·비밀번호 변경·탈퇴의 기능은 직전 실제586/5f696 운영에 대한 loopback API61건으로 확인했다(`../accounts-responsive-bookmark-20261108/account-management-final.json`). **최종6e8에서 API61을 다시 실행했다고 표시하지 않는다.** 최종 차이는 CSS2줄뿐이며 `behavior-parity.json`에서 백엔드의 원래 계정 배포 이후 동일성과 AccountView의586 대비 동일성을 확인했다. 최종 정확한 이미지에서는 별도로 실제 앱 권한의 계정 격리8건을 통과했다. 공개 브라우저 이메일·비밀번호 변경·탈퇴 성공 제출은 `account-ui-final.json`에 모두 false이며 API 성공으로 대신하지 않는다.

확대 이미지 닫기41.04×44px와 데스크톱 사진 편집 보조 버튼3개의 높이40px는 기존 후속 개선 항목으로 남겼다. 전체 컨트롤44px 충족,실제 터치/합성 제스처,모든 HIG/WCAG·Lighthouse100을 통과한 것은 아니다. IAB의 Input.dispatchTouchEvent 미지원 때문에 터치 성공을 주장하지 않으며 어두운 OS 선호 검증은 다크 테마 구현을 의미하지 않는다.

## 최종 소유 시험 정리·운영 감사·복원

13:59:46UTC(한국 시간22:59:46) 로그아웃 후 정확한 소유 ID·이메일 조건으로 UI 시험 계정만 정리했다. `public-ui-cleanup.json`은 해당 사용자/세션/컬렉션 잔여0,다른 계정3개 그대로 보존을 확인한다. 기존 앱 CRUD를 사용한 시험 자료 정리이며 실제 탈퇴 폼 성공으로 집계하지 않는다. API 합성A/B 정리와 별도다.

14:00:14UTC(한국 시간23:00:14) `post-deploy.json`은 실제 source6e8/imagee2a·내부 health·node 실행 사용자·앱OOMfalse/restarts0,원래8개 테이블 데이터/스키마·다른17개 컨테이너·DB 환경/사설 네트워크/CRUD권한·정상 poller와 설정 보존을 확인한다. 최종 건수는 catalog68,기존 사용자3/세션5/컬렉션3이다. 앱에 DDL 권한을 추가하지 않았다. 임시 자격증명 사본과 복구 marker는 없고 성공한 일회성 승격 marker는 남겼다. 브라우저 legacy 원문763,222바이트의 SHA256 `ac656bfa9ccb70b3ce61aa844ff9b380a241a45c2fe65d362c7cf2bfb87675ef`도 이전과 같다. 실제 개인정보·자격증명 원문은 문서에 싣지 않는다.

정리 후 기존 `/etc/pocketbook-catalog/backup.sh --restore-check`는14:00:35UTC(한국 시간23:00:35) exit0으로 끝났다. 백업 `/var/backups/pocketbook-catalog/catalog-20261108T140026582487975Z.sql.gz`는31,996,005바이트,SHA256 `9a61073f43599a4da4eac5e3962d314e7ed49fac017eba17a9e375059965d89a`다. 실제 복원 덤프SHA256 `397f1a4ee91e294875a7905da836d0978d5bb2fd086e8ccf54d2a0bbba81d521` 일치·소유 임시 스키마0을 확인했다(`post-deploy-backup-restore.json`). MySQL은640MiB·같은PID/시작시각·과거 자동 재시작1회 유지,추가 OOM0,복원 후 관측peak504,311,808바이트다. 이 백업은 기존 서버 안에 있으며 외부 백업이 아니다.

독립 최종 게이트 `final-gate.md`는 정확한6e8/e2a 소스·배포·복원과 공개 화면 증거 범위에서 APPROVE, 차단 없음이다. 실제 credential/탈퇴 성공 UI와 당시 미게시 문서 전체의 완료 승인은 포함하지 않는다. 최종 문서는 별도 문서 검사와 main 동기화로 확인한다.

## 남은 작업과 검증 한계

1. TASK-038: 실제 공개 브라우저에서 합성 계정으로 이메일·비밀번호 변경·탈퇴 성공 제출과 이후 로그인/세션 상태를 확인한다. 현재는 API 기능·프로필 UI·반응형·배포·정리·최종 감사가 완료된 상태다.
2. 기존 이미지 확대 닫기와 데스크톱 사진 편집 보조 버튼의44px 목표 미달을 보완하고 해당 화면을 재측정한다.
3. 실제 휴대폰 촬영·터치·실물 카드 인식 정확도와 외부 백업은 별도 남은 범위다. 장기 부하/무제한 복원 안정성,전체 접근성 인증,공유·실시간 동기화 미확정 요구를 완료로 표시하지 않는다.

PR #72의 핵심은 계정·세션과 개인 컬렉션 저장·소유자 격리·revision 충돌이다. OCR·시세·북마크·카드 정정 등 이전 기능 전체를 이번 API61건으로 다시 검증한 것은 아니다. 로컬 앱 설정·실행 및 다른 프로젝트 DB 작업은 하지 않았다.

[운영 절차](accounts-production.md) · [현재 할 일](99_해야할일..md) · [점검 기록](10_파일_점검_현황.md).
