# 자체 서버 카드 손상 모델 조사와 실행 조건

2026-12-03 Asia/Seoul. 외부 AI API 없이 자체 서버 모델만 개발한다는 사용자 선택을 반영한다.
Aside 브라우저 에이전트가 아래 모델카드·논문·공식 저장소를 읽었다. 이 조사는 가중치 설치·학습·정확도 검증을 수행한 결과가 아니다.

## 확인 결과

| 후보 | 확인된 공개 자료 | 운영 채택을 막는 미확인 사항 |
|---|---|---|
| [Rarestry v0.1.1](https://huggingface.co/economyofdreams/Rarestry-Moondream2-Pokemon-Grading-v0.1.1) | 파일 목록에 4.26GB safetensors 및 418,577,387바이트 INT8 ONNX. Apache-2.0 메타데이터. 합성 420샘플 학습 표기. | 독립 실물 평가, 결함별 지표, 학습 데이터 권리, CPU RAM/시간, ONNX 입출력과 완전한 전처리·디코딩 예제 미확인. |
| [DenseNet201 코너 감정 연구](https://www.sciencedirect.com/science/article/pii/S0166361524001155) | 실물 스포츠카드 593장/4,744코너, 정확도 83% 보고. | 표면·뒷면·테두리 전체 판정 모델이 아님. 공개 가중치·가중치 라이선스·휴대폰 실사진·CPU ONNX 미확인. 논문의 CC BY는 모델 배포 허가가 아님. |
| [Viridian](https://github.com/dylan7077/viridian) | MIT 코드 및 CPU ONNX 추론 코드. [제작자 한계 기록](https://github.com/dylan7077/viridian/blob/main/FINDINGS.md). | 공개 가중치 미확인. 깨끗한 카드도 코너/가장자리 점수를 낮게 추정하는 문제를 제작자가 설명함. |

Rarestry의 [README](https://huggingface.co/economyofdreams/Rarestry-Moondream2-Pokemon-Grading-v0.1.1/blob/main/README.md)는 PyTorch `encode_image` → `answer_question` 예제를 제공하며 BF16·device_map=auto·trust_remote_code를 사용한다.
[설정](https://huggingface.co/economyofdreams/Rarestry-Moondream2-Pokemon-Grading-v0.1.1/blob/main/config.json)은 커스텀 HfMoondream 클래스를 지정한다.
[파일 목록](https://huggingface.co/economyofdreams/Rarestry-Moondream2-Pokemon-Grading-v0.1.1/tree/main)의 INT8 파일 크기만으로 QA 메모리 내 실행이나 전체 이미지 파이프라인 포함 여부를 단정할 수 없다.
반환 예시에는 centering/corners/edges/surface/overall_grade가 있지만 손상 좌표 스키마·평가 지표가 검증된 것은 아니다.

## 현재 서버와 기존 모델

- 기존 ONNX 모델은 카드 박스/네 모서리 검출용이다. 손상 탐지·감정 모델이 아니다.
- 기존 MobileNet/edgeScore는 카드 식별 유사도다. 품질이나 스크래치 점수로 전환하지 않는다.
- 등록 사진의 originalImage도 축소·JPEG 재인코딩될 수 있어 감정용 원본 바이트와 구분해야 한다.
- 현재 QA에서 GPU 실행 도구가 확인되지 않았고 RAM available 약 4.8GB였다. 이 수치는 이후 작업과 부하로 변한다.
- 운영 서버는 여유 디스크 약 660MB·available RAM 약 560MB로 확인했다. 운영 서버 모델 설치나 다면 원본 저장은 시작하지 않았다.

## 결정

지금 확인된 근거로 위 후보를 신뢰할 수 있는 자동 감정 기능으로 공개하지 않는다.
무작위 또는 카드 식별 유사도에 기초한 등급, 임의 등급별 할인율을 적용한 자체 시세는 생성하지 않는다.
외부 AI API·모델·사진 전송 비용은 발생시키지 않았다.
카드 원본 사진과 사람의 손상 판정 데이터 또는 사용 권한이 확인된 가중치·실물 검증셋 확보가 다음 실제 학습·감정 구현의 선행 조건이다.

## 필요한 데이터 계약

각 실물 카드는 무작위 physicalCardId를 가지며 카드 종류·판본의 catalogId와 구분한다.
같은 실물의 모든 사진은 같은 train/validation/test 분할에 들어가야 한다.

- 카드별 메타데이터: physicalCardId, catalogId(알면), 언어·판본, 홀로 여부, 촬영 장치/조건, 사진 사용·학습 권리.
- 사진별 메타데이터: imageId, 앞/뒤/사광 구분, 원본 SHA-256, 해상도, 촬영 조건, 위치정보 제거 여부.
- 손상 라벨: scratch/whitening/corner_damage/edge_wear/crease 등 결함 종류, 원본 픽셀 기준 영역, 심각도, 판정자, 불확실/가려짐 표시.
- 카드별 판정: 표면·코너·테두리·중앙정렬 항목과 판정 근거, 서비스 등급 기준 버전. PSA/BGS 숫자를 자체 등급의 정답으로 단순 복사하지 않는다.
- 가격 자료: 같은 판본·언어·변형·통화, 관측일, 외부 판매호가/매입호가/검증된 거래의 구분, 상태 근거.

자료량은 검증 결과에 따라 정한다. 실물 약 600장은 연구 시작 예시일 뿐 검증된 최소량이나 정확도 보장이 아니다.
훼손된 카드만 모으지 않고 정상 카드·홀로 반사·슬리브·다른 조명·다른 촬영 장치와 미세 손상 표본을 함께 준비한다.

## 채택 전 필수 실험

1. 손상 종류별 precision/recall 및 부위 위치 일치도. 정상 카드의 오탐과 미세 손상 누락을 별도로 보고한다.
2. 동일 실물·다른 조명/휴대폰의 일관성. 합성 손상 점수를 실물 검증 점수로 보고하지 않는다.
3. 앞·뒤 누락, 흐림, 반사, 슬리브, 가림이 있을 때 판정 보류 동작.
4. QA CPU에서 사진당 지연·peak RAM·동시 요청 1개 제한·시간 초과/취소·앱 재시작 복원.
5. 라이선스·가중치 해시·전처리/모델/등급 규칙 버전 고정. trust_remote_code를 사용한다면 해당 코드를 먼저 검토한다.
6. 충분한 상태별 가격 표본을 시간 기준으로 분리해 가격 범위를 평가한다. 근거가 없으면 자체 추정가는 보류한다.

## 완료와 미완료

완료: 기존 모델의 한계 확인, 공개 1차 자료 후보 조사, 자체 서버 선택 반영, 원본/라벨/검증 계약 정리.
미완료: 감정용 데이터 확보, 손상 모델 학습·설치, 실물 정확도·서버 추론 검증, 자체 등급·추정가 제품 화면.
공유·채팅·거래 QA 구현과 사진 감정 완료는 별개의 상태다.
