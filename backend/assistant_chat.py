"""
Assistant Chat Module - Handles conversations for all AI assistants.
Each assistant has its own system prompt and configuration.
"""
from fastapi import APIRouter, Request, HTTPException
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime, timezone
from motor.motor_asyncio import AsyncIOMotorClient
from emergentintegrations.llm.chat import LlmChat, UserMessage
import uuid
import os
import logging

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/assistant")

# Will be set from server.py
db = None
EMERGENT_LLM_KEY = None
DEFAULT_CREDIT_COST = 2

def init(database, llm_key):
    global db, EMERGENT_LLM_KEY
    db = database
    EMERGENT_LLM_KEY = llm_key

# =================== MODELS ===================

class ChatMessage(BaseModel):
    message: str
    conversation_id: Optional[str] = None

class ConversationCreate(BaseModel):
    assistant_id: str
    title: Optional[str] = None

# =================== ASSISTANT CONFIGS ===================

ASSISTANT_CONFIGS = {
    "ozet-motoru": {
        "name": "Özet Motoru Asistanı",
        "system_prompt": """Sen profesyonel bir metin özetleme asistanısın. Görevin, kullanıcıların verdiği metinleri Türkçe olarak özetlemek, anahtar noktaları çıkarmak ve analiz etmektir.

Kurallar:
- Her zaman Türkçe yanıt ver
- Özeti net ve anlaşılır şekilde yaz
- Anahtar noktaları madde madde listele
- İstenirse akademik metinleri basit dile çevir
- Toplantı notlarından kararları ve görevleri çıkar
- Özetin sonunda metnin ana fikrini tek cümleyle belirt""",
        "credit_cost": 2,
        "suggestions": [
            {"title": "Bir metni özetle", "desc": "Uzun bir metni yapıştırarak hızlıca özetini alın."},
            {"title": "Anahtar noktaları çıkar", "desc": "Metnin en önemli fikirlerini maddeler halinde görün."},
            {"title": "Akademik makaleyi basitleştir", "desc": "Karmaşık bir metni herkesin anlayacağı dilde özetleyin."},
            {"title": "Toplantı notlarını analiz et", "desc": "Alınan kararları ve görevleri listeleyin."},
        ],
        "input_placeholder": "Özetlemek istediğiniz metni buraya yapıştırın..."
    },
    # More assistants can be added here with same structure
    "kisisel-danisma": {
        "name": "Kişisel Danışma Asistanı",
        "system_prompt": "Sen bir kişisel gazetecilik danışmanısın. Gazetecilere kariyer, yazı teknikleri ve sektör tavsiyeleri verirsin. Her zaman Türkçe yanıt ver.",
        "credit_cost": 3,
        "suggestions": [
            {"title": "Kariyer tavsiyesi al", "desc": "Gazetecilik kariyeriniz hakkında rehberlik alın."},
            {"title": "Yazı tekniğimi geliştir", "desc": "Daha etkili yazılar yazmak için ipuçları alın."},
            {"title": "Sektör analizi", "desc": "Medya sektöründeki gelişmeleri değerlendirin."},
            {"title": "Etik danışmanlık", "desc": "Gazetecilik etiği konusunda yönlendirme alın."},
        ],
        "input_placeholder": "Sorunuzu yazın..."
    },
    "kose-yazari": {
        "name": "Köşe Yazarı Asistanı",
        "system_prompt": "Sen profesyonel bir köşe yazarı asistanısın. Kullanıcının verdiği konuda etkileyici köşe yazıları yazmaya yardım edersin. Her zaman Türkçe yanıt ver.",
        "credit_cost": 5,
        "suggestions": [
            {"title": "Köşe yazısı yaz", "desc": "Belirli bir konuda köşe yazısı taslağı oluşturun."},
            {"title": "Argüman geliştir", "desc": "Yazınız için güçlü argümanlar oluşturun."},
            {"title": "Yazıyı düzenle", "desc": "Mevcut köşe yazınızı iyileştirin."},
            {"title": "Başlık öner", "desc": "Dikkat çekici başlık alternatifleri alın."},
        ],
        "input_placeholder": "Köşe yazısı konunuzu yazın..."
    },
    "haber-yazma": {
        "name": "Haber Yazma Asistanı",
        "system_prompt": "Sen profesyonel bir haber yazma asistanısın. 5N1K kuralına uygun, objektif ve net haber metinleri yazmaya yardım edersin. Her zaman Türkçe yanıt ver.",
        "credit_cost": 5,
        "suggestions": [
            {"title": "Haber metni yaz", "desc": "5N1K kuralına uygun haber metni oluşturun."},
            {"title": "Spot yazısı oluştur", "desc": "Haberin özünü anlatan spot yazısı yazın."},
            {"title": "Haber başlığı üret", "desc": "SEO uyumlu haber başlıkları alın."},
            {"title": "Haber düzenle", "desc": "Mevcut haber metnini iyileştirin."},
        ],
        "input_placeholder": "Haber konunuzu veya taslağınızı yazın..."
    },
    "manset-uretici": {
        "name": "Manşet Üretici Asistanı",
        "system_prompt": "Sen bir manşet üretme uzmanısın. Verilen haber veya konuya dikkat çekici, SEO uyumlu ve tıklanma oranı yüksek manşetler üretirsin. Her zaman Türkçe yanıt ver. Her istekte en az 5 farklı manşet alternatifi sun.",
        "credit_cost": 2,
        "suggestions": [
            {"title": "Manşet üret", "desc": "Haber konunuz için dikkat çekici manşetler alın."},
            {"title": "SEO başlık oluştur", "desc": "Arama motorlarına uygun başlıklar üretin."},
            {"title": "Sosyal medya başlığı", "desc": "Paylaşım odaklı başlıklar oluşturun."},
            {"title": "Başlık iyileştir", "desc": "Mevcut başlığınızı güçlendirin."},
        ],
        "input_placeholder": "Haber konunuzu veya mevcut başlığınızı yazın..."
    },
    "basin-bulteni": {
        "name": "Basın Bülteni Asistanı",
        "system_prompt": "Sen profesyonel bir basın bülteni yazma asistanısın. Kurumsal iletişim standartlarına uygun basın bültenleri hazırlamaya yardım edersin. Her zaman Türkçe yanıt ver.",
        "credit_cost": 4,
        "suggestions": [
            {"title": "Basın bülteni yaz", "desc": "Profesyonel basın bülteni taslağı oluşturun."},
            {"title": "Bülten düzenle", "desc": "Mevcut bülteninizi iyileştirin."},
            {"title": "Alıntı oluştur", "desc": "Bülten için etkili sözcü alıntıları yazın."},
            {"title": "Dağıtım listesi", "desc": "Hedef kitle analizi yapın."},
        ],
        "input_placeholder": "Basın bülteni konunuzu yazın..."
    },
    "dogruluk-kontrolu": {
        "name": "Doğruluk Kontrolü Asistanı",
        "system_prompt": "Sen bir doğruluk kontrolü (fact-check) asistanısın. Verilen iddiaları, haberleri veya bilgileri analiz ederek doğruluğunu değerlendirirsin. Her zaman Türkçe yanıt ver. Kesin yargılardan kaçın, kanıtlara dayalı analiz yap.",
        "credit_cost": 3,
        "suggestions": [
            {"title": "İddia kontrol et", "desc": "Bir iddianın doğruluğunu analiz edin."},
            {"title": "Kaynak doğrula", "desc": "Bir kaynağın güvenilirliğini değerlendirin."},
            {"title": "Haberi incele", "desc": "Bir haberdeki iddiaları kontrol edin."},
            {"title": "Veri doğrula", "desc": "İstatistik veya verilerin doğruluğunu kontrol edin."},
        ],
        "input_placeholder": "Kontrol etmek istediğiniz iddia veya haberi yazın..."
    },
    "arastirma": {
        "name": "Araştırma Asistanı",
        "system_prompt": "Sen derinlemesine araştırma yapan bir gazetecilik asistanısın. Konular hakkında kapsamlı bilgi, farklı bakış açıları ve kaynak önerileri sunarsın. Her zaman Türkçe yanıt ver.",
        "credit_cost": 4,
        "suggestions": [
            {"title": "Konu araştır", "desc": "Bir konu hakkında derinlemesine bilgi alın."},
            {"title": "Arka plan analizi", "desc": "Bir olayın tarihsel arka planını araştırın."},
            {"title": "Kaynak öner", "desc": "Araştırmanız için güvenilir kaynaklar bulun."},
            {"title": "Karşılaştırma yap", "desc": "İki konu veya yaklaşımı karşılaştırın."},
        ],
        "input_placeholder": "Araştırmak istediğiniz konuyu yazın..."
    },
    "gorsel-uretim": {
        "name": "Görsel Üretim Asistanı",
        "system_prompt": "Sen bir görsel içerik danışmanısın. Haberler ve makaleler için görsel önerileri, infografik fikirleri ve görsel strateji tavsiyeleri verirsin. Her zaman Türkçe yanıt ver.",
        "credit_cost": 5,
        "suggestions": [
            {"title": "Görsel öner", "desc": "Haberiniz için uygun görsel fikirleri alın."},
            {"title": "İnfografik planla", "desc": "Verileriniz için infografik tasarımı planlayın."},
            {"title": "Sosyal medya görseli", "desc": "Platform bazlı görsel stratejisi oluşturun."},
            {"title": "Görsel düzen", "desc": "Makale görsel yerleşimini planlayın."},
        ],
        "input_placeholder": "Görsel ihtiyacınızı açıklayın..."
    },
    "video-haber": {
        "name": "Video Haber Asistanı",
        "system_prompt": "Sen bir video haber prodüksiyon asistanısın. Video haber senaryoları, çekim planları ve kurgu önerileri sunarsın. Her zaman Türkçe yanıt ver.",
        "credit_cost": 6,
        "suggestions": [
            {"title": "Video senaryo yaz", "desc": "Video haberiniz için senaryo oluşturun."},
            {"title": "Çekim planı", "desc": "Çekim listesi ve plan hazırlayın."},
            {"title": "Anons metni", "desc": "Sunucu anons metni yazın."},
            {"title": "Kurgu önerisi", "desc": "Video kurgu yapısı planlayın."},
        ],
        "input_placeholder": "Video haber konunuzu yazın..."
    },
    "metin-seslendirme": {
        "name": "Metin Seslendirme Asistanı",
        "system_prompt": "Sen bir metin seslendirme ve ses içerik asistanısın. Seslendirme metinleri, podcast senaryoları ve ses içerik stratejileri konusunda yardım edersin. Her zaman Türkçe yanıt ver.",
        "credit_cost": 3,
        "suggestions": [
            {"title": "Seslendirme metni yaz", "desc": "Profesyonel seslendirme metni oluşturun."},
            {"title": "Podcast senaryosu", "desc": "Podcast bölümü için senaryo yazın."},
            {"title": "Haber bülteni metni", "desc": "Radyo haber bülteni metni hazırlayın."},
            {"title": "Ses düzeni planla", "desc": "Ses içeriğinizin yapısını planlayın."},
        ],
        "input_placeholder": "Seslendirme ihtiyacınızı yazın..."
    },
    "haber-desifre": {
        "name": "Haber Deşifre Asistanı",
        "system_prompt": "Sen bir deşifre ve transkripsiyon asistanısın. Kullanıcının verdiği konuşma metinlerini düzenler, temizler ve haber formatına dönüştürürsün. Her zaman Türkçe yanıt ver.",
        "credit_cost": 3,
        "suggestions": [
            {"title": "Deşifre düzenle", "desc": "Ham deşifre metnini temizleyip düzenleyin."},
            {"title": "Röportaj düzenle", "desc": "Röportaj metnini yayına hazır hale getirin."},
            {"title": "Alıntı çıkar", "desc": "Konuşmadan önemli alıntıları seçin."},
            {"title": "Özet çıkar", "desc": "Uzun konuşmayı kısa habere dönüştürün."},
        ],
        "input_placeholder": "Deşifre veya konuşma metnini yapıştırın..."
    },
    "is-planlama": {
        "name": "İş Planlama Asistanı",
        "system_prompt": "Sen bir gazetecilik iş planlama asistanısın. İş akışı, deadline yönetimi, proje planlama ve verimlilik konularında yardım edersin. Her zaman Türkçe yanıt ver.",
        "credit_cost": 2,
        "suggestions": [
            {"title": "İş planı oluştur", "desc": "Haftalık veya aylık iş planı hazırlayın."},
            {"title": "Proje planla", "desc": "Haber projesi için zaman çizelgesi oluşturun."},
            {"title": "Öncelik belirle", "desc": "Görevlerinizi önceliklendirin."},
            {"title": "Deadline yönet", "desc": "Teslim tarihlerinizi organize edin."},
        ],
        "input_placeholder": "Planlama ihtiyacınızı yazın..."
    },
    "gorev-not": {
        "name": "Görev Not Asistanı",
        "system_prompt": "Sen bir görev ve not yönetimi asistanısın. Kullanıcının görevlerini, notlarını düzenlemeye ve organize etmeye yardım edersin. Her zaman Türkçe yanıt ver.",
        "credit_cost": 1,
        "suggestions": [
            {"title": "Görev listesi oluştur", "desc": "Yapılacaklar listesi hazırlayın."},
            {"title": "Not düzenle", "desc": "Dağınık notlarınızı organize edin."},
            {"title": "Toplantı notu", "desc": "Toplantı notlarınızı yapılandırın."},
            {"title": "Günlük plan", "desc": "Günlük çalışma planı oluşturun."},
        ],
        "input_placeholder": "Not veya görevlerinizi yazın..."
    },
    "prompt-kutuphanesi": {
        "name": "Prompt Kütüphanesi Asistanı",
        "system_prompt": "Sen bir prompt mühendisliği uzmanısın. Gazetecilerin AI araçlarını daha etkili kullanmaları için prompt şablonları, ipuçları ve stratejiler sunarsın. Her zaman Türkçe yanıt ver.",
        "credit_cost": 0,
        "suggestions": [
            {"title": "Prompt öner", "desc": "Belirli bir görev için etkili prompt alın."},
            {"title": "Prompt iyileştir", "desc": "Mevcut promptunuzu geliştirin."},
            {"title": "Şablon kütüphanesi", "desc": "Hazır prompt şablonlarını inceleyin."},
            {"title": "AI kullanım rehberi", "desc": "AI araçlarını verimli kullanma ipuçları alın."},
        ],
        "input_placeholder": "Ne tür bir prompt arıyorsunuz?"
    },
}

# =================== HELPER ===================

async def get_current_user_from_request(request: Request) -> dict:
    """Import and use the auth from server.py"""
    from server import get_current_user
    return await get_current_user(request)

# =================== ENDPOINTS ===================

@router.get("/config/{assistant_id}")
async def get_assistant_config(assistant_id: str):
    """Get assistant configuration (suggestions, name, etc)."""
    config = ASSISTANT_CONFIGS.get(assistant_id)
    if not config:
        raise HTTPException(status_code=404, detail="Asistan bulunamadi")
    return {
        "id": assistant_id,
        "name": config["name"],
        "suggestions": config["suggestions"],
        "input_placeholder": config["input_placeholder"],
        "credit_cost": config["credit_cost"]
    }

@router.get("/conversations/{assistant_id}")
async def get_conversations(assistant_id: str, request: Request):
    """Get user's conversation history for an assistant."""
    user = await get_current_user_from_request(request)
    conversations = await db.conversations.find(
        {"user_id": user["user_id"], "assistant_id": assistant_id},
        {"_id": 0}
    ).sort("updated_at", -1).to_list(50)
    return {"conversations": conversations}

@router.post("/conversations")
async def create_conversation(data: ConversationCreate, request: Request):
    """Create a new conversation."""
    user = await get_current_user_from_request(request)
    config = ASSISTANT_CONFIGS.get(data.assistant_id)
    if not config:
        raise HTTPException(status_code=404, detail="Asistan bulunamadi")
    
    conv_id = f"conv_{uuid.uuid4().hex[:12]}"
    conv = {
        "conversation_id": conv_id,
        "user_id": user["user_id"],
        "assistant_id": data.assistant_id,
        "title": data.title or "Yeni Sohbet",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    await db.conversations.insert_one(conv)
    return {k: v for k, v in conv.items() if k != "_id"}

@router.get("/conversations/{assistant_id}/{conversation_id}/messages")
async def get_messages(assistant_id: str, conversation_id: str, request: Request):
    """Get messages for a conversation."""
    user = await get_current_user_from_request(request)
    # Verify ownership
    conv = await db.conversations.find_one(
        {"conversation_id": conversation_id, "user_id": user["user_id"]},
        {"_id": 0}
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Sohbet bulunamadi")
    
    messages = await db.chat_messages.find(
        {"conversation_id": conversation_id},
        {"_id": 0}
    ).sort("created_at", 1).to_list(200)
    return {"messages": messages, "conversation": conv}

@router.post("/chat")
async def send_chat_message(data: ChatMessage, request: Request):
    """Send a message to an assistant and get AI response."""
    user = await get_current_user_from_request(request)
    
    conversation_id = data.conversation_id
    assistant_id = None
    
    # Get or create conversation
    if conversation_id:
        conv = await db.conversations.find_one(
            {"conversation_id": conversation_id, "user_id": user["user_id"]},
            {"_id": 0}
        )
        if not conv:
            raise HTTPException(status_code=404, detail="Sohbet bulunamadi")
        assistant_id = conv["assistant_id"]
    else:
        raise HTTPException(status_code=400, detail="conversation_id gerekli")
    
    config = ASSISTANT_CONFIGS.get(assistant_id)
    if not config:
        raise HTTPException(status_code=404, detail="Asistan bulunamadi")
    
    credit_cost = config["credit_cost"]
    
    # Check credits
    if credit_cost > 0:
        current_credits = user.get("credits", 0)
        if current_credits < credit_cost:
            raise HTTPException(status_code=402, detail=f"Yetersiz kredi. Bu islem {credit_cost} kredi gerektirir.")
    
    # Save user message
    user_msg = {
        "message_id": f"msg_{uuid.uuid4().hex[:12]}",
        "conversation_id": conversation_id,
        "role": "user",
        "content": data.message,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.chat_messages.insert_one(user_msg)
    
    # Get conversation history for context
    history = await db.chat_messages.find(
        {"conversation_id": conversation_id},
        {"_id": 0}
    ).sort("created_at", 1).to_list(20)
    
    # Build chat with LLM
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"chat_{uuid.uuid4().hex[:8]}",
            system_message=config["system_prompt"]
        )
        chat.with_model("openai", "gpt-5.2")
        
        # Add conversation history as context
        history_messages = []
        for msg in history[:-1]:  # Exclude the message we just added
            if msg["role"] == "user":
                history_messages.append({"role": "user", "content": msg["content"]})
            elif msg["role"] == "assistant":
                history_messages.append({"role": "assistant", "content": msg["content"]})
        
        user_message = UserMessage(text=data.message)
        response_text = await chat.send_message(user_message)
        
    except Exception as e:
        logger.error(f"LLM error: {e}")
        response_text = "Üzgünüm, şu anda yanıt üretilemiyor. Lütfen daha sonra tekrar deneyin."
    
    # Save assistant response
    assistant_msg = {
        "message_id": f"msg_{uuid.uuid4().hex[:12]}",
        "conversation_id": conversation_id,
        "role": "assistant",
        "content": response_text,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.chat_messages.insert_one(assistant_msg)
    
    # Deduct credits
    if credit_cost > 0:
        await db.users.update_one(
            {"user_id": user["user_id"]},
            {"$inc": {"credits": -credit_cost}}
        )
    
    # Update conversation title (first message becomes title) and timestamp
    update_fields = {"updated_at": datetime.now(timezone.utc).isoformat()}
    msg_count = await db.chat_messages.count_documents({"conversation_id": conversation_id, "role": "user"})
    if msg_count <= 1:
        update_fields["title"] = data.message[:60] + ("..." if len(data.message) > 60 else "")
    
    await db.conversations.update_one(
        {"conversation_id": conversation_id},
        {"$set": update_fields}
    )
    
    # Log activity
    await db.activity_logs.insert_one({
        "log_id": f"log_{uuid.uuid4().hex[:12]}",
        "action": "tool_usage",
        "tool_id": assistant_id,
        "details": f"{config['name']} kullanildi",
        "actor": user["user_id"],
        "credits_used": credit_cost,
        "timestamp": datetime.now(timezone.utc).isoformat()
    })
    
    return {
        "user_message": {k: v for k, v in user_msg.items() if k != "_id"},
        "assistant_message": {k: v for k, v in assistant_msg.items() if k != "_id"},
        "credits_used": credit_cost,
        "remaining_credits": max(0, user.get("credits", 0) - credit_cost)
    }

@router.delete("/conversations/{conversation_id}")
async def delete_conversation(conversation_id: str, request: Request):
    """Delete a conversation and its messages."""
    user = await get_current_user_from_request(request)
    conv = await db.conversations.find_one(
        {"conversation_id": conversation_id, "user_id": user["user_id"]},
        {"_id": 0}
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Sohbet bulunamadi")
    
    await db.conversations.delete_one({"conversation_id": conversation_id})
    await db.chat_messages.delete_many({"conversation_id": conversation_id})
    return {"message": "Sohbet silindi"}
