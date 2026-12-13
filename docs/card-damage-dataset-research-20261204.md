# 실제 카드 손상 데이터 조사

후속 실행: 사용자 로그인·추가 약관 동의 후 실제 COCO ZIP을 확보해 자체 서버 학습을 수행했다. 실제1504장,61개 원본 파일명 그룹의 기존 split 중복,전체 너비2픽셀 불일치와 연구용 좌표 변환,손상 크롭 진단 결과는 [실제 학습 기록](card-damage-real-training-20261204.md)에 있다. 아래의 다운로드 차단 기록은 그 이전 조사 상태이며 현재 상태로 해석하지 않는다.

이 문서는 손상 지도학습 데이터 조사 기록이다. 이후 공개 비전 모델을 자체 서버에서 실행하는 [AI 관찰 기능](self-hosted-ai-grading-20261204.md)을 별도로 개발했다. 공개 모델 실행과 실제 손상 정답 자료 확보·추가 학습은 서로 다른 작업이다.

2026-12-04. 외부 AI API·원격 가중치를 사용하지 않는다. 실제 데이터 ZIP 다운로드와 실제 카드 학습은 아직 수행하지 않았다.

## 선택한 연구 후보

[Card Grader / Group 6 Major Project, version 5](https://universe.roboflow.com/group-6-major-project/card-grader/dataset/5)는 공개 페이지에 CC BY 4.0을 표시한다. 원본 632장, 증강된 버전 1,510장(train 1,317 / valid 122 / test 71), 클래스는 Scratch·Corner Wear·Edge Wear·Card다. 증강 장수는 독립적인 실물 카드 수가 아니다.

표시된 라이선스는 출처 표시와 변경 고지 조건으로 연구 재사용의 근거가 된다. [CC BY 4.0 공식 조건](https://creativecommons.org/licenses/by/4.0/)은 상업적 공유·수정도 허용하지만, 모든 별도 권리를 보증하지 않는다. 공개 설명만으로 촬영자 권리 이력, 전문가 판정 여부, 실물 카드별 묶음을 확인하지 못했다. 이 한계는 라이선스 표기와 구분해서 기록한다.

2026-12-04 브라우저에서 확인한 [내보내기 화면](https://universe.roboflow.com/group-6-major-project/card-grader/dataset/5/download)은 로그인/계정 생성과 Terms of Service·Privacy Policy 확인을 요구했다. 인증·약관 동의를 대신 진행하거나 제한을 우회하지 않았다. ZIP 내부 라이선스, COCO 라벨, 실제 용량·해시를 확인하기 전에는 다운로드·검사·학습 완료로 표시하지 않는다.

귀속 표시 초안: Card Grader — Group 6 Major Project, dataset version 5, distributed via Roboflow Universe under CC BY 4.0. 원본 URL과 라이선스 링크를 함께 유지하고, 실제 사용 시 RGB 크롭·리사이즈 등 변경 사항과 수신 일시·ZIP SHA-256을 추가한다.

## 다른 후보와 제외 이유

| 자료 | 확인 사항 | 현재 판단 |
|---|---|---|
| [Hansraj Pokemon Card Defect Detection v5](https://universe.roboflow.com/hansraj-kumar/pokemon-card-defect-detection/dataset/5) | CC BY 4.0 표기, 손상 클래스. 공개 총수와 분할 합계 불일치, 잡음 클래스 | 정상 export 뒤 별도 라벨 감사 필요. 로그인 필요 |
| [Stall MTG Card Grading v7](https://universe.roboflow.com/stall-ysun2/mtg-card-grading/dataset/7) | CC BY 4.0 표기, 335 원본/12,880 타일·증강 | 독립 실물 수와 분할 검증 필요. 로그인 필요 |
| [DenseNet201 카드 코너 연구](https://www.sciencedirect.com/science/article/pii/S0166361524001155) / [저자 저장소](https://researchonline.ljmu.ac.uk/id/eprint/25294/) | 593 실물 카드, 4,744 코너, 전문가 손상 판정. 저자가 데이터를 공유할 권한이 없다고 명시 | 논문 라이선스를 사진 권한으로 해석하지 않음. 학습 제외 |
| [Stanford MTG 연구](https://cs230.stanford.edu/projects_spring_2020/reports/38794151.pdf) | 실제 카드 손상 연구. 공개 다운로드·데이터 라이선스 미확인 | 학습 제외 |
| [PSA Baseball Grades](https://github.com/samsilverman/PSA-Baseball-Grades) | 수집 사진과 등급, 데이터 라이선스 미확인 | 학습 제외 |
| [jyesr Pokemon TCG Grading](https://huggingface.co/datasets/jyesr/pokemon-tcg-grading) | 카드 스캔·등급 메타데이터, 데이터 라이선스 미확인 | 학습 제외 |
| [GotThatData sports-cards](https://huggingface.co/datasets/GotThatData/sports-cards) / [실제 메타데이터](https://huggingface.co/datasets/GotThatData/sports-cards/blob/main/metadata/cards.json) | 공개 다운로드 가능. 이미지 CC BY-NC-SA 4.0, 메타데이터 MIT. README에는 condition을 설명하지만 실제 메타데이터 1,473행 모두 condition 값이 없음 | 필요한 손상 정답이 없어 학습 제외. 이미지 다운로드 안 함 |
| [PokeFrontBackDamage](https://universe.roboflow.com/pokemonfyp/pokefrontbackdamage) | CC BY 4.0, 원본 표시 2,633장, 9개 손상 클래스. [연구 보고서](https://kedarkrishnan.com/assets/media/proj_cv.pdf)에서도 사용 | 공식 비인증 다운로드 미러 미확인. Roboflow 외부 추론 API는 사용 안 함 |

선택 후보의 공식 공개 다운로드 미러는 확인하지 못했다. 다른 사람의 스크레이퍼·다운로드 코드를 원본 제공자의 재배포 허가로 해석하지 않는다. 판매 사이트 사진을 무단 수집하지 않는다.

사용자는 Roboflow 계정이 없으며, 계정 없는 공개 다운로드 대안을 우선 탐색하도록 선택했다. 따라서 계정 생성·로그인을 요구하는 단계는 진행하지 않는다. 아래는 정상적인 접근 경로가 확보된 뒤의 실행 순서다.

## 접근 후 실행 순서

1. 사용자가 Roboflow 로그인과 필요한 약관 확인을 직접 완료한다. 비밀번호·API 키를 채팅으로 받지 않는다.
2. 선택 버전의 COCO export와 라이선스·출처 문구를 정상 다운로드하고 ZIP SHA-256을 기록한다. 안전한 전용 디렉터리에 해제한다.
3. 실제 이미지 전체 디코딩, 클래스·박스·중복·라이선스 선언을 오프라인 도구로 검사한다. 공개 설명과 다르면 중단하고 보고한다.
4. 자체 QA 서버의 제한된 CPU 작업에서 처음부터 가중치를 학습한다. 외부 AI·네트워크·사전학습 가중치를 사용하지 않는다. [실행 도구 안내](card-damage-training-pilot-20261204.md).
5. 이 첫 파일럿은 제공된 손상 박스의 세 클래스 분류만 수행한다. 모든 제공 split을 학습 전용으로 취급하고 실물 카드 그룹이 확인되기 전에는 독립 평가 성능을 발표하지 않는다. 전체 카드 손상 탐지·서비스 등급·시세와 연결하지 않는다.

## 등급과 시세의 현재 상태

현재 서비스는 등급과 자체 시세를 산정하지 않는다. 모델 미설정으로 grade=null, 검증된 거래 근거 부족으로 amountMinor=null이다. 사진 점검은 앞·뒤·기울인 사진의 누락, 해상도, 중복 등 입력 준비 상태만 검사한다.

등급은 손상 모델의 실제 검증과 사람 판정에 맞춘 기준 보정이 필요하다. 시세는 등급과 별도로 같은 카드·판본·언어·변형·통화·검증된 상태의 실제 거래 근거가 필요하다. 현재 오프라인 증거 도구의 최소/중앙/최대 거래값은 검토용이며 공개 시세가 아니다. 호가·합성·묶음·환불·중복은 제외한다. 채팅에서 거래 완료를 눌렀다는 사실만으로 검증된 거래 가격으로 인정하지 않고, 외부 시세에 임의 등급 할인율을 곱하지 않는다.
