# 한·일·영 카드 데이터 소스 선정

초기 조사일: 2026-11-02, 한국어 이름 검색 후속: 2026-11-03 (한국 시간). TASK-019의 조사 결과이며 데이터 전체 수집·운영 연결 완료를 뜻하지 않는다.

## 채택 기준과 결정

- TCGdex REST API를 1차 메타데이터 소스로 사용한다. 기존 `backend/lib/catalog-sync.js`를 재사용한다.
- 실제 인쇄 언어 `ko`, `ja`, `en`과 화면 언어를 구분한다. 이름 번역을 한국판 인쇄 데이터로 취급하지 않는다.
- 실물과 Pokémon TCG Pocket을 구분한다. TCGdex의 `tcgp` 시리즈는 디지털 카드다.
- 이미지·시세·텍스트의 완성도를 각각 측정한다. 빈 세트, 이미지 없음, 가격 없음은 정상적인 누락 상태로 기록한다.
- 별도 공급자 간 카드를 이름이나 그림만으로 합치지 않는다. 출처 ID·언어·세트·번호·판본을 보존한다.
- 시세는 출처·통화·판본·관측 시각을 표시한다. 해외 참고 가격을 국내 한국판 시세로 표시하지 않는다.

## 제공된 8개 사이트 판정

| 대상 | 판정 | 근거·제약 |
| --- | --- | --- |
| [TCGdex](https://tcgdex.dev/) | 기본 소스 | 무료·키 없음. [FAQ](https://tcgdex.dev/faq)는 캐시 권장, 공개된 고정 수치 제한 없음. 한국판은 일부 실물 정보가 실제 존재하나 빈 세트·이미지 누락 있음 |
| [PokéWallet](https://pokewallet.io/api-docs) | 시세 보조 후보 | 키 필요. [무료 한도](https://pokewallet.io/pricing): 시간 100회·일 1,000회. 인증 응답·한국판 데이터는 미검증. [약관](https://pokewallet.io/terms-conditions)과 캐시·재배포 범위를 인증 도입 전에 재확인 |
| [MCP 소개](https://mcpservers.org/ko/servers/pokemontcgapi/mcp-server) | 선택 후보 | 공급자는 별개 서비스 `pokemontcgapi.com`. [개발원](https://github.com/pokemontcgapi/mcp-server), [범위](https://pokemontcgapi.com/coverage.json): 한국판·ko 번역 없음. [약관](https://pokemontcgapi.com/legal/terms)은 이미지 일괄 저장·미러 금지. 현재 이미지 DB 수집기로 사용하지 않는다 |
| [pokemontcg.io](https://pokemontcg.io/) | 신규 주력 제외 | 아래 문서의 폐기 전환 공지 참고 |
| [docs.pokemontcg.io](https://docs.pokemontcg.io/) | 동일 공급자 문서 | 신규 등록 중단, 기존 키는 2027-03-01까지 지원 공지. `.com` MCP 공급자와 다름 |
| [Pokellector](https://www.pokellector.com/sets) | 수동 대조 | [약관](https://www.pokellector.com/terms): API 없음, 자동 데이터 접근은 서면 허가 필요 |
| [Holofile](https://holofile.app/pokemon/japanese/sets) | 수동 대조 | [약관](https://holofile.app/terms): 카탈로그·이미지·가격 스크래핑 금지 |
| [RaenonX](https://ptcgp.raenonx.cc/ko/card) | Pocket 참고 | 디지털 게임 자료. [운영자 GitHub](https://github.com/RaenonX-PokemonTCGP). 공개 카탈로그 API·전체 재배포 허가 미확인 |

위 판정은 확인한 서비스 정책의 요약이다. TCGdex의 [데이터 저장소 MIT 라이선스](https://github.com/tcgdex/cards-database/blob/1a7eaebd567e3525447ec02b7f039809a41fc21e/LICENSE)는 원본 Pokémon 아트·상표에 대한 포괄적 권리를 뜻하지 않는다. 비공개 API 추출이나 접근 제한 우회는 수집 방법으로 채택하지 않는다.

## 실제 표본과 해석

| 공개 API | 확인한 응답 | 해석 |
| --- | --- | --- |
| [ko/SV5K-001](https://api.tcgdex.net/v2/ko/cards/SV5K-001) | 로젤리아, 이미지 없음 | 한국어 실물 메타데이터는 있으나 스캔 기준 이미지는 없음 |
| [ja/SV5K-001](https://api.tcgdex.net/v2/ja/cards/SV5K-001) | ロゼリア, 이미지 URL 있음 | 일본판과 한국판을 별도 유지 |
| [ja/PMCG1-001](https://api.tcgdex.net/v2/ja/cards/PMCG1-001) | フシギダネ, 이미지 없음 | 일본어도 모든 카드에 이미지가 있는 것은 아님 |
| [en/base1-1](https://api.tcgdex.net/v2/en/cards/base1-1) | Alakazam, 이미지 URL 있음 | 영어 표본 조회 성공 |
| [ko/sets/SM1S](https://api.tcgdex.net/v2/ko/sets/SM1S) | 세트는 있으나 카드 목록 비어 있음 | 세트 수를 지원 카드 수로 오인하지 않음 |

공급자 소개의 한국어 Coming Soon 표시와 실제 일부 응답이 다르므로 실제 응답과 측정 시점을 함께 기록한다. 몇 개 표본으로 전체 완전성을 보장하지 않는다. 가격 필드가 존재하는 것만으로 유효 시세가 있다고 판단하지 않는다.

## 실행 순서와 완료 조건

1. TASK-020: 이미지 없는 메타데이터를 목록에서 제외하지 않는다. API의 이미지 부재를 명시하고 화면에서 대체 안내·비교 불가 상태를 제공한다. 이미지 기반 인식에는 넣지 않는다. 회귀 테스트로 확인한다.
2. TASK-021: `ko/ja/en`별 세트·실물/디지털·카드·이미지·시세 누락을 소량부터 측정한다. 기존 전체 수집기는 15개 언어를 대상으로 하므로 그대로 운영 실행하지 않는다. 전체 수집은 디스크·속도·재개 정책 검토 후 진행한다.
3. TASK-022: 현재 카탈로그 DB 연결 상태·소유권·스키마·백업을 확인한 뒤 제한된 한·일·영 수집을 검증한다. 다른 프로젝트 DB를 임의 재사용하거나 초기화하지 않는다.
4. TASK-023: PokéWallet 또는 `.com`의 키·요금·저장 정책이 확인되면 필요한 시세만 연동한다. 자격 증명은 서버에서 관리하며 선택 유료 연동 없이도 기본 목록은 사용 가능해야 한다.

이번 단계는 문서 갱신과 TASK-020 코드 보완이다. API 가입·MCP 설치·대량 이미지 다운로드·DB 마이그레이션·운영 배포는 실행하지 않는다. 제품 전체의 MVP나 감정평가 정확도는 이 결정으로 확정하지 않는다.

## 후속 실행 기록

2026-11-02 사용자 후속 요청으로 TASK-021 소량 누락 조사와 TASK-022 서버 DB 점검·9개 메타데이터 원본 보관을 수행했다. [상세 보고서](catalog-coverage-20261102.md) 참조. 위의 초기 단계 미실행 기록과 구분하며, 전용 DB 미설정으로 DB 임포트·설정·배포·대량 수집은 실행하지 않았다.

후속 전용 DB 구성·백업·9건 운영 반영은 [운영 기록](pocketbook-catalog-operations.md)에 완료 증거를 남겼다. 최초 단계의 미실행 범위와 구분하며 전체 수집·이미지 확보·외부 백업은 아직 아니다.

## 한국어 기준 표본 보완 (2026-11-02)

기존에 검토한 8개 사이트 외에 포켓몬코리아 공식 상세 3건의 한국어 이름·세트·인쇄 번호와 공개 이미지를 대조해 누락 표본을 보완했다. `source_url`·해시·상세 URL과 권리 표시를 보존하며 TCGdex 메타데이터와 이미지 출처를 구분한다. 공식 사이트 전체를 자동 수집했거나 별도 재배포 허가를 취득했다는 뜻은 아니다. [실제 수집 범위·검증](ko-reference-ja-ocr-20261102.md)을 따른다.

## 2026-11-03 선택 범위 확대

초기9표본 이후 사용자의 명시 요청으로 한일영 여섯 세트 조합을 확대한다. 공식 나오하 일반판 SVAM004/023과 한국어 API의 이름/번호 오류3건을 검수했으며 [실제 반영·검증·남은 범위](catalog-expansion-20261103.md)를 따른다. API가 연동된 것과 전체 카탈로그가 수집된 것은 다르다. 공식 메타데이터는 TCGdex로 표시하지 않는다.

## 2026-11-03 API 모드 (최신)

[API 계약](live-api-mode.md)과 [운영 검증](live-api-validation-20261103.md)에 따라 전량 적재 대신 필요시 원격 조회와 최소 인식 캐시를 사용한다. 공식 보완은 검증한72상세의 발견키이며 공식 일반검색 API를 확보한 것으로 표현하지 않는다. 기존640은 승인삭제했고 주소별칭만 호환한다. source/이미지공급자·실물/Pocket·언어·판본 분리 기준은 유지한다.

## 한국어 원천 검색 후속 (2026-11-03)

2026-11-03: 포켓몬코리아는 한국어 이름·세트 코드·제품명·인쇄 번호를 필요할 때 직접 조회하는 원천이다. 공개 검색의 ID·이미지 경로와 상세의 실제 세트·인쇄 번호·분모를 확인하며 프로모와 미러를 구분한다. 기존 72개는 TCGdex 이미지 대응과 이름 검색 장애 시 제한적 대체에 쓴다. 검색 결과는 DB에 적재하지 않는다. [이름 검색 검증](korean-live-search-validation-20261103.md) (CHK-033) · [번호·세트 검색 검증](korean-number-set-validation-20261103.md) (CHK-034).

2017~2018년 SM 구판은 BS2017/18 식별자, SM 폴더·세트 대응, 파일의 세 자리 순번과 ID 접미사, 숫자 인쇄 분수가 모두 맞을 때만 파일 순번과 다른 인쇄 번호를 인정한다. 폴더의 `%2B`만 `+`로 해석한다. SM-P 프로모는 ID·파일 순번·인쇄 번호가 독립적이므로 SMP와 10자리 숫자로 구성된 ID, `SM/PROMO/SMP_ddd.png` 경로, 세 자리 번호와 `SM-P` 분모를 함께 검증한다. 검색에서는 두 유형 모두 목록과 상세의 이미지 경로도 대조한다. 다른 형식으로 일반화하지 않는다. [깊은 페이지 검증](deep-search-validation-20261103.md) (CHK-035).
