# 계정별 저장·DB 준비 검증 · 2026-11-08

## 2026-11-08 19:56 한국 시간 · 계정 저장 실제 배포

최종20:21:59 한국 시간 감사와 후속 백업 실제 복원에서 합성 계정A/B만 정리·원래8개 테이블/68건·다른17개 컨테이너·DB 환경/네트워크/권한·정상 배포 설정 보존을 확인했다. 운영 healthy/OOMfalse/restarts0이며 TASK-036은 요청 계정 저장·격리·배포 범위에서 완료다. 검증 원문은 `post-deploy.json`, `post-deploy-backup.json`, `public-cleanup-a.json`, `public-cleanup-b.json`이다.

사용자의 기존 서버 직접 빌드·배포 요청에 따라 검토한 소스 `0f12809b6f8a9b16175b6a980c70db0db84abd95`를 그대로 빌드하고 이미지 `sha256:a8f8a8ba9debd1d981cf1950c2de5734fd9948d79a165f0f615d19352507a3bc`를 배포했다. receipt 시각은2026-11-08 10:56:57UTC(한국 시간19:56:57)다. 배포 출처는 `reviewed-server-image`, `run_id:null`이며 실패한 GitHub CI42467590424를 이미지 출처나 성공한 배포 run으로 사용하지 않았다.

공개 HTTPS에서 합성2계정의 가입·로그인, 바인더·북마크 UI 저장, 합성 사진 API 저장 후 UI 복원, 독립 세션 격리·소유자 위조·revision 충돌, 로그아웃·재로그인을 확인했다. 기존 브라우저 원문은 보존했다. GitHub 용량 오류는 남아 있지만 이번 계정 기능의 배포 차단은 별도로 검토·승인한 일회 서버 이미지 경로로 해소했다. 정상 자동배포 정책·설정·root 진입점 핀은 변경하지 않았다. [최종 실행 근거와 검증 한계](accounts-server-build-20261108.md).

아래 업로드 대기·구버전 운영 기록은 직접 빌드 요청 전의 이력이다. 실제 휴대폰 촬영·실물 카드 인식 정확도, 프로필/이메일·비밀번호 변경·탈퇴 UI, 외부 백업까지 완료한 것은 아니다.


이전 기록의 상태(직접 빌드 요청 전): **DB 준비와 PR 통합은 완료, 당시 새 앱 배포·공개 사이트 검증은 미완료**였다. 이 기록은 기존 서버 실행 결과와 GitHub 상태를 대조한 문서이며 문서 작성 과정에서 앱 테스트나 서버 변경을 다시 실행한 것은 아니다.

## 2026-11-08 19:19 용량 재확인

사용자 재확인 요청에 따라 같은 운영 소스0f12809b의 push42467590424 실패 작업을 재실행했다. attempt3은 한국 시간19:19:24(10:19:24UTC)에 `Artifact storage quota has been hit`로 업로드만 실패했다. 소스·브랜치·push/workflow 경로는 일치하고 테스트·빌드·이미지 보안·패키징은 통과했지만 해당 run의 artifact 조회는0개다. 독립 읽기 검토도 같은 결과를 확인했다. GitHub 안내는 여전히6~12시간 재계산이며 실제 해제 시각은 확인하지 못했다.

한국 시간19:17:30의 기존 서버 재감사에서는 원래8개 테이블 데이터·스키마와 다른17개 컨테이너, 카탈로그68건, 새 계정3테이블0건, 기존 운영16db8e8/a1e9d1e6 및 내부 health를 확인했다. recovery/one-shot marker는 없고 서버 이미지 백업25개는 보존돼 있다. 서버 HTTP 클라이언트의 공개403은 이전에 확인한 별도 제한이며 이번에는 공개 브라우저나 새 계정 UI/API를 검증하지 않았다. 새 이미지·승인 manifest가 없어 배포·공개 계정별 저장/격리 검증은 실행하지 않았다. 로컬 앱 설정·실행과 다른 프로젝트 DB 변경은 없다.

원문: 기존 서버 `/root/pocketbook-accounts72-20261108/resume-audit.json`, 독립 CI 검토 `.omo/evidence/accounts72-20261108/attempt3-review.md`. 앞선 attempt1·2 기록은 당시 이력으로 보존한다. 남은 순서와 보호된 배포 조건은 아래 완료 조건을 따른다.

## 소스·CI·운영의 구분

| 단계 | 확인 결과 |
| --- | --- |
| PR 통합 | [PR #72](https://github.com/P-GISE/pocketbook/pull/72), `feature/cardbook@0f12809b6f8a9b16175b6a980c70db0db84abd95`, 2026-11-08 한국 시간18:32 통합 |
| 검토한 후보 | `8d31604ff04434a60181c43d4ed57921b2fa9b94`. 통합본과 Git tree `0b1343b1c82a28f52986d7c7b2d403dbd83ba582`가 동일 |
| PR CI | [42467314532](https://github.com/P-GISE/pocketbook/actions/runs/42467314532)의 security/scan·verify 성공 |
| 운영 브랜치 push CI | [42467590424](https://github.com/P-GISE/pocketbook/actions/runs/42467590424): 소스 검사, 전체 테스트, 빌드·동일 출처 제공, 런타임 이미지 보안, 이미지 패키징 성공. attempt1·2 모두 **artifact 업로드는 저장 용량 한도로 실패**. 재시도 실패 시각2026-11-08 10:01:47UTC(19:01:47한국 시간) |
| 현재 운영 | 마지막 확인한 source `16db8e81902e549ef4c6146f7b715eee554717a0`, image `sha256:a1e9d1e6bfb73a1f229acbb3f5774db4a6b60d35f280919d6ebaa2a6e60b6e18`, run41986355108. 새 계정 앱을 배포했다는 증거가 아님 |
| main 동기화 | 이 [PR #73](https://github.com/P-GISE/pocketbook/pull/73)에서 운영 앱32개 변경 경로·가이드를 동기화. 초기 draft head9344ce558c3f32b26dbb0e2d26e169df203606c5의 contract CI42468703786 성공. main 기존 CI·도구는 보존하며 이 PR의 통합을 운영 배포로 집계하지 않음 |

GitHub 상태는 `gh pr view 72 --json state,mergeCommit,mergedAt`, `gh run view 42467314532 --json status,conclusion`, `gh api repos/P-GISE/pocketbook/actions/runs/42467590424/jobs`로 확인했다. 업로드 실패 로그의 원인은 `Artifact storage quota has been hit`이며 검사 실패나 DB 권한 실패가 아니다. 실패한 run을 성공한 배포 artifact로 취급하지 않는다.

## 테이블 추가 권한 조사와 준비

운영 앱 계정 `pocketbook_app@%`에는 CREATE 권한이 없었다. 배포 전용 SSH 키는 허용된 `event-deploy-pocketbook <sha> <run>` 명령 외 요청을 exit64로 거부한다. 이 두 제한을 관리자 접근 경로의 부재로 해석하지 않는다. 실행자는 기존 관리자 SSH의 `sudo -n id -u`에서0을 확인했고, 전용 MySQL의 보호된 관리자 연결로 다음 범위만 수행했다.

- 기존 `pocketbook` 스키마의 문자 집합·정렬 규칙과 같은 임시 스키마에 SQL003/004를 적용해 `SHOW CREATE TABLE` 정의를 대조했다.
- `app_users`, `app_sessions`, `user_collections` 세 테이블을 운영에 추가하고 그 테이블에만 앱 SELECT·INSERT·UPDATE·DELETE를 부여했다.
- 앱 CREATE·ALTER·DROP·GRANT OPTION은 추가하지 않았다. 기존8개 테이블·카탈로그68건(영어46·일본어11·한국어11), 원래 캐시 권한, 전용 네트워크·볼륨을 보존했다.
- 합성 검증 후 새3테이블의 시험 자료는0건이었다. 이후 실제 사용자 자료가 생기면 이0건을 유지 조건으로 삼거나 삭제하지 않는다.

원문: 기존 서버 `/root/pocketbook-accounts72-20261108/db-ready.json`; 읽기용 사본 `.omo/evidence/accounts72-20261108/db-ready.json`. `ddlSha256`는 `SHOW CREATE TABLE` 출력이며 `runtime.json`의 `database.new_ddl`은 `mysqldump --no-data` 출력 해시다. 추출 형식이 달라 두 종류의 해시를 직접 비교하지 않는다.

## 변경 전후 백업·실제 복원

기존 `/etc/pocketbook-catalog/backup.sh --restore-check`를 사용했다. 각 백업을 Pocketbook 검증용 임시 스키마에 실제 복원하고 전체 덤프 해시를 대조한 뒤 자신이 만든 임시 스키마만 제거했다. 같은 서버 보관이며 외부 장애 복구 저장소는 아직 없다.

| 시점 | 백업 파일(`/var/backups/pocketbook-catalog/`) | 크기 | SHA256 |
| --- | --- | --- | --- |
| 새 계정 테이블 준비 전 | `catalog-20261108T085746383942503Z.sql.gz` | 31,026,062바이트 | `4f9b3e51e3f9db3e64c936e3fe5f734eaf1d35fd7c8bd09a068b1b4c2810057e` |
| 새 계정 테이블 준비 후 | `catalog-20261108T092913340045923Z.sql.gz` | 31,026,642바이트 | `291ab46af139f9b8caa3f60c81f830008210e90594909a1ada8f1d831824faea` |

복원 덤프 SHA256은 각각 `5ba2f1917b068f938755101b473a5090ca5c80c833737a8678e049b386f54b4d`, `2bc3d1a4c8c172c62971f0d052708a44213a9c145bc48dbb04971e85f340dc6c`다. `backup-restore.json`·`backup-ready.json`의 `fullRestoreHashMatched:true`, `temporaryOwnedSchemaRemoved:true`와 일치한다. 후자는 `includesAccountTables:true`다. 원문은 같은 서버 작업 디렉터리, 읽기용 사본은 `.omo/evidence/accounts72-20261108/`에 있다.

## 기존 서버의 후보 검증

새 로컬 의존성 설치·앱 실행 없이 기존 서버의 의존성·이미지를 재사용했다. 백엔드·프런트 테스트는 각384MiB/0.5CPU, 빌드는448MiB/0.5CPU의 제한된 컨테이너에서 순차 실행했다. MySQL 통합 테스트의 임시 계정은 `pocketbook_test_*`에만 권한을 가졌고 종료 시 제거했다. 운영 앱에 DDL 권한을 부여하거나 root TCP 연결을 열지 않았다.

| 시나리오·호출 | 실제 관측 | 원문 파일 |
| --- | --- | --- |
| 기존 서버 `node --test --test-concurrency=1 --test-timeout=60000`에 backend/test·tests의 전체 테스트 파일 전달 | tests215, pass215, fail0, skipped0; 101,994.98ms | `backend-tests.txt` |
| 같은 실행기로 front/tests 전체 파일 전달 | tests167, pass167, fail0, skipped0; 19,626.05ms | `front-tests.txt` |
| 기존 Vite CLI `build --outDir /tmp/candidate-dist --emptyOutDir`, 기존 compressAssets 실행 | 1,452모듈, 13.29초. OpenCV/ORT/ONNX의 Brotli·gzip 해제 원본 일치 및 OpenCV SRI 대조 | `front-build.txt` |
| 운영 앱 DB 권한을 사용한 후보 앱 라우터에 합성2계정 HTTP 호출 | 아래8건 통과·failure null·시험 계정만 정리 | `account-isolation.json`, `account-isolation.log` |

원문은 `/root/pocketbook-accounts72-20261108/`, 읽기용 사본은 `.omo/evidence/accounts72-20261108/`다. 실행 조립 절차는 `.omo/operations/accounts72-20261108/run-tests.py`, `build-front.py`, `run-isolation.py`에 남겼다. 프런트 빌드는 일부 큰 청크 경고가 있었으며 기능 실패는 아니었다.

계정 검증8건은 다음 범위다.

1. 서로 다른 계정과 Secure·HttpOnly 세션.
2. A의 사진·포켓 배치·북마크 저장 후 B는 빈 컬렉션.
3. 다른 소유자 헤더 거부와 본문 ownerId/user_id 위조로 A에 접근할 수 없음.
4. 오래된 revision409 후 A의 사진 자료 보존.
5. 다른 Origin의 쓰기403.
6. 로그아웃 세션401과 독립 재로그인 후 A의 자료 복원.
7. B 삭제가 B의 세션·컬렉션에만 영향을 주고 A는 보존.
8. 검증이 만든 합성 계정만 정리.

이 검증은 실제 DB 권한과 후보 서버를 사용했지만, 아직 공개 HTTPS 사이트의 배포된 새 이미지·UI 흐름을 검증한 것은 아니다.

## 보호된 배포와 검토

SQL·Compose·CI 보호 경로의 정상 정책은 유지한다. 준비한 단일 관리자 배포는 정확한 소스 변경 전체, 성공 push run과 정확히 검토한 양의 정수 run_attempt, artifact digest, 이미지 revision·checksum, 서버 기준 상태, 검토·백업·권한·격리 증거를 고정한 뒤에만 실행한다. 서버 Compose는 기존 DB 환경·private network를 보존하고 `ACCOUNT_ORIGIN` 한 줄만 추가하도록 제한한다. 실패 시 이전 Compose·환경·이미지·receipt를 복구하며 새 계정 자료는 삭제하지 않는다.

기존 서버에서 `test-rollback.py`, `test-contracts.py`, `read-runtime.py`를 실행해 rollback5건·보존 계약12건을 통과했다. 성공/이미지 전환 실패/health 실패/commit 전후 실패와 원래8개 데이터·DDL/새3개 DDL·권한/컨테이너·포트/볼륨 변경 거부 등을 확인했다. Mounts 목록 순서는 정규화하되 항목·필드·중복을 보존한다. Docker/API/health/DB 외부 IO를 모의한 픽스처이며 실제 배포 성공 증거가 아니다. 최종 stage03에서도 같은5/12건을 재검증하고 `test-run-binding.py`의 실제 configure/validate_run23건을 통과했다. 검토 manifest와 관측 run_attempt의 양의 정수·정확한 동일성을 요구하며 누락·bool·실수·0·음수·다른 attempt와 실패 run을 거부한다. artifact ID/digest와 성공 attempt는 각각 고정하며 artifact 메타데이터가 생성 attempt를 암호학적으로 입증한다고 주장하지 않는다. 원문은 `/root/pocketbook-accounts72-promotion-20261108-03/`, 사본은 `.omo/evidence/accounts72-20261108/stage03-{rollback-tests,contracts-tests,run-binding-tests,runtime}.json`이다. 초기 stage02 증거도 보존한다.

독립 소스 검토는 WATCH/APPROVE·차단 사항 없음이다. 일부 프런트 테스트의 Vue 소스 추출·제거 문구 단정에 대한 유지보수 지적은 남아 있어 실제 화면 검증을 대신하지 않는다. 보고서는 `.omo/evidence/accounts72-20261108-final-code-review.md`이며 최종 stage03 attempt 고정 검토도 WATCH/APPROVE·새 차단 사항 없음이다.

CI 도구의 반복504는 공식 GitHub release asset API로 보완했다. Gitleaks v8.30.1(asset378332058, SHA256 `551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb`)와 Trivy v0.76.1(asset662254617, SHA256 `c7cbe3137fb8a48a17574bede3dd6beb16742d1e9772929940fc90082c39d9c0`)의 버전·체크섬·검사 내용을 유지했다. 후속 PR CI 소스·이미지 검사는 성공했으며 업로드 용량 문제와 분리한다.

## 이미지 백업·사본 정리 완료와 남은 차단

사용자의 명시 승인(서버 백업 완료 후25개 정리)에 따라 이전25개 ZIP 총4,178,144,616바이트를 `/var/backups/pocketbook-deploy-artifacts-20261108`에 보관했다. 각 ZIP의 SHA256·CRC·이미지 revision 및 삭제 전 전체 재해시를 확인한 뒤 GitHub 사본25개만 삭제했다. 서버 ZIP은 보존하며 manifest SHA256은 `3f01ff8402f119fa90706103eee2e4af10b5c7211924eb3c1a6efc780a179f90`다. `.omo/evidence/accounts72-20261108/artifact-cleanup.json`의 all25Verified/completed와 삭제25개·보존 artifact13396525920을 확인했다. GitHub 조회에서도 현재 운영 이미지1개226,694,373바이트를 확인했으며 소형 runtime-evidence 파일은 별도로 남아 있다.

정리 후 CI42467590424 attempt2도 업로드에서 `Artifact storage quota has been hit`로 실패했다. 로그는 사용량 재계산 주기를6~12시간으로 안내한다. 다른 저장소 사용량과 실제 용량 해제 시각은 확인하지 못했으며 임의 과금 변경·배포 게이트 우회·자동 재시도 예약은 하지 않았다. 따라서 TASK-036은 외부 용량 재계산 대기로 차단 상태다.

실행자는 기존 공개 사이트의 정상 화면과 기존 브라우저 legacy 원문 동일성을 다시 확인했다. 개인 자료 원문은 문서에 복사하지 않는다. 이는 이전 운영 버전의 보존 확인이며 새 계정 기능의 공개 UI/API 검증 완료를 뜻하지 않는다. `.omo/evidence/accounts72-20261108/public-old-state.json`에서 실제 인앱 브라우저의 `/api/health`200과 새로고침 후 legacy 원문 문자열의 정확한 일치를 확인했다. 서버 Python HTTP 클라이언트의 같은 공개 경로403은 별도 접근 제한 결과이며 이를 전체 사이트 장애나 성공으로 바꾸어 기록하지 않는다. 접근 제어는 변경하지 않았다.

최종 서버 감사 `final-status.json`(2026-11-08 10:06:28UTC)은 원래8개 테이블 데이터·스키마와 다른17개 컨테이너 상태 보존, 카탈로그68건, 시험 계정3테이블0건, 앱 DDL 미부여, 내부 health 통과를 확인했다. 운영 source/image는 위 이전 버전 그대로이며 ACCOUNT_ORIGIN Compose 변경은 미적용, 복구·일회 배포 마커 없음, 배포 시작 전이다. 이0건은 검증 계정 정리 결과이며 이후 실제 사용자 자료 삭제 조건이 아니다.

## 남은 완료 조건

- GitHub 저장 용량 재계산 반영 후 같은 run의 실패 작업을 재시도한다. 완료된25개 백업·삭제를 다시 실행하지 않고 현재 운영 이미지 사본은 계속 보존한다.
- 정확한 최종 소스의 성공 push CI attempt·artifact manifest를 고정하고 관리자 검토·승인 후 기존 서버에 배포한다. 새 SHA/image/run과 실제 receipt·health·기존 자료 보존을 대조한다.
- 공개 사이트에서 합성 계정의 가입·로그인, 사진·북마크·배치 저장과 새로고침·재로그인, 다른 계정의 빈 자료·격리를 확인하고 합성 자료만 정리한다.
- 기존 브라우저 원문 보존·자동 이전 없음, Pocketbook 원래 자료와 다른 컨테이너 보존을 재확인한다. main 코드·가이드 동기화는 이 PR #73으로 처리하며 이후 실제 배포 결과는 별도 갱신한다.

로컬 앱 설정·실행, 다른 프로젝트 DB 작업은 하지 않았다. 실제 휴대폰 촬영, 전체 카드 인식 정확도, 외부 백업은 이번 계정 검증으로 완료 처리하지 않는다. [운영 절차](accounts-production.md) · [해야 할 일](99_해야할일..md).
