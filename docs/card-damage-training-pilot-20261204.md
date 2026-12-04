# 자체 CPU 손상 크롭 학습 파일럿

후속 실제 실행은 [실제 카드 이미지 학습·검증 기록](card-damage-real-training-20261204.md)에 정리했다. 기존 기본 CLI는 여전히 all-splits-training-only이며,새 `benchmark-card-damage.cjs`만 원본 파일명 그룹을 분리해 train 최적화/valid·test 진단을 수행한다. 이 구분도 실물 카드 독립 검증이나 전체 카드 감정 성능을 뜻하지 않는다. 아래의 미다운로드·합성 검사 설명은 최초 구현 시점의 기록이다.

2026-12-04. **실제 카드 데이터는 아직 다운로드·학습하지 않았다.** 권한 있는 COCO 내보내기 파일을 받으면 실행할 수 있는 오프라인 도구를 구현했다. 현재 확인한 학습 실행은 단색 PNG 3장을 생성한 **SOFTWARE TESTS ONLY** 시나리오다.

`backend/scripts/train-card-damage-pilot.cjs`는 기존 Node.js·sharp만 사용한다. 새 패키지 설치, 외부 AI API, 원격 가중치, 네트워크 호출이 없다. CPU에서 16×16 RGB 크롭을 입력으로 3클래스 선형 softmax 분류기의 가중치를 처음부터 실제 SGD로 갱신한다. 이는 신경망 손상 탐지기나 카드 감정 모델이 아닌 작은 고전 머신러닝 기준선이다.

## 범위와 데이터 접근

- 작업명: `provided-defect-crop-classification`.
- 사람이 제공한 COCO 박스의 `Scratch`, `Corner Wear`, `Edge Wear`만 학습한다. 세 클래스 모두 한 개 이상 있어야 한다.
- 일반 `Card` 박스는 검증 후 제외한다. 정상 카드·배경 음성 라벨을 만들어내지 않는다. 손상 위치를 스스로 찾거나, 전체 카드 상태·등급·가격을 출력하지 않는다.
- `train`, `valid`, `test` 폴더는 이름에 관계없이 **모두 학습 전용**이다. 실물 카드 그룹 검토가 없어 증강·동일 카드 누수를 배제할 수 없으므로 검증/테스트 정확도, precision, recall은 계산하지 않는다. 바이트 중복 검사는 실물 그룹 검토의 대체물이 아니다.
- `metrics=null`, `releaseReady=false`, `inferenceReady=false`, `grade=null`, `pricing=null`을 유지한다. `modelTrained=true`는 해당 입력의 실제 최적화를 수행했다는 뜻뿐이다. 합성 입력도 이 값은 true일 수 있으므로 `dataUse`를 함께 읽어야 한다.

후보는 [Group 6 Major Project의 Card Grader 버전 5](https://universe.roboflow.com/group-6-major-project/card-grader/dataset/5), 공개 표기 CC BY 4.0, 원본 632장/증강 1,510장이다. 저작자 표기는 `Card Grader — Group 6 Major Project, dataset version 5, distributed via Roboflow Universe under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)`를 바탕으로 실제 내보내기의 출처와 수정 내역을 확인한다. 다운로드는 Roboflow 계정 인증·약관 동의에 막혀 있다. 공개 라이선스 표기만으로 ZIP을 보유하거나 권리 검토를 마쳤다고 간주하지 않는다. 사용자가 정상 로그인 후 권한 있는 COCO export를 내려받고 실제 출처·저작자·회수 시각·ZIP SHA-256을 기록해야 한다. 접근 제한을 우회하지 않는다.

## 입력 준비와 실행

관리자가 다른 프로세스의 파일 교체를 막을 수 있는 비공개 전용 폴더에 ZIP을 먼저 안전하게 해제한다. 이 CLI는 ZIP을 풀거나 인터넷에서 자료를 받지 않는다. 입력 구조는 다음과 같다. 존재하는 각 split에는 `_annotations.coco.json`이 필수다.

```text
DATASET_ROOT/
  license.json
  train/_annotations.coco.json
  train/image.jpg
  valid/_annotations.coco.json  (선택)
  valid/image.jpg
  test/_annotations.coco.json   (선택)
  test/image.jpg
```

COCO는 `images[{id,file_name,width,height}]`, `categories[{id,name}]`, `annotations[{id,image_id,category_id,bbox:[x,y,w,h]}]` 형식이다. ID는 0 이상 정수이며 각 파일 안에서 중복되지 않는다. 분할마다 카테고리 ID→이름 매핑이 같아야 한다. `file_name`은 해당 분할 기준 상대 경로다. crowd 박스는 지원하지 않는다.

`license.json`은 사용자가 실제 기록으로 작성한다. 아래 값은 **예시이며 실행 승인 자료가 아니다**. ZIP 해시는 PowerShell의 `Get-FileHash -Algorithm SHA256 -LiteralPath '받은 ZIP 경로'`로 구한 실제 값을 소문자로 넣는다.

```json
{
  "sourceUrl": "https://universe.roboflow.com/group-6-major-project/card-grader/dataset/5",
  "license": "CC-BY-4.0",
  "attribution": "실제 저작자, 데이터셋명, 원본 출처, CC BY 4.0 링크와 수정 내역",
  "retrievedAt": "2026-12-04T00:00:00Z",
  "archiveSha256": "실제로 받은 ZIP의 소문자 SHA-256 64자리",
  "usage": "research-only",
  "synthetic": false
}
```

회수 시각은 실제 UTC 시각으로 바꾼다. `synthetic`은 필수 boolean이다. 소프트웨어용 합성 입력은 반드시 true로 기록한다. CLI는 라이선스 선언의 구조를 확인하며 저작권·정답 진실성이나 ZIP 해시와 원본 ZIP의 일치를 인증하지 않는다. ZIP 자체는 입력으로 받지 않고 선언된 해시를 기록한다.

저장소 루트에서 실행한다. 경로에 공백이 있으면 따옴표로 감싼다.

```powershell
node backend/scripts/train-card-damage-pilot.cjs inspect "D:/private/cardgraderv5" license.json
node backend/scripts/train-card-damage-pilot.cjs train "D:/private/cardgraderv5" license.json "D:/private/pilot-run-001" --epochs 20 --max-samples 5000 --seconds 120
```

출력 폴더의 부모는 이미 존재해야 하고 출력 폴더 자체는 **새 경로**여야 한다. 기존 폴더를 덮어쓰지 않는다. 검증·학습 실패는 종료 코드 1이며 일반화된 오류 코드만 출력한다. 검증이 통과한 `inspect`와 완료된 `train`은 종료 코드 0이다. 쓰기 중 시스템 오류가 나면 일부 파일이 남을 수 있으므로 `run.json`까지 완성된 실행만 읽고, 재시도에는 새 출력 폴더를 사용한다.

## 산출물과 한계

| 파일 | 내용 |
|---|---|
| `weights.json` | 클래스 순서, 전처리, 3×769 가중치(768 RGB 특성+편향), 연구/합성 표기, 출시 불가 플래그 |
| `run.json` | 실제 최적화 횟수, 에포크별 **학습 손실**, 개수·제한, 고정 시드 1337, 학습률 0.1, Node/sharp/libvips 환경, 모델·데이터·라이선스·전처리 SHA-256 |
| `data-hashes.json` | 실제 읽은 COCO 파일과 이미지 바이트의 SHA-256 목록. 이 파일 전체의 해시를 `run.json`에 기록 |
| `license.json` | 입력 라이선스 선언의 원본 바이트 복사 |

모델·데이터·라이선스 해시는 해당 출력 파일의 실제 바이트를 대상으로 한다. 전처리 해시는 `JSON.stringify(run.preprocessing,null,2)+'\n'`의 SHA-256이다. 이미지 원본은 출력에 복사하지 않는다. 학습 손실은 최적화 진단이며 일반화 정확도나 손상 검출 성공률이 아니다. 동일 파일·옵션·Node/sharp 환경에서 결정적으로 재현한다. 다른 이미지 디코더 버전까지 비트 동일성을 보증하지 않는다.

이미지를 전체 디코딩한 후 원본 저장 방향의 박스를 바깥 정수 경계로 반올림하고, 흰 배경 RGB로 16×16 Lanczos3 리사이즈한다. 각 값은 `(byte/255-0.5)/sqrt(768)`이며 편향 특성은 1이다. 반사·미세 흠집·고해상도 정보는 쉽게 사라진다. 실제 손상 성능을 주장하려면 원본 라벨 검토, 실물 카드 단위 분할, 촬영 조건별 독립 평가, 정상 음성 자료와 목적에 맞는 탐지 모델 설계가 별도로 필요하다.

기존 `grading-dataset.cjs`의 실물 카드·앞뒷면·사람 판정 계약이나 `grading-evidence.cjs validate-model`의 ONNX/실물 평가/CPU 보고서 계약을 대체하지 않는다. 이 JSON 가중치는 해당 모델 증거 계약의 ONNX 산출물이 아니며 제품 API·UI·가격·등급 규칙에 연결하지 않았다.

## 입력 안전 제한

JSON 파일당 8 MiB, 이미지당 25 MiB/2천만 픽셀, 전체 읽기 512 MiB, 이미지 5천 개, 박스 2만 개로 제한한다. 학습 크롭은 기본 5천 개, 최대 1만 개다. 초과 입력을 조용히 잘라 쓰지 않고 실패한다. 에포크는 기본 20/최대 100, 경과 시간은 기본 120초/최대 600초다. 파일·크롭·최적화 반복마다 시간을 확인하고 이미지 디코딩에도 10초 제한을 적용한다. 시간은 협력적 한계이므로 진행 중인 OS I/O나 종료 처리가 즉시 중단된다는 실시간 보장은 없다.

절대 이미지 경로·상위 이동·역슬래시·콜론·심볼릭 링크/정션·하드링크·비정규 파일, 선언 크기 불일치, 비유한/범위 밖 박스, 중복 ID/경로/동일 이미지 바이트/동일 결함 박스, 알 수 없는 라벨·참조를 거부한다. JPEG/PNG/WebP 단일 프레임과 EXIF 회전 없는 이미지만 허용한다. 메타데이터 확인만으로 끝내지 않고 전체 픽셀 디코딩을 수행한다. 관리자나 다른 프로세스가 동시에 파일·디렉터리를 교체하지 않는 전용 폴더에서만 실행한다.

## 검증 기록

```powershell
node --test backend/test/card-damage-pilot.test.js
cd backend
npm test
```

개별 테스트는 실제 PNG·COCO로 검사/학습 CLI를 실행한다. 긍정 시나리오는 3개 결함 크롭과 제외되는 Card 박스 1개, 20에포크/60회 갱신이다. 초기 학습 손실 1.0986122886681098에서 0.8161696361181497로 감소했고, 두 실행의 가중치 바이트가 일치했다. 이는 **SOFTWARE TESTS ONLY**이며 실제 카드 학습 증거가 아니다.

증거: `.omo/evidence/card-damage-pilot-20261204/green-final.log`, `software-test-fixture/a/run.json`, `software-test-fixture/a/weights.json`, `software-test-fixture/b/weights.json`. 전체 회귀 결과는 같은 폴더의 `backend-suite.log`에 기록한다. 입력 거부·기존 출력 보호·보류 플래그·모든 분할의 학습 전용 처리도 개별 테스트에 포함한다.

전체 백엔드 회귀 실행은 860개 중 821 통과, 1 실패, 38 건너뜀이다. 기존 `tests/pokewallet-demand.test.cjs:63`의 `secret file refuses public permissions oversized content and symlink`가 Windows에서 `/tmp/pb-secret-XXXXXX` 생성 시 ENOENT로 실패했다. 이 파일럿의 다섯 테스트는 통과했지만 전체 테스트 통과로 보고하지 않는다. 해당 기존 테스트·DB 의존 테스트 설정은 이번 수정 범위 밖이다.
