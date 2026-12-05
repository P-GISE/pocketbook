# 등급·시세 보정용 실제 데이터 확보 조사 — 2026-12-04

## 이번에 확보한 자료와 판정

공개 자료의 다운로드 가능 여부와 보정에 사용할 정답 여부를 분리했다. 외부 AI 추론, 생성 라벨, 계정·다운로드 제한 우회는 사용하지 않았다. 기존 CardTrack 102행은 이번 신규 확보 수에 포함하지 않았다.

| 1차 출처 | 확인된 권리·필드 | 실제 확보 및 판정 |
|---|---|---|
| [Kanchana1990 / E-commerce Pokémon Card Pricing Data](https://www.kaggle.com/datasets/kanchana1990/e-commerce-pokmon-card-pricing-data) | 게시자 CC BY 4.0. 542건으로 표시되는 판매 목록, 32열. 원통화 가격, 언어, 파싱한 세트·번호, 상태, 감정회사·숫자등급, 판매 경과일 포함 | 공개 표에서 선택한 **12개 관찰값**과 출처·라이선스·변환 기록 확보. 정식 전체 CSV 다운로드는 하지 않았다. 공개 selected-columns 다운로드 버튼은 파일을 생성했지만 118행 모두 빈값이라 사용 불가. PB 검증 거래·등급 정답으로는 **0건** |
| [pacoalberola / Poke-Grader-Dataset-Images-PSA](https://huggingface.co/datasets/pacoalberola/Poke-Grader-Dataset-Images-PSA/tree/main) | 3,156장이라는 커밋 설명, images와 grades.csv. 저장소 루트에 README/LICENSE가 없고 데이터 카드에도 권리 표시 없음 | 사진·라벨의 학습 허가 미확인. 다운로드·학습 제외. PSA 등급을 PB로 매핑하지 않음 |
| [samsilverman / PSA-Baseball-Grades](https://github.com/samsilverman/PSA-Baseball-Grades) | 11,500장이라는 저자 설명. LICENSE 없음. 저자가 중복, 오라벨, 무관 이미지, 사진 안 PSA 등급표·케이스를 알려진 문제로 명시 | 데이터 권리·사진 권리 미확인, 학습 제외. 공개 코드 존재가 사진 학습·재배포 허가가 되지 않음 |
| [TCGapi / tcg-price-history](https://huggingface.co/datasets/TCGapi/tcg-price-history) | MIT 표시와 별도 API 약관 링크. 실제 공개 뷰어는 `example-*` ID의 5행, 단일 날짜·시장가·30일 평균 | 실제 개별 체결·PB등급 정답으로 취급하지 않음. 다운로드·학습 제외 |
| [zeynepcahan / pokemon-pricecharting](https://www.kaggle.com/datasets/zeynepcahan/pokemon-pricecharting) | Apache 2.0 표시. Date_time, used_price, graded_price, prod_name, set_name, artist, 인기 여부 등 8열 | 월별 가격 집계이며 정확 감정등급·통화·체결ID·결제증빙 없음. 정상 파일 다운로드는 로그인 화면을 열었고 진행하지 않음 |

## 신규 가격 관찰 자료의 한계

Kanchana1990의 게시자는 판매 사이트·판매자·상품ID·사진CDN URL을 공개 전에 제거했다고 명시한다. 따라서 판매 주장 자체를 원거래와 대조하거나 재등록·취소·환불을 검증할 수 없다. 파싱한 세트는 Unknown이 많고, 공개 표에 `CGC 9.5`라는 제목이 있어도 numeric_grade가 비어 있는 관찰값이 있다. 제목으로 숫자를 채우거나 결제 증빙을 만들어 넣지 않았다. 원통화를 유지하고 게시자의 환산 USD를 PB 가격 학습에 쓰지 않았다.

라이선스는 게시자의 데이터셋 허가 표시이며 원판매자 사진·플랫폼 권리의 독립적인 확인은 아니다. 이번에 사진을 받거나 재배포하지 않았다. 12개 값은 공개 표에서 읽어 수작업으로 선택·정규화한 연구 관찰값이며 전체 CSV나 독립 거래 검증 자료가 아니다. 상품명도 직접 관찰한 카드 이름으로 축약했다. 원판매ID 대신 넣은 previewRowOrdinal은 표 위치일 뿐 거래ID가 아니다.

실제 확보 파일은 `.omo/operations/card-grade-price-data-20261204/`에 보관하며 Git에 데이터·브라우저 계정 정보를 포함하지 않는다.

- `public-preview-observations.json`: 12개 관찰값, 출처·CC BY 4.0 귀속·변환 명시. transactionVerified=false, physicalCardVerified=false, pbGrade=null, calibrationReady=false.
- `browser-evidence/`: 공개 데이터 카드·프로비넌스·표 스냅숏.
- `empty-public-export.csv`: 2,063바이트, 16열·118빈행, SHA256 `45456e3b40e3d3ef933574c181ea437298b42486d04889735fa3f561577c1ef4`.
- `audit.py` / `audit.json`: CSV 파싱, 빈값·고유 관찰 위치·비검증 상태 검사와 모든 근거 파일 해시. 실제 검사 통과. 관찰 JSON 해시는 audit.json 참조.

귀속: Kanchana1990, *E-commerce Pokémon Card Pricing Data*, Kaggle, 2026-12-04 열람, CC BY 4.0 표시; 공개 표의 일부 값만 수작업으로 선택·정규화. 원저자의 보증·후원을 뜻하지 않는다.

## 실제 보정으로 연결할 데이터 요건

사진 등급 모델과 가격 모델에는 서로 다른 정답이 필요하다. 손상 위치 라벨이나 판매자의 Near Mint 문구만으로 카드 전체 PB 등급을 검증할 수 없다. 또 자체 AI가 만든 등급으로 자체 AI 정확도를 평가하지 않는다.

1. 사진 데이터 제공자: 사진 학습·파생 가중치·상업 서비스 추론 허용 범위, 원촬영자 권리, 제공·철회 조건을 확인한 동의 또는 계약이 필요하다. 실제 카드의 익명 physicalCardId, 앞뒤·양면 사광 4장, 촬영 원본 해시, 동일 카드·증강본 그룹, 독립 물리 상태 측정 또는 검증 가능한 기존 감정 기록이 필요하다. PB 등급을 검증하려면 버전 고정한 PB 규칙과 독립 정답이 필요하며 PSA→PB 자동 변환으로 대체할 수 없다. 제품에서 AI가 판정하는 것과 학습·평가 정답을 확보하는 것은 별개다.
2. 가격 제공자: 모델 학습·저장·파생 통계 표시가 허용된 개별 체결 데이터 계약 또는 동의가 필요하다. 상품·printing·언어·variant, 원통화 정수 최소단위 금액, 거래ID, 실제 체결시각, 독립 카드 상태 근거, 결제완료·환불·묶음 여부, 중복방지 가능한 익명 물리카드ID/거래 증빙 해시가 필요하다. 판매글 가격·낙찰 표시만으로 결제완료를 확정하지 않는다.
3. 수집된 진짜 데이터로 기존 `calibrate-card-grading.cjs` 입력을 만들 때 모델/규칙 버전·권리 근거를 고정한다. 사진은 물리카드 단위 분리, 가격은 시간 순서 분리하고 통화마다 따로 실행한다. 각 상품·등급별 최소 5건은 기존 연구용 계산 하한일 뿐 운영 신뢰도를 보장하는 수량이 아니다. 보정 전후 성능과 등급을 무시한 가격 기준선을 비교한다.

이번 조사로 **신뢰 가능한 PB 물리 등급·실거래 보정 정답을 확보했다고 주장하지 않는다**. 자체 손상 학습은 별도 두 번째 데이터셋 실험에서 진행한다. 운영 등급·가격 가중치를 이 관찰 자료로 변경하지 않았다.

## 후속 학술 보관소·논문 공식 출처 확인

2026-12-04 추가 1라운드에서 기존 5개 후보와 별개로 아래 3개 1차 출처를 확인했다. 관련 논문이 공개 라이선스여도 실험 사진 데이터까지 같은 허가라고 간주하지 않았다.

| 새 1차 출처 | 직접 확인한 내용 | 데이터 사용 판정 |
|---|---|---|
| [LJMU Research Online: Automated corner grading of trading cards](https://researchonline.ljmu.ac.uk/id/eprint/25294/) / [DOI](https://doi.org/10.1016/j.compind.2024.104187) | 대학 공식 보관소에 CC Attribution 논문 PDF 제공. 실제 14쪽 PDF를 정상 GET 다운로드·추출. **13쪽 Data availability에서 저자에게 데이터 공유 권한이 없다고 명시** | 논문은 읽을 수 있지만 원본 카드 사진·정답 데이터는 공개 학습용 확보 불가. 사진 추출·원데이터 사용 안 함 |
| [Research Square: TCG-AI](https://www.researchsquare.com/article/rs-8098898/v1) / [DOI](https://doi.org/10.21203/rs.3.rs-8098898/v1) | CC BY 4.0 표시된 공개 preprint, peer review 전. 실제 28쪽 PDF를 정상 다운로드·추출. **27쪽 Data Availability는 카드 이미지·상업 감정 참조의 저작권/라이선스 때문에 공개 저장소 제공 불가이며 저자에게 합리적 요청 가능하다고 설명** | 논문 라이선스는 카드 사진 데이터셋 학습 허가의 대체가 아님. 데이터는 직접 확보하지 않음. 저자 연락은 사용자 승인 없이 보내지 않음. 실제 제공 가능성과 상업 학습 범위는 별도 계약·허가가 필요 |
| [Zenodo: David López, Pokemon dataset](https://zenodo.org/records/4661775) | DOI 10.5281/zenodo.4661775, CC BY 4.0, pokemon.csv 298.2 kB. 공식 설명은 Pokédex에서 추출한 종 정보 | 카드 손상 사진·물리 상태·severity·실제 가격 데이터가 아니므로 다운로드·학습 제외 |

학술 후보에서도 이번 확인 범위 내 **학습 허가가 명확하고 독립 severity/정상 표면 정답이 있는 카드 사진 데이터는 새로 확보하지 못했다**. 이 결론은 모든 공개 보관소에 데이터가 없다는 주장이 아니라 위 세 출처의 확인 결과다. 산업 금속·전자 부품 표면 데이터(NEU/Kolektor/MVTec)를 카드 정답으로 바꿔 보고하지 않았다.

논문 다운로드와 원문 확인 근거는 `.omo/operations/card-grade-price-data-20261204/academic-evidence/`에 보관했다. 논문은 알고리즘·데이터 접근성 조사 자료이며 이번 모델 학습 입력이 아니다.

- LJMU PDF: 2,451,349 bytes, SHA256 `8b0acd14dd45497680af2230b866ea1127fcc363e692ef5dabe49defb0622d78`.
- Research Square PDF: 1,063,535 bytes, SHA256 `eb7c998429e5b337300009264c193b0a3d84acad5373fc5d75c5cfb61af3aa5c`.
- `academic-audit.json`: 다운로드 크기·해시·Data Availability 페이지 확인. Python 절대 경로 `C:/Users/HP/.local/share/insane-search/venv/Scripts/python.exe`의 기존 pypdf를 사용했고 새 패키지를 설치하지 않았다.
