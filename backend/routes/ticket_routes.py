import uuid
from datetime import datetime
from typing import Optional
from fastapi import APIRouter, HTTPException, Depends
from database import get_db
from models import TicketCreateRequest, TicketUpdateRequest
from auth import get_current_user_from_token
from notifications import dispatch_notification

router = APIRouter(prefix="/api/tickets", tags=["Support Ticket Management"])

AGENT_TICKET_THRESHOLD = 3

def determine_priority(category: str, subject: str, description: str) -> str:
    cat_lower = category.lower()
    text = (subject + " " + description).lower()
    if "emergency" in text or "urgent" in text or "blackout" in text or "no network" in text:
        return "High"
    if cat_lower in ["billing", "network"]:
        return "High"
    elif cat_lower in ["plan", "device"]:
        return "Medium"
    else:
        return "Low"

def assign_ticket_to_best_agent(ticket_id: str, category: str):
    """
    Section 4.2: Automatically assigns a ticket to an available agent whose
    skill matches the category and who has the fewest open tickets.
    If no matching agent available: ticket kept in waiting list.
    """
    with get_db() as conn:
        cursor = conn.cursor()
        
        # Look for agent with matching skill_area, Available status, below threshold, sorted by open_ticket_count ASC
        cursor.execute("""
        SELECT * FROM agent_master 
        WHERE skill_area = ? AND availability_status = 'Available' AND open_ticket_count < ?
        ORDER BY open_ticket_count ASC, agent_id ASC
        LIMIT 1
        """, (category, AGENT_TICKET_THRESHOLD))
        agent = cursor.fetchone()
        
        # If no specific skill agent is available, check for general/Other skill agent as backup
        if not agent:
            cursor.execute("""
            SELECT * FROM agent_master 
            WHERE skill_area = 'Other' AND availability_status = 'Available' AND open_ticket_count < ?
            ORDER BY open_ticket_count ASC, agent_id ASC
            LIMIT 1
            """, (AGENT_TICKET_THRESHOLD,))
            agent = cursor.fetchone()
        
        now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        
        if agent:
            agent_id = agent["agent_id"]
            agent_name = agent["name"]
            new_ticket_count = agent["open_ticket_count"] + 1
            new_availability = "Busy" if new_ticket_count >= AGENT_TICKET_THRESHOLD else "Available"
            
            cursor.execute("""
            UPDATE agent_master 
            SET open_ticket_count = ?, availability_status = ? 
            WHERE agent_id = ?
            """, (new_ticket_count, new_availability, agent_id))
            
            cursor.execute("""
            UPDATE support_ticket
            SET agent_id = ?, status = 'Open', assigned_time = ?, last_updated = ?
            WHERE ticket_id = ?
            """, (agent_id, now_str, now_str, ticket_id))
            
            # Fetch customer ID to dispatch alert
            cursor.execute("SELECT customer_id, subject FROM support_ticket WHERE ticket_id = ?", (ticket_id,))
            t_row = cursor.fetchone()
            cust_id_alert = t_row["customer_id"] if t_row else None
            subj_alert = t_row["subject"] if t_row else ""
                
            result_data = {
                "assigned": True,
                "agent_id": agent_id,
                "agent_name": agent_name,
                "status": "Open"
            }
        else:
            # Error / Waiting condition: No matching agent available (ticket kept in waiting list)
            cursor.execute("""
            UPDATE support_ticket
            SET status = 'Waiting', last_updated = ?
            WHERE ticket_id = ?
            """, (now_str, ticket_id))
            cust_id_alert = None
            
            result_data = {
                "assigned": False,
                "agent_id": None,
                "agent_name": None,
                "status": "Waiting",
                "message": "No matching agent available at this moment. Ticket is kept in priority waiting queue."
            }

    if cust_id_alert:
        dispatch_notification(
            customer_id=cust_id_alert,
            alert_type="Ticket Update",
            message_text=f"Your ticket '{ticket_id}' ({subj_alert}) has been assigned to our support team."
        )

    return result_data

@router.post("")
def raise_ticket(req: TicketCreateRequest, current_user: dict = Depends(get_current_user_from_token)):
    if not req.subject.strip() or not req.description.strip():
        raise HTTPException(status_code=400, detail="Mandatory field empty: Subject and description are required")
    
    valid_categories = ["Billing", "Network", "Plan", "Device", "Other"]
    if req.category not in valid_categories:
        raise HTTPException(status_code=400, detail=f"Invalid category. Must be one of {valid_categories}")
    
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT account_status FROM customer_master WHERE customer_id = ?", (req.customer_id,))
        cust = cursor.fetchone()
        if not cust:
            raise HTTPException(status_code=404, detail="Customer not found")
        if cust["account_status"] != "Active":
            raise HTTPException(status_code=400, detail="Account not active: Inactive or locked accounts cannot raise tickets")
        
        ticket_id = f"TKT-{uuid.uuid4().hex[:6].upper()}"
        priority = determine_priority(req.category, req.subject, req.description)
        now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        
        cursor.execute("""
        INSERT INTO support_ticket
        (ticket_id, customer_id, category, subject, description, priority, status, agent_id, resolution_notes, created_time, last_updated)
        VALUES (?, ?, ?, ?, ?, ?, 'Open', NULL, '', ?, ?)
        """, (ticket_id, req.customer_id, req.category, req.subject, req.description, priority, now_str, now_str))

    # Automatic ticket assignment algorithm (Section 4.2)
    assignment = assign_ticket_to_best_agent(ticket_id, req.category)

    return {
        "message": "Ticket registered successfully",
        "ticket_id": ticket_id,
        "priority": priority,
        "status": assignment["status"],
        "is_assigned": assignment["assigned"],
        "assigned_agent": "Support Team" if assignment["assigned"] else None
    }

@router.put("/status")
def update_ticket_status(req: TicketUpdateRequest, current_user: dict = Depends(get_current_user_from_token)):
    if not req.resolution_notes.strip():
        raise HTTPException(status_code=400, detail="Resolution notes cannot be empty")
    
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM support_ticket WHERE ticket_id = ?", (req.ticket_id,))
        ticket = cursor.fetchone()
        if not ticket:
            raise HTTPException(status_code=404, detail="Ticket not found")
        
        if ticket["status"] == "Closed":
            raise HTTPException(status_code=400, detail="Ticket already closed: Cannot modify closed tickets")
        
        # Verify assignment: Allow assigned agent OR admin
        if current_user["role"] != "Administrator" and ticket["agent_id"] != req.agent_id:
            raise HTTPException(status_code=403, detail="Ticket not assigned to this agent")
        
        now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        resolved_time = now_str if req.new_status in ["Resolved", "Closed"] else ticket["resolved_time"]
        
        # Check workload adjustment
        was_open = ticket["status"] in ["Open", "In Progress", "Waiting"]
        is_closing = req.new_status in ["Resolved", "Closed"]
        was_resolved = ticket["status"] == "Resolved"
        is_reopening = req.new_status in ["Open", "In Progress"]
        
        if was_open and is_closing and ticket["agent_id"]:
            cursor.execute("""
            UPDATE agent_master 
            SET open_ticket_count = MAX(0, open_ticket_count - 1)
            WHERE agent_id = ?
            """, (ticket["agent_id"],))
        elif was_resolved and is_reopening and ticket["agent_id"]:
            cursor.execute("""
            UPDATE agent_master
            SET open_ticket_count = open_ticket_count + 1
            WHERE agent_id = ?
            """, (ticket["agent_id"],))
        
        cursor.execute("""
        UPDATE support_ticket
        SET status = ?, resolution_notes = ?, resolved_time = ?, last_updated = ?
        WHERE ticket_id = ?
        """, (req.new_status, req.resolution_notes, resolved_time, now_str, req.ticket_id))

        agent_availability = None
        if ticket["agent_id"]:
            cursor.execute("SELECT open_ticket_count, availability_status FROM agent_master WHERE agent_id = ?", (ticket["agent_id"],))
            agt_row = cursor.fetchone()
            if agt_row:
                current_count = agt_row["open_ticket_count"]
                current_avail = agt_row["availability_status"]
                if current_count >= AGENT_TICKET_THRESHOLD and current_avail != "Offline":
                    cursor.execute("UPDATE agent_master SET availability_status = 'Busy' WHERE agent_id = ?", (ticket["agent_id"],))
                    agent_availability = "Busy"
                elif current_count < AGENT_TICKET_THRESHOLD and current_avail == "Busy":
                    cursor.execute("UPDATE agent_master SET availability_status = 'Available' WHERE agent_id = ?", (ticket["agent_id"],))
                    agent_availability = "Available"
                else:
                    agent_availability = current_avail

    # Notify customer of status change
    dispatch_notification(
        customer_id=ticket["customer_id"],
        alert_type="Ticket Update",
        message_text=f"Ticket {req.ticket_id} status updated to '{req.new_status}'. Resolution notes: {req.resolution_notes}"
    )

    return {
        "message": "Ticket updated successfully",
        "ticket_id": req.ticket_id,
        "status": req.new_status,
        "resolution_notes": req.resolution_notes,
        "last_updated": now_str,
        "agent_availability": agent_availability
    }

@router.get("/customer/{customer_id}")
def get_customer_tickets(customer_id: str, ticket_id: Optional[str] = None, current_user: dict = Depends(get_current_user_from_token)):
    with get_db() as conn:
        cursor = conn.cursor()
        base_select = """
        SELECT t.ticket_id, t.customer_id, t.category, t.subject, t.description,
               t.priority, t.status, t.resolution_notes, t.created_time,
               t.assigned_time, t.resolved_time, t.last_updated,
               CASE WHEN t.agent_id IS NOT NULL THEN 1 ELSE 0 END as is_assigned
        FROM support_ticket t
        """
        if ticket_id:
            cursor.execute(base_select + "WHERE t.customer_id = ? AND t.ticket_id = ?", (customer_id, ticket_id))
            row = cursor.fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Ticket not found")
            return [dict(row)]
        else:
            cursor.execute(base_select + "WHERE t.customer_id = ? ORDER BY t.created_time DESC", (customer_id,))
            return [dict(r) for r in cursor.fetchall()]

@router.get("/agent/{agent_id}")
def get_agent_tickets(agent_id: str, current_user: dict = Depends(get_current_user_from_token)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
        SELECT t.*, c.name as customer_name, c.phone_no as customer_phone, c.email as customer_email
        FROM support_ticket t
        JOIN customer_master c ON t.customer_id = c.customer_id
        WHERE t.agent_id = ?
        ORDER BY 
            CASE t.priority WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END,
            t.created_time DESC
        """, (agent_id,))
        return [dict(r) for r in cursor.fetchall()]

@router.get("/all")
def get_all_tickets(current_user: dict = Depends(get_current_user_from_token)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("""
        SELECT t.*, c.name as customer_name, a.name as agent_name
        FROM support_ticket t
        JOIN customer_master c ON t.customer_id = c.customer_id
        LEFT JOIN agent_master a ON t.agent_id = a.agent_id
        ORDER BY t.created_time DESC
        """)
        return [dict(r) for r in cursor.fetchall()]
