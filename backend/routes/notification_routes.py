from typing import Optional
from fastapi import APIRouter, HTTPException, Depends
from database import get_db
from auth import get_current_user_from_token
from notifications import retry_notification, dispatch_notification

router = APIRouter(prefix="/api/notifications", tags=["Notifications & Alerts"])

@router.get("/customer/{customer_id}")
def get_customer_notifications(customer_id: str, current_user: dict = Depends(get_current_user_from_token)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
        SELECT * FROM notification_log 
        WHERE customer_id = ? 
        ORDER BY sent_time DESC
        """, (customer_id,))
        return [dict(r) for r in cursor.fetchall()]

@router.get("/audit-log")
def get_all_notification_audit_logs(current_user: dict = Depends(get_current_user_from_token)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
        SELECT n.*, c.name as customer_name, c.email, c.phone_no
        FROM notification_log n
        LEFT JOIN customer_master c ON n.customer_id = c.customer_id
        ORDER BY n.sent_time DESC
        LIMIT 100
        """)
        return [dict(r) for r in cursor.fetchall()]

@router.post("/retry/{notification_id}")
def retry_failed_alert(notification_id: str, current_user: dict = Depends(get_current_user_from_token)):
    result = retry_notification(notification_id)
    if not result:
        raise HTTPException(status_code=404, detail="Notification ID not found")
    if result.get("status") == "MaxRetriesReached":
        raise HTTPException(status_code=400, detail="Maximum retry limit (3 retries) reached for this alert")
    return {"message": "Notification retried", "details": result}

@router.patch("/mark-all-read/{customer_id}")
def mark_all_read(customer_id: str, current_user: dict = Depends(get_current_user_from_token)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("UPDATE notification_log SET is_read = 1 WHERE customer_id = ?", (customer_id,))
        return {"message": "Notifications marked as read"}
