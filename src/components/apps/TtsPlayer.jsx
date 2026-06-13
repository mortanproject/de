import React, { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import { Loader2, Volume2, Square, X } from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const VOICES = [
  { value: 'nova', label: 'Nova' },
  { value: 'alloy', label: 'Alloy' },
  { value: 'echo', label: 'Echo' },
  { value: 'fable', label: 'Fable' },
  { value: 'onyx', label: 'Onyx' },
  { value: 'shimmer', label: 'Shimmer' },
];

const TtsPlayer = ({ text, onClose }) => {
  const audioRef = useRef(null);
  const [voice, setVoice] = useState('nova');
  const [speed, setSpeed] = useState(1.0);
  const [generating, setGenerating] = useState(false);
  const [audioUrl, setAudioUrl] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const handleGenerate = async () => {
    setGenerating(true);
    setError('');
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
    try {
      const res = await axios.post(`${API}/tts/generate`, {
        text: text.substring(0, 4096),
        voice,
        speed
      }, {
        withCredentials: true,
        responseType: 'blob'
      });
      const blobUrl = URL.createObjectURL(res.data);
      setAudioUrl(blobUrl);
      // Auto play
      setTimeout(() => {
        if (audioRef.current) {
          audioRef.current.play().catch(() => {});
          setPlaying(true);
        }
      }, 100);
    } catch (err) {
      if (err.response?.data) {
        try {
          const text = await err.response.data.text();
          const json = JSON.parse(text);
          setError(json.detail || 'Ses oluşturulamadı');
        } catch {
          setError('Ses oluşturulamadı');
        }
      } else {
        setError('Ses oluşturulamadı');
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleStop = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setPlaying(false);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 bg-[#1a1a24] border border-[#2a2a3a] shadow-2xl w-80 animate-in slide-in-from-bottom-4">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#2a2a3a]">
        <div className="flex items-center gap-2">
          <Volume2 className="w-4 h-4 text-[#4f46e5]" />
          <span className="text-xs font-medium text-white">Sesli Okuma</span>
        </div>
        <button data-testid="tts-close" onClick={onClose} className="text-[#52525B] hover:text-white transition-colors">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-4 py-3 space-y-3">
        {/* Text preview */}
        <p className="text-[11px] text-[#71717A] line-clamp-2">{text}</p>

        {/* Voice & Speed */}
        <div className="flex gap-2">
          <div className="flex-1">
            <label className="text-[9px] text-[#52525B] uppercase tracking-wider mb-0.5 block">Ses</label>
            <select
              data-testid="tts-voice-select"
              value={voice}
              onChange={e => setVoice(e.target.value)}
              className="w-full bg-[#0f0f14] border border-[#2a2a3a] text-white text-[11px] px-2 py-1.5 focus:border-[#4f46e5] focus:outline-none appearance-none cursor-pointer"
            >
              {VOICES.map(v => <option key={v.value} value={v.value}>{v.label}</option>)}
            </select>
          </div>
          <div className="w-20">
            <label className="text-[9px] text-[#52525B] uppercase tracking-wider mb-0.5 block">Hız</label>
            <select
              data-testid="tts-speed-select"
              value={speed}
              onChange={e => setSpeed(parseFloat(e.target.value))}
              className="w-full bg-[#0f0f14] border border-[#2a2a3a] text-white text-[11px] px-2 py-1.5 focus:border-[#4f46e5] focus:outline-none appearance-none cursor-pointer"
            >
              <option value={0.75}>0.75x</option>
              <option value={1.0}>1.0x</option>
              <option value={1.25}>1.25x</option>
              <option value={1.5}>1.5x</option>
            </select>
          </div>
        </div>

        {/* Audio Player */}
        {audioUrl && (
          <audio
            ref={audioRef}
            src={audioUrl}
            onEnded={() => setPlaying(false)}
            onPause={() => setPlaying(false)}
            onPlay={() => setPlaying(true)}
            controls
            className="w-full h-8"
            style={{ filter: 'invert(1) hue-rotate(180deg)', opacity: 0.8 }}
          />
        )}

        {error && <p className="text-red-400 text-[11px]">{error}</p>}

        {/* Action Buttons */}
        <div className="flex gap-2">
          <button
            data-testid="tts-generate-button"
            onClick={handleGenerate}
            disabled={generating}
            className="flex-1 bg-[#4f46e5] text-white hover:bg-[#4338ca] px-3 py-2 text-[11px] font-medium transition-colors disabled:opacity-40 flex items-center justify-center gap-1.5"
          >
            {generating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Volume2 className="w-3 h-3" />}
            {generating ? 'Oluşturuluyor...' : audioUrl ? 'Yeniden Oluştur' : 'Sesi Oluştur'}
          </button>
          {playing && (
            <button
              data-testid="tts-stop-button"
              onClick={handleStop}
              className="bg-red-500/20 text-red-400 hover:bg-red-500/30 px-3 py-2 text-[11px] font-medium transition-colors flex items-center gap-1.5"
            >
              <Square className="w-3 h-3" /> Dur
            </button>
          )}
        </div>
        <p className="text-[9px] text-[#3a3a4a] text-center">2 kredi/kullanım - Maks. 4096 karakter</p>
      </div>
    </div>
  );
};

export default TtsPlayer;
