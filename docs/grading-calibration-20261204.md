# 실제 등급·거래 가격 보정 입력과 실행

이 도구는 자체 서버에서 실행하는 오프라인 통계 보정기다. 이미지 손상 모델을 학습하거나 사진의 정답·권리·결제를 인증하지 않는다. 데이터가 없으면 모델·평가값·가격을 만들지 않는다. 출력의 `publicationReady`는 항상 false이며 서비스 등급·시세를 자동 활성화하지 않는다.

## 실제 데이터 확보 상태

2026-12-04 운영 DB의 집계만 조회했다: 상태 분석0, 학습 동의 분석0, 거래 근거0. 개인 사진·영수증을 내보내지 않았다. 사용자는 Roboflow 무료 계정을 직접 만들어 정상 다운로드를 연결하는 경로를 선택했다.

- [Card Grader v5](https://universe.roboflow.com/group-6-major-project/card-grader/dataset/5/download): CC BY4.0 표시, 실제 로그인 창 확인. 632원본/1510증강; ZIP/실물 그룹/라벨 감사 전 학습 완료로 보고하지 않는다. Scratch/Corner Wear/Edge Wear는 결함 종류이며 PB-A..D의 심각도 정답이 아니다.
- [jyesr 카드 등급 데이터](https://huggingface.co/datasets/jyesr/pokemon-tcg-grading/blob/main/README.md): 큰 스캔 자료지만 라이선스가 없고 설명상 예상 PSA 등급이 포함된다. 실제 전문가 판정·학습 허가로 간주하지 않아 다운로드/학습하지 않았다.
- [TCG-AI 연구](https://www.researchsquare.com/article/rs-8098898/latest.pdf): 논문 공개 라이선스와 별개로 데이터는 저작권·상업 등급 자료 때문에 공개할 수 없다고 명시한다. 논문 라이선스를 사진 사용권으로 전용하지 않는다.
- [PokeInvest 데이터 라이선스](https://www.pokeinvest.io/data-licensing), [PokéTT 라이선스](https://pokett.app/data-licensing): 등급별 실제 거래를 제공한다고 설명하지만 별도 라이선스 경로다. 구매·계약·무단 수집은 진행하지 않았다. 외부 회사의 slab 등급을 PB 등급으로 임의 환산하지 않는다.

다운로드 후 ZIP SHA256·원본 라이선스·귀속 표시·이미지 디코딩·박스 감사·정상/손상 음성 표본·실물 카드 묶음을 먼저 확인한다. 증강 이미지와 동일 실물 앞뒷면은 같은 분할에 둔다. 모델 스스로 만든 라벨을 독립 평가 정답으로 쓰지 않는다. 사용자 사진의 학습 활용 동의와 독립 판정/실물 확인 자료는 서로 다른 조건이다.

## 실행

```powershell
node backend/scripts/calibrate-card-grading.cjs "D:/private/calibration/input.json" "D:/private/calibration/NEW-report.json"
node --test backend/test/grading-calibration.test.js backend/test/grading-calibration-cli.test.js
```

입력은8MiB 이하 일반 파일, 출력은 새 파일이어야 한다. private 전용 폴더를 사용한다. symlink·hardlink 입력, 잘못된 JSON·데이터, 출력 덮어쓰기를 거부한다. 입력 SHA256·실행 시각을 보고서에 기록한다. 부분 출력은 완료된 보고서가 아니며 새 경로로 다시 실행한다. 권리와 증빙 해시는 **제공된 메타데이터**일 뿐 이 명령이 원본 증빙 파일이나 권리 계약을 확인하지는 않는다. 기존 `grading-evidence.cjs`의 파일 해시 점검과 별도로 권리/정답/결제 원본을 감사해야 한다.

## 공통 입력

```json
{
  "schemaVersion": 1,
  "modelSha256": "실제 예측 모델 가중치의 64자리 소문자 SHA256",
  "ruleVersion": "실제 PB 정답 기준 버전",
  "rights": {
    "allowed": true,
    "license": "실제 사용 허가/라이선스 식별자",
    "sourceUrl": "https://원본-출처",
    "evidenceSha256": "실제 허가 근거의 64자리 SHA256"
  },
  "conditions": [],
  "sales": []
}
```

이 예시 문자열은 실행 가능한 실제 증거가 아니다. 비공개 원본 증빙 경로와 해시를 별도 통제 기록으로 관리한다. 이 실행의 모든 행은 같은 모델·PB 기준에 속해야 하며 다른 세대의 예측/등급을 섞지 않는다. 실제 입력은 `dataKind: real`, 소프트웨어 검사는 `software_fixture`로 명시하고 혼합을 거부한다. `realDataDeclared`는 선언을 요약하며 실제 데이터 인증을 뜻하지 않는다.

## 상태 보정 행

`conditions` 각 행: `id`, `physicalCardId`, `split`(train/validation/test), `score`(실제 모델이 낸 연속 손상 점수0..3), `grade`(독립 기준 PB-A/B/C/D), `labelKind: independent_reference`, `dataKind`, `labelEvidenceSha256`, `imageHashes`(네 면 입력의 SHA256 네 개).

AI의 PB 참고 등급을 정답 grade로 복사하지 않는다. PB-A..D는 이 서비스의 독립 기준이며 PSA/BGS/CGC 등급과 동치가 아니다. 점수는 클수록 손상이 커야 한다. 동일 실물은 한 행, 네 면을 함께 평가하며 중복 실물 ID/이미지 해시를 거부한다. 이것은 제공된 ID와 바이트 해시 검사다. 실제 같은 카드의 다른 촬영·증강·유사 이미지는 별도 감사로 묶어야 한다.

학습 네 등급이 모두 없으면 fit=null이다. 단조 회귀(PAVA)는 같은 점수를 먼저 묶은 다음 인접 역전 구간을 합친다. 학습 구간 사이에는 선형 보간, 바깥에는 끝값을 사용하고 가장 가까운 정수 등급으로 예측한다. validation/test를 fit에 사용하지 않는다. 평가에는 실물 개수,4×4혼동행렬, 정확도·Wilson95%구간, 등급 MAE, 두 단계 이상 과소 손상 판정 개수, 등급별 표본수를 기록한다. 정확도 구간은 해당 표본의 이항 근사이며 새 촬영 환경에 대한 보장이 아니다. 클래스가 없는 분할은 이유로 표시한다. 도메인별 외부 평가·반사/슬리브/홀로/스크래치·미세 모서리 검증이 별도로 필요하다.

## 가격 보정 행

`sales` 각 행: `id`, `physicalCardId`, `sourceId`, `sourceRecordId`, `transactionId`, `split`, `sourceAt`(실제 UTC거래일), `catalogId`, `printing`, `language`, `variant`, `currency`, `grade`, `amountMinor`(정수 최소통화단위), `kind`, `bundle`, `refundStatus`, `dataKind`, `conditionEvidenceSha256`, `settlementEvidenceSha256`.

한 실행은 한 통화만 허용한다. `verified_transaction`, bundle=false, refundStatus=none만 사용한다. 호가·매입가·참여자 완료 클릭·환불·묶음 거래는 제외한다. 검증된 결제와 실제 PB 판정 근거를 원본에서 먼저 확인해야 한다. 이 CLI의 문자열/해시 필드 자체는 결제를 인증하지 않는다.

같은 실물·출처 레코드·거래 ID·결제 근거 해시를 중복시킬 수 없다. train 거래는 모든 validation보다, validation은 모든 test보다 시간상 먼저여야 한다. 같은 카드·판본·언어·변형·통화·PB등급의 학습 거래 중앙값을 사용한다. 독립 거래5건 미만은 가격값을 보류한다. 5건은 연구용 희소 데이터 차단선이며 서비스에 필요한 표본수/가격 정확도를 입증하지 않는다.

보류되지 않은 동일 코호트만 나중 거래와 비교해 MAE(최소통화단위)와 평균 절대 백분율 오차를 측정한다. 같은 표본에서 등급을 무시한 카드별 학습 중앙값의 MAE도 비교한다. 코호트가 없는 거래는 uncovered에 남기고 오차0으로 계산하지 않는다. 결과가 좋아도 범위 밖 카드·통화·촬영 환경의 가격이나 실제 거래 가능 가격을 보증하지 않는다.

## 서비스 활성화 전 남은 실증

권한 있는 실제 원본, 결함 위치/심각도/전체 PB 기준 정답, 독립 카드별 테스트, 실제 기기 지연과 보류율, 결제 검증된 PB별 거래, 시간 분리 가격 오차 및 기준선 대비 개선이 필요하다. 이미지 모델 학습은 그 다음 실제 자료로 수행하고 가중치·코드·데이터·평가 해시를 함께 고정한다. 현재 배포된 실험적 Qwen 관찰 기능은 이 준비 작업으로 검증된 감정 모델이 되지 않는다.
