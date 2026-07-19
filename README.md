# ALLDAY Platform v1.0

이삿짐센터의 상담, 고객, 견적, 계약, 일정, 후속관리와 마케팅을 휴대폰과 PC에서 함께 사용하는 클라우드 운영 플랫폼입니다.

## v1.0 원칙

- 휴대폰을 주사용 화면으로 설계
- 자주 쓰는 기능만 첫 화면과 하단 메뉴에 배치
- 배차는 대표가 직접 결정
- 기존 Supabase 고객·상담·견적·계약 데이터 유지
- Vercel 배포 후 LTE·5G로 어디서든 접속
- 홈 화면 설치가 가능한 PWA

## GitHub에 올리는 방법

1. 이 프로젝트 폴더 안의 파일과 폴더를 모두 선택합니다.
2. GitHub `allday-platform` 저장소의 Upload files 화면에 끌어놓습니다.
3. 업로드가 끝나면 아래 `Commit changes`를 누릅니다.

ZIP 파일 자체를 GitHub에 올리지 마세요. 반드시 ZIP 압축을 푼 뒤 **안쪽 파일 전체**를 올립니다.

## Vercel 환경변수

Vercel 프로젝트의 Settings > Environment Variables에서 다음 두 값을 등록합니다.

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

ERP 안에서 OpenAI API 자동 기능을 사용할 때만 `OPENAI_API_KEY`도 등록합니다. ChatGPT Plus에 요청문을 복사해서 사용하는 기능에는 별도 API 키가 필요하지 않습니다.

## 개발 명령

```bash
npm install
npm run dev
npm run build
```
