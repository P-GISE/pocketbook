# 계정 저장 · 기존 서버 직접 빌드와 실제 배포 검증

문서 상태: TASK-036/CHK-045의 실제 배포·공개 계정 저장/격리 검증. 기준일2026-11-08. 이전 [DB 준비·CI 용량 차단 기록](accounts-validation-20261108.md)은 이력으로 보존한다. 이 문서는 실행자가 남긴 서버·브라우저 증거를 대조한 기록이며 문서 작성자가 앱·서버 검사를 다시 수행했다는 뜻은 아니다.

## 실제 운영과 배포 출처

사용자의 기존 서버 직접 빌드·검증·배포 요청에 따라 소스 `0f12809b6f8a9b16175b6a980c70db0db84abd95`를 변경 없이 사용했다. 실제 배포는2026-11-08 10:56:57UTC, 한국 시간19:56:57이다. 운영 이미지는 `sha256:a8f8a8ba9debd1d981cf1950c2de5734fd9948d79a165f0f615d19352507a3bc`(229,438,419바이트), 직전 이미지는 `sha256:a1e9d1e6bfb73a1f229acbb3f5774db4a6b60d35f280919d6ebaa2a6e60b6e18`이다.

receipt는 `deployment_source:reviewed-server-image`, `run_id:null`, 승인 manifest SHA256 `b3a0644edd3cffa34a3fa75452786d26479b8c0ea27ac44f52bfb25acdf4b480`를 기록한다. CI42467590424는 `conclusion:failure`, `failed_step:upload-artifact`, `used_as_image_provenance:false`인 참고 기록이다. GitHub 업로드 한도는 해소됐다고 주장하지 않으며 성공한 CI artifact나 이벤트 배포 run을 만들어 쓰지 않았다. 서버 소스·이미지·새 보안 검사·검토 manifest를 고정한 별도 일회 실행이다.

## 기존 서버의 빌드·검증 근거

다음 원문은 `.omo/evidence/accounts72-serverbuild-20261108/`의 읽기용 사본이며 서버 작업 경로는 `/root/pocketbook-serverbuild-20261108/`다. 명령 전체·자원 제한·원문 해시는 각 JSON에 남아 있다. 기존 backend215/front167(skip0) 전체 회귀는 [선행 기록](accounts-validation-20261108.md)을 재사용한 동일 소스의 근거이며 이번에 다시 실행한 것처럼 집계하지 않는다.

| 시나리오·호출 | 실제 관측 | 원문 |
| --- | --- | --- |
| 원격 Git tree와 서버 소스 Git blob/mode 대조 | 추적216개 일치; 원래 Dockerfile 사용 | `source-provenance.json`, `source-tree.json` |
| 기존 Docker resource probe |14개 표본, 메모리·swap·CPU 제한 확인, 의존성 설치 없음 | `resource-probe.json` |
| `docker build --force-rm --memory 448m --memory-swap 448m --cpu-period 100000 --cpu-quota 50000 --build-arg REVISION_SHA=0f12809b…` | exit0,177.41초. 실제 관측 RUN3개의448MiB/추가 swap 없음/0.5CPU 일치; 서버 최소 available memory295,636,992바이트. 모든 RUN을 표본 관측한 것은 아님 | `build-evidence.json` |
| 기존 `scripts/security/scan-image.sh`에 정확한 이미지 ID 전달, systemd448MiB/Swap0/CPU50% | 새 검사 PASS,OS21·Node108,HIGH0/CRITICAL0,OS MEDIUM1 허용 잔존. MemoryPeak424,972,288바이트 | `scan-result.json` |
| 실제 이미지의 `runtime-validation.cjs`, network none/read-only/384MiB | assets·압축·SRI, health, 동일 출처 routes, 빈 OCR 요청의 가용성 PASS. 실물 OCR 정확도 검사가 아님 | `validation.json` |
| 실제 후보 이미지·운영 앱 DB 권한의 `candidate-isolation.cjs`, 전용 private network/192MiB | 합성2계정 저장·소유자/출처·충돌·로그아웃/재로그인·삭제 격리8건과 정리 통과 | `candidate-isolation.json` |
| Pocketbook backup.sh의 격리 복원 검사 | 최신 백업31,026,642바이트 실제 복원·전체 덤프 해시 일치·임시 스키마 정리 | `backup-restore.json` |
| 새 server-image 경로의 실제 provenance/설치 transaction 모듈 픽스처 | 성공/전환/health/commit 전후 실패, source/image/scan 변조, 승인 누락9건 PASS. Docker/health 외부 IO는 모의 | `server-promotion-tests.json` |
| 정확한 manifest 승인 후 일회 승격 | SSH와 원격 실행 exit0, service success, receipt 새 source/image 일치·보존 guard true | `execution.json`, `review-approved.json`, `manifest-review.md` |

소스 archive SHA256은 `fb6f3b6cead9d0fb2fa037b3294bbdd756db669ab208abba35a52027589c39de`, 서버 정규화 tree SHA256은 `6b92381384472f6f024205e03e2af6923a760166ffcce5774287669a3a0052a2`다. Git tree 객체 `0b1343b1c82a28f52986d7c7b2d403dbd83ba582`와 형식이 다른 해시이므로 직접 값 비교를 하지 않는다.

배포 전 백업은 `/var/backups/pocketbook-catalog/catalog-20261108T104308307253342Z.sql.gz`, SHA256 `291ab46af139f9b8caa3f60c81f830008210e90594909a1ada8f1d831824faea`다. 복원 덤프 SHA256 `2bc3d1a4c8c172c62971f0d052708a44213a9c145bc48dbb04971e85f340dc6c` 일치를 확인했다. 이는 같은 서버 백업이며 외부 장애 복구 저장소가 아니다.

## 일회 실행의 검토와 제한

새 승격 경로는 신뢰할9개 운영 파일·10개 증거를 고정했고 독립 소스 검토 WATCH/APPROVE와 최종 manifest CLEAR/APPROVE를 거쳤다. 소스 검토 해시는 `863888410f108db98e9c51709768f95a6c081e80d3f56f4a1717218613c7c6f2`다. 정상 자동배포 policy/config/root 핀은 바꾸지 않았으며 서버 Compose에는 정확한 ACCOUNT_ORIGIN 한 줄만 추가했다. 기존 DB 환경5개·전용 네트워크·볼륨은 유지했다.

초기 빌드 제어기의 종료·취소 시 자원 정리 생명주기에 HIGH 지적이 있었다. 이미 끝난177.41초 빌드의 exit0·원문 로그·출력 이미지와 소유 빌드 컨테이너12개가 모두 제거된 것을 별도로 대조했다(`build-reconciled.json`). 해당 제어기는 폐기 상태이며 재사용 승인이나 새 자동화를 만들지 않았다. 실행이 정상 종료됐다는 사실로 결함을 해결한 것으로 기록하지 않는다. 제품 계정 기능 자체의 결함으로도 혼동하지 않는다. 새 승격 실행 경로와 폐기된 빌드 제어기를 구분한다.

## 실제 공개 사이트 계정 저장·격리

`https://pocketbook.pigs0516.com`의 실제 인앱 브라우저에서 합성 계정A/B를 사용했다. `public-qa.json`과 `public-account-a.png`, `public-account-b.png`, `public-login-final.png`가 근거다. 비밀번호·쿠키 값·개인 브라우저 원문은 문서에 기록하지 않는다.

- 실제 UI로 가입·로그인하고 A의 바인더 이름과3쪽 북마크를 저장했다. 사진4개 필드·1쪽1번 포켓은 합성 자료를 공개 API로 저장한 뒤 UI 새로고침·북마크 이동·복원을 확인했다. 카메라로 실제 카드를 등록한 시나리오가 아니다.
- A가 로그인된 상태에서 credentialless iframe의 독립B세션을 만들고 처음 빈 컬렉션을 확인했다. B의 사진·4쪽 북마크·2쪽2번 포켓 저장과 UI 재로드를 확인했다.
- 다른 소유자의 GET/PUT409, 오래된 revision409 후 자료 보존, 본문 owner 위조 무시·실제B에만 저장, A 불변을 확인했다.
- A 로그아웃 후 보호 컬렉션401이면서 B세션은 유지됐다. A 새 로그인에서는 사진4개 필드의 바이트·북마크·포켓 배치가 복원됐다. 실제 세션 쿠키의 Secure/HttpOnly/SameSite=Lax/Path=/api/auth를 확인했다.
- B의 정확한 합성 계정을 정리한 뒤 B401과 A자료 보존을 확인했다. 임시 iframe과 다른 검증 탭을 제거하고 주 화면을 로그아웃했다. 최종 브라우저 health200·익명 보호 컬렉션401이었다.

기존 `pocketbook-v1`은763,222바이트와 SHA256 `ac656bfa9ccb70b3ce61aa844ff9b380a241a45c2fe65d362c7cf2bfb87675ef`가 작업 전후 일치했다. 자동 계정 이전·원문 삭제는 하지 않았다. 공개 QA JSON의 `ownedACleanupPending:true`는20:17 한국 시간 표본의 상태이며 이후 정리 결과는 아래 최종 감사로 판정한다.

## 최종 정리·보존 감사

`public-cleanup-b.json`(11:15:32UTC)과 `public-cleanup-a.json`(11:18:34UTC, 한국 시간20:18:34)은 정확한 ID·이메일이 맞는 합성B/A만 제거했으며 각각 세션·컬렉션 연쇄 정리 후 잔여0건, 다른 계정 삭제 없음으로 확인됐다. B 정리 시A는 남아 있었고 공개 API에서B401/A자료 보존을 확인했다. 따라서 `public-qa.json`의 이전 A 정리 대기는 후속 증거로 종료됐으며 원래 QA JSON은 수정하지 않았다.

`post-deploy.json`의2026-11-08 11:21:59UTC(한국 시간20:21:59) 최종 감사는 실제 source/image와 receipt 일치, node 사용자·running/health, OOMfalse/restarts0, 원래8개 테이블 데이터·스키마와 다른17개 컨테이너 상태, DB 환경·private network·앱 권한·정상 poller/config 보존을 확인했다. 카탈로그68건·계정3테이블0건은 합성 계정 정리 직후의 결과이며 실제 사용자 데이터가 생긴 뒤0건으로 만들라는 지시가 아니다. 임시 자격증명 사본은 제거했고 recovery marker는 없으며 성공한 일회 실행 marker는 보존했다.

배포·정리 후 백업은 `/var/backups/pocketbook-catalog/catalog-20261108T112203401179846Z.sql.gz`,31,026,642바이트,SHA256 `291ab46af139f9b8caa3f60c81f830008210e90594909a1ada8f1d831824faea`다. `post-deploy-backup.json`에서 임시 전용 스키마 실제 복원·전체 덤프 해시 일치·임시 스키마 제거를 확인했다. 변경 전후 이 해시가 같은 것은 합성 자료를 정리하고 원래 자료를 보존한 결과이며 신규 사용자 자료를 백업하지 않는다는 의미가 아니다.

TASK-036은 요청한 DB 준비·백업/복원·계정별 저장/격리·통합·실제 배포와 공개 검증 범위에서 완료다. 문서 동기화는 앱 재배포가 아니며 미검증 범위는 아래에 남긴다.

## 남은 범위

실제 휴대폰의 한·일·영 실물 촬영과 낮은 화질·빛반사·회전 인식 정확도, 프로필/이메일·비밀번호 변경·탈퇴 UI는 이번 공개 검증으로 완료 처리하지 않는다. 계정 관리 UI 수용 시험과 원천/OCR 누락 평가, 의존성 검토, 외부 백업 선택은 후속 작업이다. GitHub artifact 용량 재계산과 정상 배포 경로 복구도 남아 있다. 자동 재시도·과금 변경·새 유료 자원은 만들지 않았다. 로컬 앱 설정·실행 및 다른 프로젝트 DB 작업은 하지 않았다.

[계정 운영 절차](accounts-production.md) · [해야 할 일](99_해야할일..md) · [파일 점검](10_파일_점검_현황.md).
