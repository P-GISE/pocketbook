# Pocketbook 배포 준비

앱 정본은 `feature/cardbook` (`bd6eb02fad055e60149369d8c53f66345a062a42`)이다. `main`은 기획 자료이며 이 변경을 main에 병합하지 않는다. 이 문서는 설치 계획이며 운영 DNS/서버/계정 연결을 수행하지 않는다.

## 실행 구조와 환경

Node 22 이미지에서 Vue CLI로 만든 정적 파일을 Express가 제공한다. `/`, `/cards`는 Vue, `/api/health`는 프로세스 상태, `/api/cards/*`는 기존 검색 API다. 프런트 Axios는 같은 origin `/api`를 사용한다. 운영은 nodemon과 Vue 개발 프록시 없이 `node bin/www`로 시작하고, 빌드된 `front/dist/index.html`이 없으면 시작에 실패한다. 알 수 없는 API/자산 요청은 JSON 404다.

- `IMAGE_TAG`: 검토된 커밋 SHA 등 고정 배포 식별자. Compose 필수값.
- `POCKETBOOK_PORT`: 충돌하지 않는 호스트 loopback 포트. 예제는 18085이며 설치 전 확인한다. Compose 필수값.
- `NODE_ENV=production`, `PORT=3000`: 이미지/Compose 내부 고정값.
- Auth/DB/API 비밀키는 없다. `VUE_APP_*`에 비밀을 넣지 않는다. 이미지 빌드 인수로 비밀을 전달하지 않는다. `.dockerignore`는 앱 빌드 입력만 허용한다.

## 데이터 보존 경계

서버 DB, 업로드 디렉터리, 계정 인증은 없다. 카드 사진과 바인더는 해당 브라우저 origin의 `localStorage` 키 `pocketbook-v1`에 저장한다. 서버 컨테이너 재시작/교체로 브라우저 저장소가 삭제되지는 않는다. 서버 volume은 필요하지 않으며 서버 백업으로 사용자 컬렉션을 복원할 수 없다. DB schema/migration/seed 절차도 없다.

브라우저 데이터 삭제, 시크릿 창 종료, 저장 공간 부족, 다른 브라우저/기기 사용은 저장 손실 또는 미표시를 일으킨다. HTTP→HTTPS, hostname 또는 포트 변경은 **다른 origin**으로 저장소가 분리된다. localhost의 컬렉션이 새 도메인으로 자동 이관되지 않는다. 설치 전 사용자가 원래 origin의 브라우저 개발자 도구에서 `localStorage.getItem('pocketbook-v1')` 값을 안전한 로컬 파일로 보관할 수 있다. 사진을 포함할 수 있으므로 로그/이슈/채팅에 붙이지 않는다. 자동 이관과 백업 UI는 이 앱에 없다. 기존 origin과 브라우저 데이터를 유지하는 것이 롤백 전제다.

## 설치 전 검토 및 설치 계획

1. Linux Docker/Compose와 지정 loopback 포트 가용성을 확인한다. 기존 운영 앱/DB/DNS는 변경하지 않는다. 현재 컨테이너가 있으면 이전 이미지 태그를 기록한다.
2. `.env.example`을 배포 디렉터리의 `.env`로 복사하고 검토한 SHA/포트를 넣는다. 필수값을 비우면 `docker compose -f compose.production.yaml config --quiet`가 실패해야 한다.
3. 승인된 호스트에서 `docker compose -f compose.production.yaml build` 후 `docker compose -f compose.production.yaml up -d --wait`를 실행한다.
4. `curl --fail http://127.0.0.1:18085/api/health`와 `/cards` HTML을 확인한다. 실제 선택 포트로 대체한다. 브라우저에서 카드 등록→새로고침→보존을 확인한다.
5. 공개 도메인/TLS/기존 reverse proxy 연결은 별도 승인 단계다. 앱은 loopback만 게시한다. 카메라와 `crypto.randomUUID`에는 localhost 또는 HTTPS 보안 컨텍스트가 필요하다. 제품 자체 로그인은 없고 기존 접근 정책은 변경하지 않는다.

## 외부 요청 및 검증 한계

이미지 검색은 서버에서 Bing으로 나가며 검색어를 전달한다. 이미지 프록시는 HTTPS `ts1..4.mm.bing.net`/`tse1..4.mm.bing.net`의 `/th`만 허용하며 사용자 정보/포트/리다이렉트를 거부한다. 임의 URL 프록시가 아니다. 사용자 사진 컬렉션은 서버에 저장하지 않는다. 공개 검색 API에는 계정별 할당량이 없으므로 공개 연결 전 예상 트래픽에 맞는 기존 ingress 제한 정책을 검토한다.

브라우저는 Google Fonts, MobileNet/jsDelivr, TensorFlow 모델 및 OpenCV 등 외부 리소스를 기능 사용 시 요청할 수 있다. 인터넷 차단 시 해당 기능은 보장되지 않는다. `/api/health`는 Bing/CDN 정상 여부를 뜻하지 않는다. 자동 테스트는 검색/이미지 응답을 합성하여 실제 외부 서비스, Auth 계정, 결제, 메일을 호출하지 않는다.

검증 명령은 `cd front && npm ci && npm run build`, `cd backend && npm ci --omit=dev && npm test`다. 테스트는 HTTP 라우팅/자산, 임의 프록시 URL 거부, 모의 Bing 이미지, 기존 컬렉션 읽기를 확인한다. 컬렉션 테스트는 합성 localStorage 어댑터이며 실제 브라우저 저장 용량/카메라 테스트가 아니다. CI는 Linux 이미지 빌드/health/재시작도 수행하며 운영에 배포하지 않는다. Windows Docker daemon이 없으면 로컬 이미지 실행을 성공으로 기록하지 않는다.

## 롤백

이전 이미지가 보존된 상태에서 `.env`의 `IMAGE_TAG`를 이전 태그로 복원하고 `docker compose -f compose.production.yaml up -d --no-build --wait`를 실행한다. `/api/health`와 기존 origin의 컬렉션을 확인한다. 서버 schema 변화는 없다. 브라우저 localStorage를 지우지 않으며 수집 데이터 손상이 의심되면 먼저 원본 백업을 보존한다. 신규 도메인에서 보이지 않는 기존 데이터는 원래 origin에서 확인한다. 사용하지 않는 이미지 정리는 안정화 후 별도 수행한다.
