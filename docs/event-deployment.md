# Pocketbook 운영 배포

앱 운영 브랜치는 `feature/cardbook`이다. `main`에는 기본 브랜치에서 실행되는 GitHub 이벤트 수신기와 서버용 배포 도구 검토본이 있다. 서버의 기존 코드 및 사진 저장 구성은 `ef2e058`을 기준으로 합쳤다. 두 브랜치의 전체 트리를 서로 덮어쓰지 않는다.

운영 브랜치로 병합한 뒤 Pocketbook application CI가 테스트한 이미지 한 개를 게시한다. Pocketbook verified event deploy가 동일한 SHA와 실행 번호를 전용 SSH 엔트리에 전달한다. 서버는 배포 잠금을 획득하고 CI 출처·커밋 이력·보호 경로·아카이브 체크섬·이미지 라벨을 검증한다. 운영 이미지와 설정이 확인될 때만 app을 교체하고 서버 DB와 다른 프로젝트는 그대로 둔다. 사진은 개인별 전용 저장 경로에 남는다. 원본 이미지와 DB를 새로 초기화하지 않는다.

운영 반영을 확인할 때는 GitHub 두 작업의 성공, 서버 배포 영수증, 실행 중인 이미지의 revision, 공개 /api/health와 /cards를 대조한다. 보호 파일·마운트가 변경됐거나 이전 작업이 미완료이면 자동 교체하지 않는다. 서버의 이전 직접 빌드 타이머와 이벤트 배포를 동시에 활성화하지 않는다. 사진 경로와 DB 백업을 확인한 뒤에만 운영 설정을 변경한다.

The receiver fetches the canonical successful push run from .github/workflows/ci.yml, validates repository and release branch, and invokes only event-deploy-pocketbook <SHA40> <run_id> with dedicated POCKETBOOK_DEPLOY_{SSH_KEY,KNOWN_HOSTS,TARGET} secrets. The job has no checkout and verifies the returned receipt. Only exit 75 with exact lock-timeout stderr retries, bounded to 20 minutes; job timeout is 40 minutes.

Manual recovery runs from refs/heads/main with the exact release branch run ID and SHA.
Default main must receive this workflow first. A separate feature/cardbook release PR adds the same receiver tests to application CI. Manual recovery validates feature/cardbook; default GITHUB_SHA is not the release SHA. Do not merge the entire main tree into the application branch.
