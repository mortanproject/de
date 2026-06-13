import React, { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import axios from 'axios';
import {
  Loader2, Copy, CheckCircle, Zap, Download, Share2, Tag, Languages, FileText,
  BarChart3, Sparkles, RotateCcw
} from 'lucide-react';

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
  { value: 'ispanyolca', label: 'İspanyolca' },
  { value: 'arapca', label: 'Arapça' },
];

const OzetOlusturucu = ({ onConversationCreated }) => {
  const { user, refreshUser } = useAuth();
  const [ozetTuru, setOzetTuru] = useState('tek-paragraf');
  const [uzunluk, setUzunluk] = useState('kisa');
  const [uslup, setUslup] = useState('profesyonel');
  const [dil, setDil] = useState('turkce');
  const [kaynakMetin, setKaynakMetin] = useState('');
  const [sonuc, setSonuc] = useState('');
  const [anahtarKelimeler, setAnahtarKelimeler] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  // Stats
  const kaynakKelimeSayisi = kaynakMetin.trim() ? kaynakMetin.trim().split(/\s+/).length : 0;
  const kaynakKarakterSayisi = kaynakMetin.length;
  const sonucKelimeSayisi = sonuc.trim() ? sonuc.trim().split(/\s+/).length : 0;
  const sonucKarakterSayisi = sonuc.length;
  const kisaltmaOrani = kaynakKelimeSayisi > 0 && sonucKelimeSayisi > 0
    ? Math.round((1 - sonucKelimeSayisi / kaynakKelimeSayisi) * 100) : 0;

  const handleGenerate = async () => {
    if (!kaynakMetin.trim()) return;
    setGenerating(true);
    setError('');
    setSonuc('');
    setAnahtarKelimeler([]);

    const turuLabel = OZET_TURU_OPTIONS.find(o => o.value === ozetTuru)?.label || ozetTuru;
    const uzunlukLabel = UZUNLUK_OPTIONS.find(o => o.value === uzunluk)?.label || uzunluk;
    const uslupLabel = USLUP_OPTIONS.find(o => o.value === uslup)?.label || uslup;
    const dilLabel = DIL_OPTIONS.find(o => o.value === dil)?.label || dil;

    const prompt = `Aşağıdaki metni özetle ve sonunda anahtar kelimeleri listele.

Özet Türü: ${turuLabel}
Uzunluk: ${uzunlukLabel}
Üslup: ${uslupLabel}
Çıktı Dili: ${dilLabel}

Lütfen aşağıdaki formatta yanıt ver:
---ÖZET---
(özet metni buraya)
---ANAHTAR KELİMELER---
(virgülle ayrılmış anahtar kelimeler)

Kaynak Metin:
${kaynakMetin}`;

    try {
      const convTitle = `Özet: ${kaynakMetin.substring(0, 50).replace(/\n/g, ' ')}${kaynakMetin.length > 50 ? '...' : ''}`;
      const convRes = await axios.post(`${API}/assistant/conversations`, {
        assistant_id: 'ozet-motoru',
        title: convTitle
      }, { withCredentials: true });

      const chatRes = await axios.post(`${API}/assistant/chat`, {
        message: prompt,
        conversation_id: convRes.data.conversation_id
      }, { withCredentials: true });

      const fullResponse = chatRes.data.assistant_message.content;

      // Parse response to extract summary and keywords
      let ozetPart = fullResponse;
      let keywords = [];

      if (fullResponse.includes('---ANAHTAR KELİMELER---')) {
        const parts = fullResponse.split('---ANAHTAR KELİMELER---');
        ozetPart = parts[0].replace('---ÖZET---', '').trim();
        keywords = parts[1].trim().split(',').map(k => k.trim()).filter(Boolean);
      } else if (fullResponse.includes('---ÖZET---')) {
        ozetPart = fullResponse.replace('---ÖZET---', '').trim();
      }

      setSonuc(ozetPart);
      setAnahtarKelimeler(keywords);
      await refreshUser();

      // Notify parent to refresh conversation list
      if (onConversationCreated) {
        onConversationCreated(convRes.data.conversation_id);
      }
    } catch (err) {
      const msg = err.response?.data?.detail || 'Özet oluşturulamadı';
      setError(msg);
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = () => {
    let text = sonuc;
    if (anahtarKelimeler.length > 0) {
      text += '\n\nAnahtar Kelimeler: ' + anahtarKelimeler.join(', ');
    }
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadTxt = () => {
    let text = `ÖZET\n${'='.repeat(40)}\n\n${sonuc}`;
    if (anahtarKelimeler.length > 0) {
      text += `\n\nANAHTAR KELİMELER\n${'='.repeat(40)}\n${anahtarKelimeler.join(', ')}`;
    }
    text += `\n\nİSTATİSTİKLER\n${'='.repeat(40)}\nKaynak: ${kaynakKelimeSayisi} kelime\nÖzet: ${sonucKelimeSayisi} kelime\nKısaltma: %${kisaltmaOrani}`;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ozet_${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleShare = async () => {
    const shareText = sonuc + (anahtarKelimeler.length > 0 ? '\n\nAnahtar Kelimeler: ' + anahtarKelimeler.join(', ') : '');
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Özet', text: shareText });
      } catch {}
    } else {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleReset = () => {
    setKaynakMetin('');
    setSonuc('');
    setAnahtarKelimeler([]);
    setError('');
  };

  const selectClass = "w-full bg-[#1a1a24] border border-[#2a2a3a] text-white text-sm font-body px-3 py-2.5 focus:border-[#4f46e5] focus:outline-none appearance-none cursor-pointer transition-colors rounded-none";

  const SelectArrow = () => (
    <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-[#52525B]">
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </div>
  );

  return (
    <div className="h-full flex flex-col bg-[#0f0f14] overflow-y-auto">
      <div className="flex-1 p-5 lg:p-6 max-w-6xl mx-auto w-full">

        {/* Options Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          <div>
            <label className="text-[10px] font-body font-medium text-[#71717A] mb-1 block uppercase tracking-wider">Özet Türü</label>
            <div className="relative">
              <select data-testid="ozet-turu-select" value={ozetTuru} onChange={e => setOzetTuru(e.target.value)} className={selectClass}>
                {OZET_TURU_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <SelectArrow />
            </div>
          </div>
          <div>
            <label className="text-[10px] font-body font-medium text-[#71717A] mb-1 block uppercase tracking-wider">Uzunluk</label>
            <div className="relative">
              <select data-testid="uzunluk-select" value={uzunluk} onChange={e => setUzunluk(e.target.value)} className={selectClass}>
                {UZUNLUK_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <SelectArrow />
            </div>
          </div>
          <div>
            <label className="text-[10px] font-body font-medium text-[#71717A] mb-1 block uppercase tracking-wider">Üslup</label>
            <div className="relative">
              <select data-testid="uslup-select" value={uslup} onChange={e => setUslup(e.target.value)} className={selectClass}>
                {USLUP_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <SelectArrow />
            </div>
          </div>
          <div>
            <label className="text-[10px] font-body font-medium text-[#71717A] mb-1 block uppercase tracking-wider flex items-center gap-1"><Languages className="w-3 h-3" /> Çıktı Dili</label>
            <div className="relative">
              <select data-testid="dil-select" value={dil} onChange={e => setDil(e.target.value)} className={selectClass}>
                {DIL_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
              <SelectArrow />
            </div>
          </div>
        </div>

        {/* Main Content: Source + Result */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
          {/* Source Text */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[10px] font-body font-medium text-[#71717A] uppercase tracking-wider">Kaynak Metin</label>
              <div className="flex items-center gap-3">
                <span className="text-[10px] font-body text-[#3a3a4a]">{kaynakKelimeSayisi} kelime</span>
                <span className="text-[10px] font-body text-[#3a3a4a]">{kaynakKarakterSayisi} karakter</span>
              </div>
            </div>
            <textarea
              data-testid="kaynak-metin-input"
              value={kaynakMetin}
              onChange={e => setKaynakMetin(e.target.value)}
              placeholder="Özetlenecek metni buraya yapıştırın..."
              className="w-full h-72 bg-[#1a1a24] border border-[#2a2a3a] text-white text-sm font-body px-4 py-3 focus:border-[#4f46e5] focus:outline-none resize-none transition-colors placeholder:text-[#3a3a4a]"
            />
          </div>

          {/* Result */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[10px] font-body font-medium text-[#71717A] uppercase tracking-wider">Oluşturulan Özet</label>
              {sonuc && (
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-body text-[#3a3a4a]">{sonucKelimeSayisi} kelime</span>
                  <button data-testid="copy-result-button" onClick={handleCopy} className="flex items-center gap-1 text-[10px] font-body text-[#52525B] hover:text-white transition-colors" title="Kopyala">
                    {copied ? <CheckCircle className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3" />}
                  </button>
                  <button data-testid="download-txt-button" onClick={handleDownloadTxt} className="text-[#52525B] hover:text-white transition-colors" title="TXT İndir">
                    <Download className="w-3 h-3" />
                  </button>
                  <button data-testid="share-button" onClick={handleShare} className="text-[#52525B] hover:text-white transition-colors" title="Paylaş">
                    <Share2 className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
            <div
              data-testid="ozet-result"
              className="w-full h-72 bg-[#1a1a24] border border-[#2a2a3a] text-sm font-body px-4 py-3 overflow-y-auto"
            >
              {generating ? (
                <div className="flex items-center gap-2 text-[#71717A]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#4f46e5]" />
                  <span>Özet oluşturuluyor...</span>
                </div>
              ) : error ? (
                <p className="text-red-400">{error}</p>
              ) : sonuc ? (
                <p className="text-[#e4e4e7] whitespace-pre-wrap leading-relaxed">{sonuc}</p>
              ) : (
                <p className="text-[#3a3a4a]">Özetiniz burada görünecek...</p>
              )}
            </div>
          </div>
        </div>

        {/* Keywords Section */}
        {anahtarKelimeler.length > 0 && (
          <div data-testid="keywords-section" className="bg-[#1a1a24] border border-[#2a2a3a] px-4 py-3 mb-4">
            <div className="flex items-center gap-2 mb-2">
              <Tag className="w-3.5 h-3.5 text-[#4f46e5]" />
              <span className="text-[10px] font-body font-medium text-[#71717A] uppercase tracking-wider">Anahtar Kelimeler</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {anahtarKelimeler.map((k, i) => (
                <span key={i} className="bg-[#4f46e5]/10 text-[#8b8bf5] text-[11px] font-body px-2.5 py-1 border border-[#4f46e5]/20">
                  {k}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Stats Bar (when result exists) */}
        {sonuc && (
          <div data-testid="stats-bar" className="bg-[#1a1a24] border border-[#2a2a3a] px-4 py-3 mb-4 flex items-center gap-6 flex-wrap">
            <div className="flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5 text-[#4f46e5]" />
              <span className="text-[10px] font-body font-medium text-[#71717A] uppercase tracking-wider">İstatistikler</span>
            </div>
            <div className="flex items-center gap-1 text-[11px] font-body text-[#a1a1aa]">
              <FileText className="w-3 h-3 text-[#52525B]" />
              Kaynak: <span className="text-white font-semibold">{kaynakKelimeSayisi}</span> kelime
            </div>
            <div className="flex items-center gap-1 text-[11px] font-body text-[#a1a1aa]">
              <Sparkles className="w-3 h-3 text-[#52525B]" />
              Özet: <span className="text-white font-semibold">{sonucKelimeSayisi}</span> kelime
            </div>
            <div className="flex items-center gap-1 text-[11px] font-body text-[#a1a1aa]">
              Kısaltma: <span className="text-green-400 font-semibold">%{kisaltmaOrani}</span>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center gap-3 flex-wrap">
          <button
            data-testid="ozet-olustur-button"
            onClick={handleGenerate}
            disabled={generating || !kaynakMetin.trim()}
            className="bg-[#4f46e5] text-white hover:bg-[#4338ca] px-6 py-2.5 text-sm font-body font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
            Özeti Oluştur
          </button>

          {(sonuc || kaynakMetin) && (
            <button
              data-testid="reset-button"
              onClick={handleReset}
              className="bg-[#1a1a24] border border-[#2a2a3a] text-[#a1a1aa] hover:text-white hover:border-[#52525B] px-4 py-2.5 text-sm font-body font-medium transition-colors flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" /> Sıfırla
            </button>
          )}

          <span className="text-[10px] font-body text-[#52525B] flex items-center gap-1 ml-auto">
            <Zap className="w-3 h-3 text-[#D90429]" />
            2 kredi/kullanım | Kalan: <span className="text-white">{user?.credits ?? 0}</span>
          </span>
        </div>
      </div>
    </div>
  );
};

export default OzetOlusturucu;
