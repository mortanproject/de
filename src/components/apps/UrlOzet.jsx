import React, { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import axios from 'axios';
import { Loader2, Link2, Zap, Copy, CheckCircle, Download, Tag, BarChart3, FileText, Sparkles } from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const OZET_TURU_OPTIONS = [
  { value: 'tek-paragraf', label: 'Tek Paragraf' },
  { value: 'maddeler', label: 'Madde Madde' },
  { value: 'detayli', label: 'Detaylı Özet' },
  { value: 'baslik-ozet', label: 'Başlık + Özet' },
];
const UZUNLUK_OPTIONS = [
  { value: 'kisa', label: 'Kısa' },
  { value: 'orta', label: 'Orta' },
  { value: 'uzun', label: 'Uzun' },
];
const USLUP_OPTIONS = [
  { value: 'profesyonel', label: 'Profesyonel' },
  { value: 'basit', label: 'Basit ve Anlaşılır' },
  { value: 'akademik', label: 'Akademik' },
  { value: 'gazetecilik', label: 'Gazetecilik' },
];
const DIL_OPTIONS = [
  { value: 'turkce', label: 'Türkçe' },
  { value: 'ingilizce', label: 'İngilizce' },
  { value: 'almanca', label: 'Almanca' },
  { value: 'fransizca', label: 'Fransızca' },
];

const UrlOzet = ({ onTtsRequest }) => {
  const { user, refreshUser } = useAuth();
  const [url, setUrl] = useState('');
  const [ozetTuru, setOzetTuru] = useState('tek-paragraf');
  const [uzunluk, setUzunluk] = useState('orta');
  const [uslup, setUslup] = useState('profesyonel');
  const [dil, setDil] = useState('turkce');
  const [sonuc, setSonuc] = useState('');
  const [pageTitle, setPageTitle] = useState('');
  const [keywords, setKeywords] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const handleGenerate = async () => {
    if (!url.trim()) return;
    setGenerating(true);
    setError('');
    setSonuc('');
    setKeywords([]);
    setPageTitle('');
    try {
      const res = await axios.post(`${API}/summarize/url`, {
        url: url.trim(), ozet_turu: ozetTuru, uzunluk, uslup, dil
      }, { withCredentials: true });
      setSonuc(res.data.ozet);
      setKeywords(res.data.keywords || []);
      setPageTitle(res.data.title || '');
      await refreshUser();
    } catch (err) {
      setError(err.response?.data?.detail || 'URL özetlenemedi');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(sonuc);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const selectClass = "w-full bg-[#1a1a24] border border-[#2a2a3a] text-white text-sm px-3 py-2 focus:border-[#4f46e5] focus:outline-none appearance-none cursor-pointer transition-colors";
  const SelectArrow = () => (
    <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-[#52525B]">
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* URL Input */}
      <div>
        <label className="text-[10px] font-medium text-[#71717A] mb-1 block uppercase tracking-wider">Web Sayfası URL</label>
        <div className="flex gap-2">
          <div className="flex-1 relative">
            <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#52525B]" />
            <input
              data-testid="url-input"
              value={url}
              onChange={e => setUrl(e.target.value)}
              placeholder="https://www.ornek.com/haber/..."
              className="w-full bg-[#1a1a24] border border-[#2a2a3a] text-white text-sm pl-10 pr-3 py-2.5 focus:border-[#4f46e5] focus:outline-none transition-colors placeholder:text-[#3a3a4a]"
            />
          </div>
        </div>
      </div>

      {/* Options Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div>
          <label className="text-[10px] font-medium text-[#71717A] mb-1 block uppercase tracking-wider">Özet Türü</label>
          <div className="relative">
            <select data-testid="url-ozet-turu" value={ozetTuru} onChange={e => setOzetTuru(e.target.value)} className={selectClass}>
              {OZET_TURU_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <SelectArrow />
          </div>
        </div>
        <div>
          <label className="text-[10px] font-medium text-[#71717A] mb-1 block uppercase tracking-wider">Uzunluk</label>
          <div className="relative">
            <select value={uzunluk} onChange={e => setUzunluk(e.target.value)} className={selectClass}>
              {UZUNLUK_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <SelectArrow />
          </div>
        </div>
        <div>
          <label className="text-[10px] font-medium text-[#71717A] mb-1 block uppercase tracking-wider">Üslup</label>
          <div className="relative">
            <select value={uslup} onChange={e => setUslup(e.target.value)} className={selectClass}>
              {USLUP_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <SelectArrow />
          </div>
        </div>
        <div>
          <label className="text-[10px] font-medium text-[#71717A] mb-1 block uppercase tracking-wider">Dil</label>
          <div className="relative">
            <select value={dil} onChange={e => setDil(e.target.value)} className={selectClass}>
              {DIL_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <SelectArrow />
          </div>
        </div>
      </div>

      {/* Generate Button */}
      <button
        data-testid="url-ozet-button"
        onClick={handleGenerate}
        disabled={generating || !url.trim()}
        className="bg-[#4f46e5] text-white hover:bg-[#4338ca] px-6 py-2.5 text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2"
      >
        {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
        URL'den Özet Oluştur
      </button>

      {/* Error */}
      {error && <p data-testid="url-error" className="text-red-400 text-sm">{error}</p>}

      {/* Result */}
      {sonuc && (
        <div className="space-y-3">
          {pageTitle && (
            <div className="bg-[#1a1a24] border border-[#2a2a3a] px-4 py-2">
              <p className="text-[10px] text-[#71717A] uppercase tracking-wider mb-0.5">Sayfa Başlığı</p>
              <p className="text-sm text-white">{pageTitle}</p>
            </div>
          )}
          <div className="bg-[#1a1a24] border border-[#2a2a3a] px-4 py-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] text-[#71717A] uppercase tracking-wider">Özet</span>
              <div className="flex items-center gap-2">
                <button onClick={handleCopy} className="text-[#52525B] hover:text-white transition-colors" title="Kopyala">
                  {copied ? <CheckCircle className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
                {onTtsRequest && (
                  <button data-testid="url-tts-button" onClick={() => onTtsRequest(sonuc)} className="text-[#52525B] hover:text-[#4f46e5] transition-colors" title="Sesli Oku">
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>
                  </button>
                )}
              </div>
            </div>
            <p className="text-sm text-[#e4e4e7] whitespace-pre-wrap leading-relaxed">{sonuc}</p>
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
            <Zap className="w-3 h-3 text-[#D90429]" /> 3 kredi kullanıldı | Kalan: <span className="text-white">{user?.credits ?? 0}</span>
          </span>
        </div>
      )}
    </div>
  );
};

export default UrlOzet;
