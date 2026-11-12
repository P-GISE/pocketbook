# Pocketbook 전체 카탈로그 수집과 인식 색인

`collect-inventory.py`는 TCGdex 영·일 카드 목록과 포켓몬코리아 공식 목록을 별도 SQLite에 저장한다. 공급자 ID와 목록 번호를 보존하고, 공식 상세에서 확인하지 못한 인쇄 번호는 비워 둔다. 한국 목록은 마지막 응답까지 순회하며 페이지별로 재개 지점을 기록한다.

`build-image-index.cjs`는 기존 Pocketbook 런타임 이미지에서 목록의 기준 이미지를 읽어 색상·해시·윤곽 특징을 별도 SQLite에 저장한다. 한국어는 공식 상세에서 검증한 이미지와 인쇄 번호를 사용한다. 이미지 원본은 저장하지 않으며, 이미지가 없거나 다운로드·검증에 실패한 행은 완료 건수에서 제외한다. 동일 공급자 ID, URL, 특징 버전의 성공 기록은 재사용한다.

운영 서버의 수집 결과는 /var/lib/pocketbook-catalog-inventory/listings.sqlite3에, 인식 특징과 실패 기록은 /var/lib/pocketbook-catalog-inventory/index/index.sqlite3에 있다. 이 DB는 운영 MySQL과 분리돼 있다. 전체 도감 범위를 확인하려면 공급자 목록의 누락과 이미지·인쇄 번호 검증 결과를 언어별로 집계해야 한다.

## 도감 파트너 데이터 대조

`preview-dogam-import.py`는 운영사가 제공한 파일을 아래 필드로 정규화한 뒤 기존 카탈로그와 읽기 전용으로 대조한다. 이 입력 형식은 Pocketbook 내부 계약이며 도감의 실제 내보내기 형식은 샘플을 받은 뒤 매핑한다.

- 필드 이름은 id, language, set_code, printed_number, printed_total, name, variant다. printed_number와 printed_total은 인쇄 번호의 분자와 분모다.
- kr/jp/en은 ko/ja/en으로 정규화한다. 인쇄 번호·세트·이름이 모두 맞아도 현재 카탈로그에 홀로 버전의 근거가 부족하면 review_variant로 남긴다.
- 가격은 카드 메타데이터와 별도로 연동한다. 운영사에 체결가·매물가·상태/그레이딩·시각·출처 필드 제공, 저장/표시 권한, 갱신 방식과 비용을 확인한다.
- 파트너 키 또는 샘플 파일을 받은 후 실제 스키마와 언어별 범위를 확인한다.
