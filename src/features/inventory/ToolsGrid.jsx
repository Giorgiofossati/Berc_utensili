import React, { useState, useMemo, useCallback, memo } from 'react';
import { 
  useReactTable, 
  getCoreRowModel, 
  getSortedRowModel, 
  createColumnHelper
} from '@tanstack/react-table';
import { motion } from 'framer-motion';
import { X, AlertTriangle, ChevronRight, AlignJustify, Plus, MapPin, Factory } from 'lucide-react';
import { ToolIcon, buildDesc } from '../../lib/toolUtils';
import { CopyableCode } from '../../components/common/CopyableCode';
import { formatItalianNumber, formatItalianCurrency } from '@/lib/utils';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { useFilterStore } from '../../store/useFilterStore';
import { useMovementStore } from '../../store/useMovementStore';
import { ROW_DENSITY_CONFIG, resolveEffectiveProfile, useUiPreferencesStore } from '../../store/useUiPreferencesStore';
import { VirtualizedTable, TableDensitySlider } from '../../components/common/DataTable';
import { EXTRA_FILTER_KEYS } from './constants';
import { MobileFiltersToggle } from '../../components/layout/PageTemplate';

const columnHelper = createColumnHelper();

const ToolsGrid = memo(({ 
  tools: toolsList, 
  onSelectTool, 
  hideExtraFilters = false,
  emptyTitle = "Nessun utensile trovato",
  emptyDescription = null,
  selectionMode = 'none',
  showDensityToggle = false,
  density: propDensity,
  renderRowTrailing,
  mobileFiltersAccessory
}) => {
  const selectedIds = useFilterStore(state => state.selectedToolsIds);
  const onToggleSelect = useFilterStore(state => state.toggleToolSelection);
  const isStoreSelectionMode = useFilterStore(state => state.isSelectionMode);
  
  const activeDrawerTool = useMovementStore(state => state.selectedTool);
  const isDrawerOpen = useMovementStore(state => state.showMoveModal);
  
  // Normalizzazione selectionMode: 'none' | 'toggle' | 'pick' (con fallback retrocompatibile per legacy 'multiple' / 'single')
  const normalizedSelectionMode = useMemo(() => {
    if (selectionMode === 'multiple') return 'toggle';
    if (selectionMode === 'single') return 'none';
    if (selectionMode === 'pick' || selectionMode === 'toggle' || selectionMode === 'none') {
      return selectionMode;
    }
    return 'none';
  }, [selectionMode]);

  // La modalità selezione a checkbox è attiva SOLO quando selectionMode è 'toggle' (o 'multiple') E isStoreSelectionMode è true.
  // In modalità 'pick' o 'none', le checkbox sono sempre disabilitate/nascoste.
  const isSelectionActive = useMemo(() => {
    if (normalizedSelectionMode === 'toggle') {
      return isStoreSelectionMode;
    }
    return false;
  }, [normalizedSelectionMode, isStoreSelectionMode]);
  
  const [extraFilters, setExtraFilters] = useState({});
  // Mobile (§4.4): i filtri non si impilano mai prima dei dati, stanno dietro "Mostra filtri"
  const [showFiltersMobile, setShowFiltersMobile] = useState(false);
  const activeExtraCount = Object.values(extraFilters).filter(v => v && v !== 'all').length;
  const [sorting, setSorting] = useState([]);
  const uiPrefs = useUiPreferencesStore();
  const cycleRowDensity = useUiPreferencesStore(state => state.cycleRowDensity);
  const effectiveDensity = propDensity || resolveEffectiveProfile(uiPrefs).rowDensity;
  const densityInfo = ROW_DENSITY_CONFIG[effectiveDensity] || ROW_DENSITY_CONFIG.compact;

  const availableFilters = useMemo(() => {
    return EXTRA_FILTER_KEYS.filter(({ key }) =>
      toolsList.some(t => t[key] !== null && t[key] !== undefined && t[key] !== '')
    );
  }, [toolsList]);

  const filterOptions = useMemo(() => {
    const result = {};
    availableFilters.forEach(({ key }) => {
      const vals = [...new Set(toolsList.map(t => t[key]).filter(v => v !== null && v !== undefined && v !== ''))];
      vals.sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
      result[key] = vals;
    });
    return result;
  }, [toolsList, availableFilters]);

  const filtered = useMemo(() => {
    let result = toolsList;
    Object.entries(extraFilters).forEach(([key, value]) => {
      if (value) {
        result = result.filter(t => String(t[key]) === String(value));
      }
    });
    return result;
  }, [toolsList, extraFilters]);

  const setFilter = useCallback((key, value) => {
    setExtraFilters(prev => ({ ...prev, [key]: value || '' }));
  }, []);

  const columns = useMemo(() => {
    const renderCodeBadge = (val, tooltip) => {
      const clean = (val && val !== '-') ? String(val).trim() : '';
      if (!clean) {
        return (
          <div className="w-full truncate text-center">
            <span className="text-slate-400 dark:text-slate-500 font-mono text-xs">—</span>
          </div>
        );
      }
      return (
        <div className="w-full truncate text-center px-1">
          <CopyableCode value={clean} title={tooltip} />
        </div>
      );
    };

    return [
      columnHelper.accessor(row => buildDesc(row), {
        id: 'Descrizione',
        header: () => (
          <div className="flex items-center gap-2.5 sm:gap-3 h-full pl-2 sm:pl-3 min-w-0 overflow-hidden">
            {isSelectionActive && <div className="w-5 flex-shrink-0" />}
            <div className="w-8 flex-shrink-0" />
            <div className="min-w-0 flex items-center ml-0.5">
              <span className="truncate whitespace-nowrap">Descrizione</span>
            </div>
          </div>
        ),
        meta: { isFlex: true, flex: '3.5 1 0%', minWidth: 200, headerPadding: 'px-0' },
        size: 0,
        sortingFn: (rowA, rowB, columnId) => {
          return String(rowA.getValue(columnId) || '').localeCompare(
            String(rowB.getValue(columnId) || ''), 
            undefined, 
            { numeric: true }
          );
        },
        cell: info => {
          const tool = info.row.original;
          const isRowSelectedInDrawer = isDrawerOpen && activeDrawerTool && activeDrawerTool.id === tool.id;
          const isMachine = tool['Ubicazione'] && (
            tool['Ubicazione'].toLowerCase().includes('belotti') || 
            tool['Ubicazione'].toLowerCase().includes('extrema') || 
            tool['Ubicazione'].toLowerCase().includes('cnc')
          );
          const desc = info.getValue();
          return (
            <div className="flex items-center gap-2.5 sm:gap-3 flex-1 min-w-0 h-full pl-2 sm:pl-3 overflow-hidden" title={desc}>
              {isSelectionActive && (
                <div onClick={(e) => e.stopPropagation()} className="flex items-center justify-center shrink-0 w-5">
                  <Checkbox
                    checked={selectedIds.includes(tool.id)}
                    onCheckedChange={() => onToggleSelect(tool.id)}
                    className={`w-4 h-4 rounded-md transition-all ${selectedIds.includes(tool.id) ? 'data-[state=checked]:bg-sky-600 data-[state=checked]:text-white border-sky-600' : 'dark:border-white/30 border-slate-400'}`}
                  />
                </div>
              )}
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border transition-colors overflow-hidden ${
                isRowSelectedInDrawer
                  ? 'bg-sky-600 text-white border-sky-600 dark:bg-sky-500 dark:border-sky-400 shadow-xs'
                  : isMachine 
                  ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300/80 dark:border-amber-800 text-amber-900 dark:text-amber-300' 
                  : 'bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300'
              }`}>
                <ToolIcon type={tool['Tipologia']} size={20} className={`opacity-95 group-hover:scale-105 transition-transform ${isRowSelectedInDrawer ? 'text-white' : ''}`} />
              </div>
              <div className="min-w-0 flex-1 ml-0.5 flex items-center">
                <span className={`app-h3 transition-colors truncate ${
                  isRowSelectedInDrawer
                    ? 'text-sky-950 dark:text-sky-100 font-black'
                    : 'text-slate-900 dark:text-slate-100 group-hover:text-sky-600 dark:group-hover:text-sky-400'
                }`}>
                  {desc}
                </span>
              </div>
            </div>
          );
        },
      }),
      columnHelper.accessor('Codice', {
        header: 'Cod. Aziendale',
        sortingFn: (rowA, rowB, columnId) => {
          return String(rowA.getValue(columnId) || '').localeCompare(
            String(rowB.getValue(columnId) || ''),
            undefined,
            { numeric: true }
          );
        },
        meta: { 
          title: 'Codice Aziendale',
          className: 'hidden xl:flex justify-center', 
          isFlex: true, 
          flex: '0.95 1 0%', 
          minWidth: 125,
          maxWidth: 160
        },
        cell: info => renderCodeBadge(info.getValue())
      }),
      columnHelper.accessor(row => {
        const raw = row['Serial Number'] || row['Codice Fornitore'] || row['SerialNumber'] || '';
        return (raw && raw !== '-') ? String(raw).trim() : '';
      }, {
        id: 'Codice Fornitore',
        header: 'Cod. Fornitore',
        sortingFn: (rowA, rowB, columnId) => {
          return String(rowA.getValue(columnId) || '').localeCompare(
            String(rowB.getValue(columnId) || ''),
            undefined,
            { numeric: true }
          );
        },
        meta: { 
          title: 'Codice Fornitore / Serial Number',
          className: 'hidden xl:flex justify-center', 
          isFlex: true, 
          flex: '1 1 0%', 
          minWidth: 135,
          maxWidth: 180
        },
        cell: info => {
          const val = info.getValue();
          const tool = info.row.original;
          const supplier = tool['Fornitore'] && tool['Fornitore'] !== '-' ? String(tool['Fornitore']).trim() : '';
          return renderCodeBadge(val, supplier ? `${val} (${supplier})` : undefined);
        }
      }),
      columnHelper.accessor('Ubicazione', {
        header: 'Ubicazione',
        sortingFn: (rowA, rowB, columnId) => {
          return String(rowA.getValue(columnId) || '').localeCompare(
            String(rowB.getValue(columnId) || ''), 
            undefined, 
            { numeric: true }
          );
        },
        meta: { 
          title: 'Ubicazione di Magazzino',
          className: 'hidden md:flex justify-center', 
          isFlex: true, 
          flex: '0.8 1 0%', 
          minWidth: 105, 
          maxWidth: 145 
        },
        cell: info => {
          const val = info.getValue();
          if (!val) return <div className="w-full flex items-center justify-center"><span className="text-slate-400 dark:text-slate-500 font-mono text-xs">—</span></div>;
          const isMachine = val.toLowerCase().includes('belotti') || 
            val.toLowerCase().includes('extrema') || 
            val.toLowerCase().includes('cnc');
          return (
            <div className="w-full flex items-center justify-center px-1">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border max-w-full tracking-tight whitespace-nowrap shadow-2xs ${
                isMachine
                  ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-300 border-amber-300/80 dark:border-amber-800'
                  : 'bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800'
              }`}>
                {isMachine ? <Factory size={12} className="shrink-0" /> : <MapPin size={12} className="shrink-0" />}
                <span className="truncate">{val}</span>
              </span>
            </div>
          );
        }
      }),
      columnHelper.accessor('Stato', {
        header: 'Stato',
        size: 95,
        sortingFn: (rowA, rowB, columnId) => {
          return String(rowA.getValue(columnId) || '').localeCompare(
            String(rowB.getValue(columnId) || '')
          );
        },
        meta: { 
          title: 'Stato Utensile',
          className: 'hidden lg:flex justify-center', 
          minWidth: 85,
          maxWidth: 105 
        },
        cell: info => {
          const val = info.getValue();
          if (!val) return <div className="w-full flex items-center justify-center"><span className="text-slate-400 dark:text-slate-500 font-mono text-xs">—</span></div>;
          const isOk = val === 'Disponibile' || val === 'NUOVO';
          return (
            <div className="w-full flex items-center justify-center px-1">
              <span className={`inline-flex items-center justify-center px-2.5 py-1 rounded-md text-xs font-bold border tracking-tight whitespace-nowrap shadow-2xs ${
                isOk 
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700' 
                  : 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-700'
              }`}>
                {val}
              </span>
            </div>
          );
        }
      }),
      columnHelper.accessor('Prezzo', {
        id: 'Prezzo',
        header: 'Prezzo',
        size: 95,
        sortingFn: (rowA, rowB, columnId) => {
          const a = Number(rowA.getValue(columnId)) || 0;
          const b = Number(rowB.getValue(columnId)) || 0;
          return a - b;
        },
        meta: { 
          title: 'Prezzo Unitario (€)',
          className: 'hidden lg:flex justify-center', 
          isFlex: true, 
          flex: '0.6 1 0%', 
          minWidth: 90,
          maxWidth: 115 
        },
        cell: info => {
          const val = info.getValue();
          if (val == null || Number(val) <= 0) {
            return (
              <div className="w-full flex items-center justify-center">
                <span className="text-slate-400 dark:text-slate-500 font-mono text-xs">—</span>
              </div>
            );
          }
          return (
            <div className="w-full flex items-center justify-center px-1">
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-cyan-50 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-300 border border-cyan-200/80 dark:border-cyan-800 tracking-tight whitespace-nowrap shadow-2xs">
                {formatItalianCurrency(Number(val), 2)}
              </span>
            </div>
          );
        }
      }),
      columnHelper.accessor('Quantità', {
        header: 'Giacenza',
        size: 104,
        sortingFn: (rowA, rowB, columnId) => {
          const a = Number(rowA.getValue(columnId)) || 0;
          const b = Number(rowB.getValue(columnId)) || 0;
          return a - b;
        },
        meta: { 
          title: 'Giacenza a Magazzino',
          className: 'shrink-0 justify-center', 
          minWidth: 96, 
          maxWidth: 110 
        },
        cell: info => {
          const qty = Number(info.getValue()) || 0;
          return (
            <div className="w-full truncate text-center">
              <span className={`app-qty-sm font-mono font-black ${
                qty > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-500'
              }`}>
                {qty}
              </span>
            </div>
          );
        }
      })
    ];
  }, [isSelectionActive, selectedIds, onToggleSelect, isDrawerOpen, activeDrawerTool]);

  const table = useReactTable({
    data: filtered,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const { rows } = table.getRowModel();

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.15 }}
      className="w-full flex flex-col flex-1 min-h-0 overflow-hidden"
    >
      {((!hideExtraFilters && availableFilters.length > 0) || showDensityToggle || (!hideExtraFilters && normalizedSelectionMode === 'toggle')) && (
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 px-2">
          {!hideExtraFilters && availableFilters.length > 0 && (
            <div className="md:hidden basis-full flex items-center gap-2">
              <MobileFiltersToggle open={showFiltersMobile} onToggle={() => setShowFiltersMobile(v => !v)} count={activeExtraCount} className="flex-1 w-auto min-w-0" />
              {mobileFiltersAccessory}
            </div>
          )}
          {!hideExtraFilters && availableFilters.length > 0 && (
            <>
              {availableFilters.map(({ key, label }) => (
                <div key={key} className={`relative ${showFiltersMobile ? '' : 'max-md:hidden'}`}>
                  <Select
                    value={extraFilters[key] && extraFilters[key] !== 'all' ? String(extraFilters[key]) : null}
                    onValueChange={(val) => setFilter(key, val === 'all' ? '' : val)}
                  >
                    <SelectTrigger className={`max-md:h-11! glass-button rounded-xl md:rounded-xl px-3 py-1.5 md:px-4 md:py-2 app-overline bg-transparent dark:border-white/10 border-slate-900/10 focus:ring-accent-blue/40 outline-none transition-all min-w-[95px] md:min-w-[120px] ${extraFilters[key] && extraFilters[key] !== 'all' ? 'text-accent-blue border-accent-blue/30' : 'dark:text-slate-300 text-slate-700'}`}>
                      <SelectValue placeholder={label} />
                    </SelectTrigger>
                    <SelectContent className="glass-panel z-50 border-white/10 dark:bg-slate-950/90 bg-white/90 backdrop-blur-xl">
                      <SelectItem value="all" className="cursor-pointer font-bold opacity-60">Tutti</SelectItem>
                      {(filterOptions[key] || []).map(val => (
                        <SelectItem key={val} value={String(val)} className="cursor-pointer font-bold">{val}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
              {Object.values(extraFilters).some(v => v) && (
                <button
                  type="button"
                  onClick={() => setExtraFilters({})}
                  className="max-md:h-11 glass-button rounded-xl md:rounded-xl px-3 py-1.5 md:px-4 md:py-2 app-overline text-accent-orange hover:bg-accent-orange/10 transition-all flex items-center gap-1 shrink-0"
                >
                  <X size={14} /> Reset
                </button>
              )}
            </>
          )}
          {showDensityToggle && (
            <button
              type="button"
              onClick={cycleRowDensity}
              className="glass-button min-h-[36px] rounded-xl px-3 py-1.5 md:px-3.5 md:py-2 app-overline transition-all flex items-center gap-1.5 shrink-0 text-accent-blue bg-accent-blue/10 border-accent-blue/30 hover:bg-accent-blue/15 cursor-pointer"
              title="Cambia densità righe tabella (Ultra / Compatta / Standard / Comoda)"
              aria-label={`Densità tabella: ${densityInfo.label}`}
            >
              <AlignJustify size={14} className="shrink-0" />
              <span>Righe: {densityInfo.label}</span>
            </button>
          )}
        </div>
      )}

      <div className="w-full flex-1 min-h-0 bg-white dark:bg-slate-900 flex flex-col overflow-hidden">
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col w-full">
          <VirtualizedTable
            table={table}
            density={effectiveDensity}
            showDividers={true}
            selectionMode={normalizedSelectionMode}
            estimateRowSize={densityInfo.height}
            onRowClick={(tool) => {
              if (isSelectionActive) {
                onToggleSelect(tool.id);
              } else if (onSelectTool) {
                onSelectTool(tool);
              }
            }}
            getRowClassName={(tool) => {
              if (isSelectionActive && selectedIds.includes(tool.id)) {
                return 'bg-sky-50 dark:bg-sky-950/40 shadow-[inset_3px_0_0_#0284c7]';
              }
              if (isDrawerOpen && activeDrawerTool && activeDrawerTool.id === tool.id) {
                return 'bg-sky-50/90 dark:bg-sky-950/70 shadow-[inset_4px_0_0_#0284c7] font-semibold';
              }
              if (tool['Stato'] === 'USATO') {
                return 'bg-slate-50/40 dark:bg-slate-950/20';
              }
              return '';
            }}
            renderRowTrailing={renderRowTrailing ? renderRowTrailing : (tool) => {
              const isSelectedInDrawer = isDrawerOpen && activeDrawerTool && tool && activeDrawerTool.id === tool.id;
              return normalizedSelectionMode === 'pick' ? (
                <Plus
                  size={16}
                  className="text-sky-600 dark:text-sky-400 group-hover:scale-110 transition-transform"
                />
              ) : (
                <ChevronRight
                  size={18}
                  className={`transition-colors ${
                    isSelectedInDrawer
                      ? 'text-sky-600 dark:text-sky-400'
                      : 'text-slate-400 group-hover:text-sky-600 dark:group-hover:text-sky-400'
                  }`}
                />
              );
            }}
            emptyIcon={AlertTriangle}
            emptyTitle={emptyTitle}
            emptyDescription={emptyDescription}
            bottomSpacerClassName=""
          />
        </div>

        {/* Footer Status Bar con conteggio utensili e slider densità */}
        <div className="px-4 md:px-6 py-2 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0 select-none">
          <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-sky-500" />
            <span className="font-bold text-slate-900 dark:text-white font-mono">
              {formatItalianNumber(rows.length)}
            </span>
            <span>utensili a catalogo</span>
          </div>
          <div className="flex items-center gap-3 ml-auto">
            {isDrawerOpen && activeDrawerTool && (
              <div className="hidden sm:flex items-center gap-2 text-slate-600 dark:text-slate-300 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                <span className="text-xs font-semibold">1 riga selezionata</span>
              </div>
            )}
            <TableDensitySlider />
          </div>
        </div>
      </div>
    </motion.div>
  );
});

export default ToolsGrid;
