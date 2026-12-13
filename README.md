# Pocketbook

좋아하는 카드를 등록하고 바인더에 배치하는 브라우저 기반 카드북입니다.

[사이트 열기](https://pocketbook.pigs0516.com/) · [배포·자동 업데이트·복구 안내](docs/deployment.md)

| 항목 | 내용 |
|---|---|
| 운영 소스 | `feature/cardbook` 브랜치 (`main`은 기획 자료) |
| 화면·서버 | Vite 프런트와 Node 24 Express, 같은 원본의 `/api` |
| AWS 실행 | `/opt/pocketbook`, 전용 Compose 프로젝트·컨테이너·네트워크, `127.0.0.1:3505` |
| 저장 방식 | 이 브라우저의 `localStorage`에 카드·사진·바인더 저장 |
| DB·계정 | MySQL 카드 카탈로그는 별도 연결 필요. 개인 바인더는 브라우저 저장, 로그인·기기 간 동기화 없음 |

사진 촬영·업로드, AI 모서리 검출과 보정, 바인더 꾸미기·페이지 넘김·카드 배치를 지원합니다. MySQL 카탈로그를 연결하면 영문 OCR·이미지 비교로 포켓몬 카드 정보를 검색하고 제공처 가격을 조회합니다. DB 설정이 없는 서버에서는 해당 API가 503을 반환하며 수동 등록·바인더 관리는 계속 사용할 수 있습니다. 카드 DB 설정과 초기화는 [카탈로그 안내](backend/CATALOG.md)를 참고하세요.

운영 브랜치의 GitHub CI가 검증한 이미지를 AWS 서버에서 받아 이 앱만 교체하는 배포 구성을 사용합니다. 자동배포 활성화와 후속 커밋 검증 상태는 배포 문서에서 확인할 수 있습니다.

브라우저 데이터 삭제나 다른 주소·기기 접속 시 기존 컬렉션이 보이지 않을 수 있습니다. 서버 재배포는 브라우저 저장소를 지우지 않지만, 서버 백업으로 컬렉션을 복원할 수는 없습니다.

## 소스와 로컬 검증

- `front/`: Vue 화면, 카드와 바인더의 브라우저 저장 처리
- `backend/`: Express 정적 파일 제공과 검색 API
- `Dockerfile`, `compose.production.yaml`: 운영 이미지와 프로젝트 실행 경계
- `.github/workflows/ci.yml`: 빌드·HTTP·컨테이너 재시작 검사 및 이미지 게시

```sh
cd front
npm ci
npm run build
cd ../backend
npm ci --omit=dev
npm test
```

운영 설치·설정·복구는 [배포 문서](docs/deployment.md)를 따른다. 이 저장소의 운영 변경은 `feature/cardbook` 대상으로 검토한다.

## 일반 포토카드 자동 검색

일반 포토카드 편집 완료 후 Lens + Claude로 정보를 자동 입력하는 기능과 팀원용 키 입력 위치는 [설정 안내](docs/photocard-search-setup.md)를 참고하세요. 실제 API 키는 저장소에 포함하지 않습니다.
