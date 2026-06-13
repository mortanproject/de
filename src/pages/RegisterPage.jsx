import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { FcGoogle } from 'react-icons/fc';
import { Eye, EyeOff, ArrowRight, User } from 'lucide-react';

const RegisterPage = () => {
  const { register, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (password.length < 6) {
      setError('Şifre en az 6 karakter olmalıdır.');
      return;
    }

    setLoading(true);
    try {
      await register(email, password, name);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      const msg = err.response?.data?.detail || 'Kayıt başarısız. Lütfen tekrar deneyin.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2">
      {/* Left - Form */}
      <div className="flex flex-col justify-center px-8 sm:px-12 lg:px-24 py-12">
        <div className="max-w-md w-full mx-auto lg:mx-0">
          {/* Logo / Brand */}
          <div className="mb-12">
            <h1 
              data-testid="brand-logo"
              className="font-heading text-2xl font-bold text-[#09090B] tracking-tight"
            >
              GAZETECI<span className="text-[#D90429]">AI</span>
            </h1>
            <p className="text-xs uppercase tracking-[0.2em] text-[#71717A] mt-1 font-body">
              Yapay Zeka Gazetecilik Platformu
            </p>
          </div>

          {/* Heading */}
          <h2 
            data-testid="register-heading"
            className="font-heading text-3xl sm:text-4xl font-bold text-[#09090B] tracking-tight leading-tight mb-2"
          >
            Hesap Oluşturun
          </h2>
          <p className="text-base text-[#52525B] font-body mb-2">
            Kayıt olun ve <strong className="text-[#D90429]">50 ücretsiz kredi</strong> kazanın.
          </p>
          <p className="text-sm text-[#71717A] font-body mb-8">
            Hemen başlayın, yapay zeka gücüyle haberlerinizi dönüştürün.
          </p>

          {/* Google Login */}
          <button
            data-testid="google-register-button"
            onClick={loginWithGoogle}
            className="w-full flex items-center justify-center gap-3 border border-[#E5E7EB] bg-white text-[#09090B] hover:bg-[#F9FAFB] px-6 py-3.5 font-medium transition-colors font-body text-sm"
          >
            <FcGoogle className="w-5 h-5" />
            Google ile Kayıt Ol
          </button>

          {/* Divider */}
          <div className="flex items-center gap-4 my-6">
            <div className="flex-1 h-px bg-[#E5E7EB]"></div>
            <span className="text-xs text-[#71717A] font-body uppercase tracking-wider">veya</span>
            <div className="flex-1 h-px bg-[#E5E7EB]"></div>
          </div>

          {/* Register Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div 
                data-testid="register-error-message"
                className="border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm font-body"
              >
                {error}
              </div>
            )}

            <div>
              <label className="text-sm font-medium text-[#09090B] mb-1 block text-left font-body">
                Ad Soyad
              </label>
              <div className="relative">
                <input
                  data-testid="register-name-input"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Adınız ve soyadınız"
                  required
                  className="w-full border-x-0 border-t-0 border-b border-[#E5E7EB] bg-transparent px-0 py-3 focus:border-[#D90429] focus:outline-none transition-colors font-body text-[#09090B] placeholder:text-[#A1A1AA]"
                />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-[#09090B] mb-1 block text-left font-body">
                E-posta
              </label>
              <input
                data-testid="register-email-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ornek@gazete.com"
                required
                className="w-full border-x-0 border-t-0 border-b border-[#E5E7EB] bg-transparent px-0 py-3 focus:border-[#D90429] focus:outline-none transition-colors font-body text-[#09090B] placeholder:text-[#A1A1AA]"
              />
            </div>

            <div>
              <label className="text-sm font-medium text-[#09090B] mb-1 block text-left font-body">
                Şifre
              </label>
              <div className="relative">
                <input
                  data-testid="register-password-input"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="En az 6 karakter"
                  required
                  minLength={6}
                  className="w-full border-x-0 border-t-0 border-b border-[#E5E7EB] bg-transparent px-0 py-3 pr-10 focus:border-[#D90429] focus:outline-none transition-colors font-body text-[#09090B] placeholder:text-[#A1A1AA]"
                />
                <button
                  type="button"
                  data-testid="toggle-register-password-visibility"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-0 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-[#09090B] transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              data-testid="register-submit-button"
              type="submit"
              disabled={loading}
              className="w-full bg-[#D90429] text-white hover:bg-[#B00020] px-6 py-3.5 font-medium transition-colors font-body text-sm flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed mt-2"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <>
                  Kayıt Ol
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Login Link */}
          <p className="mt-8 text-sm text-[#52525B] font-body">
            Zaten hesabınız var mı?{' '}
            <Link 
              to="/giris" 
              data-testid="login-link"
              className="text-[#D90429] hover:text-[#B00020] font-medium transition-colors"
            >
              Giriş Yapın
            </Link>
          </p>
        </div>
      </div>

      {/* Right - Hero Image */}
      <div className="hidden lg:block relative">
        <img
          src="https://static.prod-images.emergentagent.com/jobs/6bb511f4-6895-420f-a42e-a8be82d763ea/images/66cc29e0deb4749fd964488371fa9fc32ed0006d164ba3dc1934064955b0a77b.png"
          alt="Gazeteci AI"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-black/20"></div>
        <div className="absolute bottom-12 left-12 right-12">
          <blockquote className="text-white font-heading text-2xl leading-relaxed">
            "Her büyük haber, doğru araçlarla başlar."
          </blockquote>
          <p className="text-white/70 text-sm font-body mt-3 uppercase tracking-wider">
            50 Ücretsiz Kredi ile Başlayın
          </p>
        </div>
      </div>
    </div>
  );
};

export default RegisterPage;
