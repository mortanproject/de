import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Shield, Users, LogOut, Search, Plus, Minus, Trash2, Ban, CheckCircle,
  Zap, UserPlus, Mail, Calendar, ChevronDown, ChevronUp, X, AlertTriangle,
  LayoutDashboard, Settings, BarChart3, Activity, Server, Eye, EyeOff,
  Save, RefreshCw, Key, CreditCard, Wrench, Globe, FileText, Clock
} from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

// =================== SUB COMPONENTS ===================

const StatCard = ({ icon: Icon, label, value, color = '#4f46e5', testId }) => (
  <div className="bg-[#1a1a24] border border-[#1f1f2e] rounded-lg p-4">
    <div className="flex items-center gap-2 mb-2">
      <Icon className="w-4 h-4" style={{ color }} />
      <span className="text-[10px] uppercase tracking-wider text-[#52525B] font-body">{label}</span>
    </div>
    <p data-testid={testId} className="text-2xl font-bold font-body text-white">{value}</p>
  </div>
);

// =================== OVERVIEW PAGE ===================
const OverviewPage = ({ stats, users, fetchData }) => {
  const recentUsers = users.slice(0, 5);

  return (
    <div>
      <h2 className="font-heading text-2xl font-bold text-white mb-5">Genel Bakış</h2>

      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
          <StatCard icon={Users} label="Toplam Kullanıcı" value={stats.total_users} testId="stat-total-users" />
          <StatCard icon={Zap} label="Toplam Kredi" value={stats.total_credits} color="#D90429" testId="stat-total-credits" />
          <StatCard icon={UserPlus} label="Bugün Yeni" value={stats.new_today} color="#22c55e" testId="stat-new-today" />
          <StatCard icon={Ban} label="Engelli" value={stats.blocked_users} color="#f97316" testId="stat-blocked" />
        </div>
      )}

      {/* Auth Type Breakdown */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6">
          <div className="bg-[#1a1a24] border border-[#1f1f2e] rounded-lg p-4">
            <p className="text-[10px] uppercase tracking-wider text-[#52525B] font-body mb-3">Kayıt Tipi Dağılımı</p>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-body text-[#a1a1aa] flex items-center gap-2"><Mail className="w-3.5 h-3.5" /> E-posta</span>
                <span className="text-sm font-body font-semibold text-white">{stats.email_users}</span>
              </div>
              <div className="w-full bg-[#0f0f14] rounded-full h-1.5">
                <div className="bg-[#4f46e5] h-1.5 rounded-full" style={{ width: `${stats.total_users ? (stats.email_users / stats.total_users * 100) : 0}%` }}></div>
              </div>
              <div className="flex items-center justify-between mt-2">
                <span className="text-sm font-body text-[#a1a1aa] flex items-center gap-2"><Globe className="w-3.5 h-3.5" /> Google</span>
                <span className="text-sm font-body font-semibold text-white">{stats.google_users}</span>
              </div>
              <div className="w-full bg-[#0f0f14] rounded-full h-1.5">
                <div className="bg-blue-500 h-1.5 rounded-full" style={{ width: `${stats.total_users ? (stats.google_users / stats.total_users * 100) : 0}%` }}></div>
              </div>
            </div>
          </div>
          <div className="bg-[#1a1a24] border border-[#1f1f2e] rounded-lg p-4">
            <p className="text-[10px] uppercase tracking-wider text-[#52525B] font-body mb-3">Son Kayıt Olanlar</p>
            <div className="space-y-2">
              {recentUsers.map(u => (
                <div key={u.user_id} className="flex items-center justify-between py-1">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-[#2a2a3a] text-[#a1a1aa] flex items-center justify-center text-[9px] font-bold font-body">
                      {u.name?.charAt(0)?.toUpperCase() || '?'}
                    </div>
                    <span className="text-xs font-body text-white truncate max-w-[120px]">{u.name}</span>
                  </div>
                  <span className="text-[10px] font-body text-[#52525B]">{u.credits} kredi</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// =================== USERS PAGE ===================
const UsersPage = ({ users, fetchData }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState('created_at');
  const [sortDir, setSortDir] = useState('desc');
  const [creditModal, setCreditModal] = useState(null);
  const [creditAmount, setCreditAmount] = useState('');
  const [deleteModal, setDeleteModal] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  const toggleSort = (field) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortDir('desc'); }
  };

  const filteredUsers = users
    .filter(u => {
      const q = searchQuery.toLowerCase();
      return u.name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q) || u.user_id?.toLowerCase().includes(q);
    })
    .sort((a, b) => {
      let aVal = a[sortField] ?? '', bVal = b[sortField] ?? '';
      if (sortField === 'credits') { aVal = Number(aVal); bVal = Number(bVal); }
      if (aVal < bVal) return sortDir === 'asc' ? -1 : 1;
      if (aVal > bVal) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    try { return new Date(dateStr).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
    catch { return dateStr; }
  };

  const handleCreditUpdate = async (userId, amount) => {
    setActionLoading(true);
    try {
      await axios.put(`${API}/admin/users/${userId}/credits`, { amount: parseInt(amount) }, { withCredentials: true });
      setCreditModal(null); setCreditAmount('');
      await fetchData();
    } catch (err) { alert(err.response?.data?.detail || 'Hata'); }
    finally { setActionLoading(false); }
  };

  const handleToggleBlock = async (userId, currentBlocked) => {
    setActionLoading(true);
    try {
      await axios.put(`${API}/admin/users/${userId}/status`, { blocked: !currentBlocked }, { withCredentials: true });
      await fetchData();
    } catch (err) { alert(err.response?.data?.detail || 'Hata'); }
    finally { setActionLoading(false); }
  };

  const handleDelete = async (userId) => {
    setActionLoading(true);
    try {
      await axios.delete(`${API}/admin/users/${userId}`, { withCredentials: true });
      setDeleteModal(null);
      await fetchData();
    } catch (err) { alert(err.response?.data?.detail || 'Hata'); }
    finally { setActionLoading(false); }
  };

  const SortIcon = ({ field }) => {
    if (sortField !== field) return <ChevronDown className="w-3 h-3 opacity-30" />;
    return sortDir === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />;
  };

  return (
    <div>
      <h2 className="font-heading text-2xl font-bold text-white mb-5">Kullanıcı Yönetimi</h2>

      <div className="flex items-center gap-3 mb-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#52525B]" />
          <input
            data-testid="admin-search-input"
            type="text" placeholder="Kullanıcı ara..." value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-[#1a1a24] border border-[#1f1f2e] rounded-md pl-10 pr-4 py-2 text-sm font-body text-white focus:border-[#4f46e5] focus:outline-none transition-colors placeholder:text-[#52525B]"
          />
        </div>
        <span className="text-xs text-[#52525B] font-body">{filteredUsers.length} kullanıcı</span>
      </div>

      <div data-testid="users-table" className="bg-[#1a1a24] border border-[#1f1f2e] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-[#1f1f2e]">
                {[['name','Kullanıcı'],['email','E-posta'],['auth_type','Tip'],['credits','Kredi'],['created_at','Tarih']].map(([f,l]) => (
                  <th key={f} className="text-left px-4 py-3">
                    <button onClick={() => toggleSort(f)} className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#52525B] font-body font-bold hover:text-white transition-colors">
                      {l} <SortIcon field={f} />
                    </button>
                  </th>
                ))}
                <th className="text-left px-4 py-3"><span className="text-[10px] uppercase tracking-wider text-[#52525B] font-body font-bold">Durum</span></th>
                <th className="text-right px-4 py-3"><span className="text-[10px] uppercase tracking-wider text-[#52525B] font-body font-bold">İşlemler</span></th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((u) => (
                <tr key={u.user_id} data-testid={`user-row-${u.user_id}`} className="border-b border-[#1f1f2e] last:border-b-0 hover:bg-[#15151e] transition-colors">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-full bg-[#2a2a3a] text-[#a1a1aa] flex items-center justify-center text-[10px] font-bold font-body">
                        {u.name?.charAt(0)?.toUpperCase() || '?'}
                      </div>
                      <span className="text-sm font-body font-medium text-white truncate max-w-[140px]">{u.name}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3"><span className="text-sm font-body text-[#a1a1aa]">{u.email}</span></td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center px-2 py-0.5 text-[11px] font-body font-medium rounded-full ${u.auth_type === 'google' ? 'bg-blue-500/10 text-blue-400' : 'bg-[#2a2a3a] text-[#a1a1aa]'}`}>
                      {u.auth_type === 'google' ? 'Google' : 'E-posta'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-sm font-body font-semibold text-white flex items-center gap-1">
                      <Zap className="w-3 h-3 text-[#D90429]" />{u.credits ?? 0}
                    </span>
                  </td>
                  <td className="px-4 py-3"><span className="text-xs font-body text-[#71717A]">{formatDate(u.created_at)}</span></td>
                  <td className="px-4 py-3">
                    {u.blocked ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-body text-red-400 bg-red-500/10 px-2 py-0.5 rounded-full"><Ban className="w-3 h-3" /> Engelli</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-body text-green-400 bg-green-500/10 px-2 py-0.5 rounded-full"><CheckCircle className="w-3 h-3" /> Aktif</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button data-testid={`credit-btn-${u.user_id}`} onClick={() => { setCreditModal(u); setCreditAmount(''); }} title="Kredi" className="p-1.5 rounded-md text-[#71717A] hover:text-[#4f46e5] hover:bg-[#4f46e5]/10 transition-colors"><Zap className="w-3.5 h-3.5" /></button>
                      <button data-testid={`block-btn-${u.user_id}`} onClick={() => handleToggleBlock(u.user_id, u.blocked)} title={u.blocked ? 'Aktif Et' : 'Engelle'} className={`p-1.5 rounded-md transition-colors ${u.blocked ? 'text-green-400 hover:bg-green-500/10' : 'text-[#71717A] hover:text-orange-400 hover:bg-orange-500/10'}`}>
                        {u.blocked ? <CheckCircle className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                      </button>
                      <button data-testid={`delete-btn-${u.user_id}`} onClick={() => setDeleteModal(u)} title="Sil" className="p-1.5 rounded-md text-[#71717A] hover:text-red-400 hover:bg-red-500/10 transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredUsers.length === 0 && <tr><td colSpan={7} className="text-center py-12 text-[#52525B] font-body text-sm">Kullanıcı bulunamadı</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* Credit Modal */}
      {creditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <div data-testid="credit-modal" className="bg-[#1a1a24] border border-[#1f1f2e] rounded-lg w-full max-w-sm p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-body text-sm font-semibold text-white">Kredi Düzenle</h3>
              <button onClick={() => setCreditModal(null)} className="text-[#52525B] hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-[#71717A] font-body mb-1">{creditModal.name} ({creditModal.email})</p>
            <p className="text-xs text-[#71717A] font-body mb-4">Mevcut: <strong className="text-white">{creditModal.credits ?? 0}</strong> kredi</p>
            <input data-testid="credit-amount-input" type="number" value={creditAmount} onChange={(e) => setCreditAmount(e.target.value)} placeholder="Miktar" className="w-full bg-[#0f0f14] border border-[#2a2a3a] rounded-md px-3 py-2 text-sm text-white font-body focus:border-[#4f46e5] focus:outline-none placeholder:text-[#52525B] mb-3" />
            <div className="flex gap-2">
              <button data-testid="credit-add-btn" onClick={() => creditAmount && handleCreditUpdate(creditModal.user_id, Math.abs(parseInt(creditAmount)))} disabled={!creditAmount || actionLoading} className="flex-1 bg-[#22c55e]/20 text-[#22c55e] hover:bg-[#22c55e]/30 rounded-md py-2 text-sm font-body font-medium flex items-center justify-center gap-1.5 disabled:opacity-30"><Plus className="w-3.5 h-3.5" /> Ekle</button>
              <button data-testid="credit-remove-btn" onClick={() => creditAmount && handleCreditUpdate(creditModal.user_id, -Math.abs(parseInt(creditAmount)))} disabled={!creditAmount || actionLoading} className="flex-1 bg-red-500/20 text-red-400 hover:bg-red-500/30 rounded-md py-2 text-sm font-body font-medium flex items-center justify-center gap-1.5 disabled:opacity-30"><Minus className="w-3.5 h-3.5" /> Çıkar</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Modal */}
      {deleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <div data-testid="delete-modal" className="bg-[#1a1a24] border border-[#1f1f2e] rounded-lg w-full max-w-sm p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-red-500/10 flex items-center justify-center"><AlertTriangle className="w-5 h-5 text-red-400" /></div>
              <div><h3 className="font-body text-sm font-semibold text-white">Kullanıcıyı Sil</h3><p className="text-xs text-[#71717A] font-body">Bu işlem geri alınamaz</p></div>
            </div>
            <p className="text-sm text-[#a1a1aa] font-body mb-4"><strong className="text-white">{deleteModal.name}</strong> ({deleteModal.email}) silinsin mi?</p>
            <div className="flex gap-2">
              <button data-testid="delete-cancel-btn" onClick={() => setDeleteModal(null)} className="flex-1 bg-[#2a2a3a] text-white hover:bg-[#333] rounded-md py-2 text-sm font-body font-medium">İptal</button>
              <button data-testid="delete-confirm-btn" onClick={() => handleDelete(deleteModal.user_id)} disabled={actionLoading} className="flex-1 bg-red-500 text-white hover:bg-red-600 rounded-md py-2 text-sm font-body font-medium flex items-center justify-center gap-1.5 disabled:opacity-50"><Trash2 className="w-3.5 h-3.5" /> Sil</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// =================== SETTINGS PAGE ===================
const SettingsPage = ({ fetchData }) => {
  const [settings, setSettings] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showKeys, setShowKeys] = useState({});
  const [saveStatus, setSaveStatus] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const res = await axios.get(`${API}/admin/settings`, { withCredentials: true });
        setSettings(res.data.settings);
      } catch {} finally { setLoading(false); }
    };
    load();
  }, []);

  const handleSave = async (key, value) => {
    setSaving(true);
    try {
      await axios.put(`${API}/admin/settings`, { key, value }, { withCredentials: true });
      setSaveStatus(key);
      setTimeout(() => setSaveStatus(''), 2000);
    } catch (err) { alert('Kaydetme hatası'); }
    finally { setSaving(false); }
  };

  const handleChange = (key, value) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  };

  const toggleKeyVisibility = (key) => {
    setShowKeys(prev => ({ ...prev, [key]: !prev[key] }));
  };

  if (loading) return <div className="flex justify-center py-12"><div className="w-6 h-6 border-2 border-[#4f46e5] border-t-transparent rounded-full animate-spin"></div></div>;

  const apiKeys = [
    { key: 'openai_api_key', label: 'OpenAI API Key', icon: Key, desc: 'GPT-5.2 ve diğer OpenAI servisleri için' },
    { key: 'stripe_api_key', label: 'Stripe API Key', icon: CreditCard, desc: 'Ödeme işlemleri için' },
    { key: 'stripe_webhook_secret', label: 'Stripe Webhook Secret', icon: CreditCard, desc: 'Stripe webhook doğrulama' },
    { key: 'elevenlabs_api_key', label: 'ElevenLabs API Key', icon: Key, desc: 'Metin seslendirme servisi için' },
    { key: 'custom_api_1_name', label: 'Özel API Adı', icon: Wrench, desc: 'Ekstra API servis adı' },
    { key: 'custom_api_1_key', label: 'Özel API Key', icon: Key, desc: 'Ekstra API servis anahtarı' },
  ];

  return (
    <div>
      <h2 className="font-heading text-2xl font-bold text-white mb-5">Ayarlar</h2>

      {/* Platform Settings */}
      <div className="bg-[#1a1a24] border border-[#1f1f2e] rounded-lg p-5 mb-4">
        <h3 className="text-sm font-body font-semibold text-white mb-4 flex items-center gap-2">
          <Settings className="w-4 h-4 text-[#4f46e5]" /> Platform Ayarları
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="text-xs font-body text-[#71717A] mb-1 block">Site Adı</label>
            <div className="flex gap-2">
              <input data-testid="setting-site-name" value={settings.site_name || ''} onChange={(e) => handleChange('site_name', e.target.value)}
                className="flex-1 bg-[#0f0f14] border border-[#2a2a3a] rounded-md px-3 py-2 text-sm text-white font-body focus:border-[#4f46e5] focus:outline-none" />
              <button onClick={() => handleSave('site_name', settings.site_name)} disabled={saving}
                className="px-3 py-2 bg-[#4f46e5] text-white rounded-md hover:bg-[#4338ca] transition-colors disabled:opacity-50">
                {saveStatus === 'site_name' ? <CheckCircle className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div>
            <label className="text-xs font-body text-[#71717A] mb-1 block">Varsayılan Kredi</label>
            <div className="flex gap-2">
              <input data-testid="setting-default-credits" type="number" value={settings.default_credits || ''} onChange={(e) => handleChange('default_credits', e.target.value)}
                className="flex-1 bg-[#0f0f14] border border-[#2a2a3a] rounded-md px-3 py-2 text-sm text-white font-body focus:border-[#4f46e5] focus:outline-none" />
              <button onClick={() => handleSave('default_credits', settings.default_credits)} disabled={saving}
                className="px-3 py-2 bg-[#4f46e5] text-white rounded-md hover:bg-[#4338ca] transition-colors disabled:opacity-50">
                {saveStatus === 'default_credits' ? <CheckCircle className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div>
            <label className="text-xs font-body text-[#71717A] mb-1 block">Bakım Modu</label>
            <button data-testid="setting-maintenance" onClick={() => { const val = settings.maintenance_mode === 'true' ? 'false' : 'true'; handleChange('maintenance_mode', val); handleSave('maintenance_mode', val); }}
              className={`px-4 py-2 rounded-md text-sm font-body font-medium transition-colors ${settings.maintenance_mode === 'true' ? 'bg-red-500/20 text-red-400' : 'bg-green-500/10 text-green-400'}`}>
              {settings.maintenance_mode === 'true' ? 'Bakım Modu Aktif' : 'Bakım Modu Kapalı'}
            </button>
          </div>
        </div>
      </div>

      {/* API Keys */}
      <div className="bg-[#1a1a24] border border-[#1f1f2e] rounded-lg p-5">
        <h3 className="text-sm font-body font-semibold text-white mb-4 flex items-center gap-2">
          <Key className="w-4 h-4 text-[#D90429]" /> API Anahtarları
        </h3>
        <div className="space-y-4">
          {apiKeys.map(({ key, label, icon: Icon, desc }) => (
            <div key={key} className="border-b border-[#1f1f2e] pb-4 last:border-0 last:pb-0">
              <div className="flex items-center gap-2 mb-1">
                <Icon className="w-3.5 h-3.5 text-[#52525B]" />
                <span className="text-xs font-body font-medium text-white">{label}</span>
              </div>
              <p className="text-[10px] text-[#52525B] font-body mb-2">{desc}</p>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <input
                    data-testid={`setting-${key}`}
                    type={showKeys[key] ? 'text' : 'password'}
                    value={settings[key] || ''}
                    onChange={(e) => handleChange(key, e.target.value)}
                    placeholder="API anahtarını girin..."
                    className="w-full bg-[#0f0f14] border border-[#2a2a3a] rounded-md px-3 py-2 pr-10 text-sm text-white font-body focus:border-[#4f46e5] focus:outline-none placeholder:text-[#3a3a4a]"
                  />
                  <button onClick={() => toggleKeyVisibility(key)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#52525B] hover:text-white transition-colors">
                    {showKeys[key] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <button onClick={() => handleSave(key, settings[key] || '')} disabled={saving}
                  className="px-3 py-2 bg-[#4f46e5] text-white rounded-md hover:bg-[#4338ca] transition-colors disabled:opacity-50 flex items-center gap-1 text-xs font-body">
                  {saveStatus === key ? <CheckCircle className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />} Kaydet
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// =================== USAGE STATS PAGE ===================
const UsageStatsPage = () => {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await axios.get(`${API}/admin/usage-stats`, { withCredentials: true });
        setStats(res.data);
      } catch {} finally { setLoading(false); }
    };
    load();
  }, []);

  if (loading) return <div className="flex justify-center py-12"><div className="w-6 h-6 border-2 border-[#4f46e5] border-t-transparent rounded-full animate-spin"></div></div>;

  return (
    <div>
      <h2 className="font-heading text-2xl font-bold text-white mb-5">Kullanım İstatistikleri</h2>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6">
        <StatCard icon={BarChart3} label="Toplam API Çağrısı" value={stats?.total_api_calls || 0} testId="stat-api-calls" />
        <StatCard icon={Zap} label="Harcanan Kredi" value={stats?.total_credits_used || 0} color="#D90429" testId="stat-credits-used" />
      </div>

      {/* Tool Usage */}
      <div className="bg-[#1a1a24] border border-[#1f1f2e] rounded-lg p-5 mb-4">
        <h3 className="text-sm font-body font-semibold text-white mb-4">Asistan Kullanımı</h3>
        {stats?.tool_stats?.length > 0 ? (
          <div className="space-y-3">
            {stats.tool_stats.map((t, i) => (
              <div key={i} className="flex items-center justify-between">
                <span className="text-sm font-body text-[#a1a1aa]">{t._id}</span>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-body text-[#52525B]">{t.total_credits} kredi</span>
                  <span className="text-sm font-body font-semibold text-white">{t.count} kullanım</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-8">
            <BarChart3 className="w-10 h-10 text-[#2a2a3a] mx-auto mb-3" />
            <p className="text-sm text-[#52525B] font-body">Henüz kullanım verisi yok</p>
            <p className="text-xs text-[#3a3a4a] font-body mt-1">Asistanlar kullanıldığında istatistikler burada görünecek</p>
          </div>
        )}
      </div>

      {/* Daily Stats */}
      <div className="bg-[#1a1a24] border border-[#1f1f2e] rounded-lg p-5">
        <h3 className="text-sm font-body font-semibold text-white mb-4">Son 7 Gün</h3>
        {stats?.daily_stats?.length > 0 ? (
          <div className="space-y-2">
            {stats.daily_stats.map((d, i) => (
              <div key={i} className="flex items-center justify-between py-1 border-b border-[#1f1f2e] last:border-0">
                <span className="text-sm font-body text-[#a1a1aa]">{d._id}</span>
                <div className="flex items-center gap-4">
                  <span className="text-xs text-[#52525B] font-body">{d.credits} kredi</span>
                  <span className="text-sm font-body font-semibold text-white">{d.count} çağrı</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[#52525B] font-body text-center py-6">Henüz günlük veri yok</p>
        )}
      </div>
    </div>
  );
};

// =================== ACTIVITY LOGS PAGE ===================
const ActivityLogsPage = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API}/admin/activity-logs`, { withCredentials: true });
      setLogs(res.data.logs);
    } catch {} finally { setLoading(false); }
  };

  useEffect(() => { fetchLogs(); }, []);

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    try { return new Date(dateStr).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }); }
    catch { return dateStr; }
  };

  const actionLabels = {
    'settings_update': { label: 'Ayar Güncelleme', color: '#4f46e5' },
    'tool_usage': { label: 'Araç Kullanımı', color: '#22c55e' },
    'user_block': { label: 'Kullanıcı Engelleme', color: '#f97316' },
    'user_delete': { label: 'Kullanıcı Silme', color: '#ef4444' },
    'credit_update': { label: 'Kredi Güncelleme', color: '#D90429' },
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-5">
        <h2 className="font-heading text-2xl font-bold text-white">Aktivite Logları</h2>
        <button onClick={fetchLogs} className="flex items-center gap-1.5 text-xs font-body text-[#a1a1aa] hover:text-white bg-[#1a1a24] border border-[#1f1f2e] rounded-md px-3 py-1.5 transition-colors">
          <RefreshCw className="w-3 h-3" /> Yenile
        </button>
      </div>

      <div className="bg-[#1a1a24] border border-[#1f1f2e] rounded-lg overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-12"><div className="w-6 h-6 border-2 border-[#4f46e5] border-t-transparent rounded-full animate-spin"></div></div>
        ) : logs.length > 0 ? (
          <div className="divide-y divide-[#1f1f2e]">
            {logs.map((log, i) => {
              const action = actionLabels[log.action] || { label: log.action, color: '#71717A' };
              return (
                <div key={i} className="px-4 py-3 flex items-center gap-4 hover:bg-[#15151e] transition-colors">
                  <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: action.color }}></div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-body font-medium px-1.5 py-0.5 rounded" style={{ backgroundColor: action.color + '15', color: action.color }}>{action.label}</span>
                      {log.actor && <span className="text-[10px] font-body text-[#52525B]">{log.actor}</span>}
                    </div>
                    <p className="text-sm font-body text-[#a1a1aa] mt-0.5 truncate">{log.details}</p>
                  </div>
                  <span className="text-[10px] font-body text-[#52525B] flex-shrink-0 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {formatDate(log.timestamp)}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-12">
            <FileText className="w-10 h-10 text-[#2a2a3a] mx-auto mb-3" />
            <p className="text-sm text-[#52525B] font-body">Henüz log kaydı yok</p>
          </div>
        )}
      </div>
    </div>
  );
};

// =================== SYSTEM HEALTH PAGE ===================
const SystemHealthPage = () => {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchHealth = async () => {
    setLoading(true);
    try {
      const res = await axios.get(`${API}/admin/system-health`, { withCredentials: true });
      setHealth(res.data.checks);
    } catch {} finally { setLoading(false); }
  };

  useEffect(() => { fetchHealth(); }, []);

  const statusColor = (status) => {
    if (status === 'ok') return '#22c55e';
    if (status === 'warning') return '#f97316';
    return '#ef4444';
  };

  const statusLabel = (status) => {
    if (status === 'ok') return 'Aktif';
    if (status === 'warning') return 'Uyarı';
    return 'Hata';
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-5">
        <h2 className="font-heading text-2xl font-bold text-white">Sistem Durumu</h2>
        <button onClick={fetchHealth} className="flex items-center gap-1.5 text-xs font-body text-[#a1a1aa] hover:text-white bg-[#1a1a24] border border-[#1f1f2e] rounded-md px-3 py-1.5 transition-colors">
          <RefreshCw className="w-3 h-3" /> Kontrol Et
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><div className="w-6 h-6 border-2 border-[#4f46e5] border-t-transparent rounded-full animate-spin"></div></div>
      ) : health && (
        <div className="space-y-4">
          {/* MongoDB */}
          <div className="bg-[#1a1a24] border border-[#1f1f2e] rounded-lg p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-body font-semibold text-white flex items-center gap-2"><Server className="w-4 h-4 text-[#4f46e5]" /> MongoDB Veritabanı</h3>
              <span className="inline-flex items-center gap-1.5 text-xs font-body font-medium px-2.5 py-1 rounded-full" style={{ backgroundColor: statusColor(health.mongodb?.status) + '15', color: statusColor(health.mongodb?.status) }}>
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: statusColor(health.mongodb?.status) }}></span>
                {statusLabel(health.mongodb?.status)}
              </span>
            </div>
            <p className="text-xs text-[#71717A] font-body">{health.mongodb?.message}</p>
            {health.database_stats && (
              <div className="grid grid-cols-3 gap-3 mt-3">
                <div className="bg-[#0f0f14] rounded-md p-3 text-center">
                  <p className="text-lg font-bold font-body text-white">{health.database_stats.users}</p>
                  <p className="text-[10px] text-[#52525B] font-body">Kullanıcı</p>
                </div>
                <div className="bg-[#0f0f14] rounded-md p-3 text-center">
                  <p className="text-lg font-bold font-body text-white">{health.database_stats.sessions}</p>
                  <p className="text-[10px] text-[#52525B] font-body">Oturum</p>
                </div>
                <div className="bg-[#0f0f14] rounded-md p-3 text-center">
                  <p className="text-lg font-bold font-body text-white">{health.database_stats.activity_logs}</p>
                  <p className="text-[10px] text-[#52525B] font-body">Log</p>
                </div>
              </div>
            )}
          </div>

          {/* API Keys Status */}
          {health.api_keys && (
            <div className="bg-[#1a1a24] border border-[#1f1f2e] rounded-lg p-5">
              <h3 className="text-sm font-body font-semibold text-white flex items-center gap-2 mb-4"><Key className="w-4 h-4 text-[#D90429]" /> API Bağlantıları</h3>
              <div className="space-y-3">
                {Object.entries(health.api_keys).map(([name, data]) => (
                  <div key={name} className="flex items-center justify-between py-2 border-b border-[#1f1f2e] last:border-0">
                    <span className="text-sm font-body text-[#a1a1aa]">{name}</span>
                    <div className="flex items-center gap-2">
                      {data.masked && <span className="text-[10px] font-mono text-[#52525B]">{data.masked}</span>}
                      <span className="inline-flex items-center gap-1 text-[11px] font-body font-medium px-2 py-0.5 rounded-full" style={{ backgroundColor: statusColor(data.status) + '15', color: statusColor(data.status) }}>
                        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: statusColor(data.status) }}></span>
                        {data.message}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Server */}
          {health.server && (
            <div className="bg-[#1a1a24] border border-[#1f1f2e] rounded-lg p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-body font-semibold text-white flex items-center gap-2"><Activity className="w-4 h-4 text-[#22c55e]" /> Sunucu</h3>
                <span className="inline-flex items-center gap-1.5 text-xs font-body font-medium text-green-400 bg-green-500/10 px-2.5 py-1 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-400"></span> Çalışıyor
                </span>
              </div>
              <p className="text-xs text-[#71717A] font-body mt-2">Python {health.server.python_version} | {health.server.framework}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// =================== MAIN ADMIN DASHBOARD ===================
const AdminDashboard = () => {
  const navigate = useNavigate();
  const [activePage, setActivePage] = useState('overview');
  const [users, setUsers] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    try {
      const [usersRes, statsRes] = await Promise.all([
        axios.get(`${API}/admin/users`, { withCredentials: true }),
        axios.get(`${API}/admin/stats`, { withCredentials: true })
      ]);
      setUsers(usersRes.data.users);
      setStats(statsRes.data);
    } catch (err) {
      if (err.response?.status === 401) navigate('/admin-giris', { replace: true });
    } finally { setLoading(false); }
  }, [navigate]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleLogout = async () => {
    await axios.post(`${API}/admin/logout`, {}, { withCredentials: true });
    navigate('/admin-giris', { replace: true });
  };

  const navItems = [
    { id: 'overview', label: 'Genel Bakış', icon: LayoutDashboard },
    { id: 'users', label: 'Kullanıcılar', icon: Users },
    { id: 'settings', label: 'Ayarlar', icon: Settings },
    { id: 'usage', label: 'İstatistikler', icon: BarChart3 },
    { id: 'logs', label: 'Aktivite Logları', icon: FileText },
    { id: 'system', label: 'Sistem Durumu', icon: Server },
  ];

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0f0f14] flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-[#4f46e5] border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#0f0f14]">
      {/* Sidebar */}
      <aside data-testid="admin-sidebar" className="w-56 bg-[#0a0a0f] border-r border-[#1f1f2e] flex flex-col h-screen sticky top-0 flex-shrink-0">
        <div className="p-4">
          <div className="flex items-center gap-2.5 bg-[#1a1a24] rounded-lg p-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#4f46e5]/20 flex items-center justify-center flex-shrink-0">
              <Shield className="w-3.5 h-3.5 text-[#4f46e5]" />
            </div>
            <div>
              <h1 className="font-body text-sm font-semibold text-white leading-tight">GazeteciAI</h1>
              <p className="text-[9px] text-[#52525B] font-body leading-tight">Yönetim Paneli</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 space-y-0.5">
          {navItems.map(item => (
            <button
              key={item.id}
              data-testid={`admin-nav-${item.id}`}
              onClick={() => setActivePage(item.id)}
              className={`w-full flex items-center gap-2.5 rounded-md px-3 py-2 text-left transition-colors ${
                activePage === item.id
                  ? 'bg-[#4f46e5] text-white'
                  : 'text-[#a1a1aa] hover:text-white hover:bg-[#1a1a24]'
              }`}
            >
              <item.icon className="w-4 h-4 flex-shrink-0" />
              <span className="text-[13px] font-body font-medium">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="border-t border-[#1f1f2e] p-3">
          <button
            data-testid="admin-logout-button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 rounded-md px-3 py-2 text-[#71717A] hover:text-[#D90429] hover:bg-[#D90429]/5 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span className="text-[13px] font-body font-medium">Çıkış Yap</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 lg:p-8 overflow-y-auto">
        {activePage === 'overview' && <OverviewPage stats={stats} users={users} fetchData={fetchData} />}
        {activePage === 'users' && <UsersPage users={users} fetchData={fetchData} />}
        {activePage === 'settings' && <SettingsPage fetchData={fetchData} />}
        {activePage === 'usage' && <UsageStatsPage />}
        {activePage === 'logs' && <ActivityLogsPage />}
        {activePage === 'system' && <SystemHealthPage />}
      </main>
    </div>
  );
};

export default AdminDashboard;
