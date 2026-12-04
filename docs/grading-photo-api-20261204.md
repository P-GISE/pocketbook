# 자체 등급용 사진 준비 API

현재 구현은 **사진 준비 상태 점검**이다. 학습된 손상 모델, 손상 판정, 실제 등급 또는 자체 시세를 제공하지 않는다. 외부 AI 호출, 사진 파일 저장, 학습 데이터 수집은 하지 않는다. 요청의 사진은 메모리에서 처리하며 응답에 원본/EXIF를 포함하지 않는다.

## 인증과 경로

계정 라우터가 제공하는 `GET /auth/grading/status`, `POST /auth/grading/photo-check`를 사용한다. 세션 쿠키와 `X-Pocketbook-Account: <현재 계정 ID>`가 필요하다. POST는 허용된 Origin, `X-Pocketbook-Request: 1`, `Content-Type: application/json`도 필요하다. 인증·계정·Origin·요청 제한 검사는 JSON 파싱 전에 수행된다. 응답은 `Cache-Control: no-store`다.

GET/POST 공통 준비 상태:

```json
{
  "mode": "self-hosted-only",
  "model": { "status": "not_configured", "version": null },
  "requiredViews": ["front", "back", "front_angled", "back_angled"],
  "limits": { "maxPhotos": 4, "maxImageBytes": 2097152, "maxPixels": 20000000, "recommendedMinSide": 600 },
  "grading": { "status": "withheld", "grade": null, "reasons": ["model_not_ready"] },
  "pricing": { "status": "withheld", "amountMinor": null, "reasons": ["verified_price_data_missing"] }
}
```

## 사진 점검

```json
{ "photos": [{ "view": "front", "dataUrl": "data:image/png;base64,..." }] }
```

1~4장의 원본 JPEG/PNG/WebP data URL을 받는다. `view`는 위의 네 값 중 하나이며 같은 면을 두 번 제출할 수 없다. 추가 필드는 거부한다. 사진 한 장의 디코딩 전 바이트는 2MiB 이하, JSON 본문 전체는 12MiB 이하, 이미지 한 장은 20,000,000픽셀 이하다. 압축된 HTTP 본문과 여러 프레임 이미지는 허용하지 않는다. 선언된 MIME과 실제 이미지 형식이 일치해야 하며, 헤더 확인 뒤 전체 픽셀을 디코딩하여 잘린 파일도 거부한다.

응답은 공통 준비 상태와 다음 필드를 포함한다:

```json
{
  "status": "photos_checked",
  "checks": [{ "view": "front", "width": 600, "height": 800, "sha256": "<원본 바이트 SHA-256>", "issues": [] }],
  "missingViews": ["back", "front_angled", "back_angled"]
}
```

`low_resolution`은 짧은 변 600px 미만일 때의 권고다. `duplicate_photo`는 동일한 원본 바이트를 여러 면에 제출했을 때 해당하는 모든 사진에 붙는다. 동일 카드나 시각적으로 같은 사진을 인식한다는 의미가 아니다. 누락이 있으면 등급 보류 사유에 `missing_views`를 추가하고, 위 경고도 보류 사유에 추가한다. 네 면이 모두 적합해도 등급과 시세는 null이며 모델 준비 상태는 바뀌지 않는다. 흐림·반사·스크래치·찍힘·위조 여부는 이 API가 판정하지 않는다.

## 자원과 오류 처리

- 계정별 GET 60회/분, POST 10회/분 제한. 초과 시 429 및 `Retry-After: 60`.
- 계정 라우터 인스턴스당 파싱·디코딩 작업 한 개만 허용하며 대기열 없이 503 및 `Retry-After: 1`을 반환한다. 여러 서버 프로세스를 운영하면 프로세스마다 이 제한이 적용된다.
- 요청 수신/처리 20초, 사진 점검 10초 기한을 적용한다. 네이티브 디코더에도 남은 시간에 맞춘 초 단위 제한을 설정한다. 취소와 시간 초과 이후 네이티브 작업이 정리될 때까지 작업 자리를 유지하므로 반환은 기한보다 늦을 수 있다. 느린 본문 업로드는 기한 초과 시 연결을 종료한다.
- 연결 종료, 취소, 세션 폐기, 계정 변경 시 다음 사진 디코딩을 시작하지 않는다. 각 사진 처리 전과 결과 반환 전에 세션을 재확인한다.
- 400: 잘못된 면/필드/base64/이미지/픽셀 제한. 401: 세션 없음·폐기. 403: Origin/CSRF/Content-Type. 408: 점검 기한 초과·취소. 409: 계정 변경. 413: 본문·파일 크기 초과.

손상 모델을 연결하는 작업은 별도다. 실제 라벨 데이터, 데이터 분리 및 검증, 학습된 아티팩트와 승인 기준이 마련되기 전까지 이 준비 API의 결과로 숫자 등급이나 가격을 만들지 않는다.
