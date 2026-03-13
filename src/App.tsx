import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';

// --- HELPERS & PARSERS ---
const generateId = () => Math.random().toString(36).substring(2, 9);

const parseRIS = (text: string) => {
  const papers: any[] = [];
  let currentPaper: any = null;
  const lines = text.split('\n');
  
  for (let line of lines) {
    line = line.trim();
    if (!line) continue;
    
    const match = line.match(/^([A-Z0-9]{2})\s*-\s*(.*)$/);
    if (match) {
      const tag = match[1];
      const value = match[2];
      
      if (tag === 'TY') {
        if (currentPaper) papers.push(currentPaper);
        currentPaper = { id: generateId(), title: '', abstract: '', authors: [], keywords: [], year: '', journal: '', doi: '', status: 'PENDING', confidence: null, reason: '', edited: false };
      } else if (currentPaper) {
        if (tag === 'TI' || tag === 'T1') currentPaper.title = value;
        else if (tag === 'AB') currentPaper.abstract = (currentPaper.abstract + ' ' + value).trim();
        else if (tag === 'AU') currentPaper.authors.push(value);
        else if (tag === 'KW') currentPaper.keywords.push(value);
        else if (tag === 'PY' || tag === 'Y1') currentPaper.year = value.substring(0, 4);
        else if (tag === 'JO' || tag === 'T2') currentPaper.journal = value;
        else if (tag === 'DO') currentPaper.doi = value;
      }
    }
  }
  if (currentPaper) papers.push(currentPaper);
  return papers;
};

const parseBibTeX = (text: string) => {
  const papers: any[] = [];
  const entries = text.split('@').slice(1);
  
  for (let entry of entries) {
    const typeMatch = entry.match(/^([a-zA-Z]+)\s*\{/);
    if (!typeMatch) continue;
    
    const paper: any = { id: generateId(), title: '', abstract: '', authors: [], keywords: [], year: '', journal: '', doi: '', status: 'PENDING', confidence: null, reason: '', edited: false };
    
    const extractField = (field: string) => {
      const regex = new RegExp(`${field}\\s*=\\s*(?:\\{([^}]*)\\}|"([^"]*)"|([^,\\s]+))`, 'i');
      const match = entry.match(regex);
      return match ? (match[1] || match[2] || match[3])?.replace(/[\n\r]+/g, ' ').trim() : '';
    };
    
    paper.title = extractField('title').replace(/[{}]/g, '');
    paper.abstract = extractField('abstract');
    paper.year = extractField('year');
    paper.journal = extractField('journal') || extractField('booktitle');
    paper.doi = extractField('doi');
    
    const authorStr = extractField('author');
    if (authorStr) paper.authors = authorStr.split(' and ').map((a: string) => a.trim());
    
    const kwStr = extractField('keywords');
    if (kwStr) paper.keywords = kwStr.split(',').map((k: string) => k.trim());
    
    if (paper.title) papers.push(paper);
  }
  return papers;
};

const parseCSV = (text: string) => {
  const lines = text.split('\n').filter(l => l.trim());
  if (lines.length < 2) return [];
  
  const parseLine = (line: string) => {
    const result = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (inQuotes && line[i+1] === '"') { current += '"'; i++; }
        else { inQuotes = !inQuotes; }
      } else if (char === ',' && !inQuotes) {
        result.push(current);
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current);
    return result;
  };
  
  const headers = parseLine(lines[0]).map(h => h.toLowerCase().trim());
  const papers: any[] = [];
  
  for (let i = 1; i < lines.length; i++) {
    const values = parseLine(lines[i]);
    if (values.length <= 1) continue;
    
    const paper: any = { id: generateId(), title: '', abstract: '', authors: [], keywords: [], year: '', journal: '', doi: '', status: 'PENDING', confidence: null, reason: '', edited: false };
    
    headers.forEach((header, index) => {
      const val = values[index] || '';
      if (header.includes('title')) paper.title = val;
      else if (header.includes('abstract')) paper.abstract = val;
      else if (header.includes('author')) paper.authors = val.split(';').map((a: string) => a.trim());
      else if (header.includes('keyword')) paper.keywords = val.split(';').map((k: string) => k.trim());
      else if (header.includes('year') || header.includes('date')) paper.year = val.substring(0, 4);
      else if (header.includes('journal') || header.includes('source')) paper.journal = val;
      else if (header.includes('doi')) paper.doi = val;
    });
    
    if (paper.title) papers.push(paper);
  }
  return papers;
};

const exportRIS = (papers: any[]) => {
  let content = '';
  papers.forEach(p => {
    content += `TY  - JOUR\n`;
    content += `TI  - ${p.title}\n`;
    if (p.abstract) content += `AB  - ${p.abstract}\n`;
    p.authors.forEach((a: string) => content += `AU  - ${a}\n`);
    p.keywords.forEach((k: string) => content += `KW  - ${k}\n`);
    if (p.year) content += `PY  - ${p.year}\n`;
    if (p.journal) content += `JO  - ${p.journal}\n`;
    if (p.doi) content += `DO  - ${p.doi}\n`;
    content += `ER  - \n\n`;
  });
  return content;
};

const exportCSV = (papers: any[]) => {
  const escape = (str: string) => `"${(str || '').toString().replace(/"/g, '""')}"`;
  const headers = ['Title', 'Authors', 'Year', 'Journal', 'DOI', 'Decision', 'Confidence', 'Reason', 'Abstract'];
  const rows = papers.map(p => [
    escape(p.title),
    escape(p.authors.join('; ')),
    escape(p.year),
    escape(p.journal),
    escape(p.doi),
    escape(p.status),
    escape(p.confidence ? p.confidence.toString() : ''),
    escape(p.reason),
    escape(p.abstract)
  ].join(','));
  return [headers.join(','), ...rows].join('\n');
};

// --- ICONS (SVG) ---
const Icons = {
  Upload: () => <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" /></svg>,
  Settings: () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>,
  Play: () => <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>,
  Pause: () => <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>,
  Stop: () => <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 10h6v4H9z" /></svg>,
  Check: () => <svg className="w-5 h-5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>,
  X: () => <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>,
  ChevronDown: () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>,
  ChevronUp: () => <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" /></svg>,
  Pencil: () => <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>,
  Download: () => <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>,
  Spinner: () => <svg className="animate-spin w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>,
  Info: () => <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
};

// --- MAIN COMPONENT ---
export default function App() {
  // State
  const [papers, setPapers] = useState<any[]>([]);
  const [thesis, setThesis] = useState(() => localStorage.getItem('thesis') || '');
  const [isScreening, setIsScreening] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [viewMode, setViewMode] = useState<'table' | 'card'>('table');
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [selectedRows, setSelectedRows] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState({ text: '', status: 'ALL' });
  const [sort, setSort] = useState({ key: 'title', dir: 'asc' });
  
  // Settings
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState(() => {
    const saved = localStorage.getItem('screener_settings');
    return saved ? JSON.parse(saved) : {
      apiUrl: 'http://localhost:8080',
      apiPath: '/api/screen',
      concurrency: 3,
      threshold: 0.85,
      skipNoAbstract: true,
      showPercentage: true,
      darkMode: true
    };
  });

  // UI State
  const [toasts, setToasts] = useState<any[]>([]);
  const [onboardingStep, setOnboardingStep] = useState(() => localStorage.getItem('onboarded') ? 0 : 1);
  const [apiLatency, setApiLatency] = useState<number | null>(null);

  // Refs
  const abortControllerRef = useRef<AbortController | null>(null);
  const screeningQueueRef = useRef<any[]>([]);
  const activeRequestsRef = useRef(0);
  const isScreeningRef = useRef(false);
  const isPausedRef = useRef(false);

  // Sync refs with state
  useEffect(() => { isScreeningRef.current = isScreening; }, [isScreening]);
  useEffect(() => { isPausedRef.current = isPaused; }, [isPaused]);
  useEffect(() => { localStorage.setItem('thesis', thesis); }, [thesis]);
  useEffect(() => { localStorage.setItem('screener_settings', JSON.stringify(settings)); }, [settings]);

  // --- TOASTS ---
  const addToast = (msg: string, type = 'info') => {
    const id = generateId();
    setToasts(t => [...t, { id, msg, type }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 4000);
  };

  // --- FILE HANDLING ---
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement> | React.DragEvent) => {
    let file;
    if ('dataTransfer' in e) {
      e.preventDefault();
      file = e.dataTransfer.files[0];
    } else {
      file = e.target.files?.[0];
    }
    
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      let parsed = [];
      try {
        if (file.name.endsWith('.ris')) parsed = parseRIS(text);
        else if (file.name.endsWith('.bib')) parsed = parseBibTeX(text);
        else if (file.name.endsWith('.csv')) parsed = parseCSV(text);
        else throw new Error("Unsupported file format");
        
        if (parsed.length === 0) throw new Error("No valid papers found in file");
        
        setPapers(parsed);
        addToast(`Successfully imported ${parsed.length} papers`, 'success');
        if (onboardingStep === 2) setOnboardingStep(3);
      } catch (err: any) {
        addToast(`Error parsing file: ${err.message}`, 'error');
      }
    };
    reader.readAsText(file);
  };

  // --- SCREENING ENGINE ---
  const processNextInQueue = useCallback(async () => {
    if (!isScreeningRef.current || isPausedRef.current) return;
    if (screeningQueueRef.current.length === 0) {
      if (activeRequestsRef.current === 0) {
        setIsScreening(false);
        addToast('Screening complete!', 'success');
      }
      return;
    }
    if (activeRequestsRef.current >= settings.concurrency) return;

    const paper = screeningQueueRef.current.shift();
    activeRequestsRef.current++;
    
    // Update status to processing
    setPapers(prev => prev.map(p => p.id === paper.id ? { ...p, status: 'PROCESSING' } : p));

    try {
      if (settings.skipNoAbstract && !paper.abstract) {
        setPapers(prev => prev.map(p => p.id === paper.id ? { ...p, status: 'EXCLUDE', confidence: 1.0, reason: 'Skipped: No abstract available', aiDecision: 'EXCLUDE' } : p));
      } else {
        const response = await fetch(`${settings.apiUrl}${settings.apiPath}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            thesis,
            title: paper.title,
            abstract: paper.abstract,
            keywords: paper.keywords.join(', '),
            year: paper.year,
            authors: paper.authors.join(', '),
            journal: paper.journal
          }),
          signal: abortControllerRef.current?.signal
        });

        if (!response.ok) throw new Error(`API returned ${response.status}`);
        const data = await response.json();
        
        setPapers(prev => prev.map(p => p.id === paper.id ? { 
          ...p, 
          status: data.decision, 
          confidence: data.confidence, 
          reason: data.reason,
          aiDecision: data.decision
        } : p));
      }
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        setPapers(prev => prev.map(p => p.id === paper.id ? { ...p, status: 'ERROR', reason: err.message } : p));
        console.error(`Error screening paper ${paper.id}:`, err);
      }
    } finally {
      activeRequestsRef.current--;
      setProgress(prev => ({ ...prev, current: prev.current + 1 }));
      processNextInQueue();
    }
  }, [thesis, settings]);

  const startScreening = () => {
    if (papers.length === 0 || thesis.length < 10) {
      addToast('Please import papers and enter a thesis topic first', 'error');
      return;
    }
    
    const pendingPapers = papers.filter(p => p.status === 'PENDING' || p.status === 'ERROR');
    if (pendingPapers.length === 0) {
      addToast('No pending papers to screen', 'info');
      return;
    }

    abortControllerRef.current = new AbortController();
    screeningQueueRef.current = [...pendingPapers];
    setProgress({ current: papers.length - pendingPapers.length, total: papers.length });
    setIsScreening(true);
    setIsPaused(false);
    
    if (onboardingStep === 3) setOnboardingStep(0);

    // Kick off concurrent workers
    for (let i = 0; i < settings.concurrency; i++) {
      processNextInQueue();
    }
  };

  const pauseScreening = () => {
    setIsPaused(true);
  };

  const resumeScreening = () => {
    setIsPaused(false);
    for (let i = 0; i < settings.concurrency; i++) {
      processNextInQueue();
    }
  };

  const stopScreening = () => {
    abortControllerRef.current?.abort();
    setIsScreening(false);
    setIsPaused(false);
    screeningQueueRef.current = [];
    activeRequestsRef.current = 0;
    setPapers(prev => prev.map(p => p.status === 'PROCESSING' ? { ...p, status: 'PENDING' } : p));
  };

  // Keyboard shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        if (!isScreening && !isPaused) startScreening();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isScreening, isPaused, papers, thesis]);

  // --- MANUAL OVERRIDE ---
  const updatePaperStatus = (id: string, newStatus: string) => {
    setPapers(prev => prev.map(p => {
      if (p.id === id) {
        return { ...p, status: newStatus, edited: p.aiDecision ? newStatus !== p.aiDecision : true };
      }
      return p;
    }));
  };

  // --- FILTERING & SORTING ---
  const filteredPapers = useMemo(() => {
    let result = papers;
    if (filter.status !== 'ALL') {
      result = result.filter(p => p.status === filter.status);
    }
    if (filter.text) {
      const lower = filter.text.toLowerCase();
      result = result.filter(p => 
        p.title.toLowerCase().includes(lower) || 
        p.authors.some((a: string) => a.toLowerCase().includes(lower)) ||
        p.journal.toLowerCase().includes(lower)
      );
    }
    
    result.sort((a, b) => {
      let valA = a[sort.key];
      let valB = b[sort.key];
      
      if (sort.key === 'confidence') {
        valA = valA || 0; valB = valB || 0;
      }
      
      if (valA < valB) return sort.dir === 'asc' ? -1 : 1;
      if (valA > valB) return sort.dir === 'asc' ? 1 : -1;
      return 0;
    });
    
    return result;
  }, [papers, filter, sort]);

  // --- STATS ---
  const stats = useMemo(() => {
    const s = { total: papers.length, INCLUDE: 0, EXCLUDE: 0, MAYBE: 0, ERROR: 0, PENDING: 0, avgConf: 0 };
    let confSum = 0;
    let confCount = 0;
    
    papers.forEach(p => {
      if (s[p.status as keyof typeof s] !== undefined) (s as any)[p.status]++;
      if (p.status === 'INCLUDE' && p.confidence) {
        confSum += p.confidence;
        confCount++;
      }
    });
    
    s.avgConf = confCount > 0 ? confSum / confCount : 0;
    return s;
  }, [papers]);

  // --- RENDER HELPERS ---
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'INCLUDE': return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30';
      case 'EXCLUDE': return 'bg-rose-500/20 text-rose-400 border-rose-500/30';
      case 'MAYBE': return 'bg-amber-500/20 text-amber-400 border-amber-500/30';
      case 'PROCESSING': return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
      case 'ERROR': return 'bg-red-500/20 text-red-400 border-red-500/30';
      default: return 'bg-slate-700/50 text-slate-400 border-slate-600';
    }
  };

  const formatConfidence = (val: number | null) => {
    if (val === null) return '-';
    return settings.showPercentage ? `${Math.round(val * 100)}%` : val.toFixed(2);
  };

  const testApi = async () => {
    try {
      const start = Date.now();
      const res = await fetch(`${settings.apiUrl}${settings.apiPath}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ thesis: "test", title: "test", abstract: "test" })
      });
      setApiLatency(Date.now() - start);
      if (res.ok) addToast('API Connection successful', 'success');
      else addToast(`API returned ${res.status}`, 'error');
    } catch (err: any) {
      addToast(`Connection failed: ${err.message}`, 'error');
      setApiLatency(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#0D1117] text-slate-200 font-sans selection:bg-cyan-500/30">
      {/* HEADER */}
      <header className="sticky top-0 z-40 bg-[#0D1117]/80 backdrop-blur-md border-b border-slate-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
            <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 002-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-white">AI Literature Screener</h1>
        </div>
        <div className="flex items-center gap-4">
          {papers.length > 0 && (
            <div className="text-sm font-mono text-slate-400">
              {stats.total} papers | {stats.INCLUDE} included
            </div>
          )}
          <button onClick={() => setSettingsOpen(true)} className="p-2 rounded-md hover:bg-slate-800 text-slate-400 transition-colors">
            <Icons.Settings />
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8 space-y-8">
        
        {/* TOP SECTION: THESIS & IMPORT */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* THESIS INPUT */}
          <div className="lg:col-span-2 bg-slate-900/50 border border-slate-800 rounded-xl p-5 shadow-sm relative">
            {onboardingStep === 1 && (
              <div className="absolute -top-3 -left-3 w-4 h-4 rounded-full bg-cyan-500 animate-ping"></div>
            )}
            <div className="flex justify-between items-center mb-3">
              <label className="text-sm font-semibold text-slate-300 flex items-center gap-2">
                PhD Research Topic
                <div className="group relative">
                  <Icons.Info />
                  <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 w-64 p-2 bg-slate-800 text-xs rounded shadow-xl opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
                    This text is sent to the AI alongside each paper's abstract to determine relevance. Be specific about methods, domains, and exclusion criteria.
                  </div>
                </div>
              </label>
              <span className={`text-xs font-mono ${thesis.length < 50 ? 'text-amber-500' : 'text-emerald-500'}`}>
                {thesis.length} chars {thesis.length < 50 && '(min 50 recommended)'}
              </span>
            </div>
            <textarea
              value={thesis}
              onChange={(e) => {
                setThesis(e.target.value);
                if (onboardingStep === 1 && e.target.value.length > 20) setOnboardingStep(2);
              }}
              placeholder="e.g., AI-powered systems for real-time deepfake detection using convolutional neural networks and vision transformers. Exclude papers focusing solely on audio deepfakes or non-real-time forensics."
              className="w-full h-32 bg-slate-950/50 border border-slate-800 rounded-lg p-3 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/50 resize-none transition-all"
            />
          </div>

          {/* FILE IMPORT */}
          <div 
            className={`bg-slate-900/50 border-2 border-dashed ${onboardingStep === 2 ? 'border-cyan-500/50 bg-cyan-500/5' : 'border-slate-700 hover:border-slate-500'} rounded-xl p-5 flex flex-col items-center justify-center text-center transition-all relative`}
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleFileUpload}
          >
            <Icons.Upload />
            <h3 className="mt-3 text-sm font-medium text-slate-300">Import Bibliography</h3>
            <p className="mt-1 text-xs text-slate-500">Drag & drop .ris, .bib, or .csv</p>
            <label className="mt-4 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-sm font-medium rounded-lg cursor-pointer transition-colors border border-slate-700">
              Browse Files
              <input type="file" className="hidden" accept=".ris,.bib,.csv" onChange={handleFileUpload} />
            </label>
          </div>
        </div>

        {/* CONTROLS & PROGRESS */}
        <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 w-full sm:w-auto">
            {!isScreening && !isPaused ? (
              <button 
                onClick={startScreening}
                disabled={papers.length === 0 || thesis.length < 10}
                className={`relative px-6 py-2.5 rounded-lg font-medium flex items-center transition-all ${papers.length > 0 && thesis.length >= 10 ? 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-lg shadow-cyan-500/20' : 'bg-slate-800 text-slate-500 cursor-not-allowed'}`}
              >
                {onboardingStep === 3 && <div className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-amber-400 animate-ping"></div>}
                <Icons.Play /> Start Auto-Screen
              </button>
            ) : isPaused ? (
              <>
                <button onClick={resumeScreening} className="px-6 py-2.5 rounded-lg font-medium flex items-center bg-emerald-600 hover:bg-emerald-500 text-white transition-all">
                  <Icons.Play /> Resume
                </button>
                <button onClick={stopScreening} className="px-4 py-2.5 rounded-lg font-medium flex items-center bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all">
                  <Icons.Stop /> Stop
                </button>
              </>
            ) : (
              <>
                <button onClick={pauseScreening} className="px-6 py-2.5 rounded-lg font-medium flex items-center bg-amber-600 hover:bg-amber-500 text-white transition-all">
                  <Icons.Pause /> Pause
                </button>
                <button onClick={stopScreening} className="px-4 py-2.5 rounded-lg font-medium flex items-center bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all">
                  <Icons.Stop /> Stop
                </button>
              </>
            )}
          </div>

          {(isScreening || isPaused || progress.current > 0) && (
            <div className="flex-1 w-full max-w-md">
              <div className="flex justify-between text-xs font-mono text-slate-400 mb-1.5">
                <span>{isPaused ? 'Paused' : isScreening ? 'Screening...' : 'Complete'}</span>
                <span>{progress.current} / {progress.total}</span>
              </div>
              <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                <div 
                  className={`h-full transition-all duration-300 ${isPaused ? 'bg-amber-500' : 'bg-cyan-500'}`}
                  style={{ width: `${progress.total > 0 ? (progress.current / progress.total) * 100 : 0}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* DASHBOARD (Shows when screening is done or partially done) */}
        {stats.total > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="bg-slate-900/30 border border-slate-800 rounded-xl p-4 flex flex-col justify-center items-center">
              <span className="text-3xl font-light text-white">{stats.total}</span>
              <span className="text-xs text-slate-500 uppercase tracking-wider mt-1">Total</span>
            </div>
            <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-xl p-4 flex flex-col justify-center items-center">
              <span className="text-3xl font-light text-emerald-400">{stats.INCLUDE}</span>
              <span className="text-xs text-emerald-500/70 uppercase tracking-wider mt-1">Include</span>
            </div>
            <div className="bg-rose-500/5 border border-rose-500/20 rounded-xl p-4 flex flex-col justify-center items-center">
              <span className="text-3xl font-light text-rose-400">{stats.EXCLUDE}</span>
              <span className="text-xs text-rose-500/70 uppercase tracking-wider mt-1">Exclude</span>
            </div>
            <div className="bg-amber-500/5 border border-amber-500/20 rounded-xl p-4 flex flex-col justify-center items-center">
              <span className="text-3xl font-light text-amber-400">{stats.MAYBE}</span>
              <span className="text-xs text-amber-500/70 uppercase tracking-wider mt-1">Maybe</span>
            </div>
            <div className="bg-slate-900/30 border border-slate-800 rounded-xl p-4 flex flex-col justify-center items-center">
              <button 
                onClick={() => {
                  const csv = exportCSV(papers);
                  const blob = new Blob([csv], { type: 'text/csv' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'screening_results.csv';
                  a.click();
                }}
                className="flex items-center text-sm text-cyan-400 hover:text-cyan-300 transition-colors"
              >
                <Icons.Download /> Export CSV
              </button>
              <button 
                onClick={() => {
                  const ris = exportRIS(papers.filter(p => p.status === 'INCLUDE'));
                  const blob = new Blob([ris], { type: 'application/x-research-info-systems' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'included_papers.ris';
                  a.click();
                }}
                className="flex items-center text-sm text-emerald-400 hover:text-emerald-300 transition-colors mt-2"
              >
                <Icons.Download /> Export RIS (Includes)
              </button>
            </div>
          </div>
        )}

        {/* PAPERS TABLE */}
        {papers.length > 0 ? (
          <div className="bg-slate-900/50 border border-slate-800 rounded-xl overflow-hidden flex flex-col">
            {/* Table Toolbar */}
            <div className="p-4 border-b border-slate-800 flex flex-wrap gap-4 justify-between items-center bg-slate-900/80">
              <div className="flex items-center gap-3 flex-1 min-w-[200px]">
                <input 
                  type="text" 
                  placeholder="Search titles, authors, journals..." 
                  value={filter.text}
                  onChange={e => setFilter(prev => ({ ...prev, text: e.target.value }))}
                  className="w-full max-w-sm bg-slate-950/50 border border-slate-700 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-cyan-500/50"
                />
                <select 
                  value={filter.status}
                  onChange={e => setFilter(prev => ({ ...prev, status: e.target.value }))}
                  className="bg-slate-950/50 border border-slate-700 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-cyan-500/50"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="INCLUDE">Include</option>
                  <option value="EXCLUDE">Exclude</option>
                  <option value="MAYBE">Maybe</option>
                  <option value="PENDING">Pending</option>
                  <option value="ERROR">Error</option>
                </select>
              </div>
              <div className="text-xs text-slate-500">
                Showing {filteredPapers.length} of {papers.length}
              </div>
            </div>

            {/* Table Header */}
            <div className="grid grid-cols-[40px_1fr_150px_80px_120px_100px] gap-4 p-3 border-b border-slate-800 text-xs font-semibold text-slate-400 uppercase tracking-wider bg-slate-950/30">
              <div className="text-center">#</div>
              <div className="cursor-pointer hover:text-slate-200 flex items-center gap-1" onClick={() => setSort({ key: 'title', dir: sort.key === 'title' && sort.dir === 'asc' ? 'desc' : 'asc' })}>
                Title {sort.key === 'title' && (sort.dir === 'asc' ? '↑' : '↓')}
              </div>
              <div>Authors</div>
              <div className="cursor-pointer hover:text-slate-200" onClick={() => setSort({ key: 'year', dir: sort.key === 'year' && sort.dir === 'asc' ? 'desc' : 'asc' })}>
                Year {sort.key === 'year' && (sort.dir === 'asc' ? '↑' : '↓')}
              </div>
              <div className="cursor-pointer hover:text-slate-200" onClick={() => setSort({ key: 'status', dir: sort.key === 'status' && sort.dir === 'asc' ? 'desc' : 'asc' })}>
                Status {sort.key === 'status' && (sort.dir === 'asc' ? '↑' : '↓')}
              </div>
              <div className="cursor-pointer hover:text-slate-200" onClick={() => setSort({ key: 'confidence', dir: sort.key === 'confidence' && sort.dir === 'asc' ? 'desc' : 'asc' })}>
                Conf {sort.key === 'confidence' && (sort.dir === 'asc' ? '↑' : '↓')}
              </div>
            </div>

            {/* Table Body */}
            <div className="overflow-y-auto max-h-[600px] custom-scrollbar">
              {filteredPapers.map((paper, idx) => {
                const isExpanded = expandedRows.has(paper.id);
                return (
                  <div key={paper.id} className="border-b border-slate-800/50 last:border-0 hover:bg-slate-800/30 transition-colors">
                    <div 
                      className="grid grid-cols-[40px_1fr_150px_80px_120px_100px] gap-4 p-3 items-center cursor-pointer"
                      onClick={() => {
                        const newSet = new Set(expandedRows);
                        if (isExpanded) newSet.delete(paper.id);
                        else newSet.add(paper.id);
                        setExpandedRows(newSet);
                      }}
                    >
                      <div className="text-center text-xs text-slate-600 font-mono">{idx + 1}</div>
                      <div className="truncate pr-4">
                        <div className="text-sm font-medium text-slate-200 truncate" title={paper.title}>{paper.title}</div>
                        <div className="text-xs text-slate-500 truncate mt-0.5">{paper.journal}</div>
                      </div>
                      <div className="text-xs text-slate-400 truncate" title={paper.authors.join(', ')}>
                        {paper.authors[0]}{paper.authors.length > 1 ? ' et al.' : ''}
                      </div>
                      <div className="text-xs font-mono text-slate-400">{paper.year}</div>
                      
                      {/* Status Badge with Dropdown */}
                      <div className="relative" onClick={e => e.stopPropagation()}>
                        <select 
                          value={paper.status}
                          onChange={(e) => updatePaperStatus(paper.id, e.target.value)}
                          className={`appearance-none text-xs font-semibold px-2.5 py-1 rounded-full border cursor-pointer outline-none ${getStatusColor(paper.status)}`}
                          style={{ paddingRight: '1.5rem' }}
                        >
                          <option value="PENDING">PENDING</option>
                          <option value="PROCESSING">PROCESSING</option>
                          <option value="INCLUDE">INCLUDE</option>
                          <option value="EXCLUDE">EXCLUDE</option>
                          <option value="MAYBE">MAYBE</option>
                          <option value="ERROR">ERROR</option>
                        </select>
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-current opacity-70">
                          <Icons.ChevronDown />
                        </div>
                        {paper.edited && (
                          <div className="absolute -top-1 -right-1 text-amber-500 bg-[#0D1117] rounded-full p-0.5" title="Manually edited">
                            <Icons.Pencil />
                          </div>
                        )}
                      </div>

                      {/* Confidence Bar */}
                      <div className="flex items-center gap-2">
                        {paper.status === 'PROCESSING' ? (
                          <div className="text-cyan-500"><Icons.Spinner /></div>
                        ) : (
                          <>
                            <div className="text-xs font-mono text-slate-400 w-8">{formatConfidence(paper.confidence)}</div>
                            {paper.confidence !== null && (
                              <div className="w-12 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                                <div 
                                  className={`h-full ${paper.confidence > 0.8 ? 'bg-emerald-500' : paper.confidence > 0.5 ? 'bg-amber-500' : 'bg-rose-500'}`}
                                  style={{ width: `${paper.confidence * 100}%` }}
                                />
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {/* Expanded Details */}
                    {isExpanded && (
                      <div className="p-4 bg-slate-900/80 border-t border-slate-800/50 text-sm">
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                          <div className="lg:col-span-2 space-y-4">
                            <div>
                              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Abstract</h4>
                              <p className="text-slate-300 leading-relaxed text-justify">{paper.abstract || <span className="italic text-slate-600">No abstract available</span>}</p>
                            </div>
                            {paper.keywords.length > 0 && (
                              <div>
                                <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">Keywords</h4>
                                <div className="flex flex-wrap gap-1.5">
                                  {paper.keywords.map((k: string, i: number) => (
                                    <span key={i} className="px-2 py-0.5 bg-slate-800 text-slate-400 rounded text-xs">{k}</span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                          <div className="space-y-4">
                            <div className="bg-slate-950/50 border border-slate-800 rounded-lg p-3">
                              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">AI Reasoning</h4>
                              {paper.reason ? (
                                <p className="text-slate-300 text-sm">{paper.reason}</p>
                              ) : paper.status === 'ERROR' ? (
                                <p className="text-rose-400 text-sm">API Error. Please check connection and try again.</p>
                              ) : (
                                <p className="text-slate-600 text-sm italic">Not screened yet.</p>
                              )}
                            </div>
                            {paper.doi && (
                              <div>
                                <a href={`https://doi.org/${paper.doi}`} target="_blank" rel="noreferrer" className="text-cyan-400 hover:text-cyan-300 text-xs flex items-center gap-1">
                                  View on Publisher Site ↗
                                </a>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              {filteredPapers.length === 0 && (
                <div className="p-8 text-center text-slate-500">No papers match the current filters.</div>
              )}
            </div>
          </div>
        ) : (
          <div className="h-64 flex flex-col items-center justify-center border border-slate-800 border-dashed rounded-xl bg-slate-900/20 text-slate-500">
            <Icons.Upload />
            <p className="mt-4 text-sm">Import a bibliography file to see papers here.</p>
          </div>
        )}
      </main>

      {/* SETTINGS SIDEBAR */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setSettingsOpen(false)} />
          <div className="relative w-full max-w-sm bg-[#0D1117] border-l border-slate-800 h-full shadow-2xl flex flex-col transform transition-transform">
            <div className="p-4 border-b border-slate-800 flex justify-between items-center">
              <h2 className="font-semibold text-white">Settings</h2>
              <button onClick={() => setSettingsOpen(false)} className="text-slate-400 hover:text-white"><Icons.X /></button>
            </div>
            <div className="p-6 space-y-6 overflow-y-auto flex-1">
              
              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">API Connection</label>
                <div className="space-y-3">
                  <div>
                    <label className="text-xs text-slate-500 block mb-1">Base URL</label>
                    <input 
                      type="text" 
                      value={settings.apiUrl} 
                      onChange={e => setSettings(s => ({ ...s, apiUrl: e.target.value }))}
                      className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-sm text-slate-200 focus:border-cyan-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 block mb-1">Endpoint Path</label>
                    <input 
                      type="text" 
                      value={settings.apiPath} 
                      onChange={e => setSettings(s => ({ ...s, apiPath: e.target.value }))}
                      className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-sm text-slate-200 focus:border-cyan-500 outline-none"
                    />
                  </div>
                  <button onClick={testApi} className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-sm rounded transition-colors flex justify-center items-center gap-2">
                    Test Connection
                    {apiLatency !== null && <span className="text-xs text-slate-400">({apiLatency}ms)</span>}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Screening Engine</label>
                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-slate-300">Concurrency</span>
                      <span className="text-cyan-400 font-mono">{settings.concurrency}</span>
                    </div>
                    <input 
                      type="range" min="1" max="10" 
                      value={settings.concurrency}
                      onChange={e => setSettings(s => ({ ...s, concurrency: parseInt(e.target.value) }))}
                      className="w-full accent-cyan-500"
                    />
                    <p className="text-xs text-slate-500 mt-1">Parallel API requests</p>
                  </div>
                  
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={settings.skipNoAbstract}
                      onChange={e => setSettings(s => ({ ...s, skipNoAbstract: e.target.checked }))}
                      className="w-4 h-4 rounded border-slate-700 bg-slate-900 text-cyan-500 focus:ring-cyan-500 focus:ring-offset-slate-900"
                    />
                    <span className="text-sm text-slate-300">Skip papers without abstract</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Display</label>
                <div className="space-y-3">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={settings.showPercentage}
                      onChange={e => setSettings(s => ({ ...s, showPercentage: e.target.checked }))}
                      className="w-4 h-4 rounded border-slate-700 bg-slate-900 text-cyan-500 focus:ring-cyan-500 focus:ring-offset-slate-900"
                    />
                    <span className="text-sm text-slate-300">Show confidence as %</span>
                  </label>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* TOASTS */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map(t => (
          <div key={t.id} className={`px-4 py-3 rounded-lg shadow-lg text-sm font-medium flex items-center gap-2 pointer-events-auto transform transition-all ${t.type === 'error' ? 'bg-rose-500 text-white' : t.type === 'success' ? 'bg-emerald-500 text-white' : 'bg-slate-800 text-white border border-slate-700'}`}>
            {t.type === 'success' && <Icons.Check />}
            {t.msg}
          </div>
        ))}
      </div>

    </div>
  );
}

