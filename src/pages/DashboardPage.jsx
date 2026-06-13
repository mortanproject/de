import React, { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import AssistantView from '@/components/AssistantView';
import { 
  LogOut, 
  Zap,
  PenTool,
  MessageCircle,
  BookOpen,
  Newspaper,
  Megaphone,
  ShieldCheck,
  Search,
  FileText,
  Image,
  Video,
  Volume2,
  FileAudio,
  CalendarDays,
  StickyNote,
  Library,
  HelpCircle,
  ChevronsLeft,
  ChevronsRight,
  Globe,
  Settings
} from 'lucide-react';

const DashboardPage = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [activeToolId, setActiveToolId] = useState(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/giris', { replace: true });
  };

  const categories = [
    {
      name: 'YAZI & METİN ARAÇLARI',
      tools: [
        { id: 'kisisel-danisma', icon: MessageCircle, title: 'Kişisel Danışma Asistanı', credits: 3 },
        { id: 'kose-yazari', icon: PenTool, title: 'Köşe Yazarı Asistanı', credits: 5 },
        { id: 'haber-yazma', icon: FileText, title: 'Haber Yazma Asistanı', credits: 5 },
        { id: 'manset-uretici', icon: Newspaper, title: 'Manşet Üretici Asistanı', credits: 2 },
        { id: 'basin-bulteni', icon: Megaphone, title: 'Basın Bülteni Asistanı', credits: 4 },
      ]
    },
    {
      name: 'ARAŞTIRMA & MEDYA',
      tools: [
        { id: 'dogruluk-kontrolu', icon: ShieldCheck, title: 'Doğruluk Kontrolü Asistanı', credits: 3 },
        { id: 'arastirma', icon: Search, title: 'Araştırma Asistanı', credits: 4 },
        { id: 'ozet-motoru', icon: BookOpen, title: 'Özet Motoru Asistanı', credits: 2 },
        { id: 'gorsel-uretim', icon: Image, title: 'Görsel Üretim Asistanı', credits: 5 },
        { id: 'video-haber', icon: Video, title: 'Video Haber Asistanı', credits: 6 },
        { id: 'metin-seslendirme', icon: Volume2, title: 'Metin Seslendirme Asistanı', credits: 3 },
        { id: 'haber-desifre', icon: FileAudio, title: 'Haber Deşifre Asistanı', credits: 3 },
      ]
    },
    {
      name: 'PLANLAMA & KİŞİSEL',
      tools: [
        { id: 'is-planlama', icon: CalendarDays, title: 'İş Planlama Asistanı', credits: 2 },
        { id: 'gorev-not', icon: StickyNote, title: 'Görev Not Asistanı', credits: 1 },
        { id: 'prompt-kutuphanesi', icon: Library, title: 'Prompt Kütüphanesi Asistanı', credits: 0 },
      ]
    }
  ];

  const activeTool = null; // Removed - now using AssistantView

  return (
    <div className="min-h-screen flex bg-white">
      {/* Sidebar */}
      <aside 
        data-testid="sidebar"
        className={`flex flex-col bg-[#0f0f14] text-white transition-all duration-300 ${
          sidebarCollapsed ? 'w-16' : 'w-64'
        } flex-shrink-0 h-screen sticky top-0`}
      >
        {/* Brand */}
        <div className={`p-3 ${sidebarCollapsed ? 'px-2' : 'px-3'}`}>
          <div 
            data-testid="sidebar-brand"
            className={`flex items-center gap-2.5 bg-[#1a1a24] rounded-lg p-2.5 ${sidebarCollapsed ? 'justify-center px-2' : ''}`}
          >
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#6366f1] to-[#8b5cf6] flex items-center justify-center flex-shrink-0">
              <Globe className="w-3.5 h-3.5 text-white" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <h1 className="font-body text-sm font-semibold text-white truncate leading-tight">GazeteciAI</h1>
                <p className="text-[9px] text-[#71717A] font-body leading-tight">AI Stüdyo</p>
              </div>
            )}
          </div>
        </div>

        {/* Navigation - Scrollable */}
        <nav className="flex-1 overflow-y-auto px-3 pb-4 sidebar-scroll">
          {categories.map((category, catIndex) => (
            <div key={catIndex} className="mb-2">
              {!sidebarCollapsed && (
                <p 
                  data-testid={`category-header-${catIndex}`}
                  className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#52525B] px-2 mb-1 mt-1 font-body"
                >
                  {category.name}
                </p>
              )}
              {sidebarCollapsed && catIndex > 0 && (
                <div className="border-t border-[#1f1f2e] my-2"></div>
              )}
              <div className="space-y-0.5">
                {category.tools.map((tool) => {
                  const isActive = activeToolId === tool.id;
                  return (
                    <button
                      key={tool.id}
                      data-testid={`tool-${tool.id}`}
                      onClick={() => setActiveToolId(tool.id)}
                      title={sidebarCollapsed ? tool.title : undefined}
                      className={`w-full flex items-center gap-3 rounded-md text-left transition-colors ${
                        sidebarCollapsed ? 'justify-center p-2' : 'px-3 py-[7px]'
                      } ${
                        isActive
                          ? 'bg-[#4f46e5] text-white'
                          : 'text-[#a1a1aa] hover:text-white hover:bg-[#1a1a24]'
                      }`}
                    >
                      <tool.icon className="w-4 h-4 flex-shrink-0" />
                      {!sidebarCollapsed && (
                        <span className="text-[13px] font-body font-medium truncate">{tool.title}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Section - Compact */}
        <div className="border-t border-[#1f1f2e] px-3 py-1.5 flex items-center gap-2">
          <button 
            data-testid="settings-button"
            title="Ayarlar"
            onClick={() => navigate('/ayarlar')}
            className="text-[#52525B] hover:text-white transition-colors p-1"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
          {!sidebarCollapsed && <span className="text-[11px] font-body text-[#52525B] cursor-pointer hover:text-white transition-colors" onClick={() => navigate('/ayarlar')}>Ayarlar</span>}
          <div className="mx-1"></div>
          <button 
            data-testid="help-button"
            title="Yardım"
            className="text-[#52525B] hover:text-white transition-colors p-1"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
          {!sidebarCollapsed && <span className="text-[11px] font-body text-[#52525B]">Yardım</span>}
        </div>

        <div className="border-t border-[#1f1f2e] px-3 py-2 flex items-center gap-2">
          {user?.picture ? (
            <img 
              src={user.picture} 
              alt={user.name} 
              className="w-6 h-6 rounded-full object-cover border border-[#2a2a3a] flex-shrink-0"
              data-testid="user-avatar"
            />
          ) : (
            <div 
              data-testid="user-avatar-placeholder"
              className="w-6 h-6 rounded-full bg-[#b8a94e] text-[#0f0f14] flex items-center justify-center text-[10px] font-bold font-body flex-shrink-0"
            >
              {user?.name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0,2) || 'U'}
            </div>
          )}
          {!sidebarCollapsed && (
            <>
              <div className="min-w-0 flex-1">
                <p data-testid="user-name" className="text-[12px] font-body font-medium text-white truncate leading-tight">{user?.name}</p>
                <button data-testid="logout-button" onClick={handleLogout} className="text-[10px] font-body text-[#D90429] hover:text-[#ff1744] transition-colors leading-tight">Çıkış Yap</button>
              </div>
              <div data-testid="credit-badge" className="flex items-center gap-1 text-[11px] font-body text-[#a1a1aa] flex-shrink-0">
                <Zap className="w-3 h-3 text-[#D90429]" />
                <span data-testid="credit-amount" className="text-white font-semibold">{user?.credits ?? 0}</span>
              </div>
            </>
          )}
          <button
            data-testid="collapse-sidebar-button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="text-[#52525B] hover:text-white transition-colors p-0.5 flex-shrink-0 ml-auto"
            title={sidebarCollapsed ? 'Genişlet' : 'Daralt'}
          >
            {sidebarCollapsed ? <ChevronsRight className="w-3.5 h-3.5" /> : <ChevronsLeft className="w-3.5 h-3.5" />}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main 
        data-testid="main-content"
        className="flex-1 min-h-screen"
      >
        {activeToolId ? (
          <AssistantView 
            assistantId={activeToolId} 
            onBack={() => setActiveToolId(null)} 
          />
        ) : (
          /* Welcome / No tool selected */
          <div className="h-full flex items-center justify-center bg-[#FAFAFA]">
            <div className="text-center max-w-lg px-6">
              <h2 
                data-testid="welcome-heading"
                className="font-heading text-4xl sm:text-5xl font-bold text-[#09090B] tracking-tight leading-tight mb-3"
              >
                Merhaba, {user?.name?.split(' ')[0]}
              </h2>
              <p className="text-base text-[#52525B] font-body mb-8">
                Sol menüden bir asistan seçerek başlayın.
              </p>
              <div 
                data-testid="welcome-credit-display"
                className="inline-flex items-center gap-2 bg-white border border-[#E5E7EB] px-5 py-3 font-body text-sm"
              >
                <Zap className="w-4 h-4 text-[#D90429]" />
                <span className="font-semibold text-[#09090B]" data-testid="credit-balance-display">{user?.credits ?? 0}</span>
                <span className="text-[#71717A]">Kredi Bakiyeniz</span>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default DashboardPage;
