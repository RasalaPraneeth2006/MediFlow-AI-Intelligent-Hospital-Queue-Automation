import hashlib
import hmac
import secrets
from datetime import timedelta

import bcrypt
import jwt

from app.config import get_settings
from app.timeutil import utcnow


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode(), hashed.encode())
    except ValueError:
        return False


# Precomputed so unknown usernames take the same time as wrong passwords.
DUMMY_HASH = hash_password("timing-equaliser")


def generate_otp() -> str:
    return f"{secrets.randbelow(10**6):06d}"


def hash_otp(challenge_id: str, otp: str) -> str:
    key = get_settings().jwt_secret.encode()
    return hmac.new(key, f"{challenge_id}:{otp}".encode(), hashlib.sha256).hexdigest()


def otp_matches(challenge_id: str, otp: str, stored: str) -> bool:
    return hmac.compare_digest(hash_otp(challenge_id, otp), stored)


def create_access_token(*, subject: int, kind: str, role: str, hospital_id: int | None) -> tuple[str, int]:
    s = get_settings()
    expires = s.access_token_minutes * 60
    now = utcnow()
    payload = {
        "sub": str(subject),
        "kind": kind,
        "role": role,
        "hid": hospital_id,
        "iat": now,
        "exp": now + timedelta(seconds=expires),
    }
    return jwt.encode(payload, s.jwt_secret, algorithm=s.jwt_algorithm), expires


def decode_access_token(token: str) -> dict:
    s = get_settings()
    return jwt.decode(token, s.jwt_secret, algorithms=[s.jwt_algorithm])
