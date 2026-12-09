from __future__ import annotations
from typing import Any, Dict, Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from .outreach_service import (
    analyze_offer_proposition,
    generate_alignment_sentence,
    generate_formal_document,
    load_workspace,
    save_workspace,
    tailor_cv_summary,
)

router = APIRouter(prefix="/api/outreach", tags=["outreach"])


class AnalyzeRequest(BaseModel):
    text: str
    model: Optional[str] = None


class AlignEmailRequest(BaseModel):
    profile: Dict[str, Any]
    university: str = ""
    department: str = ""
    field: str = ""
    model: Optional[str] = None


class DocumentRequest(BaseModel):
    profile: Dict[str, Any]
    doc_type: str = "motivation"
    language: str = "English"
    length: str = "Concise (~350 words, 1 page)"
    university: str = ""
    supervisor: str = ""
    requirements: str = ""
    model: Optional[str] = None


class CvTailorRequest(BaseModel):
    profile: Dict[str, Any]
    language: str = "fr"
    target_desc: str = ""
    model: Optional[str] = None


@router.get("/workspace")
async def get_outreach_workspace():
    return load_workspace()


@router.put("/workspace")
async def put_outreach_workspace(payload: Dict[str, Any]):
    return save_workspace(payload)


@router.post("/analyze")
async def api_analyze_offer(req: AnalyzeRequest):
    if not req.text.strip():
        raise HTTPException(status_code=400, detail="Offer text is empty")
    try:
        return await analyze_offer_proposition(req.text, req.model)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@router.post("/email/align")
async def api_align_email(req: AlignEmailRequest):
    try:
        sentence = await generate_alignment_sentence(
            req.profile, req.university, req.department, req.field, req.model
        )
        return {"sentence": sentence}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@router.post("/document")
async def api_generate_document(req: DocumentRequest):
    try:
        text = await generate_formal_document(
            req.profile,
            req.doc_type,
            req.language,
            req.length,
            req.university,
            req.supervisor,
            req.requirements,
            req.model,
        )
        return {"text": text}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@router.post("/cv/tailor")
async def api_tailor_cv(req: CvTailorRequest):
    try:
        summary = await tailor_cv_summary(
            req.profile, req.language, req.target_desc, req.model
        )
        return {"summary": summary}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc))