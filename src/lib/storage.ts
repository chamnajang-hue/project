import { MeetingRecord, statusToLabel, type MeetingDraft } from "@/lib/meeting";
import { getSupabaseBrowserClient } from "@/lib/supabase";

const STORAGE_KEY = "meeting-upgrade-records-v1";

type SavePayload = MeetingDraft & {
  id?: string;
  resultText: string;
};

type PersistedRecord = Omit<MeetingRecord, "statusLabel">;

export function getStorageMode() {
  return getSupabaseBrowserClient() ? "supabase" : "local";
}

export function getPersistenceLabel(mode: "supabase" | "local") {
  return mode === "supabase" ? "Supabase 연결 모드" : "브라우저 임시 저장 모드";
}

function toMeetingRecord(record: PersistedRecord): MeetingRecord {
  return {
    ...record,
    statusLabel: statusToLabel(record.status),
  };
}

function readLocalRecords() {
  if (typeof window === "undefined") return [] as PersistedRecord[];

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as PersistedRecord[];
  } catch {
    return [];
  }
}

function writeLocalRecords(records: PersistedRecord[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

export async function loadRecords() {
  const supabase = getSupabaseBrowserClient();

  if (supabase) {
    try {
      const { data } = await supabase
        .from("records")
        .select("*")
        .order("updated_at", { ascending: false });

      if (data) {
        return data.map((item) =>
          toMeetingRecord({
            id: item.id,
            title: item.title,
            meetingDate: item.meeting_date,
            participants: item.participants,
            noteText: item.input_text,
            resultText: item.result_text,
            tone: item.tone,
            resultFormat: item.result_format,
            category: item.category ?? "",
            status: item.status ?? "draft",
            memo: item.memo ?? "",
            createdAt: item.created_at,
            updatedAt: item.updated_at,
          }),
        );
      }
    } catch {
      // Supabase 연결이 준비되지 않았으면 localStorage로 자연스럽게 fallback 합니다.
    }
  }

  return readLocalRecords()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map(toMeetingRecord);
}

export async function saveRecord(payload: SavePayload) {
  const now = new Date().toISOString();
  const record: PersistedRecord = {
    id: payload.id ?? crypto.randomUUID(),
    title: payload.title,
    meetingDate: payload.meetingDate,
    participants: payload.participants,
    noteText: payload.noteText,
    resultText: payload.resultText,
    tone: payload.tone,
    resultFormat: payload.resultFormat,
    category: payload.category,
    status: payload.status,
    memo: payload.memo,
    createdAt: payload.id ? now : now,
    updatedAt: now,
  };

  const supabase = getSupabaseBrowserClient();
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("records")
        .upsert(
          {
            id: record.id,
            title: record.title,
            meeting_date: record.meetingDate,
            participants: record.participants,
            input_text: record.noteText,
            result_text: record.resultText,
            tone: record.tone,
            result_format: record.resultFormat,
            category: record.category,
            status: record.status,
            memo: record.memo,
            created_at: record.createdAt,
            updated_at: record.updatedAt,
          },
          { onConflict: "id" },
        )
        .select()
        .single();

      if (!error && data) {
        return toMeetingRecord({
          id: data.id,
          title: data.title,
          meetingDate: data.meeting_date,
          participants: data.participants,
          noteText: data.input_text,
          resultText: data.result_text,
          tone: data.tone,
          resultFormat: data.result_format,
          category: data.category ?? "",
          status: data.status ?? "draft",
          memo: data.memo ?? "",
          createdAt: data.created_at,
          updatedAt: data.updated_at,
        });
      }
    } catch {
      // localStorage fallback
    }
  }

  const localRecords = readLocalRecords();
  const existingIndex = localRecords.findIndex((item) => item.id === record.id);

  if (existingIndex >= 0) {
    record.createdAt = localRecords[existingIndex].createdAt;
    localRecords[existingIndex] = record;
  } else {
    localRecords.unshift(record);
  }

  writeLocalRecords(localRecords);
  return toMeetingRecord(record);
}

export async function deleteRecord(recordId: string) {
  const supabase = getSupabaseBrowserClient();
  if (supabase) {
    try {
      await supabase.from("records").delete().eq("id", recordId);
    } catch {
      // local fallback below
    }
  }

  const nextRecords = readLocalRecords().filter((record) => record.id !== recordId);
  writeLocalRecords(nextRecords);
}
