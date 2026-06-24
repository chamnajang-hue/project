"use client";

import { useEffect, useMemo, useState } from "react";
import {
  createEmptyDraft,
  generateMeetingMinutes,
  sampleMeetingPresets,
  type MeetingDraft,
  type MeetingRecord,
  type RecordStatus,
} from "@/lib/meeting";
import {
  deleteRecord,
  getPersistenceLabel,
  getStorageMode,
  loadRecords,
  saveRecord,
} from "@/lib/storage";

const initialDraft = createEmptyDraft();

function downloadTextFile(fileName: string, text: string) {
  const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

export default function Home() {
  const [draft, setDraft] = useState<MeetingDraft>(initialDraft);
  const [records, setRecords] = useState<MeetingRecord[]>([]);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [preview, setPreview] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | RecordStatus>("all");
  const [feedback, setFeedback] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  const storageMode = getStorageMode();
  const storageLabel = getPersistenceLabel(storageMode);

  useEffect(() => {
    async function bootstrap() {
      const loadedRecords = await loadRecords();
      setRecords(loadedRecords);
      setIsLoaded(true);
    }
    void bootstrap();
  }, []);

  const filteredRecords = useMemo(() => {
    return records.filter((record) => {
      const matchesStatus =
        statusFilter === "all" ? true : record.status === statusFilter;
      const haystack = [
        record.title,
        record.participants,
        record.noteText,
        record.resultText,
        record.category,
        record.memo,
      ]
        .join(" ")
        .toLowerCase();
      const matchesSearch = haystack.includes(searchQuery.toLowerCase());
      return matchesStatus && matchesSearch;
    });
  }, [records, searchQuery, statusFilter]);

  function updateDraft<K extends keyof MeetingDraft>(
    key: K,
    value: MeetingDraft[K],
  ) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function handleGenerate() {
    const missing: string[] = [];
    if (!draft.title.trim()) missing.push("회의 제목");
    if (!draft.meetingDate.trim()) missing.push("회의 일시");
    if (!draft.participants.trim()) missing.push("참석자");
    if (!draft.noteText.trim()) missing.push("회의 메모");

    if (missing.length > 0) {
      setFeedback(`먼저 입력해 주세요: ${missing.join(", ")}`);
      return;
    }

    const result = generateMeetingMinutes(draft);
    setPreview(result.markdown);
    setFeedback("회의록을 생성했습니다. 내용을 확인한 뒤 저장하거나 다운로드할 수 있습니다.");
  }

  async function handleSave() {
    const resultText = preview || generateMeetingMinutes(draft).markdown;
    setIsSaving(true);

    try {
      const saved = await saveRecord({
        id: selectedRecordId ?? undefined,
        title: draft.title,
        meetingDate: draft.meetingDate,
        participants: draft.participants,
        noteText: draft.noteText,
        resultText,
        tone: draft.tone,
        resultFormat: draft.resultFormat,
        category: draft.category,
        status: draft.status,
        memo: draft.memo,
      });

      const nextRecords = [saved, ...records.filter((item) => item.id !== saved.id)];
      setRecords(nextRecords);
      setSelectedRecordId(saved.id);
      setPreview(saved.resultText);
      setFeedback(
        storageMode === "supabase"
          ? "기록을 Supabase에 저장했습니다."
          : "기록을 이 브라우저에 저장했습니다.",
      );
    } catch {
      setFeedback("저장 중 문제가 생겼습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete(recordId: string) {
    await deleteRecord(recordId);
    const nextRecords = records.filter((item) => item.id !== recordId);
    setRecords(nextRecords);

    if (selectedRecordId === recordId) {
      setSelectedRecordId(null);
      setDraft(createEmptyDraft());
      setPreview("");
    }

    setFeedback("선택한 기록을 삭제했습니다.");
  }

  function handleLoadRecord(record: MeetingRecord) {
    setSelectedRecordId(record.id);
    setDraft({
      title: record.title,
      meetingDate: record.meetingDate,
      participants: record.participants,
      noteText: record.noteText,
      tone: record.tone,
      resultFormat: record.resultFormat,
      category: record.category,
      status: record.status,
      memo: record.memo,
    });
    setPreview(record.resultText);
    setFeedback("저장된 기록을 불러왔습니다.");
  }

  function handleNewDraft() {
    setSelectedRecordId(null);
    setDraft(createEmptyDraft());
    setPreview("");
    setFeedback("새 기록 작성을 시작했습니다.");
  }

  function handleSample(sampleId: string) {
    const sample = sampleMeetingPresets.find((item) => item.id === sampleId);
    if (!sample) return;
    setSelectedRecordId(null);
    setDraft(sample.draft);
    setPreview("");
    setFeedback(`샘플 "${sample.name}"을 불러왔습니다.`);
  }

  async function handleCopy() {
    if (!preview.trim()) {
      setFeedback("먼저 회의록을 생성해 주세요.");
      return;
    }

    try {
      await navigator.clipboard.writeText(preview);
      setFeedback("회의록을 클립보드에 복사했습니다.");
    } catch {
      setFeedback("복사에 실패했습니다. 다운로드 버튼을 사용해 주세요.");
    }
  }

  const previewStats = useMemo(() => generateMeetingMinutes(draft), [draft]);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(255,214,153,0.5),_transparent_28%),linear-gradient(180deg,#fffdf7_0%,#f5efe3_48%,#efe6d6_100%)] text-stone-900">
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-6 sm:px-6 lg:px-8">
        <section className="overflow-hidden rounded-[2rem] border border-white/70 bg-white/85 shadow-[0_24px_80px_rgba(117,89,47,0.16)] backdrop-blur">
          <div className="grid gap-6 px-6 py-8 lg:grid-cols-[1.25fr_0.75fr] lg:px-10">
            <div className="space-y-5">
              <span className="inline-flex items-center rounded-full bg-amber-100 px-3 py-1 text-sm font-medium text-amber-800">
                회의 메모를 공유 가능한 문서로 바꾸는 업그레이드 버전
              </span>
              <div className="space-y-3">
                <h1 className="text-4xl font-black tracking-tight text-stone-950 sm:text-5xl">
                  회의록 정리 도우미 업그레이드
                </h1>
                <p className="max-w-2xl text-base leading-7 text-stone-700 sm:text-lg">
                  기존 Streamlit 흐름은 그대로 유지하면서, 생성 결과 저장, 기록 검색,
                  다시 열기, 복사와 다운로드까지 가능한 업무용 웹앱으로 확장했습니다.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                {sampleMeetingPresets.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => handleSample(sample.id)}
                    className="rounded-full border border-stone-200 bg-stone-50 px-4 py-2 text-sm font-medium text-stone-700 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900"
                  >
                    샘플 불러오기: {sample.name}
                  </button>
                ))}
              </div>
            </div>

            <aside className="grid gap-4 rounded-[1.75rem] bg-stone-950 px-5 py-5 text-stone-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
              <div>
                <p className="text-sm uppercase tracking-[0.2em] text-amber-300">
                  현재 저장 방식
                </p>
                <p className="mt-2 text-2xl font-bold">{storageLabel}</p>
                <p className="mt-2 text-sm leading-6 text-stone-300">
                  {storageMode === "supabase"
                    ? "지금은 Supabase 서버 저장으로 동작하고 있습니다. 새로고침 후에도 기록이 유지되는지 바로 확인할 수 있습니다."
                    : "지금은 브라우저 저장 방식으로 먼저 작동하도록 만들었습니다. 나중에 Supabase 값을 넣으면 같은 화면에서 서버 저장으로 확장할 수 있습니다."}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
                <div className="rounded-2xl bg-white/8 p-4">
                  <p className="text-sm text-stone-300">저장된 기록</p>
                  <p className="mt-1 text-3xl font-black">{records.length}</p>
                </div>
                <div className="rounded-2xl bg-white/8 p-4">
                  <p className="text-sm text-stone-300">결정사항 수</p>
                  <p className="mt-1 text-3xl font-black">{previewStats.decisionCount}</p>
                </div>
                <div className="rounded-2xl bg-white/8 p-4">
                  <p className="text-sm text-stone-300">할 일 수</p>
                  <p className="mt-1 text-3xl font-black">{previewStats.actionCount}</p>
                </div>
              </div>
            </aside>
          </div>
        </section>

        <section className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="space-y-6">
            <div className="rounded-[1.75rem] border border-white/70 bg-white/90 p-6 shadow-[0_18px_45px_rgba(117,89,47,0.12)]">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-stone-950">회의 정보 입력</h2>
                  <p className="mt-1 text-sm text-stone-600">
                    기존 앱의 핵심 흐름을 유지하면서 저장용 메모와 상태까지 함께 관리합니다.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleNewDraft}
                  className="rounded-full border border-stone-200 px-4 py-2 text-sm font-semibold text-stone-700 transition hover:border-stone-400 hover:bg-stone-50"
                >
                  새 기록 시작
                </button>
              </div>

              <div className="mt-6 grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm font-medium text-stone-700">
                  회의 제목
                  <input
                    value={draft.title}
                    onChange={(event) => updateDraft("title", event.target.value)}
                    placeholder="예: 주간 운영 점검 회의"
                    className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 outline-none transition focus:border-amber-400 focus:bg-white"
                  />
                </label>
                <label className="grid gap-2 text-sm font-medium text-stone-700">
                  회의 일시
                  <input
                    value={draft.meetingDate}
                    onChange={(event) => updateDraft("meetingDate", event.target.value)}
                    placeholder="예: 2026-06-24 14:00"
                    className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 outline-none transition focus:border-amber-400 focus:bg-white"
                  />
                </label>
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm font-medium text-stone-700">
                  참석자
                  <textarea
                    value={draft.participants}
                    onChange={(event) => updateDraft("participants", event.target.value)}
                    placeholder="예: 민수, 지연, 수진"
                    rows={3}
                    className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 outline-none transition focus:border-amber-400 focus:bg-white"
                  />
                </label>
                <label className="grid gap-2 text-sm font-medium text-stone-700">
                  내부 메모
                  <textarea
                    value={draft.memo}
                    onChange={(event) => updateDraft("memo", event.target.value)}
                    placeholder="예: 대표 공유 전 숫자 검증 필요"
                    rows={3}
                    className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 outline-none transition focus:border-amber-400 focus:bg-white"
                  />
                </label>
              </div>

              <label className="mt-4 grid gap-2 text-sm font-medium text-stone-700">
                회의 메모 또는 받아쓰기 텍스트
                <textarea
                  value={draft.noteText}
                  onChange={(event) => updateDraft("noteText", event.target.value)}
                  placeholder="줄 단위로 붙여넣으면 더 안정적으로 정리됩니다."
                  rows={12}
                  className="rounded-[1.5rem] border border-stone-200 bg-stone-50 px-4 py-4 outline-none transition focus:border-amber-400 focus:bg-white"
                />
              </label>

              <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <label className="grid gap-2 text-sm font-medium text-stone-700">
                  말투
                  <select
                    value={draft.tone}
                    onChange={(event) => updateDraft("tone", event.target.value as MeetingDraft["tone"])}
                    className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 outline-none transition focus:border-amber-400 focus:bg-white"
                  >
                    <option>간단한 보고용</option>
                    <option>공식 문서형</option>
                    <option>팀 공유용</option>
                  </select>
                </label>
                <label className="grid gap-2 text-sm font-medium text-stone-700">
                  결과 형식
                  <select
                    value={draft.resultFormat}
                    onChange={(event) =>
                      updateDraft(
                        "resultFormat",
                        event.target.value as MeetingDraft["resultFormat"],
                      )
                    }
                    className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 outline-none transition focus:border-amber-400 focus:bg-white"
                  >
                    <option>전체 회의록</option>
                    <option>요약 중심</option>
                    <option>할 일 중심</option>
                  </select>
                </label>
                <label className="grid gap-2 text-sm font-medium text-stone-700">
                  분류
                  <input
                    value={draft.category}
                    onChange={(event) => updateDraft("category", event.target.value)}
                    placeholder="예: 운영, 마케팅, 제품"
                    className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 outline-none transition focus:border-amber-400 focus:bg-white"
                  />
                </label>
                <label className="grid gap-2 text-sm font-medium text-stone-700">
                  상태
                  <select
                    value={draft.status}
                    onChange={(event) => updateDraft("status", event.target.value as RecordStatus)}
                    className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 outline-none transition focus:border-amber-400 focus:bg-white"
                  >
                    <option value="draft">초안</option>
                    <option value="review">검토중</option>
                    <option value="done">공유완료</option>
                  </select>
                </label>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleGenerate}
                  className="rounded-full bg-stone-950 px-5 py-3 text-sm font-semibold text-white transition hover:bg-stone-800"
                >
                  결과 생성
                </button>
                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={isSaving}
                  className="rounded-full bg-amber-500 px-5 py-3 text-sm font-semibold text-stone-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSaving ? "저장 중..." : "기록 저장"}
                </button>
              </div>

              {feedback ? (
                <p className="mt-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
                  {feedback}
                </p>
              ) : null}
            </div>

            <div className="rounded-[1.75rem] border border-white/70 bg-white/90 p-6 shadow-[0_18px_45px_rgba(117,89,47,0.12)]">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-stone-950">저장된 기록</h2>
                  <p className="mt-1 text-sm text-stone-600">
                    {storageMode === "supabase"
                      ? "Supabase에 저장된 기록을 다시 열고, 검색하고, 삭제할 수 있습니다."
                      : "브라우저에 저장된 기록을 다시 열고, 검색하고, 삭제할 수 있습니다."}
                  </p>
                </div>
                <div className="flex gap-3">
                  <input
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="제목, 메모, 내용 검색"
                    className="w-56 rounded-full border border-stone-200 bg-stone-50 px-4 py-2.5 text-sm outline-none transition focus:border-amber-400 focus:bg-white"
                  />
                  <select
                    value={statusFilter}
                    onChange={(event) =>
                      setStatusFilter(event.target.value as "all" | RecordStatus)
                    }
                    className="rounded-full border border-stone-200 bg-stone-50 px-4 py-2.5 text-sm outline-none transition focus:border-amber-400 focus:bg-white"
                  >
                    <option value="all">모든 상태</option>
                    <option value="draft">초안</option>
                    <option value="review">검토중</option>
                    <option value="done">공유완료</option>
                  </select>
                </div>
              </div>

              <div className="mt-5 grid gap-3">
                {!isLoaded ? (
                  <div className="rounded-2xl border border-dashed border-stone-200 px-4 py-8 text-center text-sm text-stone-500">
                    저장된 기록을 불러오는 중입니다.
                  </div>
                ) : filteredRecords.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-stone-200 px-4 py-8 text-center text-sm text-stone-500">
                    아직 저장된 기록이 없습니다. 먼저 회의록을 생성하고 저장해 보세요.
                  </div>
                ) : (
                  filteredRecords.map((record) => (
                    <article
                      key={record.id}
                      className={`rounded-[1.4rem] border px-4 py-4 transition ${
                        selectedRecordId === record.id
                          ? "border-amber-300 bg-amber-50/70"
                          : "border-stone-200 bg-stone-50/70 hover:border-stone-300"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <p className="text-lg font-semibold text-stone-900">{record.title}</p>
                          <p className="text-sm text-stone-500">
                            {record.meetingDate} · {record.participants}
                          </p>
                          <p className="text-sm text-stone-600">
                            {record.category || "미분류"} · {record.statusLabel}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleLoadRecord(record)}
                            className="rounded-full border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-700 transition hover:bg-white"
                          >
                            열기
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(record.id)}
                            className="rounded-full border border-rose-200 px-3 py-1.5 text-sm font-medium text-rose-700 transition hover:bg-rose-50"
                          >
                            삭제
                          </button>
                        </div>
                      </div>
                      <p className="mt-3 line-clamp-2 text-sm leading-6 text-stone-600">
                        {record.memo || record.noteText}
                      </p>
                    </article>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-[1.75rem] border border-white/70 bg-white/90 p-6 shadow-[0_18px_45px_rgba(117,89,47,0.12)]">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-stone-950">결과 미리보기</h2>
                  <p className="mt-1 text-sm text-stone-600">
                    생성한 회의록은 복사하거나 Markdown 파일로 다운로드할 수 있습니다.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700 transition hover:bg-stone-50"
                  >
                    결과 복사
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        `${draft.title.trim() || "meeting-minutes"}.md`,
                        preview || previewStats.markdown,
                      )
                    }
                    className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700 transition hover:bg-stone-50"
                  >
                    Markdown 다운로드
                  </button>
                </div>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl bg-stone-100 px-4 py-4">
                  <p className="text-sm text-stone-500">결정사항</p>
                  <p className="mt-1 text-3xl font-black">{previewStats.decisionCount}</p>
                </div>
                <div className="rounded-2xl bg-stone-100 px-4 py-4">
                  <p className="text-sm text-stone-500">할 일</p>
                  <p className="mt-1 text-3xl font-black">{previewStats.actionCount}</p>
                </div>
                <div className="rounded-2xl bg-stone-100 px-4 py-4">
                  <p className="text-sm text-stone-500">확인 필요</p>
                  <p className="mt-1 text-3xl font-black">{previewStats.checkCount}</p>
                </div>
              </div>

              <textarea
                value={preview || ""}
                readOnly
                placeholder="왼쪽에서 회의 내용을 입력하고 결과 생성 버튼을 누르면 여기에 공유용 문서가 만들어집니다."
                rows={28}
                className="mt-5 w-full rounded-[1.5rem] border border-stone-200 bg-stone-50 px-4 py-4 text-sm leading-6 text-stone-800 outline-none"
              />
            </div>

            <div className="rounded-[1.75rem] border border-dashed border-stone-300 bg-stone-950 px-6 py-6 text-stone-50">
              <h3 className="text-xl font-bold">다음 업그레이드 준비</h3>
              <ul className="mt-4 grid gap-3 text-sm leading-6 text-stone-300">
                <li>1. localStorage와 Supabase 연결 둘 다 같은 화면 흐름으로 사용할 수 있습니다.</li>
                <li>2. 배포 시에는 `.env.local` 대신 Vercel 환경변수에 같은 값을 넣으면 됩니다.</li>
                <li>3. 이후 GitHub에 올리고 Vercel에 연결하면 자동 배포 흐름으로 이어집니다.</li>
              </ul>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
