import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, ModalHeader, ModalBody, ModalFooter } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import {
  LayoutGrid,
  List,
  Settings,
  RefreshCw,
  CheckCircle2,
  Sparkles,
  Link2,
  Unlink2,
  Sun,
  Moon,
  AlignJustify,
  Type,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useFilterStore } from '../../store/useFilterStore';
import { usePwaStore } from '../../store/usePwaStore';
import { useTheme } from '../../lib/ThemeContext';
import {
  DISPLAY_PRESETS,
  ROW_DENSITY_CONFIG,
  TEXT_SCALE_CONFIG,
  resolveEffectiveProfile,
  useUiPreferencesStore,
} from '../../store/useUiPreferencesStore';

const PRESET_ORDER = ['auto', 'dense', 'balanced', 'readable', 'custom'];
const DENSITY_ORDER = ['ultra', 'compact', 'standard', 'comfortable'];
const SCALE_ORDER = ['sm', 'md', 'lg', 'xl'];

export default function UserSettingsModal({ isOpen, onClose }) {
  const currentUser = useAuthStore(state => state.currentUser);
  const viewMode = useFilterStore(state => state.viewMode);
  const setViewMode = useFilterStore(state => state.setViewMode);
  const { isDarkMode, toggleTheme } = useTheme();

  const needRefresh = usePwaStore(state => state.needRefresh);
  const isUpdating = usePwaStore(state => state.isUpdating);
  const isCheckingUpdate = usePwaStore(state => state.isCheckingUpdate);
  const lastCheckMessage = usePwaStore(state => state.lastCheckMessage);
  const updateApp = usePwaStore(state => state.updateApp);
  const checkForUpdate = usePwaStore(state => state.checkForUpdate);

  const uiPrefs = useUiPreferencesStore();
  const effective = resolveEffectiveProfile(uiPrefs);
  const densitySpec = ROW_DENSITY_CONFIG[effective.rowDensity] || ROW_DENSITY_CONFIG.compact;
  const tableScaleSpec = TEXT_SCALE_CONFIG[effective.tableScale] || TEXT_SCALE_CONFIG.md;

  const [defaultView, setDefaultView] = useState(viewMode || 'dropdown');

  useEffect(() => {
    if (currentUser) {
      const savedView = localStorage.getItem(`berc_viewMode_${currentUser.id}`);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDefaultView(savedView || viewMode || 'dropdown');
    }
  }, [currentUser, viewMode, isOpen]);

  const handleViewChange = (mode) => {
    setDefaultView(mode);
    setViewMode(mode);
    if (currentUser?.id) {
      localStorage.setItem(`berc_viewMode_${currentUser.id}`, mode);
    }
  };

  if (!currentUser) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        size="lg"
        className="p-0 gap-0 overflow-hidden bg-white/95 dark:bg-slate-950/95 backdrop-blur-2xl border dark:border-white/10 border-slate-900/10 shadow-2xl focus:outline-none"
      >
        <ModalHeader
          icon={<Settings size={20} className="text-accent-blue" />}
          title="Impostazioni & Aspetto"
          subtitle="Personalizza vista, densità righe, dimensione testo e aggiornamenti."
          className="bg-accent-blue/5"
        />

        <ModalBody className="p-5 sm:p-6">
          <div className="flex flex-col gap-5">
            {/* Riga 1: Vista Principale + Tema */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <h3 className="app-overline text-slate-500 dark:text-slate-400 mb-2">Vista Principale</h3>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleViewChange('grid')}
                    className={`min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl border transition-all cursor-pointer ${
                      defaultView === 'grid'
                        ? 'border-accent-blue bg-accent-blue/10 text-accent-blue font-bold'
                        : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 text-slate-600 dark:text-slate-400 font-semibold'
                    }`}
                  >
                    <LayoutGrid size={16} />
                    <span className="text-xs">Griglia</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleViewChange('dropdown')}
                    className={`min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl border transition-all cursor-pointer ${
                      defaultView === 'dropdown'
                        ? 'border-accent-blue bg-accent-blue/10 text-accent-blue font-bold'
                        : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 text-slate-600 dark:text-slate-400 font-semibold'
                    }`}
                  >
                    <List size={16} />
                    <span className="text-xs">Elenco</span>
                  </button>
                </div>
              </div>

              <div>
                <h3 className="app-overline text-slate-500 dark:text-slate-400 mb-2">Tema Interfaccia</h3>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isDarkMode}
                  aria-label="Attiva o disattiva tema scuro"
                  onClick={toggleTheme}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                    {isDarkMode ? <Moon size={16} className="text-sky-500" /> : <Sun size={16} className="text-amber-500" />}
                    <span>{isDarkMode ? 'Tema Scuro attivo' : 'Tema Chiaro attivo'}</span>
                  </div>
                  <Switch
                    checked={isDarkMode}
                    tabIndex={-1}
                    aria-hidden="true"
                    className="pointer-events-none"
                  />
                </button>
              </div>
            </div>

            {/* Riga 2: Preset Aspect Ratio */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="app-h3 text-slate-800 dark:text-slate-100">Aspect Ratio Tabella &amp; Testi</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Scegli un preset o regola separatamente densità righe e dimensione del testo.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300 text-[11px] font-bold">
                  <Sparkles size={12} />
                  {densitySpec.label} ({densitySpec.shortLabel}) · Testo {tableScaleSpec.pct}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {PRESET_ORDER.map((presetId) => {
                  const p = DISPLAY_PRESETS[presetId];
                  const active = uiPrefs.preset === presetId;
                  return (
                    <button
                      key={presetId}
                      type="button"
                      onClick={() => uiPrefs.setPreset(presetId)}
                      className={`min-h-[44px] px-2.5 py-2 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-center ${
                        active
                          ? 'border-accent-blue bg-accent-blue/10 text-accent-blue'
                          : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <span className="text-xs font-bold leading-tight">{p.label}</span>
                      <span className="text-xs opacity-75 leading-tight mt-0.5 truncate">
                        {presetId === 'auto' ? (uiPrefs.smartProfile?.reason || p.description) : p.description}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Controlli individuali: Densità Righe + Scala Testo (con Link/Unlink) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                {/* Densità Righe */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="app-overline text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <AlignJustify size={12} /> Densità Righe Tabella
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">{densitySpec.shortLabel}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {DENSITY_ORDER.map((dId) => {
                      const d = ROW_DENSITY_CONFIG[dId];
                      const active = effective.rowDensity === dId;
                      return (
                        <button
                          key={dId}
                          type="button"
                          onClick={() => uiPrefs.setRowDensity(dId)}
                          className={`min-h-[40px] px-2 py-1.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center ${
                            active
                              ? 'border-accent-blue bg-accent-blue/10 text-accent-blue font-bold'
                              : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 text-slate-600 dark:text-slate-400 font-semibold'
                          }`}
                        >
                          <span className="text-xs leading-tight">{d.label}</span>
                          <span className="text-xs font-mono opacity-70 leading-tight">{d.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Dimensione Testo con Link/Unlink */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="app-overline text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Type size={12} /> Dimensione Testo
                    </span>
                    <button
                      type="button"
                      onClick={() => uiPrefs.setLinkTextScale(!uiPrefs.linkTextScale)}
                      title={uiPrefs.linkTextScale ? 'Scollega scala tabella dal resto dell\'app' : 'Collega scala tabella e resto dell\'app'}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                        uiPrefs.linkTextScale
                          ? 'border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300'
                          : 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {uiPrefs.linkTextScale ? <Link2 size={12} /> : <Unlink2 size={12} />}
                      <span>{uiPrefs.linkTextScale ? 'Collegato (Tutto)' : 'Separato'}</span>
                    </button>
                  </div>

                  {uiPrefs.linkTextScale ? (
                    <div className="grid grid-cols-4 gap-1.5">
                      {SCALE_ORDER.map((sId) => {
                        const s = TEXT_SCALE_CONFIG[sId];
                        const active = effective.tableScale === sId;
                        return (
                          <button
                            key={sId}
                            type="button"
                            onClick={() => uiPrefs.setAppScale(sId)}
                            className={`min-h-[40px] px-2 py-1.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center ${
                              active
                                ? 'border-accent-blue bg-accent-blue/10 text-accent-blue font-bold'
                                : 'border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 text-slate-600 dark:text-slate-400 font-semibold'
                            }`}
                          >
                            <span className="text-xs leading-tight">{s.label}</span>
                            <span className="text-xs font-mono opacity-70 leading-tight">{s.pct}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-slate-500 w-16 shrink-0">Tabella</span>
                        <div className="grid grid-cols-4 gap-1 flex-1">
                          {SCALE_ORDER.map((sId) => {
                            const s = TEXT_SCALE_CONFIG[sId];
                            const active = effective.tableScale === sId;
                            return (
                              <button
                                key={sId}
                                type="button"
                                onClick={() => uiPrefs.setTableScale(sId)}
                                className={`min-h-[34px] px-1.5 py-1 rounded-lg border text-[11px] font-mono transition-all cursor-pointer ${
                                  active
                                    ? 'border-accent-blue bg-accent-blue/10 text-accent-blue font-bold'
                                    : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                {s.pct}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-slate-500 w-16 shrink-0">Resto App</span>
                        <div className="grid grid-cols-4 gap-1 flex-1">
                          {SCALE_ORDER.map((sId) => {
                            const s = TEXT_SCALE_CONFIG[sId];
                            const active = effective.appScale === sId;
                            return (
                              <button
                                key={sId}
                                type="button"
                                onClick={() => uiPrefs.setAppScale(sId)}
                                className={`min-h-[34px] px-1.5 py-1 rounded-lg border text-[11px] font-mono transition-all cursor-pointer ${
                                  active
                                    ? 'border-accent-blue bg-accent-blue/10 text-accent-blue font-bold'
                                    : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                {s.pct}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Mini Anteprima Live riga tabella */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 overflow-hidden">
                <div className="px-3 py-1 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between app-overline text-slate-400">
                  <span>Anteprima Riga Tabella</span>
                  <span className="font-mono">{densitySpec.height}px · {tableScaleSpec.pct}</span>
                </div>
                <div
                  className="flex items-center justify-between px-3 bg-white dark:bg-slate-950/60 transition-all"
                  style={{ height: `${densitySpec.height}px`, fontSize: `${12 * tableScaleSpec.factor}px` }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-md bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center font-bold shrink-0">
                      F
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                      Fresa Candela Ø10 Z4 HM Rivestita
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono opacity-70">ARM-B2</span>
                    <span className="font-mono font-black text-emerald-600 dark:text-emerald-400">12 pz</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Sezione Versione e Aggiornamenti PWA */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="app-h3 text-slate-800 dark:text-slate-200">Aggiornamenti &amp; Versione</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Verifica disponibilità di nuove versioni dell'applicazione.
                  </p>
                </div>
                {needRefresh ? (
                  <button
                    type="button"
                    onClick={updateApp}
                    disabled={isUpdating}
                    className="action-btn action-btn-primary py-2 px-4 rounded-xl text-xs font-black tracking-wider flex items-center gap-2 shrink-0 cursor-pointer"
                  >
                    <RefreshCw size={14} className={isUpdating ? 'animate-spin' : ''} />
                    <span>{isUpdating ? 'Aggiornamento…' : 'Aggiorna ora'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={checkForUpdate}
                    disabled={isCheckingUpdate}
                    className="glass-button py-2 px-3.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2 shrink-0 cursor-pointer border border-slate-200 dark:border-slate-700"
                  >
                    <RefreshCw size={14} className={isCheckingUpdate ? 'animate-spin text-accent-blue' : ''} />
                    <span>{isCheckingUpdate ? 'Controllo…' : 'Controlla aggiornamenti'}</span>
                  </button>
                )}
              </div>

              {lastCheckMessage && !needRefresh && (
                <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 size={13} />
                  <span>{lastCheckMessage}</span>
                </p>
              )}
            </div>
          </div>
        </ModalBody>

        <ModalFooter>
          <button
            type="button"
            onClick={onClose}
            className="action-btn action-btn-primary py-2.5 px-6 rounded-xl text-sm font-black tracking-wider cursor-pointer"
          >
            Fatto
          </button>
        </ModalFooter>
      </DialogContent>
    </Dialog>
  );
}
