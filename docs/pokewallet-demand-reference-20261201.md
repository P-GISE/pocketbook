# 카드별 무료 API 참고가 갱신 — 2026-12-01

런타임 변경 커밋은 `3d0777bcda96158ff432f8633644fc30c1abcf7f`이다. 운영 배포 및 운영 브라우저 결과는 아래 실행 기록으로 확인한다.

## 동작 및 범위

로그인한 사용자의 등록·상세 화면에서 신선한 캐시를 먼저 표시한다. 캐시가 없거나 만료됐으면 해당 판본만 비동기 요청한다. 가격 조회와 카드 저장은 분리한다. 미등급 TCGplayer USD 시장 참고가이며, 배송비 포함 구매가·현금 매입가·감정사 10등급 낙찰과 섞지 않는다. 기존 가격 필드와 판매처 일일 갱신은 유지한다.

이번 native 증거 적재는 영문판 **7,702키 / 24,056개 증거**다. 인식 카탈로그57,627건 전체에 새 API 가격이 생긴다는 뜻이 아니다. 미지원 언어·등급·모호한 판본은 API를 호출하지 않는다. 기존 지원 출처의 캐시는 계속 표시한다.

검증된 source ID가 있으면 상세1회, 없으면 세트 메타데이터 최대2페이지에서 엄격히 대조한 뒤 상세를 조회한다. 기존 ID404까지 포함해 최대4회다. 문서에 적힌 숫자 세트ID+번호 검색은 실제로245개 결과를 반환해 사용하지 않았다. 일반·홀로·리버스 및 다른 판본을 대체하지 않는다.

무료 내부 예산은 시간90회·하루900회다. 호출 전 DB 트랜잭션으로 예약하고 커밋한다. 동시 작업2개, 같은 키 중복 억제,120초 lease와 UUID fencing을 적용한다. API 키 하나만 담은0400 파일을 앱에 읽기 전용 마운트한다. 브라우저·이미지·환경 변수에는 키를 넣지 않는다.

## AWS 검증

- Backend735개 중704통과·31기존 fixture skip·실패0. 실제 PostgreSQL에서 동시 예산·중복·만료 응답 fencing·읽기 전용 native 권한을 확인했다.
- Frontend261/261, 집중29/29, production build 성공. 기존 Vue 경고·번들 크기 경고는 증거에 남겼다.
- 실제 API: 검증된 Blastoise `base4-2` 동시5요청→외부1회, 약5.305초, 홀로USD153.01, TCGplayer42464. 미연결 Surskit `bw10-1`은 메타데이터+상세2회,12.323초였다. 모든 시세 첫 조회가10초 이내라는 보장은 하지 않는다.
- AWS Chromium 등록·상세1440/768/390px: 가격·출처·기준일·구매가/매입가 분리, 저장 후 새로고침, 캐시 재사용, PSA10 숨김, 미지원 한국판, 닫기·해제 후 폴링 종료, 계정 전환 격리 통과. HTTP500·429·pageerror0. 실제 사진 인식은 재실행하지 않았으며 실제 카탈로그/이미지를 등록 화면에 선택한 뒤 DOM 제출을 검증했다.
- 첫 cold 브라우저 실행은 가격·저장 검증 후 테스트의 로그인 URL 조건이 query를 허용하지 않아 실패했다. 실패 증거를 보존하고 테스트만 수정한 cached 재실행이 통과했다. 두 임시 계정 삭제204, 첫 실행의 잔여 QA 계정도 정확한 ID로 삭제했다.
- 수정한 배포 도구17검증 통과. 101행의 두 번째 배치에서 고의 실패시 native0·기존 quota 유지 후 재시도 성공을 확인했다. 실제 운영 드라이버의 롤백 흐름은 Docker/health 동작을 stub한 시험이며 실제 운영 장애를 발생시키지는 않았다.

증거: `.omo/evidence/pokewallet-demand-backend/`, `.omo/evidence/pocketbook-demand-20261201-front/`, `.omo/evidence/pb-demand-20261201/browser/`, `.omo/evidence/pokewallet-demand-gate-review.md`.

## API 소유권과 배포

기존 PokéWallet 전수 수집 timer/service를 멈춘 뒤 예약116개와 벌크 커서를 보존했다. QA 실제 호출5개를 추가한121개 예약을 운영으로 인계한다. QA 앱 중지·키 비활성화 후에만 운영을 활성화한다. 새 owner는 `production-demand`이며 전수 수집 timer는 중지 상태를 유지한다. **기존 다중 판매처 일일 갱신은 별개로 계속 활성화**한다. 기존 F2F 일부 실패를 완전 성공 또는 전체 최신 시세로 재표기하지 않는다.

배포는 기존 잠금·승격 드라이버를 사용한다. 이미지에는 검증된 런타임6개 파일과 전체 새 frontend만 추가한다. migration033 및 native 증거만 적재하며 QA 가격·jobs·사용자 데이터는 옮기지 않는다. 운영 기존 가격 테이블 해시와 인식 색인57,627건을 보존한다. 애플리케이션 롤백 시에도 소비한 API 예약을 되돌리지 않는다.

첫 운영 승격은 native7,702행을 한 JSON으로 적재할 때 PostgreSQL 작업 프로세스가 SIGKILL로 종료돼 중단됐다. DB는 자동 복구됐고 기존 앱은 교체되지 않았다. 이후 조회에서 native0·jobs0·기존 예약116개 그대로·기존 배포 SHA 유지·앱 healthy를 확인했다. 실패 로그는 보존한다. 적재와 동일성 검증을50행 이하씩 동일 트랜잭션 안에서 수행하도록 수정했다. 실제 승인 snapshot7,702행(9,247,400bytes)을 독립 PostgreSQL17,256MiB·swap없음·네트워크없음 환경에서155배치로 적재했다.2.716초·cgroup memory peak109,506,560bytes·OOM0·native7,702/jobs0·기존 행/커서 보존으로 통과했다.

수정 도구로 운영 승격은 성공했다. 이미지 `sha256:c8738a7544ff8e9c71f4b65a8e6f41f8f1da01ead6b1b74e7dbca93d851f60e5`,2026-12-01 22:45:29 KST health 정상·owner `production-demand` 활성 상태다. 인계 당시121개 예약을 유지했다.

운영에서 Palkia-EX `bw10-100`와 Volcarona `bw10-13`는 source명에 `Team Plasma`/`Full Art` 표기가 붙어 현재 strict 이름 대조에서 탈락했다. 각각 메타데이터1회 후 `no_data/no_verified_identity`로 종료했으며 다른 가격을 대신 표시하지 않았다. API 원문은 존재하므로 이 결과를 원문에 카드가 없다는 뜻으로 해석하지 않는다. 향후 별칭을 연결하려면 별도 증거 대조가 필요하다. 실제 대기 중 카드 저장은359ms·210ms에 PUT200으로 완료했고 임시 계정은 각각204로 삭제했다.

다른 세트의 캐터피 `swsh8-1`는 운영 신규 조회로 TCGplayer253069 일반USD0.15·리버스 홀로USD0.28을 정확히 저장했다. 원문 기준일2026-12-01T05:01:12.447Z, 운영 DB 관측22:54:27 KST. 운영 호출4개(위 두 안전 거부1회씩+캐터피2회) 뒤 예약125개이며 기존121개·벌크 커서를 보존했다. 앱 native SELECT-only·카탈로그57,627·기존 일일 갱신·health를 다시 확인했다. 전체 판본의 새 시세 확보를 뜻하지 않는다.

운영 AWS Chromium `production-3`은 exit0으로 통과했다. 캐터피 가격 조회 대기 중 실제 DOM 저장→PUT200은225ms였다. 원본 선택13:53:47.909Z→실제 참고가 표시13:53:58.198Z로10,289ms였으므로 첫 참고가10초 이내 조건은 충족했다고 기록하지 않는다. 저장은 가격을 기다리지 않았고, 이후 동일 카드 재선택·저장 후 새로고침·상세1440/768/390px·기존 캐시 Alakazam·미지원 한국판·PSA10 raw숨김·닫기/해제 후 폴링 종료·계정 전환을 모두 확인했다. HTTP500/429/pageerror0, 임시 계정2개 모두 삭제204다. 원본 촬영/OCR은 이번 가격 검증에 포함하지 않았다.

운영 영수증에 `pokewallet_first_production_refresh_verified:true`·`pokewallet_production_browser_verified:true`와 브라우저/DB 증거 해시를 추가했다. 전체 출처 일일 갱신의 `first_refresh_verified:false`·`first_cycle_all_providers_succeeded:false`는 기존 F2F 상태와 함께 유지했다. 새 API 벌크 timer는 stop뿐 아니라 disable했으며 기존 다중 판매처 일일 갱신은 활성 상태다. 신규 API는 등록/상세 요청 때만 호출한다.

운영 브라우저 증거 해시 `c27451b809e614c928cf22cd6f83b2351eb332a66d53f3c58f4b17a2e8415130`. 실행/실패/재시도/정리 기록은 `.omo/evidence/pb-demand-20261201/browser/pb-demand-20261201-production-manual-qa.md`, 운영 적재·사용량·권한 증거는 `production-database-proof.json`, 최종 영수증 확인은 `production-final-proof.json`이다. 운영 서버 여유는 DB 검증 시799,973,376bytes였다. 다른 서비스 파일은 정리하지 않았다.
