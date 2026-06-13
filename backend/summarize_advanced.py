"""
Advanced Summarization Module - URL scraping, file upload, comparative summaries,
templates, history, and Text-to-Speech.
"""
from fastapi import APIRouter, Request, HTTPException, UploadFile, File, Form, Query
from fastapi.responses import Response
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime, timezone
import uuid
import os
import logging
import requests as sync_requests
import httpx
from bs4 import BeautifulSoup
import pdfplumber
import io

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/summarize")

# Will be set from server.py
db = None
EMERGENT_LLM_KEY = None

# Object Storage
STORAGE_URL = "https://integrations.emergentagent.com/objstore/api/v1/storage"
APP_NAME = "gazeteci-ai"
storage_key = None

def init(database, llm_key):
    global db, EMERGENT_LLM_KEY
    db = database
    EMERGENT_LLM_KEY = llm_key

def init_storage():
    global storage_key
    if storage_key:
        return storage_key
    key = os.environ.get("EMERGENT_LLM_KEY", "")
    resp = sync_requests.post(
        f"{STORAGE_URL}/init",
        json={"emergent_key": key},
        timeout=30
    )
    resp.raise_for_status()
    storage_key = resp.json()["storage_key"]
    return storage_key

def put_object(path: str, data: bytes, content_type: str) -> dict:
    key = init_storage()
    resp = sync_requests.put(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": key, "Content-Type": content_type},
        data=data,
        timeout=120
    )
    resp.raise_for_status()
    return resp.json()

# =================== MODELS ===================

class UrlSummarizeRequest(BaseModel):
    url: str
    ozet_turu: str = "tek-paragraf"
    uzunluk: str = "orta"
    uslup: str = "profesyonel"
    dil: str = "turkce"

class ComparativeRequest(BaseModel):
    text1: str
    text2: str
    dil: str = "turkce"

class TemplateRequest(BaseModel):
    template_id: str
    text: str
    dil: str = "turkce"

class TtsRequest(BaseModel):
    text: str
    voice: str = "nova"
    speed: float = 1.0

# =================== AUTH HELPER ===================

async def get_current_user_from_request(request: Request) -> dict:
    from server import get_current_user
    return await get_current_user(request)

# =================== LLM HELPER ===================

async def generate_summary(prompt: str) -> str:
    from emergentintegrations.llm.chat import LlmChat, UserMessage
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"sum_{uuid.uuid4().hex[:8]}",
            system_message="Sen profesyonel bir metin özetleme ve analiz asistanısın. Her zaman Türkçe yanıt ver (çıktı dili farklı belirtilmedikçe)."
        )
        chat.with_model("openai", "gpt-5.2")
        user_message = UserMessage(text=prompt)
        return await chat.send_message(user_message)
    except Exception as e:
        logger.error(f"LLM error: {e}")
        raise HTTPException(status_code=500, detail="Özet oluşturulamadı. Lütfen tekrar deneyin.")

async def deduct_credits(user: dict, cost: int):
    current = user.get("credits", 0)
    if current < cost:
        raise HTTPException(status_code=402, detail=f"Yetersiz kredi. Bu işlem {cost} kredi gerektirir.")
    await db.users.update_one(
        {"user_id": user["user_id"]},
        {"$inc": {"credits": -cost}}
    )

async def save_summary(user_id: str, summary_type: str, source_text: str, result: str, keywords: list, meta: dict = None):
    doc = {
        "summary_id": f"sum_{uuid.uuid4().hex[:12]}",
        "user_id": user_id,
        "type": summary_type,
        "source_preview": source_text[:200] if source_text else "",
        "result": result,
        "keywords": keywords,
        "meta": meta or {},
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.summaries.insert_one(doc)
    return doc["summary_id"]

def parse_summary_response(text: str):
    """Parse LLM response to extract summary and keywords."""
    ozet = text
    keywords = []
    if '---ANAHTAR KELİMELER---' in text:
        parts = text.split('---ANAHTAR KELİMELER---')
        ozet = parts[0].replace('---ÖZET---', '').strip()
        keywords = [k.strip() for k in parts[1].strip().split(',') if k.strip()]
    elif '---ÖZET---' in text:
        ozet = text.replace('---ÖZET---', '').strip()
    return ozet, keywords

def build_summary_prompt(text: str, ozet_turu: str, uzunluk: str, uslup: str, dil: str) -> str:
    turu_map = {'tek-paragraf': 'Tek Paragraf', 'maddeler': 'Madde Madde', 'detayli': 'Detaylı Özet', 'baslik-ozet': 'Başlık + Özet'}
    uzunluk_map = {'kisa': 'Kısa', 'orta': 'Orta', 'uzun': 'Uzun'}
    uslup_map = {'profesyonel': 'Profesyonel', 'basit': 'Basit ve Anlaşılır', 'akademik': 'Akademik', 'gazetecilik': 'Gazetecilik'}
    dil_map = {'turkce': 'Türkçe', 'ingilizce': 'İngilizce', 'almanca': 'Almanca', 'fransizca': 'Fransızca', 'ispanyolca': 'İspanyolca', 'arapca': 'Arapça'}

    return f"""Aşağıdaki metni özetle ve sonunda anahtar kelimeleri listele.

Özet Türü: {turu_map.get(ozet_turu, ozet_turu)}
Uzunluk: {uzunluk_map.get(uzunluk, uzunluk)}
Üslup: {uslup_map.get(uslup, uslup)}
Çıktı Dili: {dil_map.get(dil, dil)}

Lütfen aşağıdaki formatta yanıt ver:
---ÖZET---
(özet metni buraya)
---ANAHTAR KELİMELER---
(virgülle ayrılmış anahtar kelimeler)

Kaynak Metin:
{text}"""

# =================== URL SCRAPING ===================

@router.post("/url")
async def summarize_url(data: UrlSummarizeRequest, request: Request):
    """Scrape a URL and summarize its content."""
    user = await get_current_user_from_request(request)
    await deduct_credits(user, 3)

    # Scrape URL
    try:
        async with httpx.AsyncClient(timeout=20, follow_redirects=True) as client:
            resp = await client.get(data.url, headers={
                "User-Agent": "Mozilla/5.0 (compatible; GazeteciAI/1.0)"
            })
            resp.raise_for_status()
            html = resp.text
    except Exception as e:
        logger.error(f"URL scrape error: {e}")
        raise HTTPException(status_code=400, detail="URL'ye erişilemedi. Lütfen geçerli bir link girin.")

    # Extract text
    soup = BeautifulSoup(html, 'html.parser')
    for tag in soup(['script', 'style', 'nav', 'footer', 'header', 'aside', 'noscript']):
        tag.decompose()

    # Try article body first
    article = soup.find('article') or soup.find('main') or soup.find('body')
    paragraphs = article.find_all('p') if article else soup.find_all('p')
    text = '\n'.join(p.get_text(strip=True) for p in paragraphs if p.get_text(strip=True))

    if len(text) < 50:
        text = soup.get_text(separator='\n', strip=True)

    if len(text) < 50:
        raise HTTPException(status_code=400, detail="Sayfadan yeterli metin çıkarılamadı.")

    # Truncate to ~8000 chars for LLM
    text = text[:8000]

    title = soup.title.string if soup.title else data.url

    prompt = build_summary_prompt(text, data.ozet_turu, data.uzunluk, data.uslup, data.dil)
    result = await generate_summary(prompt)
    ozet, keywords = parse_summary_response(result)

    summary_id = await save_summary(
        user["user_id"], "url", text, ozet, keywords,
        {"url": data.url, "title": str(title)[:200]}
    )

    # Log activity
    await db.activity_logs.insert_one({
        "log_id": f"log_{uuid.uuid4().hex[:12]}",
        "action": "tool_usage",
        "tool_id": "ozet-motoru",
        "details": f"URL özeti: {data.url[:80]}",
        "actor": user["user_id"],
        "credits_used": 3,
        "timestamp": datetime.now(timezone.utc).isoformat()
    })

    return {
        "summary_id": summary_id,
        "title": str(title)[:200],
        "ozet": ozet,
        "keywords": keywords,
        "source_length": len(text),
        "credits_used": 3
    }

# =================== FILE UPLOAD ===================

@router.post("/file")
async def summarize_file(
    request: Request,
    file: UploadFile = File(...),
    ozet_turu: str = Form("tek-paragraf"),
    uzunluk: str = Form("orta"),
    uslup: str = Form("profesyonel"),
    dil: str = Form("turkce")
):
    """Upload a file (PDF, DOCX, TXT) and summarize it."""
    user = await get_current_user_from_request(request)

    # Validate file type
    filename = file.filename or "unknown"
    ext = filename.rsplit('.', 1)[-1].lower() if '.' in filename else ''
    allowed = {'pdf', 'docx', 'txt'}
    if ext not in allowed:
        raise HTTPException(status_code=400, detail=f"Desteklenmeyen dosya formatı. Desteklenen: {', '.join(allowed)}")

    file_data = await file.read()
    if len(file_data) > 10 * 1024 * 1024:  # 10MB limit
        raise HTTPException(status_code=400, detail="Dosya boyutu 10MB'dan büyük olamaz.")

    await deduct_credits(user, 3)

    # Upload to object storage
    storage_path = f"{APP_NAME}/uploads/{user['user_id']}/{uuid.uuid4().hex}.{ext}"
    try:
        content_type_map = {'pdf': 'application/pdf', 'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'txt': 'text/plain'}
        put_object(storage_path, file_data, content_type_map.get(ext, 'application/octet-stream'))
    except Exception as e:
        logger.warning(f"Storage upload failed (non-critical): {e}")

    # Extract text
    text = ""
    try:
        if ext == 'pdf':
            with pdfplumber.open(io.BytesIO(file_data)) as pdf:
                pages_text = []
                for page in pdf.pages[:50]:  # Max 50 pages
                    page_text = page.extract_text()
                    if page_text:
                        pages_text.append(page_text)
                text = '\n'.join(pages_text)
        elif ext == 'docx':
            from docx import Document
            doc = Document(io.BytesIO(file_data))
            text = '\n'.join(p.text for p in doc.paragraphs if p.text.strip())
        elif ext == 'txt':
            text = file_data.decode('utf-8', errors='replace')
    except Exception as e:
        logger.error(f"Text extraction error: {e}")
        raise HTTPException(status_code=400, detail="Dosyadan metin çıkarılamadı.")

    if len(text.strip()) < 30:
        raise HTTPException(status_code=400, detail="Dosyada yeterli metin bulunamadı.")

    text = text[:8000]

    prompt = build_summary_prompt(text, ozet_turu, uzunluk, uslup, dil)
    result = await generate_summary(prompt)
    ozet, keywords = parse_summary_response(result)

    summary_id = await save_summary(
        user["user_id"], "file", text, ozet, keywords,
        {"filename": filename, "file_ext": ext, "storage_path": storage_path}
    )

    await db.activity_logs.insert_one({
        "log_id": f"log_{uuid.uuid4().hex[:12]}",
        "action": "tool_usage",
        "tool_id": "ozet-motoru",
        "details": f"Dosya özeti: {filename}",
        "actor": user["user_id"],
        "credits_used": 3,
        "timestamp": datetime.now(timezone.utc).isoformat()
    })

    return {
        "summary_id": summary_id,
        "filename": filename,
        "ozet": ozet,
        "keywords": keywords,
        "source_length": len(text),
        "credits_used": 3
    }

# =================== COMPARATIVE SUMMARY ===================

@router.post("/comparative")
async def summarize_comparative(data: ComparativeRequest, request: Request):
    """Compare two texts and provide comparative summary."""
    user = await get_current_user_from_request(request)

    if len(data.text1.strip()) < 30 or len(data.text2.strip()) < 30:
        raise HTTPException(status_code=400, detail="Her iki metin de en az 30 karakter olmalıdır.")

    await deduct_credits(user, 4)

    dil_map = {'turkce': 'Türkçe', 'ingilizce': 'İngilizce', 'almanca': 'Almanca', 'fransizca': 'Fransızca'}
    dil_label = dil_map.get(data.dil, data.dil)

    prompt = f"""İki metni karşılaştır ve analiz et. Çıktı dili: {dil_label}

Lütfen şu formatta yanıt ver:
---METİN 1 ÖZETİ---
(1. metnin özeti)
---METİN 2 ÖZETİ---
(2. metnin özeti)
---ORTAK NOKTALAR---
(maddeler halinde ortak noktalar)
---FARKLILIKLAR---
(maddeler halinde farklılıklar)
---GENEL DEĞERLENDİRME---
(kısa bir karşılaştırmalı değerlendirme)
---ANAHTAR KELİMELER---
(virgülle ayrılmış anahtar kelimeler)

Metin 1:
{data.text1[:4000]}

Metin 2:
{data.text2[:4000]}"""

    result = await generate_summary(prompt)

    keywords = []
    if '---ANAHTAR KELİMELER---' in result:
        parts = result.split('---ANAHTAR KELİMELER---')
        keywords = [k.strip() for k in parts[1].strip().split(',') if k.strip()]
        result_text = parts[0].strip()
    else:
        result_text = result

    summary_id = await save_summary(
        user["user_id"], "comparative",
        f"Metin 1: {data.text1[:100]}... | Metin 2: {data.text2[:100]}...",
        result_text, keywords
    )

    await db.activity_logs.insert_one({
        "log_id": f"log_{uuid.uuid4().hex[:12]}",
        "action": "tool_usage",
        "tool_id": "ozet-motoru",
        "details": "Karşılaştırmalı özet",
        "actor": user["user_id"],
        "credits_used": 4,
        "timestamp": datetime.now(timezone.utc).isoformat()
    })

    return {
        "summary_id": summary_id,
        "result": result_text,
        "keywords": keywords,
        "credits_used": 4
    }

# =================== TEMPLATES ===================

TEMPLATES = [
    {
        "id": "haber-ozet",
        "name": "Haber Özeti",
        "description": "5N1K formatında haber özeti oluşturur",
        "icon": "newspaper",
        "prompt_template": "Aşağıdaki haber metnini 5N1K (Kim, Ne, Nerede, Ne zaman, Nasıl, Neden) formatında özetle:\n\n{text}"
    },
    {
        "id": "akademik-ozet",
        "name": "Akademik Özet",
        "description": "Akademik makale formatında özet (Amaç, Yöntem, Bulgular, Sonuç)",
        "icon": "graduation-cap",
        "prompt_template": "Aşağıdaki metni akademik özet formatında özetle (Amaç, Yöntem, Bulgular, Sonuç bölümleriyle):\n\n{text}"
    },
    {
        "id": "basin-ozet",
        "name": "Basın Bülteni Özeti",
        "description": "Basın bülteni tarzında resmi özet",
        "icon": "megaphone",
        "prompt_template": "Aşağıdaki metni basın bülteni formatında özetle. Spot, giriş, detaylar ve kapanış bölümlerini içersin:\n\n{text}"
    },
    {
        "id": "sosyal-medya",
        "name": "Sosyal Medya Özeti",
        "description": "Twitter/X için kısa ve etkili özet",
        "icon": "share-2",
        "prompt_template": "Aşağıdaki metni sosyal medya (Twitter/X) için uygun, 280 karakteri geçmeyen bir şekilde özetle. Hashtag önerileri de ekle:\n\n{text}"
    },
    {
        "id": "toplanti-notu",
        "name": "Toplantı Notu Özeti",
        "description": "Toplantı notlarından karar ve görev çıkarır",
        "icon": "clipboard-list",
        "prompt_template": "Aşağıdaki toplantı notlarını analiz et. Alınan kararları, verilen görevleri ve sonraki adımları maddeler halinde listele:\n\n{text}"
    },
    {
        "id": "roportaj-ozet",
        "name": "Röportaj Özeti",
        "description": "Röportaj metninden önemli alıntı ve noktalar",
        "icon": "mic",
        "prompt_template": "Aşağıdaki röportaj metnini analiz et. Önemli alıntıları, ana temaları ve dikkat çekici ifadeleri belirle:\n\n{text}"
    },
]

@router.get("/templates")
async def get_templates(request: Request):
    """Get available summary templates."""
    await get_current_user_from_request(request)
    return {"templates": [
        {"id": t["id"], "name": t["name"], "description": t["description"], "icon": t["icon"]}
        for t in TEMPLATES
    ]}

@router.post("/from-template")
async def summarize_from_template(data: TemplateRequest, request: Request):
    """Summarize text using a predefined template."""
    user = await get_current_user_from_request(request)

    template = next((t for t in TEMPLATES if t["id"] == data.template_id), None)
    if not template:
        raise HTTPException(status_code=404, detail="Şablon bulunamadı")

    if len(data.text.strip()) < 30:
        raise HTTPException(status_code=400, detail="Metin en az 30 karakter olmalıdır.")

    await deduct_credits(user, 2)

    dil_map = {'turkce': 'Türkçe', 'ingilizce': 'İngilizce', 'almanca': 'Almanca', 'fransizca': 'Fransızca'}
    dil_label = dil_map.get(data.dil, data.dil)

    prompt = template["prompt_template"].replace("{text}", data.text[:6000])
    prompt += f"\n\nÇıktı dili: {dil_label}\n\nYanıtın sonunda anahtar kelimeleri şu formatta ekle:\n---ANAHTAR KELİMELER---\n(virgülle ayrılmış kelimeler)"

    result = await generate_summary(prompt)
    ozet, keywords = parse_summary_response(result)

    summary_id = await save_summary(
        user["user_id"], "template", data.text, ozet, keywords,
        {"template_id": data.template_id, "template_name": template["name"]}
    )

    await db.activity_logs.insert_one({
        "log_id": f"log_{uuid.uuid4().hex[:12]}",
        "action": "tool_usage",
        "tool_id": "ozet-motoru",
        "details": f"Şablon özeti: {template['name']}",
        "actor": user["user_id"],
        "credits_used": 2,
        "timestamp": datetime.now(timezone.utc).isoformat()
    })

    return {
        "summary_id": summary_id,
        "template_name": template["name"],
        "ozet": ozet,
        "keywords": keywords,
        "credits_used": 2
    }

# =================== HISTORY ===================

@router.get("/history")
async def get_summary_history(
    request: Request,
    search: str = Query(None),
    type_filter: str = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100)
):
    """Get user's summary history with search and filter."""
    user = await get_current_user_from_request(request)

    query = {"user_id": user["user_id"]}

    if type_filter and type_filter != "all":
        query["type"] = type_filter

    if search:
        query["$or"] = [
            {"result": {"$regex": search, "$options": "i"}},
            {"source_preview": {"$regex": search, "$options": "i"}},
            {"keywords": {"$regex": search, "$options": "i"}},
            {"meta.title": {"$regex": search, "$options": "i"}},
            {"meta.filename": {"$regex": search, "$options": "i"}},
        ]

    total = await db.summaries.count_documents(query)
    skip = (page - 1) * limit

    summaries = await db.summaries.find(
        query, {"_id": 0}
    ).sort("created_at", -1).skip(skip).limit(limit).to_list(limit)

    return {
        "summaries": summaries,
        "total": total,
        "page": page,
        "pages": max(1, (total + limit - 1) // limit)
    }

@router.delete("/history/{summary_id}")
async def delete_summary(summary_id: str, request: Request):
    """Delete a summary from history."""
    user = await get_current_user_from_request(request)
    result = await db.summaries.delete_one({"summary_id": summary_id, "user_id": user["user_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Özet bulunamadı")
    return {"message": "Özet silindi"}


# =================== TEXT-TO-SPEECH ===================

tts_router = APIRouter(prefix="/api/tts")

@tts_router.post("/generate")
async def generate_tts(data: TtsRequest, request: Request):
    """Generate TTS audio from text."""
    user = await get_current_user_from_request(request)

    if len(data.text.strip()) < 5:
        raise HTTPException(status_code=400, detail="Metin çok kısa.")

    await deduct_credits(user, 2)

    # Split text into chunks of 4096 chars
    text = data.text[:4096]

    try:
        from emergentintegrations.llm.openai import OpenAITextToSpeech
        tts = OpenAITextToSpeech(api_key=EMERGENT_LLM_KEY)
        audio_bytes = await tts.generate_speech(
            text=text,
            model="tts-1",
            voice=data.voice,
            speed=data.speed,
            response_format="mp3"
        )
    except Exception as e:
        logger.error(f"TTS error: {e}")
        # Refund credits on failure
        await db.users.update_one(
            {"user_id": user["user_id"]},
            {"$inc": {"credits": 2}}
        )
        raise HTTPException(status_code=500, detail="Ses oluşturulamadı. Lütfen tekrar deneyin.")

    await db.activity_logs.insert_one({
        "log_id": f"log_{uuid.uuid4().hex[:12]}",
        "action": "tool_usage",
        "tool_id": "ozet-motoru",
        "details": "Sesli okuma (TTS)",
        "actor": user["user_id"],
        "credits_used": 2,
        "timestamp": datetime.now(timezone.utc).isoformat()
    })

    return Response(
        content=audio_bytes,
        media_type="audio/mpeg",
        headers={"Content-Disposition": "inline; filename=ozet_ses.mp3"}
    )
