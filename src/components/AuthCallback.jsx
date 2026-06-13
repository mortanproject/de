import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

const AuthCallback = () => {
  const navigate = useNavigate();
  const { exchangeGoogleSession } = useAuth();
  const hasProcessed = useRef(false);

  useEffect(() => {
    if (hasProcessed.current) return;
    hasProcessed.current = true;

    const processSession = async () => {
      const hash = window.location.hash;
      const params = new URLSearchParams(hash.replace('#', ''));
      const sessionId = params.get('session_id');

      if (sessionId) {
        try {
          const userData = await exchangeGoogleSession(sessionId);
          navigate('/dashboard', { replace: true, state: { user: userData } });
        } catch (error) {
          console.error('Google auth failed:', error);
          navigate('/giris', { replace: true });
        }
      } else {
        navigate('/giris', { replace: true });
      }
    };

    processSession();
  }, [exchangeGoogleSession, navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-white">
      <div className="text-center">
        <div className="w-8 h-8 border-2 border-[#D90429] border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
        <p className="text-[#52525B] font-body">Giriş yapılıyor...</p>
      </div>
    </div>
  );
};

export default AuthCallback;
