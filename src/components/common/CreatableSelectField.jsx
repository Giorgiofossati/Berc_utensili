import React, { useState, useRef, useEffect, useId, useMemo } from 'react';
import { Popover } from '@base-ui/react/popover';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Plus, Save, X, Sparkles, CornerDownLeft, 
  ChevronDown, Check, Pencil, Trash2, GitMerge, 
  AlertTriangle, ArrowRight, CheckCircle2 
} from 'lucide-react';
import { Input } from "@/components/ui/input";
import { useAuthStore } from '../../store/useAuthStore';
import { useInventoryStore } from '../../store/useInventoryStore';
import { 
  countToolsWithAttribute, 
  renameOrMergeAttribute, 
  deleteAndTransferAttribute 
} from '../../lib/attributeManagement';

/**
 * CreatableSelectField
 * Menu a tendina evoluto con gestione integrata degli attributi di catalogo:
 * - Pulsante "+ Crea nuova voce..." presente sia in cima sia in fondo alla lista.
 * - Voce attualmente selezionata ben evidenziata con comandi inline [✏️ Rinomina/Unisci] e [🗑️ Elimina/Trasferisci] per gli Admin.
 * - Finestrella operativa sotto il campo per Creazione, Rinomina con Auto-Merge ed Eliminazione protetta ("Zero Record Orfani").
 */
export const CreatableSelectField = ({
  name,
  label,
  required = false,
  isVisible = true,
  value,
  options = [],
  onChange,
  onAddNewOption,
  onRenameOption,
  onDeleteOption,
  placeholder,
  customPlaceholder,
  helperText,
  error,
  disabled = false
}) => {
  const currentUser = useAuthStore(state => state.currentUser);
  const isAdmin = currentUser?.ruolo === 'Admin';
  const tools = useInventoryStore(state => state.tools);

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  // panelMode: null | 'add' | 'rename' | 'delete'
  const [panelMode, setPanelMode] = useState(null);
  const [targetOption, setTargetOption] = useState('');
  const [inputValue, setInputValue] = useState('');
  const [transferMode, setTransferMode] = useState('existing'); // 'existing' | 'new'
  const [selectedTransferTarget, setSelectedTransferTarget] = useState('');
  const [customTransferTarget, setCustomTransferTarget] = useState('');
  const [inputError, setInputError] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState(null);

  const inputRef = useRef(null);
  const panelId = useId();

  // Opzioni disponibili garantendo che il valore selezionato sia sempre presente nella lista
  const availableOptions = useMemo(() => {
    const cleanOptions = options.filter(opt => opt !== null && opt !== undefined && String(opt).trim() !== '');
    if (!value || String(value).trim() === '') return cleanOptions;
    const strVal = String(value).trim();
    if (cleanOptions.some(opt => String(opt).trim().toLowerCase() === strVal.toLowerCase())) {
      return cleanOptions;
    }
    return [strVal, ...cleanOptions];
  }, [options, value]);

  // Altre opzioni disponibili come destinazione per il trasferimento (escludendo quella da eliminare)
  const otherOptions = useMemo(() => {
    const targetTrimmed = String(targetOption || '').trim().toLowerCase();
    return availableOptions.filter(opt => String(opt).trim().toLowerCase() !== targetTrimmed);
  }, [availableOptions, targetOption]);

  // Conteggio utensili a catalogo che usano la voce oggetto di modifica/eliminazione
  const affectedToolsCount = useMemo(() => {
    if (!targetOption) return 0;
    return countToolsWithAttribute(tools, name, targetOption);
  }, [tools, name, targetOption]);

  // Rilevamento live di Auto-Merge durante la rinomina
  const mergeTargetMatch = useMemo(() => {
    if (panelMode !== 'rename') return null;
    const trimmed = (inputValue || '').trim();
    if (!trimmed || trimmed === String(targetOption).trim()) return null;
    return availableOptions.find(
      opt => String(opt).trim() !== String(targetOption).trim() &&
             String(opt).trim().toLowerCase() === trimmed.toLowerCase()
    ) || null;
  }, [panelMode, inputValue, targetOption, availableOptions]);

  // Focus automatico sull'input quando si apre il sub-panel
  useEffect(() => {
    if (panelMode === 'add' || panelMode === 'rename' || (panelMode === 'delete' && transferMode === 'new')) {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
        if (panelMode === 'rename' && inputRef.current?.select) {
          inputRef.current.select();
        }
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [panelMode, transferMode]);

  if (!isVisible) return null;

  const showBriefFeedback = (message) => {
    setFeedbackToast(message);
    setTimeout(() => {
      setFeedbackToast(null);
    }, 3200);
  };

  const handleClosePanel = () => {
    if (isProcessing) return;
    setInputError('');
    setInputValue('');
    setTargetOption('');
    setSelectedTransferTarget('');
    setCustomTransferTarget('');
    setPanelMode(null);
  };

  const handleOpenAdd = () => {
    setIsDropdownOpen(false);
    setInputError('');
    setInputValue('');
    setTargetOption('');
    setPanelMode('add');
  };

  const handleOpenRename = (optVal) => {
    setIsDropdownOpen(false);
    setInputError('');
    const strOpt = String(optVal).trim();
    setTargetOption(strOpt);
    setInputValue(strOpt);
    setPanelMode('rename');
  };

  const handleOpenDelete = (optVal) => {
    setIsDropdownOpen(false);
    setInputError('');
    const strOpt = String(optVal).trim();
    setTargetOption(strOpt);
    const remaining = availableOptions.filter(o => String(o).trim().toLowerCase() !== strOpt.toLowerCase());
    if (remaining.length > 0) {
      setTransferMode('existing');
      setSelectedTransferTarget(String(remaining[0]));
    } else {
      setTransferMode('new');
      setSelectedTransferTarget('');
    }
    setCustomTransferTarget(name === 'Ubicazione' ? 'DA UBICARE' : '');
    setPanelMode('delete');
  };

  const handleSelectOption = (optVal) => {
    const strVal = String(optVal);
    if (onChange) {
      onChange({ target: { name, value: strVal } });
    }
    setIsDropdownOpen(false);
    if (panelMode) handleClosePanel();
  };

  // Azione 1: Salva Nuova Voce
  const handleSaveNew = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const trimmed = (inputValue || '').trim();
    if (!trimmed) {
      setInputError(`Inserisci un testo valido per ${label.toLowerCase()}.`);
      inputRef.current?.focus();
      return;
    }

    if (onAddNewOption) {
      onAddNewOption(name, trimmed);
    } else if (onChange) {
      onChange({ target: { name, value: trimmed } });
    }

    handleClosePanel();
    showBriefFeedback(`Voce "${trimmed}" aggiunta e selezionata.`);
  };

  // Azione 2: Esegui Rinomina / Auto-Merge
  const handleConfirmRename = async (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const trimmed = (inputValue || '').trim();
    if (!trimmed) {
      setInputError(`Inserisci il nuovo nome per ${label.toLowerCase()}.`);
      inputRef.current?.focus();
      return;
    }

    // Se coincide (case-insensitive) con una voce già esistente diversa da targetOption, usa la grafia canonica esistente
    const canonicalNew = mergeTargetMatch ? String(mergeTargetMatch).trim() : trimmed;

    if (canonicalNew === targetOption) {
      handleClosePanel();
      return;
    }

    setIsProcessing(true);
    setInputError('');
    try {
      let result;
      if (onRenameOption) {
        result = await onRenameOption(name, targetOption, canonicalNew);
      } else {
        result = await renameOrMergeAttribute({
          fieldName: name,
          oldValue: targetOption,
          newValue: canonicalNew
        });
        if (onChange) {
          onChange({ target: { name, value: canonicalNew } });
        }
      }

      const count = result?.updatedCount ?? affectedToolsCount;
      handleClosePanel();
      showBriefFeedback(
        mergeTargetMatch
          ? `Uniti ${count} utensili nella voce "${canonicalNew}".`
          : `Rinominato in "${canonicalNew}" (${count} ${count === 1 ? 'utensile aggiornato' : 'utensili aggiornati'}).`
      );
    } catch (err) {
      setInputError(err?.message || 'Errore durante la rinomina.');
    } finally {
      setIsProcessing(false);
    }
  };

  // Azione 3: Esegui Eliminazione Protetta (con trasferimento obbligatorio se affectedToolsCount > 0)
  const handleConfirmDelete = async (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    let destination = '';
    if (affectedToolsCount > 0) {
      destination = transferMode === 'existing'
        ? (selectedTransferTarget || '').trim()
        : (customTransferTarget || '').trim();

      if (!destination) {
        setInputError('Seleziona o digita una voce di destinazione per trasferire gli utensili associati.');
        return;
      }
      if (destination.toLowerCase() === targetOption.toLowerCase()) {
        setInputError('La voce di destinazione deve essere diversa da quella che stai eliminando.');
        return;
      }
    } else {
      // Se 0 utensili a catalogo usano la voce, ma era selezionata nel form corrente, passa alla prima disponibile o svuota
      destination = otherOptions.length > 0 ? String(otherOptions[0]) : '';
    }

    setIsProcessing(true);
    setInputError('');
    try {
      if (onDeleteOption) {
        await onDeleteOption(name, targetOption, destination);
      } else {
        await deleteAndTransferAttribute({
          fieldName: name,
          oldValue: targetOption,
          targetValue: destination
        });
        if (onChange) {
          onChange({ target: { name, value: destination } });
        }
      }

      const count = affectedToolsCount;
      handleClosePanel();
      showBriefFeedback(
        count > 0
          ? `Voce "${targetOption}" eliminata e ${count} ${count === 1 ? 'utensile spostato' : 'utensili spostati'} su "${destination}".`
          : `Voce "${targetOption}" rimossa dalla lista.`
      );
    } catch (err) {
      setInputError(err?.message || "Errore durante l'eliminazione della voce.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (panelMode === 'add') handleSaveNew();
      else if (panelMode === 'rename') handleConfirmRename();
      else if (panelMode === 'delete') handleConfirmDelete();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      handleClosePanel();
    }
  };

  const hasSelectedValue = value !== null && value !== undefined && String(value).trim() !== '';

  return (
    <div className="flex flex-col gap-1.5 min-w-0">
      {/* Label e Helper Text */}
      <div className="flex items-center justify-between">
        <label className="app-label text-foreground flex items-center gap-1">
          <span>{label}</span>
          {required && <span className="text-accent-blue font-black">*</span>}
        </label>
        {helperText && (
          <span className="app-caption text-muted-foreground font-normal lowercase">
            {helperText}
          </span>
        )}
      </div>

      {/* Menu a Tendina Unificato (100% larghezza, azioni integrate dentro la tendina) */}
      <Popover.Root open={isDropdownOpen} onOpenChange={setIsDropdownOpen}>
        <Popover.Trigger
          type="button"
          disabled={disabled}
          aria-label={label}
          className={`glass-input w-full h-[44px] min-h-[44px] rounded-[var(--radius-control,12px)] px-3.5 text-sm flex items-center justify-between gap-2 transition-all cursor-pointer select-none outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/50 disabled:opacity-50 disabled:cursor-not-allowed ${
            hasSelectedValue ? 'font-bold text-foreground' : 'font-medium text-muted-foreground'
          } ${error ? 'border-accent-rose' : ''}`}
        >
          <span className="truncate text-left flex-1">
            {hasSelectedValue ? String(value) : (placeholder || `Seleziona ${label.toLowerCase()}...`)}
          </span>
          <ChevronDown 
            size={16} 
            className={`text-muted-foreground shrink-0 transition-transform duration-200 ${
              isDropdownOpen ? 'rotate-180 text-accent-blue' : ''
            }`} 
          />
        </Popover.Trigger>

        <Popover.Portal>
          <Popover.Positioner
            side="bottom"
            sideOffset={6}
            align="start"
            collisionPadding={12}
            className="isolate z-[var(--z-dialog-2,60)]"
          >
            <Popover.Popup
              className="w-(--anchor-width) min-w-60 max-h-[320px] rounded-xl glass-panel border border-border bg-popover/95 backdrop-blur-xl text-popover-foreground shadow-xl ring-1 ring-foreground/10 flex flex-col overflow-hidden outline-none"
            >
              {/* TOP ACTION: + Crea nuova voce... */}
              <div className="p-1.5 border-b border-border/50 bg-sky-500/5 shrink-0">
                <button
                  type="button"
                  onClick={handleOpenAdd}
                  className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg text-accent-blue hover:bg-accent-blue/12 font-black text-xs uppercase tracking-wider flex items-center gap-2 transition-colors cursor-pointer text-left"
                >
                  <div className="w-6 h-6 rounded-md bg-accent-blue/15 flex items-center justify-center shrink-0">
                    <Plus size={14} className="text-accent-blue" />
                  </div>
                  <span>+ Crea nuova voce...</span>
                </button>
              </div>

              {/* LISTA OPZIONI */}
              <div 
                role="listbox" 
                aria-label={label}
                className="flex-1 overflow-y-auto custom-scrollbar p-1.5 space-y-1"
              >
                {availableOptions.length === 0 ? (
                  <div className="px-3 py-4 text-center app-body text-xs text-muted-foreground">
                    Nessuna voce disponibile. Usa &ldquo;+ Crea nuova voce&rdquo; per inserirne una.
                  </div>
                ) : (
                  availableOptions.map((opt) => {
                    const strOpt = String(opt);
                    const isSelected = hasSelectedValue && strOpt.trim() === String(value).trim();

                    if (isSelected) {
                      return (
                        <div
                          key={strOpt}
                          role="option"
                          aria-selected={true}
                          className="w-full rounded-lg px-2.5 py-1.5 bg-sky-500/12 dark:bg-sky-500/20 border border-sky-500/35 text-sky-900 dark:text-sky-100 flex items-center justify-between gap-2 shadow-2xs"
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectOption(strOpt)}
                            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer py-0.5"
                          >
                            <Check size={15} className="text-accent-blue shrink-0" />
                            <span className="font-black text-sm truncate">{strOpt}</span>
                          </button>

                          {/* Azioni contestuali Admin allineate con la voce selezionata */}
                          {isAdmin && (
                            <div className="flex items-center gap-1 shrink-0 pl-1 border-l border-sky-500/25">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenRename(strOpt);
                                }}
                                title={`Rinomina o unisci "${strOpt}"`}
                                aria-label={`Rinomina o unisci ${strOpt}`}
                                className="w-7 h-7 rounded-md bg-white/80 dark:bg-slate-900/80 border border-sky-400/40 text-sky-700 dark:text-sky-300 hover:bg-accent-blue hover:text-white hover:border-accent-blue flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <Pencil size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenDelete(strOpt);
                                }}
                                title={`Elimina "${strOpt}"`}
                                aria-label={`Elimina ${strOpt}`}
                                className="w-7 h-7 rounded-md bg-white/80 dark:bg-slate-900/80 border border-rose-400/40 text-accent-rose hover:bg-accent-rose hover:text-white hover:border-accent-rose flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    }

                    return (
                      <button
                        key={strOpt}
                        type="button"
                        role="option"
                        aria-selected={false}
                        onClick={() => handleSelectOption(strOpt)}
                        className="w-full rounded-lg px-2.5 py-2 text-sm font-bold text-foreground hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center justify-between gap-2 transition-colors cursor-pointer text-left"
                      >
                        <span className="truncate">{strOpt}</span>
                      </button>
                    );
                  })
                )}
              </div>

              {/* BOTTOM ACTION: + Crea nuova voce... (mostrato anche in fondo alla lista) */}
              {availableOptions.length > 0 && (
                <div className="p-1.5 border-t border-border/50 bg-sky-500/5 shrink-0">
                  <button
                    type="button"
                    onClick={handleOpenAdd}
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg text-accent-blue hover:bg-accent-blue/12 font-black text-xs uppercase tracking-wider flex items-center gap-2 transition-colors cursor-pointer text-left"
                  >
                    <div className="w-6 h-6 rounded-md bg-accent-blue/15 flex items-center justify-center shrink-0">
                      <Plus size={14} className="text-accent-blue" />
                    </div>
                    <span>+ Crea nuova voce...</span>
                  </button>
                </div>
              )}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>

      {/* Feedback rapido post-operazione */}
      <AnimatePresence>
        {feedbackToast && !panelMode && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="flex items-center gap-1.5 text-accent-emerald text-xs font-bold mt-0.5"
          >
            <CheckCircle2 size={13} className="shrink-0" />
            <span>{feedbackToast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Segnalazione errore validazione campo principale */}
      {error && !panelMode && (
        <span className="text-accent-rose text-xs font-bold mt-0.5">{error}</span>
      )}

      {/* ===================================================================== */}
      {/* FINESTRELLA OPERATIVA SUB-PANEL (ADD / RENAME / DELETE)               */}
      {/* ===================================================================== */}
      <AnimatePresence>
        {panelMode && (
          <motion.div
            id={panelId}
            initial={{ opacity: 0, y: -6, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: -6, height: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="overflow-hidden"
          >
            {/* 1. MODALITÀ CREAZIONE (+ Crea nuova voce) e RINOMINA/UNIONE (✏️) */}
            {(panelMode === 'add' || panelMode === 'rename') && (
              <div className="mt-1.5 p-3 rounded-xl border border-sky-400/40 dark:border-sky-500/30 bg-sky-50/90 dark:bg-sky-950/40 backdrop-blur-md shadow-md flex flex-col gap-2.5 ring-1 ring-sky-400/20">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-sky-700 dark:text-sky-300 min-w-0">
                    {panelMode === 'add' ? (
                      <Sparkles size={14} className="text-accent-blue shrink-0 animate-pulse" />
                    ) : (
                      <Pencil size={14} className="text-accent-blue shrink-0" />
                    )}
                    <span className="text-xs font-black uppercase tracking-wider truncate">
                      {panelMode === 'add' ? `Nuova voce: ${label}` : `Rinomina: "${targetOption}"`}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {panelMode === 'rename' && (
                      <span className="px-2 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/30 text-sky-700 dark:text-sky-300 text-xs font-bold">
                        {affectedToolsCount} {affectedToolsCount === 1 ? 'utensile' : 'utensili'}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleClosePanel}
                      disabled={isProcessing}
                      className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                      title="Annulla e chiudi"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="relative flex-1">
                    <Input
                      ref={inputRef}
                      type="text"
                      value={inputValue}
                      disabled={isProcessing}
                      onChange={(e) => {
                        setInputValue(e.target.value);
                        if (inputError) setInputError('');
                      }}
                      onKeyDown={handleKeyDown}
                      placeholder={
                        panelMode === 'add'
                          ? (customPlaceholder || `Digita nuova voce per ${label.toLowerCase()}...`)
                          : `Nuovo nome per "${targetOption}"...`
                      }
                      className={`glass-input h-[42px] min-h-[42px] rounded-lg px-3.5 text-sm font-semibold text-foreground bg-white/90 dark:bg-slate-900/90 border-sky-300 dark:border-sky-700/80 focus-visible:ring-2 focus-visible:ring-accent-blue/50 shadow-inner ${
                        inputError ? 'border-accent-rose ring-1 ring-accent-rose' : ''
                      }`}
                    />
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleClosePanel}
                      disabled={isProcessing}
                      className="glass-button h-[42px] px-3.5 rounded-lg text-xs font-bold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    >
                      Annulla
                    </button>
                    <button
                      type="button"
                      onClick={panelMode === 'add' ? handleSaveNew : handleConfirmRename}
                      disabled={isProcessing || !inputValue.trim()}
                      className="action-btn action-btn-carica h-[42px] px-4 rounded-lg text-xs font-black tracking-wider whitespace-nowrap flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                    >
                      {isProcessing ? (
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <>
                          {mergeTargetMatch ? <GitMerge size={14} /> : <Save size={14} />}
                          <span>{mergeTargetMatch ? 'Unisci' : 'Salva'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Avviso intelligente di Auto-Merge quando il nome digitato esiste già */}
                {mergeTargetMatch && (
                  <div className="p-2 rounded-lg bg-amber-500/12 border border-amber-500/30 flex items-center gap-2 text-amber-800 dark:text-amber-300 text-xs font-semibold">
                    <GitMerge size={14} className="shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>
                      La voce <strong>&ldquo;{mergeTargetMatch}&rdquo;</strong> esiste già: confermando, {affectedToolsCount === 1 ? "l'utensile verrà unito" : `i ${affectedToolsCount} utensili verranno uniti`} automaticamente sotto <strong>&ldquo;{mergeTargetMatch}&rdquo;</strong>.
                    </span>
                  </div>
                )}

                {inputError && (
                  <span className="text-accent-rose text-xs font-bold -mt-1">{inputError}</span>
                )}

                <p className="app-body text-slate-500 dark:text-slate-400 text-xs leading-tight flex items-center gap-1">
                  <CornerDownLeft size={11} className="inline opacity-70 shrink-0" />
                  <span>
                    {panelMode === 'add'
                      ? 'Premi Invio per registrare e selezionare la nuova voce.'
                      : `Aggiorna automaticamente tutti i record (${affectedToolsCount}) nel database.`}
                  </span>
                </p>
              </div>
            )}

            {/* 2. MODALITÀ ELIMINAZIONE PROTETTA (🗑️ Zero Record Orfani) */}
            {panelMode === 'delete' && (
              <div className="mt-1.5 p-3.5 rounded-xl border border-rose-400/40 dark:border-rose-500/35 bg-rose-50/90 dark:bg-rose-950/35 backdrop-blur-md shadow-md flex flex-col gap-3 ring-1 ring-rose-400/20">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-rose-700 dark:text-rose-300 min-w-0">
                    <Trash2 size={14} className="text-accent-rose shrink-0" />
                    <span className="text-xs font-black uppercase tracking-wider truncate">
                      Elimina voce: &ldquo;{targetOption}&rdquo;
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-bold">
                      {affectedToolsCount} {affectedToolsCount === 1 ? 'utensile associato' : 'utensili associati'}
                    </span>
                    <button
                      type="button"
                      onClick={handleClosePanel}
                      disabled={isProcessing}
                      className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                      title="Annulla e chiudi"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>

                {affectedToolsCount === 0 ? (
                  <p className="app-body text-xs text-slate-700 dark:text-slate-300">
                    Nessun utensile a catalogo utilizza la voce <strong>&ldquo;{targetOption}&rdquo;</strong>. Puoi rimuoverla direttamente senza impattare alcun record.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200">
                      <AlertTriangle size={15} className="text-amber-500 shrink-0 mt-0.5" />
                      <span className="app-body text-xs leading-snug">
                        Per non perdere il raggruppamento dei <strong>{affectedToolsCount} utensili</strong> nei filtri, scegli dove trasferirli prima di eliminare <strong>&ldquo;{targetOption}&rdquo;</strong>:
                      </span>
                    </div>

                    {/* Selettore modalità di trasferimento: Voce esistente vs Nuova voce di parcheggio */}
                    {otherOptions.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setTransferMode('existing');
                            setInputError('');
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer border ${
                            transferMode === 'existing'
                              ? 'bg-sky-600 text-white border-sky-600'
                              : 'bg-white/70 dark:bg-slate-900/70 border-border text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          Sposta su voce esistente
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTransferMode('new');
                            setInputError('');
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer border ${
                            transferMode === 'new'
                              ? 'bg-sky-600 text-white border-sky-600'
                              : 'bg-white/70 dark:bg-slate-900/70 border-border text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          + Crea voce di parcheggio
                        </button>
                      </div>
                    )}

                    {transferMode === 'existing' && otherOptions.length > 0 ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-muted-foreground shrink-0 flex items-center gap-1">
                          <ArrowRight size={13} /> Sposta in:
                        </span>
                        <select
                          value={selectedTransferTarget}
                          onChange={(e) => {
                            setSelectedTransferTarget(e.target.value);
                            if (inputError) setInputError('');
                          }}
                          disabled={isProcessing}
                          className="glass-input flex-1 h-[40px] rounded-lg px-3 text-sm font-bold text-foreground bg-white/95 dark:bg-slate-900/95 border border-border focus:outline-none focus:ring-2 focus:ring-accent-blue/50 cursor-pointer"
                        >
                          {otherOptions.map((opt) => (
                            <option key={String(opt)} value={String(opt)}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <Input
                          ref={inputRef}
                          type="text"
                          value={customTransferTarget}
                          disabled={isProcessing}
                          onChange={(e) => {
                            setCustomTransferTarget(e.target.value);
                            if (inputError) setInputError('');
                          }}
                          onKeyDown={handleKeyDown}
                          placeholder={`Digita voce sostitutiva (es. DA UBICARE)...`}
                          className="glass-input h-[40px] rounded-lg px-3 text-sm font-semibold text-foreground bg-white/95 dark:bg-slate-900/95 border-border"
                        />
                      </div>
                    )}
                  </div>
                )}

                {inputError && (
                  <span className="text-accent-rose text-xs font-bold">{inputError}</span>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleClosePanel}
                    disabled={isProcessing}
                    className="glass-button h-[38px] px-3.5 rounded-lg text-xs font-bold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    Annulla
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDelete}
                    disabled={isProcessing}
                    className="action-btn action-btn-scarica h-[38px] px-4 rounded-lg text-xs font-black tracking-wider whitespace-nowrap flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-40 cursor-pointer"
                  >
                    {isProcessing ? (
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <Trash2 size={14} />
                        <span>{affectedToolsCount > 0 ? 'Trasferisci ed Elimina' : 'Elimina Voce'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default CreatableSelectField;
