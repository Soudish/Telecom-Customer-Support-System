from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from database import init_db, get_db
from seed_data import seed
from auth import get_current_user_from_token

# Import routers
from routes.auth_routes import router as auth_router
from routes.plan_routes import router as plan_router
from routes.billing_routes import router as billing_router
from routes.ticket_routes import router as ticket_router
from routes.usage_routes import router as usage_router
from routes.agent_routes import router as agent_router
from routes.notification_routes import router as notification_router
from routes.faq_routes import router as faq_router
from routes.ai_routes import router as ai_router
from routes.razorpay_routes import router as razorpay_router

app = FastAPI(
    title="Telecom Customer Support System API",
    description="Backend API for the Telecom Customer Support System, providing endpoints for authentication, plan management, billing, ticketing, usage tracking, agent management, notifications, FAQs, and AI-powered support.",
    version="1.0.0"
)

# Enable CORS for local Vite development and static frontends
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Startup event: Initialize and seed database
@app.on_event("startup")
def on_startup():
    init_db()
    seed()

# Include Routers
app.include_router(auth_router)
app.include_router(plan_router)
app.include_router(billing_router)
app.include_router(ticket_router)
app.include_router(usage_router)
app.include_router(agent_router)
app.include_router(notification_router)
app.include_router(faq_router)
app.include_router(ai_router)
app.include_router(razorpay_router)

@app.get("/api/health")
def health():
    return {
        "status": "healthy",
        "system": "Telecom Customer Support System",
        "author": "Soudish Laha"
    }

@app.get("/api/admin/stats")
def get_admin_stats(current_user: dict = Depends(get_current_user_from_token)):
    if current_user["role"] != "Administrator":
        raise HTTPException(status_code=403, detail="Access denied")
        
    with get_db() as conn:
        cursor = conn.cursor()
        
        cursor.execute("SELECT COUNT(*) as count FROM customer_master WHERE role = 'Customer'")
        total_customers = cursor.fetchone()["count"]
        
        cursor.execute("SELECT COUNT(*) as count FROM service_plan_master WHERE plan_status = 'Active'")
        active_plans = cursor.fetchone()["count"]
        
        cursor.execute("SELECT COUNT(*) as count FROM support_ticket WHERE status IN ('Open', 'In Progress', 'Waiting')")
        open_tickets = cursor.fetchone()["count"]
        
        cursor.execute("SELECT COUNT(*) as count FROM support_ticket WHERE status IN ('Resolved', 'Closed')")
        resolved_tickets = cursor.fetchone()["count"]
        
        cursor.execute("SELECT COUNT(*) as count FROM agent_master WHERE availability_status = 'Available'")
        available_agents = cursor.fetchone()["count"]
        
        cursor.execute("SELECT SUM(amount) as total_rev FROM payment_master WHERE payment_status = 'Success'")
        total_revenue = cursor.fetchone()["total_rev"] or 0.0
        
        cursor.execute("SELECT COUNT(*) as count FROM bill_master WHERE payment_status = 'Unpaid'")
        pending_bills = cursor.fetchone()["count"]
        
        return {
            "total_customers": total_customers,
            "active_plans": active_plans,
            "open_tickets": open_tickets,
            "resolved_tickets": resolved_tickets,
            "available_agents": available_agents,
            "total_revenue": round(total_revenue, 2),
            "pending_bills": pending_bills
        }

import os
from fastapi.staticfiles import StaticFiles

frontend_dist = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "frontend", "dist"))
if os.path.exists(frontend_dist):
    app.mount("/", StaticFiles(directory=frontend_dist, html=True), name="frontend")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
