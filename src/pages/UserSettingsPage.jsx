import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import {
  ArrowLeft, User, Lock, CreditCard, Trash2, Save, CheckCircle,
  Zap, Eye, EyeOff, AlertTriangle, X, Package, Clock, ExternalLink
} from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const UserSettingsPage = () => {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') || 'profil';
  const sessionId = searchParams.get('session_id');

  const [activeTab, setActiveTab] = useState(initialTab);

  // Profile state
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileStatus, setProfileStatus] = useState('');

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordStatus, setPasswordStatus] = useState('');
  const [passwordError, setPasswordError] = useState('');

  // Credits state
  const [packages, setPackages] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [checkoutLoading, setCheckoutLoading] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');

  // Delete state
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Load packages & transactions
  useEffect(() => {
    const load = async () => {
      try {
        const [pkgRes, txnRes] = await Promise.all([
          axios.get(`${API}/credit-packages`, { withCredentials: true }),
          axios.get(`${API}/user/transactions`, { withCredentials: true })
        ]);
        setPackages(pkgRes.data.packages);
        setTransactions(txnRes.data.transactions);
      } catch {}
    };
    load();
  }, []);

  // Poll payment status if session_id in URL
  useEffect(() => {
    if (!sessionId) return;
    setActiveTab('kredi');
    setPaymentStatus('checking');

    let attempts = 0;
    const maxAttempts = 8;

    const poll = async () => {
      try {
        const res = await axios.get(`${API}/checkout/status/${sessionId}`, { withCredentials: true });
        if (res.data.status === 'paid') {
          setPaymentStatus('paid');
          await refreshUser();
          // Refresh transactions
          const txnRes = await axios.get(`${API}/user/transactions`, { withCredentials: true });
          setTransactions(txnRes.data.transactions);
          return;
        } else if (res.data.status === 'expired') {
          setPaymentStatus('expired');
          return;
        }
        attempts++;
        if (attempts < maxAttempts) {
          setTimeout(poll, 2000);
        } else {
          setPaymentStatus('timeout');
        }
      } catch {
        setPaymentStatus('error');
      }
    };
    poll();
  }, [sessionId, refreshUser]);

  const handleProfileSave = async () => {
    setProfileSaving(true);
    setProfileStatus('');
    try {
      await axios.put(`${API}/user/profile`, { name: profileName }, { withCredentials: true });
      await refreshUser();
      setProfileStatus('success');
      setTimeout(() => setProfileStatus(''), 3000);
    } catch (err) {
      setProfileStatus('error');
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordChange = async () => {
    setPasswordError('');
    if (newPassword !== confirmPassword) {
      setPasswordError('Yeni şifreler eşleşmiyor');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('Yeni şifre en az 6 karakter olmalı');
      return;
    }
    setPasswordSaving(true);
    try {
      await axios.put(`${API}/user/password`, {
        current_password: currentPassword,
        new_password: newPassword
      }, { withCredentials: true });
      setPasswordStatus('success');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setPasswordStatus(''), 3000);
    } catch (err) {
      setPasswordError(err.response?.data?.detail || 'Şifre değiştirilemedi');
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleCheckout = async (packageId) => {
    setCheckoutLoading(packageId);
    try {
      const res = await axios.post(`${API}/checkout/create`, {
        package_id: packageId,
        origin_url: window.location.origin
      }, { withCredentials: true });
      window.location.href = res.data.url;
    } catch (err) {
      alert(err.response?.data?.detail || 'Ödeme başlatılamadı');
    } finally {
      setCheckoutLoading('');
    }
  };

  const handleDeleteAccount = async () => {
    setDeleteLoading(true);
    try {
      await axios.delete(`${API}/user/account`, { withCredentials: true });
      await logout();
      navigate('/giris', { replace: true });
    } catch {
      alert('Hesap silinemedi');
    } finally {
      setDeleteLoading(false);
    }
  };

  const formatDate = (d) => {
    if (!d) return '-';
    try { return new Date(d).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
    catch { return d; }
  };

  const tabs = [
    { id: 'profil', label: 'Profil', icon: User },
    { id: 'guvenlik', label: 'Güvenlik', icon: Lock },
    { id: 'kredi', label: 'Kredi', icon: CreditCard },
    { id: 'hesap', label: 'Hesap', icon: Trash2 },
  ];

  return (
    <div className="min-h-screen bg-white">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white border-b border-[#E5E7EB]">
        <div className="flex items-center gap-4 px-6 lg:px-10 h-14">
          <button
            data-testid="back-to-dashboard"
            onClick={() => navigate('/dashboard')}
            className="text-[#71717A] hover:text-[#09090B] transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="font-heading text-xl font-bold text-[#09090B] tracking-tight">Ayarlar</h1>
          <div className="ml-auto flex items-center gap-2 text-sm font-body text-[#71717A]">
            <Zap className="w-3.5 h-3.5 text-[#D90429]" />
            <span className="font-semibold text-[#09090B]" data-testid="settings-credit-amount">{user?.credits ?? 0}</span>
            Kredi
          </div>
        </div>
      </header>

      <div className="max-w-3xl mx-auto px-6 lg:px-10 py-8">
        {/* Tabs */}
        <div className="flex gap-0 border-b border-[#E5E7EB] mb-8 overflow-x-auto" data-testid="settings-tabs">
          {tabs.map(tab => (
            <button
              key={tab.id}
              data-testid={`settings-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-5 py-3 text-sm font-medium font-body whitespace-nowrap transition-colors border-b-2 -mb-px ${
                activeTab === tab.id
                  ? 'border-[#D90429] text-[#09090B]'
                  : 'border-transparent text-[#71717A] hover:text-[#09090B]'
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* PROFIL TAB */}
        {activeTab === 'profil' && (
          <div data-testid="profile-section">
            <h2 className="font-heading text-2xl font-bold text-[#09090B] mb-1">Profil Bilgileri</h2>
            <p className="text-sm text-[#71717A] font-body mb-6">Hesap bilgilerinizi güncelleyin</p>

            <div className="space-y-5">
              <div>
                <label className="text-sm font-medium text-[#09090B] mb-1 block font-body">Ad Soyad</label>
                <input
                  data-testid="profile-name-input"
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full border border-[#E5E7EB] bg-white px-4 py-2.5 text-sm font-body text-[#09090B] focus:border-[#D90429] focus:outline-none transition-colors"
                />
              </div>
              <div>
                <label className="text-sm font-medium text-[#09090B] mb-1 block font-body">E-posta</label>
                <input
                  data-testid="profile-email-display"
                  type="email"
                  value={user?.email || ''}
                  disabled
                  className="w-full border border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2.5 text-sm font-body text-[#71717A] cursor-not-allowed"
                />
                <p className="text-xs text-[#A1A1AA] font-body mt-1">E-posta adresi değiştirilemez</p>
              </div>
              <div>
                <label className="text-sm font-medium text-[#09090B] mb-1 block font-body">Hesap Tipi</label>
                <span className={`inline-flex items-center px-3 py-1 text-xs font-body font-medium ${
                  user?.auth_type === 'google' ? 'bg-blue-50 text-blue-600' : 'bg-[#F9FAFB] text-[#52525B]'
                }`}>
                  {user?.auth_type === 'google' ? 'Google Hesabı' : 'E-posta Hesabı'}
                </span>
              </div>

              {profileStatus === 'success' && (
                <div className="flex items-center gap-2 text-sm text-green-600 font-body bg-green-50 px-4 py-2">
                  <CheckCircle className="w-4 h-4" /> Profil güncellendi
                </div>
              )}

              <button
                data-testid="profile-save-button"
                onClick={handleProfileSave}
                disabled={profileSaving}
                className="bg-[#D90429] text-white hover:bg-[#B00020] px-5 py-2.5 font-medium transition-colors font-body text-sm flex items-center gap-2 disabled:opacity-50"
              >
                {profileSaving ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div> : <Save className="w-4 h-4" />}
                Kaydet
              </button>
            </div>
          </div>
        )}

        {/* GUVENLIK TAB */}
        {activeTab === 'guvenlik' && (
          <div data-testid="security-section">
            <h2 className="font-heading text-2xl font-bold text-[#09090B] mb-1">Güvenlik</h2>
            <p className="text-sm text-[#71717A] font-body mb-6">Şifrenizi değiştirin</p>

            {user?.auth_type === 'google' ? (
              <div className="bg-blue-50 border border-blue-100 text-blue-700 px-4 py-3 text-sm font-body">
                Google ile giriş yaptığınız için şifre değiştirme mevcut değil.
              </div>
            ) : (
              <div className="space-y-5">
                {passwordError && (
                  <div data-testid="password-error" className="border border-red-200 bg-red-50 text-red-700 px-4 py-2.5 text-sm font-body">{passwordError}</div>
                )}
                {passwordStatus === 'success' && (
                  <div className="flex items-center gap-2 text-sm text-green-600 font-body bg-green-50 px-4 py-2">
                    <CheckCircle className="w-4 h-4" /> Şifre başarıyla değiştirildi
                  </div>
                )}

                <div>
                  <label className="text-sm font-medium text-[#09090B] mb-1 block font-body">Mevcut Şifre</label>
                  <div className="relative">
                    <input
                      data-testid="current-password-input"
                      type={showCurrent ? 'text' : 'password'}
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="w-full border border-[#E5E7EB] bg-white px-4 py-2.5 pr-10 text-sm font-body text-[#09090B] focus:border-[#D90429] focus:outline-none"
                    />
                    <button onClick={() => setShowCurrent(!showCurrent)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#71717A]">
                      {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-[#09090B] mb-1 block font-body">Yeni Şifre</label>
                  <div className="relative">
                    <input
                      data-testid="new-password-input"
                      type={showNew ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="En az 6 karakter"
                      className="w-full border border-[#E5E7EB] bg-white px-4 py-2.5 pr-10 text-sm font-body text-[#09090B] focus:border-[#D90429] focus:outline-none placeholder:text-[#A1A1AA]"
                    />
                    <button onClick={() => setShowNew(!showNew)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#71717A]">
                      {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-[#09090B] mb-1 block font-body">Yeni Şifre Tekrar</label>
                  <input
                    data-testid="confirm-password-input"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full border border-[#E5E7EB] bg-white px-4 py-2.5 text-sm font-body text-[#09090B] focus:border-[#D90429] focus:outline-none"
                  />
                </div>
                <button
                  data-testid="password-change-button"
                  onClick={handlePasswordChange}
                  disabled={passwordSaving || !currentPassword || !newPassword}
                  className="bg-[#D90429] text-white hover:bg-[#B00020] px-5 py-2.5 font-medium transition-colors font-body text-sm flex items-center gap-2 disabled:opacity-50"
                >
                  {passwordSaving ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div> : <Lock className="w-4 h-4" />}
                  Şifreyi Değiştir
                </button>
              </div>
            )}
          </div>
        )}

        {/* KREDI TAB */}
        {activeTab === 'kredi' && (
          <div data-testid="credits-section">
            <h2 className="font-heading text-2xl font-bold text-[#09090B] mb-1">Kredi Yönetimi</h2>
            <p className="text-sm text-[#71717A] font-body mb-6">Kredi bakiyeniz ve satın alma</p>

            {/* Payment Status Banner */}
            {paymentStatus === 'checking' && (
              <div className="bg-blue-50 border border-blue-100 text-blue-700 px-4 py-3 text-sm font-body mb-4 flex items-center gap-2">
                <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                Ödeme durumu kontrol ediliyor...
              </div>
            )}
            {paymentStatus === 'paid' && (
              <div data-testid="payment-success-banner" className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 text-sm font-body mb-4 flex items-center gap-2">
                <CheckCircle className="w-4 h-4" /> Ödeme başarılı! Kredileriniz hesabınıza eklendi.
              </div>
            )}
            {paymentStatus === 'expired' && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 text-sm font-body mb-4">
                Ödeme süresi doldu. Lütfen tekrar deneyin.
              </div>
            )}

            {/* Current Balance */}
            <div className="border border-[#E5E7EB] p-5 mb-6 flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.15em] text-[#71717A] font-body mb-1">Mevcut Bakiye</p>
                <div className="flex items-baseline gap-2">
                  <span data-testid="current-credit-balance" className="font-heading text-4xl font-bold text-[#09090B]">{user?.credits ?? 0}</span>
                  <span className="text-[#71717A] font-body text-sm">kredi</span>
                </div>
              </div>
              <Zap className="w-8 h-8 text-[#D90429]" />
            </div>

            {/* Packages */}
            <h3 className="font-body text-sm font-semibold text-[#09090B] mb-3">Kredi Paketleri</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-8">
              {packages.map(pkg => (
                <div
                  key={pkg.id}
                  data-testid={`package-${pkg.id}`}
                  className="border border-[#E5E7EB] p-5 hover:border-[#09090B] transition-colors flex flex-col"
                >
                  <div className="flex items-center gap-2 mb-1">
                    <Package className="w-4 h-4 text-[#D90429]" />
                    <span className="text-xs uppercase tracking-wider text-[#71717A] font-body">{pkg.label}</span>
                  </div>
                  <div className="flex items-baseline gap-1 mb-1">
                    <span className="font-heading text-3xl font-bold text-[#09090B]">{pkg.credits}</span>
                    <span className="text-sm text-[#71717A] font-body">kredi</span>
                  </div>
                  <p className="text-lg font-body font-semibold text-[#09090B] mb-3">₺{pkg.price}</p>
                  <button
                    data-testid={`buy-package-${pkg.id}`}
                    onClick={() => handleCheckout(pkg.id)}
                    disabled={checkoutLoading === pkg.id}
                    className="mt-auto w-full bg-[#D90429] text-white hover:bg-[#B00020] py-2.5 font-medium transition-colors font-body text-sm flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {checkoutLoading === pkg.id ? (
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    ) : (
                      <>
                        <CreditCard className="w-4 h-4" /> Satın Al
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>

            {/* Transaction History */}
            <h3 className="font-body text-sm font-semibold text-[#09090B] mb-3">İşlem Geçmişi</h3>
            <div className="border border-[#E5E7EB]">
              {transactions.length > 0 ? (
                <div className="divide-y divide-[#E5E7EB]">
                  {transactions.map((txn, i) => (
                    <div key={i} className="px-4 py-3 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-body font-medium text-[#09090B]">
                          {CREDIT_PACKAGES_LABELS[txn.package_id] || txn.package_id} - {txn.credits} kredi
                        </p>
                        <p className="text-xs text-[#71717A] font-body flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {formatDate(txn.created_at)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-body font-semibold text-[#09090B]">₺{txn.amount}</p>
                        <span className={`text-[10px] font-body font-medium px-2 py-0.5 ${
                          txn.payment_status === 'paid' ? 'bg-green-50 text-green-600' :
                          txn.payment_status === 'expired' ? 'bg-red-50 text-red-500' :
                          'bg-yellow-50 text-yellow-600'
                        }`}>
                          {txn.payment_status === 'paid' ? 'Ödendi' : txn.payment_status === 'expired' ? 'Süresi Doldu' : 'Bekliyor'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <CreditCard className="w-8 h-8 text-[#E5E7EB] mx-auto mb-2" />
                  <p className="text-sm text-[#71717A] font-body">Henüz işlem geçmişi yok</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* HESAP TAB */}
        {activeTab === 'hesap' && (
          <div data-testid="account-section">
            <h2 className="font-heading text-2xl font-bold text-[#09090B] mb-1">Hesap</h2>
            <p className="text-sm text-[#71717A] font-body mb-6">Hesabınızı yönetin</p>

            <div className="border border-red-200 bg-red-50/50 p-5">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-body text-sm font-semibold text-red-700 mb-1">Hesabı Sil</h3>
                  <p className="text-sm text-red-600/80 font-body mb-4">
                    Bu işlem geri alınamaz. Tüm verileriniz, kredileriniz ve geçmişiniz silinecektir.
                  </p>

                  {!deleteConfirm ? (
                    <button
                      data-testid="delete-account-trigger"
                      onClick={() => setDeleteConfirm(true)}
                      className="bg-white border border-red-300 text-red-600 hover:bg-red-50 px-4 py-2 text-sm font-body font-medium transition-colors flex items-center gap-2"
                    >
                      <Trash2 className="w-4 h-4" /> Hesabımı Sil
                    </button>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-sm font-body font-semibold text-red-700">Emin misiniz?</p>
                      <div className="flex gap-2">
                        <button
                          data-testid="delete-account-confirm"
                          onClick={handleDeleteAccount}
                          disabled={deleteLoading}
                          className="bg-red-600 text-white hover:bg-red-700 px-4 py-2 text-sm font-body font-medium transition-colors flex items-center gap-2 disabled:opacity-50"
                        >
                          {deleteLoading ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div> : <Trash2 className="w-4 h-4" />}
                          Evet, Hesabımı Sil
                        </button>
                        <button
                          data-testid="delete-account-cancel"
                          onClick={() => setDeleteConfirm(false)}
                          className="bg-white border border-[#E5E7EB] text-[#52525B] hover:bg-[#F9FAFB] px-4 py-2 text-sm font-body font-medium transition-colors"
                        >
                          İptal
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const CREDIT_PACKAGES_LABELS = {
  starter: 'Başlangıç',
  professional: 'Profesyonel',
  enterprise: 'Kurumsal'
};

export default UserSettingsPage;
