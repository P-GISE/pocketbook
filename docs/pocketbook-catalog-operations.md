# Pocketbook 전용 카탈로그 DB 운영

기준일: 2026-11-02 (한국 시간). TASK-022의 구성·백업·복구 기록이다. 사용자 승인 범위는 기존 서버에 전용 DB를 구성하고 수집한 원본 9건을 반영하는 것이다. 다른 프로젝트 DB 재사용·공개 DB 포트·새 유료 자원·로컬 설치/설정은 포함하지 않는다.

## 구성과 경계

| 항목 | 전용 자원 |
| --- | --- |
| DB 컨테이너 | `pocketbook-catalog-mysql` |
| 이미지 | 기존 서버 MySQL 8.4.13, `mysql@sha256:76f0358884cb92d9a086d24e5671c38048d3fef40f2588703d73eb55392d6b69` |
| 데이터 볼륨 | `pocketbook_catalog_mysql` → `/var/lib/mysql` |
| DB 네트워크 | `pocketbook_catalog_private`, internal. DB는 이 네트워크만 사용하고 호스트 포트를 열지 않음 |
| DB·앱 계정 | DB `pocketbook`, 사용자 `pocketbook_app`. 최종 권한은 해당 DB의 SELECT·INSERT·UPDATE만 |
| DB 자원 | 메모리 512MiB, swap 추가 사용 없음, CPU 0.5, InnoDB buffer pool 64MiB, 최대 연결 15, performance schema OFF |
| 비밀·관리 파일 | `/etc/pocketbook-catalog` root 0700. 비밀번호·소켓 클라이언트 설정은 root 0600 |
| 앱 설정 | `/opt/pocketbook/.env` root 0600, `DB_HOST/PORT/NAME/USER/PASSWORD`. 실제 값은 저장소·로그에 기록하지 않음 |
| DB Compose | `/etc/pocketbook-catalog/compose.json`, 앱 배포 Compose와 분리 |

앱은 기존 공개 연결용 네트워크와 전용 DB 네트워크를 함께 사용한다. 앱의 포트·기존 마운트·실행 사용자·읽기 전용 파일시스템 등은 보존한다. 앱을 전환하기 전 Compose가 해석한 DB 값 5개, 전환 후 실제 컨테이너 환경이 전용 값과 일치하는지 비밀 출력 없이 검사한다.

`/var/lib/five-sites-deploy/deploy.lock`으로 서버 변경을 직렬화한다. 다른 프로젝트 컨테이너의 ID·이미지·설정·마운트·실행 상태를 전후 대조하며 다른 DB에 SQL을 실행하지 않는다.

## 수집 원본과 임포트

원본은 `/var/lib/pocketbook/catalog-staging/20261102T045841Z`의 ko/ja/en 각 3건이다. [누락·원본 수집 조사](catalog-coverage-20261102.md)를 따른다. manifest SHA256은 `82751051a0892e728a91a331bf389192bfdd4151292c46dffea0afdba8932ccc`다.

- 새로운 빈 DB에만 기존 `backend/sql/001-catalog.sql`을 적용한다. 기록이 있으면 덮어쓰지 않고 중단한다.
- 파일별 SHA256·크기·언어·외부 카드 ID·이름을 검증한 뒤 카드·출처·가격을 한 트랜잭션으로 저장한다.
- `card_source_links.raw_payload`의 JSON 의미와 `payload_hash`를 원본과 대조한다. 언어판은 별도 레코드로 유지한다.
- 이미지 바이너리는 이번 범위에 없다. 이미지·인식 특징은 0건이며 사진 비교 준비 완료를 뜻하지 않는다.
- 가격 통계가 있더라도 해외 참고값이다. 한국어판과 일본어판에 같은 매핑이 관찰됐으며 국내판 시세로 해석하지 않는다.

## 백업과 실제 복원 검증

- 백업: `/var/backups/pocketbook-catalog`, root 0700, 덤프·해시 파일 0600.
- 전용 컨테이너 이미지 ID·소유 라벨을 확인하고 소켓 인증으로 `pocketbook` DB만 덤프한다. 계정 비밀번호는 명령 인자에 넣지 않는다.
- 단일 트랜잭션 덤프를 gzip으로 보관하고 SHA256을 기록·재검증한다. 비어 있는 신규 DB 백업과 임포트 후 백업을 분리한다.
- 실제 복원 시험은 같은 전용 DB 컨테이너 안의 새 `pocketbook_restore_<무작위>` 스키마로 수행한다. 운영 스키마에 덮어쓰지 않는다. 재덤프의 SHA256과 언어별 건수를 비교한 뒤 검증용 스키마만 제거한다.
- `pocketbook-catalog-backup.timer` → `.service`가 매일 03:25 UTC, 한국 시간 12:25에 실행한다. 서비스 메모리 상한 128MiB·CPU 25%·최대 실행 300초를 적용한다.
- 새 백업의 무결성을 확인한 뒤, 전용 이름·소유자·권한 조건을 만족하는 오래된 파일만 일 단위로 정리한다. 최소 7일 보관한다.
- 관리용 복원 검증 명령은 `/bin/bash /etc/pocketbook-catalog/backup.sh --restore-check`다. 이는 새 백업 생성과 검증용 스키마 시험이며 운영 DB 복원 명령이 아니다.

**같은 서버에 있는 논리 백업이다.** 서버·디스크 전체 손실에 대비한 외부 백업은 별도로 필요하다. 이번에 외부 저장소나 유료 자원을 만들지 않는다.

## 앱 전환·실패 복구

이미지 없는 카드도 조회하도록 검증한 앱 변경을 [운영 PR #30](https://github.com/P-GISE/pocketbook/pull/30)에 통합했다. 대상 커밋은 `6cdc68ce07bab1ac1ac16f48c80288773378f5a9`, push CI 실행은 `41395361173`이다. 실제 서버 이미지·DB·백업·공개 확인 결과는 아래 실행 결과와 10의 기록을 원본으로 한다.

전환 전 `.env`·Compose·배포 상태 원본을 root 전용 경로에 보관한다. DB 연결 실패 시 기존 앱 설정으로 복구하고, 앱 이미지 전환 실패 시 직전 이미지와 배포 상태를 복구한다. 신설 DB 볼륨이나 수집 원본은 실패 시 자동 삭제하지 않는다. 강제 종료·호스트 장애 후에는 실제 이미지·환경·배포 상태를 대조한 뒤 재개한다.

공개 API에서 카드 9건·언어별 3건·이름·세트/번호·이미지 null을 확인하고, 백업 복원 결과와 다른 컨테이너 보존을 별도로 확인해야 완료다. 자동 전체 수집·이미지 색인·실제 촬영 정확도는 이 작업의 완료 범위가 아니다.

## 실행 결과

2026-11-02 15:05:23 (한국 시간) 앱 전환을 확정했다.

- 실제 앱 revision `6cdc68ce07bab1ac1ac16f48c80288773378f5a9`, 이미지 `sha256:987e454dfeeb19ba0608d76771a71bb4fcac2ed4daee7c414b0e9f911063d06b`. CI의 같은 소스를 서버에서 별도로 빌드해 실제 이미지 검사·OCR·재시작을 통과했다. CI artifact 이미지와 바이트가 같다고 주장하지 않는다.
- DB 카드 9·언어별 3·가격 통계 행 72·이미지 0. 원본 9건의 JSON 의미·payload 해시 대조를 통과했다. 앱 계정의 최종 스키마 권한은 INSERT·SELECT·UPDATE만 확인했다.
- 임포트 후 백업을 검증 스키마에 실제 복원했고, 재덤프 SHA256 `55637b0e7e3a076f8e34b5c40fda50e2a578cf96e9f9d67ab4b13e1045a34bac`와 건수가 일치했다. 검증 스키마는 0개로 정리된 것을 확인했다.
- 일일 백업 timer active. 실제 systemd 서비스 실행도 Result=success·ExecMainStatus=0을 확인했다. 다음 예약은 2026-11-03 12:25 한국 시간이다. 확인 시점 백업 3개·총 17,272바이트.
- 공개 API 9건의 이름·언어·세트·번호·이미지 null을 원본과 대조했다. Aside 브라우저에서도 9개 이름, 이미지 없음 안내, 비교 버튼 비활성을 확인했고 status API 200·기존 /cards 화면을 확인했다. 최초 로딩 순간의 JS 예외는 미검증이며 이후 관찰 중 예외는 없었다.
- 공개 main/CatalogView JS·CSS 및 font loader 5개 파일은 실행 컨테이너의 SHA256과 일치했다. 앱·전용 DB healthy, DB 공개 포트 없음, 모든 다른 프로젝트 컨테이너의 기존 fingerprint가 유지됐다.
- 직접 적용 영수증: `/etc/pocketbook-catalog/promote-1793599453461748479/result.json`. 배포 상태의 현재 SHA/image/run을 실제와 맞추고 직전 a46/image a17a를 복구 대상으로 보존했다.

초기 백업에서는 공용 [client] 그룹의 connect-timeout 옵션이 mysqldump와 호환되지 않아 임포트 전에 중단됐다. 빈 전용 DB와 기존 앱을 확인한 뒤 [mysql] 전용 그룹으로 분리해 재개했다. 첫 앱 전환도 서버 outbound 공개 요청 403에서 자동 복구됐으며, 허용된 Windows 클라이언트에서 실제 공개 응답을 난수·SHA·이미지·시각·카드 식별자와 묶어 재검증한 뒤 확정했다. 접근 제한을 우회하지 않았다.

로컬 설치·설정, 다른 프로젝트 DB SQL, 새 유료 자원, 전체 카드·이미지 수집은 수행하지 않았다. 자동 event 배포 실행 41395610879는 실패 상태로 남아 있어 인프라 담당 채팅에 새 DB 보존 계약과 실제 이미지·영수증을 인계했다. 현재 수동 적용 성공과 자동배포 완료를 구분한다.
