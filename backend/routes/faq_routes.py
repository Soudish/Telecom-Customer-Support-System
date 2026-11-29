from typing import Optional
from fastapi import APIRouter, HTTPException, Query
from database import get_db

router = APIRouter(prefix="/api/faqs", tags=["FAQ Knowledgebase"])

@router.get("")
def search_faqs(keyword: Optional[str] = Query(None), category: Optional[str] = Query(None)):
    if keyword is not None and not keyword.strip():
        raise HTTPException(status_code=400, detail="Empty keyword: Please enter a valid search term")
    
    with get_db() as conn:
        cursor = conn.cursor()
        query = "SELECT * FROM faq_articles WHERE 1=1"
        params = []
        
        if category and category != "All":
            query += " AND category = ?"
            params.append(category)
            
        if keyword:
            term = f"%{keyword.strip()}%"
            query += " AND (question LIKE ? OR answer LIKE ?)"
            params.extend([term, term])
            
        cursor.execute(query, params)
        results = [dict(r) for r in cursor.fetchall()]
        
        if keyword and len(results) == 0:
            raise HTTPException(status_code=404, detail="No matching results found for the specified keyword")
            
        return results

@router.get("/categories")
def get_categories():
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("SELECT DISTINCT category FROM faq_articles ORDER BY category ASC")
        rows = cursor.fetchall()
        return [r["category"] for r in rows]
