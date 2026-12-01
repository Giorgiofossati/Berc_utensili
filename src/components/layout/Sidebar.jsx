import React, { useMemo, useEffect, useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Database, History, Users, 
  LogOut, ArrowDown, ArrowUp,
  Sun, Moon, X, HelpCircle, ClipboardList, Settings,
  FolderKanban, Factory, Recycle, Plus,
  Inbox, Cpu, LayoutDashboard, TrendingUp, BarChart3, ScanBarcode, Send,
  Pin, PinOff, ChevronsUpDown, LayoutGrid, List,
  SlidersHorizontal, ChevronRight, ChevronLeft, RefreshCw, Link2, Unlink2, Sparkles, Type,
  Table2, AppWindow, Info, RotateCcw, Bell
} from 'lucide-react';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { AnnouncementsMiniPanel } from '@/components/common/AnnouncementsBell';
import { useTheme } from '../../lib/ThemeContext';
import { useAuthStore } from '../../store/useAuthStore';
import { useFilterStore } from '../../store/useFilterStore';
import {
  DISPLAY_PRESETS,
  TEXT_SCALE_CONFIG,
  resolveEffectiveProfile,
  useUiPreferencesStore,
} from '../../store/useUiPreferencesStore';
import { useMovementStore } from '../../store/useMovementStore';
import { useMultiMovementStore } from '../../store/useMultiMovementStore';
import { useNavigationStore } from '../../store/useNavigationStore';
import { useTutorialStore } from '../../store/useTutorialStore';
import { useRichiesteStore } from '../../store/useRichiesteStore';
import { lifecycleUiEnabled } from '../../lib/lifecycleApi';
import { useProduzioneStore } from '../../store/useProduzioneStore';
import { usePwaStore } from '../../store/usePwaStore';
import { useAnnouncementsStore } from '../../store/useAnnouncementsStore';

const NavItem = ({ 
  icon, 
  label, 
  onClick, 
  className = "", 
  isActive = false, 
  badge = null, 
  disabled = false, 
  isCollapsed = false,
  dataTour = undefined
}) => {
  return (
    <button 
      type="button"
      data-tour={dataTour}
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      aria-label={label}
      title={isCollapsed ? label : undefined}
      className={`w-full h-10 rounded-xl flex items-center transition-colors duration-100 group relative cursor-pointer select-none overflow-hidden
        ${isCollapsed ? 'px-0 justify-center' : 'px-2.5 gap-3'}
        ${isActive 
          ? 'bg-sky-50 dark:bg-sky-950/50 border border-sky-200/80 dark:border-sky-800 text-sky-700 dark:text-sky-300 shadow-xs' 
          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'}
        ${disabled ? 'opacity-40 cursor-not-allowed pointer-events-none' : ''}
        ${className}
      `}
    >
      <div className={`w-8 h-8 flex items-center justify-center shrink-0 transition-colors
        ${isActive 
          ? 'text-sky-600 dark:text-sky-400' 
          : 'text-slate-500 dark:text-slate-400 group-hover:text-slate-800 dark:group-hover:text-slate-200'}
      `}>
        {icon}
      </div>

      <span className={`text-xs font-semibold tracking-wide truncate transition-all duration-[350ms] ease-out text-left whitespace-nowrap ${
        isCollapsed 
          ? 'opacity-0 max-w-0 -translate-x-2 pointer-events-none' 
          : 'opacity-100 max-w-[240px] translate-x-0'
      }`}>
        {label}
      </span>

      {badge !== null && badge !== undefined && (
        <span className={`bg-sky-600 text-white text-[11px] font-bold rounded-full shadow-xs transition-all duration-200 ${
          isCollapsed 
            ? 'absolute top-1.5 right-2 px-1 py-0.2 min-w-[16px] text-center text-[11px]' 
            : 'ml-auto px-1.5 py-0.2'
        }`}>
          {typeof badge === 'number' && badge > 99 ? '99+' : badge}
        </span>
      )}
    </button>
  );
};

const PRESET_ORDER = ['auto', 'dense', 'balanced', 'readable'];
const SCALE_ORDER = ['sm', 'md', 'lg', 'xl'];

function PresetIcon({ id }) {
  if (id === 'auto') {
    return <Sparkles size={17} strokeWidth={2} />;
  }
  if (id === 'dense') {
    return (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
        <rect x="2" y="2.5" width="14" height="2" rx="1" fill="currentColor" />
        <rect x="2" y="6" width="14" height="2" rx="1" fill="currentColor" />
        <rect x="2" y="9.5" width="14" height="2" rx="1" fill="currentColor" />
        <rect x="2" y="13" width="14" height="2" rx="1" fill="currentColor" />
      </svg>
    );
  }
  if (id === 'balanced') {
    return (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
        <rect x="2" y="3" width="6" height="5" rx="1.5" fill="currentColor" opacity="0.85" />
        <rect x="10" y="3.5" width="6" height="1.8" rx="0.9" fill="currentColor" />
        <rect x="10" y="6.5" width="4" height="1.5" rx="0.75" fill="currentColor" opacity="0.6" />
        <rect x="2" y="10.5" width="14" height="2" rx="1" fill="currentColor" />
        <rect x="2" y="14" width="10" height="1.8" rx="0.9" fill="currentColor" opacity="0.7" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <rect x="2" y="3" width="14" height="5" rx="1.5" fill="currentColor" opacity="0.9" />
      <rect x="2" y="10" width="14" height="5" rx="1.5" fill="currentColor" opacity="0.5" />
    </svg>
  );
}

function TextScaleIcon({ id }) {
  const sizeMap = { sm: 10, md: 12.5, lg: 15, xl: 17.5 };
  const fontSize = sizeMap[id] || 12.5;
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <text
        x="9"
        y="9.5"
        textAnchor="middle"
        dominantBaseline="central"
        fill="currentColor"
        fontSize={fontSize}
        fontWeight="800"
        fontFamily="var(--font-geist), sans-serif"
      >
        Aa
      </text>
    </svg>
  );
}

function InfoHint({ text }) {
  const [open, setOpen] = useState(false);
  return (
    <span
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        onBlur={() => setOpen(false)}
        aria-label={text}
        className="w-4 h-4 rounded-full inline-flex items-center justify-center text-slate-400 hover:text-sky-500 transition-colors cursor-pointer"
      >
        <Info size={12} />
      </button>
      {open && (
        <span
          role="tooltip"
          className="absolute left-1/2 -translate-x-1/2 bottom-full mb-1.5 w-52 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-950 text-xs font-normal normal-case tracking-normal text-slate-600 dark:text-slate-300 shadow-xl z-[var(--z-toast)] pointer-events-none leading-snug"
        >
          {text}
        </span>
      )}
    </span>
  );
}

function AppearanceControls({ uiPrefs, effectiveUi, tableScaleSpec }) {
  const activePreset = DISPLAY_PRESETS[uiPrefs.preset] || DISPLAY_PRESETS.auto;
  const appScaleSpec = TEXT_SCALE_CONFIG[effectiveUi.appScale] || TEXT_SCALE_CONFIG.md;

  return (
    <div className="flex flex-col gap-3">
      {/* Profilo Visivo (solo icone + quote compatta) */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="app-overline text-slate-400 inline-flex items-center gap-1">
            <span>Profilo Visivo</span>
            <InfoHint text="Imposta automaticamente densità righe e testo per lo schermo o scegli un profilo predefinito." />
          </span>
          <span className="text-xs text-slate-400 truncate max-w-[120px]" title={activePreset.description}>
            {activePreset.label}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {PRESET_ORDER.map((presetId) => {
            const p = DISPLAY_PRESETS[presetId];
            const active = uiPrefs.preset === presetId;
            const desc = presetId === 'auto' ? (uiPrefs.smartProfile?.reason || p.description) : p.description;
            return (
              <button
                key={presetId}
                type="button"
                onClick={() => uiPrefs.setPreset(presetId)}
                title={`${p.label} — ${desc}`}
                aria-label={`${p.label}: ${desc}`}
                className={`min-h-[40px] rounded-xl border transition-all cursor-pointer flex items-center justify-center ${
                  active
                    ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-400 shadow-xs'
                    : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <PresetIcon id={presetId} />
              </button>
            );
          })}
        </div>
      </div>

      {/* Scala Testo (icone Aa scalate + icona Link/Unlink) */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="app-overline text-slate-400 inline-flex items-center gap-1">
            <Type size={11} />
            <span>Scala Testo</span>
            <InfoHint text="Regola la grandezza dei testi in tutta l'app oppure separa Tabella e Resto App." />
          </span>
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-mono text-slate-400">
              {uiPrefs.linkTextScale
                ? tableScaleSpec.pct
                : `${tableScaleSpec.pct}/${appScaleSpec.pct}`}
            </span>
            <button
              type="button"
              onClick={() => uiPrefs.setLinkTextScale(!uiPrefs.linkTextScale)}
              title={uiPrefs.linkTextScale ? 'Proporzione collegata (clicca per separare Tabella e App)' : 'Scala separata (clicca per ricollegare)'}
              aria-label={uiPrefs.linkTextScale ? 'Scollega scala testo' : 'Collega scala testo'}
              className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                uiPrefs.linkTextScale
                  ? 'border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400'
                  : 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400'
              }`}
            >
              {uiPrefs.linkTextScale ? <Link2 size={13} /> : <Unlink2 size={13} />}
            </button>
          </div>
        </div>

        {uiPrefs.linkTextScale ? (
          <div className="grid grid-cols-4 gap-1.5">
            {SCALE_ORDER.map((sId) => {
              const s = TEXT_SCALE_CONFIG[sId];
              const active = effectiveUi.tableScale === sId;
              return (
                <button
                  key={sId}
                  type="button"
                  onClick={() => uiPrefs.setAppScale(sId)}
                  title={`Testo ${s.label} (${s.pct})`}
                  aria-label={`Testo ${s.label} (${s.pct})`}
                  className={`min-h-[40px] rounded-xl border transition-all cursor-pointer flex items-center justify-center ${
                    active
                      ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-400 shadow-xs'
                      : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <TextScaleIcon id={sId} />
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
              <span
                className="w-7 h-9 rounded-lg bg-slate-100 dark:bg-slate-800/70 flex items-center justify-center text-slate-500 shrink-0"
                title="Dimensione testo Tabella"
              >
                <Table2 size={14} />
              </span>
              <div className="grid grid-cols-4 gap-1 flex-1">
                {SCALE_ORDER.map((sId) => {
                  const s = TEXT_SCALE_CONFIG[sId];
                  const active = effectiveUi.tableScale === sId;
                  return (
                    <button
                      key={sId}
                      type="button"
                      onClick={() => uiPrefs.setTableScale(sId)}
                      title={`Tabella: ${s.label} (${s.pct})`}
                      aria-label={`Testo tabella ${s.label}`}
                      className={`min-h-[36px] rounded-lg border transition-all cursor-pointer flex items-center justify-center ${
                        active
                          ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-400'
                          : 'border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      <TextScaleIcon id={sId} />
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className="w-7 h-9 rounded-lg bg-slate-100 dark:bg-slate-800/70 flex items-center justify-center text-slate-500 shrink-0"
                title="Dimensione testo Resto App"
              >
                <AppWindow size={14} />
              </span>
              <div className="grid grid-cols-4 gap-1 flex-1">
                {SCALE_ORDER.map((sId) => {
                  const s = TEXT_SCALE_CONFIG[sId];
                  const active = effectiveUi.appScale === sId;
                  return (
                    <button
                      key={sId}
                      type="button"
                      onClick={() => uiPrefs.setAppScale(sId)}
                      title={`App: ${s.label} (${s.pct})`}
                      aria-label={`Testo app ${s.label}`}
                      className={`min-h-[36px] rounded-lg border transition-all cursor-pointer flex items-center justify-center ${
                        active
                          ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-400'
                          : 'border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      <TextScaleIcon id={sId} />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const SidebarContent = ({ 
  isMobile,
  setView, 
  fetchHistory, 
  setShowAddModal, 
  onClose, 
  view, 
  isCollapsed = false, 
  isPinned = false,
  togglePin,
  isUserMenuOpen = false,
  setIsUserMenuOpen
}) => {
  const { isDarkMode, toggleTheme } = useTheme();
  const currentUser = useAuthStore(state => state.currentUser);
  const logout = useAuthStore(state => state.logout);
  const viewMode = useFilterStore(state => state.viewMode);
  const setViewMode = useFilterStore(state => state.setViewMode);
  const setOpType = useMovementStore(state => state.setOpType);
  const startTutorial = useTutorialStore(state => state.startTutorial);
  const multiMovementCount = useMultiMovementStore(state => state.items.length);
  const pezziCestello = useProduzioneStore(state => state.riaffilature.cestello.reduce((a, c) => a + c.quantita, 0));
  const needRefresh = usePwaStore(state => state.needRefresh);
  const isUpdating = usePwaStore(state => state.isUpdating);
  const isCheckingUpdate = usePwaStore(state => state.isCheckingUpdate);
  const lastCheckMessage = usePwaStore(state => state.lastCheckMessage);
  const updateApp = usePwaStore(state => state.updateApp);
  const checkForUpdate = usePwaStore(state => state.checkForUpdate);

  const uiPrefs = useUiPreferencesStore();
  const effectiveUi = resolveEffectiveProfile(uiPrefs);
  const tableScaleSpec = TEXT_SCALE_CONFIG[effectiveUi.tableScale] || TEXT_SCALE_CONFIG.md;

  const [showAppearancePanel, setShowAppearancePanel] = useState(false);
  const [showAnnouncementsPanel, setShowAnnouncementsPanel] = useState(false);

  const announcements = useAnnouncementsStore(state => state.announcements);
  const announcementReadIds = useAnnouncementsStore(state => state.readIds);

  const { unreadAnnouncementsCount, hasUrgentAnnouncement } = useMemo(() => {
    const readSet = new Set(announcementReadIds);
    const unread = (announcements || []).filter((a) => !readSet.has(a.id));
    return {
      unreadAnnouncementsCount: unread.length,
      hasUrgentAnnouncement: unread.some((a) => a.priority === 'urgent' || a.priority === 'important'),
    };
  }, [announcements, announcementReadIds]);

  const handleUserMenuOpenChange = useCallback((open) => {
    if (setIsUserMenuOpen) setIsUserMenuOpen(open);
    if (!open) {
      setShowAppearancePanel(false);
      setShowAnnouncementsPanel(false);
    }
  }, [setIsUserMenuOpen]);

  const ruolo = currentUser?.ruolo || 'Operatore';
  const isOperatore = ruolo === 'Operatore';
  const isAdmin = ruolo === 'Admin';
  const isManager = ruolo === 'Manager';

  const richieste = useRichiesteStore(state => state.richieste);
  const fetchRichieste = useRichiesteStore(state => state.fetchRichieste);

  useEffect(() => {
    fetchRichieste();
  }, [fetchRichieste]);

  const pendingRichiesteCount = useMemo(
    () => richieste.filter(r => r.stato === 'in_attesa').length,
    [richieste]
  );

  return (
    <div className="w-full h-full flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden select-none">
      {/* Header / Brand & Pin / Close Toggle */}
      <div className={`px-3 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 shrink-0 overflow-hidden ${
        isMobile 
          ? 'pt-[env(safe-area-inset-top,0px)] h-[calc(4rem+env(safe-area-inset-top,0px))]' 
          : 'h-16'
      }`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-700/80 flex items-center justify-center shrink-0 overflow-hidden shadow-xs p-1">
            <img src="/favicon.svg" alt="Bercella" className="w-full h-full object-contain" />
          </div>
          <div className={`flex flex-col min-w-0 transition-all duration-[350ms] ease-out whitespace-nowrap ${
            isCollapsed ? 'opacity-0 max-w-0 pointer-events-none -translate-x-2' : 'opacity-100 max-w-[160px] translate-x-0'
          }`}>
            <span className="app-overline text-slate-400 leading-none">
              Magazzino
            </span>
            <h1 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 leading-tight mt-0.5 truncate">
              Bercella CNC
            </h1>
          </div>
        </div>

        {/* Action button on right of header */}
        {isMobile && onClose ? (
          <button 
            type="button"
            onClick={onClose} 
            aria-label="Chiudi barra laterale"
            className="w-10 h-10 rounded-xl border border-slate-200/80 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 shrink-0 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        ) : togglePin ? (
          <button 
            type="button"
            onClick={togglePin}
            aria-label={isPinned ? "Sblocca menu (auto-collassa)" : "Blocca menu aperto"}
            title={isPinned ? "Sblocca menu (chiusura automatica all'allontanamento)" : "Blocca menu aperto (in affiancamento)"}
            className={`w-8 h-8 rounded-lg border transition-all duration-200 flex items-center justify-center shrink-0 cursor-pointer ${
              isCollapsed ? 'opacity-0 pointer-events-none w-0 p-0 border-0' : 'opacity-100'
            } ${
              isPinned
                ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-300 dark:border-sky-700 text-sky-600 dark:text-sky-400'
                : 'border-slate-200/80 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            }`}
          >
            {isPinned ? <PinOff size={15} /> : <Pin size={15} />}
          </button>
        ) : null}
      </div>

      {/* Quick Actions (Personalizzate per Ruolo) */}
      <div 
        data-tour="quick-actions"
        className={`p-2.5 border-b border-slate-100 dark:border-slate-800 flex flex-col gap-2 shrink-0 overflow-hidden ${
          isCollapsed ? 'items-center' : ''
        }`}
      >
        <span className={`app-overline text-slate-400 px-1 transition-all duration-200 whitespace-nowrap overflow-hidden ${
          isCollapsed ? 'opacity-0 h-0 my-0 py-0' : 'opacity-100 h-4'
        }`}>
          {isAdmin ? 'Operazioni Rapide' : isOperatore ? 'Richieste Rapide' : 'Panoramica'}
        </span>

        {/* 1. ADMIN QUICK ACTIONS */}
        {isAdmin && (
          <div className="flex flex-col gap-2 w-full">
            <button 
              type="button"
              onClick={() => { setOpType('carico'); setView('scanner'); if(onClose) onClose(); }} 
              title="Deposita utensile (Carico)"
              aria-label="Deposita"
              className={`w-full h-10 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl flex items-center transition-colors duration-100 active:scale-[0.98] group cursor-pointer overflow-hidden shadow-xs ${
                isCollapsed ? 'justify-center px-0' : 'px-3 gap-2.5'
              }`}
            >
              <ArrowDown size={18} className="shrink-0 group-hover:translate-y-0.5 transition-transform" />
              <span className={`tracking-widest font-extrabold text-xs transition-all duration-[350ms] ease-out whitespace-nowrap ${
                isCollapsed ? 'opacity-0 max-w-0 pointer-events-none' : 'opacity-100 max-w-[240px]'
              }`}>
                Deposita
              </span>
            </button>
            
            <button 
              type="button"
              onClick={() => { setOpType('scarico'); setView('scanner'); if(onClose) onClose(); }} 
              title="Preleva utensile (Scarico)"
              aria-label="Preleva"
              className={`w-full h-10 bg-rose-600 hover:bg-rose-500 text-white rounded-xl flex items-center transition-colors duration-100 active:scale-[0.98] group cursor-pointer overflow-hidden shadow-xs ${
                isCollapsed ? 'justify-center px-0' : 'px-3 gap-2.5'
              }`}
            >
              <ArrowUp size={18} className="shrink-0 group-hover:-translate-y-0.5 transition-transform" />
              <span className={`tracking-widest font-extrabold text-xs transition-all duration-[350ms] ease-out whitespace-nowrap ${
                isCollapsed ? 'opacity-0 max-w-0 pointer-events-none' : 'opacity-100 max-w-[240px]'
              }`}>
                Preleva
              </span>
            </button>

            <button 
              type="button"
              onClick={() => { setShowAddModal(true); if(onClose) onClose(); }} 
              title="Nuovo Utensile"
              aria-label="Nuovo Utensile"
              className={`w-full h-10 border border-sky-200 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/30 hover:bg-sky-50 dark:hover:bg-sky-900/40 text-sky-700 dark:text-sky-300 rounded-xl flex items-center transition-colors duration-100 cursor-pointer overflow-hidden ${
                isCollapsed ? 'justify-center px-0' : 'px-3 gap-2'
              }`}
            >
              <Plus size={18} className="shrink-0" />
              <span className={`tracking-wider font-bold text-xs transition-all duration-[350ms] ease-out whitespace-nowrap ${
                isCollapsed ? 'opacity-0 max-w-0 pointer-events-none' : 'opacity-100 max-w-[240px]'
              }`}>
                Nuovo Utensile
              </span>
            </button>
          </div>
        )}

        {/* 2. OPERATORE QUICK ACTIONS */}
        {isOperatore && (
          <div className="flex flex-col gap-2 w-full">
            <button 
              type="button"
              onClick={() => { setView('requests'); if(onClose) onClose(); }} 
              title="Invia Richiesta all'Amministratore"
              aria-label="Richiedi Utensile"
              className={`w-full h-10 bg-sky-600 hover:bg-sky-500 text-white rounded-xl flex items-center transition-colors duration-100 active:scale-[0.98] group cursor-pointer overflow-hidden shadow-xs ${
                isCollapsed ? 'justify-center px-0' : 'px-3 gap-2.5'
              }`}
            >
              <Send size={16} className="shrink-0 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              <span className={`tracking-wider font-extrabold text-xs transition-all duration-[350ms] ease-out whitespace-nowrap ${
                isCollapsed ? 'opacity-0 max-w-0 pointer-events-none' : 'opacity-100 max-w-[240px]'
              }`}>
                Richiedi Utensile
              </span>
            </button>

            <button 
              type="button"
              onClick={() => { setView('multimovement'); if(onClose) onClose(); }} 
              title="Compila Distinta Multipla"
              aria-label="Distinta Multipla"
              className={`w-full h-9 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl flex items-center transition-colors duration-100 cursor-pointer overflow-hidden ${
                isCollapsed ? 'justify-center px-0' : 'px-3 gap-2'
              }`}
            >
              <ClipboardList size={16} className="shrink-0" />
              <span className={`font-semibold text-xs transition-all duration-[350ms] ease-out whitespace-nowrap ${
                isCollapsed ? 'opacity-0 max-w-0 pointer-events-none' : 'opacity-100 max-w-[240px]'
              }`}>
                Distinta Multipla
              </span>
            </button>
          </div>
        )}

        {/* 3. MANAGER QUICK ACTIONS */}
        {isManager && (
          <div className="flex flex-col gap-2 w-full">
            <button 
              type="button"
              onClick={() => { setView('manager_dashboard'); if(onClose) onClose(); }} 
              title="Dashboard Direzionale"
              aria-label="Dashboard Direzionale"
              className={`w-full h-10 bg-sky-600 hover:bg-sky-500 text-white rounded-xl flex items-center transition-colors duration-100 active:scale-[0.98] cursor-pointer overflow-hidden shadow-xs ${
                isCollapsed ? 'justify-center px-0' : 'px-3 gap-2.5'
              }`}
            >
              <LayoutDashboard size={16} className="shrink-0" />
              <span className={`tracking-wider font-extrabold text-xs transition-all duration-[350ms] ease-out whitespace-nowrap ${
                isCollapsed ? 'opacity-0 max-w-0 pointer-events-none' : 'opacity-100 max-w-[240px]'
              }`}>
                Panoramica KPI
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Navigation Menu (Preset Specifici per Ruolo) */}
      <div className="flex-1 overflow-y-auto custom-scrollbar px-2 py-3 flex flex-col gap-1 overflow-x-hidden">
        <span className={`app-overline text-slate-400 px-2 transition-all duration-200 whitespace-nowrap overflow-hidden ${
          isCollapsed ? 'opacity-0 h-0 my-0 py-0' : 'opacity-100 h-4 mb-1'
        }`}>
          Menu Navigazione
        </span>

        <div className="flex flex-col gap-1 w-full">
          {/* ============================================================== */}
          {/* MENU OPERATORE                                                 */}
          {/* ============================================================== */}
          {isOperatore && (
            <>
              <NavItem 
                icon={<Database size={18} />} 
                label="Inventario" 
                dataTour="inventory-nav"
                onClick={() => { setView('home'); if(onClose) onClose(); }} 
                isActive={view === 'home'}
                isCollapsed={isCollapsed}
              />

              <NavItem 
                icon={<Send size={18} />} 
                label="Richiesta Deposito/Prelievo" 
                dataTour="requests-nav"
                onClick={() => { setView('requests'); if(onClose) onClose(); }} 
                isActive={view === 'requests'}
                isCollapsed={isCollapsed}
              />

              <NavItem 
                icon={<ClipboardList size={18} />} 
                label="Movimento Multiplo" 
                dataTour="multimovement-nav"
                badge={multiMovementCount > 99 ? '99+' : (multiMovementCount > 0 ? multiMovementCount : null)}
                onClick={() => { setView('multimovement'); if(onClose) onClose(); }} 
                isActive={view === 'multimovement'}
                isCollapsed={isCollapsed}
              />

              {lifecycleUiEnabled && (
                <NavItem 
                  icon={<Factory size={18} />} 
                  label="In produzione" 
                  dataTour="produzione-nav"
                  onClick={() => { setView('produzione'); if(onClose) onClose(); }} 
                  isActive={view === 'produzione'}
                  isCollapsed={isCollapsed}
                />
              )}

              <NavItem 
                icon={<History size={18} />} 
                label="Storico movimenti" 
                dataTour="history-nav"
                onClick={() => { setView('history'); fetchHistory(); if(onClose) onClose(); }} 
                isActive={view === 'history'}
                isCollapsed={isCollapsed}
              />

              <NavItem 
                icon={<HelpCircle size={18} />} 
                label="Guida" 
                dataTour="help-nav"
                onClick={() => { 
                  startTutorial(); 
                  if(onClose) onClose(); 
                }} 
                isCollapsed={isCollapsed}
              />
            </>
          )}

          {/* ============================================================== */}
          {/* MENU AMMINISTRATORI                                            */}
          {/* ============================================================== */}
          {isAdmin && (
            <>
              <NavItem 
                icon={<Inbox size={18} />} 
                label="Richieste" 
                dataTour="requests-nav"
                badge={pendingRichiesteCount > 0 ? pendingRichiesteCount : null}
                onClick={() => { setView('admin_requests'); if(onClose) onClose(); }} 
                isActive={view === 'admin_requests' || view === 'requests'}
                isCollapsed={isCollapsed}
              />

              <NavItem 
                icon={<Database size={18} />} 
                label="Inventario" 
                dataTour="inventory-nav"
                onClick={() => { setView('home'); if(onClose) onClose(); }} 
                isActive={view === 'home'}
                isCollapsed={isCollapsed}
              />

              <NavItem 
                icon={<ScanBarcode size={18} />} 
                label="Deposita / Preleva" 
                dataTour="scanner-nav"
                onClick={() => { setView('scanner'); if(onClose) onClose(); }} 
                isActive={view === 'scanner'}
                isCollapsed={isCollapsed}
              />

              <NavItem 
                icon={<FolderKanban size={18} />} 
                label="Gestione Lavorazioni" 
                dataTour="commesse-nav"
                onClick={() => { setView('commesse'); if(onClose) onClose(); }} 
                isActive={view === 'commesse'}
                isCollapsed={isCollapsed}
              />

              <NavItem 
                icon={<Users size={18} />} 
                label="Gestione Operatori" 
                dataTour="operators-nav"
                onClick={() => { setView('operators'); if(onClose) onClose(); }} 
                isActive={view === 'operators'}
                isCollapsed={isCollapsed}
              />

              <NavItem 
                icon={<Cpu size={18} />} 
                label="Gestione Macchine" 
                dataTour="machines-nav"
                onClick={() => { setView('machines'); if(onClose) onClose(); }} 
                isActive={view === 'machines'}
                isCollapsed={isCollapsed}
              />

              <NavItem 
                icon={<ClipboardList size={18} />} 
                label="Movimento Multiplo" 
                dataTour="multimovement-nav"
                badge={multiMovementCount > 99 ? '99+' : (multiMovementCount > 0 ? multiMovementCount : null)}
                onClick={() => { setView('multimovement'); if(onClose) onClose(); }} 
                isActive={view === 'multimovement'}
                isCollapsed={isCollapsed}
              />

              {lifecycleUiEnabled && (
                <NavItem 
                  icon={<Factory size={18} />} 
                  label="In produzione" 
                  dataTour="produzione-nav"
                  onClick={() => { setView('produzione'); if(onClose) onClose(); }} 
                  isActive={view === 'produzione'}
                  isCollapsed={isCollapsed}
                />
              )}

              {lifecycleUiEnabled && (
                <NavItem 
                  icon={<Recycle size={18} />} 
                  label="Riaffilature" 
                  dataTour="riaffilature-nav"
                  badge={pezziCestello > 0 ? pezziCestello : null}
                  onClick={() => { setView('riaffilature'); if(onClose) onClose(); }} 
                  isActive={view === 'riaffilature'}
                  isCollapsed={isCollapsed}
                />
              )}

              <NavItem 
                icon={<History size={18} />} 
                label="Storico movimenti" 
                dataTour="history-nav"
                onClick={() => { setView('history'); fetchHistory(); if(onClose) onClose(); }} 
                isActive={view === 'history'}
                isCollapsed={isCollapsed}
              />

              <NavItem 
                icon={<HelpCircle size={18} />} 
                label="Guida" 
                dataTour="help-nav"
                onClick={() => { 
                  startTutorial(); 
                  if(onClose) onClose(); 
                }} 
                isCollapsed={isCollapsed}
              />
            </>
          )}

          {/* ============================================================== */}
          {/* MENU MANAGER                                                   */}
          {/* ============================================================== */}
          {isManager && (
            <>
              <NavItem 
                icon={<LayoutDashboard size={18} />} 
                label="Dashboard" 
                dataTour="dashboard-nav"
                onClick={() => { setView('manager_dashboard'); if(onClose) onClose(); }} 
                isActive={view === 'manager_dashboard'}
                isCollapsed={isCollapsed}
              />

              <NavItem 
                icon={<TrendingUp size={18} />} 
                label="Analisi Economica / Costi" 
                dataTour="costs-nav"
                onClick={() => { setView('manager_costs'); if(onClose) onClose(); }} 
                isActive={view === 'manager_costs'}
                isCollapsed={isCollapsed}
              />

              <NavItem 
                icon={<BarChart3 size={18} />} 
                label="Analisi per commessa" 
                dataTour="commesse-analysis-nav"
                onClick={() => { setView('manager_commesse'); if(onClose) onClose(); }} 
                isActive={view === 'manager_commesse'}
                isCollapsed={isCollapsed}
              />

              <NavItem 
                icon={<Database size={18} />} 
                label="Inventario" 
                dataTour="inventory-nav"
                onClick={() => { setView('home'); if(onClose) onClose(); }} 
                isActive={view === 'home'}
                isCollapsed={isCollapsed}
              />

              <NavItem 
                icon={<FolderKanban size={18} />} 
                label="Lavorazioni" 
                dataTour="commesse-nav"
                onClick={() => { setView('commesse'); if(onClose) onClose(); }} 
                isActive={view === 'commesse'}
                isCollapsed={isCollapsed}
              />

              <NavItem 
                icon={<History size={18} />} 
                label="Storico movimenti" 
                dataTour="history-nav"
                onClick={() => { setView('history'); fetchHistory(); if(onClose) onClose(); }} 
                isActive={view === 'history'}
                isCollapsed={isCollapsed}
              />

              <NavItem 
                icon={<HelpCircle size={18} />} 
                label="Guida" 
                dataTour="help-nav"
                onClick={() => { 
                  startTutorial(); 
                  if(onClose) onClose(); 
                }} 
                isCollapsed={isCollapsed}
              />
            </>
          )}
        </div>
      </div>

      {/* Footer / User Profile Popover */}
      <div 
        data-tour="user-profile"
        className={`p-2.5 border-t border-slate-100 dark:border-slate-800 shrink-0 flex flex-col bg-slate-50/50 dark:bg-slate-900/50 overflow-hidden ${
          isMobile ? 'pb-[max(0.625rem,env(safe-area-inset-bottom,0px))]' : ''
        }`}
      >
        <Popover open={isUserMenuOpen} onOpenChange={handleUserMenuOpenChange}>
          <PopoverTrigger
            type="button"
            className={`w-full min-h-[44px] flex items-center rounded-xl transition-all duration-200 cursor-pointer group/user ${
              isCollapsed
                ? 'justify-center p-1 hover:bg-slate-100 dark:hover:bg-slate-800'
                : 'justify-between gap-2.5 px-2 py-1.5 border border-slate-200/70 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-300 dark:hover:border-sky-700 shadow-xs'
            }`}
            title={`${currentUser?.nome ? `${currentUser.nome} ${currentUser.cognome || ''}`.trim() : 'Utente'} (${currentUser?.ruolo || 'Operatore'})`}
            aria-label="Menu utente e impostazioni rapide"
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="relative shrink-0">
                <div className="w-8 h-8 rounded-lg bg-sky-600 flex items-center justify-center text-white font-bold text-xs shadow-sm group-hover/user:scale-105 transition-transform">
                  {currentUser?.nome?.charAt(0) || 'U'}
                </div>
                {unreadAnnouncementsCount > 0 ? (
                  <span
                    aria-label={`${unreadAnnouncementsCount} novità non lette`}
                    className={`absolute -bottom-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full text-xs font-bold leading-none scale-90 text-white flex items-center justify-center shadow-xs ring-2 ring-white dark:ring-slate-900 ${
                      hasUrgentAnnouncement ? 'bg-accent-orange' : 'bg-sky-600'
                    }`}
                  >
                    {unreadAnnouncementsCount > 9 ? '9+' : unreadAnnouncementsCount}
                  </span>
                ) : (
                  <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 border border-white dark:border-slate-900" />
                )}
                {needRefresh && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-accent-blue animate-pulse" />
                )}
              </div>

              {!isCollapsed && (
                <div data-fit-ignore className="flex flex-col min-w-0 flex-1 text-left">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-tight truncate">
                    {currentUser?.nome ? `${currentUser.nome} ${currentUser.cognome || ''}`.trim() : 'Utente'}
                  </span>
                  <span className="text-xs font-medium text-slate-400 leading-tight mt-0.5 truncate">
                    {currentUser?.ruolo || 'Operatore'}
                  </span>
                </div>
              )}
            </div>

            {!isCollapsed && (
              <ChevronsUpDown size={15} className="shrink-0 text-slate-400 group-hover/user:text-slate-600 dark:group-hover/user:text-slate-200 transition-colors" />
            )}
          </PopoverTrigger>

          <PopoverContent
            side="top"
            align="start"
            sideOffset={8}
            className={`${isMobile ? 'w-[256px]' : 'w-[220px]'} p-2 relative overflow-visible`}
          >
            {/* Su mobile, se il pannello aspetto o novità è aperto, lo mostriamo inline al posto del menu */}
            {isMobile && showAppearancePanel ? (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAppearancePanel(false)}
                    className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-sky-600 py-1 cursor-pointer"
                  >
                    <ChevronLeft size={15} />
                    <span>Aspetto</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => uiPrefs.resetToDefaults()}
                    title="Ripristina impostazioni predefinite"
                    aria-label="Ripristina impostazioni predefinite"
                    className="w-7 h-7 rounded-lg border border-slate-200 dark:border-white/10 text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:border-sky-300 dark:hover:border-sky-700 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <RotateCcw size={13} />
                  </button>
                </div>
                <AppearanceControls
                  uiPrefs={uiPrefs}
                  effectiveUi={effectiveUi}
                  tableScaleSpec={tableScaleSpec}
                />
              </div>
            ) : isMobile && showAnnouncementsPanel ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowAnnouncementsPanel(false)}
                    className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-sky-600 py-1 cursor-pointer"
                  >
                    <ChevronLeft size={15} />
                    <Bell size={14} className="text-sky-500" />
                    <span>Novità e Avvisi</span>
                  </button>
                </div>
                <AnnouncementsMiniPanel
                  onRequestCloseMenu={() => {
                    handleUserMenuOpenChange(false);
                    if (onClose) onClose();
                  }}
                />
              </div>
            ) : (
              <>
                {/* Header profilo compatto */}
                <div className="flex items-center gap-2 px-2 py-1.5 border-b border-slate-100 dark:border-slate-800 mb-1">
                  <div className="w-7 h-7 rounded-lg bg-sky-600 flex items-center justify-center text-white font-bold text-xs shrink-0">
                    {currentUser?.nome?.charAt(0) || 'U'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-tight truncate">
                      {currentUser?.nome ? `${currentUser.nome} ${currentUser.cognome || ''}`.trim() : 'Utente'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-tight truncate">
                      {currentUser?.ruolo || 'Operatore'}
                    </p>
                  </div>
                </div>

                {/* Dark mode toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={isDarkMode}
                  aria-label="Attiva o disattiva tema scuro"
                  onClick={toggleTheme}
                  className="w-full min-h-[40px] px-2 py-1.5 rounded-xl flex items-center justify-between gap-2 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer select-none"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {isDarkMode ? <Moon size={15} className="text-sky-500 shrink-0" /> : <Sun size={15} className="text-amber-500 shrink-0" />}
                    <span>Tema Scuro</span>
                  </div>
                  <Switch
                    checked={isDarkMode}
                    tabIndex={-1}
                    aria-hidden="true"
                    className="pointer-events-none"
                  />
                </button>

                {/* Vista Avvio (single-row SaaS menu item con segmented pill compatto) */}
                <div className="w-full min-h-[38px] px-2 py-1 rounded-xl flex items-center justify-between gap-2 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 min-w-0">
                    <LayoutGrid size={15} className="text-slate-500 shrink-0" />
                    <span className="truncate">Vista Avvio</span>
                  </div>
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0" role="group" aria-label="Vista Avvio">
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode('grid');
                        if (currentUser?.id) localStorage.setItem(`berc_viewMode_${currentUser.id}`, 'grid');
                      }}
                      title="Griglia"
                      aria-label="Vista Griglia"
                      aria-pressed={viewMode === 'grid'}
                      className={`w-7 h-6 rounded-md flex items-center justify-center transition-all cursor-pointer ${
                        viewMode === 'grid'
                          ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-xs'
                          : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      <LayoutGrid size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode('dropdown');
                        if (currentUser?.id) localStorage.setItem(`berc_viewMode_${currentUser.id}`, 'dropdown');
                      }}
                      title="Elenco"
                      aria-label="Vista Elenco"
                      aria-pressed={viewMode === 'dropdown'}
                      className={`w-7 h-6 rounded-md flex items-center justify-center transition-all cursor-pointer ${
                        viewMode === 'dropdown'
                          ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-xs'
                          : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      <List size={13} />
                    </button>
                  </div>
                </div>

                {/* Aspetto (single-row SaaS menu item) */}
                <button
                  type="button"
                  onClick={() => {
                    setShowAnnouncementsPanel(false);
                    setShowAppearancePanel(prev => !prev);
                  }}
                  className={`w-full min-h-[38px] px-2 py-1 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold transition-colors cursor-pointer ${
                    showAppearancePanel
                      ? 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <SlidersHorizontal size={15} className="text-sky-500 shrink-0" />
                    <span className="truncate">Aspetto</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0 text-xs font-mono text-slate-400">
                    <span>{tableScaleSpec.pct}</span>
                    <ChevronRight size={14} className={`transition-transform ${showAppearancePanel ? 'rotate-180 text-sky-500' : ''}`} />
                  </div>
                </button>

                {/* Novità e Avvisi (campanella nel menu Utente) */}
                <button
                  type="button"
                  onClick={() => {
                    setShowAppearancePanel(false);
                    setShowAnnouncementsPanel(prev => !prev);
                  }}
                  className={`w-full min-h-[38px] px-2 py-1 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold transition-colors cursor-pointer ${
                    showAnnouncementsPanel
                      ? 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Bell size={15} className="text-sky-500 shrink-0" />
                    <span className="truncate">Novità e Avvisi</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {unreadAnnouncementsCount > 0 && (
                      <span
                        className={`min-w-[16px] h-[16px] px-1 rounded-full text-xs font-bold leading-none scale-90 text-white flex items-center justify-center ${
                          hasUrgentAnnouncement ? 'bg-accent-orange' : 'bg-sky-600'
                        }`}
                      >
                        {unreadAnnouncementsCount > 9 ? '9+' : unreadAnnouncementsCount}
                      </span>
                    )}
                    <ChevronRight size={14} className={`text-slate-400 transition-transform ${showAnnouncementsPanel ? 'rotate-180 text-sky-500' : ''}`} />
                  </div>
                </button>

                {/* Aggiornamenti PWA */}
                <button
                  type="button"
                  onClick={needRefresh ? updateApp : checkForUpdate}
                  disabled={isUpdating || isCheckingUpdate}
                  className="w-full min-h-[38px] px-2 py-1.5 rounded-xl flex items-center justify-between gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <RefreshCw size={14} className={`shrink-0 ${(isUpdating || isCheckingUpdate) ? 'animate-spin text-sky-500' : 'text-slate-400'}`} />
                    <span className="truncate">
                      {needRefresh
                        ? (isUpdating ? 'Aggiornamento…' : 'Aggiorna app')
                        : (isCheckingUpdate ? 'Controllo…' : (lastCheckMessage ? 'App aggiornata' : 'Aggiornamenti'))}
                    </span>
                  </div>
                  {needRefresh && (
                    <span className="w-2 h-2 rounded-full bg-sky-500 shrink-0" />
                  )}
                </button>

                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

                {/* Logout */}
                <button
                  type="button"
                  onClick={() => {
                    handleUserMenuOpenChange(false);
                    logout();
                    if (onClose) onClose();
                  }}
                  className="w-full min-h-[38px] px-2 py-1.5 rounded-xl flex items-center gap-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                >
                  <LogOut size={15} />
                  <span>Esci</span>
                </button>
              </>
            )}

            {/* Pannello secondario compatto accanto al popover (Desktop, zero backdrop) */}
            {!isMobile && showAppearancePanel && (
              <div className="absolute left-full bottom-0 ml-3 w-72 p-3 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-2xl text-slate-800 dark:text-slate-100 animate-in fade-in-0 zoom-in-95 duration-150">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-xs font-bold flex items-center gap-1.5">
                    <Sparkles size={13} className="text-sky-500" />
                    Aspetto
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-mono text-sky-600 dark:text-sky-400 font-bold">
                      {tableScaleSpec.pct}
                    </span>
                    <button
                      type="button"
                      onClick={() => uiPrefs.resetToDefaults()}
                      title="Ripristina impostazioni predefinite"
                      aria-label="Ripristina impostazioni predefinite"
                      className="w-6 h-6 rounded-lg border border-slate-200 dark:border-white/10 text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:border-sky-300 dark:hover:border-sky-700 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <RotateCcw size={12} />
                    </button>
                  </div>
                </div>
                <AppearanceControls
                  uiPrefs={uiPrefs}
                  effectiveUi={effectiveUi}
                  tableScaleSpec={tableScaleSpec}
                />
              </div>
            )}

            {/* Pannello secondario minimale "Novità e Avvisi" accanto al popover (Desktop) */}
            {!isMobile && showAnnouncementsPanel && (
              <div className="absolute left-full bottom-0 ml-3 w-80 sm:w-96 p-3.5 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-2xl text-slate-800 dark:text-slate-100 animate-in fade-in-0 zoom-in-95 duration-150">
                <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-sm font-extrabold flex items-center gap-2 text-slate-900 dark:text-white">
                    <span className="w-7 h-7 rounded-lg bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                      <Bell size={14} />
                    </span>
                    <span>Novità e Avvisi</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAnnouncementsPanel(false)}
                    aria-label="Chiudi novità"
                    className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
                <AnnouncementsMiniPanel
                  onRequestCloseMenu={() => handleUserMenuOpenChange(false)}
                />
              </div>
            )}
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
};

export default function Sidebar(props) {
  const { isMobile, isOpen, onClose } = props;
  
  // Navigation store
  const isSidebarPinned = useNavigationStore(state => state.isSidebarPinned);
  const toggleSidebarPinned = useNavigationStore(state => state.toggleSidebarPinned);
  
  // Tutorial store - keep sidebar expanded if tutorial is highlighting a sidebar element
  const isTutorialOpen = useTutorialStore(state => state.isOpen);
  const currentStep = useTutorialStore(state => state.currentStep);
  const tutorialSteps = useTutorialStore(state => state.steps);
  const isTourFocusingSidebar = isTutorialOpen && tutorialSteps[currentStep]?.requireSidebar;

  const [isHovered, setIsHovered] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const leaveTimeoutRef = useRef(null);

  const handleMouseEnter = useCallback(() => {
    if (leaveTimeoutRef.current) {
      clearTimeout(leaveTimeoutRef.current);
      leaveTimeoutRef.current = null;
    }
    setIsHovered(true);
  }, []);

  const handleMouseLeave = useCallback(() => {
    if (leaveTimeoutRef.current) {
      clearTimeout(leaveTimeoutRef.current);
    }
    // Threshold di chiusura aumentato a 450ms per una risposta calma e tollerante
    leaveTimeoutRef.current = setTimeout(() => {
      setIsHovered(false);
    }, 450);
  }, []);

  const handleFocusCapture = useCallback(() => {
    if (leaveTimeoutRef.current) {
      clearTimeout(leaveTimeoutRef.current);
      leaveTimeoutRef.current = null;
    }
    setIsHovered(true);
  }, []);

  const handleBlurCapture = useCallback((e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      if (leaveTimeoutRef.current) {
        clearTimeout(leaveTimeoutRef.current);
      }
      leaveTimeoutRef.current = setTimeout(() => {
        setIsHovered(false);
      }, 450);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (leaveTimeoutRef.current) {
        clearTimeout(leaveTimeoutRef.current);
      }
    };
  }, []);

  const isExpanded = isSidebarPinned || isHovered || isTourFocusingSidebar || isUserMenuOpen;

  if (isMobile) {
    return (
      <AnimatePresence>
        {isOpen && (
          <>
            {!isTutorialOpen && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={onClose}
                className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[var(--z-drawer)]"
              />
            )}
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="fixed top-0 left-0 bottom-0 w-[280px] max-w-[85vw] h-[100dvh] min-h-[100dvh] z-[var(--z-drawer)] shadow-2xl"
            >
              <SidebarContent {...props} isCollapsed={false} isUserMenuOpen={isUserMenuOpen} setIsUserMenuOpen={setIsUserMenuOpen} />
            </motion.div>
          </>
        )}
      </AnimatePresence>
    );
  }

  return (
    <div 
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocusCapture={handleFocusCapture}
      onBlurCapture={handleBlurCapture}
      className={`hidden md:block shrink-0 relative h-full select-none transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] z-50 ${
        isSidebarPinned ? 'w-60' : 'w-[68px]'
      }`}
    >
      <aside 
        id="sidebar"
        className={`absolute top-0 left-0 bottom-0 z-10 flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] overflow-hidden ${
          isExpanded 
            ? 'w-60 shadow-2xl shadow-slate-900/15 dark:shadow-black/50 ring-1 ring-slate-900/5 dark:ring-white/5' 
            : 'w-[68px] shadow-none'
        }`}
      >
        <SidebarContent 
          {...props} 
          isCollapsed={!isExpanded} 
          isPinned={isSidebarPinned} 
          togglePin={toggleSidebarPinned} 
          isUserMenuOpen={isUserMenuOpen}
          setIsUserMenuOpen={setIsUserMenuOpen}
        />
      </aside>
    </div>
  );
}
