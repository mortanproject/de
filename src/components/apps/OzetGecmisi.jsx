import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import axios from 'axios';
import { Loader2, Search, Trash2, Clock, Link2, FileText, GitCompare, LayoutTemplate, ChevronLeft, ChevronRight, BookOpen } from 'lucide-react';

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const TYPE_LABELS = {
  text: { label: 'Metin', icon: BookOpen, color: 'text-blue-400' },
  url: { label: 'URL', icon: Link2, color: 'text-green-400' },
  file: { label: 'Dosya', icon: FileText, color: 'text-orange-400' },
  comparative: { label: 'Karşılaştırma', icon: GitCompare, color: 'text-purple-400' },
  template: { label: 'Şablon', icon: LayoutTemplate, color: 'text-yellow-400' },
};

const TYPE_FILTERS = [
  { value: 'all', label: 'Tümü' },
  { value: 'text', label: 'Metin' },
  { value: 'url', label: 'URL' },
  { value: 'file', label: 'Dosya' },
  { value: 'comparative', label: 'Karşılaştırma' },
  { value: 'template', label: 'Şablon' },
];

const OzetGecmisi = ({ onTtsRequest }) => {
  const [summaries, setSummaries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [expandedId, setExpandedId] = useState(null);

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (search) params.set('search', search);
      if (typeFilter !== 'all') params.set('type_filter', typeFilter);
      const res = await axios.get(`${API}/summarize/history?${params}`, { withCredentials: true });
      setSummaries(res.data.summaries || []);
      setTotalPages(res.data.pages || 1);
    } catch {} finally {
      setLoading(false);
    }
  }, [page, search, typeFilter]);

  useEffect(() => { fetchHistory(); }, [fetchHistory]);

  const handleDelete = async (summaryId) => {
    try {
      await axios.delete(`${API}/summarize/history/${summaryId}`, { withCredentials: true });
      setSummaries(prev => prev.filter(s => s.summary_id !== summaryId));
    } catch {}
  };

  const handleSearch = (e) => {
    e.preventDefault();
    setPage(1);
    fetchHistory();
  };

  const formatDate = (d) => {
    try {
      return new Date(d).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch { return ''; }
  };

  return (
    <div className="space-y-4">
      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <form onSubmit={handleSearch} className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#52525B]" />
          <input
            data-testid="history-search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Özetlerde ara..."
            className="w-full bg-[#1a1a24] border border-[#2a2a3a] text-white text-sm pl-10 pr-3 py-2.5 focus:border-[#4f46e5] focus:outline-none transition-colors placeholder:text-[#3a3a4a]"
          />
        </form>
        <div className="flex gap-1.5 flex-wrap">
          {TYPE_FILTERS.map(f => (
            <button
              key={f.value}
              data-testid={`filter-${f.value}`}
              onClick={() => { setTypeFilter(f.value); setPage(1); }}
              className={`px-3 py-2 text-[11px] font-medium border transition-colors ${
                typeFilter === f.value
                  ? 'bg-[#4f46e5] border-[#4f46e5] text-white'
                  : 'bg-[#1a1a24] border-[#2a2a3a] text-[#71717A] hover:border-[#4f46e5]/40 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-5 h-5 text-[#4f46e5] animate-spin" />
        </div>
      ) : summaries.length === 0 ? (
        <div className="text-center py-12">
          <Clock className="w-8 h-8 text-[#2a2a3a] mx-auto mb-3" />
          <p className="text-sm text-[#52525B]">Henüz özet geçmişi bulunmuyor.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {summaries.map(s => {
            const typeInfo = TYPE_LABELS[s.type] || TYPE_LABELS.text;
            const Icon = typeInfo.icon;
            const isExpanded = expandedId === s.summary_id;

            return (
              <div
                key={s.summary_id}
                data-testid={`history-item-${s.summary_id}`}
                className="bg-[#1a1a24] border border-[#2a2a3a] transition-colors hover:border-[#3a3a4a]"
              >
                <div
                  className="flex items-start gap-3 px-4 py-3 cursor-pointer"
                  onClick={() => setExpandedId(isExpanded ? null : s.summary_id)}
                >
                  <Icon className={`w-4 h-4 mt-0.5 flex-shrink-0 ${typeInfo.color}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className={`text-[10px] font-medium ${typeInfo.color} uppercase`}>{typeInfo.label}</span>
                      {s.meta?.title && <span className="text-[10px] text-[#52525B] truncate">- {s.meta.title}</span>}
                      {s.meta?.filename && <span className="text-[10px] text-[#52525B] truncate">- {s.meta.filename}</span>}
                      {s.meta?.template_name && <span className="text-[10px] text-[#52525B] truncate">- {s.meta.template_name}</span>}
                    </div>
                    <p className={`text-sm text-[#e4e4e7] ${isExpanded ? 'whitespace-pre-wrap' : 'line-clamp-2'}`}>
                      {s.result}
                    </p>
                    <div className="flex items-center gap-3 mt-1.5">
                      <span className="text-[10px] text-[#52525B]">{formatDate(s.created_at)}</span>
                      {s.keywords?.length > 0 && (
                        <span className="text-[10px] text-[#52525B]">{s.keywords.length} anahtar kelime</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {onTtsRequest && (
                      <button
                        data-testid={`history-tts-${s.summary_id}`}
                        onClick={(e) => { e.stopPropagation(); onTtsRequest(s.result); }}
                        className="text-[#52525B] hover:text-[#4f46e5] transition-colors p-1"
                        title="Sesli Oku"
                      >
                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>
                      </button>
                    )}
                    <button
                      data-testid={`history-delete-${s.summary_id}`}
                      onClick={(e) => { e.stopPropagation(); handleDelete(s.summary_id); }}
                      className="text-[#52525B] hover:text-red-400 transition-colors p-1"
                      title="Sil"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Expanded keywords */}
                {isExpanded && s.keywords?.length > 0 && (
                  <div className="px-4 pb-3 border-t border-[#2a2a3a] pt-2">
                    <div className="flex flex-wrap gap-1.5">
                      {s.keywords.map((k, i) => (
                        <span key={i} className="bg-[#4f46e5]/10 text-[#8b8bf5] text-[10px] px-2 py-0.5 border border-[#4f46e5]/20">{k}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <button
            data-testid="history-prev"
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="text-[#52525B] hover:text-white disabled:opacity-30 transition-colors p-1"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-[11px] text-[#71717A]">
            Sayfa {page} / {totalPages}
          </span>
          <button
            data-testid="history-next"
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="text-[#52525B] hover:text-white disabled:opacity-30 transition-colors p-1"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};

export default OzetGecmisi;
