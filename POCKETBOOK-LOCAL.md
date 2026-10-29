# Pocketbook 로컬 실행

Node.js 22 이상을 사용합니다. 기존 프로젝트와 동일한 Vue 3 Options API + Vue Router + Axios, Express 구조로 옮겼습니다. Sites 로그인이나 별도의 Pocketbook 서버는 필요하지 않습니다.

## 실행

터미널 1:

```powershell
cd C:\workspace\cardbook\backend
npm run start
```

터미널 2:

```powershell
cd C:\workspace\cardbook\front
npm run serve
```

브라우저에서 http://localhost:8080/ 또는 http://localhost:8080/cards 에 접속합니다.

- 프론트: 8080
- 백엔드: 3000 (`PORT` 환경 변수로 변경했다면 `front/vite.config.mjs` 프록시도 일치시켜야 합니다.)
- `/api` 요청은 Vite 개발 서버가 Express로 프록시합니다.
- 카드 바인더만 남기고 기존 운세·이미지 생성·얼굴 분석 예제는 제거했습니다.
- 카드 등록·바인더·웹 이미지 검색은 OpenAI API를 호출하지 않으며, 실행에 `OPENAI_API_KEY`가 필요하지 않습니다.
- 다른 PC에서 시작할 때는 `front`, `backend` 폴더에서 각각 `npm install`이 필요합니다. `nodemon`은 백엔드 개발 의존성으로 설치됩니다.
- `npm start`는 Node로 실행합니다. 파일 변경 시 자동 재시작하려면 `npm run dev`를 사용합니다. 운영 설치는 `docs/deployment.md`를 참고하세요.
- 프론트는 Vite로 실행하며, 빌드 전에 고정된 OpenCV와 로컬 ONNX 런타임을 준비합니다.

## 파일 구성

- `front/src/views/PocketbookView.vue`: 카드 서랍, 바인더, 드래그 배치·꺼내기, 카드 삭제, 거래처 링크
- `front/src/components/pocketbook/BinderEditor.vue`: 표지 색상·사진·패턴·글꼴·스티커 꾸미기
- `front/src/components/pocketbook/CardRegistration.vue`: 업로드, 카메라, 영역 선택, 검색 이미지 선택·등록
- `front/src/lib/pocketbook.js`: 저장 데이터, 샘플 카드, 테마, 검색어 분류
- `front/src/lib/cardVision.js`: TensorFlow 이미지 비교, OpenCV 기울기 보정
- `front/src/assets/pocketbook/`: 화면 스타일
- `front/public/cards/reference.png`: 샘플 이미지
- `backend/routes/cards.js`: `GET /api/cards/search`, `GET /api/cards/image`
- `backend/lib/card-search.js`: 웹 이미지 검색 결과 처리

## 저장과 기능 범위

카드와 바인더는 현재 브라우저의 localStorage(`pocketbook-v1`)에 저장됩니다. 호스팅 주소와 localhost는 서로 다른 저장소이므로, 호스팅 데모에서 등록했던 데이터가 localhost로 자동 이동하지 않습니다. 같은 localhost의 이전 저장 형식은 읽을 수 있습니다. 브라우저 데이터 삭제·다른 브라우저 사용 시 공유되지 않습니다.

TensorFlow 코드는 기존 npm 의존성을 재사용합니다. MobileNet 모델과 OpenCV 도구는 첫 사용 시 인터넷에서 내려받습니다. 웹 검색은 백엔드의 외부 인터넷 연결이 필요하며, 검색 제공자의 응답 형식에 영향을 받습니다. 검색 이미지는 미리보기 해상도입니다.

AI 이미지 복원과 실시간 거래 시세 수집은 아직 연결하지 않았습니다. 현재 보정은 OpenCV 테두리·원근 보정이며, TensorFlow 비교는 일반 이미지 특징의 유사도입니다.


## 카탈로그와 카드 스캔

`/catalog`에서 로컬 카드 카탈로그를 확인합니다. DB 연동은 선택 사항이며 연결 실패 시 카탈로그 API는 503을 반환합니다. `/api/health`와 수동 카드 등록·기존 바인더는 DB 없이 사용할 수 있습니다. 기존 브라우저 저장 카드와 배치는 유지됩니다.

MySQL 초기화와 TCGdex 수집은 `backend/CATALOG.md`를 참고하세요. DB는 이 통합으로 생성되거나 운영 환경에 연결되지 않습니다. 카탈로그 주소를 변경하려면 프런트 빌드 환경 변수 `VITE_CARD_CATALOG_URL`을 사용합니다.

검증: `front`에서 `npm test`, `npm run build`, 이후 `backend`에서 `npm test`를 실행합니다. 실제 카메라·MySQL 연동 검증은 별도로 필요합니다.
