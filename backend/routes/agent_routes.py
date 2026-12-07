import uuid
from typing import Optional
from fastapi import APIRouter, HTTPException, Depends
from database import get_db
from models import AgentCreateRequest, AgentUpdateRequest
from auth import get_current_user_from_token, hash_password
from routes.ticket_routes import AGENT_TICKET_THRESHOLD

router = APIRouter(prefix="/api/agents", tags=["Agent Management"])

@router.get("")
def list_agents(skill: Optional[str] = None, availability: Optional[str] = None):
    with get_db() as conn:
        cursor = conn.cursor()
        query = "SELECT * FROM agent_master WHERE 1=1"
        params = []
        if skill:
            query += " AND skill_area = ?"
            params.append(skill)
        if availability:
            query += " AND availability_status = ?"
            params.append(availability)
        query += " ORDER BY name ASC"
        cursor.execute(query, params)
        return [dict(r) for r in cursor.fetchall()]

@router.get("/{agent_id}")
def get_agent(agent_id: str):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM agent_master WHERE agent_id = ?", (agent_id,))
        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Agent not found")
        return dict(row)

@router.post("")
def create_agent(req: AgentCreateRequest, current_user: dict = Depends(get_current_user_from_token)):
    if current_user["role"] != "Administrator":
        raise HTTPException(status_code=403, detail="Access denied. Only Administrators can add agents.")
    
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT agent_id FROM agent_master WHERE email = ?", (req.email,))
        if cursor.fetchone():
            raise HTTPException(status_code=400, detail="Duplicate agent: Email already registered for another agent")
        
        agent_id = f"AGT-{uuid.uuid4().hex[:6].upper()}"
        cursor.execute("""
        INSERT INTO agent_master
        (agent_id, name, department, skill_area, phone_no, email, shift, availability_status, open_ticket_count)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
        """, (agent_id, req.name, req.department, req.skill_area, req.phone_no, req.email, req.shift, req.availability_status or "Available"))

        # Also create a user record in customer_master with role 'Support Agent' so they can login!
        cursor.execute("SELECT customer_id FROM customer_master WHERE email = ?", (req.email,))
        if not cursor.fetchone():
            from datetime import datetime
            now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            cursor.execute("""
            INSERT INTO customer_master 
            (customer_id, name, phone_no, email, address, password_hash, role, notification_preference, account_status, failed_login_count, last_updated)
            VALUES (?, ?, ?, ?, 'Telecom NOC Support Desk', ?, 'Support Agent', 'Email', 'Active', 0, ?)
            """, (agent_id, req.name, req.phone_no, req.email, hash_password("agent123"), now_str))

        return {
            "message": "Agent record saved successfully",
            "agent_id": agent_id,
            "name": req.name,
            "department": req.department,
            "skill_area": req.skill_area
        }

@router.put("/{agent_id}")
def update_agent(agent_id: str, req: AgentUpdateRequest, current_user: dict = Depends(get_current_user_from_token)):
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM agent_master WHERE agent_id = ?", (agent_id,))
        existing = cursor.fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Agent not found")
        
        # If updating availability status to Offline, or deactivating, check if agent has open tickets
        new_avail = req.availability_status or existing["availability_status"]
        if new_avail == "Offline" and existing["open_ticket_count"] > 0:
            raise HTTPException(
                status_code=400, 
                detail=f"Agent has {existing['open_ticket_count']} open ticket(s). Reassign or resolve open tickets before marking agent Offline."
            )
        
        if req.email and req.email != existing["email"]:
            cursor.execute("SELECT agent_id FROM agent_master WHERE email = ? AND agent_id != ?", (req.email, agent_id))
            if cursor.fetchone():
                raise HTTPException(status_code=400, detail="Duplicate agent: Email already in use")
        
        cursor.execute("""
        UPDATE agent_master
        SET name = COALESCE(?, name),
            department = COALESCE(?, department),
            skill_area = COALESCE(?, skill_area),
            phone_no = COALESCE(?, phone_no),
            email = COALESCE(?, email),
            shift = COALESCE(?, shift),
            availability_status = ?
        WHERE agent_id = ?
        """, (req.name, req.department, req.skill_area, req.phone_no, req.email, req.shift, new_avail, agent_id))
        
        return {"message": "Agent updated successfully", "agent_id": agent_id}

@router.patch("/{agent_id}/availability")
def set_agent_availability(agent_id: str, status_val: str, current_user: dict = Depends(get_current_user_from_token)):
    if status_val not in ["Available", "Busy", "Offline"]:
        raise HTTPException(status_code=400, detail="Invalid availability status. Must be Available, Busy, or Offline")
    
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM agent_master WHERE agent_id = ?", (agent_id,))
        agent = cursor.fetchone()
        if not agent:
            raise HTTPException(status_code=404, detail="Agent not found")
        
        if status_val == "Available" and agent["open_ticket_count"] >= AGENT_TICKET_THRESHOLD:
            raise HTTPException(
                status_code=400,
                detail=f"Cannot set Available: Agent has reached the workload threshold ({agent['open_ticket_count']}/{AGENT_TICKET_THRESHOLD} open tickets)."
            )

        if status_val == "Offline" and agent["open_ticket_count"] > 0:
            raise HTTPException(
                status_code=400,
                detail=f"Cannot set Offline: Agent has {agent['open_ticket_count']} open ticket(s). Open tickets must be re-assigned or resolved first."
            )
        
        cursor.execute("UPDATE agent_master SET availability_status = ? WHERE agent_id = ?", (status_val, agent_id))
        return {"message": f"Availability set to {status_val}", "agent_id": agent_id, "availability_status": status_val}

@router.delete("/{agent_id}")
def deactivate_agent(agent_id: str, current_user: dict = Depends(get_current_user_from_token)):
    if current_user["role"] != "Administrator":
        raise HTTPException(status_code=403, detail="Access denied. Only Administrators can deactivate agents.")
    
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM agent_master WHERE agent_id = ?", (agent_id,))
        agent = cursor.fetchone()
        if not agent:
            raise HTTPException(status_code=404, detail="Agent not found")
        
        if agent["open_ticket_count"] > 0:
            raise HTTPException(
                status_code=400, 
                detail=f"Agent has open tickets ({agent['open_ticket_count']}). Deactivation denied until all assigned tickets are resolved or reassigned."
            )
        
        cursor.execute("UPDATE agent_master SET availability_status = 'Offline' WHERE agent_id = ?", (agent_id,))
        cursor.execute("UPDATE customer_master SET account_status = 'Inactive' WHERE customer_id = ?", (agent_id,))
        
        return {"message": "Agent deactivated successfully", "agent_id": agent_id}
