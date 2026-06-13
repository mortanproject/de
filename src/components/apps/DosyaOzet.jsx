import React, { useState, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import axios from 'axios';
import { Loader2, Upload, Zap, Copy, CheckCircle, Tag, FileText, File, X } from 'lucide-react';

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

const DosyaOzet = ({ onTtsRequest }) => {
  const { user, refreshUser } = useAuth();
  const fileRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [ozetTuru, setOzetTuru] = useState('tek-paragraf');
  const [uzunluk, setUzunluk] = useState('orta');
  const [uslup, setUslup] = useState('profesyonel');
  const [dil, setDil] = useState('turkce');
  const [sonuc, setSonuc] = useState('');
  const [keywords, setKeywords] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!['pdf', 'docx', 'txt'].includes(ext)) {
      setError('Desteklenmeyen dosya formatı. PDF, DOCX veya TXT yükleyin.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Dosya boyutu 10MB\'dan büyük olamaz.');
      return;
    }
    setSelectedFile(file);
    setError('');
  };

  const handleGenerate = async () => {
    if (!selectedFile) return;
    setGenerating(true);
    setError('');
    setSonuc('');
    setKeywords([]);

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('ozet_turu', ozetTuru);
    formData.append('uzunluk', uzunluk);
    formData.append('uslup', uslup);
    formData.append('dil', dil);

    try {
      const res = await axios.post(`${API}/summarize/file`, formData, {
        withCredentials: true,
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setSonuc(res.data.ozet);
      setKeywords(res.data.keywords || []);
      await refreshUser();
    } catch (err) {
      setError(err.response?.data?.detail || 'Dosya özetlenemedi');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(sonuc);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getFileIcon = (name) => {
    const ext = name?.split('.').pop()?.toLowerCase();
    if (ext === 'pdf') return <FileText className="w-5 h-5 text-red-400" />;
    if (ext === 'docx') return <File className="w-5 h-5 text-blue-400" />;
    return <FileText className="w-5 h-5 text-[#71717A]" />;
  };

  const selectClass = "w-full bg-[#1a1a24] border border-[#2a2a3a] text-white text-sm px-3 py-2 focus:border-[#4f46e5] focus:outline-none appearance-none cursor-pointer transition-colors";
  const SelectArrow = () => (
    <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-[#52525B]">
      <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M3 4.5L6 7.5L9 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* File Upload Area */}
      <div>
        <label className="text-[10px] font-medium text-[#71717A] mb-1.5 block uppercase tracking-wider">Dosya Yükle</label>
        {!selectedFile ? (
          <div
            data-testid="file-drop-zone"
            onClick={() => fileRef.current?.click()}
            className="border-2 border-dashed border-[#2a2a3a] bg-[#1a1a24] hover:border-[#4f46e5]/50 transition-colors cursor-pointer px-6 py-10 text-center"
          >
            <Upload className="w-8 h-8 text-[#3a3a4a] mx-auto mb-3" />
            <p className="text-sm text-[#71717A] mb-1">Dosyanızı sürükleyin veya tıklayın</p>
            <p className="text-[11px] text-[#3a3a4a]">PDF, DOCX, TXT - Maks. 10MB</p>
          </div>
        ) : (
          <div className="bg-[#1a1a24] border border-[#2a2a3a] px-4 py-3 flex items-center gap-3">
            {getFileIcon(selectedFile.name)}
            <div className="flex-1 min-w-0">
              <p className="text-sm text-white truncate">{selectedFile.name}</p>
              <p className="text-[11px] text-[#52525B]">{(selectedFile.size / 1024).toFixed(1)} KB</p>
            </div>
            <button onClick={() => { setSelectedFile(null); setSonuc(''); setKeywords([]); }} className="text-[#52525B] hover:text-red-400 transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        <input ref={fileRef} type="file" accept=".pdf,.docx,.txt" onChange={handleFileSelect} className="hidden" />
      </div>

      {/* Options Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div>
          <label className="text-[10px] font-medium text-[#71717A] mb-1 block uppercase tracking-wider">Özet Türü</label>
          <div className="relative">
            <select value={ozetTuru} onChange={e => setOzetTuru(e.target.value)} className={selectClass}>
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
        data-testid="dosya-ozet-button"
        onClick={handleGenerate}
        disabled={generating || !selectedFile}
        className="bg-[#4f46e5] text-white hover:bg-[#4338ca] px-6 py-2.5 text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2"
      >
        {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
        Dosyadan Özet Oluştur
      </button>

      {error && <p data-testid="file-error" className="text-red-400 text-sm">{error}</p>}

      {sonuc && (
        <div className="space-y-3">
          <div className="bg-[#1a1a24] border border-[#2a2a3a] px-4 py-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] text-[#71717A] uppercase tracking-wider">Özet</span>
              <div className="flex items-center gap-2">
                <button onClick={handleCopy} className="text-[#52525B] hover:text-white transition-colors">
                  {copied ? <CheckCircle className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
                {onTtsRequest && (
                  <button data-testid="file-tts-button" onClick={() => onTtsRequest(sonuc)} className="text-[#52525B] hover:text-[#4f46e5] transition-colors" title="Sesli Oku">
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

export default DosyaOzet;
