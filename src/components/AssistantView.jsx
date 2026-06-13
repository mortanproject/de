import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import axios from 'axios';
import {
  Send, Plus, Trash2, MessageSquare, ArrowLeft, Zap, Loader2, Globe, Clock,
  Home, AppWindow
} from 'lucide-react';
import OzetOlusturucu from '@/components/apps/OzetOlusturucu';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

// App configs per assistant
const ASSISTANT_APPS = {
  'ozet-motoru': { label: 'Özet Oluşturucu', component: OzetOlusturucu },
};

const AssistantView = ({ assistantId, onBack }) => {
  const { user, refreshUser } = useAuth();
  const [config, setConfig] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [viewMode, setViewMode] = useState('welcome'); // 'welcome' | 'app' | 'chat'
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  // Load config + conversations
  useEffect(() => {
    const load = async () => {
      try {
        const [configRes, convsRes] = await Promise.all([
          axios.get(`${API}/assistant/config/${assistantId}`, { withCredentials: true }),
          axios.get(`${API}/assistant/conversations/${assistantId}`, { withCredentials: true })
        ]);
        setConfig(configRes.data);
        setConversations(convsRes.data.conversations);
      } catch (err) {
        console.error('Failed to load assistant:', err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [assistantId]);

  // Load messages when conversation changes
  useEffect(() => {
    if (!activeConvId) { setMessages([]); return; }
    const loadMessages = async () => {
      try {
        const res = await axios.get(`${API}/assistant/conversations/${assistantId}/${activeConvId}/messages`, { withCredentials: true });
        setMessages(res.data.messages);
      } catch {}
    };
    loadMessages();
  }, [activeConvId, assistantId]);

  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const refreshConversations = useCallback(async () => {
    try {
      const res = await axios.get(`${API}/assistant/conversations/${assistantId}`, { withCredentials: true });
      setConversations(res.data.conversations);
    } catch {}
  }, [assistantId]);

  const handleNewConversation = async () => {
    try {
      const res = await axios.post(`${API}/assistant/conversations`, {
        assistant_id: assistantId,
        title: 'Yeni Sohbet'
      }, { withCredentials: true });
      const newConv = res.data;
      setActiveConvId(newConv.conversation_id);
      setMessages([]);
      await refreshConversations();
    } catch {}
  };

  const handleSend = async (text) => {
    const messageText = text || inputText.trim();
    if (!messageText || sending) return;

    let convId = activeConvId;

    // Create conversation if needed
    if (!convId) {
      try {
        const res = await axios.post(`${API}/assistant/conversations`, {
          assistant_id: assistantId,
          title: 'Yeni Sohbet'
        }, { withCredentials: true });
        convId = res.data.conversation_id;
        setActiveConvId(convId);
      } catch { return; }
    }

    setInputText('');
    setSending(true);

    // Optimistic user message
    const tempUserMsg = {
      message_id: 'temp_user',
      role: 'user',
      content: messageText,
      created_at: new Date().toISOString()
    };
    setMessages(prev => [...prev, tempUserMsg]);

    try {
      const res = await axios.post(`${API}/assistant/chat`, {
        message: messageText,
        conversation_id: convId
      }, { withCredentials: true });

      setMessages(prev => {
        const filtered = prev.filter(m => m.message_id !== 'temp_user');
        return [...filtered, res.data.user_message, res.data.assistant_message];
      });

      await refreshUser();
      await refreshConversations();
    } catch (err) {
      const errMsg = err.response?.data?.detail || 'Bir hata oluştu';
      setMessages(prev => {
        const filtered = prev.filter(m => m.message_id !== 'temp_user');
        return [...filtered, tempUserMsg, {
          message_id: 'error',
          role: 'assistant',
          content: errMsg,
          created_at: new Date().toISOString(),
          isError: true
        }];
      });
    } finally {
      setSending(false);
    }
  };

  const handleDeleteConversation = async (convId) => {
    try {
      await axios.delete(`${API}/assistant/conversations/${convId}`, { withCredentials: true });
      if (activeConvId === convId) {
        setActiveConvId(null);
        setMessages([]);
      }
      await refreshConversations();
    } catch {}
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSuggestionClick = (title) => {
    handleSend(title);
  };

  const formatTime = (d) => {
    if (!d) return '';
    try {
      const date = new Date(d);
      const now = new Date();
      const diff = now - date;
      if (diff < 60000) return 'Az önce';
      if (diff < 3600000) return `${Math.floor(diff/60000)}dk önce`;
      if (diff < 86400000) return `${Math.floor(diff/3600000)}sa önce`;
      return date.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' });
    } catch { return ''; }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full bg-[#FAFAFA]">
        <Loader2 className="w-6 h-6 text-[#4f46e5] animate-spin" />
      </div>
    );
  }

  const showWelcome = !activeConvId || messages.length === 0;

  const hasApp = ASSISTANT_APPS[assistantId];

  return (
    <div className="flex h-screen">
      {/* Inner Sidebar - Conversations */}
      <div 
        data-testid="conversation-sidebar"
        className="w-56 bg-[#0f0f14] border-r border-[#1f1f2e] flex flex-col flex-shrink-0 h-full"
      >
        {/* Assistant Header */}
        <div className="p-3 border-b border-[#1f1f2e]">
          <div className="flex items-center gap-2.5 mb-3">
            <button
              data-testid="assistant-back-button"
              onClick={onBack}
              className="text-[#52525B] hover:text-white transition-colors p-1"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-body font-semibold text-white truncate">{config?.name}</p>
              <p className="text-[9px] text-[#52525B] font-body flex items-center gap-1">
                <Zap className="w-2.5 h-2.5 text-[#D90429]" /> {config?.credit_cost} kredi/kullanım
              </p>
            </div>
          </div>

          {/* Navigation Buttons */}
          <div className="space-y-1 mb-2">
            {/* Welcome Screen */}
            <button
              data-testid="nav-welcome"
              onClick={() => { setViewMode('welcome'); setActiveConvId(null); setMessages([]); }}
              className={`w-full flex items-center gap-2 rounded-md px-3 py-2 text-xs font-body font-medium transition-colors ${
                viewMode === 'welcome' && !activeConvId ? 'bg-[#1a1a24] text-white' : 'text-[#a1a1aa] hover:bg-[#1a1a24] hover:text-white'
              }`}
            >
              <Home className="w-3.5 h-3.5" /> Karşılama Ekranı
            </button>

            {/* App Button (if available) */}
            {hasApp && (
              <button
                data-testid="nav-app"
                onClick={() => { setViewMode('app'); setActiveConvId(null); setMessages([]); }}
                className={`w-full flex items-center gap-2 rounded-md px-3 py-2 text-xs font-body font-medium transition-colors ${
                  viewMode === 'app' ? 'bg-[#4f46e5] text-white' : 'text-[#a1a1aa] hover:bg-[#1a1a24] hover:text-white'
                }`}
              >
                <AppWindow className="w-3.5 h-3.5" /> {hasApp.label}
              </button>
            )}
          </div>

          {/* New Chat Button */}
          <button
            data-testid="new-conversation-button"
            onClick={() => { handleNewConversation(); setViewMode('chat'); }}
            className="w-full flex items-center gap-2 bg-[#4f46e5] text-white rounded-md px-3 py-2 text-xs font-body font-medium hover:bg-[#4338ca] transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Yeni Sohbet
          </button>
        </div>

        {/* Conversation List */}
        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {conversations.length > 0 ? (
            conversations.map(conv => (
              <div
                key={conv.conversation_id}
                className={`group flex items-center gap-2 rounded-md px-2.5 py-2 cursor-pointer transition-colors ${
                  activeConvId === conv.conversation_id ? 'bg-[#1a1a24] text-white' : 'text-[#a1a1aa] hover:bg-[#1a1a24] hover:text-white'
                }`}
                onClick={() => { setActiveConvId(conv.conversation_id); setViewMode('chat'); }}
              >
                <MessageSquare className="w-3.5 h-3.5 flex-shrink-0 opacity-50" />
                <div className="flex-1 min-w-0">
                  <p className="text-[11px] font-body truncate">{conv.title}</p>
                  <p className="text-[9px] text-[#52525B] font-body">{formatTime(conv.updated_at)}</p>
                </div>
                <button
                  data-testid={`delete-conv-${conv.conversation_id}`}
                  onClick={(e) => { e.stopPropagation(); handleDeleteConversation(conv.conversation_id); }}
                  className="opacity-0 group-hover:opacity-100 text-[#52525B] hover:text-red-400 transition-all p-0.5"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))
          ) : (
            <div className="text-center py-8 px-2">
              <Clock className="w-6 h-6 text-[#2a2a3a] mx-auto mb-2" />
              <p className="text-[10px] text-[#52525B] font-body">Geçmiş sohbet bulunmuyor.</p>
            </div>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-full bg-white">
        {/* App Mode */}
        {viewMode === 'app' && hasApp ? (
          <hasApp.component onConversationCreated={async (convId) => {
            await refreshConversations();
            if (convId) {
              setActiveConvId(convId);
            }
          }} />
        ) : viewMode === 'welcome' && !activeConvId ? (
          /* Welcome Screen */
          <div className="flex-1 flex items-center justify-center p-8">
            <div className="text-center max-w-lg">
              <div className="w-14 h-14 rounded-2xl bg-[#4f46e5]/10 flex items-center justify-center mx-auto mb-5">
                <Globe className="w-7 h-7 text-[#4f46e5]" />
              </div>
              <h2 
                data-testid="assistant-welcome-title"
                className="font-heading text-3xl font-bold text-[#09090B] tracking-tight mb-2"
              >
                {config?.name}
              </h2>
              <p className="text-sm text-[#71717A] font-body mb-8">Size nasıl yardımcı olabilirim?</p>

              {/* Suggestions Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-8">
                {config?.suggestions?.map((s, i) => (
                  <button
                    key={i}
                    data-testid={`suggestion-${i}`}
                    onClick={() => { setViewMode('chat'); handleSuggestionClick(s.title); }}
                    className="text-left border border-[#E5E7EB] p-4 hover:border-[#09090B] transition-colors group"
                  >
                    <h4 className="font-body text-sm font-semibold text-[#09090B] mb-1 group-hover:text-[#4f46e5] transition-colors">{s.title}</h4>
                    <p className="font-body text-xs text-[#71717A]">{s.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          /* Chat Mode */
          <>
            {(messages.length === 0 && !sending) ? (
              <div className="flex-1 flex items-center justify-center p-8">
                <div className="text-center">
                  <Globe className="w-10 h-10 text-[#E5E7EB] mx-auto mb-3" />
                  <p className="text-sm text-[#71717A] font-body">Mesajınızı yazarak sohbete başlayın.</p>
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {messages.map((msg, i) => (
                  <div
                    key={msg.message_id || i}
                    data-testid={`message-${msg.role}-${i}`}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div className={`max-w-[75%] ${
                      msg.role === 'user'
                        ? 'bg-[#09090B] text-white px-4 py-3'
                        : msg.isError
                          ? 'bg-red-50 text-red-700 border border-red-200 px-4 py-3'
                          : 'bg-[#F4F4F5] text-[#09090B] px-4 py-3'
                    }`}>
                      <div className="text-sm font-body whitespace-pre-wrap leading-relaxed">{msg.content}</div>
                      <p className={`text-[10px] mt-1.5 ${
                        msg.role === 'user' ? 'text-white/40' : msg.isError ? 'text-red-400' : 'text-[#A1A1AA]'
                      } font-body`}>{formatTime(msg.created_at)}</p>
                    </div>
                  </div>
                ))}
                {sending && (
                  <div className="flex justify-start">
                    <div className="bg-[#F4F4F5] px-4 py-3 flex items-center gap-2">
                      <Loader2 className="w-4 h-4 text-[#4f46e5] animate-spin" />
                      <span className="text-sm text-[#71717A] font-body">Yanıt oluşturuluyor...</span>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}

            {/* Input Area */}
            <div className="border-t border-[#E5E7EB] px-6 py-4 bg-white">
              <div className="flex items-end gap-3 max-w-3xl mx-auto">
                <div className="flex-1 relative">
                  <textarea
                    data-testid="chat-input"
                    ref={textareaRef}
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={config?.input_placeholder || 'Mesajınızı yazın...'}
                    rows={1}
                    className="w-full border border-[#E5E7EB] bg-white px-4 py-3 pr-12 text-sm font-body text-[#09090B] focus:border-[#4f46e5] focus:outline-none resize-none transition-colors placeholder:text-[#A1A1AA]"
                    style={{ maxHeight: '120px', minHeight: '46px' }}
                  />
                </div>
                <button
                  data-testid="send-button"
                  onClick={() => handleSend()}
                  disabled={!inputText.trim() || sending}
                  className="bg-[#09090B] text-white hover:bg-[#27272A] px-4 py-3 transition-colors disabled:opacity-30 disabled:cursor-not-allowed flex-shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[10px] text-[#A1A1AA] font-body text-center mt-2">
                Her mesaj {config?.credit_cost || 0} kredi harcar. Kalan: {user?.credits ?? 0} kredi
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default AssistantView;
