import React, { useRef, useEffect, memo } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { flexRender } from '@tanstack/react-table';
import { AlertTriangle } from 'lucide-react';
import SortIcon from './SortIcon';
import { ROW_DENSITY_CONFIG, TEXT_SCALE_CONFIG, resolveEffectiveProfile, useUiPreferencesStore } from '../../../store/useUiPreferencesStore';

const DENSITY_ORDER = ['ultra', 'compact', 'standard', 'comfortable'];

function DensityStepIcon({ variant }) {
  if (variant === 'dense') {
    return (
      <svg width="14" height="14" viewBox="0 0 18 18" fill="none" aria-hidden="true">
        <line x1="2" y1="3" x2="16" y2="3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="2" y1="7" x2="16" y2="7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="2" y1="11" x2="16" y2="11" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="2" y1="15" x2="16" y2="15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width="14" height="14" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <rect x="2" y="2.5" width="14" height="5" rx="1.5" fill="currentColor" />
      <rect x="2" y="10.5" width="14" height="5" rx="1.5" fill="currentColor" opacity="0.65" />
    </svg>
  );
}

export function TableDensitySlider({ className = "" }) {
  const uiPrefs = useUiPreferencesStore();
  const effectiveProfile = resolveEffectiveProfile(uiPrefs);
  const currentIdx = Math.max(0, DENSITY_ORDER.indexOf(effectiveProfile.rowDensity));
  const densitySpec = ROW_DENSITY_CONFIG[effectiveProfile.rowDensity] || ROW_DENSITY_CONFIG.compact;

  const setByIndex = (idx) => {
    const clamped = Math.min(DENSITY_ORDER.length - 1, Math.max(0, idx));
    uiPrefs.setRowDensity(DENSITY_ORDER[clamped]);
  };

  return (
    <div
      className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-950/60 ${className}`}
      title={`Densità righe: ${densitySpec.label} (${densitySpec.shortLabel})`}
    >
      <button
        type="button"
        onClick={() => setByIndex(currentIdx - 1)}
        disabled={currentIdx === 0}
        aria-label="Riduci altezza righe"
        title="Più righe (Ultra)"
        className="text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-default"
      >
        <DensityStepIcon variant="dense" />
      </button>

      <input
        type="range"
        min={0}
        max={DENSITY_ORDER.length - 1}
        step={1}
        value={currentIdx}
        onChange={(e) => setByIndex(Number(e.target.value))}
        aria-label="Densità righe tabella"
        className="w-20 sm:w-24 h-1.5 accent-sky-500 cursor-pointer"
      />

      <button
        type="button"
        onClick={() => setByIndex(currentIdx + 1)}
        disabled={currentIdx === DENSITY_ORDER.length - 1}
        aria-label="Aumenta altezza righe"
        title="Righe più ampie (Comoda)"
        className="text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-default"
      >
        <DensityStepIcon variant="spacious" />
      </button>

      <span className="hidden sm:inline text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 min-w-[82px] text-right">
        {densitySpec.label} · {densitySpec.shortLabel}
      </span>
    </div>
  );
}

export const VirtualizedTable = memo(({
  table,
  density,
  selectionMode = 'none',
  estimateRowSize,
  overscan = 6,
  onRowClick,
  getRowClassName,
  renderRowTrailing,
  headerTrailing,
  emptyIcon,
  emptyTitle = "Nessun dato trovato",
  emptyDescription,
  emptyAction,
  className = "",
  bottomSpacerClassName = "h-20 md:h-10",
  parentRef: externalParentRef,
  showDividers = false,
}) => {
  const EmptyIcon = emptyIcon || AlertTriangle;
  const defaultParentRef = useRef(null);
  const parentRef = externalParentRef || defaultParentRef;

  const uiPrefs = useUiPreferencesStore();
  const effectiveProfile = resolveEffectiveProfile(uiPrefs);
  const effectiveDensity = density || effectiveProfile.rowDensity;
  const densitySpec = ROW_DENSITY_CONFIG[effectiveDensity] || ROW_DENSITY_CONFIG.compact;
  const tableScaleFactor = TEXT_SCALE_CONFIG[effectiveProfile.tableScale]?.factor ?? 1;

  const { rows } = table.getRowModel();
  const baseRowSize = estimateRowSize || densitySpec.height;
  const calculatedRowSize = tableScaleFactor > 1
    ? Math.round(baseRowSize * tableScaleFactor)
    : baseRowSize;

  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => calculatedRowSize,
    overscan,
  });

  useEffect(() => {
    rowVirtualizer.measure();
  }, [rowVirtualizer, calculatedRowSize, tableScaleFactor, effectiveDensity]);

  return (
    <div
      ref={parentRef}
      data-density={effectiveDensity}
      data-selection-mode={selectionMode}
      className={`overflow-y-auto custom-scrollbar overflow-x-hidden flex-1 min-h-0 relative w-full flex flex-col ${className}`}
    >
      {/* Sticky Header */}
      {rows.length > 0 && (
        <div className="sticky top-0 z-50 border-b border-slate-200 dark:border-slate-800 bg-slate-100/95 dark:bg-slate-800/95 backdrop-blur-xs flex w-full shrink-0 shadow-xs">
          {table.getHeaderGroups().map((headerGroup) => (
            <div
              key={headerGroup.id}
              className="flex flex-1 w-full text-slate-700 dark:text-slate-300 font-bold uppercase tracking-wide table-header-scaled select-none items-stretch"
            >
              {headerGroup.headers.map((header) => {
                const meta = header.column.columnDef.meta;
                const isFlex =
                  meta?.isFlex ??
                  header.column.columnDef.size === 0;
                const colSize = Math.round(header.getSize() * tableScaleFactor);
                const canSort = header.column.getCanSort();
                const customSortIcon = meta?.customSortIcon;
                const minWidth = meta?.minWidth 
                  ? `${Math.round(meta.minWidth * tableScaleFactor)}px` 
                  : (isFlex ? `${Math.round(120 * tableScaleFactor)}px` : `${colSize}px`);
                const flexStyle = meta?.flex || (isFlex ? '1 1 0%' : undefined);
                const maxWidth = meta?.maxWidth 
                  ? `${Math.round(meta.maxWidth * tableScaleFactor)}px` 
                  : (isFlex ? undefined : `${colSize}px`);
                const width = isFlex ? undefined : `${colSize}px`;
                const isCentered = meta?.className?.includes('justify-center');
                const renderedHeader = flexRender(header.column.columnDef.header, header.getContext());

                return (
                  <div
                    key={header.id}
                    className={`flex items-center ${densitySpec.headerPy} transition-colors group relative overflow-hidden self-stretch ${
                      canSort ? 'cursor-pointer hover:text-slate-950 dark:hover:text-white' : ''
                    } ${header.column.getIsSorted() ? 'text-sky-700 dark:text-sky-300' : ''} ${meta?.className || ''} ${
                      isFlex ? 'min-w-0' : 'flex-shrink-0'
                    } ${
                      showDividers ? (renderRowTrailing ? 'border-r border-slate-200 dark:border-slate-700/60' : 'border-r border-slate-200 dark:border-slate-700/60 last:border-r-0') : ''
                    }`}
                    style={{
                      flex: flexStyle,
                      width: width,
                      maxWidth: maxWidth,
                      minWidth: minWidth,
                    }}
                    onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                  >
                    <div className={`w-full flex items-center min-w-0 gap-1.5 ${meta?.headerPadding ?? 'px-2.5 sm:px-3'} ${isCentered ? 'justify-center mx-auto' : ''}`}>
                      {typeof renderedHeader === 'string' ? (
                        <span className="truncate whitespace-nowrap" title={meta?.title || renderedHeader}>
                          {renderedHeader}
                        </span>
                      ) : (
                        renderedHeader
                      )}
                      {canSort && !customSortIcon && (
                        <div className="flex items-center shrink-0">
                          <SortIcon column={header.column} size={12} />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              {/* Spacer per allineare l'header con l'icona/elemento trailing delle righe */}
              {renderRowTrailing ? (
                <div className="w-6 flex-shrink-0 mx-2 md:mx-3" />
              ) : headerTrailing ? (
                headerTrailing
              ) : null}
            </div>
          ))}
        </div>
      )}

      {/* Virtualized Body */}
      <div
        className="w-full shrink-0"
        style={{
          height: `${rowVirtualizer.getTotalSize()}px`,
          position: 'relative',
        }}
      >
        {rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-4 text-center dark:text-slate-400 text-slate-600 absolute w-full top-0 left-0">
            <EmptyIcon size={36} className="mb-3 text-slate-500 opacity-60" />
            <p className="app-overline mb-1">{emptyTitle}</p>
            {emptyDescription && (
              <p className="app-body text-slate-500 dark:text-slate-400 max-w-sm mb-4">{emptyDescription}</p>
            )}
            {emptyAction && <div className="mt-2">{emptyAction}</div>}
          </div>
        ) : (
          rowVirtualizer.getVirtualItems().map((virtualRow) => {
            const row = rows[virtualRow.index];
            const isSelected = row.getIsSelected ? row.getIsSelected() : false;
            const customClassName = getRowClassName ? getRowClassName(row.original, row) : '';

            return (
              <div
                key={row.id}
                data-index={virtualRow.index}
                ref={rowVirtualizer.measureElement}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  transform: `translateY(${virtualRow.start}px)`,
                }}
                className="w-full relative hover:z-20"
              >
                <div
                  onClick={() => onRowClick && onRowClick(row.original, row)}
                  // Riga aperta col mouse: il focus che le resta (o che il drawer le
                  // restituisce) alla chiusura con Esc non deve mostrare l'anello.
                  onPointerDown={(e) => { e.currentTarget.dataset.pointerFocus = 'true'; }}
                  onBlur={(e) => {
                    if (e.relatedTarget && !e.relatedTarget.closest('[role="dialog"]')) {
                      delete e.currentTarget.dataset.pointerFocus;
                    }
                  }}
                  onKeyDown={(e) => {
                    // Esc chiude il drawer rimasto aperto su questa riga: non è navigazione
                    if (e.key !== 'Escape') delete e.currentTarget.dataset.pointerFocus;
                    if (onRowClick && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      onRowClick(row.original, row);
                    }
                  }}
                  role={onRowClick ? "button" : undefined}
                  tabIndex={onRowClick ? 0 : undefined}
                  aria-selected={selectionMode !== 'none' ? Boolean(isSelected) : undefined}
                  className={`flex items-stretch w-full border-b border-slate-100 dark:border-slate-800/60 group select-none table-row-scaled text-slate-700 dark:text-slate-300 ${
                    onRowClick ? 'cursor-pointer' : ''
                  } data-[pointer-focus=true]:outline-none transition-colors duration-100 hover:bg-sky-50/70 dark:hover:bg-sky-950/40 ${
                    isSelected ? 'bg-sky-50 dark:bg-sky-950/40 shadow-[inset_3px_0_0_#0284c7]' : ''
                  } ${customClassName}`}
                >
                  {row.getVisibleCells().map((cell) => {
                    const meta = cell.column.columnDef.meta;
                    const isFlex =
                      meta?.isFlex ??
                      cell.column.columnDef.size === 0;
                    const colSize = Math.round(cell.column.getSize() * tableScaleFactor);
                    const minWidth = meta?.minWidth 
                      ? `${Math.round(meta.minWidth * tableScaleFactor)}px` 
                      : (isFlex ? `${Math.round(120 * tableScaleFactor)}px` : `${colSize}px`);
                    const flexStyle = meta?.flex || (isFlex ? '1 1 0%' : undefined);
                    const maxWidth = meta?.maxWidth 
                      ? `${Math.round(meta.maxWidth * tableScaleFactor)}px` 
                      : (isFlex ? undefined : `${colSize}px`);
                    const width = isFlex ? undefined : `${colSize}px`;

                    return (
                      <div
                        key={cell.id}
                        className={`flex items-center ${densitySpec.cellPy} overflow-hidden self-stretch ${
                          meta?.className || ''
                        } ${isFlex ? 'min-w-0' : 'flex-shrink-0 justify-center'} ${
                          showDividers ? (renderRowTrailing ? 'border-r border-slate-200/50 dark:border-slate-800/60 group-hover:border-sky-100 dark:group-hover:border-sky-900/40' : 'border-r border-slate-200/50 dark:border-slate-800/60 group-hover:border-sky-100 dark:group-hover:border-sky-900/40 last:border-r-0') : ''
                        }`}
                        style={{
                          flex: flexStyle,
                          width: width,
                          maxWidth: maxWidth,
                          minWidth: minWidth,
                        }}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </div>
                    );
                  })}
                  {renderRowTrailing && (
                    <div className="w-6 flex-shrink-0 flex items-center justify-center mx-2 md:mx-3 self-center">
                      {renderRowTrailing(row.original, row)}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {bottomSpacerClassName && (
        <div className={`${bottomSpacerClassName} shrink-0 w-full pointer-events-none`} />
      )}
    </div>
  );
});

export default VirtualizedTable;
