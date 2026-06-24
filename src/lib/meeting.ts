export type Tone = "간단한 보고용" | "공식 문서형" | "팀 공유용";
export type ResultFormat = "전체 회의록" | "요약 중심" | "할 일 중심";
export type RecordStatus = "draft" | "review" | "done";

export interface MeetingDraft {
  title: string;
  meetingDate: string;
  participants: string;
  noteText: string;
  tone: Tone;
  resultFormat: ResultFormat;
  category: string;
  status: RecordStatus;
  memo: string;
}

export interface MeetingRecord extends MeetingDraft {
  id: string;
  resultText: string;
  createdAt: string;
  updatedAt: string;
  statusLabel: string;
}

export interface MeetingGenerationResult {
  markdown: string;
  decisionCount: number;
  actionCount: number;
  checkCount: number;
}

const toneGuide: Record<
  Tone,
  { summaryLabel: string; discussionLabel: string; actionIntro: string }
> = {
  "간단한 보고용": {
    summaryLabel: "한눈에 보는 요약",
    discussionLabel: "빠르게 공유할 논의 내용",
    actionIntro: "바로 실행할 작업 위주로 정리했습니다.",
  },
  "공식 문서형": {
    summaryLabel: "공식 요약",
    discussionLabel: "주요 논의 내용",
    actionIntro: "공식 문서 공유에 맞게 차분한 표현으로 정리했습니다.",
  },
  "팀 공유용": {
    summaryLabel: "팀 공유 요약",
    discussionLabel: "팀이 알아야 할 논의 내용",
    actionIntro: "협업에 바로 활용할 수 있는 실행 포인트 중심으로 정리했습니다.",
  },
};

const classificationKeywords = {
  decision: ["결정", "확정", "합의", "승인", "정리하면", "오픈 목표"],
  action: ["진행", "검토", "준비", "작성", "공유", "요청", "업데이트", "조사", "정리"],
  check: ["확인 필요", "추가 확인", "검토 필요", "논의 필요", "미정", "보류", "리스크", "쟁점"],
};

export const sampleMeetingPresets: Array<{ id: string; name: string; draft: MeetingDraft }> = [
  {
    id: "launch",
    name: "신규 서비스 출시 준비",
    draft: {
      title: "신규 서비스 출시 준비 회의",
      meetingDate: "2026-06-24 14:00",
      participants: "민수, 지연, 수진, 현수",
      noteText: `- 신규 서비스 소개 페이지는 다음 주 수요일까지 초안 완성하기로 결정
- 민수는 랜딩 페이지 문구 초안 작성, 지연은 디자인 시안 1차 준비
- 가격 정책은 기본형/팀형 2안으로 검토 후 금요일 오전에 다시 확인
- 고객 문의 대응 문구는 기존 FAQ를 참고해서 오늘 중 업데이트 진행
- 베타 사용자 모집 공지는 마케팅팀과 협의 후 확정 필요
- 다음 회의 전까지 경쟁사 사례 3개 조사해서 공유
- 법무 검토가 필요한 개인정보 안내 문구는 확인 필요`,
      tone: "간단한 보고용",
      resultFormat: "전체 회의록",
      category: "신규 서비스",
      status: "draft",
      memo: "대표 공유 전 가격 정책 문구 한 번 더 검토",
    },
  },
  {
    id: "ops",
    name: "주간 운영 점검",
    draft: {
      title: "주간 운영 점검 회의",
      meetingDate: "2026-06-25 10:30",
      participants: "수진, 도윤, 예린",
      noteText: `- 지난주 문의량은 늘었지만 답변 속도는 안정적으로 유지됨
- 반복 문의 TOP3는 배송 일정, 환불 절차, 계정 비밀번호 초기화
- 수진 담당으로 환불 응대 템플릿 내일 오전까지 정리
- 공휴일 공지 배너는 이번 주 안에 확정 후 적용
- 야간 문의 대응 인력 충원 여부는 다음 주까지 확인 필요`,
      tone: "팀 공유용",
      resultFormat: "할 일 중심",
      category: "운영",
      status: "review",
      memo: "고객센터 응대 품질 지표 수치 추가 예정",
    },
  },
  {
    id: "kickoff",
    name: "프로젝트 킥오프",
    draft: {
      title: "프로젝트 킥오프 회의",
      meetingDate: "2026-06-26 09:00",
      participants: "현수, 소라, 지민, 유진",
      noteText: `- 프로젝트 목표는 8월 말까지 내부 시범 운영 시작으로 정리
- 인터뷰 질문지는 오늘 중 초안 공유
- 현수 담당으로 요구사항 정리 문서 작성, 소라는 일정표 초안 작성
- 예산 범위는 1차 안으로 진행하되 추가 장비 구매는 보류
- 외주 협업 범위는 세부 항목을 더 확인한 뒤 다음 회의에서 결정
- 보안 검토 일정은 담당 부서와 협의 필요`,
      tone: "공식 문서형",
      resultFormat: "요약 중심",
      category: "프로젝트",
      status: "draft",
      memo: "이해관계자 공유용 정식 버전 필요",
    },
  },
];

export function createEmptyDraft(): MeetingDraft {
  return {
    title: "",
    meetingDate: new Date().toISOString().slice(0, 16).replace("T", " "),
    participants: "",
    noteText: "",
    tone: "간단한 보고용",
    resultFormat: "전체 회의록",
    category: "",
    status: "draft",
    memo: "",
  };
}

export function statusToLabel(status: RecordStatus) {
  if (status === "review") return "검토중";
  if (status === "done") return "공유완료";
  return "초안";
}

function normalizeLines(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^[\s\-•]+/, "").trim())
    .filter(Boolean);
}

function normalizeParticipants(participants: string) {
  return participants
    .split(/[,/\n]/)
    .map((value) => value.trim())
    .filter(Boolean);
}

function detectOwners(line: string, participants: string[]) {
  return participants.filter((person) => line.includes(person));
}

function extractDeadline(line: string) {
  const patterns = [
    /(오늘 중)/,
    /(내일 오전|내일 오후|내일)/,
    /(이번 주(?: [가-힣]+요일)?까지)/,
    /(다음 주(?: [가-힣]+요일)?까지?)/,
    /([0-9]{1,2}월 ?[0-9]{1,2}일(?:까지)?)/,
    /([가-힣]+요일(?:까지)?)/,
    /([^\s]+까지)/,
  ];

  for (const pattern of patterns) {
    const match = line.match(pattern);
    if (match) return match[1];
  }

  return "확인 필요";
}

function classifyLine(line: string) {
  if (classificationKeywords.check.some((keyword) => line.includes(keyword))) {
    return "check";
  }
  if (classificationKeywords.decision.some((keyword) => line.includes(keyword))) {
    return "decision";
  }
  if (classificationKeywords.action.some((keyword) => line.includes(keyword))) {
    return "action";
  }
  return "discussion";
}

export function generateMeetingMinutes(draft: MeetingDraft): MeetingGenerationResult {
  const lines = normalizeLines(draft.noteText);
  const participants = normalizeParticipants(draft.participants);

  const discussions: string[] = [];
  const decisions: string[] = [];
  const checks: string[] = [];
  const actions: Array<{ task: string; owner: string; deadline: string }> = [];

  for (const line of lines) {
    const category = classifyLine(line);
    const owners = detectOwners(line, participants);

    if (category === "decision") decisions.push(line);
    if (category === "check") checks.push(line);
    if (category === "action") {
      actions.push({
        task: line,
        owner: owners[0] ?? "확인 필요",
        deadline: extractDeadline(line),
      });
    }

    if (category === "discussion" || category === "decision" || category === "action") {
      discussions.push(line);
    }
  }

  if (discussions.length === 0) discussions.push(...lines);
  if (decisions.length === 0) decisions.push("명시적인 결정사항이 적지 않아 공유 전 확인이 필요합니다.");
  if (actions.length === 0) {
    actions.push(
      ...lines.slice(0, 3).map((line) => ({
        task: line,
        owner: detectOwners(line, participants)[0] ?? "확인 필요",
        deadline: extractDeadline(line),
      })),
    );
  }
  if (checks.length === 0) {
    checks.push(
      "담당자와 기한이 비어 있는 항목이 없는지 확인 필요",
      "확정 전 내용이 결정된 것처럼 보이지 않는지 확인 필요",
    );
  }

  const summaryCandidates = [
    ...decisions.slice(0, 2),
    ...actions.slice(0, 2).map((item) => item.task),
  ].slice(0, draft.resultFormat === "요약 중심" ? 4 : 3);

  const tone = toneGuide[draft.tone];
  const checklist = [
    "회의 제목, 일시, 참석자 정보가 실제 회의와 일치하는지 확인",
    "결정사항과 확인 필요 사항이 섞이지 않았는지 확인",
    "할 일의 담당자와 기한이 빠지지 않았는지 확인",
    "민감한 정보가 포함되어 있지 않은지 확인",
    "원본 메모와 비교해 빠진 내용이 없는지 확인",
  ];

  const discussionSlice =
    draft.resultFormat === "요약 중심"
      ? discussions.slice(0, 4)
      : draft.resultFormat === "할 일 중심"
        ? discussions.slice(0, 5)
        : discussions.slice(0, 6);

  const actionSlice =
    draft.resultFormat === "할 일 중심" ? actions.slice(0, 6) : actions.slice(0, 5);

  const markdown = [
    "# 회의록",
    "",
    "## 1. 회의 제목",
    draft.title || "확인 필요",
    "",
    "## 2. 회의 일시",
    draft.meetingDate || "확인 필요",
    "",
    "## 3. 참석자",
    draft.participants || "확인 필요",
    "",
    `## 4. ${tone.summaryLabel}`,
    ...summaryCandidates.map((line) => `- ${line}`),
    "",
    `## 5. ${tone.discussionLabel}`,
    ...discussionSlice.map((line) => `- ${line}`),
    "",
    "## 6. 결정사항",
    ...decisions.slice(0, 5).map((line) => `- ${line}`),
    "",
    "## 7. 할 일 목록",
    `- 정리 메모: ${tone.actionIntro}`,
    ...actionSlice.map((item, index) => `- 할 일 ${index + 1}: ${item.task}`),
    "",
    "## 8. 담당자",
    ...actionSlice.map((item, index) => `- 할 일 ${index + 1}: ${item.owner}`),
    "",
    "## 9. 기한",
    ...actionSlice.map((item, index) => `- 할 일 ${index + 1}: ${item.deadline}`),
    "",
    "## 10. 확인 필요 사항",
    ...checks.slice(0, 5).map((line) => `- ${line}`),
    "",
    "## 11. 공유 전 확인 체크리스트",
    ...checklist.map((line) => `- ${line}`),
  ].join("\n");

  return {
    markdown,
    decisionCount: decisions.length,
    actionCount: actions.length,
    checkCount: checks.length,
  };
}
