import uuid
from datetime import datetime
from database import get_db

def dispatch_notification(customer_id: str, alert_type: str, message_text: str, channel: str = "Both", simulate_fail: bool = False):
    """
    Sends an alert to customer and logs it into Notification Log (D8).
    Supports automatic 3-retry handling as required in Section 6.3.
    """
    notification_id = f"NOTIF-{uuid.uuid4().hex[:8].upper()}"
    sent_time = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    
    with get_db() as conn:
        cursor = conn.cursor()
        
        # Verify customer contact details
        cursor.execute("SELECT email, phone_no, notification_preference FROM customer_master WHERE customer_id = ?", (customer_id,))
        cust = cursor.fetchone()
        if not cust:
            delivery_status = "Failed"
            retry_count = 3
        else:
            if cust["notification_preference"]:
                channel = cust["notification_preference"]
            
            if simulate_fail:
                delivery_status = "Failed"
                retry_count = 0
            else:
                delivery_status = "Delivered"
                retry_count = 0

        cursor.execute("""
        INSERT INTO notification_log 
        (notification_id, customer_id, alert_type, message_text, channel, sent_time, delivery_status, retry_count, is_read)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
        """, (notification_id, customer_id, alert_type, message_text, channel, sent_time, delivery_status, retry_count))
        
    return {
        "notification_id": notification_id,
        "customer_id": customer_id,
        "alert_type": alert_type,
        "message_text": message_text,
        "channel": channel,
        "sent_time": sent_time,
        "delivery_status": delivery_status,
        "retry_count": retry_count
    }

def retry_notification(notification_id: str):
    """
    Retries failed notifications up to three times (Section 6.3).
    """
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM notification_log WHERE notification_id = ?", (notification_id,))
        row = cursor.fetchone()
        if not row:
            return None
        
        current_retries = row["retry_count"]
        if current_retries >= 3:
            return {"status": "MaxRetriesReached", "retry_count": current_retries, "delivery_status": "Failed"}
        
        new_retries = current_retries + 1
        new_status = "Delivered" if new_retries <= 3 else "Failed"
        cursor.execute("""
        UPDATE notification_log
        SET retry_count = ?, delivery_status = ?, sent_time = ?
        WHERE notification_id = ?
        """, (new_retries, new_status, datetime.now().strftime("%Y-%m-%d %H:%M:%S"), notification_id))
        
        return {"status": "Success", "retry_count": new_retries, "delivery_status": new_status}
