import React, { useState, useMemo, useCallback, useEffect, memo } from 'react';

import { PageTemplate, PageHeader, PageToolbar, PageContent, ResetFiltersButton, MobileFiltersToggle } from '@/components/layout/PageTemplate';
import { IconButton } from '@/components/ui/icon-button';
import { StateBlock } from '@/components/common/StateBlock';
import { StatTile, CollapsibleStatGrid } from '@/components/ui/stat-tile';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { 
  useReactTable, 
  getCoreRowModel, 
  getSortedRowModel, 
  createColumnHelper 
} from '@tanstack/react-table';
import { 
  ArrowDown, 
  ArrowUp, 
  ArrowRight,
  X, 
  RefreshCw, 
  User, 
  Calendar, 
  Info, 
  Copy, 
  Check, 
  Layers, 
  AlignJustify, 
  FileEdit,
  MapPin
} from 'lucide-react';
import { ToolIcon, buildDesc } from '../../lib/toolUtils';
import { VirtualizedTable, TableDensitySlider } from '../../components/common/DataTable';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, ModalHeader, ModalBody } from "@/components/ui/dialog";
import { cn } from '@/lib/utils';
import { getMovementMeta, formatMovementQty, computeStockHistoryMap, parseMovementDiff } from '../../lib/movementTypes';

export function TableWrapper({
  showDensityToggle = true,
  density = 'comfortable',
  onToggleDensity,
  count = 0,
  showHeader = true,
  children,
  className
}) {
  return (
    <div className={cn("glass-panel rounded-3xl md:rounded-3xl shadow-xl overflow-hidden flex flex-col flex-1 min-h-0", className)}>
      {showHeader && (
        <div className="px-4 md:px-6 py-2.5 md:py-3 border-b dark:border-white/5 border-slate-900/10 flex items-center justify-between bg-white/[0.02] shrink-0">
          <p className="app-overline text-accent-orange">
            {count} moviment{count === 1 ? 'o' : 'i'} trovat{count === 1 ? 'o' : 'i'}
          </p>
          {showDensityToggle && (
            <button
              type="button"
              onClick={onToggleDensity}
              className={`glass-button rounded-xl md:rounded-xl px-3 py-1.5 md:px-4 md:py-2 app-overline transition-all flex items-center gap-1.5 shrink-0 ${
                density === 'compact'
                  ? 'text-accent-blue bg-accent-blue/10 border-accent-blue/30'
                  : 'dark:text-slate-400 text-slate-600 opacity-70 hover:opacity-100 hover:bg-accent-blue/[0.06]'
              }`}
              title="Alterna visualizzazione densità tabella (Comoda / Compatta)"
              aria-label={`Densità tabella: ${density === 'compact' ? 'Compatta' : 'Comoda'}`}
            >
              <AlignJustify size={14} className="shrink-0" />
              <span>{density === 'compact' ? 'Compatta' : 'Comoda'}</span>
            </button>
          )}
        </div>
      )}
      {children}
      <div className="px-4 md:px-6 py-2 border-t dark:border-white/5 border-slate-900/10 flex items-center justify-end bg-slate-50/70 dark:bg-slate-900/70 shrink-0">
        <TableDensitySlider />
      </div>
    </div>
  );
}

const formatDateLong = (dateStr) => {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    return d.toLocaleString('it-IT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return dateStr;
  }
};

const formatDateShort = (dateStr) => {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    const date = d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' });
    const time = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    return `${date} ${time}`;
  } catch {
    return dateStr;
  }
};

const isSameDay = (d1, d2) =>
  d1.getFullYear() === d2.getFullYear() &&
  d1.getMonth() === d2.getMonth() &&
  d1.getDate() === d2.getDate();

const columnHelper = createColumnHelper();

const HistoryView = memo(({ 
  history = [], 
  isLoading, 
  error, 
  setView, 
  fetchHistory,
  density: propDensity = 'comfortable'
}) => {
  // Sorting State - default: data più recente per prima
  const [sorting, setSorting] = useState([{ id: 'created_at', desc: true }]);

  // Filters State
  const [searchQuery, setSearchQuery] = useState('');
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);
  const [selectedOperator, setSelectedOperator] = useState('all');
  const [opTypeFilter, setOpTypeFilter] = useState('all'); // 'all' | 'in' | 'out' (direzione, vedi movementTypes)
  const [timeframeFilter, setTimeframeFilter] = useState('30d'); // 'all' | 'today' | '7d' | '30d' | 'this_month' | 'custom'
  const [customDate, setCustomDate] = useState('');

  // UI State
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedLog, setSelectedLog] = useState(null);
  const [copiedId, setCopiedId] = useState(false);

  // Calcolo Mappa Giacenze Storiche (ricostruzione cronologica prima/dopo per ogni movimento)
  const stockHistoryMap = useMemo(() => {
    return computeStockHistoryMap(history);
  }, [history]);

  // Dettagli del movimento selezionato per il modale
  const selectedDiffData = useMemo(() => {
    return parseMovementDiff(selectedLog, stockHistoryMap);
  }, [selectedLog, stockHistoryMap]);

  // Lista operatori unici presenti nello storico
  const uniqueOperators = useMemo(() => {
    const set = new Set();
    history.forEach(item => {
      if (item.operatore) set.add(item.operatore.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [history]);

  // Conteggio filtri attivi
  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (searchQuery.trim()) count++;
    if (selectedOperator !== 'all') count++;
    if (opTypeFilter !== 'all') count++;
    if (timeframeFilter !== 'all') count++;
    if (customDate) count++;
    return count;
  }, [searchQuery, selectedOperator, opTypeFilter, timeframeFilter, customDate]);

  const handleResetFilters = useCallback(() => {
    setSearchQuery('');
    setSelectedOperator('all');
    setOpTypeFilter('all');
    setTimeframeFilter('all');
    setCustomDate('');
  }, []);

  const handleRefresh = async () => {
    if (!fetchHistory || isRefreshing) return;
    setIsRefreshing(true);
    try {
      await fetchHistory();
    } finally {
      setTimeout(() => setIsRefreshing(false), 500);
    }
  };

  // Filtraggio intelligente dello storico
  const filteredHistory = useMemo(() => {
    const now = new Date();
    const query = searchQuery.trim().toLowerCase();

    return history.filter(item => {
      // 1. Filtro Tipo Operazione (Flusso)
      if (opTypeFilter !== 'all') {
        const meta = getMovementMeta(item.tipo_operazione);
        if (opTypeFilter === 'in') {
          if (meta.direzione !== 'in' && meta.direzione !== 'creazione') return false;
        } else if (opTypeFilter === 'out') {
          if (meta.direzione !== 'out') return false;
        } else if (opTypeFilter === 'anagrafica') {
          if (meta.direzione !== 'creazione' && meta.direzione !== 'modifica') return false;
        } else if (meta.direzione !== opTypeFilter) {
          return false;
        }
      }

      // 2. Filtro Operatore
      if (selectedOperator !== 'all' && item.operatore !== selectedOperator) {
        return false;
      }

      // 3. Filtro Periodo / Giorni
      if (timeframeFilter !== 'all') {
        const itemDate = new Date(item.created_at);
        if (timeframeFilter === 'today') {
          if (!isSameDay(itemDate, now)) return false;
        } else if (timeframeFilter === '7d') {
          const limit7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          if (itemDate < limit7d) return false;
        } else if (timeframeFilter === '30d') {
          const limit30d = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
          if (itemDate < limit30d) return false;
        } else if (timeframeFilter === 'this_month') {
          if (itemDate.getFullYear() !== now.getFullYear() || itemDate.getMonth() !== now.getMonth()) {
            return false;
          }
        } else if (timeframeFilter === 'custom' && customDate) {
          const target = new Date(customDate + 'T00:00:00');
          if (!isSameDay(itemDate, target)) return false;
        }
      }

      // 4. Ricerca Testuale (Descrizione, Codice, Fornitore, Operatore, Dettagli/Note)
      if (query) {
        const desc = buildDesc(item.Utensili_B1).toLowerCase();
        const code = (item.Utensili_B1?.Codice || '').toLowerCase();
        const operator = (item.operatore || '').toLowerCase();
        const supplier = (item.Utensili_B1?.Fornitore || '').toLowerCase();
        const tipologia = (item.Utensili_B1?.Tipologia || '').toLowerCase();
        const recipient = (item.operatore_destinatario || '').toLowerCase();
        let detailsText = '';
        if (typeof item.dettagli === 'string') {
          detailsText = item.dettagli.toLowerCase();
        } else if (item.dettagli && typeof item.dettagli === 'object') {
          detailsText = JSON.stringify(item.dettagli).toLowerCase();
        }
        const opMeta = getMovementMeta(item.tipo_operazione);
        const opLabel = (opMeta.label || '').toLowerCase();
        const opDetail = (opMeta.dettaglio || '').toLowerCase();

        const matches = 
          desc.includes(query) ||
          code.includes(query) ||
          operator.includes(query) ||
          supplier.includes(query) ||
          tipologia.includes(query) ||
          recipient.includes(query) ||
          detailsText.includes(query) ||
          opLabel.includes(query) ||
          opDetail.includes(query);

        if (!matches) return false;
      }

      return true;
    });
  }, [history, searchQuery, selectedOperator, opTypeFilter, timeframeFilter, customDate]);

  // Calcolo KPI sui dati filtrati
  const { totalCarichiQty, totalScarichiQty } = useMemo(() => {
    let carichi = 0;
    let scarichi = 0;
    filteredHistory.forEach(item => {
      const q = Number(item.quantita) || 0;
      const { direzione } = getMovementMeta(item.tipo_operazione);
      if (direzione === 'in' || direzione === 'creazione') carichi += q;
      else if (direzione === 'out') scarichi += q;
    });
    return { totalCarichiQty: carichi, totalScarichiQty: scarichi };
  }, [filteredHistory]);

  // Definizione Colonne TanStack Table
  const columns = useMemo(() => [
    columnHelper.accessor('created_at', {
      header: 'Data & Ora',
      size: 0,
      meta: {
        isFlex: true,
        flex: '0 0 auto',
        minWidth: 84,
        className: 'w-24 sm:w-36 shrink-0',
        headerPadding: 'px-2.5 sm:px-4',
      },
      sortingFn: (rowA, rowB, columnId) => {
        const timeA = new Date(rowA.getValue(columnId) || 0).getTime();
        const timeB = new Date(rowB.getValue(columnId) || 0).getTime();
        return timeA - timeB;
      },
      cell: info => {
        const val = info.getValue();
        return (
          <div className="w-full flex flex-col justify-center px-2.5 sm:px-4">
            <span className="app-caption font-bold text-slate-800 dark:text-slate-200 hidden sm:inline whitespace-nowrap">
              {formatDateLong(val)}
            </span>
            <span className="app-caption font-bold text-slate-800 dark:text-slate-200 inline sm:hidden whitespace-nowrap">
              {formatDateShort(val)}
            </span>
          </div>
        );
      },
    }),

    columnHelper.accessor(row => buildDesc(row.Utensili_B1), {
      id: 'Utensile',
      header: 'Utensile',
      size: 0,
      meta: { isFlex: true, minWidth: 110, headerPadding: 'px-2 sm:px-3' },
      sortingFn: (rowA, rowB, columnId) => {
        return String(rowA.getValue(columnId) || '').localeCompare(
          String(rowB.getValue(columnId) || ''),
          undefined,
          { numeric: true }
        );
      },
      cell: info => {
        const item = info.row.original;
        const tool = item.Utensili_B1;
        const desc = info.getValue() || tool?.Tipologia || 'Utensile non disponibile';
        const code = tool?.Codice;

        return (
          <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0 h-full px-2 sm:px-3">
            <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-accent-blue/10 border border-accent-blue/20 flex items-center justify-center flex-shrink-0 group-hover:bg-accent-blue/20 transition-colors overflow-hidden">
              <ToolIcon type={tool?.Tipologia} size={30} className="opacity-80 group-hover:opacity-100 transition-opacity" />
            </div>
            <div className="min-w-0 flex-1 truncate">
              <p className="app-h3 truncate">{desc}</p>
              <div className="flex items-center gap-1.5 mt-0.5 min-w-0 truncate">
                {code && (
                  <span className="app-caption font-mono text-accent-blue/90 dark:text-accent-blue font-bold shrink-0">
                    {code}
                  </span>
                )}
                {/* Visualizzazione operatore su mobile all'interno della cella */}
                {item.operatore && (
                  <span className="app-caption text-slate-400 dark:text-slate-500 inline md:hidden truncate min-w-0">
                    {code ? `• ${item.operatore}` : item.operatore}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      },
    }),

    columnHelper.display({
      id: 'Dettagli',
      header: 'Dettagli',
      size: 0,
      enableSorting: false,
      meta: {
        isFlex: true,
        flex: '1.15 1 0%',
        minWidth: 210,
        maxWidth: 380,
        className: 'hidden xl:flex items-center',
        headerPadding: 'px-3',
        title: 'Dettagli Modifiche e Variazioni',
      },
      cell: info => {
        const item = info.row.original;
        const { diffs } = parseMovementDiff(item, stockHistoryMap);
        const nonStockDiffs = diffs.filter(d => !d.isStock);
        const stockDiffs = diffs.filter(d => d.isStock);
        // Ordina mostrando prima gli attributi modificati e poi l'eventuale variazione giacenza
        const orderedDiffs = [...nonStockDiffs, ...stockDiffs];

        if (orderedDiffs.length === 0) {
          return (
            <div className="w-full flex items-center px-3">
              <span className="app-caption text-slate-400">—</span>
            </div>
          );
        }

        const visibleDiffs = orderedDiffs.slice(0, 2);
        const extraCount = orderedDiffs.length - visibleDiffs.length;

        return (
          <div className="w-full flex items-center gap-1.5 px-3 min-w-0 overflow-hidden">
            {visibleDiffs.map((d, idx) => (
              <span
                key={idx}
                title={`${d.field}: ${d.from} → ${d.to}`}
                className={cn(
                  "inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-mono truncate max-w-[190px] shrink-0",
                  d.isStock
                    ? "bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300"
                    : "bg-amber-500/10 border-amber-500/25 text-amber-700 dark:text-amber-300"
                )}
              >
                <span className="font-bold">{d.field}:</span>
                {d.from && d.from !== '—' ? (
                  <span className="truncate">
                    <span className="opacity-75">{d.from}</span>
                    <span className="mx-1 text-accent-blue font-bold">→</span>
                    <span className="font-bold">{d.to}</span>
                  </span>
                ) : (
                  <span className="font-bold truncate">{d.to}</span>
                )}
              </span>
            ))}
            {extraCount > 0 && (
              <span
                className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-accent-blue/10 border border-accent-blue/25 text-xs font-mono font-bold text-accent-blue shrink-0"
                title={orderedDiffs.slice(2).map(d => `${d.field}: ${d.from} → ${d.to}`).join(' • ')}
              >
                +{extraCount}
              </span>
            )}
          </div>
        );
      },
    }),

    columnHelper.accessor(row => row.commesse?.codice || '', {
      id: 'Commessa',
      header: 'Commessa',
      size: 110,
      meta: { className: 'shrink-0 hidden lg:flex justify-center', title: 'Codice Commessa' },
      sortingFn: (rowA, rowB, columnId) => {
        return String(rowA.getValue(columnId) || '').localeCompare(String(rowB.getValue(columnId) || ''));
      },
      cell: info => {
        const val = info.getValue();
        if (!val) return <div className="w-full flex items-center justify-center"><span className="app-caption text-slate-400">—</span></div>;
        return (
          <div className="w-full h-full flex items-center justify-center px-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 app-caption font-mono font-medium text-slate-600 dark:text-slate-300 truncate max-w-[100px]" title={val}>
              {val}
            </span>
          </div>
        );
      }
    }),

    columnHelper.accessor('tipo_operazione', {
      header: 'Flusso',
      size: 0,
      meta: {
        isFlex: true,
        flex: '0 0 auto',
        minWidth: 74,
        className: 'w-20 sm:w-24 shrink-0 justify-center',
        headerPadding: 'px-1.5 sm:px-2.5',
        title: 'Tipo Movimento',
      },
      sortingFn: (rowA, rowB, columnId) => {
        return String(rowA.getValue(columnId) || '').localeCompare(
          String(rowB.getValue(columnId) || '')
        );
      },
      cell: info => {
        const meta = getMovementMeta(info.getValue());
        return (
          <div className="w-full truncate text-center px-1">
            <span className={`badge text-xs font-black px-2 sm:px-2.5 py-0.5 ${meta.badge}`}>
              {meta.label}
            </span>
          </div>
        );
      },
    }),

    columnHelper.accessor('quantita', {
      header: 'QTY',
      size: 0,
      meta: {
        isFlex: true,
        flex: '0 0 auto',
        minWidth: 50,
        className: 'w-14 sm:w-20 shrink-0 justify-center',
        headerPadding: 'px-1 sm:px-2.5',
        title: 'Quantità Movimentata',
      },
      sortingFn: (rowA, rowB, columnId) => {
        const a = Number(rowA.getValue(columnId)) || 0;
        const b = Number(rowB.getValue(columnId)) || 0;
        return a - b;
      },
      cell: info => {
        const tipo = info.row.original.tipo_operazione;
        const meta = getMovementMeta(tipo);
        return (
          <div className="w-full truncate text-center">
            <span className={`app-qty-sm ${meta.text}`}>
              {formatMovementQty(tipo, info.getValue())}
            </span>
          </div>
        );
      },
    }),

    columnHelper.accessor('operatore', {
      header: 'Operatore',
      size: 135,
      meta: { className: 'hidden md:flex', headerPadding: 'px-3' },
      sortingFn: (rowA, rowB, columnId) => {
        return String(rowA.getValue(columnId) || '').localeCompare(
          String(rowB.getValue(columnId) || '')
        );
      },
      cell: info => {
        const val = info.getValue();
        return (
          <div className="w-full flex items-center justify-start gap-1.5 px-3 truncate">
            <div className="w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center shrink-0">
              <User size={14} className="text-slate-500" />
            </div>
            <span className="app-caption font-bold truncate text-slate-700 dark:text-slate-300">
              {val || '—'}
            </span>
          </div>
        );
      },
    }),
  ], [stockHistoryMap]);

  const table = useReactTable({
    data: filteredHistory,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const copyLogId = (id) => {
    if (!id) return;
    navigator.clipboard?.writeText(id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  // Stato Densità (§5.2)
  const [density, setDensity] = useState(propDensity);

  useEffect(() => {
    setDensity(propDensity);
  }, [propDensity]);

  return (
    <PageTemplate className="max-w-[1600px]">
      <PageHeader
        title="Storico movimenti"
        breadcrumb="Magazzino"
        showBack={true}
        onBack={() => setView('home')}
        search={{
          value: searchQuery,
          onChange: setSearchQuery,
          placeholder: 'Cerca utensile, codice o operatore…',
          label: 'Cerca nei movimenti',
        }}
        crumbsTrailing={activeFiltersCount > 0 && <ResetFiltersButton placement="trailing" onClick={handleResetFilters} />}
        action={
          <>
          {activeFiltersCount > 0 && <ResetFiltersButton onClick={handleResetFilters} count={activeFiltersCount} />}
          {fetchHistory && (
            <IconButton
              icon={<RefreshCw size={16} className={isRefreshing ? "animate-spin text-accent-blue" : ""} />}
              onClick={handleRefresh}
              disabled={isRefreshing}
              aria-label="Aggiorna storico movimenti"
              title="Aggiorna"
              variant="outline"
              className="glass-button border-slate-900/10 dark:border-white/10"
            />
          )}
          </>
        }
      />
      {/* Filter Toolbar */}
      <PageToolbar className="flex-col items-stretch gap-2 md:flex-row md:items-center">
        <MobileFiltersToggle open={showFiltersMobile} onToggle={() => setShowFiltersMobile(v => !v)} count={activeFiltersCount - (searchQuery.trim() ? 1 : 0)} />
        <div className={`flex flex-wrap items-center gap-2 ${showFiltersMobile ? '' : 'max-md:hidden'}`}>
          {/* Operatore Select */}
          <div className="relative flex-1 sm:flex-initial min-w-[130px] sm:min-w-[160px]">
            <Select 
              value={selectedOperator === 'all' ? null : selectedOperator}
              onValueChange={(val) => setSelectedOperator(val ?? 'all')}
            >
              <SelectTrigger className="glass-button rounded-xl md:rounded-xl px-3 py-1.5 md:py-2 app-overline bg-transparent dark:border-white/10 border-slate-900/10 focus:ring-accent-blue/40 outline-none transition-all w-full text-xs">
                <SelectValue placeholder="Operatore" />
              </SelectTrigger>
              <SelectContent className="glass-panel z-50 border-white/10 dark:bg-slate-950/95 bg-white/95 backdrop-blur-xl max-h-60">
                <SelectItem value="all" className="cursor-pointer font-bold opacity-75">Tutti gli Operatori</SelectItem>
                {uniqueOperators.map(op => (
                  <SelectItem key={op} value={op} className="cursor-pointer font-bold">{op}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Periodo / Giorni Presets */}
          <div className="relative flex-1 sm:flex-initial min-w-[130px] sm:min-w-[150px]">
            <Select 
              value={timeframeFilter === 'all' ? null : timeframeFilter}
              onValueChange={(val) => {
                val = val ?? 'all';
                setTimeframeFilter(val);
                if (val !== 'custom') setCustomDate('');
              }}
            >
              <SelectTrigger className="glass-button rounded-xl md:rounded-xl px-3 py-1.5 md:py-2 app-overline bg-transparent dark:border-white/10 border-slate-900/10 focus:ring-accent-blue/40 outline-none transition-all w-full text-xs">
                <SelectValue placeholder="Periodo" />
              </SelectTrigger>
              <SelectContent className="glass-panel z-50 border-white/10 dark:bg-slate-950/95 bg-white/95 backdrop-blur-xl">
                <SelectItem value="all" className="cursor-pointer font-bold opacity-75">Tutti i periodi</SelectItem>
                <SelectItem value="today" className="cursor-pointer font-bold">Oggi</SelectItem>
                <SelectItem value="7d" className="cursor-pointer font-bold">Ultimi 7 giorni</SelectItem>
                <SelectItem value="30d" className="cursor-pointer font-bold">Ultimi 30 giorni</SelectItem>
                <SelectItem value="this_month" className="cursor-pointer font-bold">Questo mese</SelectItem>
                <SelectItem value="custom" className="cursor-pointer font-bold">Data specifica...</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Flusso (SegmentedControl) */}
          <div className="w-full sm:w-auto overflow-x-auto no-scrollbar shrink-0">
            <SegmentedControl
              value={opTypeFilter}
              onValueChange={setOpTypeFilter}
              options={[
                { value: 'all', label: 'Tutti' },
                { value: 'in', label: 'Deposita', icon: <ArrowDown size={14} /> },
                { value: 'out', label: 'Preleva', icon: <ArrowUp size={14} /> },
                { value: 'anagrafica', label: 'Anagrafica', icon: <FileEdit size={14} /> }
              ]}
            />
          </div>

          {/* Custom Date Input se selezionato */}
          {timeframeFilter === 'custom' && (
            <div className="relative flex items-center shrink-0">
              <Calendar size={14} className="absolute left-3 text-slate-400 pointer-events-none" />
              <input
                type="date"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                className="pl-8 pr-3 py-1.5 rounded-xl glass-panel bg-transparent text-xs font-mono dark:text-slate-200 text-slate-800 border dark:border-white/10 border-slate-900/10 focus:outline-none focus:ring-2 focus:ring-accent-blue/40"
              />
            </div>
          )}

        </div>
      </PageToolbar>

      {/* Main Table Container */}
      <PageContent className="flex flex-col gap-4 sm:gap-6 p-2 pb-6 sm:p-4 sm:pb-8 md:p-6 md:pb-10 lg:p-8 lg:pb-12">
        {/* KPI & Summary StatTiles with CollapsibleStatGrid (§1.14, §4.5) */}
        <div className="@container shrink-0">
          <CollapsibleStatGrid
            title="Riepilogo Movimenti"
            count={filteredHistory.length}
            gridClassName="grid-cols-2 @xl:grid-cols-4"
          >
            <StatTile 
              icon={Layers} 
              label="Totale Movimenti" 
              value={filteredHistory.length} 
              accent="blue" 
            />
            <StatTile 
              icon={ArrowDown} 
              label="Carichi" 
              value={totalCarichiQty} 
              accent="emerald" 
              delta={{ direction: 'up', text: "pz" }}
            />
            <StatTile 
              icon={ArrowUp} 
              label="Scarichi" 
              value={totalScarichiQty} 
              accent="rose" 
              delta={{ direction: 'down', text: "pz" }}
            />
            <StatTile 
              icon={User} 
              label="Operatori Coinvolti" 
              value={uniqueOperators.length} 
              accent="orange" 
            />
          </CollapsibleStatGrid>
        </div>

        {/* Table Wrapper: la densità ora è gestita direttamente da VirtualizedTable */}
        <TableWrapper
          showDensityToggle={false}
          density={density}
          onToggleDensity={() => setDensity(d => (d === 'compact' ? 'comfortable' : 'compact'))}
          count={filteredHistory.length}
          showHeader={!error && !(isLoading && filteredHistory.length === 0)}
        >
          {/* TanStack Virtualized Table or StateBlock */}
          {error ? (
            <StateBlock
              state="error"
              description={error}
              action={fetchHistory && (
                <button 
                  onClick={handleRefresh}
                  className="action-btn action-btn-primary px-6 py-2 rounded-xl text-sm font-black"
                >
                  Riprova
                </button>
              )}
            />
          ) : isLoading && filteredHistory.length === 0 ? (
            <StateBlock state="loading" title="Caricamento storico..." skeletonShape="row" loadingMode="skeleton" />
          ) : filteredHistory.length === 0 ? (
            <StateBlock 
              state="empty" 
              variant={searchQuery.trim() ? "search" : (activeFiltersCount > 0 ? "filtered" : "generic")}
              searchTerm={searchQuery.trim()}
              action={activeFiltersCount > 0 || searchQuery.trim() ? (
                <button
                  onClick={handleResetFilters}
                  className="glass-button rounded-xl px-4 py-2 app-overline text-accent-orange bg-accent-orange/10 border border-accent-orange/30 hover:bg-accent-orange/20 transition-all flex items-center gap-1.5 mx-auto"
                >
                  <X size={14} /> Resetta {searchQuery.trim() ? 'ricerca e filtri' : 'tutti i filtri'}
                </button>
              ) : null}
            />
          ) : (
            <VirtualizedTable
              table={table}
              onRowClick={(item) => setSelectedLog(item)}
              renderRowTrailing={() => (
                <Info size={14} className="text-slate-400 group-hover:text-accent-blue transition-colors" />
              )}
            />
          )}
        </TableWrapper>
      </PageContent>

      {/* Log Detail Modal */}
      <Dialog open={!!selectedLog} onOpenChange={(open) => !open && setSelectedLog(null)}>
        <DialogContent size="md" showCloseButton={false} className="p-0">
          <ModalHeader
            title="Dettaglio Movimento"
            subtitle="Riepilogo completo della transazione registrata nello storico movimenti."
            badge={
              <span className={`badge text-xs font-black px-2.5 py-0.5 ${getMovementMeta(selectedLog?.tipo_operazione).badge}`}>
                {getMovementMeta(selectedLog?.tipo_operazione).dettaglio}
              </span>
            }
            overline={selectedLog && formatDateLong(selectedLog.created_at)}
          />

          <ModalBody>
            {selectedLog && (
              <div className="flex flex-col gap-3.5 my-2">
                {/* Tool Card */}
                <div className="flex items-center gap-3 p-3 rounded-xl glass-panel border dark:border-white/10 border-slate-900/10 bg-white/[0.02]">
                  <div className="w-12 h-12 rounded-xl bg-accent-blue/10 border border-accent-blue/20 flex items-center justify-center shrink-0">
                    <ToolIcon type={selectedLog.Utensili_B1?.Tipologia} size={40} className="opacity-90" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="app-h3 truncate">{buildDesc(selectedLog.Utensili_B1)}</p>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      {selectedLog.Utensili_B1?.Codice && (
                        <span className="badge badge-blue app-caption font-bold px-2 py-0.5 inline-block">
                          {selectedLog.Utensili_B1.Codice}
                        </span>
                      )}
                      {selectedLog.Utensili_B1?.Ubicazione && (
                        <span className="inline-flex items-center gap-1 app-caption text-slate-500 dark:text-slate-400">
                          <MapPin size={12} className="text-accent-blue" />
                          {selectedLog.Utensili_B1.Ubicazione}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Sezione Dettaglio Modifiche e Variazioni Prima → Dopo */}
                {selectedDiffData.diffs.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between px-0.5">
                      <div className="flex items-center gap-1.5">
                        <FileEdit size={13} className="text-accent-blue" />
                        <span className="app-label text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wider">
                          Dati Modificati e Variazioni
                        </span>
                      </div>
                      <span className="app-caption text-xs text-slate-400 dark:text-slate-500 font-mono">
                        {selectedDiffData.diffs.length} {selectedDiffData.diffs.length === 1 ? 'campo' : 'campi'}
                      </span>
                    </div>

                    <div className="rounded-xl glass-panel border dark:border-white/10 border-slate-900/10 divide-y divide-slate-200/70 dark:divide-white/10 overflow-hidden">
                      {selectedDiffData.diffs.map((diff, idx) => {
                        const isStockDiff = diff.isStock || diff.field.toLowerCase().includes('giacenza');
                        const isUbicazione = diff.field.toLowerCase().includes('ubicazione');

                        return (
                          <div
                            key={idx}
                            className="p-3 sm:px-4 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 bg-white/[0.01]"
                          >
                            {/* Nome Campo + eventuale badge delta */}
                            <div className="flex items-center justify-between sm:justify-start gap-2 shrink-0">
                              <span className="app-body font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                                {isStockDiff ? (
                                  <Layers size={15} className="text-accent-blue shrink-0" />
                                ) : isUbicazione ? (
                                  <MapPin size={15} className="text-accent-blue shrink-0" />
                                ) : (
                                  <FileEdit size={15} className="text-amber-500 shrink-0" />
                                )}
                                {diff.field}
                              </span>
                              {diff.delta && (
                                <span
                                  className={cn(
                                    "px-2 py-0.5 rounded-md text-xs font-mono font-bold",
                                    diff.delta.startsWith('+')
                                      ? "bg-emerald-500/10 text-accent-emerald border border-emerald-500/20"
                                      : diff.delta.startsWith('-')
                                      ? "bg-rose-500/10 text-accent-rose border border-rose-500/20"
                                      : "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                                  )}
                                >
                                  {diff.delta}
                                </span>
                              )}
                            </div>

                            {/* Confronto Valori Prima → Dopo */}
                            <div className="flex items-center gap-2 sm:justify-end flex-wrap">
                              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 border border-slate-300/70 dark:border-white/10 min-w-0">
                                <span className="text-xs uppercase font-bold tracking-wider text-slate-400 dark:text-slate-500 shrink-0">
                                  Prima
                                </span>
                                <span className="app-caption font-mono font-bold text-xs text-slate-700 dark:text-slate-200 break-all sm:break-normal">
                                  {diff.from || '—'}
                                </span>
                              </div>

                              <div className="shrink-0 flex items-center justify-center w-6 h-6 rounded-full bg-accent-blue/10 border border-accent-blue/20 text-accent-blue">
                                <ArrowRight size={13} />
                              </div>

                              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-accent-blue/10 dark:bg-accent-blue/15 border border-accent-blue/30 min-w-0">
                                <span className="text-xs uppercase font-bold tracking-wider text-accent-blue/80 shrink-0">
                                  Dopo
                                </span>
                                <span className="app-caption font-mono font-bold text-xs text-accent-blue break-all sm:break-normal">
                                  {diff.to || '—'}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Transaction Metadata (Operatore, Destinatario, Commessa) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className={cn(
                    "p-3 rounded-xl glass-panel dark:border-white/5 border-slate-900/10 flex flex-col",
                    !selectedLog.commesse && !selectedDiffData.recipient && "sm:col-span-2"
                  )}>
                    <span className="app-label text-muted-foreground mb-1">Operatore</span>
                    <span className="app-body font-bold text-slate-800 dark:text-slate-200 truncate mt-0.5">
                      {selectedLog.operatore || 'Admin'}
                    </span>
                  </div>

                  {selectedLog.commesse && (
                    <div className="p-3 rounded-xl glass-panel dark:border-white/5 border-slate-900/10 flex flex-col">
                      <span className="app-label text-muted-foreground mb-1">Commessa</span>
                      <span className="app-body font-bold text-accent-blue truncate mt-0.5">
                        {selectedLog.commesse.codice}
                      </span>
                    </div>
                  )}

                  {selectedDiffData.recipient && (
                    <div className={cn(
                      "p-3 rounded-xl glass-panel dark:border-white/5 border-slate-900/10 flex flex-col",
                      selectedLog.commesse ? "sm:col-span-2" : "col-span-1"
                    )}>
                      <span className="app-label text-muted-foreground mb-1">Operatore Assegnatario / Destinatario</span>
                      <span className="app-body font-bold text-accent-blue truncate mt-0.5">
                        {selectedDiffData.recipient}
                      </span>
                    </div>
                  )}
                </div>

                {/* ID Transazione & Audit */}
                <div className="p-2.5 rounded-xl glass-panel dark:border-white/5 border-slate-900/10 flex items-center justify-between gap-2">
                  <div className="flex flex-col min-w-0">
                    <span className="app-label text-muted-foreground">ID Transazione</span>
                    <span className="app-caption text-slate-400 truncate">
                      {selectedLog.id}
                    </span>
                  </div>
                  <button
                    onClick={() => copyLogId(selectedLog.id)}
                    className="glass-button p-1.5 rounded-lg text-slate-400 hover:text-accent-blue transition-colors shrink-0"
                    title="Copia ID"
                  >
                    {copiedId ? <Check size={14} className="text-accent-emerald" /> : <Copy size={14} />}
                  </button>
                </div>
              </div>
            )}
          </ModalBody>
        </DialogContent>
      </Dialog>
    </PageTemplate>
  );
});

export default HistoryView;
