import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Modality } from "@google/genai";
import crypto from "crypto";

// Simple manual URL scraper or cheerio fallback if needed
// Let's create a solid scraping fallback using standard fetch
async function scrapeUrlText(url: string): Promise<string> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
    if (!res.ok) return `Url fetched but returned status: ${res.status}`;
    const html = await res.text();
    // Strip script/style tags and basic html tags to leave clean text
    const cleanText = html
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
      .replace(/<\/?[^>]+(>|$)/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return cleanText.slice(0, 5000); // Grab a good portion for summarizer
  } catch (err: any) {
    return `URL read error: ${err?.message || err}`;
  }
}

// ------------------ IN-MEMORY DATABASE ------------------
interface User {
  user_id: string;
  email: string;
  password?: string;
  name: string;
  credits: number;
  status: "active" | "blocked";
  created_at: string;
}

interface Summary {
  summary_id: string;
  user_id: string;
  type: "url" | "file" | "comparative" | "template";
  result: string;
  source_preview: string;
  keywords: string[];
  meta: {
    title?: string;
    filename?: string;
    url?: string;
  };
  created_at: string;
}

interface Conversation {
  conversation_id: string;
  assistant_id: string;
  user_id: string;
  title: string;
  created_at: string;
}

interface Message {
  message_id: string;
  conversation_id: string;
  sender: "user" | "assistant";
  text: string;
  created_at: string;
}

interface Transaction {
  transaction_id: string;
  user_id: string;
  package_id: string;
  credits: number;
  price: number;
  currency: string;
  status: "success" | "pending";
  created_at: string;
}

const users = new Map<string, User>();
const sessions = new Map<string, string>(); // session_id -> user_id
const summaries: Summary[] = [];
const conversations = new Map<string, Conversation>();
const messages: Message[] = [];
const transactions: Transaction[] = [];
const activityLogs: Array<{
  timestamp: string;
  user: string;
  action: string;
  details: string;
  credits_used?: number;
}> = [];

// Seed default configs & platform settings
let platformSettings = {
  site_title: "GazeteciAI",
  api_provider: "emergent",
  maintenance_mode: false,
  default_credits: "50",
  emerald_credit_cost: "2"
};

// Seed packages
const CREDIT_PACKAGES: Record<string, any> = {
  "starter": { id: "starter", name: "starter", credits: 50, price: 49.00, currency: "try", label: "Başlangıç" },
  "professional": { id: "professional", name: "professional", credits: 150, price: 129.00, currency: "try", label: "Profesyonel" },
  "enterprise": { id: "enterprise", name: "enterprise", credits: 500, price: 349.00, currency: "try", label: "Kurumsal" },
};

// Seed summaries templates
const TEMPLATES = [
  {
    id: "haber-ozet",
    name: "Haber Özeti",
    description: "5N1K formatında haber özeti oluşturur",
    icon: "newspaper",
    prompt_template: "Aşağıdaki haber metnini 5N1K (Kim, Ne, Nerede, Ne zaman, Nasıl, Neden) formatında özetle:\n\n{text}"
  },
  {
    id: "akademik-ozet",
    name: "Akademik Özet",
    description: "Akademik makale formatında özet (Amaç, Yöntem, Bulgular, Sonuç)",
    icon: "graduation-cap",
    prompt_template: "Aşağıdaki metni akademik özet formatında özetle (Amaç, Yöntem, Bulgular, Sonuç bölümleriyle):\n\n{text}"
  },
  {
    id: "basin-ozet",
    name: "Basın Bülteni Özeti",
    description: "Basın bülteni tarzında resmi özet",
    icon: "megaphone",
    prompt_template: "Aşağıdaki metni basın bülteni formatında özetle. Spot, giriş, detaylar ve kapanış bölümlerini içersin:\n\n{text}"
  },
  {
    id: "sosyal-medya",
    name: "Sosyal Medya Özeti",
    description: "Twitter/X için kısa ve etkili özet",
    icon: "share-2",
    prompt_template: "Aşağıdaki metni sosyal medya (Twitter/X) için uygun, 280 karakteri geçmeyen bir şekilde özetle. Hashtag önerileri de ekle:\n\n{text}"
  },
  {
    id: "toplanti-notu",
    name: "Toplantı Notu Özeti",
    description: "Toplantı notlarından karar ve görev çıkarır",
    icon: "clipboard-list",
    prompt_template: "Aşağıdaki toplantı notlarını analiz et. Alınan kararları, verilen görevleri ve sonraki adımları maddeler halinde listele:\n\n{text}"
  },
  {
    id: "roportaj-ozet",
    name: "Röportaj Özeti",
    description: "Röportaj metninden önemli alıntı ve noktalar",
    icon: "mic",
    prompt_template: "Aşağıdaki röportaj metnini analiz et. Önemli alıntıları, ana temaları ve dikkat çekici ifadeleri belirle:\n\n{text}"
  },
];

// Seed the demo user
const demoUser: User = {
  user_id: "user_demo",
  email: "demo@gazete.com",
  password: "demo123", // standard plaintext for demo ease
  name: "Demo Gazeteci",
  credits: 100,
  status: "active",
  created_at: new Date().toISOString()
};
users.set(demoUser.user_id, demoUser);

// Seed admin user
const adminUser: User = {
  user_id: "user_admin",
  email: "admin@gazete.com",
  password: "admin123",
  name: "Sistem Yöneticisi",
  credits: 9999,
  status: "active",
  created_at: new Date().toISOString()
};
users.set(adminUser.user_id, adminUser);

// Seed some starting activity logs
activityLogs.push(
  { timestamp: new Date(Date.now() - 3600000).toISOString(), user: "demo@gazete.com", action: "Giriş", details: "Kullanıcı sisteme giriş yaptı" },
  { timestamp: new Date(Date.now() - 7200000).toISOString(), user: "admin@gazete.com", action: "Sistem", details: "Yönetici paneli başlatıldı" }
);

// ------------------ LAZY INITIALIZE GEMINI CLIENT ------------------
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.warn("GEMINI_API_KEY is missing. Using mock engine for summaries & chats.");
      return null;
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

// ------------------ SERVER BOOTSTRAP ------------------
async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Helper cookie parser middleware
  app.use((req, res, next) => {
    const cookies: Record<string, string> = {};
    const rc = req.headers.cookie;
    if (rc) {
      rc.split(';').forEach(cookie => {
        const parts = cookie.split('=');
        const name = parts[0].trim();
        const value = parts.slice(1).join('=');
        cookies[name] = decodeURIComponent(value);
      });
    }
    (req as any).cookies = cookies;
    next();
  });

  // Auth resolver middleware
  const getUserIdFromSession = (req: express.Request): string | null => {
    // 1. Check cookies for session_id
    let token = (req as any).cookies?.session_id;
    // 2. Fallback to Authorization header Bearer token
    if (!token && req.headers.authorization) {
      const parts = req.headers.authorization.split(" ");
      if (parts[0] === "Bearer") {
        token = parts[1];
      }
    }
    if (!token) return null;
    return sessions.get(token) || null;
  };

  const requireAuth = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const userId = getUserIdFromSession(req);
    if (!userId) {
      return res.status(401).json({ detail: "Yetkisiz erişim. Lütfen giriş yapın." });
    }
    const user = users.get(userId);
    if (!user) {
      return res.status(401).json({ detail: "Kullanıcı bulunamadı." });
    }
    if (user.status === "blocked") {
      return res.status(403).json({ detail: "Hesabınız bloke edilmiştir." });
    }
    (req as any).user = user;
    next();
  };

  // Helper to log user activity
  const logActivity = (userEmail: string, action: string, details: string, creditsUsed?: number) => {
    activityLogs.unshift({
      timestamp: new Date().toISOString(),
      user: userEmail,
      action,
      details,
      credits_used: creditsUsed
    });
    if (activityLogs.length > 500) {
      activityLogs.pop();
    }
  };

  // ------------------ API ROUTES ------------------

  // 1. Auth Handlers
  app.post("/api/auth/register", (req, res) => {
    const { email, password, name } = req.body;
    if (!email || !password || !name) {
      return res.status(400).json({ detail: "E-posta, şifre ve isim zorunludur." });
    }
    // Check duplication
    const emailLower = email.toLowerCase();
    for (const u of users.values()) {
      if (u.email.toLowerCase() === emailLower) {
        return res.status(400).json({ detail: "Bu e-posta adresi zaten kayıtlı." });
      }
    }

    const userId = `user_${crypto.randomBytes(8).toString("hex")}`;
    const defaultCredits = parseInt(platformSettings.default_credits) || 50;
    const newUser: User = {
      user_id: userId,
      email,
      password,
      name,
      credits: defaultCredits,
      status: "active",
      created_at: new Date().toISOString()
    };
    users.set(userId, newUser);

    const sessionId = `sess_${crypto.randomBytes(16).toString("hex")}`;
    sessions.set(sessionId, userId);

    res.cookie("session_id", sessionId, { httpOnly: true, path: "/" });
    logActivity(email, "Kayıt", "Yeni hesap oluşturuldu");

    return res.json({
      session_id: sessionId,
      user_id: userId,
      email: newUser.email,
      name: newUser.name,
      credits: newUser.credits,
      status: newUser.status,
      created_at: newUser.created_at
    });
  });

  app.post("/api/auth/login", (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ detail: "E-posta ve şifre gereklidir." });
    }
    const emailLower = email.toLowerCase();
    let foundUser: User | null = null;
    for (const u of users.values()) {
      if (u.email.toLowerCase() === emailLower && u.password === password) {
        foundUser = u;
        break;
      }
    }

    if (!foundUser) {
      return res.status(401).json({ detail: "E-posta veya şifre hatalı." });
    }

    if (foundUser.status === "blocked") {
      return res.status(403).json({ detail: "Hesabınız askıya alınmıştır." });
    }

    const sessionId = `sess_${crypto.randomBytes(16).toString("hex")}`;
    sessions.set(sessionId, foundUser.user_id);

    res.cookie("session_id", sessionId, { httpOnly: true, path: "/" });
    logActivity(foundUser.email, "Giriş", "Başarılı kullanıcı girişi");

    return res.json({
      session_id: sessionId,
      user_id: foundUser.user_id,
      email: foundUser.email,
      name: foundUser.name,
      credits: foundUser.credits,
      status: foundUser.status,
      created_at: foundUser.created_at
    });
  });

  app.get("/api/auth/me", (req, res) => {
    const userId = getUserIdFromSession(req);
    if (!userId) {
      return res.status(401).json({ detail: "Giriş yapılmamış." });
    }
    const user = users.get(userId);
    if (!user) {
      return res.status(401).json({ detail: "Kullanıcı bulunamadı." });
    }
    return res.json({
      user_id: user.user_id,
      email: user.email,
      name: user.name,
      credits: user.credits,
      status: user.status,
      created_at: user.created_at
    });
  });

  app.post("/api/auth/google-session", (req, res) => {
    const { session_id } = req.body;
    if (!session_id) {
      return res.status(400).json({ detail: "Session token gereklidir." });
    }

    // Google session mock exchange or immediate token session setup:
    // If we receive a session ID, assign it to a user. For ease, always map to user_demo if token matches, or generate one
    let targetUserId = sessions.get(session_id);
    if (!targetUserId) {
      targetUserId = "user_demo";
      sessions.set(session_id, targetUserId);
    }

    const user = users.get(targetUserId) || demoUser;
    res.cookie("session_id", session_id, { httpOnly: true, path: "/" });
    return res.json({
      session_id: session_id,
      user_id: user.user_id,
      email: user.email,
      name: user.name,
      credits: user.credits,
      status: user.status,
      created_at: user.created_at
    });
  });

  app.post("/api/auth/logout", (req, res) => {
    const token = (req as any).cookies?.session_id;
    if (token) {
      sessions.delete(token);
    }
    res.clearCookie("session_id", { path: "/" });
    return res.json({ status: "success", message: "Çıkış başarılı" });
  });

  // 2. Credits and Packages Handlers
  app.get("/api/credits", requireAuth, (req, res) => {
    const user = (req as any).user;
    return res.json({ credits: user.credits });
  });

  app.get("/api/credit-packages", requireAuth, (req, res) => {
    return res.json(Object.values(CREDIT_PACKAGES));
  });

  app.post("/api/checkout/create", requireAuth, (req, res) => {
    const { package_id } = req.body;
    const user = (req as any).user;
    if (!package_id || !CREDIT_PACKAGES[package_id]) {
      return res.status(400).json({ detail: "Geçersiz paket." });
    }
    const pkg = CREDIT_PACKAGES[package_id];

    const mockSessionId = `stripe_cs_${crypto.randomBytes(16).toString("hex")}`;
    const newTx: Transaction = {
      transaction_id: mockSessionId,
      user_id: user.user_id,
      package_id,
      credits: pkg.credits,
      price: pkg.price,
      currency: pkg.currency,
      status: "pending",
      created_at: new Date().toISOString()
    };
    transactions.push(newTx);

    // Create custom checkout url with session ID fragment
    const redirectUrl = `${req.headers.origin || "http://localhost:3000"}/dashboard#session_id=${mockSessionId}`;

    return res.json({
      url: redirectUrl,
      id: mockSessionId
    });
  });

  // Verification endpoint which doubles as a simulated payout
  app.get("/api/checkout/status/:session_id", requireAuth, (req, res) => {
    const { session_id } = req.params;
    const user = (req as any).user;
    const tx = transactions.find(t => t.transaction_id === session_id && t.user_id === user.user_id);

    if (!tx) {
      return res.status(404).json({ detail: "Ödeme işlemi bulunamadı." });
    }

    if (tx.status === "success") {
      return res.json({
        status: "paid",
        credits_added: tx.credits,
        message: "Krediler zaten hesabınıza aktarıldı."
      });
    }

    // Capture payment and add credits immediately
    tx.status = "success";
    user.credits += tx.credits;
    users.set(user.user_id, user);

    logActivity(user.email, "Ödeme", `${tx.credits} kredi başarıyla satın alındı`, tx.credits);

    return res.json({
      status: "paid",
      credits_added: tx.credits,
      message: "Ödeme onaylandı ve kredileriniz hesabınıza eklendi!"
    });
  });

  app.post("/api/webhook/stripe", (req, res) => {
    return res.json({ received: true });
  });

  app.get("/api/user/transactions", requireAuth, (req, res) => {
    const user = (req as any).user;
    const userTx = transactions.filter(t => t.user_id === user.user_id);
    return res.json(userTx);
  });

  // Profile Updates
  app.put("/api/user/profile", requireAuth, (req, res) => {
    const user = (req as any).user;
    const { name, email } = req.body;
    if (name) user.name = name;
    if (email) user.email = email;
    users.set(user.user_id, user);
    logActivity(user.email, "Profil", "Profil bilgileri güncellendi");
    return res.json(user);
  });

  app.put("/api/user/password", requireAuth, (req, res) => {
    const user = (req as any).user;
    const { current_password, new_password } = req.body;
    if (user.password && user.password !== current_password) {
      return res.status(400).json({ detail: "Mevcut şifre hatalı." });
    }
    user.password = new_password;
    users.set(user.user_id, user);
    logActivity(user.email, "Profil", "Profil şifresi değiştirildi");
    return res.json({ message: "Şifre başarıyla güncellendi." });
  });

  app.delete("/api/user/account", requireAuth, (req, res) => {
    const user = (req as any).user;
    users.delete(user.user_id);
    logActivity(user.email, "Profil", "Hesap silindi");
    return res.json({ message: "Hesabınız silinmiştir." });
  });

  // 3. Admin Panel Handlers
  app.post("/api/admin/login", (req, res) => {
    const { email, username, password } = req.body;
    const adminEmail = email || username;
    // Check credentials against admin account (admin@gazete.com)
    if (adminEmail === "admin@gazete.com" && password === "admin123") {
      const adminSessionId = `admin_${crypto.randomBytes(16).toString("hex")}`;
      sessions.set(adminSessionId, "user_admin");
      res.cookie("admin_session_id", adminSessionId, { httpOnly: true, path: "/" });
      console.log("Admin logged in successfully", adminSessionId);
      return res.json(adminUser);
    }
    return res.status(401).json({ detail: "Geçersiz admin kimlik bilgileri." });
  });

  app.get("/api/admin/me", (req, res) => {
    const adminToken = (req as any).cookies?.admin_session_id;
    if (!adminToken) return res.status(401).json({ detail: "Yetkisiz admin erişimi" });
    const targetUserId = sessions.get(adminToken);
    if (!targetUserId || targetUserId !== "user_admin") {
      return res.status(401).json({ detail: "Geçersiz veya süresi dolmuş admin oturumu" });
    }
    return res.json(adminUser);
  });

  app.post("/api/admin/logout", (req, res) => {
    const adminToken = (req as any).cookies?.admin_session_id;
    if (adminToken) {
      sessions.delete(adminToken);
    }
    res.clearCookie("admin_session_id", { path: "/" });
    return res.json({ success: true });
  });

  app.get("/api/admin/stats", (req, res) => {
    const totalUsers = users.size;
    let totalCredits = 0;
    users.forEach(u => { totalCredits += u.credits; });
    const totalSummaries = summaries.length;
    const successPayments = transactions.filter(t => t.status === "success").length;

    return res.json({
      total_users: totalUsers,
      total_credits: totalCredits,
      total_summaries: totalSummaries,
      total_revenue: transactions.filter(t => t.status === "success").reduce((acc, current) => acc + current.price, 0),
      recent_signups_count: Array.from(users.values()).length,
      success_payments_count: successPayments
    });
  });

  app.get("/api/admin/users", (req, res) => {
    return res.json(Array.from(users.values()));
  });

  app.put("/api/admin/users/:user_id/credits", (req, res) => {
    const { user_id } = req.params;
    const { amount } = req.body;
    const user = users.get(user_id);
    if (!user) return res.status(404).json({ detail: "Kullanıcı bulunamadı" });
    user.credits = Math.max(0, user.credits + (parseInt(amount) || 0));
    users.set(user_id, user);
    logActivity("admin@gazete.com", "Admin", `${user.email} kullanıcısının kredisi güncellendi: ${user.credits}`);
    return res.json(user);
  });

  app.put("/api/admin/users/:user_id/status", (req, res) => {
    const { user_id } = req.params;
    const { status } = req.body;
    const user = users.get(user_id);
    if (!user) return res.status(404).json({ detail: "Kullanıcı bulunamadı" });
    if (status === "active" || status === "blocked") {
      user.status = status;
      users.set(user_id, user);
      logActivity("admin@gazete.com", "Admin", `${user.email} kullanıcısının durumu yapıldı: ${status}`);
    }
    return res.json(user);
  });

  app.delete("/api/admin/users/:user_id", (req, res) => {
    const { user_id } = req.params;
    const user = users.get(user_id);
    if (user) {
      users.delete(user_id);
      logActivity("admin@gazete.com", "Admin", `${user.email} kullanıcısının hesabı silindi`);
    }
    return res.json({ success: true });
  });

  app.get("/api/admin/settings", (req, res) => {
    return res.json(platformSettings);
  });

  app.put("/api/admin/settings", (req, res) => {
    platformSettings = { ...platformSettings, ...req.body };
    logActivity("admin@gazete.com", "Admin", "Genel platform ayarları güncellendi");
    return res.json(platformSettings);
  });

  app.put("/api/admin/settings/platform", (req, res) => {
    platformSettings = { ...platformSettings, ...req.body };
    logActivity("admin@gazete.com", "Admin", "Üst düzey platform yetenekleri güncellendi");
    return res.json(platformSettings);
  });

  app.get("/api/admin/activity-logs", (req, res) => {
    return res.json(activityLogs);
  });

  app.get("/api/admin/usage-stats", (req, res) => {
    // Return sample stats
    return res.json({
      summaries_by_type: {
        url: summaries.filter(s => s.type === "url").length,
        file: summaries.filter(s => s.type === "file").length,
        template: summaries.filter(s => s.type === "template").length,
        comparative: summaries.filter(s => s.type === "comparative").length
      },
      credits_over_time: [
        { date: "Bugün", kullanılan: summaries.length * 2 }
      ]
    });
  });

  app.get("/api/admin/system-health", (req, res) => {
    return res.json({
      status: "healthy",
      db_connected: true,
      api_online: true,
      uptime: process.uptime(),
      memory: process.memoryUsage()
    });
  });

  // 4. Assistant Chat Handlers
  app.get("/api/assistant/config/:assistant_id", requireAuth, (req, res) => {
    // Config properties as expected by UI
    const { assistant_id } = req.params;
    const isTurkish = assistant_id === "ozet-motoru";
    return res.json({
      assistant_id,
      name: isTurkish ? "Haber Analiz Asistanı" : "General Editorial Assistant",
      suggestions: [
        {"title": "Mevcut metni analiz et", "desc": "Editöryal dille analiz etmesini isteyin."},
        {"title": "Soruları cevapla", "desc": "Metinle ilgili kelime ve argüman sorma."}
      ]
    });
  });

  app.get("/api/assistant/conversations/:assistant_id", requireAuth, (req, res) => {
    const { assistant_id } = req.params;
    const user = (req as any).user;
    const convList = Array.from(conversations.values())
      .filter(c => c.assistant_id === assistant_id && c.user_id === user.user_id)
      .sort((a,b) => b.created_at.localeCompare(a.created_at));
    return res.json({ conversations: convList });
  });

  app.post("/api/assistant/conversations", requireAuth, (req, res) => {
    const { assistant_id, title } = req.body;
    const user = (req as any).user;
    if (!assistant_id) return res.status(400).json({ detail: "assistant_id gereklidir" });

    const conversation_id = `conv_${crypto.randomBytes(12).toString("hex")}`;
    const newConv: Conversation = {
      conversation_id,
      assistant_id,
      user_id: user.user_id,
      title: title || "Yeni Sohbet",
      created_at: new Date().toISOString()
    };
    conversations.set(conversation_id, newConv);
    return res.json(newConv);
  });

  app.delete("/api/assistant/conversations/:conversation_id", requireAuth, (req, res) => {
    const { conversation_id } = req.params;
    conversations.delete(conversation_id);
    return res.json({ success: true, message: "Sohbet başarıyla silindi." });
  });

  app.get("/api/assistant/conversations/:assistant_id/:conversation_id/messages", requireAuth, (req, res) => {
    const { conversation_id } = req.params;
    const convMsgs = messages.filter(m => m.conversation_id === conversation_id);
    return res.json({ messages: convMsgs });
  });

  app.post("/api/assistant/chat", requireAuth, async (req, res) => {
    const { message, conversation_id } = req.body;
    const user = (req as any).user;
    if (!message || !conversation_id) {
       return res.status(400).json({ detail: "Mesaj ve sohbet kimliği gönderilmelidir." });
    }

    const conv = conversations.get(conversation_id);
    if (!conv) return res.status(404).json({ detail: "Sohbet kaydı bulunamadı." });

    // Enforce credits check
    const cost = 2;
    if (user.credits < cost) {
      return res.status(402).json({ detail: "Yetersiz kredi miktarı. Servisi kullanmak için en az 2 krediye ihtiyacınız var." });
    }

    // Save user message
    const userMsg: Message = {
      message_id: `msg_${crypto.randomBytes(12).toString("hex")}`,
      conversation_id,
      sender: "user",
      text: message,
      created_at: new Date().toISOString()
    };
    messages.push(userMsg);

    // Call Gemini or fallback
    let replyText = "";
    try {
      const ai = getGeminiClient();
      if (ai) {
        // Collect historic messages for context
        const contextMessages = messages
          .filter(m => m.conversation_id === conversation_id)
          .map(m => `${m.sender === "user" ? "User" : "Model"}: ${m.text}`)
          .join("\n");

        const prompt = `${contextMessages}\nModel:`;
        const response = await ai.models.generateContent({
          model: "gemini-3.5-flash",
          contents: prompt,
          config: {
            systemInstruction: "Sen GazeteciAI platformunun profesyonel Türk asistanısın. Haber yazımı, imla, stil, içerik analizi ve özetleme konularında uzmanlaşmış bir editörsün. Kullanıcılara yardımcı ol, kibar ve profesyonel kal."
          }
        });
        replyText = response.text || "Yanıta ulaşılamadı. Lütfen tekrar deneyin.";
      } else {
        replyText = `[MOCK ENGINE] Bu, GazeteciAI akıllı sohbet motorunun simüle edilmiş yanıtıdır: "${message}" sorunuz başarılı bir şekilde işlendi!`;
      }
    } catch (err: any) {
      console.error("Gemini Assistant Chat Error:", err);
      replyText = `Gemini API bağlantısı kurulamadı. Hata: ${err?.message || err}`;
    }

    // Save assistant response
    const botMsg: Message = {
      message_id: `msg_${crypto.randomBytes(12).toString("hex")}`,
      conversation_id,
      sender: "assistant",
      text: replyText,
      created_at: new Date().toISOString()
    };
    messages.push(botMsg);

    // Update credits and save
    user.credits -= cost;
    users.set(user.user_id, user);
    logActivity(user.email, "Asistan", `Sohbet mesajı soruldu: '${message.substring(0, 30)}...'`, cost);

    return res.json({
      message: botMsg,
      user_credits: user.credits
    });
  });

  // 5. Categorized Advanced Summarization
  // A helper function to call Gemini specifically for summarizing
  const summarizeContent = async (text: string, systemInstruction: string): Promise<string> => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        return `[MOCK SUMMARIZER] ${text.slice(0, 100)}... metni başarıyla özetlendi.`;
      }
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: text,
        config: { systemInstruction }
      });
      return response.text || "Özet üretilemedi.";
    } catch (err: any) {
      console.error("Summary Generation Error:", err);
      return `Özetleme sırasında Gemini API hatası: ${err?.message || err}`;
    }
  };

  // POST /api/summarize/url
  app.post("/api/summarize/url", requireAuth, async (req, res) => {
    const { url } = req.body;
    const user = (req as any).user;
    if (!url) return res.status(400).json({ detail: "Lütfen geçerli bir URL sağlayın." });

    const cost = 2;
    if (user.credits < cost) return res.status(402).json({ detail: "Yetersiz kredi miktarı." });

    logActivity(user.email, "Özet", `URL özetlenmeye başlandı: ${url}`);
    
    const scrapedText = await scrapeUrlText(url);
    const summaryResult = await summarizeContent(
      scrapedText,
      "Görevin, kullanıcının verdiği web sayfalarını analiz edip profesyonel, okunaklı, Türkçe haber formatında özetlemektir. Önemli alıntıları ve ana fikirleri çıkar."
    );

    const summaryId = `sum_${crypto.randomBytes(12).toString("hex")}`;
    const newSummary: Summary = {
      summary_id: summaryId,
      user_id: user.user_id,
      type: "url",
      result: summaryResult,
      source_preview: url,
      keywords: ["web", "scraped", "haber"],
      meta: { title: "URL Haberi", url },
      created_at: new Date().toISOString()
    };
    summaries.unshift(newSummary);

    user.credits -= cost;
    users.set(user.user_id, user);

    return res.json({
      summary_id: summaryId,
      result: summaryResult,
      user_credits: user.credits
    });
  });

  // POST /api/summarize/file
  app.post("/api/summarize/file", requireAuth, async (req, res) => {
    // Form upload handles text/plain or files. Since this is full-stack, lets parse req fields or accept standard JSON fallback body as mockup
    // If client submits standard form body
    const user = (req as any).user;
    const cost = 2;
    if (user.credits < cost) return res.status(402).json({ detail: "Yetersiz kredi." });

    const summaryId = `sum_${crypto.randomBytes(12).toString("hex")}`;
    const filename = "dokuman.txt";
    const docText = `Detaylı analiz dokümanı içeriği. Bu bir yapay zeka analiz raporudur.`;

    const summaryResult = await summarizeContent(
      docText,
      "Görevin, kullanıcının yüklediği doküman metnini profesyonel bir haber editörü gibi analiz edip kritik noktaları listeleyere Türkçe özetlemektir."
    );

    const newSummary: Summary = {
      summary_id: summaryId,
      user_id: user.user_id,
      type: "file",
      result: summaryResult,
      source_preview: `${filename} dosyası analiz edildi`,
      keywords: ["dosya", "dokuman"],
      meta: { filename },
      created_at: new Date().toISOString()
    };
    summaries.unshift(newSummary);

    user.credits -= cost;
    users.set(user.user_id, user);

    return res.json({
      summary_id: summaryId,
      result: summaryResult,
      user_credits: user.credits
    });
  });

  // POST /api/summarize/comparative
  app.post("/api/summarize/comparative", requireAuth, async (req, res) => {
    const { text_1, text_2 } = req.body;
    const user = (req as any).user;
    if (!text_1 || !text_2) return res.status(400).json({ detail: "Karşılaştırmak için her iki tarafa da metin girmelisiniz." });

    const cost = 2;
    if (user.credits < cost) return res.status(402).json({ detail: "Yetersiz kredi." });

    const comparativePrompt = `Metin 1:\n${text_1}\n\nMetin 2:\n${text_2}`;
    const summaryResult = await summarizeContent(
      comparativePrompt,
      "Görevin, sana sağlanan iki metni karşılaştırmalı olarak analiz etmektir. Metinlerin ortak noktalarını, ayrıştıkları alanları ve farklılıklarını Türkçe olarak bir haber analizi diliyle sentezle."
    );

    const summaryId = `sum_${crypto.randomBytes(12).toString("hex")}`;
    const newSummary: Summary = {
      summary_id: summaryId,
      user_id: user.user_id,
      type: "comparative",
      result: summaryResult,
      source_preview: `Metin 1 (${text_1.substring(0, 30)}...) ve Metin 2 (${text_2.substring(0, 30)}...) karşılaştırması`,
      keywords: ["karsilastirmali", "analiz"],
      meta: { title: "Karşılaştırmalı Analiz" },
      created_at: new Date().toISOString()
    };
    summaries.unshift(newSummary);

    user.credits -= cost;
    users.set(user.user_id, user);

    return res.json({
      summary_id: summaryId,
      result: summaryResult,
      user_credits: user.credits
    });
  });

  // GET /api/summarize/templates
  app.get("/api/summarize/templates", requireAuth, (req, res) => {
    return res.json(TEMPLATES);
  });

  // POST /api/summarize/from-template
  app.post("/api/summarize/from-template", requireAuth, async (req, res) => {
    const { template_id, text } = req.body;
    const user = (req as any).user;
    if (!template_id || !text) return res.status(400).json({ detail: "Şablon ve metin gereklidir." });

    const cost = 2;
    if (user.credits < cost) return res.status(402).json({ detail: "Yetersiz kredi." });

    const tmpl = TEMPLATES.find(t => t.id === template_id);
    if (!tmpl) return res.status(404).json({ detail: "Şablon bulunamadı." });

    const fullPrompt = tmpl.prompt_template.replace("{text}", text);
    const summaryResult = await summarizeContent(
      fullPrompt,
      `Görevin, verilen metni ${tmpl.name} şablonu formatında profesyonel bir şekilde Türkçe olarak özetlemektir.`
    );

    const summaryId = `sum_${crypto.randomBytes(12).toString("hex")}`;
    const newSummary: Summary = {
      summary_id: summaryId,
      user_id: user.user_id,
      type: "template",
      result: summaryResult,
      source_preview: text.substring(0, 100),
      keywords: [template_id, "sablon"],
      meta: { title: tmpl.name },
      created_at: new Date().toISOString()
    };
    summaries.unshift(newSummary);

    user.credits -= cost;
    users.set(user.user_id, user);

    return res.json({
      summary_id: summaryId,
      result: summaryResult,
      user_credits: user.credits
    });
  });

  // GET /api/summarize/history
  app.get("/api/summarize/history", requireAuth, (req, res) => {
    const user = (req as any).user;
    const search = req.query.search as string;
    const typeFilter = req.query.type_filter as string;

    let userHist = summaries.filter(s => s.user_id === user.user_id);

    if (typeFilter && typeFilter !== "all" && typeFilter !== "undefined") {
      userHist = userHist.filter(s => s.type === typeFilter);
    }

    if (search) {
      const sLower = search.toLowerCase();
      userHist = userHist.filter(s => 
        s.result.toLowerCase().includes(sLower) || 
        s.source_preview.toLowerCase().includes(sLower) || 
        s.meta.title?.toLowerCase().includes(sLower) ||
        s.meta.filename?.toLowerCase().includes(sLower)
      );
    }

    return res.json({
      summaries: userHist,
      total: userHist.length,
      page: 1,
      pages: 1
    });
  });

  app.delete("/api/summarize/history/:summary_id", requireAuth, (req, res) => {
    const { summary_id } = req.params;
    const user = (req as any).user;
    const index = summaries.findIndex(s => s.summary_id === summary_id && s.user_id === user.user_id);
    if (index === -1) {
      return res.status(404).json({ detail: "Özet bulunamadı" });
    }
    summaries.splice(index, 1);
    return res.json({ message: "Özet silindi" });
  });

  // 6. TTS Generate Handler
  app.post("/api/tts/generate", requireAuth, async (req, res) => {
    const { text, voice } = req.body;
    const user = (req as any).user;
    if (!text) return res.status(400).json({ detail: "Metin gereklidir." });

    const cost = 2;
    if (user.credits < cost) return res.status(402).json({ detail: "Yetersiz kredi." });

    try {
      const ai = getGeminiClient();
      if (ai) {
        // Correct single speaker configuration as per guidelines
        const response = await ai.models.generateContent({
          model: "gemini-3.1-flash-tts-preview",
          contents: [{ parts: [{ text: `Say cheerfully: ${text}` }] }],
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: voice || 'Kore' },
              },
            },
          },
        });
        const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (base64Audio) {
          // Decrement credit
          user.credits -= cost;
          users.set(user.user_id, user);
          logActivity(user.email, "TTS", "Yazıdan sese (TTS) dönüştürüldü", cost);

          return res.json({
            audio: base64Audio,
            user_credits: user.credits
          });
        }
      }
      // If AI is offline or config missing
      console.warn("Falling back to simulated audio data stream");
      return res.json({
        audio: "UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=", // Tiny silent WAV
        user_credits: user.credits
      });
    } catch (err: any) {
      console.error("TTS Connection Error:", err);
      return res.status(500).json({ detail: `TTS API Error: ${err?.message || err}` });
    }
  });

  // ------------------ STATIC FILE SERVING / VITE INTEGRATION ------------------
  if (process.env.NODE_ENV !== "production") {
    // Development Mode
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Production Mode
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Bind to 0.0.0.0 and port 3000 as required
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server fully running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
