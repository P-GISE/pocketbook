# 포켓몬 카탈로그: MySQL에 정보와 이미지 저장

이번 통합에서 실제 MySQL 초기화·수집은 재수행하지 않았습니다. 아래 데이터 수·이미지 검증은 원본 브랜치의 기록이며 운영 DB 상태를 의미하지 않습니다.

## 현재 범위

- TCGdex REST API → MySQL 카탈로그·MEDIUMBLOB 기준 이미지·가격 관측 기록.
- 최초 검증은 영문 Base Set(base1) 102장. 전체 수집기는 TCGdex에서 제공하는 15개 언어의 모든 세트를 대상으로 한다. 제공처에 없는 카드나 이미지를 생성하지 않으며 영문 가격을 국내 시세로 표시하지 않는다.
- 현재 검색은 로컬 Tesseract 영문 OCR로 이름 영역·하단 카드 번호를 읽고 DB 이름·번호와 대조한다. OCR 근거가 충분하면 글자 검색 결과를 사용하며 이미지로 재확인한다. 글자를 읽지 못하거나 일치 후보가 없으면 저장된 윤곽선·색상·해시로 최대 32개 이미지 후보를 추리고, 브라우저의 TensorFlow.js MobileNet v2(alpha 0.5) 특징 벡터 코사인 유사도로 최종 순위를 정한다. 이 경로의 최종 점수에는 OCR·윤곽선 점수를 섞지 않는다. 유사도는 동일 카드 확률이 아니며 결과를 직접 확인해야 한다.
- card_recognition_features에 기준 이미지 해시, Canny 비트맵과 PNG를 저장한다. 카드 바깥 사각형만 비교하지 않고 그림 영역의 윤곽을 더 크게 반영한다. 윤곽 비교는 두 이미지의 가장 가까운 선까지의 거리를 양방향으로 계산한다.
- 메인 등록의 정보 입력 단계에서 후보 확인 → 편집 사진/DB 이미지 선택 → 수동 수정 또는 DB 정보 사용이 가능하다.
- 사용자의 바인더와 보유 카드는 기존 localStorage에 저장된다. 이번 MySQL 이관 범위는 공용 카탈로그다.

## 연결 및 실행

`backend/.env`에 DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME을 설정한다. 이 파일은 비밀 설정이므로 공유하지 않는다.

```powershell
cd C:\workspace\cardbook\backend
npm install
npm run db:init
npm run sync:pokemon
npm start
```

별도 터미널에서 `front`의 `npm run serve` 실행 후 http://localhost:8080/catalog 를 연다.
카드 검색은 자체 DB를 읽으며 목록·이미지·매칭 요청 중 외부 TCGdex를 호출하지 않는다.
검색은 OCR 이름·번호로 후보를 먼저 좁히고 윤곽·색상 근거가 부족할 때 전체 이미지 특징을 비교한다. 전체 특징은 서버 메모리에 60초간 보관하며 만료 후 다음 전체 비교에서 갱신한다. 새로 수집한 카드는 OCR 후보 검색에는 즉시 반영되고, 전체 비교에는 캐시 갱신 후 반영된다. 뒤로 가기·닫기·새 비교는 이전 HTTP 요청과 서버의 OCR/SQL/비교 작업을 취소한다. 개발 프록시 취소 설정 변경을 반영하려면 실행 중인 `front`의 `npm run serve`를 재시작한다.
OCR은 npm으로 설치한 Tesseract.js와 영문 traineddata를 사용한다. 검색 중 외부 OCR/AI API나 모델 다운로드가 필요하지 않으며 촬영 사진은 로컬 백엔드에만 보낸다. 한국어·일본어 OCR은 아직 지원하지 않는다.

기존 DB에서 업그레이드할 때 `npm run db:init` 후 `npm run catalog:index`로 저장된 기준 이미지의 윤곽 특징을 생성한다. 이후 새 이미지/변경 이미지는 수집 시 자동 생성한다. `/catalog` 비교 결과의 OCR·OpenCV 비교 근거를 펼치면 입력과 DB 윤곽선을 직접 볼 수 있다.

## 동기화

### 전체 최초 수집과 중단 후 재개

```powershell
cd C:\workspace\cardbook\backend
npm run import:pokemon:all
```

- 영어·한국어·일본어·프랑스어·독일어·스페인어·이탈리아어·포르투갈어·중국어 번체/간체·태국어·인도네시아어·네덜란드어·폴란드어·러시아어의 세트 목록을 API에서 조회한다. 목록과 진행률은 `catalog_import_sets`, 실행 상태는 `catalog_import_worker`에 저장한다.
- 세트 안의 카드 정보·고화질 WebP·색상/해시 특징·OpenCV 윤곽·제공되는 가격을 카드별로 저장한다. 이미지 미제공 카드는 메타데이터만 저장하고 `missing_images`로 구분한다. 이미지가 있어야 사진 비교 대상이 된다.
- 같은 명령을 재실행하면 완료 세트는 건너뛰고 미완료 세트에서도 이미지·윤곽 색인이 저장된 카드는 다시 다운로드하지 않는다. 기존 카드 ID와 사용자 바인더 연결을 유지한다. 이 명령은 최초 대량 수집용이며, 기존 카드 변경 확인은 아래 동기화 명령을 사용한다.
- 실패 세트는 최대 세 차례 순회한다. 이후 누락은 `partial`로 남겨 재실행 시 재시도한다. 프로세스 중복 실행은 MySQL 잠금으로 차단한다.
- 여유 디스크가 4GiB 미만이면 `paused`로 중단한다. DB를 다른 드라이브에 두었더라도 코드가 위치한 드라이브의 여유 공간을 검사하므로 운영 환경에서는 DB 볼륨 감시도 별도로 설정해야 한다.
- `/catalog`에서 언어별 대상 카드 수·완료 세트·이미지 색인 수·재시도·이미지 미제공 수를 10초 간격으로 확인한다. 대상 수는 API 세트 목록의 총 카드 수 합계이며 실제 이미지 제공 수와 다르다.
- 작업 프로세스가 켜져 있어야 계속 수집된다. PC 재부팅 후에는 명령을 다시 실행한다.
- 비교는 DB 특징을 512장씩 읽어 색상 후보 128개와 OCR 후보 128개를 합친 뒤 윤곽선을 정밀 비교한다. 메모리와 윤곽 비교량을 제한하며 전체 검색 정확도를 보장하지 않는다.

### 지정 세트 정보 갱신

- `.env`: `TCG_LANGUAGE=en`, `TCG_SETS=base1`, `TCG_SYNC_LIMIT=0` (0=전체). 여러 세트는 쉼표로 구분한다.
- `npm run sync:pokemon`: 1회 실행. `npm run sync:watch`: 실행 직후 동기화하고 이후 `TCG_SYNC_HOURS`(기본24)마다 실행하는 별도 워커. 프로세스가 켜져 있어야 하며 OS 자동 시작 설정은 하지 않는다.
- 실행을 마칠 때까지 중복 워커는 DB GET_LOCK으로 차단한다.
- 동일 제공처/언어/외부 ID는 같은 내부 ID를 유지한다. 응답/이미지 해시가 달라질 때만 메타데이터/이미지·검색 특징을 교체한다.
- 이미지 내용 변경도 확인하려고 구성된 세트의 카드·이미지를 매회 가져온다. 변경분 API는 사용하지 않는다. 카드 삭제를 자동 전파하지 않는다.
- 카드별 트랜잭션으로 저장하며 실패한 카드는 기존 데이터를 유지한다. HTTP 요청은 최대3회 시도하며 sync_runs.errors에 실패 ID를 남긴다. 다음 실행에서 재시도한다.
- 가격은 provider/variant/price_type/observed_at 조합별 누적하며 갱신 시각이 같으면 덮어써 중복을 막는다. 출처별 시세에는 상태·감정 조건이 명시되지 않을 수 있다.
- 원본 API 응답은 card_source_links.raw_payload에 보존한다. 이미지 바이트는 card_images.image_data에 저장되며 file_size/content_hash로 확인할 수 있다.

## Workbench

127.0.0.1:3306으로 접속 후 SCHEMAS를 새로고침하고 cardbook을 선택한다.

```sql
SELECT id,official_name,language_code,set_code,card_number FROM cardbook.catalog_cards;
SELECT card_id,mime_type,file_size,width,height,OCTET_LENGTH(image_data) AS stored_bytes FROM cardbook.card_images;
SELECT card_id,provider,variant,price_type,currency,amount,observed_at FROM cardbook.price_quotes;
SELECT * FROM cardbook.sync_runs ORDER BY id DESC;
```

테이블 초기화 SQL: sql/001-catalog.sql. 기존 운영 요청 제한은 카탈로그에도 적용한다. 운영 인증·대용량 벡터 검색 인덱스는 이 로컬 검증 범위에 포함하지 않는다.

## 검증

## 상세 화면 가격 갱신

`GET /api/cards/catalog/:id/prices`는 연결된 외부 카드 ID로 TCGdex를 조회해 가격 관측 기록을 갱신한다. 상세 화면을 열 때와 표시 중 1분마다 확인하며, 같은 카드에 대한 60초 이내 요청은 DB 캐시를 사용한다. 새로고침 버튼은 `refresh=1`을 사용하고 최소15초 간격을 유지한다. 제공처가 갱신하지 않은 가격은 새 값으로 꾸미지 않는다. 화면에 가격 기준 시각과 최근 확인 시각을 별도로 표시하며 실패하면 기존 가격과 실패 상태를 보여준다. 시세는 해외 참고 가격으로, 국내 시세나 실시간 거래 체결 스트림을 제공하지 않는다.

등록한 카드의 `catalogId`로 조회하며 사용자 수정 이름으로 다른 카드를 추측하지 않는다. 출처·버전·가격 종류별 항목을 선택할 수 있다. DB에 연결되지 않은 직접 등록 카드와 참고 샘플에는 예시 가격을 표시하지 않는다.

각 가격 응답의 `purchaseUrl`은 API의 판매처 상품 ID로 만든다. Cardmarket은 `pricing.cardmarket.idProduct`, 버전별 대체 연결은 해당 가격·시각과 일치하는 `variants_detailed.thirdParty` ID가 하나로 확정될 때만 사용한다. 선택한 가격의 구매 버튼이 해당 판매처 상품 페이지를 새 탭으로 연다. 상품 ID가 없거나 여러 인쇄판으로 모호하면 링크를 만들지 않는다. 추세가·평균가는 판매 제안이나 결제 금액이 아니며 판매 페이지에서 매물·상태·배송비를 선택해 결제한다.

`npm test`: 가격 정규화, 이미지 특징 테스트.
`npm run test:integration`: 실제 MySQL 목록/이미지 바이트/동일 카드 매칭/잘못된 이미지 거부. 수집 데이터가 먼저 있어야 한다.
`npm run test:recognition`: 실제 DB 리자몽·거북왕·뮤츠의 OCR 기반 검색, 리자몽 이름·번호를 가린 이미지의 윤곽 대체 검색을 검사한다. 로컬에 사용자 첨부 리자몽 테스트 사진이 있으면 그것도 검사한다. 이 소수 테스트의 성공이 모든 카드/촬영 환경의 정확도를 뜻하지 않는다.

출처: https://tcgdex.dev/rest / https://tcgdex.dev/reference/card / https://tcgdex.dev/assets
TCGdex는 커뮤니티 DB이며 카드 발행사의 공식 API가 아니다. 저장소 데이터는 MIT 라이선스다. Pokémon 카드 이미지의 권리는 각 권리자에게 있으며 외부 공개 시 해당 사용 조건과 출처를 유지해야 한다.
