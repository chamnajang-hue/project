from __future__ import annotations

import io
import re
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Tuple

import streamlit as st


PAGE_TITLE = "회의록 정리 도우미"
PAGE_DESCRIPTION = (
    "녹음 받아쓰기 텍스트나 직접 적은 회의 메모를 공유하기 쉬운 회의록 문서로 정리해 주는 웹앱입니다."
)

TONE_GUIDE = {
    "간단한 보고용": {
        "summary_label": "한눈에 보는 요약",
        "discussion_label": "빠르게 공유할 논의 내용",
        "action_intro": "바로 실행할 작업 위주로 정리했습니다.",
    },
    "공식 문서형": {
        "summary_label": "공식 요약",
        "discussion_label": "주요 논의 내용",
        "action_intro": "문서 공유를 염두에 두고 정식 형식으로 정리했습니다.",
    },
    "팀 공유용": {
        "summary_label": "팀 공유 요약",
        "discussion_label": "팀이 알아야 할 논의 내용",
        "action_intro": "실무 협업에 바로 활용할 수 있도록 정리했습니다.",
    },
}

FORMAT_GUIDE = {
    "전체 회의록": "전체 내용을 균형 있게 정리합니다.",
    "요약 중심": "핵심 요약과 결정사항을 앞에 배치합니다.",
    "할 일 중심": "실행 항목과 담당 정보를 더 눈에 띄게 정리합니다.",
}

KEYWORDS = {
    "decision": ["결정", "확정", "합의", "승인", "채택", "정리하면"],
    "action": ["진행", "검토", "준비", "작성", "공유", "확인", "요청", "정리", "업데이트", "전달"],
    "check": ["확인 필요", "추가 확인", "논의 필요", "검토 필요", "확정 필요", "미정", "보류", "리스크", "쟁점"],
    "deadline": ["오늘", "내일", "이번 주", "다음 주", "까지", "마감", "기한"],
}

SAMPLE_MEETINGS = {
    "신규 서비스 출시 준비 회의": """- 신규 서비스 소개 페이지는 다음 주 수요일까지 초안 완성하기로 결정
- 민수는 랜딩 페이지 문구 초안 작성, 지연은 디자인 시안 1차 준비
- 가격 정책은 기본형/팀형 2안으로 검토 후 금요일 오전에 다시 확인
- 고객 문의 대응 문구는 기존 FAQ를 참고해서 오늘 중 업데이트 진행
- 베타 사용자 모집 공지는 마케팅팀과 협의 후 확정 필요
- 다음 회의 전까지 경쟁사 사례 3개 조사해서 공유
- 개발 일정은 현재 기준 7월 10일 오픈 목표로 진행
- 법무 검토가 필요한 개인정보 안내 문구는 확인 필요""",
    "주간 운영 점검 회의": """- 지난주 문의량은 늘었지만 답변 속도는 안정적으로 유지됨
- 반복 문의 TOP3는 배송 일정, 환불 절차, 계정 비밀번호 초기화
- 고객센터 매뉴얼은 현행 버전 기준으로 일부 문구 수정 진행
- 수진 담당으로 환불 응대 템플릿 내일 오전까지 정리
- 영업팀 요청으로 VIP 문의 분류 기준을 다시 검토하기로 함
- 공휴일 공지 배너는 이번 주 안에 확정 후 적용
- 야간 문의 대응 인력 충원 여부는 다음 주까지 확인 필요""",
    "프로젝트 킥오프 회의": """- 프로젝트 목표는 8월 말까지 내부 시범 운영 시작으로 정리
- 현업 인터뷰는 이번 주부터 진행하고, 인터뷰 질문지는 오늘 중 초안 공유
- 현수 담당으로 요구사항 정리 문서 작성, 소라는 일정표 초안 작성
- 예산 범위는 1차 안으로 진행하되 추가 장비 구매는 보류
- 주간 공유 회의는 매주 화요일 오전 10시로 확정
- 외주 협업 범위는 세부 항목을 더 확인한 뒤 다음 회의에서 결정
- 보안 검토 일정은 담당 부서와 협의 필요""",
}


def find_logo_file(base_path: Path) -> Path | None:
    """프로젝트 폴더에서 로고로 보이는 이미지를 찾습니다."""
    keywords = ["logo", "로고", "brand", "icon"]
    image_extensions = {".png", ".jpg", ".jpeg", ".webp"}

    candidates: List[Path] = []
    for path in base_path.rglob("*"):
        if path.is_file() and path.suffix.lower() in image_extensions:
            lowered = path.name.lower()
            if any(keyword in lowered for keyword in keywords) or any(keyword in str(path) for keyword in keywords):
                candidates.append(path)

    return candidates[0] if candidates else None


def discover_text_attachments(base_path: Path) -> List[Path]:
    """첨부된 TXT/MD 파일을 찾아 샘플 입력 후보로 사용합니다."""
    allowed_extensions = {".txt", ".md"}
    files: List[Path] = []
    excluded_names = {"README.md", "requirements.txt"}
    for path in base_path.rglob("*"):
        if path.is_file() and path.suffix.lower() in allowed_extensions and path.name not in excluded_names:
            files.append(path)
    return sorted(files)


def read_text_file(file_path: Path) -> str:
    """여러 인코딩을 시도해 텍스트 파일을 안전하게 읽습니다."""
    for encoding in ("utf-8", "utf-8-sig", "cp949", "euc-kr"):
        try:
            return file_path.read_text(encoding=encoding)
        except UnicodeDecodeError:
            continue
        except OSError:
            break
    return ""


def read_uploaded_text(uploaded_file) -> str:
    """업로드한 TXT/MD 파일 내용을 문자열로 변환합니다."""
    raw_bytes = uploaded_file.getvalue()
    for encoding in ("utf-8", "utf-8-sig", "cp949", "euc-kr"):
        try:
            return raw_bytes.decode(encoding)
        except UnicodeDecodeError:
            continue
    return ""


def normalize_lines(text: str) -> List[str]:
    cleaned_lines = []
    for raw_line in text.splitlines():
        line = raw_line.strip(" -•\t")
        if line:
            cleaned_lines.append(line)
    return cleaned_lines


def detect_people(text: str, participants_text: str) -> List[str]:
    participants = [name.strip() for name in re.split(r"[,\n/]", participants_text) if name.strip()]
    detected = []
    for person in participants:
        if person and person in text and person not in detected:
            detected.append(person)
    return detected


def extract_deadline(text: str) -> str:
    deadline_patterns = [
        r"(오늘 중)",
        r"(내일 오전|내일 오후|내일)",
        r"(이번 주(?: [가-힣]+요일)?까지)",
        r"(다음 주(?: [가-힣]+요일)?까지?)",
        r"([0-9]{1,2}월 ?[0-9]{1,2}일(?:까지)?)",
        r"([0-9]{1,2}\/[0-9]{1,2}(?:까지)?)",
        r"([0-9]{1,2}일(?:까지)?)",
        r"([가-힣]+요일(?:까지)?)",
        r"([가-힣A-Za-z0-9 ]+까지)",
    ]

    for pattern in deadline_patterns:
        match = re.search(pattern, text)
        if match:
            return match.group(1).strip()
    return "확인 필요"


def classify_line(line: str) -> str:
    for keyword in KEYWORDS["check"]:
        if keyword in line:
            return "check"
    for keyword in KEYWORDS["decision"]:
        if keyword in line:
            return "decision"
    for keyword in KEYWORDS["action"]:
        if keyword in line:
            return "action"
    return "discussion"


def build_action_item(line: str, participants_text: str) -> Dict[str, str]:
    people = detect_people(line, participants_text)
    owner = people[0] if people else "확인 필요"
    deadline = extract_deadline(line)
    return {"task": line, "owner": owner, "deadline": deadline}


def summarize_lines(lines: List[str], limit: int = 3) -> List[str]:
    summary = []
    for line in lines[:limit]:
        summary.append(f"- {line}")
    return summary


def adjust_sections_by_format(
    summary_lines: List[str],
    discussion_lines: List[str],
    action_items: List[Dict[str, str]],
    result_format: str,
) -> Tuple[List[str], List[str], List[Dict[str, str]]]:
    if result_format == "요약 중심":
        return summary_lines[:4], discussion_lines[:4], action_items[:4]
    if result_format == "할 일 중심":
        ordered_actions = sorted(
            action_items,
            key=lambda item: (item["owner"] == "확인 필요", item["deadline"] == "확인 필요"),
        )
        return summary_lines[:3], discussion_lines[:5], ordered_actions[:6]
    return summary_lines[:5], discussion_lines[:6], action_items[:6]


def generate_meeting_minutes(
    meeting_title: str,
    meeting_datetime: str,
    participants: str,
    note_text: str,
    tone: str,
    result_format: str,
) -> str:
    """규칙 기반으로 실무형 회의록 문서를 만듭니다."""
    lines = normalize_lines(note_text)
    if not lines:
        raise ValueError("회의 메모가 비어 있습니다.")

    discussions: List[str] = []
    decisions: List[str] = []
    checks: List[str] = []
    action_items: List[Dict[str, str]] = []

    for line in lines:
        category = classify_line(line)
        if category == "decision":
            decisions.append(line)
        elif category == "check":
            checks.append(line)
        elif category == "action":
            action_items.append(build_action_item(line, participants))
        else:
            discussions.append(line)

        if category in {"decision", "action"} and line not in discussions:
            discussions.append(line)

    if not discussions:
        discussions = lines[:]
    if not decisions:
        decisions = [line for line in lines if "목표" in line or "방향" in line][:2]
    if not decisions:
        decisions = ["명시적으로 확정된 항목은 공유 전 한 번 더 확인해 주세요."]
    if not action_items:
        action_items = [build_action_item(line, participants) for line in lines[:3]]
    if not checks:
        checks = ["담당자와 기한이 빠진 항목이 없는지 확인 필요", "확정 전 내용이 포함되어 있다면 표현 수위 확인 필요"]

    summary_candidates = []
    summary_candidates.extend(decisions[:2])
    summary_candidates.extend([item["task"] for item in action_items[:2]])
    if len(summary_candidates) < 3:
        summary_candidates.extend(discussions[: 3 - len(summary_candidates)])

    summary_lines, discussion_lines, action_items = adjust_sections_by_format(
        summary_candidates, discussions, action_items, result_format
    )

    tone_guide = TONE_GUIDE[tone]
    checklist = [
        "회의 제목, 일시, 참석자 정보가 실제 회의와 일치하는지 확인",
        "결정사항과 확인 필요 사항이 뒤바뀌지 않았는지 확인",
        "할 일의 담당자와 기한이 비어 있거나 잘못 적히지 않았는지 확인",
        "민감한 정보나 외부 공유가 어려운 내용이 포함되어 있지 않은지 확인",
        "빠진 핵심 논의가 없는지 원본 메모와 한 번 더 대조",
    ]

    participants_display = ", ".join([name.strip() for name in re.split(r"[,\n/]", participants) if name.strip()]) or "확인 필요"

    result = io.StringIO()
    result.write("# 회의록\n\n")
    result.write("## 1. 회의 제목\n")
    result.write(f"{meeting_title}\n\n")
    result.write("## 2. 회의 일시\n")
    result.write(f"{meeting_datetime}\n\n")
    result.write("## 3. 참석자\n")
    result.write(f"{participants_display}\n\n")
    result.write(f"## 4. {tone_guide['summary_label']}\n")
    result.write("\n".join(summarize_lines(summary_lines, limit=len(summary_lines))))
    result.write("\n\n")

    result.write(f"## 5. {tone_guide['discussion_label']}\n")
    result.write("\n".join(f"- {line}" for line in discussion_lines))
    result.write("\n\n")

    result.write("## 6. 결정사항\n")
    result.write("\n".join(f"- {line}" for line in decisions[:5]))
    result.write("\n\n")

    result.write("## 7. 할 일 목록\n")
    result.write(f"- 정리 메모: {tone_guide['action_intro']}\n")
    for index, item in enumerate(action_items, start=1):
        result.write(f"- 할 일 {index}: {item['task']}\n")
    result.write("\n")

    result.write("## 8. 담당자\n")
    for index, item in enumerate(action_items, start=1):
        result.write(f"- 할 일 {index}: {item['owner']}\n")
    result.write("\n")

    result.write("## 9. 기한\n")
    for index, item in enumerate(action_items, start=1):
        result.write(f"- 할 일 {index}: {item['deadline']}\n")
    result.write("\n")

    result.write("## 10. 확인 필요 사항\n")
    result.write("\n".join(f"- {line}" for line in checks[:5]))
    result.write("\n\n")

    result.write("## 11. 공유 전 확인 체크리스트\n")
    result.write("\n".join(f"- {item}" for item in checklist))
    result.write("\n")

    return result.getvalue().strip()


def generate_result_with_ai_later() -> None:
    """나중에 외부 AI 연동 함수로 교체할 수 있는 확장 포인트입니다."""
    return None


def load_attachment_sample(base_path: Path) -> Tuple[str, str]:
    attachments = discover_text_attachments(base_path)
    def attachment_priority(path: Path) -> int:
        name = path.name.lower()
        if "sample" in name or "회의" in path.name or "memo" in name or "note" in name:
            return 0
        if "프롬프트" in path.name or "prompt" in name:
            return 2
        return 1

    for attachment in sorted(attachments, key=attachment_priority):
        content = read_text_file(attachment)
        if content.strip():
            preview_lines = normalize_lines(content)[:8]
            if preview_lines:
                return attachment.name, "\n".join(f"- {line}" for line in preview_lines)
    return "", ""


def build_download_name(meeting_title: str, extension: str) -> str:
    safe_name = re.sub(r"[^0-9A-Za-z가-힣_-]+", "_", meeting_title).strip("_")
    if not safe_name:
        safe_name = "meeting_minutes"
    return f"{safe_name}.{extension}"


def apply_sample(selected_sample: str) -> Dict[str, str]:
    now_text = datetime.now().strftime("%Y-%m-%d %H:%M")
    sample_notes = SAMPLE_MEETINGS[selected_sample]
    return {
        "meeting_title": selected_sample,
        "meeting_datetime": now_text,
        "participants": "민수, 지연, 수진, 현수, 소라",
        "note_text": sample_notes,
    }


def initialize_session_state(base_path: Path) -> None:
    attachment_name, attachment_sample = load_attachment_sample(base_path)
    default_sample_name = list(SAMPLE_MEETINGS.keys())[0]
    defaults = apply_sample(default_sample_name)
    if attachment_sample:
        defaults["note_text"] = attachment_sample

    session_defaults = {
        "meeting_title": defaults["meeting_title"],
        "meeting_datetime": defaults["meeting_datetime"],
        "participants": defaults["participants"],
        "note_text": defaults["note_text"],
        "generated_result": "",
        "sample_source": f"첨부 파일: {attachment_name}" if attachment_name else f"기본 샘플: {default_sample_name}",
    }

    for key, value in session_defaults.items():
        st.session_state.setdefault(key, value)


def render_header(logo_path: Path | None) -> None:
    if logo_path:
        col1, col2 = st.columns([1, 5])
        with col1:
            st.image(str(logo_path), use_container_width=True)
        with col2:
            st.title(PAGE_TITLE)
            st.write(PAGE_DESCRIPTION)
    else:
        st.title(PAGE_TITLE)
        st.write(PAGE_DESCRIPTION)


def render_sidebar() -> None:
    st.sidebar.header("사용 방법")
    st.sidebar.write("1. 회의 제목, 일시, 참석자, 메모를 입력합니다.")
    st.sidebar.write("2. 샘플 불러오기나 TXT/MD 업로드로 빠르게 시작할 수 있습니다.")
    st.sidebar.write("3. 말투와 결과 형식을 선택한 뒤 결과 생성 버튼을 누릅니다.")
    st.sidebar.write("4. 생성된 회의록을 검토하고 TXT 또는 Markdown으로 내려받습니다.")
    st.sidebar.divider()
    st.sidebar.caption("오늘 버전은 외부 API 없이 규칙 기반으로 작동합니다.")


def main() -> None:
    st.set_page_config(page_title=PAGE_TITLE, page_icon="📝", layout="wide")
    base_path = Path(__file__).resolve().parent
    logo_path = find_logo_file(base_path)
    initialize_session_state(base_path)

    render_header(logo_path)
    render_sidebar()
    st.divider()

    st.subheader("빠른 시작")
    selected_sample = st.selectbox("샘플 회의 메모 선택", list(SAMPLE_MEETINGS.keys()))
    sample_col1, sample_col2 = st.columns([1, 1])

    with sample_col1:
        if st.button("샘플 회의 메모 불러오기", use_container_width=True):
            sample_data = apply_sample(selected_sample)
            for key, value in sample_data.items():
                st.session_state[key] = value
            st.session_state["sample_source"] = f"샘플 불러오기: {selected_sample}"
            st.success("샘플 회의 메모를 입력창에 채웠습니다.")

    with sample_col2:
        uploaded_file = st.file_uploader("TXT 또는 MD 파일 업로드", type=["txt", "md"])
        if uploaded_file is not None:
            uploaded_text = read_uploaded_text(uploaded_file)
            if uploaded_text.strip():
                st.session_state["note_text"] = uploaded_text
                if not st.session_state["meeting_title"]:
                    st.session_state["meeting_title"] = uploaded_file.name.rsplit(".", 1)[0]
                st.session_state["sample_source"] = f"업로드 파일: {uploaded_file.name}"
                st.success("업로드한 파일 내용을 메모 입력창에 반영했습니다.")
            else:
                st.warning("파일 내용을 읽지 못했습니다. TXT 또는 MD 형식인지 확인해 주세요.")

    st.caption(f"현재 입력 시작 기준: {st.session_state['sample_source']}")
    st.divider()

    input_col, result_col = st.columns([1, 1.1])

    with input_col:
        st.subheader("회의 정보 입력")
        meeting_title = st.text_input("회의 제목", key="meeting_title", placeholder="예: 주간 운영 점검 회의")
        meeting_datetime = st.text_input("회의 일시", key="meeting_datetime", placeholder="예: 2026-06-24 14:00")
        participants = st.text_area("참석자", key="participants", height=90, placeholder="예: 민수, 지연, 수진")
        tone = st.radio("말투 선택", list(TONE_GUIDE.keys()), horizontal=True)
        result_format = st.radio("결과 형식 선택", list(FORMAT_GUIDE.keys()), horizontal=True)
        st.caption(FORMAT_GUIDE[result_format])
        note_text = st.text_area(
            "회의 메모 또는 녹음 받아쓰기 텍스트",
            key="note_text",
            height=320,
            placeholder="회의 메모를 줄 단위로 붙여넣어 주세요.",
        )

        if st.button("결과 생성", type="primary", use_container_width=True):
            current_title = st.session_state.get("meeting_title", "").strip()
            current_datetime = st.session_state.get("meeting_datetime", "").strip()
            current_participants = st.session_state.get("participants", "").strip()
            current_note_text = st.session_state.get("note_text", "").strip()

            if not current_title:
                st.warning("회의 제목을 먼저 입력해 주세요.")
            elif not current_datetime:
                st.warning("회의 일시를 먼저 입력해 주세요.")
            elif not current_participants:
                st.warning("참석자를 입력해 주세요. 이름은 쉼표로 구분하면 더 보기 좋습니다.")
            elif not current_note_text:
                st.warning("회의 메모나 받아쓰기 텍스트를 붙여넣어 주세요.")
            else:
                try:
                    st.session_state["generated_result"] = generate_meeting_minutes(
                        meeting_title=current_title,
                        meeting_datetime=current_datetime,
                        participants=current_participants,
                        note_text=current_note_text,
                        tone=tone,
                        result_format=result_format,
                    )
                    st.success("회의록을 생성했습니다. 오른쪽 결과 영역에서 바로 검토할 수 있습니다.")
                except ValueError:
                    st.warning("메모 내용이 비어 있어 회의록을 만들 수 없습니다. 내용을 조금만 더 넣어 주세요.")
                except Exception:
                    st.error("처리 중 문제가 생겼습니다. 입력 내용을 다시 확인한 뒤 한 번 더 시도해 주세요.")

    with result_col:
        st.subheader("생성된 회의록")
        if st.session_state["generated_result"]:
            st.text_area(
                "결과 미리보기",
                value=st.session_state["generated_result"],
                height=650,
            )
            markdown_name = build_download_name(st.session_state["meeting_title"], "md")
            text_name = build_download_name(st.session_state["meeting_title"], "txt")
            download_col1, download_col2 = st.columns(2)
            with download_col1:
                st.download_button(
                    "Markdown 다운로드",
                    data=st.session_state["generated_result"],
                    file_name=markdown_name,
                    mime="text/markdown",
                    use_container_width=True,
                )
            with download_col2:
                st.download_button(
                    "TXT 다운로드",
                    data=st.session_state["generated_result"],
                    file_name=text_name,
                    mime="text/plain",
                    use_container_width=True,
                )
        else:
            st.info("왼쪽에서 입력을 확인한 뒤 결과 생성 버튼을 누르면 회의록이 이 영역에 표시됩니다.")

    st.divider()
    st.subheader("사람이 꼭 확인할 부분")
    st.write("- 결정사항이 실제 확정 내용과 일치하는지")
    st.write("- 담당자와 기한이 빠진 항목이 없는지")
    st.write("- 외부 공유 전 민감한 정보가 들어 있지 않은지")


if __name__ == "__main__":
    main()
