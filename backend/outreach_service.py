from __future__ import annotations
import asyncio
import json
import re
from pathlib import Path
from typing import Any

from .llm_providers import _extract_json, call_llm

DATA_DIR: Path = Path(__file__).resolve().parents[1] / "data"
WORKSPACE_FILE: Path = DATA_DIR / "outreach_workspace.json"


def load_workspace() -> dict[str, Any]:
    if WORKSPACE_FILE.exists():
        try:
            return json.loads(WORKSPACE_FILE.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {}


def save_workspace(payload: dict[str, Any]) -> dict[str, Any]:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    existing = load_workspace()
    existing.update(payload)
    WORKSPACE_FILE.write_text(
        json.dumps(existing, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    return {"ok": True, "path": str(WORKSPACE_FILE)}


async def analyze_offer_proposition(
    offer_text: str, model_override: str | None = None
) -> dict[str, Any]:
    prompt = (
        "Analyze this PhD offer, scholarship call, or university announcement and return ONLY valid JSON "
        "with exact keys: "
        'contact_type ("Professor" or "University"), '
        'phd_type ("Full Tuition" or "Lab Position" or "Normal PhD"), '
        'recommended_template ("prof_general" or "prof_lab" or "prof_scholarship" or "uni_admissions"), '
        'cv_track ("systems" or "ai" or "all"), '
        'doc_type ("motivation" or "cover" or "proposal"), '
        "name, email, university, department, field, term, extra_context, key_requirements_summary.\n\n"
        f'TEXT:\n"""{offer_text[:8000]}"""'
    )
    raw = await asyncio.to_thread(
        call_llm,
        prompt,
        js=True,
        timeout=90,
        model_override=model_override or None,
    )
    return _extract_json(raw)


async def generate_alignment_sentence(
    profile: dict[str, Any],
    university: str,
    department: str,
    field: str,
    model_override: str | None = None,
) -> str:
    prompt = (
        f"Write ONLY ONE concise academic sentence (25-35 words) for a PhD inquiry email from "
        f"{profile.get('fullName', 'the candidate')}. Do NOT cite any specific paper title. "
        f"State that their background in {profile.get('shortSummary', 'data engineering and AI')} "
        f"aligns directly with {department or 'the research group'} at {university or 'the university'} "
        f"in {field or 'distributed data systems and AI'}."
    )
    out = await asyncio.to_thread(
        call_llm,
        prompt,
        js=False,
        timeout=60,
        model_override=model_override or None,
    )
    return out.strip().strip('"').strip("'")


async def generate_formal_document(
    profile: dict[str, Any],
    doc_type: str,
    language: str,
    length: str,
    university: str,
    supervisor: str,
    requirements: str,
    model_override: str | None = None,
) -> str:
    prompt = (
        f"Write a formal, well-structured {doc_type} in {language} ({length}) for "
        f"{profile.get('fullName', '')} ({profile.get('degree', '')}, {profile.get('institution', '')}, "
        f"expected graduation {profile.get('grad', '')}) applying to {university}.\n"
        f"Target Supervisor / Committee: {supervisor or 'Admissions Committee'}\n"
        f"Candidate Technical Background:\n{profile.get('detailedBg', '')}\n\n"
        f"Program / Call Requirements:\n{requirements}\n\n"
        "Output ONLY the final document text without commentary."
    )
    out = await asyncio.to_thread(
        call_llm,
        prompt,
        js=False,
        timeout=120,
        model_override=model_override or None,
    )
    return out.strip()


async def tailor_cv_summary(
    profile: dict[str, Any],
    language: str,
    target_desc: str,
    model_override: str | None = None,
) -> str:
    lang_name = "French" if language == "fr" else "English"
    prompt = (
        f"Write a crisp 3-sentence CV profile summary (40-52 words) in {lang_name} for "
        f"{profile.get('fullName', '')} tailored specifically to this PhD offer/lab description:\n"
        f"{target_desc[:1800]}\n\nOutput ONLY the 3-sentence paragraph."
    )
    out = await asyncio.to_thread(
        call_llm,
        prompt,
        js=False,
        timeout=60,
        model_override=model_override or None,
    )
    return out.strip().strip('"')