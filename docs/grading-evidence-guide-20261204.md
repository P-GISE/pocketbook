# 자체 등급·가격 근거의 오프라인 검수

실행 위치는 저장소 루트이며 외부 AI·네트워크·학습·추론을 호출하지 않는다.

```powershell
node backend/scripts/grading-evidence.cjs init-price ./prices.json
node backend/scripts/grading-evidence.cjs validate-price ./prices.json
node backend/scripts/grading-evidence.cjs summarize-price ./prices.json
node backend/scripts/grading-evidence.cjs validate-model ./model-evidence
node --test backend/test/grading-evidence.test.js
```

정상 검수는 종료 코드 0, 잘못된 입력·명령은 1이다. `init-price`는 존재하는 부모 폴더에 새 파일만 생성하며 기존 파일을 덮어쓰지 않는다. 빈 초안은 유효하지만 검토 준비 상태가 아니다. 실제 자료가 없으므로 저장소에는 거래 표본이나 모델을 제공하지 않는다. 테스트에서 생성하는 자료는 동작 검증용 허구 자료다.

## 거래 자료 계약

최상위는 `{ "schemaVersion": 1, "observations": [] }`. 각 관측은 다음 필드가 필요하다.

| 필드 | 의미와 제약 |
|---|---|
| observationId, sourceId, sourceRecordId | 관측·출처·원본 기록 식별자 |
| transactionId | 출처가 달라도 같은 실물 거래에는 같은 ID를 부여한다. |
| physicalCardId | 동일 실물 카드에 유지되는 ID. 카탈로그 ID로 대체하지 않는다. |
| catalogId, printing, language, variant | 판본·언어·변형을 생략하지 않는다. |
| currency | KRW, USD, JPY, EUR, GBP, CNY, TWD, HKD, CAD, AUD 중 하나 |
| amountMinor | 해당 통화의 최소 단위, 양의 정수, 최대 1조. 환율 변환 없음 |
| sourceAt, observedAt | UTC ISO 시간. 관측 시간이 거래 시간보다 앞설 수 없다. |
| kind | sell_ask, buy_bid, participant_confirmed, verified_transaction |
| synthetic, bundle | 반드시 boolean |
| refundStatus | none, pending, refunded |
| rights | `{allowed:true,basis:"수집·보관 권한 근거"}` |
| review | `{decision:"accepted 또는 pending 또는 excluded",reviewerId:"검토자",reviewedAt:"UTC ISO 시간"}` |
| condition | `{grade:"사람이 검토한 상태",ruleVersion:"상태 판정 규칙 버전"}` |
| evidence | `{file:"receipts/거래자료파일",sha256:"64자리 소문자 SHA-256"}` |

`evidence.file`은 가격 JSON의 부모 폴더 기준 상대 경로다. 완료 거래와 상태 판정의 근거를 포함한 비공개 검토 자료를 지정한다. 원본 자료의 진실성이나 사람이 판정한 등급의 정확성을 CLI가 보증하지 않는다. 사람은 거래 완료·권리·상태 근거를 직접 검토해야 한다.

중복 observationId, sourceId+sourceRecordId, transactionId 또는 physicalCardId+sourceAt는 전체 검수를 실패시킨다. ID를 다르게 기록한 동일 거래를 도구가 자동 발견할 수는 없으므로 수집자가 원본 거래 ID를 정규화해야 한다. 다른 시점의 재판매는 남기되 독립 실물 수는 physicalCardId 고유 개수로 표시한다.

검토 승인된 verified_transaction 중 합성·묶음·환불·환불 보류가 아닌 자료만 집계한다. 그 외 기록은 제외 개수로 표시한다. 모든 기록에는 provenance·권리·실제 근거 파일이 있어야 하며, 입력 하나라도 잘못되면 부분 집계도 반환하지 않는다.

그룹 키는 catalogId/printing/language/variant/currency/grade/ruleVersion이다. 각 그룹은 관측 개수, 독립 실물 수, 최소·중앙·최대 관측 금액과 거래 기간을 제공한다. 중앙값은 최소 단위의 0.5가 될 수 있다. **이 수치는 관측 분포이며 출시 추정가가 아니다.** `purpose=observed_distribution_only`, `publicationReady=false`, `pricing.amountMinor=null`, 그룹의 `estimateMinor=null`을 항상 반환한다. 표본 최소 수·시장 편향·이상 거래·가격 유효 기간 정책은 별도 검증이 필요하다.

## 모델 자료 계약

검수 디렉터리에 `model.json`과 다음 로컬 파일을 준비한다. 모든 참조는 `{file:"상대 경로",sha256:"SHA-256"}` 형식이다.

```json
{
  "schemaVersion": 1,
  "modelId": "card-condition",
  "version": "candidate-1",
  "review": {"decision":"accepted","reviewerId":"담당자","reviewedAt":"2026-12-04T00:00:00Z"},
  "license": {"allowed":true,"basis":"학습·배포 권한 검토 근거"},
  "artifact": {"file":"model.onnx","sha256":"실제 파일의 SHA-256"},
  "evaluation": {"file":"evaluation.json","sha256":"실제 파일의 SHA-256"},
  "runtime": {"file":"runtime.json","sha256":"실제 파일의 SHA-256"}
}
```

evaluation.json에는 `realCards:true`, 위 형식의 `rights`·승인 `review`, `splits:{train:[실물ID],validation:[실물ID],test:[실물ID]}`, `testPhysicalCards`, `metrics:{precision:0..1,recall:0..1}`가 필요하다. 각 분할은 비어 있지 않고 실물 ID가 어느 분할에서도 중복되지 않아야 한다. 테스트 표본 수는 test ID 수와 같아야 한다. 기존 `backend/scripts/grading-dataset.cjs validate DATASET`로 이미지·권리·라벨을 별도 검수한 실물 ID를 사용한다. 이 도구는 그 검수를 대신하거나 원본 평가 실행을 재현하지 않는다.

evaluation.json과 runtime.json은 모두 `modelSha256`에 해당 ONNX 파일의 SHA-256을 기록해야 한다. 다른 모델의 평가·측정 보고서를 연결하면 검수가 실패한다.

runtime.json에는 `device:"cpu"`, 양의 정수 `samples`, 양의 유한 숫자 `latencyP95Ms`·`peakMemoryMiB`, `environment`·`preprocessingVersion` 문자열과 승인 `review`가 필요하다. 실제 운영 CPU에서 측정한 보고서를 넣는다. 측정값 존재 여부를 확인하며 성능 기준 충족을 자동 승인하지 않는다.

성공해도 `checksScope=structure_hashes_and_operator_attestations_only`, `readyForModelReview=true`, `modelTrained=false`, `inferenceReady=false`, `grade=null`이다. **파일 해시는 ONNX 모델 형식·입출력 계약·실제 학습 여부·정확도를 인증하지 않는다.** 학습·평가 기록과 실제 모델 입출력, 손상별/촬영 조건별 성능, 취소·동시성·메모리 한계 검증을 거쳐 별도 출시 결정을 해야 한다. modelTrained=false는 이 검수로 학습 완료를 확인하지 않았다는 뜻이다.

## 파일 안전과 개인정보

JSON 및 거래 증거 파일 상한은 각각 1 MiB, ONNX 산출물 상한은 512 MiB다. 파일 전체를 해시하며 ONNX는 청크 단위로 읽는다. 절대 증거 경로·상위 경로 이동·역슬래시·심볼릭 링크/정션·하드링크·비정규 파일을 거부한다. 파일 크기/식별자/수정 시간 변경을 확인한다. 검수는 읽기 전용이고 파일 본문·검토자·증거 경로를 결과에 출력하지 않는다. 집계에는 카드 판본/통화/등급 정보가 포함되므로 비공개 검토 자료로 취급한다. 관리자와 다른 프로세스가 동시에 파일을 교체할 수 없는 전용 디렉터리에서 실행한다.
