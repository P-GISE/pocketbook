# Pocketbook 배포와 운영

기준일: 2026-11-02. 운영 브랜치는 `feature/cardbook`, main은 앱 소스·가이드와 이벤트 수신기를 관리한다. main 변경만으로 운영 앱을 배포하지 않는다. DB·백업·복구의 상세 기준은 [전용 카탈로그 운영 런북](pocketbook-catalog-operations.md), 이벤트 계약은 [이벤트 배포](event-deployment.md)를 따른다.

## 확인된 운영 상태

- PR #31의 운영 커밋 `3888bab0b5e80ae11377ecb8e360733c95b890ab` → push CI `41398436386` → workflow_run `41398697013` 성공을 확인했다.
- 인프라 실행 기록의 실제 이미지 `sha256:da47cb0934a79d72fd582f18790daa618904723965c1f2d88653266b3daa08cb`와 receipt의 SHA/run이 일치했다. 직전 수동 빌드 `987e454d`는 복구 대상으로 보존했다. 같은 소스의 CI artifact와 수동 이미지가 같다고 가정하지 않는다.
- 성공 검증 후 `five-sites-deploy@pocketbook.timer`만 disabled/inactive로 전환했다. DB 일일 백업 `pocketbook-catalog-backup.timer`는 active다.
- 초기 카탈로그는 실제 TCGdex 공개 API 표본 9건·해외 가격 통계72행·이미지0건이다. 향후 데이터 증가를 허용하며 배포마다 작업 직전·직후 건수와 무결성을 비교한다.

이 상태는 해당 시점의 검증 기록이다. 이번 PR #29 정리는 GitHub·저장소·인프라 실행 기록을 확인한 것이며 서버에 재접속하거나 재배포한 작업이 아니다.

## 프로젝트 경계

| 항목 | 설정 |
| --- | --- |
| 공개 주소 | [pocketbook.pigs0516.com](https://pocketbook.pigs0516.com/) |
| 앱 위치·Compose | 기존 AWS S2 `/opt/pocketbook`, 프로젝트 `pocketbook`, 서비스 `app` |
| 앱 컨테이너·포트 | `pocketbook-app-1`, `127.0.0.1:3505` → `3000` |
| 실행 정의 | `compose.production.yaml` + `compose.image.yaml` 두 파일 |
| 설정·실제 이미지 | root 전용 `.env`의 `DEPLOY_IMAGE`, 별도 DB 연결 값 5개. 원문은 Git·로그에 출력하지 않음 |
| DB | 전용 `pocketbook-catalog-mysql`, internal network·전용 volume·최소 권한 계정. 공개 DB 포트 없음 |
| 배포 상태 | `/var/lib/five-sites-deploy/pocketbook/deployed.json` 및 검증 receipt |
| 배포 동시 실행 | 공용 `/var/lib/five-sites-deploy/deploy.lock`과 프로젝트 실행 계약 |

현재 Dockerfile은 Node24·Vue/Vite 빌드와 Express를 구성한다. `/`, `/cards`, `/catalog`는 SPA, `/api/health`는 프로세스 상태이며 DB·외부 API 성공을 대신하지 않는다. 개인 카드·사진·바인더는 origin별 `pocketbook-v1` localStorage에 있고 서버 기준 카탈로그와 별개다. 서버 DB 백업으로 개인 브라우저 컬렉션을 복구할 수 없다.

## GitHub 업데이트 후 배포

```text
feature/cardbook 새 커밋
  → push CI: 테스트·빌드·실제 이미지 검사·아티팩트 게시
  → main의 workflow_run 수신기: 정확한 운영 SHA/run 검증
  → 제한된 프로젝트 전용 서버 entrypoint
  → 검증한 이미지로 app만 교체(--no-deps)
  → receipt·health·공개 카탈로그·DB·백업·다른 컨테이너 보존 확인
```

CI 아티팩트의 `image.tar.gz`, `image.sha256`, `revision.txt`와 OCI revision을 확인한다. PR·workflow_dispatch 성공이나 수신기 main의 GITHUB_SHA를 운영 push SHA로 취급하지 않는다. 같은 SHA 재실행의 unchanged 응답도 새 이미지 배포 증거가 아니다.

보호 경로·스키마·모델·배포 정의가 바뀌면 검토를 요구하는 정책을 유지한다. guard를 약화하거나 아티팩트의 스크립트를 root로 자동 실행하지 않는다. 두 Compose로 재생성해도 기존 DB 환경·external private 네트워크를 보존하고 앱만 교체한다. 다른 프로젝트 DB나 새 볼륨으로 바꾸지 않는다.

## 보존·실패·복구

작업 직전의 앱·DB·다른 프로젝트 컨테이너, Compose·환경·백업·DB 전체 덤프/건수를 보호된 기준으로 저장한다. 전체 inspect는 비밀을 포함하므로 공개 로그에 남기지 않는다. Mounts 같은 순서 비보장 배열은 정규화해 비교하며, 실제 차이를 무시하는 대신 원인을 입증한다.

실패하면 최신 직전 정상 앱 이미지와 그 이미지에 맞는 환경·Compose·receipt를 공용 lock 아래 복구한다. DB 볼륨·신규 데이터를 지우거나 과거 초기9건으로 되돌리지 않는다. 강제 중단 시 현재 실제 이미지·상태·설정과 보호된 복구 사본을 먼저 대조한다. 과거 a46/6cdc용 복구 사본을 이후 배포에 그대로 적용하지 않는다.

이벤트 경로가 고장 나 polling 복구가 필요하면 해당 앱 timer·현재 SHA·보호 정의·동시 실행 여부를 먼저 검토한다. DB 백업 timer와 다른 프로젝트 timer는 구분하며 검증 없이 전체를 중지하지 않는다.

공개 검증이 특정 실행 경로에서 거부되면 허용된 사용자 접속 경로로 확인하고 제한을 우회하지 않는다. 프로세스 health만으로 카탈로그·브라우저 기능·외부 검색·실제 촬영 성공을 선언하지 않는다. 전체 이미지 확보·카메라 정확도·외부 백업은 남아 있다.

## 과거 기록

2026-10-25~29 초기 설치·polling 배포·수동 통합 증거는 [통합 기록](integration-20261029.md)과 [점검 현황](10_파일_점검_현황.md)에 보존한다. DB 미설정·타이머 활성 상태는 당시 기록이며 위 현재 절차를 대체하지 않는다.
