import hashlib
import json
import secrets
import time
from typing import Optional, Dict
from fastapi import HTTPException, status, Header
from database import get_db

# In-memory cache + SQLite persistence so sessions survive uvicorn --reload
ACTIVE_SESSIONS: Dict[str, dict] = {}
SESSION_EXPIRY_SECONDS = 15 * 60  # 15 minutes inactivity timeout

def hash_password(password: str) -> str:
    # Use salted sha256
    salt = "telecom_secure_salt_2026"
    return hashlib.sha256((salt + password).encode("utf-8")).hexdigest()

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return hash_password(plain_password) == hashed_password

def create_session(user_data: dict) -> str:
    token = secrets.token_hex(24)
    now = time.time()
    ACTIVE_SESSIONS[token] = {
        "user": user_data,
        "last_activity": now
    }
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute(
            "INSERT OR REPLACE INTO user_sessions (token, user_json, last_activity) VALUES (?, ?, ?)",
            (token, json.dumps(user_data), now),
        )
    return token

def get_current_user_from_token(authorization: Optional[str] = Header(None)) -> dict:
    if not authorization:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session not found or authorization header missing"
        )
    
    token = authorization.replace("Bearer ", "").strip()
    session = ACTIVE_SESSIONS.get(token)
    if not session:
        with get_db() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT user_json, last_activity FROM user_sessions WHERE token = ?", (token,))
            row = cursor.fetchone()
            if row:
                session = {
                    "user": json.loads(row["user_json"]),
                    "last_activity": row["last_activity"],
                }
                ACTIVE_SESSIONS[token] = session

    if not session:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session not found or already expired"
        )
    
    # Check 15-minute inactivity timeout
    now = time.time()
    if now - session["last_activity"] > SESSION_EXPIRY_SECONDS:
        ACTIVE_SESSIONS.pop(token, None)
        with get_db() as conn:
            conn.cursor().execute("DELETE FROM user_sessions WHERE token = ?", (token,))
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired due to 15 minutes of inactivity. Please log in again."
        )
    
    # Update last activity
    session["last_activity"] = now
    with get_db() as conn:
        conn.cursor().execute("UPDATE user_sessions SET last_activity = ? WHERE token = ?", (now, token))
    return session["user"]

def end_session(authorization: Optional[str] = Header(None)):
    if authorization:
        token = authorization.replace("Bearer ", "").strip()
        ACTIVE_SESSIONS.pop(token, None)
        with get_db() as conn:
            conn.cursor().execute("DELETE FROM user_sessions WHERE token = ?", (token,))
    return {"message": "Session ended successfully"}
