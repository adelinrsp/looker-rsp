
import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as ReTooltip,
  ResponsiveContainer, Cell, LineChart, Line, Legend, LabelList
} from 'recharts';
import { Lead } from '../types';

interface Props {
  leads: Lead[];
  startDate: string;
  endDate: string;
}

const TECH_STATUS = 'Opportunité Service Technique';
const SOLD_STATUSES = ['Vendu', 'Installé'];

const PALETTE = [
  '#f59e0b', '#3b82f6', '#10b981', '#8b5cf6',
  '#ef4444', '#06b6d4', '#f97316', '#84cc16',
  '#ec4899', '#14b8a6',
];

const PERSON_COLORS: Record<string, string> = {
  'MEHDI': '#FFBE00',
  'STÉPHANE': '#001D3D',
  'STEPHANE': '#001D3D',
};

const getPersonColor = (name: string, fallbackIndex: number): string =>
  PERSON_COLORS[name.trim().toUpperCase()] ?? PALETTE[fallbackIndex % PALETTE.length];

const parseAmount = (v?: string | number): number => {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return isNaN(v) ? 0 : v;
  const cleaned = String(v).replace(/[€\s]/g, '').replace(',', '.');
  const n = parseFloat(cleaned);
  return isNaN(n) ? 0 : n;
};

const dateToNum = (val: any): number => {
  if (!val) return 0;
  let s = String(val).trim();
  if (s.includes('T')) s = s.split('T')[0];
  const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (dmy) {
    let y = parseInt(dmy[3]); if (y < 100) y += 2000;
    return y * 10000 + parseInt(dmy[2]) * 100 + parseInt(dmy[1]);
  }
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return parseInt(iso[1]) * 10000 + parseInt(iso[2]) * 100 + parseInt(iso[3]);
  const d = new Date(s);
  if (!isNaN(d.getTime())) return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  return 0;
};

const TechPerformanceAnalysis: React.FC<Props> = ({ leads, startDate, endDate }) => {
  const [viewMode, setViewMode] = useState<'team' | 'individual'>('team');
  const [selectedSources, setSelectedSources] = useState<string[]>([]);
  const [selectedPersons, setSelectedPersons] = useState<string[]>([]);
  const [selectedIndividual, setSelectedIndividual] = useState<string>('');
  const [sourceOpen, setSourceOpen] = useState(false);
  const [personOpen, setPersonOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS = 12;

  const sourceRef = useRef<HTMLDivElement>(null);
  const personRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (sourceRef.current && !sourceRef.current.contains(e.target as Node)) setSourceOpen(false);
      if (personRef.current && !personRef.current.contains(e.target as Node)) setPersonOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Tech leads dans la période
  const baseTechLeads = useMemo(() => {
    const sLimit = dateToNum(startDate);
    const eLimit = dateToNum(endDate);
    return leads.filter(l => {
      if (l.status !== TECH_STATUS) return false;
      const n = dateToNum(l.dateEntry);
      return n >= sLimit && n <= eLimit;
    });
  }, [leads, startDate, endDate]);

  const availableSources = useMemo(() =>
    Array.from(new Set(baseTechLeads.map(l => l.source).filter(Boolean))).sort()
  , [baseTechLeads]);

  const availablePersons = useMemo(() =>
    Array.from(new Set(baseTechLeads.map(l => l.salesperson?.trim()).filter(Boolean))).sort() as string[]
  , [baseTechLeads]);

  useEffect(() => {
    if (availablePersons.length > 0 && !selectedIndividual) {
      setSelectedIndividual(availablePersons[0]);
    }
  }, [availablePersons]);

  // Leads filtrés (source + commercial)
  const filteredLeads = useMemo(() => baseTechLeads.filter(l => {
    const srcOk = selectedSources.length === 0 || selectedSources.includes(l.source);
    const perOk = selectedPersons.length === 0 || selectedPersons.includes(l.salesperson?.trim() || '');
    return srcOk && perOk;
  }), [baseTechLeads, selectedSources, selectedPersons]);

  // KPIs
  const kpis = useMemo(() => {
    const total = filteredLeads.length;
    const sold = filteredLeads.filter(l => SOLD_STATUSES.includes(l.salesStatus || '')).length;
    const revenue = filteredLeads
      .filter(l => SOLD_STATUSES.includes(l.salesStatus || ''))
      .reduce((acc, l) => acc + parseAmount(l.amount), 0);
    return { total, sold, revenue, rate: total > 0 ? (sold / total) * 100 : 0, inProgress: total - sold };
  }, [filteredLeads]);

  // Par source
  const sourceData = useMemo(() => {
    const map: Record<string, { total: number; sold: number }> = {};
    filteredLeads.forEach(l => {
      const src = l.source || 'Inconnue';
      if (!map[src]) map[src] = { total: 0, sold: 0 };
      map[src].total++;
      if (SOLD_STATUSES.includes(l.salesStatus || '')) map[src].sold++;
    });
    return Object.entries(map)
      .map(([name, v]) => ({ name, ...v, taux: v.total > 0 ? Math.round(v.sold / v.total * 100) : 0 }))
      .sort((a, b) => b.total - a.total);
  }, [filteredLeads]);

  // Par commercial
  const personData = useMemo(() => {
    const map: Record<string, { total: number; sold: number; revenue: number }> = {};
    filteredLeads.forEach(l => {
      const p = l.salesperson?.trim() || 'Non attribué';
      if (!map[p]) map[p] = { total: 0, sold: 0, revenue: 0 };
      map[p].total++;
      if (SOLD_STATUSES.includes(l.salesStatus || '')) {
        map[p].sold++;
        map[p].revenue += parseAmount(l.amount);
      }
    });
    return Object.entries(map)
      .map(([name, v]) => ({ name, ...v, taux: v.total > 0 ? Math.round(v.sold / v.total * 100) : 0 }))
      .sort((a, b) => b.total - a.total);
  }, [filteredLeads]);

  // Évolution mensuelle
  const monthlyData = useMemo(() => {
    const map: Record<string, { month: string; 'OT Totales': number; Transformées: number }> = {};
    filteredLeads.forEach(l => {
      const n = dateToNum(l.dateEntry);
      if (!n) return;
      const y = Math.floor(n / 10000);
      const m = Math.floor((n % 10000) / 100);
      const key = `${y}-${String(m).padStart(2, '0')}`;
      const label = new Date(y, m - 1).toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' });
      if (!map[key]) map[key] = { month: label, 'OT Totales': 0, Transformées: 0 };
      map[key]['OT Totales']++;
      if (SOLD_STATUSES.includes(l.salesStatus || '')) map[key].Transformées++;
    });
    return Object.entries(map).sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v);
  }, [filteredLeads]);

  // Vue individuelle
  const individualLeads = useMemo(() =>
    filteredLeads
      .filter(l => l.salesperson?.trim() === selectedIndividual)
      .sort((a, b) => dateToNum(b.dateEntry) - dateToNum(a.dateEntry))
  , [filteredLeads, selectedIndividual]);

  const paginatedLeads = useMemo(() => {
    const start = (currentPage - 1) * ITEMS;
    return individualLeads.slice(start, start + ITEMS);
  }, [individualLeads, currentPage]);

  const totalPages = Math.ceil(individualLeads.length / ITEMS);

  const toggleSource = (s: string) => setSelectedSources(p => p.includes(s) ? p.filter(x => x !== s) : [...p, s]);
  const togglePerson = (s: string) => setSelectedPersons(p => p.includes(s) ? p.filter(x => x !== s) : [...p, s]);
  const resetFilters = () => { setSelectedSources([]); setSelectedPersons([]); };

  const indivKpis = useMemo(() => {
    const total = individualLeads.length;
    const sold = individualLeads.filter(l => SOLD_STATUSES.includes(l.salesStatus || '')).length;
    const revenue = individualLeads.filter(l => SOLD_STATUSES.includes(l.salesStatus || '')).reduce((a, l) => a + parseAmount(l.amount), 0);
    return { total, sold, revenue, rate: total > 0 ? sold / total * 100 : 0 };
  }, [individualLeads]);

  const hasFilters = selectedSources.length > 0 || selectedPersons.length > 0;

  const salesStatusBadge = (s?: string) => {
    if (!s || s === '') return <span className="px-2 py-0.5 bg-slate-100 text-slate-500 text-[8px] font-black rounded-lg uppercase tracking-wide">En cours</span>;
    if (s === 'Vendu') return <span className="px-2 py-0.5 bg-emerald-50 text-emerald-600 text-[8px] font-black rounded-lg uppercase tracking-wide">Vendu</span>;
    if (s === 'Installé') return <span className="px-2 py-0.5 bg-blue-50 text-blue-600 text-[8px] font-black rounded-lg uppercase tracking-wide">Installé</span>;
    return <span className="px-2 py-0.5 bg-slate-100 text-slate-500 text-[8px] font-black rounded-lg uppercase tracking-wide">{s}</span>;
  };

  const formatDate = (val: any) => {
    if (!val) return '—';
    const n = dateToNum(val);
    if (!n) return String(val).split('T')[0];
    const y = Math.floor(n / 10000), m = Math.floor((n % 10000) / 100), d = n % 100;
    return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
  };

  return (
    <div className="space-y-6 animate-fade-in">

      {/* ── Barre de contrôle ─────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3">

        {/* Vue toggle */}
        <div className="bg-white p-1.5 rounded-2xl shadow-sm border border-slate-100 inline-flex gap-1">
          <button
            onClick={() => setViewMode('team')}
            className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${viewMode === 'team' ? 'bg-slate-900 text-white shadow-lg' : 'text-slate-400 hover:text-slate-600'}`}
          >
            Vue Équipe
          </button>
          <button
            onClick={() => setViewMode('individual')}
            className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${viewMode === 'individual' ? 'bg-slate-900 text-white shadow-lg' : 'text-slate-400 hover:text-slate-600'}`}
          >
            Individuelle
          </button>
        </div>

        {/* Filtres */}
        <div className="flex items-center gap-3">
          {/* Sources */}
          <div ref={sourceRef} className="relative">
            <button
              onClick={() => { setSourceOpen(p => !p); setPersonOpen(false); }}
              className={`flex items-center gap-2 bg-white border rounded-2xl px-4 py-2.5 text-[10px] font-black uppercase tracking-widest shadow-sm transition-colors ${selectedSources.length > 0 ? 'border-amber-400 text-amber-600' : 'border-slate-200 text-slate-600 hover:border-amber-300'}`}
            >
              <i className="fas fa-filter text-[9px]" />
              Sources {selectedSources.length > 0 && <span className="bg-amber-500 text-white text-[8px] rounded-full w-4 h-4 flex items-center justify-center">{selectedSources.length}</span>}
              <i className={`fas fa-chevron-down text-[7px] transition-transform ${sourceOpen ? 'rotate-180' : ''}`} />
            </button>
            {sourceOpen && (
              <div className="absolute right-0 top-full mt-2 w-56 bg-white rounded-2xl shadow-2xl border border-slate-100 z-50 p-3">
                <div className="flex justify-between items-center mb-2 pb-2 border-b border-slate-50">
                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Canaux d'acquisition</span>
                  <button onClick={() => setSelectedSources([])} className="text-[8px] font-black text-amber-500 uppercase hover:text-amber-600">Tout</button>
                </div>
                {availableSources.length === 0
                  ? <p className="text-[10px] text-slate-400 text-center py-2">Aucune source</p>
                  : <div className="space-y-0.5 max-h-52 overflow-y-auto">
                    {availableSources.map(s => (
                      <label key={s} className="flex items-center gap-2 p-2 hover:bg-slate-50 rounded-xl cursor-pointer">
                        <div className="relative flex-shrink-0">
                          <input type="checkbox" checked={selectedSources.includes(s)} onChange={() => toggleSource(s)}
                            className="peer appearance-none w-3.5 h-3.5 rounded border border-slate-300 checked:bg-amber-500 checked:border-amber-500 transition-all cursor-pointer" />
                          <i className="fas fa-check absolute text-[6px] text-white top-0.5 left-1 opacity-0 peer-checked:opacity-100 pointer-events-none" />
                        </div>
                        <span className={`text-[10px] font-bold truncate ${selectedSources.includes(s) ? 'text-slate-900' : 'text-slate-500'}`}>{s}</span>
                      </label>
                    ))}
                  </div>
                }
              </div>
            )}
          </div>

          {/* Commerciaux */}
          <div ref={personRef} className="relative">
            <button
              onClick={() => { setPersonOpen(p => !p); setSourceOpen(false); }}
              className={`flex items-center gap-2 bg-white border rounded-2xl px-4 py-2.5 text-[10px] font-black uppercase tracking-widest shadow-sm transition-colors ${selectedPersons.length > 0 ? 'border-blue-400 text-blue-600' : 'border-slate-200 text-slate-600 hover:border-blue-300'}`}
            >
              <i className="fas fa-users text-[9px]" />
              Commerciaux {selectedPersons.length > 0 && <span className="bg-blue-500 text-white text-[8px] rounded-full w-4 h-4 flex items-center justify-center">{selectedPersons.length}</span>}
              <i className={`fas fa-chevron-down text-[7px] transition-transform ${personOpen ? 'rotate-180' : ''}`} />
            </button>
            {personOpen && (
              <div className="absolute right-0 top-full mt-2 w-56 bg-white rounded-2xl shadow-2xl border border-slate-100 z-50 p-3">
                <div className="flex justify-between items-center mb-2 pb-2 border-b border-slate-50">
                  <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Responsable</span>
                  <button onClick={() => setSelectedPersons([])} className="text-[8px] font-black text-blue-500 uppercase hover:text-blue-600">Tout</button>
                </div>
                {availablePersons.length === 0
                  ? <p className="text-[10px] text-slate-400 text-center py-2">Aucun commercial</p>
                  : <div className="space-y-0.5 max-h-52 overflow-y-auto">
                    {availablePersons.map(p => (
                      <label key={p} className="flex items-center gap-2 p-2 hover:bg-slate-50 rounded-xl cursor-pointer">
                        <div className="relative flex-shrink-0">
                          <input type="checkbox" checked={selectedPersons.includes(p)} onChange={() => togglePerson(p)}
                            className="peer appearance-none w-3.5 h-3.5 rounded border border-slate-300 checked:bg-blue-500 checked:border-blue-500 transition-all cursor-pointer" />
                          <i className="fas fa-check absolute text-[6px] text-white top-0.5 left-1 opacity-0 peer-checked:opacity-100 pointer-events-none" />
                        </div>
                        <span className={`text-[10px] font-bold ${selectedPersons.includes(p) ? 'text-slate-900' : 'text-slate-500'}`}>{p}</span>
                      </label>
                    ))}
                  </div>
                }
              </div>
            )}
          </div>

          {hasFilters && (
            <button onClick={resetFilters} className="flex items-center gap-1.5 text-[10px] font-black text-slate-400 hover:text-rose-500 uppercase tracking-widest transition-colors">
              <i className="fas fa-times-circle" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* ── KPI Cards ─────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-100 rounded-[28px] p-5 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 left-5 right-5 h-0.5 bg-gradient-to-r from-blue-400 to-blue-300 rounded-full" />
          <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">OT Totales</p>
          <p className="text-3xl font-black text-slate-900 tracking-tighter">{kpis.total}</p>
          <p className="text-[9px] text-slate-400 mt-1 font-semibold">{kpis.inProgress} en cours</p>
        </div>
        <div className="bg-white border border-slate-100 rounded-[28px] p-5 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 left-5 right-5 h-0.5 bg-gradient-to-r from-emerald-400 to-emerald-300 rounded-full" />
          <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Transformées</p>
          <p className="text-3xl font-black text-slate-900 tracking-tighter">{kpis.sold}</p>
          <p className="text-[9px] text-slate-400 mt-1 font-semibold">vendu + installé</p>
        </div>
        <div className="bg-white border border-slate-100 rounded-[28px] p-5 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 left-5 right-5 h-0.5 bg-gradient-to-r from-amber-400 to-amber-300 rounded-full" />
          <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Taux conversion</p>
          <p className="text-3xl font-black text-slate-900 tracking-tighter">{kpis.rate.toFixed(1)}<span className="text-lg text-slate-300">%</span></p>
          <p className="text-[9px] text-slate-400 mt-1 font-semibold">OT → Vente</p>
        </div>
        <div className="bg-white border border-slate-100 rounded-[28px] p-5 shadow-sm relative overflow-hidden">
          <div className="absolute top-0 left-5 right-5 h-0.5 bg-gradient-to-r from-violet-400 to-violet-300 rounded-full" />
          <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">CA Technique</p>
          <p className="text-2xl font-black text-slate-900 tracking-tighter">{kpis.revenue > 0 ? kpis.revenue.toLocaleString('fr-FR') : '—'}<span className="text-base text-slate-300"> €</span></p>
          <p className="text-[9px] text-slate-400 mt-1 font-semibold">affaires signées</p>
        </div>
      </div>

      {filteredLeads.length === 0 ? (
        <div className="bg-white border border-slate-100 rounded-[32px] p-16 text-center shadow-sm">
          <div className="w-16 h-16 bg-slate-100 rounded-3xl flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-wrench text-slate-400 text-2xl" />
          </div>
          <p className="text-sm font-black text-slate-900 uppercase tracking-widest mb-1">Aucune OT trouvée</p>
          <p className="text-[11px] text-slate-400 font-medium">
            {hasFilters ? 'Aucun résultat pour ces filtres. Essayez de les réinitialiser.' : 'Aucune Opportunité Service Technique sur cette période.'}
          </p>
        </div>
      ) : viewMode === 'team' ? (
        <>
          {/* ── Charts ────────────────────────────────────────────────────────── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

            {/* Par source */}
            <div className="bg-white border border-slate-100 rounded-[32px] p-7 shadow-sm">
              <h3 className="text-base font-black text-slate-900 tracking-tight mb-1">Répartition par source</h3>
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-6">Volume d'OT par canal d'acquisition</p>
              {sourceData.length === 0
                ? <p className="text-[11px] text-slate-400 text-center py-8">Aucune donnée</p>
                : <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={sourceData} layout="vertical" margin={{ top: 0, right: 70, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                    <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 700 }} />
                    <YAxis type="category" dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#475569', fontSize: 10, fontWeight: 700 }} width={90} />
                    <ReTooltip
                      cursor={{ fill: '#f8fafc' }}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const d = payload[0].payload;
                        return (
                          <div className="bg-white rounded-2xl p-4 shadow-2xl border border-slate-100 text-[11px] font-bold min-w-[150px]">
                            <p className="text-slate-900 font-black mb-2">{d.name}</p>
                            <div className="flex justify-between gap-6"><span className="text-slate-500">OT</span><span className="text-slate-900">{d.total}</span></div>
                            <div className="flex justify-between gap-6"><span className="text-emerald-600">Vendues</span><span className="text-emerald-700 font-black">{d.sold}</span></div>
                            <div className="flex justify-between gap-6"><span className="text-slate-500">Taux</span><span className="text-amber-600 font-black">{d.taux}%</span></div>
                          </div>
                        );
                      }}
                    />
                    <Bar dataKey="total" radius={[0, 6, 6, 0]} maxBarSize={22}>
                      {sourceData.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} fillOpacity={0.85} />)}
                      <LabelList dataKey="total" position="right" style={{ fill: '#475569', fontSize: 10, fontWeight: 800 }} formatter={(v: number) => v} />
                    </Bar>
                    <Bar dataKey="sold" radius={[0, 6, 6, 0]} maxBarSize={22}>
                      {sourceData.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
                      <LabelList dataKey="sold" position="right" style={{ fill: '#10b981', fontSize: 10, fontWeight: 800 }} formatter={(v: number) => v > 0 ? `✓${v}` : ''} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              }
              {sourceData.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {sourceData.slice(0, 5).map((s, i) => (
                    <span key={s.name} className="flex items-center gap-1.5 text-[9px] font-black text-slate-500 uppercase tracking-widest">
                      <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: PALETTE[i % PALETTE.length] }} />
                      {s.name}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Par commercial */}
            <div className="bg-white border border-slate-100 rounded-[32px] p-7 shadow-sm">
              <h3 className="text-base font-black text-slate-900 tracking-tight mb-1">Répartition par commercial</h3>
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-6">OT attribuées et transformées par personne</p>
              {personData.length === 0
                ? <p className="text-[11px] text-slate-400 text-center py-8">Aucune donnée</p>
                : <>
                  <div className="space-y-3">
                    {personData.map((p, i) => (
                      <div key={p.name} className="flex items-center gap-3">
                        <div className="w-7 h-7 rounded-xl flex items-center justify-center flex-shrink-0 text-white text-[9px] font-black"
                          style={{ background: getPersonColor(p.name, i) }}>
                          {p.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-[10px] font-black text-slate-700 truncate">{p.name}</span>
                            <span className="text-[10px] font-black text-slate-900 ml-2 flex-shrink-0">{p.total} OT</span>
                          </div>
                          <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full rounded-full" style={{
                              width: `${personData[0].total > 0 ? (p.total / personData[0].total) * 100 : 0}%`,
                              background: getPersonColor(p.name, i),
                              opacity: 0.75
                            }} />
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0">
                          <span className="text-[9px] font-black text-emerald-600">{p.sold}✓</span>
                          <span className="text-[9px] font-black text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-lg">{p.taux}%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  {/* Tableau récapitulatif */}
                  <div className="mt-6 border-t border-slate-50 pt-4">
                    <div className="grid grid-cols-4 gap-2 text-[8px] font-black text-slate-400 uppercase tracking-widest mb-2 px-1">
                      <span>Commercial</span><span className="text-right">OT</span><span className="text-right">Ventes</span><span className="text-right">Taux</span>
                    </div>
                    {personData.map((p) => (
                      <div key={p.name} className="grid grid-cols-4 gap-2 text-[10px] font-bold text-slate-700 py-1.5 border-b border-slate-50 last:border-0 px-1 hover:bg-slate-50 rounded-xl transition-colors">
                        <span className="font-black text-slate-900 truncate">{p.name}</span>
                        <span className="text-right">{p.total}</span>
                        <span className="text-right text-emerald-600 font-black">{p.sold}</span>
                        <span className="text-right font-black" style={{ color: p.taux > 30 ? '#10b981' : p.taux > 15 ? '#f59e0b' : '#94a3b8' }}>{p.taux}%</span>
                      </div>
                    ))}
                  </div>
                </>
              }
            </div>
          </div>

          {/* ── Évolution mensuelle ──────────────────────────────────────────── */}
          {monthlyData.length > 1 && (
            <div className="bg-white border border-slate-100 rounded-[32px] p-7 shadow-sm">
              <h3 className="text-base font-black text-slate-900 tracking-tight mb-1">Évolution mensuelle</h3>
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-6">Volume d'OT et transformations dans le temps</p>
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={monthlyData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 700 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 600 }} />
                    <ReTooltip
                      content={({ active, payload, label }) => {
                        if (!active || !payload?.length) return null;
                        return (
                          <div className="bg-white rounded-2xl p-4 shadow-2xl border border-slate-100 min-w-[150px]">
                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-2">{label}</p>
                            {payload.map((p: any) => (
                              <div key={p.dataKey} className="flex justify-between gap-6 text-[11px] font-bold">
                                <span style={{ color: p.color }}>{p.name}</span>
                                <span className="text-slate-900 font-black">{p.value}</span>
                              </div>
                            ))}
                          </div>
                        );
                      }}
                    />
                    <Legend iconType="circle" formatter={(v) => <span className="text-[9px] font-black uppercase tracking-widest">{v}</span>} />
                    <Line type="monotone" dataKey="OT Totales" stroke="#3b82f6" strokeWidth={3} dot={false} activeDot={{ r: 5, fill: '#3b82f6', stroke: '#fff', strokeWidth: 2 }} />
                    <Line type="monotone" dataKey="Transformées" stroke="#10b981" strokeWidth={3} dot={false} activeDot={{ r: 5, fill: '#10b981', stroke: '#fff', strokeWidth: 2 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </>
      ) : (
        /* ── Vue individuelle ──────────────────────────────────────────────── */
        <div className="space-y-6">
          {/* Sélecteur de commercial */}
          <div className="flex flex-wrap gap-2">
            {availablePersons.map((p, i) => (
              <button
                key={p}
                onClick={() => { setSelectedIndividual(p); setCurrentPage(1); }}
                className={`flex items-center gap-2 px-4 py-2 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all border ${selectedIndividual === p
                  ? 'bg-slate-900 text-white border-slate-900 shadow-lg'
                  : 'bg-white text-slate-500 border-slate-200 hover:border-slate-400 hover:text-slate-700'}`}
              >
                <span className="w-4 h-4 rounded-lg flex items-center justify-center text-white text-[7px] font-black flex-shrink-0"
                  style={{ background: getPersonColor(p, i) }}>
                  {p.charAt(0).toUpperCase()}
                </span>
                {p}
              </button>
            ))}
          </div>

          {selectedIndividual && (
            <>
              {/* Mini KPIs individuels */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'OT Attribuées', value: indivKpis.total, color: 'from-blue-400 to-blue-300' },
                  { label: 'Transformées', value: indivKpis.sold, color: 'from-emerald-400 to-emerald-300' },
                  { label: 'Taux conversion', value: `${indivKpis.rate.toFixed(1)}%`, color: 'from-amber-400 to-amber-300' },
                  { label: 'CA Signé', value: indivKpis.revenue > 0 ? `${indivKpis.revenue.toLocaleString('fr-FR')} €` : '—', color: 'from-violet-400 to-violet-300' },
                ].map(k => (
                  <div key={k.label} className="bg-white border border-slate-100 rounded-[24px] p-4 shadow-sm relative overflow-hidden">
                    <div className={`absolute top-0 left-4 right-4 h-0.5 bg-gradient-to-r ${k.color} rounded-full`} />
                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">{k.label}</p>
                    <p className="text-2xl font-black text-slate-900 tracking-tighter">{k.value}</p>
                  </div>
                ))}
              </div>

              {/* Table des leads */}
              <div className="bg-white border border-slate-100 rounded-[32px] shadow-sm overflow-hidden">
                <div className="p-7 pb-0">
                  <h3 className="text-base font-black text-slate-900 tracking-tight">{selectedIndividual}</h3>
                  <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mt-0.5 mb-5">
                    {individualLeads.length} opportunité{individualLeads.length > 1 ? 's' : ''} service technique
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-slate-50">
                        {['Date', 'Prospect', 'Ville', 'Source', 'Statut'].map(h => (
                          <th key={h} className="text-left text-[8px] font-black text-slate-400 uppercase tracking-widest py-3 px-7 first:pl-7 last:pr-7">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedLeads.map((l, i) => (
                        <tr key={l.id || i} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60 transition-colors">
                          <td className="py-3 px-7 text-[10px] font-bold text-slate-500 whitespace-nowrap">{formatDate(l.dateEntry)}</td>
                          <td className="py-3 px-7">
                            <p className="text-[11px] font-black text-slate-900">{l.fullName || `${l.firstName || ''} ${l.lastName || ''}`.trim() || '—'}</p>
                            {l.phone && <p className="text-[9px] text-slate-400 font-medium">{l.phone}</p>}
                          </td>
                          <td className="py-3 px-7 text-[10px] font-bold text-slate-600">{l.city || l.postalCode || '—'}</td>
                          <td className="py-3 px-7">
                            <span className="text-[9px] font-black text-slate-500 bg-slate-100 px-2 py-0.5 rounded-lg uppercase tracking-wide">{l.source || '—'}</span>
                          </td>
                          <td className="py-3 px-7">{salesStatusBadge(l.salesStatus)}</td>
                        </tr>
                      ))}
                      {paginatedLeads.length === 0 && (
                        <tr><td colSpan={5} className="py-10 text-center text-[11px] text-slate-400">Aucun lead pour ce commercial sur cette période.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {totalPages > 1 && (
                  <div className="flex items-center justify-between p-5 border-t border-slate-50">
                    <span className="text-[10px] font-bold text-slate-400">{individualLeads.length} résultats — page {currentPage}/{totalPages}</span>
                    <div className="flex gap-2">
                      <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}
                        className="w-8 h-8 rounded-xl border border-slate-200 flex items-center justify-center text-slate-400 hover:bg-slate-50 disabled:opacity-30 transition-colors">
                        <i className="fas fa-chevron-left text-[9px]" />
                      </button>
                      {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
                        const page = i + 1;
                        return (
                          <button key={page} onClick={() => setCurrentPage(page)}
                            className={`w-8 h-8 rounded-xl text-[10px] font-black transition-all ${currentPage === page ? 'bg-slate-900 text-white' : 'border border-slate-200 text-slate-400 hover:bg-slate-50'}`}>
                            {page}
                          </button>
                        );
                      })}
                      <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}
                        className="w-8 h-8 rounded-xl border border-slate-200 flex items-center justify-center text-slate-400 hover:bg-slate-50 disabled:opacity-30 transition-colors">
                        <i className="fas fa-chevron-right text-[9px]" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default TechPerformanceAnalysis;
