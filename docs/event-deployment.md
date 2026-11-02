# 검증된 이벤트 배포

기준일: 2026-11-02. 이전 2026-10-31 후보 준비 단계를 넘어 실제 새 커밋의 자동배포와 보존 검증을 완료했다. 운영 DB·백업·복구 기준은 [운영 런북](pocketbook-catalog-operations.md), 전체 절차는 [배포 안내](deployment.md)를 따른다.

## 확인된 실행

- 운영 PR #31/`3888bab0b5e80ae11377ecb8e360733c95b890ab`의 [push CI41398436386](https://github.com/P-GISE/pocketbook/actions/runs/41398436386)와 [workflow_run41398697013](https://github.com/P-GISE/pocketbook/actions/runs/41398697013)이 성공했다.
- 인프라 실행 기록에서 실제 이미지 da47cb09·운영 SHA/run/receipt 일치와 DB·환경·두 Compose·백업·다른17 컨테이너 보존을 확인했다. 공개 카탈로그200·초기9건/언어별3·이미지0을 확인한 뒤 해당 앱의 polling timer만 비활성화했다. DB 백업 timer는 유지했다.
- event 실행의 headSha `d322098`은 main 수신기 코드다. 운영 배포 SHA는 위 upstream push CI와 receipt의 `3888bab`로 확인한다.
- 초기 수동6cdc/987e와 실패 event41395610879는 과거 증거다. 새 커밋의 성공을 같은 SHA의 수동 재시도로 대체하지 않았다.

이번 PR 문서 조정에서는 GitHub·실행 기록만 대조했으며 서버·DB 변경을 하지 않았다.

## 수신기 계약

수신기는 `.github/workflows/ci.yml`의 canonical 성공 push run, 저장소, 운영 branch, SHA를 검증한 뒤 전용 `event-deploy-pocketbook <SHA40> <run_id>`만 호출한다. `POCKETBOOK_DEPLOY_{SSH_KEY,KNOWN_HOSTS,TARGET}` 자격증명은 보호된 GitHub/서버 설정으로 관리하고 원문을 기록하지 않는다.

checkout 없이 검증된 receipt를 확인한다. exit75와 정확한 lock-timeout stderr인 경우에만 최대20분 범위로 재시도하고 job 제한은40분이다. 다른 오류·보호 정의 거절을 성공이나 lock 대기로 바꾸지 않는다.

수동 복구 workflow_dispatch는 refs/heads/main에서 정확한 운영 push run ID와 SHA를 입력받는다. 기본 GITHUB_SHA는 운영 SHA가 아니다. 운영 branch의 전체 트리를 main에 합치거나 main의 도구·설정을 운영 branch에 통째 반영하지 않는다.

## 이후 변경

앱만 `--no-deps`로 교체하고 전용 DB·volume·network·계정·백업을 보존한다. 초기 고정9건 대신 직전·직후 실제 데이터와 덤프 무결성을 비교한다. 보존 실패·보호 경로 변경·recovery marker는 원인 확인 전 우회하지 않는다. 같은 SHA의 unchanged receipt는 새 artifact 적용을 입증하지 않으므로 실제 SHA/run/image까지 확인한다.

같은 서버 논리 백업의 한계와 최초 복원 증거, 최신 직전 이미지 복구 기준은 운영 런북을 따른다. 이벤트 계약의 검증 완료가 전체 촬영·데이터·보안 감사 완료를 뜻하지 않는다.
