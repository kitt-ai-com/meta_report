# 메타광고 노션 리포트 스크립트

매일/매주 메타광고 인사이트를 Notion 페이지/DB에 자동 작성합니다.

## 기능

- `me/adaccounts`로 접근 가능한 모든 광고 계정을 조회
- **"에어로웨이"** 키워드 포함 계정은 자동 제외
- 계정별 캠페인 단위 인사이트(지출, 노출, 클릭, CTR, 구매, ROAS) 집계
- ROAS < 1 + 지출 5만원 이상 캠페인을 자동으로 "종료 검토" 섹션에 표시
- Notion에 새 페이지로 생성 (parent: page 또는 database)

## 환경 변수

`.env.example` 참고. 필수:

| 변수 | 설명 |
|---|---|
| `META_ACCESS_TOKENS` | 비즈니스 포트폴리오별 시스템 사용자 토큰 (콤마 구분, 권장) |
| `META_ACCESS_TOKEN` | 단일 토큰 (위 변수 없을 때 fallback) |
| `META_APP_SECRET` | appsecret_proof 계산용 |
| `META_API_VERSION` | 기본 `v21.0` |
| `NOTION_TOKEN` | Notion integration token (`ntn_...`) |
| `NOTION_PARENT_ID` | 32자리 hex 페이지/DB ID |
| `NOTION_PARENT_KIND` | `page` 또는 `database` |

## 실행

```bash
# 의존성: node 18+ (built-in fetch)
npm install dotenv  # 이미 설치되어 있으면 생략

# 일간 리포트 (어제 데이터)
node scripts/notion-meta-report.mjs daily

# 주간 리포트 (최근 7일 데이터)
node scripts/notion-meta-report.mjs weekly
```

## 자동화

GitHub Actions로 cron 실행하거나, Claude Code 라우틴(remote agent)에서 호출.

라우틴 예시 prompt:
```
이 repo를 clone한 뒤 `npm i dotenv`를 실행하고
환경변수 META_ACCESS_TOKEN/META_APP_SECRET/NOTION_TOKEN/NOTION_PARENT_ID를
세팅한 뒤 `node scripts/notion-meta-report.mjs daily`를 실행해.
실패하면 에러 메시지 그대로 노션에 코멘트 남겨.
```
