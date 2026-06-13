import React, { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import axios from 'axios';
import { Loader2, GitCompare, Zap, Copy, CheckCircle, Tag } from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const DIL_OPTIONS = [
  { value: 'turkce', label: 'Türkçe' },
  { value: 'ingilizce', label: 'İngilizce' },
  { value: 'almanca', label: 'Almanca' },
  { value: 'fransizca', label: 'Fransızca' },
];

const KarsilastirmaOzet = ({ onTtsRequest }) => {
  const { user, refreshUser } = useAuth();
  const [text1, setText1] = useState('');
  const [text2, setText2] = useState('');
  const [dil, setDil] = useState('turkce');
  const [sonuc, setSonuc] = useState('');
  const [keywords, setKeywords] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const handleGenerate = async () => {
    if (!text1.trim() || !text2.trim()) return;
    setGenerating(true);
    setError('');
    setSonuc('');
    setKeywords([]);
    try {
      const res = await axios.post(`${API}/summarize/comparative`, {
        text1: text1.trim(), text2: text2.trim(), dil
      }, { withCredentials: true });
      setSonuc(res.data.result);
      setKeywords(res.data.keywords || []);
      await refreshUser();
    } catch (err) {
      setError(err.response?.data?.detail || 'Karşılaştırma yapılamadı');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(sonuc);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-[10px] font-medium text-[#71717A] uppercase tracking-wider">Metin 1</label>
            <span className="text-[10px] text-[#3a3a4a]">{text1.trim().split(/\s+/).filter(Boolean).length} kelime</span>
          </div>
          <textarea
            data-testid="compare-text1"
            value={text1}
            onChange={e => setText1(e.target.value)}
            placeholder="Birinci metni buraya yapıştırın..."
            className="w-full h-48 bg-[#1a1a24] border border-[#2a2a3a] text-white text-sm px-4 py-3 focus:border-[#4f46e5] focus:outline-none resize-none transition-colors placeholder:text-[#3a3a4a]"
          />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-[10px] font-medium text-[#71717A] uppercase tracking-wider">Metin 2</label>
            <span className="text-[10px] text-[#3a3a4a]">{text2.trim().split(/\s+/).filter(Boolean).length} kelime</span>
          </div>
          <textarea
            data-testid="compare-text2"
            value={text2}
            onChange={e => setText2(e.target.value)}
            placeholder="İkinci metni buraya yapıştırın..."
            className="w-full h-48 bg-[#1a1a24] border border-[#2a2a3a] text-white text-sm px-4 py-3 focus:border-[#4f46e5] focus:outline-none resize-none transition-colors placeholder:text-[#3a3a4a]"
          />
        </div>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <div>
          <label className="text-[10px] font-medium text-[#71717A] mb-1 block uppercase tracking-wider">Dil</label>
          <div className="relative">
            <select value={dil} onChange={e => setDil(e.target.value)} className="bg-[#1a1a24] border border-[#2a2a3a] text-white text-sm px-3 py-2 focus:border-[#4f46e5] focus:outline-none appearance-none cursor-pointer transition-colors pr-8">
              {DIL_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-[#52525B]">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </div>
          </div>
        </div>
        <button
          data-testid="compare-button"
          onClick={handleGenerate}
          disabled={generating || !text1.trim() || !text2.trim()}
          className="bg-[#4f46e5] text-white hover:bg-[#4338ca] px-6 py-2.5 text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2 mt-4"
        >
          {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <GitCompare className="w-4 h-4" />}
          Karşılaştır
        </button>
      </div>

      {error && <p data-testid="compare-error" className="text-red-400 text-sm">{error}</p>}

      {sonuc && (
        <div className="space-y-3">
          <div className="bg-[#1a1a24] border border-[#2a2a3a] px-4 py-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] text-[#71717A] uppercase tracking-wider">Karşılaştırma Sonucu</span>
              <div className="flex items-center gap-2">
                <button onClick={handleCopy} className="text-[#52525B] hover:text-white transition-colors">
                  {copied ? <CheckCircle className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
                {onTtsRequest && (
                  <button data-testid="compare-tts-button" onClick={() => onTtsRequest(sonuc)} className="text-[#52525B] hover:text-[#4f46e5] transition-colors" title="Sesli Oku">
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>
                  </button>
                )}
              </div>
            </div>
            <div className="text-sm text-[#e4e4e7] whitespace-pre-wrap leading-relaxed">{sonuc}</div>
          </div>
          {keywords.length > 0 && (
            <div className="bg-[#1a1a24] border border-[#2a2a3a] px-4 py-3">
              <div className="flex items-center gap-2 mb-2">
                <Tag className="w-3.5 h-3.5 text-[#4f46e5]" />
                <span className="text-[10px] font-medium text-[#71717A] uppercase tracking-wider">Anahtar Kelimeler</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {keywords.map((k, i) => (
                  <span key={i} className="bg-[#4f46e5]/10 text-[#8b8bf5] text-[11px] px-2.5 py-1 border border-[#4f46e5]/20">{k}</span>
                ))}
              </div>
            </div>
          )}
          <span className="text-[10px] text-[#52525B] flex items-center gap-1">
            <Zap className="w-3 h-3 text-[#D90429]" /> 4 kredi kullanıldı | Kalan: <span className="text-white">{user?.credits ?? 0}</span>
          </span>
        </div>
      )}
    </div>
  );
};

export default KarsilastirmaOzet;
