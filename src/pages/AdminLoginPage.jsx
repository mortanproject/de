import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { ArrowRight, Shield } from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const AdminLoginPage = () => {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await axios.post(`${API}/admin/login`, { username, password }, { withCredentials: true });
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err.response?.data?.detail || 'Giriş başarısız');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0f0f14] flex items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-xl bg-[#4f46e5]/20 flex items-center justify-center mx-auto mb-4">
            <Shield className="w-6 h-6 text-[#4f46e5]" />
          </div>
          <h1 className="font-heading text-2xl font-bold text-white tracking-tight">
            Admin Paneli
          </h1>
          <p className="text-sm text-[#71717A] font-body mt-1">Yönetim paneline giriş yapın</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div data-testid="admin-login-error" className="bg-red-500/10 border border-red-500/20 text-red-400 px-4 py-2.5 text-sm font-body rounded-md">
              {error}
            </div>
          )}

          <div>
            <label className="text-xs font-medium text-[#a1a1aa] mb-1 block font-body">Kullanıcı Adı</label>
            <input
              data-testid="admin-username-input"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              required
              className="w-full bg-[#1a1a24] border border-[#2a2a3a] rounded-md px-4 py-2.5 text-white font-body text-sm focus:border-[#4f46e5] focus:outline-none transition-colors placeholder:text-[#52525B]"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-[#a1a1aa] mb-1 block font-body">Şifre</label>
            <input
              data-testid="admin-password-input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Şifre"
              required
              className="w-full bg-[#1a1a24] border border-[#2a2a3a] rounded-md px-4 py-2.5 text-white font-body text-sm focus:border-[#4f46e5] focus:outline-none transition-colors placeholder:text-[#52525B]"
            />
          </div>

          <button
            data-testid="admin-login-submit"
            type="submit"
            disabled={loading}
            className="w-full bg-[#4f46e5] text-white hover:bg-[#4338ca] rounded-md px-6 py-2.5 font-medium transition-colors font-body text-sm flex items-center justify-center gap-2 disabled:opacity-50 mt-2"
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
            ) : (
              <>Giriş Yap <ArrowRight className="w-4 h-4" /></>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};

export default AdminLoginPage;
