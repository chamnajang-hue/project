# 회의록 정리 도우미 업그레이드

기존 Streamlit 앱의 핵심 흐름을 유지하면서, 현대적인 웹앱 구조로 확장한 Next.js 프로젝트입니다.

## 현재 구현 상태

- 회의 제목, 일시, 참석자, 메모 입력
- 샘플 데이터 불러오기
- 규칙 기반 회의록 생성
- 결과 미리보기
- 결과 복사 및 Markdown 다운로드
- 기록 저장
- 저장된 기록 목록 보기
- 검색과 상태 필터
- localStorage 기반 데이터 유지
- Supabase 연결 준비 코드 포함

## 기술 스택

- Next.js
- TypeScript
- Tailwind CSS
- Supabase JavaScript client

## 로컬 실행 방법

```bash
pnpm install
pnpm dev
```

브라우저에서 아래 주소를 엽니다.

- `http://127.0.0.1:3000`

## Supabase 연결 준비

아직 Supabase 값을 넣지 않아도 앱은 먼저 작동합니다.

Supabase를 연결하려면 `.env.local` 파일에 아래 값을 넣습니다.

```env
NEXT_PUBLIC_SUPABASE_URL=여기에_프로젝트_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY=여기에_anon_public_key
```

중요:

- `.env.local`은 GitHub에 올리지 않습니다.
- `service role key`는 절대 넣지 않습니다.
- 데이터베이스 비밀번호도 코드에 넣지 않습니다.

## 추천 records 테이블 구조

```sql
create table if not exists public.records (
  id uuid primary key,
  title text not null,
  meeting_date text,
  participants text,
  input_text text not null,
  result_text text not null,
  tone text,
  result_format text,
  category text,
  status text default 'draft',
  memo text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
```

## 주의사항

- 원본 Streamlit 프로젝트는 그대로 두고, 이 폴더에서만 업그레이드 작업을 진행합니다.
- 오늘 버전은 localStorage 기반으로 먼저 확실히 작동하도록 만든 뒤, Supabase를 이어 붙이는 방식입니다.
