import uuid
from datetime import timedelta

from fastapi import APIRouter, Depends, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import audit
from app import serializers as ser
from app.config import get_settings
from app.db import get_db
from app.deps import Principal, get_principal
from app.errors import ApiError, bad_request
from app.models import Hospital, LoginAttempt, OtpChallenge, Patient, User
from app.schemas import OtpRequest, OtpVerify, StaffLogin
from app.security import (
    DUMMY_HASH,
    create_access_token,
    generate_otp,
    hash_otp,
    otp_matches,
    verify_password,
)
from app.timeutil import utcnow

router = APIRouter(prefix="/auth", tags=["auth"])

INVALID_LOGIN = "Invalid username or password."


@router.post("/staff/login")
def staff_login(body: StaffLogin, request: Request, db: Session = Depends(get_db)):
    s = get_settings()
    username = body.username.lower()
    window_start = utcnow() - timedelta(seconds=s.login_window_seconds)
    failures = db.scalar(
        select(func.count(LoginAttempt.id)).where(
            LoginAttempt.username == username, ~LoginAttempt.success, LoginAttempt.at >= window_start
        )
    )
    if failures >= s.login_attempts_per_window:
        raise ApiError(429, "Too many failed sign-in attempts. Try again in a few minutes.")

    user = db.scalar(select(User).where(User.username == username))
    ok = verify_password(body.password, user.password_hash if user else DUMMY_HASH)
    if not ok or user is None or not user.is_active or user.removed_at is not None:
        db.add(LoginAttempt(username=username, success=False))
        db.commit()
        raise ApiError(401, INVALID_LOGIN, "invalid_credentials")
    if user.hospital_id is not None:
        hospital = db.get(Hospital, user.hospital_id)
        if hospital.status == "suspended":
            raise ApiError(403, "This hospital is suspended on the platform.", "hospital_suspended")

    db.add(LoginAttempt(username=username, success=True))
    principal = Principal(kind="staff", role=user.role, user=user)
    audit.record(db, principal, "auth.staff_login", "user", user.id, request=request)
    db.commit()
    token, expires = create_access_token(subject=user.id, kind="staff", role=user.role, hospital_id=user.hospital_id)
    return {"access_token": token, "token_type": "bearer", "expires_in": expires, "user": ser.staff_user(user)}


@router.post("/patient/otp/request")
def otp_request(body: OtpRequest, db: Session = Depends(get_db)):
    s = get_settings()
    now = utcnow()
    recent = db.scalar(
        select(func.count(OtpChallenge.id)).where(
            OtpChallenge.phone == body.phone,
            OtpChallenge.created_at >= now - timedelta(seconds=s.otp_window_seconds),
        )
    )
    if recent >= s.otp_requests_per_window:
        raise ApiError(429, "Too many OTP requests. Please wait a few minutes.")
    # Only the newest challenge for a phone is valid.
    for old in db.scalars(select(OtpChallenge).where(OtpChallenge.phone == body.phone, ~OtpChallenge.consumed)):
        old.consumed = True
    challenge_id = str(uuid.uuid4())
    otp = generate_otp()
    db.add(
        OtpChallenge(
            id=challenge_id,
            phone=body.phone,
            otp_hash=hash_otp(challenge_id, otp),
            expires_at=now + timedelta(seconds=s.otp_ttl_seconds),
        )
    )
    db.commit()
    # No SMS provider exists yet; in demo mode the code is returned so the flow can be exercised.
    return {"challenge_id": challenge_id, "expires_in": s.otp_ttl_seconds, "demo_otp": otp if s.demo_mode else None}


@router.post("/patient/otp/verify")
def otp_verify(body: OtpVerify, request: Request, db: Session = Depends(get_db)):
    s = get_settings()
    challenge = db.scalar(
        select(OtpChallenge)
        .where(OtpChallenge.phone == body.phone, ~OtpChallenge.consumed)
        .order_by(OtpChallenge.created_at.desc())
    )
    if challenge is None or challenge.expires_at < utcnow():
        raise bad_request("OTP expired or not requested. Request a new code.", "otp_expired")
    if not otp_matches(challenge.id, body.otp, challenge.otp_hash):
        challenge.attempts += 1
        if challenge.attempts >= s.otp_max_attempts:
            challenge.consumed = True
        db.commit()
        raise bad_request("Incorrect OTP.", "otp_invalid")

    patient = db.scalar(select(Patient).where(Patient.phone == body.phone))
    is_new = patient is None
    if is_new:
        if not body.full_name:
            # Keep the challenge alive so the client can resubmit with a name.
            raise bad_request("Please tell us your name to create your profile.", "name_required")
        patient = Patient(phone=body.phone, full_name=body.full_name)
        db.add(patient)
        db.flush()
    challenge.consumed = True
    principal = Principal(kind="patient", role="patient", patient=patient)
    audit.record(
        db,
        principal,
        "auth.patient_registered" if is_new else "auth.patient_login",
        "patient",
        patient.id,
        request=request,
    )
    db.commit()
    token, expires = create_access_token(subject=patient.id, kind="patient", role="patient", hospital_id=None)
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in": expires,
        "patient": ser.patient(patient),
        "is_new": is_new,
    }


@router.get("/me")
def me(principal: Principal = Depends(get_principal)):
    if principal.kind == "patient":
        return {"kind": "patient", "patient": ser.patient(principal.patient)}
    return {"kind": "staff", "user": ser.staff_user(principal.user)}
