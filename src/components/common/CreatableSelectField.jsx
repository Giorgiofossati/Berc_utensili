import React, { useState, useRef, useEffect, useLayoutEffect, useId, useMemo } from 'react';
import { Popover } from '@base-ui/react/popover';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Plus, Save, X, Sparkles, CornerDownLeft, 
  ChevronDown, Check, Pencil, Trash2, GitMerge, 
  AlertTriangle, ArrowRight, CheckCircle2 
} from 'lucide-react';
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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
  const [isTransferSelectOpen, setIsTransferSelectOpen] = useState(false);

  const inputRef = useRef(null);
  const triggerRef = useRef(null);
  const popupRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const selectedOptionRef = useRef(null);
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

  const hasSelectedValue = value !== null && value !== undefined && String(value).trim() !== '';

  // Centra automaticamente la tendina sull'elemento selezionato all'apertura (senza scrollare il modale padre)
  useLayoutEffect(() => {
    if (!isDropdownOpen || !hasSelectedValue) return;

    let rafId1 = null;
    let rafId2 = null;

    const centerSelectedOption = () => {
      const container = scrollContainerRef.current;
      const selectedEl = selectedOptionRef.current;

      if (!container || !selectedEl || container.clientHeight === 0) {
        return;
      }

      const containerRect = container.getBoundingClientRect();
      const itemRect = selectedEl.getBoundingClientRect();
      const itemTopInScroll = itemRect.top - containerRect.top + container.scrollTop;
      const targetScrollTop = itemTopInScroll - (container.clientHeight / 2) + (itemRect.height / 2);
      const maxScrollTop = Math.max(0, container.scrollHeight - container.clientHeight);
      container.scrollTop = Math.max(0, Math.min(targetScrollTop, maxScrollTop));
    };

    centerSelectedOption();
    rafId1 = requestAnimationFrame(() => {
      centerSelectedOption();
      rafId2 = requestAnimationFrame(centerSelectedOption);
    });

    return () => {
      if (rafId1 !== null) cancelAnimationFrame(rafId1);
      if (rafId2 !== null) cancelAnimationFrame(rafId2);
    };
  }, [isDropdownOpen, hasSelectedValue, value]);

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
          ref={triggerRef}
          type="button"
          disabled={disabled}
          aria-label={label}
          className={`glass-input w-full h-[44px] min-h-[44px] rounded-[var(--radius-control,12px)] px-3.5 text-sm flex items-center justify-between gap-2 transition-all cursor-pointer select-none outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/50 disabled:opacity-50 disabled:cursor-not-allowed ${
            hasSelectedValue ? 'font-bold text-foreground' : 'font-medium text-muted-foreground'
          } ${
            panelMode === 'rename'
              ? 'ring-2 ring-orange-500/60 border-orange-500/60'
              : panelMode === 'delete'
                ? 'ring-2 ring-rose-500/60 border-rose-500/60'
                : panelMode === 'add'
                  ? 'ring-2 ring-sky-500/60 border-sky-500/60'
                  : error
                    ? 'border-accent-rose'
                    : ''
          }`}
        >
          <span
            className={`truncate text-left flex-1 ${
              hasSelectedValue
                ? 'font-bold text-foreground'
                : 'font-normal text-muted-foreground lowercase'
            }`}
          >
            {hasSelectedValue ? String(value) : (placeholder || `seleziona ${label.toLowerCase()}...`)}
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
              ref={popupRef}
              initialFocus={popupRef}
              className="w-(--anchor-width) min-w-60 max-h-[320px] rounded-xl glass-panel border border-border bg-popover/95 backdrop-blur-xl text-popover-foreground shadow-xl ring-1 ring-foreground/10 flex flex-col overflow-hidden outline-none"
            >
              {/* CONTENITORE SCROLLABILE UNICO: "+ Crea nuova voce..." in cima e in fondo scorrono con la lista */}
              <div
                ref={scrollContainerRef}
                className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-1.5 space-y-1"
              >
                {/* TOP ACTION: + Crea nuova voce... */}
                <div className="pb-1 border-b border-border/50">
                  <button
                    type="button"
                    onClick={handleOpenAdd}
                    className="w-full min-h-[44px] px-2.5 py-1.5 rounded-lg bg-sky-500/5 text-accent-blue hover:bg-accent-blue/12 font-black text-xs uppercase tracking-wider flex items-center gap-2 transition-colors cursor-pointer text-left"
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
                  className="space-y-1"
                >
                  {availableOptions.length === 0 ? (
                    <div className="px-3 py-4 text-center app-body text-xs text-muted-foreground">
                      Nessuna voce disponibile. Usa &ldquo;+ Crea nuova voce&rdquo; per inserirne una.
                    </div>
                  ) : (
                    availableOptions.map((opt) => {
                      const strOpt = String(opt);
                      const isSelected = hasSelectedValue && strOpt.trim().toLowerCase() === String(value).trim().toLowerCase();

                      if (isSelected) {
                        return (
                          <div
                            key={strOpt}
                            ref={selectedOptionRef}
                            role="option"
                            aria-selected={true}
                            className="w-full min-h-[44px] rounded-lg px-2.5 py-1.5 bg-sky-500/12 dark:bg-sky-500/20 border border-sky-500/35 text-sky-900 dark:text-sky-100 flex items-center justify-between gap-2 shadow-2xs"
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
                          className="w-full min-h-[44px] rounded-lg px-2.5 py-2 text-sm font-bold text-foreground hover:bg-slate-100 dark:hover:bg-slate-800/80 flex items-center justify-between gap-2 transition-colors cursor-pointer text-left"
                        >
                          <span className="truncate">{strOpt}</span>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* BOTTOM ACTION: + Crea nuova voce... (in fondo alla lista, scorre con gli elementi) */}
                {availableOptions.length > 0 && (
                  <div className="pt-1 border-t border-border/50">
                    <button
                      type="button"
                      onClick={handleOpenAdd}
                      className="w-full min-h-[44px] px-2.5 py-1.5 rounded-lg bg-sky-500/5 text-accent-blue hover:bg-accent-blue/12 font-black text-xs uppercase tracking-wider flex items-center gap-2 transition-colors cursor-pointer text-left"
                    >
                      <div className="w-6 h-6 rounded-md bg-accent-blue/15 flex items-center justify-center shrink-0">
                        <Plus size={14} className="text-accent-blue" />
                      </div>
                      <span>+ Crea nuova voce...</span>
                    </button>
                  </div>
                )}
              </div>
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
      {/* POPOVER OPERATIVO ANCORATO AL CAMPO (CREA / RINOMINA / ELIMINA)       */}
      {/* Allineato al campo in modifica per mantenere il contesto visivo,      */}
      {/* più largo della singola colonna su desktop e full-width su mobile     */}
      {/* ===================================================================== */}
      <Popover.Root
        open={Boolean(panelMode)}
        onOpenChange={(open) => {
          if (!open && !isTransferSelectOpen) handleClosePanel();
        }}
      >
        <Popover.Portal>
          <Popover.Positioner
            anchor={triggerRef}
            side="bottom"
            sideOffset={8}
            align="start"
            collisionPadding={12}
            className="isolate z-50"
          >
            {panelMode === 'add' && (
              <Popover.Popup
                id={panelId}
                className="w-[min(460px,calc(100vw-1.5rem))] max-h-[min(80dvh,var(--available-height))] overflow-y-auto custom-scrollbar rounded-2xl glass-panel border border-sky-500/40 bg-popover/98 backdrop-blur-2xl text-popover-foreground shadow-2xl ring-1 ring-sky-500/20 outline-none"
              >
                {/* Header Crea */}
                <div className="flex items-start justify-between gap-3 p-4 sm:p-5 pb-3.5 border-b border-border/60 bg-sky-500/5">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-accent-blue shrink-0 mt-0.5">
                      <Sparkles size={16} />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center flex-wrap gap-2">
                        <span className="text-xs font-black uppercase tracking-wider text-sky-700 dark:text-sky-300">
                          Nuova voce
                        </span>
                        <span className="app-caption px-2 py-0.5 rounded-md bg-sky-500/12 border border-sky-500/25 text-sky-700 dark:text-sky-300">
                          {label}
                        </span>
                      </div>
                      <h3 className="app-h3 text-foreground font-black leading-snug">
                        Aggiungi in {label}
                      </h3>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleClosePanel}
                    disabled={isProcessing}
                    className="w-9 h-9 rounded-xl flex items-center justify-center bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
                    title="Annulla e chiudi"
                    aria-label="Annulla e chiudi"
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* Body Crea */}
                <div className="p-4 sm:p-5 space-y-3">
                  <div className="space-y-1.5">
                    <label className="app-label text-foreground">
                      Nome nuova voce
                    </label>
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
                      placeholder={customPlaceholder || `digita nuova voce per ${label.toLowerCase()}...`}
                      className={`glass-input h-11 min-h-[44px] rounded-xl px-3.5 text-sm font-semibold text-foreground placeholder:font-normal placeholder:lowercase bg-white/90 dark:bg-slate-900/90 border-sky-300 dark:border-sky-700/80 focus-visible:ring-2 focus-visible:ring-accent-blue/50 shadow-inner ${
                        inputError ? 'border-accent-rose ring-1 ring-accent-rose' : ''
                      }`}
                    />
                    {inputError && (
                      <span className="block text-accent-rose text-xs font-bold">{inputError}</span>
                    )}
                  </div>

                  <p className="app-body text-muted-foreground text-xs leading-relaxed flex items-center gap-1.5">
                    <CornerDownLeft size={13} className="opacity-70 shrink-0" />
                    <span>Premi Invio per creare e selezionare subito la nuova voce.</span>
                  </p>
                </div>

                {/* Footer Crea */}
                <div className="px-4 sm:px-5 py-3.5 bg-slate-50/70 dark:bg-slate-900/60 border-t border-border/60 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleClosePanel}
                    disabled={isProcessing}
                    className="glass-button h-11 min-h-[44px] px-4 rounded-xl text-xs font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    Annulla
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveNew}
                    disabled={isProcessing || !inputValue.trim()}
                    className="action-btn action-btn-carica h-11 min-h-[44px] px-5 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap flex items-center justify-center gap-2 shadow-sm disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                  >
                    <Plus size={15} />
                    <span>Crea voce</span>
                  </button>
                </div>
              </Popover.Popup>
            )}

            {panelMode === 'rename' && (() => {
              const isHighImpact = affectedToolsCount > 0;
              const trimmedNew = (inputValue || '').trim();
              const hasDiff = Boolean(trimmedNew && trimmedNew !== targetOption);

              return (
                <Popover.Popup
                  id={panelId}
                  className={`w-[min(460px,calc(100vw-1.5rem))] max-h-[min(80dvh,var(--available-height))] overflow-y-auto custom-scrollbar rounded-2xl glass-panel border bg-popover/98 backdrop-blur-2xl text-popover-foreground shadow-2xl ring-1 outline-none ${
                    isHighImpact
                      ? 'border-orange-500/50 ring-orange-500/25'
                      : 'border-sky-500/40 ring-sky-500/20'
                  }`}
                >
                  {/* Header Rinomina */}
                  <div
                    className={`flex items-start justify-between gap-3 p-4 sm:p-5 pb-3.5 border-b border-border/60 ${
                      isHighImpact ? 'bg-orange-500/8' : 'bg-sky-500/5'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${
                          isHighImpact
                            ? 'bg-orange-500/15 border-orange-500/35 text-orange-600 dark:text-orange-400'
                            : 'bg-sky-500/15 border-sky-500/30 text-accent-blue'
                        }`}
                      >
                        <Pencil size={16} />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center flex-wrap gap-2">
                          <span
                            className={`text-xs font-black uppercase tracking-wider ${
                              isHighImpact
                                ? 'text-orange-700 dark:text-orange-300'
                                : 'text-sky-700 dark:text-sky-300'
                            }`}
                          >
                            Rinomina {label}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full border text-xs font-black inline-flex items-center gap-1 whitespace-nowrap ${
                              isHighImpact
                                ? 'bg-orange-500/20 border-orange-500/45 text-orange-800 dark:text-orange-200'
                                : 'bg-sky-500/15 border-sky-500/30 text-sky-700 dark:text-sky-300'
                            }`}
                          >
                            {isHighImpact && <AlertTriangle size={12} className="shrink-0" />}
                            <span>{affectedToolsCount} {affectedToolsCount === 1 ? 'utensile' : 'utensili'}</span>
                          </span>
                        </div>
                        <h3 className="app-h3 text-foreground font-black leading-snug break-words">
                          &ldquo;{targetOption}&rdquo;
                        </h3>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleClosePanel}
                      disabled={isProcessing}
                      className="w-9 h-9 rounded-xl flex items-center justify-center bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
                      title="Annulla e chiudi"
                      aria-label="Annulla e chiudi"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  {/* Body Rinomina */}
                  <div className="p-4 sm:p-5 space-y-3.5">
                    {/* Callout Arancione di Attenzione / Auto-Merge */}
                    {mergeTargetMatch ? (
                      <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
                        <GitMerge size={16} className="shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                        <p className="app-body text-xs sm:text-sm leading-relaxed">
                          <strong>Unione automatica:</strong> la voce <strong>&ldquo;{mergeTargetMatch}&rdquo;</strong> esiste già. Confermando, {affectedToolsCount === 1 ? "l'utensile verrà unito" : `tutti i ${affectedToolsCount} utensili verranno uniti`} sotto <strong>&ldquo;{mergeTargetMatch}&rdquo;</strong>.
                        </p>
                      </div>
                    ) : isHighImpact ? (
                      <div className="p-3 rounded-xl bg-orange-500/15 border border-orange-500/40 flex items-start gap-2.5 text-orange-900 dark:text-orange-200">
                        <AlertTriangle size={16} className="shrink-0 text-orange-600 dark:text-orange-400 mt-0.5" />
                        <p className="app-body text-xs sm:text-sm leading-relaxed">
                          {affectedToolsCount > 1 ? (
                            <>
                              <strong>Attenzione, modifica condivisa:</strong> cambiando questo nome verranno aggiornati automaticamente tutti i <strong>{affectedToolsCount} utensili</strong> collegati nel database.
                            </>
                          ) : (
                            <>
                              <strong>Modifica nel database:</strong> questo nome verrà aggiornato sull&rsquo;utensile collegato a catalogo.
                            </>
                          )}
                        </p>
                      </div>
                    ) : null}

                    {/* Input Nuovo Nome */}
                    <div className="space-y-2">
                      <label className="app-label text-foreground">
                        Nuovo nome
                      </label>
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
                        placeholder={`nuovo nome per "${targetOption.toLowerCase()}"...`}
                        className={`glass-input h-11 min-h-[44px] rounded-xl px-3.5 text-sm font-semibold text-foreground placeholder:font-normal placeholder:lowercase bg-white/90 dark:bg-slate-900/90 shadow-inner ${
                          isHighImpact
                            ? 'border-orange-400/60 dark:border-orange-500/50 focus-visible:ring-2 focus-visible:ring-orange-500/50'
                            : 'border-sky-300 dark:border-sky-700/80 focus-visible:ring-2 focus-visible:ring-accent-blue/50'
                        } ${inputError ? 'border-accent-rose ring-1 ring-accent-rose' : ''}`}
                      />

                      {hasDiff && (
                        <div className="px-3 py-2 rounded-xl bg-black/5 dark:bg-white/5 border border-border/60 flex items-center flex-wrap gap-2 text-xs sm:text-sm">
                          <span className="app-caption text-muted-foreground line-through">
                            {targetOption}
                          </span>
                          <ArrowRight size={14} className="text-orange-500 shrink-0" />
                          <span className="font-black text-orange-700 dark:text-orange-300 break-words">
                            {mergeTargetMatch || trimmedNew}
                          </span>
                        </div>
                      )}

                      {inputError && (
                        <span className="block text-accent-rose text-xs font-bold">{inputError}</span>
                      )}
                    </div>
                  </div>

                  {/* Footer Rinomina */}
                  <div className="px-4 sm:px-5 py-3.5 bg-slate-50/70 dark:bg-slate-900/60 border-t border-border/60 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
                    <button
                      type="button"
                      onClick={handleClosePanel}
                      disabled={isProcessing}
                      className="glass-button h-11 min-h-[44px] px-4 rounded-xl text-xs font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    >
                      Annulla
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmRename}
                      disabled={isProcessing || !hasDiff}
                      className={`action-btn h-11 min-h-[44px] px-5 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap flex items-center justify-center gap-2 shadow-sm disabled:opacity-40 disabled:pointer-events-none cursor-pointer ${
                        isHighImpact ? 'action-btn-order' : 'action-btn-carica'
                      }`}
                    >
                      {isProcessing ? (
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <>
                          {mergeTargetMatch ? <GitMerge size={15} /> : <Save size={15} />}
                          <span>
                            {mergeTargetMatch
                              ? `Unisci (${affectedToolsCount})`
                              : isHighImpact
                                ? `Aggiorna (${affectedToolsCount})`
                                : 'Salva'}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </Popover.Popup>
              );
            })()}

            {panelMode === 'delete' && (
              <Popover.Popup
                id={panelId}
                className="w-[min(460px,calc(100vw-1.5rem))] max-h-[min(80dvh,var(--available-height))] overflow-y-auto custom-scrollbar rounded-2xl glass-panel border border-rose-500/45 bg-popover/98 backdrop-blur-2xl text-popover-foreground shadow-2xl ring-1 ring-rose-500/20 outline-none"
              >
                {/* Header Elimina */}
                <div className="flex items-start justify-between gap-3 p-4 sm:p-5 pb-3.5 border-b border-border/60 bg-rose-500/8">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center text-accent-rose shrink-0 mt-0.5">
                      <Trash2 size={16} />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center flex-wrap gap-2">
                        <span className="text-xs font-black uppercase tracking-wider text-rose-700 dark:text-rose-300">
                          Elimina {label}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/35 text-rose-700 dark:text-rose-200 text-xs font-black whitespace-nowrap">
                          {affectedToolsCount} {affectedToolsCount === 1 ? 'utensile' : 'utensili'}
                        </span>
                      </div>
                      <h3 className="app-h3 text-foreground font-black leading-snug break-words">
                        &ldquo;{targetOption}&rdquo;
                      </h3>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleClosePanel}
                    disabled={isProcessing}
                    className="w-9 h-9 rounded-xl flex items-center justify-center bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
                    title="Annulla e chiudi"
                    aria-label="Annulla e chiudi"
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* Body Elimina */}
                <div className="p-4 sm:p-5 space-y-3.5">
                  {affectedToolsCount === 0 ? (
                    <p className="app-body text-sm text-muted-foreground leading-relaxed">
                      Nessun utensile a catalogo utilizza <strong className="text-foreground">&ldquo;{targetOption}&rdquo;</strong>. Puoi rimuoverla subito senza impattare alcun record.
                    </p>
                  ) : (
                    <div className="space-y-3.5">
                      <div className="p-3 rounded-xl bg-rose-500/10 dark:bg-rose-500/15 border border-rose-500/35 flex items-start gap-2.5 text-rose-900 dark:text-rose-200">
                        <AlertTriangle size={16} className="text-accent-rose shrink-0 mt-0.5" />
                        <p className="app-body text-xs sm:text-sm leading-relaxed">
                          Scegli dove trasferire {affectedToolsCount === 1 ? "l'utensile associato" : <>i <strong>{affectedToolsCount} utensili</strong> associati</>} prima di eliminare <strong>&ldquo;{targetOption}&rdquo;</strong>, così nessun articolo resterà orfano nei filtri.
                        </p>
                      </div>

                      {/* Segmented Control modalità trasferimento */}
                      {otherOptions.length > 0 && (
                        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/5 dark:bg-white/5 border border-border/60">
                          <button
                            type="button"
                            onClick={() => {
                              setTransferMode('existing');
                              setInputError('');
                            }}
                            className={`h-10 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer truncate ${
                              transferMode === 'existing'
                                ? 'bg-background text-foreground shadow-xs border border-border/70'
                                : 'text-muted-foreground hover:text-foreground border border-transparent'
                            }`}
                          >
                            Voce esistente
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTransferMode('new');
                              setInputError('');
                            }}
                            className={`h-10 px-3 rounded-lg text-xs font-bold transition-all cursor-pointer truncate ${
                              transferMode === 'new'
                                ? 'bg-background text-foreground shadow-xs border border-border/70'
                                : 'text-muted-foreground hover:text-foreground border border-transparent'
                            }`}
                          >
                            + Nuova voce
                          </button>
                        </div>
                      )}

                      {transferMode === 'existing' && otherOptions.length > 0 ? (
                        <div className="space-y-1.5">
                          <label className="app-label text-foreground flex items-center gap-1.5">
                            <ArrowRight size={13} className="text-accent-rose shrink-0" />
                            <span>Trasferisci gli utensili in</span>
                          </label>
                          <Select
                            open={isTransferSelectOpen}
                            onOpenChange={setIsTransferSelectOpen}
                            value={selectedTransferTarget || undefined}
                            onValueChange={(val) => {
                              setSelectedTransferTarget(val);
                              if (inputError) setInputError('');
                            }}
                            disabled={isProcessing}
                          >
                            <SelectTrigger className="glass-input w-full h-11 min-h-[44px] rounded-xl px-3.5 text-sm font-bold text-foreground flex items-center justify-between cursor-pointer data-placeholder:*:text-muted-foreground data-placeholder:*:font-normal data-placeholder:*:lowercase">
                              <SelectValue placeholder="seleziona destinazione..." />
                            </SelectTrigger>
                            <SelectContent
                              alignItemWithTrigger={false}
                              className="glass-panel bg-popover/95 backdrop-blur-xl max-h-[240px]"
                            >
                              {otherOptions.map((opt) => (
                                <SelectItem
                                  key={String(opt)}
                                  value={String(opt)}
                                  className="cursor-pointer font-bold min-h-[38px]"
                                >
                                  {String(opt)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <label className="app-label text-foreground flex items-center gap-1.5">
                            <ArrowRight size={13} className="text-accent-rose shrink-0" />
                            <span>Nuova voce di destinazione</span>
                          </label>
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
                            placeholder="es. da ubicare..."
                            className="glass-input h-11 min-h-[44px] rounded-xl px-3.5 text-sm font-semibold text-foreground placeholder:font-normal placeholder:lowercase bg-white/95 dark:bg-slate-900/95 border-border"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {inputError && (
                    <span className="block text-accent-rose text-xs font-bold">{inputError}</span>
                  )}
                </div>

                {/* Footer Elimina */}
                <div className="px-4 sm:px-5 py-3.5 bg-slate-50/70 dark:bg-slate-900/60 border-t border-border/60 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleClosePanel}
                    disabled={isProcessing}
                    className="glass-button h-11 min-h-[44px] px-4 rounded-xl text-xs font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    Annulla
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDelete}
                    disabled={isProcessing}
                    className="action-btn action-btn-scarica h-11 min-h-[44px] px-5 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap flex items-center justify-center gap-2 shadow-sm disabled:opacity-40 cursor-pointer"
                  >
                    {isProcessing ? (
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <Trash2 size={15} />
                        <span>{affectedToolsCount > 0 ? 'Trasferisci ed Elimina' : 'Elimina Voce'}</span>
                      </>
                    )}
                  </button>
                </div>
              </Popover.Popup>
            )}
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
};

export default CreatableSelectField;
