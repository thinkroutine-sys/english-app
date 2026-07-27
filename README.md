# 원리 영어

초보자용 영어회화 학습앱. 문장을 외우는 대신 **어순이 왜 그렇게 되는지**부터 익히는 구조입니다.

빌드 도구 없이 정적 파일만으로 돌아갑니다.

## 로컬에서 실행

```bash
npx serve .
```

`index.html` 을 더블클릭해서 열면 브라우저가 JSON 읽기를 막습니다. 반드시 서버로 띄워주세요.

## 콘텐츠 추가하기

코드는 건드리지 않습니다. `data/` 안의 JSON만 수정하면 됩니다.

| 파일 | 내용 |
|---|---|
| `data/curriculum.json` | 일차별 회화 표현 |
| `data/vocab.json` | 일차별 단어 |
| `data/principles.json` | 문법 원리 8종 |

### 표현 하나 추가할 때

```json
{
  "id": "d3-01",
  "en": "Could you say that again?",
  "ko": "다시 말씀해 주시겠어요?",
  "chunks": [
    { "en": "Could you say", "ko": "말씀해 주시겠어요" },
    { "en": "that", "ko": "그것을" },
    { "en": "again", "ko": "다시" }
  ],
  "koOrder": [1, 2, 0],
  "principleId": "inversion",
  "note": "생략 가능한 보충 설명"
}
```

두 가지만 지키면 됩니다.

- **`id` 는 한 번 정하면 바꾸지 않습니다.** 사용자의 복습 기록이 이 값에 묶여 있어서, 바꾸면 그 표현의 학습 이력이 사라집니다.
- **`koOrder` 는 `chunks` 인덱스의 순열입니다.** 한국어로 말할 때의 순서를 인덱스로 적으면 어순 비교 화면이 자동으로 그려집니다. `chunks` 가 3개면 `koOrder` 도 0·1·2 를 한 번씩 담아야 합니다.

수정 후 검증:

```bash
node -e "['data/curriculum.json','data/vocab.json','data/principles.json'].forEach(f=>{JSON.parse(require('fs').readFileSync(f,'utf8'));console.log('OK',f)})"
```

## 저장 방식

`localStorage` 에 자동 저장됩니다. 사용자가 따로 할 일은 없습니다. 저장되는 것은 XP, 연속 학습일, 일차별 별점, 표현별 복습 스케줄입니다.

구조를 바꿀 때는 `js/storage.js` 의 `KEY` 버전을 올려주세요.

## 복습 스케줄

맞히면 1일 → 3일 → 7일 → 14일 → 30일 순으로 다음 복습이 미뤄지고, 틀리면 하루 뒤로 되돌아옵니다. (`js/srs.js`)

## 배포

GitHub 리포에 푸시한 뒤 Settings → Pages → Source 를 `main` 브랜치 루트로 지정하면 끝입니다. `.nojekyll` 파일이 들어 있어서 별도 설정은 필요 없습니다.

콘텐츠(JSON)를 수정했는데 사용자 화면에 반영되지 않으면 `sw.js` 의 `CACHE` 버전을 올려주세요. 서비스워커가 이전 파일을 들고 있는 상태입니다.

## 남은 작업

- [ ] 기존 프로토타입의 표현 140개를 `curriculum.json` 으로 이관
- [ ] 게임 3종 추가 (뜻 고르기, 짝맞추기, 철자 맞추기)
- [ ] 보카 탭 화면 연결 (데이터는 준비됨)
- [ ] 아이콘 파일 2종 (`icon-192.png`, `icon-512.png`)
