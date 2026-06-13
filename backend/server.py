from fastapi import FastAPI, APIRouter, Request, Response, HTTPException, Depends
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import uuid
import httpx
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import Optional, List, Dict
from datetime import datetime, timezone, timedelta
from passlib.context import CryptContext
from emergentintegrations.payments.stripe.checkout import StripeCheckout, CheckoutSessionResponse, CheckoutStatusResponse, CheckoutSessionRequest
import jwt

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT config
JWT_SECRET = os.environ.get('JWT_SECRET', 'gazeteci-ai-platform-secret-key-2026')
JWT_ALGORITHM = "HS256"
JWT_EXPIRATION_DAYS = 7

# Password hashing
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# Emergent Auth
EMERGENT_AUTH_URL = "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data"

# Admin credentials
ADMIN_USERNAME = os.environ.get('ADMIN_USERNAME', 'admin')
ADMIN_PASSWORD = os.environ.get('ADMIN_PASSWORD', 'admin')

# Stripe
STRIPE_API_KEY = os.environ.get('STRIPE_API_KEY', '')

# Credit Packages (server-side only, never trust frontend amounts)
CREDIT_PACKAGES = {
    "starter": {"credits": 50, "price": 49.00, "currency": "try", "label": "Başlangıç"},
    "professional": {"credits": 150, "price": 129.00, "currency": "try", "label": "Profesyonel"},
    "enterprise": {"credits": 500, "price": 349.00, "currency": "try", "label": "Kurumsal"},
}

# Default credits for new users
DEFAULT_CREDITS = 50

app = FastAPI()
api_router = APIRouter(prefix="/api")

# =================== MODELS ===================

class UserRegister(BaseModel):
    email: EmailStr
    password: str
    name: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class GoogleSessionExchange(BaseModel):
    session_id: str

class UserResponse(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None
    credits: int = DEFAULT_CREDITS
    auth_type: str = "email"
    created_at: str

class CreditResponse(BaseModel):
    credits: int
    user_id: str

class ProfileUpdate(BaseModel):
    name: Optional[str] = None

class PasswordChange(BaseModel):
    current_password: str
    new_password: str

class CheckoutRequest(BaseModel):
    package_id: str
    origin_url: str

# =================== AUTH HELPERS ===================

def hash_password(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

def create_jwt_token(user_id: str) -> str:
    payload = {
        "user_id": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(days=JWT_EXPIRATION_DAYS),
        "iat": datetime.now(timezone.utc)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(request: Request) -> dict:
    """Extract user from session_token cookie or Authorization header."""
    session_token = request.cookies.get("session_token")
    
    if not session_token:
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            session_token = auth_header.split(" ")[1]
    
    if not session_token:
        raise HTTPException(status_code=401, detail="Kimlik doğrulama gerekli")
    
    # Check session in database
    session_doc = await db.user_sessions.find_one(
        {"session_token": session_token},
        {"_id": 0}
    )
    
    if not session_doc:
        raise HTTPException(status_code=401, detail="Geçersiz oturum")
    
    # Check expiry
    expires_at = session_doc["expires_at"]
    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(expires_at)
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        await db.user_sessions.delete_one({"session_token": session_token})
        raise HTTPException(status_code=401, detail="Oturum süresi doldu")
    
    # Get user
    user_doc = await db.users.find_one(
        {"user_id": session_doc["user_id"]},
        {"_id": 0}
    )
    
    if not user_doc:
        raise HTTPException(status_code=401, detail="Kullanıcı bulunamadı")
    
    return user_doc

async def create_session(user_id: str) -> str:
    """Create a new session for a user."""
    session_token = f"sess_{uuid.uuid4().hex}"
    session_doc = {
        "user_id": user_id,
        "session_token": session_token,
        "expires_at": (datetime.now(timezone.utc) + timedelta(days=JWT_EXPIRATION_DAYS)).isoformat(),
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    await db.user_sessions.insert_one(session_doc)
    return session_token

def set_session_cookie(response: Response, session_token: str):
    """Set httpOnly session cookie."""
    response.set_cookie(
        key="session_token",
        value=session_token,
        httponly=True,
        secure=True,
        samesite="none",
        path="/",
        max_age=JWT_EXPIRATION_DAYS * 24 * 60 * 60
    )

# =================== AUTH ENDPOINTS ===================

@api_router.post("/auth/register")
async def register(user_data: UserRegister, response: Response):
    """Register a new user with email/password."""
    # Check if user exists
    existing_user = await db.users.find_one({"email": user_data.email}, {"_id": 0})
    if existing_user:
        raise HTTPException(status_code=400, detail="Bu e-posta adresi zaten kayıtlı")
    
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    user_doc = {
        "user_id": user_id,
        "email": user_data.email,
        "name": user_data.name,
        "password_hash": hash_password(user_data.password),
        "picture": None,
        "credits": DEFAULT_CREDITS,
        "auth_type": "email",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.users.insert_one(user_doc)
    
    # Create session
    session_token = await create_session(user_id)
    set_session_cookie(response, session_token)
    
    return {
        "user_id": user_id,
        "email": user_data.email,
        "name": user_data.name,
        "picture": None,
        "credits": DEFAULT_CREDITS,
        "auth_type": "email",
        "created_at": user_doc["created_at"]
    }

@api_router.post("/auth/login")
async def login(user_data: UserLogin, response: Response):
    """Login with email/password."""
    user_doc = await db.users.find_one({"email": user_data.email}, {"_id": 0})
    
    if not user_doc:
        raise HTTPException(status_code=401, detail="Geçersiz e-posta veya şifre")
    
    if user_doc.get("auth_type") == "google" and not user_doc.get("password_hash"):
        raise HTTPException(status_code=400, detail="Bu hesap Google ile oluşturulmuş. Lütfen Google ile giriş yapın.")
    
    if not verify_password(user_data.password, user_doc.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Geçersiz e-posta veya şifre")
    
    # Create session
    session_token = await create_session(user_doc["user_id"])
    set_session_cookie(response, session_token)
    
    return {
        "user_id": user_doc["user_id"],
        "email": user_doc["email"],
        "name": user_doc["name"],
        "picture": user_doc.get("picture"),
        "credits": user_doc.get("credits", DEFAULT_CREDITS),
        "auth_type": user_doc.get("auth_type", "email"),
        "created_at": user_doc["created_at"]
    }

@api_router.post("/auth/google-session")
async def google_session_exchange(data: GoogleSessionExchange, response: Response):
    """Exchange Emergent Google OAuth session_id for app session."""
    async with httpx.AsyncClient() as http_client:
        try:
            resp = await http_client.get(
                EMERGENT_AUTH_URL,
                headers={"X-Session-ID": data.session_id}
            )
            if resp.status_code != 200:
                raise HTTPException(status_code=401, detail="Google oturum doğrulaması başarısız")
            
            google_data = resp.json()
        except httpx.RequestError:
            raise HTTPException(status_code=500, detail="Google kimlik doğrulama servisine ulaşılamıyor")
    
    email = google_data.get("email")
    name = google_data.get("name")
    picture = google_data.get("picture")
    
    # Check if user exists
    existing_user = await db.users.find_one({"email": email}, {"_id": 0})
    
    if existing_user:
        # Update existing user
        await db.users.update_one(
            {"email": email},
            {"$set": {"name": name, "picture": picture}}
        )
        user_id = existing_user["user_id"]
        credits = existing_user.get("credits", DEFAULT_CREDITS)
        created_at = existing_user["created_at"]
    else:
        # Create new user
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        user_doc = {
            "user_id": user_id,
            "email": email,
            "name": name,
            "picture": picture,
            "credits": DEFAULT_CREDITS,
            "auth_type": "google",
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.users.insert_one(user_doc)
        credits = DEFAULT_CREDITS
        created_at = user_doc["created_at"]
    
    # Create session
    session_token = await create_session(user_id)
    set_session_cookie(response, session_token)
    
    return {
        "user_id": user_id,
        "email": email,
        "name": name,
        "picture": picture,
        "credits": credits,
        "auth_type": "google",
        "created_at": created_at
    }

@api_router.get("/auth/me")
async def get_me(request: Request):
    """Get current authenticated user."""
    user = await get_current_user(request)
    return {
        "user_id": user["user_id"],
        "email": user["email"],
        "name": user["name"],
        "picture": user.get("picture"),
        "credits": user.get("credits", DEFAULT_CREDITS),
        "auth_type": user.get("auth_type", "email"),
        "created_at": user["created_at"]
    }

@api_router.post("/auth/logout")
async def logout(request: Request, response: Response):
    """Logout current user."""
    session_token = request.cookies.get("session_token")
    if not session_token:
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            session_token = auth_header.split(" ")[1]
    
    if session_token:
        await db.user_sessions.delete_one({"session_token": session_token})
    
    response.delete_cookie(
        key="session_token",
        path="/",
        secure=True,
        samesite="none"
    )
    return {"message": "Çıkış yapıldı"}

# =================== CREDIT ENDPOINTS ===================

@api_router.get("/credits")
async def get_credits(request: Request):
    """Get user credits."""
    user = await get_current_user(request)
    return {
        "credits": user.get("credits", DEFAULT_CREDITS),
        "user_id": user["user_id"]
    }

# =================== USER PROFILE ENDPOINTS ===================

@api_router.put("/user/profile")
async def update_profile(data: ProfileUpdate, request: Request):
    """Update user profile."""
    user = await get_current_user(request)
    updates = {}
    if data.name is not None:
        updates["name"] = data.name
    if not updates:
        raise HTTPException(status_code=400, detail="Guncellenecek alan yok")
    await db.users.update_one({"user_id": user["user_id"]}, {"$set": updates})
    updated = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0, "password_hash": 0})
    return updated

@api_router.put("/user/password")
async def change_password(data: PasswordChange, request: Request):
    """Change user password."""
    user = await get_current_user(request)
    if user.get("auth_type") == "google" and not user.get("password_hash"):
        raise HTTPException(status_code=400, detail="Google hesaplarinda sifre degistirilemez")
    
    user_full = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0})
    if not verify_password(data.current_password, user_full.get("password_hash", "")):
        raise HTTPException(status_code=400, detail="Mevcut sifre hatali")
    
    if len(data.new_password) < 6:
        raise HTTPException(status_code=400, detail="Yeni sifre en az 6 karakter olmali")
    
    await db.users.update_one(
        {"user_id": user["user_id"]},
        {"$set": {"password_hash": hash_password(data.new_password)}}
    )
    return {"message": "Sifre basariyla degistirildi"}

@api_router.delete("/user/account")
async def delete_account(request: Request):
    """Delete user account."""
    user = await get_current_user(request)
    await db.users.delete_one({"user_id": user["user_id"]})
    await db.user_sessions.delete_many({"user_id": user["user_id"]})
    return {"message": "Hesap silindi"}

# =================== STRIPE / CREDIT PURCHASE ENDPOINTS ===================

@api_router.get("/credit-packages")
async def get_credit_packages():
    """Get available credit packages."""
    packages = []
    for pkg_id, pkg in CREDIT_PACKAGES.items():
        packages.append({
            "id": pkg_id,
            "credits": pkg["credits"],
            "price": pkg["price"],
            "currency": pkg["currency"],
            "label": pkg["label"]
        })
    return {"packages": packages}

@api_router.post("/checkout/create")
async def create_checkout(data: CheckoutRequest, request: Request):
    """Create Stripe checkout session for credit purchase."""
    user = await get_current_user(request)
    
    if data.package_id not in CREDIT_PACKAGES:
        raise HTTPException(status_code=400, detail="Gecersiz paket")
    
    package = CREDIT_PACKAGES[data.package_id]
    
    host_url = str(request.base_url).rstrip('/')
    webhook_url = f"{host_url}/api/webhook/stripe"
    
    stripe_checkout = StripeCheckout(api_key=STRIPE_API_KEY, webhook_url=webhook_url)
    
    success_url = f"{data.origin_url}/ayarlar?tab=kredi&session_id={{CHECKOUT_SESSION_ID}}"
    cancel_url = f"{data.origin_url}/ayarlar?tab=kredi"
    
    metadata = {
        "user_id": user["user_id"],
        "package_id": data.package_id,
        "credits": str(package["credits"])
    }
    
    checkout_request = CheckoutSessionRequest(
        amount=float(package["price"]),
        currency=package["currency"],
        success_url=success_url,
        cancel_url=cancel_url,
        metadata=metadata
    )
    
    session = await stripe_checkout.create_checkout_session(checkout_request)
    
    # Create payment transaction record
    await db.payment_transactions.insert_one({
        "transaction_id": f"txn_{uuid.uuid4().hex[:12]}",
        "session_id": session.session_id,
        "user_id": user["user_id"],
        "package_id": data.package_id,
        "amount": package["price"],
        "currency": package["currency"],
        "credits": package["credits"],
        "payment_status": "pending",
        "metadata": metadata,
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    
    return {"url": session.url, "session_id": session.session_id}

@api_router.get("/checkout/status/{session_id}")
async def check_checkout_status(session_id: str, request: Request):
    """Check checkout session status and add credits if paid."""
    user = await get_current_user(request)
    
    # Find transaction
    txn = await db.payment_transactions.find_one(
        {"session_id": session_id, "user_id": user["user_id"]},
        {"_id": 0}
    )
    
    if not txn:
        raise HTTPException(status_code=404, detail="Islem bulunamadi")
    
    # If already processed, return current status
    if txn.get("payment_status") == "paid":
        return {"status": "paid", "credits_added": txn.get("credits", 0), "message": "Odeme zaten islendi"}
    
    host_url = str(request.base_url).rstrip('/')
    webhook_url = f"{host_url}/api/webhook/stripe"
    stripe_checkout = StripeCheckout(api_key=STRIPE_API_KEY, webhook_url=webhook_url)
    
    checkout_status = await stripe_checkout.get_checkout_status(session_id)
    
    if checkout_status.payment_status == "paid":
        # Prevent double-processing
        result = await db.payment_transactions.update_one(
            {"session_id": session_id, "payment_status": {"$ne": "paid"}},
            {"$set": {
                "payment_status": "paid",
                "status": checkout_status.status,
                "paid_at": datetime.now(timezone.utc).isoformat()
            }}
        )
        
        if result.modified_count > 0:
            credits_to_add = txn.get("credits", 0)
            await db.users.update_one(
                {"user_id": user["user_id"]},
                {"$inc": {"credits": credits_to_add}}
            )
            
            # Log activity
            await db.activity_logs.insert_one({
                "log_id": f"log_{uuid.uuid4().hex[:12]}",
                "action": "credit_purchase",
                "details": f"{credits_to_add} kredi satin alindi ({txn.get('package_id')})",
                "actor": user["user_id"],
                "credits_added": credits_to_add,
                "timestamp": datetime.now(timezone.utc).isoformat()
            })
        
        return {"status": "paid", "credits_added": txn.get("credits", 0), "message": "Odeme basarili, krediler eklendi"}
    
    elif checkout_status.status == "expired":
        await db.payment_transactions.update_one(
            {"session_id": session_id},
            {"$set": {"payment_status": "expired", "status": "expired"}}
        )
        return {"status": "expired", "message": "Odeme suresi doldu"}
    
    return {"status": "pending", "message": "Odeme bekleniyor"}

@api_router.post("/webhook/stripe")
async def stripe_webhook(request: Request):
    """Handle Stripe webhooks."""
    body = await request.body()
    signature = request.headers.get("Stripe-Signature", "")
    
    host_url = str(request.base_url).rstrip('/')
    webhook_url = f"{host_url}/api/webhook/stripe"
    stripe_checkout = StripeCheckout(api_key=STRIPE_API_KEY, webhook_url=webhook_url)
    
    try:
        webhook_response = await stripe_checkout.handle_webhook(body, signature)
        
        if webhook_response.payment_status == "paid":
            session_id = webhook_response.session_id
            metadata = webhook_response.metadata
            
            result = await db.payment_transactions.update_one(
                {"session_id": session_id, "payment_status": {"$ne": "paid"}},
                {"$set": {
                    "payment_status": "paid",
                    "status": "complete",
                    "paid_at": datetime.now(timezone.utc).isoformat()
                }}
            )
            
            if result.modified_count > 0 and metadata:
                user_id = metadata.get("user_id")
                credits = int(metadata.get("credits", 0))
                if user_id and credits > 0:
                    await db.users.update_one(
                        {"user_id": user_id},
                        {"$inc": {"credits": credits}}
                    )
        
        return {"status": "ok"}
    except Exception as e:
        logger.error(f"Webhook error: {e}")
        return {"status": "error"}

@api_router.get("/user/transactions")
async def get_user_transactions(request: Request):
    """Get user's payment transactions."""
    user = await get_current_user(request)
    txns = await db.payment_transactions.find(
        {"user_id": user["user_id"]},
        {"_id": 0}
    ).sort("created_at", -1).to_list(50)
    return {"transactions": txns}

# =================== ADMIN MODELS ===================

class AdminLogin(BaseModel):
    username: str
    password: str

class CreditUpdate(BaseModel):
    amount: int  # positive to add, negative to remove

class UserStatusUpdate(BaseModel):
    blocked: bool

class SettingUpdate(BaseModel):
    key: str
    value: str

class PlatformSettingsUpdate(BaseModel):
    site_name: Optional[str] = None
    default_credits: Optional[int] = None
    maintenance_mode: Optional[bool] = None

# =================== ADMIN AUTH ===================

async def get_admin(request: Request):
    """Verify admin session token."""
    admin_token = request.cookies.get("admin_token")
    if not admin_token:
        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            admin_token = auth_header.split(" ")[1]
    
    if not admin_token:
        raise HTTPException(status_code=401, detail="Admin kimlik dogrulama gerekli")
    
    session = await db.admin_sessions.find_one({"token": admin_token}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=401, detail="Gecersiz admin oturumu")
    
    expires_at = session["expires_at"]
    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(expires_at)
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        await db.admin_sessions.delete_one({"token": admin_token})
        raise HTTPException(status_code=401, detail="Admin oturumu suresi doldu")
    
    return {"role": "admin"}

# =================== ADMIN ENDPOINTS ===================

@api_router.post("/admin/login")
async def admin_login(data: AdminLogin, response: Response):
    if data.username != ADMIN_USERNAME or data.password != ADMIN_PASSWORD:
        raise HTTPException(status_code=401, detail="Gecersiz admin bilgileri")
    
    token = f"admin_{uuid.uuid4().hex}"
    await db.admin_sessions.insert_one({
        "token": token,
        "expires_at": (datetime.now(timezone.utc) + timedelta(days=1)).isoformat(),
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    
    response.set_cookie(
        key="admin_token",
        value=token,
        httponly=True,
        secure=True,
        samesite="none",
        path="/",
        max_age=24 * 60 * 60
    )
    return {"message": "Admin girisi basarili", "token": token}

@api_router.get("/admin/me")
async def admin_me(request: Request):
    await get_admin(request)
    return {"role": "admin", "username": ADMIN_USERNAME}

@api_router.post("/admin/logout")
async def admin_logout(request: Request, response: Response):
    admin_token = request.cookies.get("admin_token")
    if admin_token:
        await db.admin_sessions.delete_one({"token": admin_token})
    response.delete_cookie(key="admin_token", path="/", secure=True, samesite="none")
    return {"message": "Admin cikis yapildi"}

@api_router.get("/admin/stats")
async def admin_stats(request: Request):
    await get_admin(request)
    total_users = await db.users.count_documents({})
    blocked_users = await db.users.count_documents({"blocked": True})
    
    pipeline = [{"$group": {"_id": None, "total": {"$sum": "$credits"}}}]
    result = await db.users.aggregate(pipeline).to_list(1)
    total_credits = result[0]["total"] if result else 0
    
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    new_today = await db.users.count_documents({
        "created_at": {"$gte": today_start.isoformat()}
    })
    
    google_users = await db.users.count_documents({"auth_type": "google"})
    email_users = await db.users.count_documents({"auth_type": "email"})
    
    return {
        "total_users": total_users,
        "blocked_users": blocked_users,
        "total_credits": total_credits,
        "new_today": new_today,
        "google_users": google_users,
        "email_users": email_users
    }

@api_router.get("/admin/users")
async def admin_list_users(request: Request):
    await get_admin(request)
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).sort("created_at", -1).to_list(1000)
    return {"users": users}

@api_router.put("/admin/users/{user_id}/credits")
async def admin_update_credits(user_id: str, data: CreditUpdate, request: Request):
    await get_admin(request)
    
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=404, detail="Kullanici bulunamadi")
    
    new_credits = max(0, user.get("credits", 0) + data.amount)
    await db.users.update_one({"user_id": user_id}, {"$set": {"credits": new_credits}})
    
    return {"user_id": user_id, "credits": new_credits}

@api_router.put("/admin/users/{user_id}/status")
async def admin_update_user_status(user_id: str, data: UserStatusUpdate, request: Request):
    await get_admin(request)
    
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=404, detail="Kullanici bulunamadi")
    
    await db.users.update_one({"user_id": user_id}, {"$set": {"blocked": data.blocked}})
    return {"user_id": user_id, "blocked": data.blocked}

@api_router.delete("/admin/users/{user_id}")
async def admin_delete_user(user_id: str, request: Request):
    await get_admin(request)
    
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    if not user:
        raise HTTPException(status_code=404, detail="Kullanici bulunamadi")
    
    await db.users.delete_one({"user_id": user_id})
    await db.user_sessions.delete_many({"user_id": user_id})
    
    return {"message": "Kullanici silindi", "user_id": user_id}

# =================== ADMIN SETTINGS ===================

@api_router.get("/admin/settings")
async def admin_get_settings(request: Request):
    await get_admin(request)
    settings = await db.admin_settings.find({}, {"_id": 0}).to_list(100)
    settings_dict = {s["key"]: s["value"] for s in settings}
    # Defaults
    defaults = {
        "site_name": "GazeteciAI",
        "default_credits": "50",
        "maintenance_mode": "false",
        "openai_api_key": "",
        "stripe_api_key": "",
        "stripe_webhook_secret": "",
        "elevenlabs_api_key": "",
        "custom_api_1_name": "",
        "custom_api_1_key": "",
    }
    for k, v in defaults.items():
        if k not in settings_dict:
            settings_dict[k] = v
    return {"settings": settings_dict}

@api_router.put("/admin/settings")
async def admin_update_setting(data: SettingUpdate, request: Request):
    await get_admin(request)
    await db.admin_settings.update_one(
        {"key": data.key},
        {"$set": {"key": data.key, "value": data.value, "updated_at": datetime.now(timezone.utc).isoformat()}},
        upsert=True
    )
    # Log activity
    await db.activity_logs.insert_one({
        "log_id": f"log_{uuid.uuid4().hex[:12]}",
        "action": "settings_update",
        "details": f"Ayar guncellendi: {data.key}",
        "actor": "admin",
        "timestamp": datetime.now(timezone.utc).isoformat()
    })
    return {"key": data.key, "value": data.value}

@api_router.put("/admin/settings/platform")
async def admin_update_platform_settings(data: PlatformSettingsUpdate, request: Request):
    await get_admin(request)
    updates = data.model_dump(exclude_none=True)
    for key, value in updates.items():
        await db.admin_settings.update_one(
            {"key": key},
            {"$set": {"key": key, "value": str(value), "updated_at": datetime.now(timezone.utc).isoformat()}},
            upsert=True
        )
    return {"updated": list(updates.keys())}

# =================== ACTIVITY LOGS ===================

@api_router.get("/admin/activity-logs")
async def admin_get_activity_logs(request: Request):
    await get_admin(request)
    logs = await db.activity_logs.find({}, {"_id": 0}).sort("timestamp", -1).to_list(200)
    return {"logs": logs}

# =================== USAGE STATS ===================

@api_router.get("/admin/usage-stats")
async def admin_get_usage_stats(request: Request):
    await get_admin(request)
    
    # Tool usage from activity_logs
    tool_pipeline = [
        {"$match": {"action": "tool_usage"}},
        {"$group": {"_id": "$tool_id", "count": {"$sum": 1}, "total_credits": {"$sum": "$credits_used"}}},
        {"$sort": {"count": -1}}
    ]
    tool_stats = await db.activity_logs.aggregate(tool_pipeline).to_list(50)
    
    # Daily usage last 7 days
    seven_days_ago = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
    daily_pipeline = [
        {"$match": {"action": "tool_usage", "timestamp": {"$gte": seven_days_ago}}},
        {"$group": {
            "_id": {"$substr": ["$timestamp", 0, 10]},
            "count": {"$sum": 1},
            "credits": {"$sum": "$credits_used"}
        }},
        {"$sort": {"_id": 1}}
    ]
    daily_stats = await db.activity_logs.aggregate(daily_pipeline).to_list(7)
    
    # Total API calls
    total_api_calls = await db.activity_logs.count_documents({"action": "tool_usage"})
    total_credits_used = 0
    credit_pipeline = [
        {"$match": {"action": "tool_usage"}},
        {"$group": {"_id": None, "total": {"$sum": "$credits_used"}}}
    ]
    credit_result = await db.activity_logs.aggregate(credit_pipeline).to_list(1)
    if credit_result:
        total_credits_used = credit_result[0]["total"]
    
    return {
        "tool_stats": tool_stats,
        "daily_stats": daily_stats,
        "total_api_calls": total_api_calls,
        "total_credits_used": total_credits_used
    }

# =================== SYSTEM HEALTH ===================

@api_router.get("/admin/system-health")
async def admin_system_health(request: Request):
    await get_admin(request)
    
    checks = {}
    
    # MongoDB
    try:
        await db.command("ping")
        checks["mongodb"] = {"status": "ok", "message": "Baglanti aktif"}
    except Exception as e:
        checks["mongodb"] = {"status": "error", "message": str(e)}
    
    # Collections stats
    try:
        user_count = await db.users.count_documents({})
        session_count = await db.user_sessions.count_documents({})
        log_count = await db.activity_logs.count_documents({})
        checks["database_stats"] = {
            "status": "ok",
            "users": user_count,
            "sessions": session_count,
            "activity_logs": log_count
        }
    except Exception as e:
        checks["database_stats"] = {"status": "error", "message": str(e)}
    
    # API Keys status
    settings = await db.admin_settings.find({}, {"_id": 0}).to_list(100)
    settings_dict = {s["key"]: s["value"] for s in settings}
    
    api_checks = {}
    for key_name, label in [("openai_api_key", "OpenAI"), ("stripe_api_key", "Stripe"), ("elevenlabs_api_key", "ElevenLabs")]:
        val = settings_dict.get(key_name, "")
        if val and len(val) > 5:
            api_checks[label] = {"status": "ok", "message": "Key ayarlanmis", "masked": val[:6] + "..." + val[-4:] if len(val) > 10 else "***"}
        else:
            api_checks[label] = {"status": "warning", "message": "Key ayarlanmamis"}
    
    checks["api_keys"] = api_checks
    
    # Server info
    checks["server"] = {
        "status": "ok",
        "uptime": "aktif",
        "python_version": "3.11",
        "framework": "FastAPI"
    }
    
    return {"checks": checks}

# =================== HEALTH ===================

@api_router.get("/")
async def root():
    return {"message": "Gazeteci AI Platform API"}

@api_router.get("/health")
async def health():
    return {"status": "ok"}

# Include router
app.include_router(api_router)

# Include assistant chat router
from assistant_chat import router as assistant_router, init as init_assistant
init_assistant(db, os.environ.get('EMERGENT_LLM_KEY', ''))
app.include_router(assistant_router)

# Include advanced summarization router
from summarize_advanced import router as summarize_router, tts_router, init as init_summarize, init_storage
init_summarize(db, os.environ.get('EMERGENT_LLM_KEY', ''))
app.include_router(summarize_router)
app.include_router(tts_router)

@app.on_event("startup")
async def startup_event():
    try:
        init_storage()
        logger.info("Object storage initialized")
    except Exception as e:
        logger.warning(f"Storage init deferred: {e}")

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
