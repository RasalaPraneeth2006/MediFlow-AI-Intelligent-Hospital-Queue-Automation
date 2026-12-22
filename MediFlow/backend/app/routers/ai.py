"""Patient AI Assistant endpoints. Strictly scoped to the authenticated patient."""

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.deps import Principal, require_roles
from app.errors import not_found
from app.models import AiConversation, AiMessage
from app.schemas import AiChatRequest, AiConfirmActionRequest
from app.services import assistant as ai_svc

router = APIRouter(prefix="/patient/ai", tags=["patient-ai"])
patient_only = require_roles("patient")


@router.get("/status")
def status(p: Principal = Depends(patient_only), db: Session = Depends(get_db)):
    s = get_settings()
    quota = ai_svc.get_quota(db, p.patient.id)
    ollama = ai_svc.check_ollama_available()
    return {
        **quota,
        "language": p.patient.preferred_language or "en",
        "supported_languages": list(ai_svc.SUPPORTED_LANGUAGES),
        "provider": "ollama" if ollama else "mediflow-local-nlu",
        "ollama_available": ollama,
        "model": s.ollama_model if ollama else "mediflow-nlu-v1",
    }


@router.get("/conversation")
def active_conversation(
    language: str | None = None, p: Principal = Depends(patient_only), db: Session = Depends(get_db)
):
    conv = ai_svc.get_or_create_conversation(db, p.patient, language)
    return {
        "conversation": ai_svc.serialize_conversation(conv),
        "quota": ai_svc.get_quota(db, p.patient.id),
    }


@router.post("/conversations/new", status_code=201)
def new_conversation(
    language: str | None = None, p: Principal = Depends(patient_only), db: Session = Depends(get_db)
):
    conv = ai_svc.start_new_conversation(db, p.patient, language)
    return {
        "conversation": ai_svc.serialize_conversation(conv),
        "quota": ai_svc.get_quota(db, p.patient.id),
    }


@router.post("/chat")
def chat(
    body: AiChatRequest,
    request: Request,
    p: Principal = Depends(patient_only),
    db: Session = Depends(get_db),
):
    if body.conversation_id is not None:
        conv = db.get(AiConversation, body.conversation_id)
        if conv is None or conv.patient_id != p.patient.id:
            raise not_found("Conversation")
    else:
        conv = ai_svc.get_or_create_conversation(db, p.patient, body.language)

    lang = body.language or p.patient.preferred_language or "en"
    reply, quota = ai_svc.handle_message(
        db=db,
        patient=p.patient,
        conv=conv,
        text=body.message,
        lang=lang,
        principal=p,
        request=request,
    )
    return {
        "conversation_id": conv.id,
        "reply": ai_svc.serialize_message(reply),
        "quota": quota,
    }


@router.post("/confirm")
def confirm_action(
    body: AiConfirmActionRequest,
    request: Request,
    p: Principal = Depends(patient_only),
    db: Session = Depends(get_db),
):
    conv = db.get(AiConversation, body.conversation_id)
    if conv is None or conv.patient_id != p.patient.id:
        raise not_found("Conversation")
    lang = body.language or p.patient.preferred_language or conv.language or "en"
    text, meta = ai_svc.execute_pending_action(
        db=db,
        patient=p.patient,
        conv=conv,
        confirm=body.confirm,
        lang=lang,
        principal=p,
        request=request,
    )
    reply = AiMessage(
        conversation_id=conv.id,
        patient_id=p.patient.id,
        role="assistant",
        content=text,
        intent=meta.get("intent", "action_result"),
        counts_towards_limit=False,
        meta=meta,
    )
    db.add(reply)
    db.commit()
    db.refresh(reply)
    return {
        "conversation_id": conv.id,
        "reply": ai_svc.serialize_message(reply),
        "quota": ai_svc.get_quota(db, p.patient.id),
    }
