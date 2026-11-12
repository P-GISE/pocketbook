# Pocketbook 배포와 운영

## 2026-11-11 사진 인식 후속 배포

마지막 확인 배포는 543a2c0 / sha256:522a7753 (15:40:13 한국 시간)이다. 보정 사진에서 후보를 찾지 못하면 원본으로 재시도하고, 인식 요청에는 크기 제한 내에서 PNG를 우선 사용해 비교용 픽셀을 보존한다. 배포 영수증과 검증 범위는 [CHK-056](10_파일_점검_현황.md#chk-056) 참조.

## 2026-11-11 당시 운영 · 한국 공식 검색·사진 후보

당시 소스5bbc6bc/이미지3e8e543f이며02:45:53 한국 시간에 기존 서버 직접 빌드 이미지로 실제 배포했다. 공개 Aside의 한국어 나옹·일본어ロズレイド·영어Pineco 사진3/3 첫 수용 후보와 이름/세트 검색·WebP 기준 이미지를 확인했다.94건 실제 복원·공개API 후 최종 감사·백업SHA 재대조·서버 가이드 검사를 통과했다. 상세 근거는 [CHK-055](10_파일_점검_현황.md#chk-055)를 따른다. 실제 등록/저장·MobileNet·실휴대폰은 이번 검증이 아니고 artifact 용량/정상 자동배포 후속은 남는다.

## 2026-11-11 카드 중심 바인더 배포 이력

당시 운영은 PR #94의 소스3ebb78e9/이미지871ab5e2이며00:10:06 한국 시간에 기존 서버에서 실제 배포했다. 공개 자산 일치·health200과 Aside PC/모바일·북마크 저장/새로고침을 확인했다. 소유 시험 계정 정리·최종 백업/실제 복원·최종 감사도 통과했으며 가이드 검사 결과는 [CHK-054](10_파일_점검_현황.md#chk-054)를 따른다. push CI artifact 용량 실패는 실제 reviewed-server-image 배포와 구분한다.

## 2026-11-10 PR #92 운영 이력

PR #91과 인식 개선 PR #92를 기존 서버에 반영했다. 당시 소스65832a58/이미지58de7df5, 배포15:14:58 한국 시간이다. Aside 한일영5장 등록·저장·새로고침·소유 계정 탈퇴를 통과했다. 카탈로그 참조89건, 전용 MySQL640MiB이며 스키마·권한·다른 프로젝트 DB는 변경하지 않았다. 정확한 이미지·승인·최종 백업 상태는 [CHK-053](recognition-evidence-validation-20261110.md), 화면 통일은 [CHK-052](pr91-server-deployment-20261110.md)를 따른다. 아래 날짜별 수치·이력은 당시 기록이다. GitHub artifact 용량 오류와 정상 자동 배포 후속은 별도다.


## 2026-11-05 한국어·저화질 인식과 페이지 북마크 · 요청 범위 완료

운영 인식/북마크 PR #68/e2602ab는 eunji913 쉼표 수정 ca9를 보존했다. 최종 소스 PR은 최종 보고서 sourcePr 기록을 따른다. PR CI41981278781 통과 후 보호된 기존 배포 경로를 사용했다. 운영 코드와 가이드 main 통합은 구분한다.

기존 서버 front152/backend195·빌드1442모듈12.79초·압축/SRI·독립 검토를 통과했다. 운영 16db8e81/a1e9d1e6, CI 41986355108·event 41986703089 성공과 실제 receipt/healthy를 확인했다. 공개 저화질4장 등록·새로고침, 북마크 이동·복원·모바일 및 원래68건/개인 자료 보존의 정확한 범위와 한계는 검증 보고서를 따른다.

실제 휴대폰 촬영은 사용자 결정으로 보류하며 TASK-013·021·026 전체는 진행 중이다. 합성 표본 성공은 실물 전체 정확도의 증거가 아니다. 기존 서버에서만 작업했고 로컬 앱·의존성 설정/실행 및 다른 프로젝트 DB는 변경하지 않았다. [한국어·저화질 인식과 페이지 북마크 검증](ko-quality-bookmarks-validation-20261105.md)

이하 기존 본문은 당시 검증 이력이며 최신 운영 기준은 위 결과와 연결된 검증 보고서를 따른다.


기준일: 2026-11-05. CHK-042 카메라 모의 검증·정상 운영afe9f314/00807553 반영 완료. 운영 브랜치는 feature/cardbook이며 main은 앱 소스·가이드·이벤트 수신기를 관리한다. main 변경만으로 앱을 배포하지 않는다. 아래 CHK-040/041·PR #64는 이전 이력이다.

## 2026-11-05 카메라 예외 경로 최종 배포

TASK-033·CHK-042의 서버142개/대상14개·기존 의존성 빌드/압축·최종 CLEAR/APPROVE 및 PR #66 CI41962878572 성공 뒤 정상 운영 배포를 확인했다. 정상 운영 소스 `afe9f314333f33ca5dd3b925d4ae2438e9588960`·이미지 `sha256:00807553f21a203c7643f0a3ffb00c9d8c404d0622ace245013f01c3a4a04949`, push [41963194587](https://github.com/P-GISE/pocketbook/actions/runs/41963194587)→event [41963483478](https://github.com/P-GISE/pocketbook/actions/runs/41963483478) 성공과 실제 receipt/source/image/run 일치·healthy·OOM=false·inProgress=false를 확인했다. 공개 자산 index-CAjOK1PZ의 모의17건·개인 저장 문자열·트랙 정리/주입 제거도 확인했다. Dockerfile·모델·배포 정의·DB 스키마는 변경하지 않았다. 실제 휴대폰 촬영은 보류다. [카메라 오류·취소·재시도 검증](camera-errors-validation-20261105.md).

전용 DB 전체 테이블 해시 동일성 검사는4개 캐시 테이블의 추가로 실패했다(`wholeTableEquality:false`). Arcanine 관련22개 참조(ID663~684)가 한국 시간12:44:01~27(UTC03:44:01~27)에 추가돼 총44건이 됐으며 배포 event 시작12:44:43(UTC03:44:43) 이전 기록이다. 추가 행위자는 확인되지 않았고 이번 카메라 작업은 해당 Arcanine 조회를 하지 않았다. 따라서 전체 DB 무변경·추가0으로 기록하지 않는다. 최초22건만 같은 조건으로 대조한8개 테이블 데이터 해시·비캐시 테이블·가격0 및 다른17개 컨테이너 ID/이미지/실행 상태는 보존됐다. 추가22건은 삭제하지 않고 보존했다. 원문은 `.omo/evidence/camera-errors-20261105/append-preservation.json`이다.

## 현재 배포 경계와 후속 검증

사진·시세 변경 이전 운영은 CHK-039의57c2129/이미지6dfaabea이며 [수집 기능 검증 기록](collection-tools-validation-20261104.md)이 상세 근거다. Pocketbook 전용 MySQL에는 인식 캐시22건·가격0이 있었고 카드 검색·가격은 원천 직접 조회다. 이 값은 다음 배포에서도 고정해야 하는 초기 데이터 수가 아니며 전후 자료를 동적으로 대조한다. 한국 공식은 가격 미지원이고 영어/일본어 일부 원천의 EUR/USD는 외국 시장 참고가다.

사진 도구·시세 변경은 기존 서버190/129·빌드 검증과 보호 정의 검토를 마쳐 PR #63 운영 소스 `3595a716569fb2b5e245f905b7fed0e8814fb015`, 실제 이미지 `sha256:fa9b401263b6b865fe35311863e28416d3178ee48483867284006095404917f8`로 반영했다. push CI [41789996927](https://github.com/P-GISE/pocketbook/actions/runs/41789996927) 및 공식 재시도 [41792221172](https://github.com/P-GISE/pocketbook/actions/runs/41792221172)는 성공이다. 최초 자동 event41790300908의 Dockerfile 보호 중단 뒤 `front/scripts/compress-assets.cjs`까지 검토했고 정상 gate를 유지한 채 이미지와 receipt를 함께 승격했다. 공개 한일영3장 등록/새로고침·시세 거래처 전환/미지원 및 DB22/8개 테이블 해시/가격0·다른17개 컨테이너 보존을 확인했다. 일본어는 원본 복원·직접 검색으로 등록했다. 공개 QA 후 추가한 후보 보존 PR #64의 최신 운영은 소스 `e4bea12d57b6469357fb02f93b9e9c6894b34aa4`, 이미지 `sha256:4894737428bd90aeabf13cf7147345afaef09f7ad70448e4a29d8c3db1f3dea9`다. push [41794023550](https://github.com/P-GISE/pocketbook/actions/runs/41794023550) 및 정상 event [41794341584](https://github.com/P-GISE/pocketbook/actions/runs/41794341584)가 성공했고 실제 receipt/source/image 일치·healthy·OOM=false·inProgress=false를 확인했다. 앞선3595a716/fa9b401 승격 단계와 구분한다. 실제 source/image/run·공개 한일영 등록/시세·자료 보존 결과는 [사진 도구·시세 검증](photo-price-validation-20261104.md)를 따른다.

## 2026-11-02 운영 이력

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
