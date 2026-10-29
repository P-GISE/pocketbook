# Pocketbook 배포와 운영

공개 주소는 [pocketbook.pigs0516.com](https://pocketbook.pigs0516.com/)이다. 운영 브랜치는 `feature/cardbook`이며 `main`은 기획 자료다. 운영 변경 PR과 배포 검증은 `feature/cardbook`을 대상으로 한다.

## 현재 상태

### 2026-10-29 카드 기능 통합

카드 촬영·업로드, ONNX 모서리 검출·보정, 바인더 꾸미기·페이지 넘김과 MySQL 카탈로그를 기존 Vite/Express 구조에 통합한다. 공개 사이트의 실제 적용 여부는 운영 SHA와 공개 자산을 확인해야 한다.

MySQL은 기존 운영 구성에 포함되어 있지 않다. 카드 DB를 운영하려면 접근 가능한 MySQL 서버, 전용 계정, `backend/sql` 초기화와 기준 카드 데이터 준비가 필요하다. 로컬 PC의 MySQL과 카드 데이터는 Git push로 서버에 복사되지 않는다. 검토된 DB 연결 값은 기존 root 전용 `/opt/pocketbook/.env`의 `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`로 설정한다. 이 값을 채팅이나 Git에 출력하지 않는다. 연결 설정이 없으면 카탈로그 API는 503을 반환하며 수동 등록과 브라우저 바인더는 사용할 수 있다.

이번 통합에는 모델, SQL, 스크립트, Docker 빌드 컨텍스트와 Compose 변경이 있으므로 아래의 기존 보호 정의 검토 대상이다. CI 성공만으로 자동배포가 완료된 것으로 취급하지 않는다. 서버 관리 권한으로 신뢰 정의와 DB 설정을 검토하고 기존 배포 절차에 따라 적용해야 한다. 자동배포 보호 규칙은 변경하거나 우회하지 않는다.

2026-10-25 기준 앱 설치·Cloudflare 전용 주소 연결·자동배포 타이머 활성화를 확인했다. 공개 `/api/health`와 `/cards`는 HTTPS 200이다. 최초 운영 배포 기준은 [`78595ae`](https://github.com/P-GISE/pocketbook/commit/78595ae559af5a6ed77d93abcaf86987c8b0881c)이며, 이후 실제 버전은 서버의 `deployed.json`과 컨테이너 이미지로 확인한다.

HTTP 접속은 같은 호스트·경로·쿼리를 보존해 HTTPS로 301 전환한다. 후속 GitHub 커밋의 자동 반영은 이 문서 작성 시점에 별도 검증 중이다. 타이머 활성화만으로 자동배포 전체 경로를 검증했다고 기록하지 않는다.

## 프로젝트 경계

| 항목 | 설정 |
|---|---|
| 소스·운영 브랜치 | `P-GISE/pocketbook`, `feature/cardbook` |
| 실행 위치 | 기존 AWS S2의 `/opt/pocketbook` |
| Compose 프로젝트·서비스 | `pocketbook` / `app` |
| 컨테이너 | `pocketbook-app-1` |
| 포트·상태 검사 | `127.0.0.1:3505` → 컨테이너 `3000`, `/api/health` |
| Cloudflare | `pocketbook.pigs0516.com` → 기존 `factlens-ai` 터널 → `http://127.0.0.1:3505` |
| 네트워크·저장 | 프로젝트 전용 `pocketbook` bridge, 서버 DB·영속 볼륨 없음 |
| 설정 | `/opt/pocketbook/.env`, `compose.production.yaml`, `compose.image.yaml` |
| 배포 상태 | `/var/lib/five-sites-deploy/pocketbook/deployed.json` |
| 배포 설정·타이머 | `/etc/five-sites-deploy/pocketbook.json`, `five-sites-deploy@pocketbook.timer` |

`POCKETBOOK_PORT=3505`, `IMAGE_TAG=<최초 검토 SHA>`, `DEPLOY_IMAGE=sha256:<검증한 이미지 ID>`를 root 전용 `.env`에서 관리한다. 실제 실행 이미지는 `compose.image.yaml`의 `DEPLOY_IMAGE`가 결정한다. 자동 업데이트는 `IMAGE_TAG` 대신 `DEPLOY_IMAGE`와 배포 상태의 SHA를 갱신한다. 세 설정 파일은 root:root 0600이며 운영 `.env`를 Git에 올리지 않는다. 인증·DB·API 비밀키는 필요하지 않고 `VUE_APP_*`에 비밀을 넣지 않는다.

Node 22 이미지가 Vue 빌드 결과와 Express를 함께 실행한다. `/`, `/cards`는 Vue, `/api/health`는 프로세스 상태, `/api/cards/*`는 검색 API다. 프런트는 같은 원본의 `/api`를 호출한다. 빌드된 화면이 없으면 서버 시작에 실패하며 알 수 없는 API/자산 요청은 404다.

프로젝트별 실행·네트워크는 분리되지만 AWS 서버, Docker daemon, Cloudflare 터널 프로세스는 다른 서비스와 공유한다. 신규 유료 서버나 DB는 만들지 않았다.

## 카드 데이터 보존

카드·사진·바인더는 해당 브라우저 origin의 `localStorage` 키 `pocketbook-v1`에 저장한다. 컨테이너 재배포로 이 저장소가 지워지지는 않는다. 서버 DB·업로드 저장소·계정 인증·기기 간 동기화·DB migration/seed는 없다. 서버 백업으로 사용자 컬렉션을 복원할 수 없다.

브라우저 데이터 삭제·시크릿 창 종료·저장 공간 부족·다른 브라우저/기기 사용은 저장 손실 또는 미표시를 일으킬 수 있다. HTTP/HTTPS·호스트명·포트가 바뀌면 다른 origin이므로 localhost나 이전 주소의 컬렉션은 새 주소에 자동 이관되지 않는다. 데이터가 안 보이면 기존 origin에서 먼저 확인하고 원본 브라우저 저장소를 보존한다. 자동 이관과 백업 UI는 없다. 사진과 컬렉션 원문을 로그·이슈·채팅에 출력하지 않는다.

## GitHub 업데이트가 반영되는 흐름

```text
feature/cardbook에 변경 병합
  → GitHub CI: Vue 빌드·API 테스트·Docker HTTP/재시작 검사
  → five-sites-app-<SHA> 이미지 아티팩트 게시
  → AWS 타이머가 성공한 동일 커밋을 확인
  → app 서비스만 교체하고 health·다른 컨테이너 보존 검사
  → 실패하면 이전 이미지 복구
```

[ci.yml](../.github/workflows/ci.yml)은 검사한 이미지 자체를 SHA 태그와 OCI revision으로 게시한다. 아티팩트에는 `image.tar.gz`, `image.sha256`, `revision.txt`를 담고 14일 보관한다. PR·수동 실행의 성공이나 `main` 변경은 운영 배포 대상이 아니다.

서버의 root 소유 `/usr/local/lib/five-sites-deploy/poll.py`가 기존 Ubuntu GitHub 인증으로 저장소·브랜치·push 이벤트·워크플로·현재 SHA·CI 성공을 확인한다. ZIP digest·이미지 체크섬·SHA 태그·OCI revision을 검사하고 불변 이미지 ID로 실행한다. 배포 직전 HEAD가 바뀌면 중단한다.

타이머는 부팅 약 3분 뒤부터 약 2분 간격에 최대 30초 지연을 더해 확인한다. CI와 다운로드·교체 시간도 필요하다. AWS 서버 전체 재부팅 없이 `app`만 `up -d --no-deps --no-build --pull never`로 교체하므로 짧은 서비스 중단은 생길 수 있다. Tailscale과 외부에서 들어오는 배포 SSH는 필요하지 않다.

일반 앱·문서 변경은 CI 통과 후 자동 적용 대상이다. `.github/`, `deploy/`, `scripts/`, DB·migration·schema·model·entity 경로, SQL, Dockerfile·`.dockerignore`, 이름에 `compose`가 포함된 파일 등 보호 정의가 바뀌면 운영 검토를 요구하고 멈춘다. 검토 후 서버의 신뢰된 정의와 실행 이미지·배포 기준을 함께 갱신한다. 배포 아티팩트의 스크립트를 root 권한으로 자동 실행하지 않는다.

## 최초 설치와 상태 확인

검토된 최초 설치 번들은 기존 경로·동일 프로젝트 자원·점유 포트가 있으면 중단한다. 성공한 운영 브랜치 CI 이미지와 Compose의 Git blob을 대조하고 앱 health와 다른 컨테이너의 ID·시작 시각·재시작 횟수·마운트 보존을 확인한다. 타이머는 앱 검증 후 별도로 활성화한다.

아래는 운영 담당자의 확인 명령이다. 사용자가 직접 서버 명령을 실행할 필요는 없다.

```sh
sudo systemctl is-enabled five-sites-deploy@pocketbook.timer
sudo systemctl is-active five-sites-deploy@pocketbook.timer
sudo systemctl status five-sites-deploy@pocketbook.service --no-pager
sudo cat /var/lib/five-sites-deploy/pocketbook/deployed.json
sudo docker inspect pocketbook-app-1 --format '{{.Image}} {{.State.Health.Status}}'
curl --fail http://127.0.0.1:3505/api/health
curl --fail https://pocketbook.pigs0516.com/api/health
curl --fail https://pocketbook.pigs0516.com/cards
```

후속 커밋의 CI 성공 → 서버 상태 SHA/이미지 변경 → 공개 `/cards` → 기존 컬렉션 보존 → 다른 서비스 보존까지 확인해야 자동배포 전체 경로가 검증된다. 합성 카드 등록·새로고침·바인더 배치 확인은 health 검사와 별도다. 컨테이너 전체 inspect나 `.env` 원문을 공개 로그에 남기지 않는다.

## 실패와 롤백

검증 실패·CI 대기·보호 정의 변경은 실행 앱을 바꾸지 않는다. 앱 교체 직전 `in-progress`와 `previous-environment`를 비공개 상태 디렉터리에 남긴다. health 또는 다른 컨테이너 보존 검사에 실패하면 이전 환경 파일·이미지·배포 상태를 복원하고 `in-progress`를 남겨 자동 재시도를 차단한다. 강제 종료 후에도 표식이 남으면 운영 복구를 요구한다.

수동 복구는 해당 타이머부터 중지한다.

```sh
sudo systemctl stop five-sites-deploy@pocketbook.timer
```

진행 중인 배포 서비스와 `in-progress`의 이전 SHA/이미지, `deployed.json`, `.env`, 실제 컨테이너를 대조한다. 이전 이미지와 일치하는 `previous-environment`를 root 0600으로 복원한 뒤 두 Compose 파일을 사용해 `app`만 교체한다. 이전 버전 health·공개 화면·같은 origin의 컬렉션·다른 컨테이너 보존을 확인하고 배포 상태를 실제 SHA/이미지와 맞춘 뒤 실패 표식을 처리한다. 검증 전 표식을 지우거나 새 커밋으로 기준을 강제 갱신하지 않는다.

브라우저 localStorage를 삭제하지 않는다. 도메인 연결을 되돌릴 때는 `pocketbook.pigs0516.com`의 DNS·터널 경로와 해당 호스트 규칙만 대상으로 하고 공유 터널 자체는 유지한다. 이전 이미지는 복구가 끝날 때까지 보존한다.

## 외부 기능과 검증 한계

이미지 검색은 Bing에 검색어를 전달한다. 이미지 프록시는 HTTPS Bing 이미지 호스트의 `/th`만 허용하고 사용자 정보·별도 포트·리다이렉트를 거부한다. Google Fonts·MobileNet/jsDelivr·TensorFlow·OpenCV 등 외부 리소스도 기능 사용 시 필요할 수 있다. `/api/health`는 이런 외부 서비스의 정상 여부를 보장하지 않는다.

자동 테스트는 합성 검색·이미지 응답과 localStorage 어댑터를 사용한다. 실제 카메라·기기별 저장 용량·Bing 응답·모든 브라우저 기능은 별도 검증 대상이다. 카메라와 `crypto.randomUUID`에는 localhost 또는 HTTPS 보안 컨텍스트가 필요하다. 시세는 예시 데이터다.
