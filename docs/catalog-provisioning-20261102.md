# Pocketbook 전용 DB 도입·배포 검증 이력

기준일: 2026-11-02 (한국 시간). 운영 정책 정본은 [운영 런북](pocketbook-catalog-operations.md)이며, 이 문서는 상세 구성·원본·복원·배포 증거를 보존한다. 정책 변경 시 정본을 우선하고 이력은 당시 근거로 읽는다. TASK-022의 DB·백업과 TASK-024의 자동배포 기록이다. 기존 AWS 서버 안에 전용 DB를 구성했으며 새 서버·관리형 DB·고정 유료 자원을 추가하지 않았다. 다른 프로젝트 DB 재사용·공개 DB 포트·로컬 설치/설정은 포함하지 않는다.

## 구성과 경계

| 항목 | 전용 자원 |
| --- | --- |
| DB 컨테이너 | `pocketbook-catalog-mysql` |
| DB 이미지 | MySQL 8.4.13, `mysql@sha256:76f0358884cb92d9a086d24e5671c38048d3fef40f2588703d73eb55392d6b69` |
| 데이터 볼륨 | `pocketbook_catalog_mysql` → `/var/lib/mysql` |
| DB 네트워크 | `pocketbook_catalog_private`, internal. DB는 이 네트워크만 사용하고 호스트 포트를 열지 않음 |
| DB·앱 계정 | schema `pocketbook`, 사용자 `pocketbook_app`. 해당 schema의 SELECT·INSERT·UPDATE만 사용하며 다른 프로젝트 DB·root 계정을 공유하지 않음 |
| DB 자원 | 메모리 512MiB, 추가 swap 없음, CPU 0.5, InnoDB buffer pool 64MiB, 최대 연결 15, performance schema OFF |
| 비밀·관리 파일 | `/etc/pocketbook-catalog` root 0700. 비밀번호·소켓 클라이언트 설정은 root 0600 |
| 앱 설정 | `/opt/pocketbook/.env` root 0600, `DB_HOST/PORT/NAME/USER/PASSWORD`. 실제 값은 저장소·로그에 기록하지 않음 |
| DB Compose | `/etc/pocketbook-catalog/compose.json`, 앱 배포 Compose와 분리 |

앱은 기존 공개 연결용 네트워크와 전용 DB 네트워크를 함께 사용한다. 앱 포트·마운트·실행 사용자·읽기 전용 파일시스템을 보존한다. 전환 전 Compose가 해석한 DB 값 5개, 전환 후 실제 컨테이너 환경이 전용 값과 일치하는지 비밀 출력 없이 검사한다. 서버 여유가 부족하면 다른 서비스를 중지하거나 정한 보호 한도를 낮춰 배포하지 않는다.

`/var/lib/five-sites-deploy/deploy.lock`으로 서버 변경을 직렬화한다. 다른 프로젝트 컨테이너의 ID·이미지·설정·마운트·실행 상태를 전후 대조하며 다른 DB에 SQL을 실행하지 않는다. 마운트·바인드 목록은 의미가 같은 순서 차이를 정규화해 비교하되, 실제 변경을 임의로 제외하지 않는다.

## 수집 원본과 초기 임포트

초기 9건은 합성 카드가 아니라 공개 TCGdex API에서 수집한 실제 카드 정보 표본이다. 원본은 `/var/lib/pocketbook/catalog-staging/20261102T045841Z`의 ko/ja/en 각 3건이며 [누락·원본 수집 조사](catalog-coverage-20261102.md)를 따른다. manifest SHA256은 `82751051a0892e728a91a331bf389192bfdd4151292c46dffea0afdba8932ccc`다.

- 최초 구성에서는 새 빈 DB에만 기존 `backend/sql/001-catalog.sql`을 적용했다. 기록이 있으면 덮어쓰지 않고 중단했다. 기존 운영 DB를 다시 초기화하는 절차가 아니다.
- 파일별 SHA256·크기·언어·외부 카드 ID·이름을 검증하고 카드·출처·가격을 한 트랜잭션으로 저장했다. `card_source_links.raw_payload`의 JSON 의미와 `payload_hash`를 원본과 대조했다.
- 당시 카드 9건(한·일·영 각 3), 해외 참고 가격 통계 72행, 이미지·인식 특징 0건이었다. 이미지 없는 카드는 표시하지만 사진 비교 대상으로 사용하지 않는다.
- 한국어판과 일본어판에 같은 해외 가격 매핑이 관찰됐다. 국내 한국어판 시세나 독립된 매물 72개로 해석하지 않는다.

이후 정상 수집으로 건수와 이미지가 늘 수 있다. 향후 배포에서는 작업 직전·직후의 데이터와 무결성을 비교하며 **고정 초기 건수 9·72·0으로 되돌리거나 현재 데이터의 영구 수용 기준으로 사용하지 않는다.** 전체 수집·이미지 색인·실제 촬영 정확도는 최초 구성 완료 범위가 아니다.

## 백업과 실제 복원 검증

- 백업은 `/var/backups/pocketbook-catalog` root 0700, gzip SQL·SHA256 파일은 0600으로 보관한다. 전용 컨테이너의 이미지 ID·소유 라벨을 확인하고 소켓 인증으로 `pocketbook` DB만 덤프한다. 비밀번호는 명령 인자에 넣지 않는다.
- 단일 트랜잭션 덤프의 SHA256을 기록·재검증한다. 새 백업 검증 후 해당 작업이 만든 정확한 이름·소유자·권한의 오래된 사본만 일 단위로 순환하며 최소 7일 보관한다.
- 실제 복원 검사는 같은 전용 컨테이너 안의 새 `pocketbook_restore_<무작위>` 스키마에서 수행한다. 운영 스키마에 덮어쓰지 않고 정렬된 전체 재덤프 SHA256·언어별 건수를 비교한 뒤 검사가 생성한 스키마만 제거한다.
- `pocketbook-catalog-backup.timer` → `.service`는 매일 03:25 UTC(한국 시간 12:25)에 실행한다. 서비스 메모리 상한 128MiB·CPU 25%·최대 실행 300초다. **앱 자동배포 polling 타이머와 별개이며 계속 활성 상태를 유지한다.**
- 관리용 `/bin/bash /etc/pocketbook-catalog/backup.sh --restore-check`는 새 백업 생성과 검증용 스키마 시험이다. 운영 DB 복원 명령이 아니다.

백업은 같은 서버·디스크에 있다. 서버·디스크 전체 손실에 대비한 외부 백업은 현재 구성에 없으며 별도 준비가 필요하다. 고정 유료 자원은 추가하지 않았지만 데이터·백업 저장량과 전송량 증가 및 서버 장애 위험은 계속 관리한다.

## GitHub 업데이트 후 배포와 복구

운영 브랜치는 `feature/cardbook`이다. 해당 브랜치의 성공한 push CI가 게시한 정확한 SHA/run의 검증된 이미지를 이벤트 배포기가 적용한다. 같은 SHA 재실행은 이미 배포된 것으로 반환할 수 있어 새 CI 이미지 적용의 증거가 아니다. `main`의 가이드 병합과 운영 배포를 구분한다.

새 커밋 배포 전후에 다음을 확인한다.

1. 정확한 운영 SHA/run·산출물 체크섬·이미지 revision과 실제 컨테이너 이미지·배포 receipt가 일치한다.
2. 실행기의 `compose.production.yaml`·`compose.image.yaml` 두 파일로 재생성해도 DB 환경과 external private 네트워크가 유지된다. 앱만 `--no-deps`로 교체한다.
3. DB 컨테이너·볼륨·비공개 네트워크·계정 권한·백업 파일과 백업 타이머가 유지된다. 앱 health뿐 아니라 공개 catalog·언어별 데이터도 확인한다.
4. DB의 작업 전후 건수·전체 덤프 무결성과 다른 프로젝트 컨테이너·설정의 보존을 확인한다. 데이터 본문이나 환경변수 원문은 로그에 남기지 않는다.
5. 실제 새 커밋 자동배포와 보존 확인 후에만 Pocketbook 앱 배포 polling 타이머를 해제한다. 다른 프로젝트 타이머나 DB 백업 타이머를 함께 해제하지 않는다.

실패하면 보호한 직전 정상 앱 이미지·Compose·환경·receipt로 복구한다. DB 볼륨이나 새 데이터를 삭제하지 않고 다른 프로젝트 DB로 연결하지 않는다. 복구도 공용 lock을 사용하며, 다른 배포가 진행된 뒤에는 과거 사본을 즉시 적용하지 말고 현재 이미지·설정 기준부터 다시 확인한다. 강제 종료·호스트 장애 후에도 실제 이미지·환경·배포 상태를 대조한 뒤 재개한다.

## 실행 기록과 최신 인계

### 최초 DB 연결·수동 앱 적용

2026-11-02 15:05:23 한국 시간에 [PR #30](https://github.com/P-GISE/pocketbook/pull/30)의 `6cdc68ce07bab1ac1ac16f48c80288773378f5a9`를 직접 적용했다. push CI `41395361173`은 성공했고, 서버에서 별도로 빌드·검사한 실제 이미지는 `sha256:987e454dfeeb19ba0608d76771a71bb4fcac2ed4daee7c414b0e9f911063d06b`다. 같은 소스의 CI 성공이 두 이미지의 digest 일치를 뜻하지 않으며, 이 이미지는 다음 자동배포의 복구 기준으로 보존했다.

당시 원본 9건·언어별 3·가격 통계 72·이미지 0을 대조했고 앱 계정 권한을 확인했다. 실제 복원 후 재덤프 SHA256 `55637b0e7e3a076f8e34b5c40fda50e2a578cf96e9f9d67ab4b13e1045a34bac`가 일치했으며 복원용 스키마 삭제 후 잔여 0개였다. 백업 서비스 직접 실행은 Result=success·ExecMainStatus=0, 백업 3개·17,272바이트였고 다음 예약은 2026-11-03 12:25 한국 시간이었다. 예약 시각 자동 실행 결과를 미리 통과로 기록한 것은 아니다.

공개 API·Aside 화면의 9개 이름·언어·세트/번호·이미지 null·비교 비활성과 `/cards` 유지를 확인했다. 이후 관찰 중 JS 예외는 없었으나 최초 로딩 순간은 미검증이다. 당시 공개 JS·CSS·font loader 5개 파일의 SHA256이 컨테이너와 일치했다. 직접 적용 영수증은 `/etc/pocketbook-catalog/promote-1793599453461748479/result.json`이다.

초기 백업은 공용 [client] 그룹의 시간 제한 옵션이 mysqldump와 호환되지 않아 임포트 전에 중단됐고, 빈 DB·기존 앱 확인 후 [mysql] 전용 그룹으로 분리해 재개했다. 첫 앱 전환도 서버 outbound 공개 요청 403에서 자동 복구됐으며 허용된 외부 클라이언트의 실제 응답을 난수·SHA·이미지·시각·카드 식별자와 묶어 검증한 뒤 확정했다. 자동 event `41395610879`의 실패도 당시 기록으로 보존하며, 아래 후속 성공을 덮어쓰는 현재 상태로 해석하지 않는다.

### 후속 새 커밋의 자동배포 확인

운영 담당 채팅의 실행 인계와 GitHub 실행 결과를 기준으로 [PR #31](https://github.com/P-GISE/pocketbook/pull/31)의 `3888bab0b5e80ae11377ecb8e360733c95b890ab` → [push CI 41398436386](https://github.com/P-GISE/pocketbook/actions/runs/41398436386) → [event 41398697013](https://github.com/P-GISE/pocketbook/actions/runs/41398697013)가 성공했다. 인계된 실제 이미지는 `sha256:da47cb0934a79d72fd582f18790daa618904723965c1f2d88653266b3daa08cb`이며 receipt의 SHA/run 일치와 기존 `987e...` 복구 이미지 보존을 확인한 것으로 기록한다. event 실행의 `head_sha`는 수신기 코드가 있는 `main@d322098`이며 운영 소스 SHA를 뜻하지 않는다. 운영 소스는 앞선 push CI와 배포 receipt의 `3888bab...`로 대조한다. 이 문서 조정에서 서버를 다시 조회한 것은 아니다.

같은 인계에서 DB 전체 덤프·카드 9/가격 72/이미지 0·언어별 3, DB 환경(앱 이미지 제외)·Compose·백업 및 다른 17개 컨테이너 보존을 확인했다. full-inspect 해시의 두 DB 차이는 Mounts 순서였고 동일 inspect의 순열로 이전/이후 해시를 모두 재현해 진단했다. 최초 실패 기록을 보존했으며 실제 변경을 무조건 무시한 것이 아니다.

자동배포·보존 검증 후 **`five-sites-deploy@pocketbook.timer`만 disabled/inactive**로 전환했고, `pocketbook-catalog-backup.timer`는 active로 유지했다. 향후 데이터나 배포가 바뀌면 그 작업의 직전·직후 증거로 갱신한다. 이 문서 정리는 로컬 설치/설정·DB 쓰기·서버 변경을 수행하지 않는다.
