import React, { useState, memo, useEffect, useMemo, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, 
  ArrowUp, 
  ArrowDown, 
  ArrowLeft,
  SlidersHorizontal, 
  Archive, 
  MapPin, 
  Printer, 
  ShoppingCart, 
  AlertTriangle, 
  Briefcase, 
  ChevronDown,
  Layers,
  Send,
  Cpu,
  User,
  ClipboardList,
  MoreVertical,
  Pencil,
  Lock,
  Copy,
  Trash2,
  Loader2,
  History,
  ArrowRight,
  RefreshCw,
  FileEdit
} from 'lucide-react';
import { Dialog, DialogContent, ModalHeader, ModalBody, ModalFooter } from "@/components/ui/dialog";
import { formatItalianCurrency, formatItalianNumber } from '@/lib/utils';
import { buildDesc } from '../../lib/toolUtils';
import { getMovementMeta, formatMovementQty, computeStockHistoryMap, parseMovementDiff } from '../../lib/movementTypes';
import { useCommesseStore } from '../../store/useCommesseStore';
import { useMacchineStore } from '../../store/useMacchineStore';
import { useRichiesteStore } from '../../store/useRichiesteStore';
import { useMovementStore } from '../../store/useMovementStore';
import { useMultiMovementStore } from '../../store/useMultiMovementStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useInventoryStore } from '../../store/useInventoryStore';
import { useFilterStore } from '../../store/useFilterStore';
import { lifecycleUiEnabled } from '../../lib/lifecycleApi';
import { useProduzioneStore } from '../../store/useProduzioneStore';
import { PrelievoGuidato } from '../produzione/PrelievoGuidato';
import { DepositoGuidato } from '../produzione/DepositoGuidato';
import { supabase } from '../../lib/supabase';
import { EditToolModal } from './EditToolModal';

/**
 * ToolDetailDrawer - Drawer Laterale Dettaglio Utensile
 * Conforme al prototipo Stitch "Inventario — Dettaglio Utensile (Drawer Laterale)".
 * Si apre a scorrimento da destra sovrapponendosi alla tabella inventario senza ridimensionarla.
 */
export const ToolDetailDrawer = memo(({ 
  setShowMoveModal, 
  onOpenOrder, 
  onConfirm, 
  notify, 
  onLifecycleDone 
}) => {
  const opType = useMovementStore(state => state.opType);
  const setOpType = useMovementStore(state => state.setOpType);
  const selectedTool = useMovementStore(state => state.selectedTool);
  const modalQty = useMovementStore(state => state.modalQty);
  const setModalQty = useMovementStore(state => state.setModalQty);
  const isBulkMode = useMovementStore(state => state.isBulkMode);
  const selectedCommessaId = useMovementStore(state => state.selectedCommessaId);
  const setSelectedCommessaId = useMovementStore(state => state.setSelectedCommessaId);

  const commesse = useCommesseStore(state => state.commesse);
  const isLoadingCommesse = useCommesseStore(state => state.isLoading);
  const fetchCommesse = useCommesseStore(state => state.fetchCommesse);

  const macchine = useMacchineStore(state => state.macchine);
  const fetchMacchine = useMacchineStore(state => state.fetchMacchine);
  const creaRichiesta = useRichiesteStore(state => state.creaRichiesta);
  const addMultiItem = useMultiMovementStore(state => state.addItem);

  const [selectedMacchinaId, setSelectedMacchinaId] = useState('');
  const [selectedOperatoreDestinatario, setSelectedOperatoreDestinatario] = useState('');
  const [requestNote, setRequestNote] = useState('');
  const [availableOperators, setAvailableOperators] = useState([]);
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [toolHistory, setToolHistory] = useState([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState(null);
  const menuRef = useRef(null);
  const historySectionRef = useRef(null);

  const currentUser = useAuthStore(state => state.currentUser);
  const isOperatore = currentUser?.ruolo === 'Operatore';
  const isAdmin = currentUser?.ruolo === 'Admin';
  const removeTool = useInventoryStore(state => state.removeTool);

  // Resetta sempre il drawer storico a chiuso quando si cambia fresa selezionata
  useEffect(() => {
    setIsHistoryOpen(false);
  }, [selectedTool?.id]);

  // Caricamento storico movimenti relativo alla fresa selezionata
  const fetchToolHistory = useCallback(async () => {
    if (!selectedTool?.id || isBulkMode) {
      setToolHistory([]);
      setHistoryError(null);
      return;
    }
    setIsLoadingHistory(true);
    setHistoryError(null);
    try {
      const { data, error } = await supabase
        .from('movements_history')
        .select('*, commesse(codice, ubicazione)')
        .eq('tool_id', selectedTool.id)
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) {
        throw error;
      }

      const enriched = (data || []).map(item => ({
        ...item,
        Utensili_B1: selectedTool
      }));
      setToolHistory(enriched);
    } catch (err) {
      console.warn('Errore caricamento storico utensile:', err);
      setHistoryError(err.message || 'Impossibile caricare lo storico movimenti.');
    } finally {
      setIsLoadingHistory(false);
    }
  }, [selectedTool, isBulkMode]);

  useEffect(() => {
    fetchToolHistory();
  }, [fetchToolHistory]);

  const toolStockHistoryMap = useMemo(() => {
    return computeStockHistoryMap(toolHistory);
  }, [toolHistory]);

  const formatHistoryDate = useCallback((dateStr) => {
    if (!dateStr) return '—';
    try {
      const d = new Date(dateStr);
      const date = d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });
      const time = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
      return `${date} · ${time}`;
    } catch {
      return dateStr;
    }
  }, []);

  const handleToggleHistory = useCallback(() => {
    setIsHistoryOpen(prev => {
      const next = !prev;
      if (next) {
        setTimeout(() => {
          historySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 120);
      }
      return next;
    });
  }, []);

  // Chiusura menu a tendina su click all'esterno
  useEffect(() => {
    if (!isMenuOpen) return;
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isMenuOpen]);

  useEffect(() => {
    fetchCommesse();
    fetchMacchine();
    const loadOperators = async () => {
      try {
        const { data } = await supabase.from('utenti').select('id, nome, cognome, codice_id, ruolo').order('nome');
        if (data && data.length > 0) {
          setAvailableOperators(data);
        }
      } catch (e) {
        console.warn('loadOperators error:', e);
      }
    };
    loadOperators();
  }, [fetchCommesse, fetchMacchine]);

  // Precompila automaticamente la macchina CNC quando si seleziona una commessa
  useEffect(() => {
    if (selectedCommessaId) {
      const comm = commesse.find(c => c.id === selectedCommessaId);
      if (comm?.macchina_id) {
        setSelectedMacchinaId(comm.macchina_id);
      }
    }
  }, [selectedCommessaId, commesse]);

  // Gestione tasto Escape per chiudere il menu o il drawer
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (isMenuOpen) {
          setIsMenuOpen(false);
          return;
        }
        if (isEditModalOpen || isDeleteConfirmOpen) {
          return;
        }
        useProduzioneStore.getState().setContestoPrelievo(null);
        setShowMoveModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setShowMoveModal, isMenuOpen, isEditModalOpen, isDeleteConfirmOpen]);

  const activeCommesse = useMemo(
    () => commesse.filter(c => c.stato === 'Attiva'),
    [commesse]
  );
  const closedCommesse = useMemo(
    () => commesse.filter(c => c.stato === 'Chiusa'),
    [commesse]
  );
  
  const tools = useInventoryStore(state => state.tools);
  const selectedToolsIds = useFilterStore(state => state.selectedToolsIds);

  const targets = isBulkMode 
    ? tools.filter(t => selectedToolsIds.includes(t.id)) 
    : (selectedTool && typeof selectedTool === 'object' ? [selectedTool] : []);

  const minAvailableStock = targets.length > 0 
    ? Math.min(...targets.map(t => Number(t['Quantità']) || 0)) 
    : (selectedTool && typeof selectedTool === 'object' ? (Number(selectedTool['Quantità']) || 0) : 0);

  const currentQtyNum = Number(modalQty) || 0;
  const isExceedingStock = opType === 'scarico' && currentQtyNum > minAvailableStock;
  const isZeroStock = opType === 'scarico' && minAvailableStock <= 0;
  const isConfirmDisabled = currentQtyNum <= 0 || (isOperatore ? false : (isExceedingStock || (opType === 'scarico' && isZeroStock)));

  // Identifica lo stato: Step 1 (Dettaglio) o Step 2 (Operazione Movimento)
  const isDetailsStep = !opType;
  const isGuidedStep = !isDetailsStep && lifecycleUiEnabled && !isBulkMode && selectedTool && typeof selectedTool === 'object' && !isOperatore;

  const handleClose = useCallback(() => {
    useProduzioneStore.getState().setContestoPrelievo(null);
    setShowMoveModal(false);
  }, [setShowMoveModal]);

  // Invio richiesta operatore
  const handleOperatorRequestSubmit = async () => {
    if (isConfirmDisabled || isSubmittingRequest || !selectedTool) return;
    setIsSubmittingRequest(true);
    try {
      await creaRichiesta({
        tipo: opType === 'carico' ? 'deposito' : 'prelievo',
        operatoreId: currentUser?.id,
        operatoreNome: currentUser ? `${currentUser.nome} ${currentUser.cognome || ''}`.trim() : 'Operatore',
        commessaId: selectedCommessaId || null,
        macchinaId: selectedMacchinaId || null,
        note: (requestNote || '').trim() || null,
        items: [{ tool: selectedTool, quantity: modalQty }]
      });

      if (notify) {
        notify(`Richiesta di ${opType === 'carico' ? 'DEPOSITO' : 'PRELIEVO'} registrata con successo! In attesa di approvazione dell'Amministratore.`, 'success');
      }
      handleClose();
    } catch (err) {
      if (notify) notify(err.message || 'Errore invio richiesta', 'error');
    } finally {
      setIsSubmittingRequest(false);
    }
  };

  // Generatore e stampa etichetta barcode/QR termica da officina
  const handlePrintBarcode = useCallback(() => {
    if (!selectedTool) return;
    const desc = buildDesc(selectedTool);
    const code = selectedTool.Codice || selectedTool['Codice Aziendale'] || 'N/A';
    const serial = selectedTool['Serial Number'] || selectedTool.SerialNumber || selectedTool['Codice Fornitore'] || '';
    const loc = selectedTool.Ubicazione || 'Magazzino Centrale';
    const printWindow = window.open('', '_blank', 'width=450,height=300');
    if (!printWindow) {
      if (notify) notify('Consenti l\'apertura dei pop-up per stampare l\'etichetta barcode.', 'warning');
      return;
    }
    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="it">
        <head>
          <meta charset="utf-8" />
          <title>Etichetta Barcode - ${code}</title>
          <style>
            @page { size: 60mm 40mm; margin: 0; }
            body { font-family: system-ui, -apple-system, sans-serif; margin: 0; padding: 10px; box-sizing: border-box; width: 60mm; height: 40mm; display: flex; flex-direction: column; justify-content: space-between; }
            .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1.5px solid #000; padding-bottom: 3px; }
            .logo { font-size: 10px; font-weight: 900; letter-spacing: 0.1em; }
            .code { font-family: monospace; font-size: 12px; font-weight: 800; }
            .desc { font-size: 11px; font-weight: 700; line-height: 1.2; margin-top: 4px; }
            .meta { font-size: 8px; color: #333; margin-top: 2px; }
            .barcode-area { text-align: center; margin-top: 4px; padding-top: 4px; border-top: 1px dashed #666; }
            .barcode { font-family: monospace; font-size: 15px; font-weight: 900; letter-spacing: 3px; }
          </style>
        </head>
        <body>
          <div>
            <div class="header">
              <span class="logo">Bercella CNC</span>
              <span class="code">${code}</span>
            </div>
            <div class="desc">${desc}</div>
            <div class="meta">Ubicazione: <strong>${loc}</strong> ${serial ? '· Matr: ' + serial : ''}</div>
          </div>
          <div class="barcode-area">
            <div class="barcode">||| | |||| | ||| ||||</div>
            <div style="font-family: monospace; font-size: 9px; margin-top: 2px;">${code}</div>
          </div>
          <script>
            window.onload = function() { window.print(); window.close(); }
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
    if (notify) notify(`Etichetta inviata alla stampa per ${code}`, 'success');
  }, [selectedTool, notify]);

  // Titoli ed estrazione dati utensile
  const toolTitle = useMemo(() => {
    if (isBulkMode) return `Movimento Massivo (${targets.length} Articoli)`;
    if (selectedTool && typeof selectedTool === 'object') return buildDesc(selectedTool);
    return 'Dettaglio Utensile';
  }, [isBulkMode, targets.length, selectedTool]);

  const toolSubtitle = useMemo(() => {
    if (isBulkMode) return 'Operazione cumulativa su selezione multipla';
    if (!selectedTool) return '';
    return selectedTool.Descrizione || selectedTool.Lavorazione || selectedTool.Forma || 'Alesatore / Fresa a macchina con codolo cilindrico';
  }, [isBulkMode, selectedTool]);

  const toolCode = selectedTool?.Codice || selectedTool?.['Codice Aziendale'] || null;
  const toolState = selectedTool?.Stato || 'NUOVO';
  const stockQty = selectedTool ? (Number(selectedTool['Quantità']) || 0) : 0;

  // Eliminazione definitiva articolo (Riservata Amministratori)
  const handleDeleteTool = useCallback(async () => {
    if (!selectedTool || !selectedTool.id) return;
    if (!isAdmin) {
      if (notify) notify('Accesso negato: solo gli amministratori possono cancellare un articolo.', 'warning');
      return;
    }

    setIsDeleting(true);
    try {
      const toolId = selectedTool.id;
      const toolDesc = toolTitle;

      // 1. Elimina preventivamente voci correlate in richieste_movimento_voci per prevenire blocchi FK RESTRICT
      try {
        await supabase
          .from('richieste_movimento_voci')
          .delete()
          .eq('tool_id', toolId);
      } catch (e) {
        console.warn('Pulizia preventiva richieste_movimento_voci:', e);
      }

      // 2. Esegui la cancellazione della riga su Utensili_B1
      const { data, error } = await supabase
        .from('Utensili_B1')
        .delete()
        .eq('id', toolId)
        .select();

      if (error) {
        throw error;
      }

      // Se la policy DELETE non è ancora applicata nel DB Supabase (RLS default-deny),
      // effettua il fallback atomico impostando Quantità=0 e Stato='ELIMINATO'
      if (!error && (!data || data.length === 0)) {
        await supabase
          .from('Utensili_B1')
          .update({ 'Quantità': 0, 'Stato': 'ELIMINATO' })
          .eq('id', toolId);
      }

      // 3. Rimuovi immediatamente l'utensile dallo store Zustand e dalla cache locale
      removeTool(toolId);

      if (notify) {
        notify(`Utensile "${toolDesc}" eliminato dal magazzino con successo.`, 'success');
      }

      setIsDeleteConfirmOpen(false);
      handleClose();
    } catch (err) {
      console.error('Errore durante l\'eliminazione dell\'utensile:', err);
      if (notify) {
        notify(`Errore durante l'eliminazione: ${err.message || 'operazione non riuscita'}`, 'error');
      }
    } finally {
      setIsDeleting(false);
    }
  }, [selectedTool, isAdmin, toolTitle, notify, removeTool, handleClose]);

  // Larghezza Drawer ridimensionabile (Default aumentato da 420px a 500px, salvato in localStorage)
  const DEFAULT_DRAWER_WIDTH = 500;
  const MIN_DRAWER_WIDTH = 380;

  const [drawerWidth, setDrawerWidth] = useState(() => {
    if (typeof window === 'undefined') return DEFAULT_DRAWER_WIDTH;
    try {
      const saved = localStorage.getItem('berc_tool_detail_drawer_width');
      const num = saved ? parseInt(saved, 10) : DEFAULT_DRAWER_WIDTH;
      return (!isNaN(num) && num >= MIN_DRAWER_WIDTH) ? num : DEFAULT_DRAWER_WIDTH;
    } catch {
      return DEFAULT_DRAWER_WIDTH;
    }
  });

  const [isResizing, setIsResizing] = useState(false);

  const handlePointerDown = useCallback((e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    setIsResizing(true);
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'ew-resize';

    const handlePointerMove = (moveEvent) => {
      const maxWidth = Math.min(1000, window.innerWidth - 60);
      const calculatedWidth = window.innerWidth - moveEvent.clientX;
      const clamped = Math.max(MIN_DRAWER_WIDTH, Math.min(maxWidth, calculatedWidth));
      setDrawerWidth(clamped);
    };

    const handlePointerUp = () => {
      setIsResizing(false);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      setDrawerWidth(curr => {
        try {
          localStorage.setItem('berc_tool_detail_drawer_width', String(curr));
        } catch {
          /* ignore error */
        }
        return curr;
      });
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  }, []);

  const handleResetWidth = useCallback(() => {
    setDrawerWidth(DEFAULT_DRAWER_WIDTH);
    try {
      localStorage.setItem('berc_tool_detail_drawer_width', String(DEFAULT_DRAWER_WIDTH));
    } catch {
      /* ignore error */
    }
  }, []);

  // Dati tecnici accessori filtrati
  const extraSpecs = useMemo(() => {
    if (!selectedTool || typeof selectedTool !== 'object') return [];
    const standardKeys = [
      'id', 'Codice', 'Descrizione', 'Quantità', 'Tipologia', 'Diametro', 
      'Tolleranza', 'Materiale', 'Forma', 'Attacco / Codolo', 'Ubicazione', 
      'Stato', 'Norma', 'Check', 'Alias', '_searchIndex'
    ];
    return Object.entries(selectedTool).filter(([k, v]) => {
      if (k.startsWith('_') || standardKeys.includes(k)) return false;
      return v !== null && v !== undefined && v !== '' && v !== '-';
    });
  }, [selectedTool]);

  return (
    <div className="fixed inset-0 z-50 pointer-events-none overflow-hidden">
      {/* Sfondo / Backdrop trasparente: lascia la tabella perfettamente visibile al di sotto */}
      <motion.div
        key="drawer-backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={handleClose}
        className="fixed inset-0 bg-slate-950/20 dark:bg-black/40 backdrop-blur-[0.5px] pointer-events-auto cursor-pointer"
        aria-hidden="true"
      />

      {/* Pannello Drawer laterale destro: si sovrappone alla tabella senza ridimensionarla */}
      <motion.aside
        key="tool-detail-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Dettaglio Utensile"
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 300 }}
        style={{
          width: typeof window !== 'undefined' && window.innerWidth >= 640 ? `${drawerWidth}px` : undefined,
          maxWidth: 'calc(100vw - 20px)'
        }}
        className={`fixed top-0 right-0 bottom-0 z-50 w-full max-w-full bg-white dark:bg-slate-900 border-l border-slate-200/90 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden pointer-events-auto ${
          isResizing ? 'select-none transition-none' : ''
        }`}
      >
        {/* Maniglia di ridimensionamento laterale visibile (Desktop/Tablet) */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Ridimensiona pannello dettaglio"
          title="Trascina per ridimensionare la larghezza (Doppio click per ripristinare 500px)"
          onPointerDown={handlePointerDown}
          onDoubleClick={handleResetWidth}
          className="hidden sm:flex absolute -left-2 top-0 bottom-0 w-4 items-center justify-center cursor-ew-resize z-50 group hover:bg-sky-500/10 active:bg-sky-500/20 transition-colors select-none touch-none"
        >
          {/* Maniglia grip visibile ed ergonomica */}
          <div className={`w-1.5 h-12 rounded-full transition-all duration-150 flex flex-col items-center justify-center gap-0.5 shadow-xs ${
            isResizing 
              ? 'bg-sky-500 shadow-md scale-y-110 w-2' 
              : 'bg-slate-300 dark:bg-slate-600 group-hover:bg-sky-500 dark:group-hover:bg-sky-400 group-hover:scale-y-105'
          }`}>
            <span className="w-0.5 h-0.5 rounded-full bg-white/70 dark:bg-slate-900/70" />
            <span className="w-0.5 h-0.5 rounded-full bg-white/70 dark:bg-slate-900/70" />
            <span className="w-0.5 h-0.5 rounded-full bg-white/70 dark:bg-slate-900/70" />
          </div>
        </div>

        {/* HEADER DEL DRAWER */}
        <div className="p-4 pt-[max(1rem,env(safe-area-inset-top,0px))] border-b border-slate-100 dark:border-slate-800 flex items-start justify-between bg-slate-50/70 dark:bg-slate-900/60 shrink-0">
          <div className="flex flex-col gap-1 min-w-0 pr-2">
            {isDetailsStep ? (
              <>
                <div className="flex items-center gap-2 flex-wrap">
                  {stockQty > 0 ? (
                    <span className="badge badge-emerald gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      {toolState === 'USATO' ? 'USATO / DISPONIBILE' : 'NUOVO / DISPONIBILE'}
                    </span>
                  ) : (
                    <span className="badge badge-rose gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                      ESAURITO (0 PZ)
                    </span>
                  )}
                  {toolCode && (
                    <span className="app-caption text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 px-1.5 py-0.5 rounded">
                      {toolCode}
                    </span>
                  )}
                </div>
                <h2 className="app-h2 mt-1 truncate" title={toolTitle}>
                  {toolTitle}
                </h2>
                <p className="app-body line-clamp-1">
                  {toolSubtitle}
                </p>
              </>
            ) : (
              <div className="flex items-center gap-2">
                {!isBulkMode && (
                  <button
                    type="button"
                    onClick={() => setOpType(null)}
                    className="p-1 -ml-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-200/50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    title="Torna ai dettagli"
                  >
                    <ArrowLeft size={18} />
                  </button>
                )}
                <div>
                  <span className={`text-xs font-bold tracking-wider ${
                    opType === 'scarico' ? 'text-accent-rose' : 'text-accent-emerald'
                  }`}>
                    {opType === 'scarico' ? 'Conferma Prelievo' : 'Conferma Deposito'}
                  </span>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-tight truncate">
                    {toolTitle}
                  </h2>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {/* Menu 3 Puntini Opzioni Utensile */}
            {isDetailsStep && !isBulkMode && selectedTool && (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setIsMenuOpen(prev => !prev)}
                  aria-expanded={isMenuOpen}
                  aria-haspopup="true"
                  aria-label="Altre opzioni utensile"
                  className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                    isMenuOpen 
                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white' 
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                  title="Altre opzioni"
                >
                  <MoreVertical size={18} />
                </button>

                {/* Dropdown Menu a comparsa */}
                <AnimatePresence>
                  {isMenuOpen && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95, y: -4 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: -4 }}
                      transition={{ duration: 0.15, ease: 'easeOut' }}
                      className="absolute right-0 top-full mt-1.5 w-64 z-[var(--z-dialog-2,60)] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xl p-1.5 flex flex-col gap-1 select-none pointer-events-auto"
                    >
                      <div className="px-2.5 py-1.5 text-xs font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 border-b border-slate-100 dark:border-slate-800/80">
                        Opzioni Utensile
                      </div>

                      {/* Voce 1: Modifica Dettagli Fresa (Funzione richiesta: riservata Admin) */}
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          if (isAdmin) {
                            setIsEditModalOpen(true);
                          } else {
                            if (notify) {
                              notify('Accesso negato: solo gli amministratori possono modificare i dettagli e le quantità dell\'utensile.', 'warning');
                            }
                          }
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer text-left ${
                          isAdmin 
                            ? 'text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-sky-950/50 hover:text-sky-600 dark:hover:text-sky-300' 
                            : 'text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Pencil size={15} className={isAdmin ? 'text-accent-blue' : 'text-slate-400'} />
                          <span className="truncate font-bold">Modifica dettagli fresa</span>
                        </div>
                        {isAdmin ? (
                          <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 uppercase tracking-wider">
                            Admin
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-xs font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-400 uppercase tracking-wider">
                            <Lock size={11} />
                            Bloccato
                          </span>
                        )}
                      </button>

                      {/* Voce 2: Copia Codice Articolo */}
                      {toolCode && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsMenuOpen(false);
                            if (navigator.clipboard) {
                              navigator.clipboard.writeText(toolCode);
                              if (notify) notify(`Codice ${toolCode} copiato negli appunti!`, 'success');
                            }
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
                        >
                          <Copy size={15} className="text-slate-400" />
                          <span className="truncate">Copia Codice ({toolCode})</span>
                        </button>
                      )}

                      {/* Voce 3: Stampa Barcode / QR */}
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          handlePrintBarcode();
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
                      >
                        <Printer size={15} className="text-slate-400" />
                        <span className="truncate">Stampa Barcode / QR</span>
                      </button>

                      {/* Separatore visivo */}
                      <div className="h-px bg-slate-100 dark:bg-slate-800/80 my-0.5" />

                      {/* Voce 4: Elimina Riga Utensile (Riservata Admin) */}
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          if (isAdmin) {
                            setIsDeleteConfirmOpen(true);
                          } else {
                            if (notify) {
                              notify('Accesso negato: solo gli amministratori possono cancellare un articolo.', 'warning');
                            }
                          }
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer text-left ${
                          isAdmin 
                            ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-300' 
                            : 'text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Trash2 size={15} className={isAdmin ? 'text-accent-rose' : 'text-slate-400'} />
                          <span className="truncate font-bold">Elimina riga utensile</span>
                        </div>
                        {isAdmin ? (
                          <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 uppercase tracking-wider">
                            Admin
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-xs font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-400 uppercase tracking-wider">
                            <Lock size={11} />
                            Bloccato
                          </span>
                        )}
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            <button
              type="button"
              onClick={handleClose}
              aria-label="Chiudi pannello"
              className="w-8 h-8 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              title="Chiudi"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* CORPO DEL DRAWER CON TRANSIZIONI */}
        <AnimatePresence mode="wait">
          {isDetailsStep ? (
            /* VISTA DETTAGLIO UTENSILE (PROTO PROTOCOL TOOL CRIB PRECISION) */
            <motion.div
              key="details-view"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              className="flex-1 flex flex-col min-h-0"
            >
              <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3.5 text-xs custom-scrollbar">
                {/* Scheda 1: Specifiche Tecniche */}
                <div className="shrink-0 rounded-2xl border border-slate-200 dark:border-slate-750 bg-white dark:bg-slate-800/90 p-4 shadow-xs flex flex-col gap-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-700/60">
                    <span className="text-xs font-bold tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5 uppercase">
                      <SlidersHorizontal size={14} className="text-sky-600 dark:text-sky-400" />
                      Specifiche Tecniche
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400 font-semibold">
                        {[selectedTool?.Tolleranza, selectedTool?.Norma || 'DIN 212'].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200/70 dark:border-slate-800/90 shadow-inner flex flex-col">
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Diametro Nominale</span>
                      <span className="font-mono font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                        {selectedTool?.Diametro ? `Ø ${selectedTool.Diametro} mm` : '—'}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200/70 dark:border-slate-800/90 shadow-inner flex flex-col">
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Tolleranza Foro</span>
                      <span className="font-mono font-bold text-sm text-sky-700 dark:text-sky-400 mt-0.5">
                        {selectedTool?.Tolleranza || 'ISO H7'}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200/70 dark:border-slate-800/90 shadow-inner flex flex-col">
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Materiale Costruttivo</span>
                      <span className="font-semibold text-xs text-slate-900 dark:text-white mt-0.5 truncate" title={selectedTool?.Materiale || 'Metallo duro integrale'}>
                        {selectedTool?.Materiale || 'Metallo duro integrale'}
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200/70 dark:border-slate-800/90 shadow-inner flex flex-col">
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Attacco / Codolo</span>
                      <span className="font-mono font-semibold text-xs text-slate-900 dark:text-white mt-0.5 truncate">
                        {selectedTool?.Forma || selectedTool?.['Attacco / Codolo'] || 'Cilindrico h6'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Scheda 2: Ubicazione e Stock */}
                <div className="shrink-0 rounded-2xl border border-slate-200 dark:border-slate-750 bg-white dark:bg-slate-800/90 p-4 shadow-xs flex flex-col gap-3">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-700/60">
                    <span className="text-xs font-bold tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5 uppercase">
                      <Archive size={14} className="text-sky-600 dark:text-sky-400" />
                      Ubicazione &amp; Giacenza
                    </span>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold ${
                      stockQty > 0
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                        : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                    }`}>
                      {stockQty > 0 ? 'In Stock' : 'Esaurito'}
                    </span>
                  </div>

                  {/* Ubicazione fisica in forte evidenza cromatica (Ambra industriale) */}
                  <div className="p-3.5 rounded-xl bg-amber-500/10 dark:bg-amber-950/40 border border-amber-500/30 flex items-center justify-between shadow-xs">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        <MapPin size={18} />
                      </div>
                      <div className="flex flex-col">
                        <span className="text-xs font-bold tracking-wider text-amber-700 dark:text-amber-400 uppercase">Ubicazione a Magazzino</span>
                        <span className="text-sm font-black text-slate-900 dark:text-white mt-0.5">
                          {selectedTool?.Ubicazione || 'Magazzino Centrale'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Giacenza Disponibile in riquadro recessed Level 2 */}
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200/70 dark:border-slate-800/90 flex items-center justify-between shadow-inner">
                    <div className="flex flex-col">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tracking-wider">Giacenza Disponibile</span>
                      <span className="text-xs text-slate-400 dark:text-slate-500">Non impegnato in produzione</span>
                    </div>
                    <div className="text-right flex items-baseline gap-1">
                      <span className={`app-qty-lg ${stockQty > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                        {stockQty}
                      </span>
                      <span className="app-caption text-slate-500 ml-1">PZ</span>
                    </div>
                  </div>

                  {/* Stato Tagliente */}
                  <div className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200/70 dark:border-slate-800/90 flex items-center justify-between text-xs shadow-inner">
                    <span className="text-slate-500 dark:text-slate-400 text-xs">Stato Tagliente:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 text-xs">
                      <span className={`w-2 h-2 rounded-full ${stockQty > 0 ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                      {selectedTool?.Stato || 'Integro (0 cicli / Nuovo)'}
                    </span>
                  </div>

                  {/* Prezzo Unitario Netto d'Acquisto (se registrato a sistema) */}
                  {selectedTool?.Prezzo != null && (
                    <div className="px-3.5 py-2.5 rounded-xl bg-cyan-500/10 dark:bg-cyan-950/40 border border-cyan-500/30 flex items-center justify-between text-xs shadow-xs">
                      <div className="flex flex-col">
                        <span className="app-label text-cyan-700 dark:text-cyan-400 uppercase tracking-wider">
                          Prezzo Unitario Netto
                        </span>
                        <span className="app-caption text-slate-500 dark:text-slate-400">IVA esclusa (da storico ordini)</span>
                      </div>
                      <span className="font-black text-slate-900 dark:text-white font-mono text-sm">
                        {formatItalianCurrency(Number(selectedTool.Prezzo), 2)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Scheda 3: Parametri Aggiuntivi (se disponibili) */}
                {extraSpecs.length > 0 && (
                  <div className="shrink-0 rounded-2xl border border-slate-200 dark:border-slate-750 bg-white dark:bg-slate-800/90 p-4 shadow-xs flex flex-col gap-3">
                    <span className="text-xs font-bold tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5 uppercase">
                      <Layers size={13} className="text-sky-600 dark:text-sky-400" />
                      Dati Aggiuntivi
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                      {extraSpecs.map(([label, val]) => (
                        <div key={label} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200/70 dark:border-slate-800/90 shadow-inner flex flex-col">
                          <span className="text-xs text-slate-400 font-semibold truncate">{label}</span>
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">{String(val)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Scheda 4: Drawer Collassabile Storico Movimenti Fresa (di default chiuso) */}
                {!isBulkMode && selectedTool && (
                  <div
                    ref={historySectionRef}
                    className="shrink-0 rounded-2xl border border-slate-200 dark:border-slate-750 bg-white dark:bg-slate-800/90 shadow-xs flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={handleToggleHistory}
                      aria-expanded={isHistoryOpen}
                      aria-controls="tool-history-drawer-content"
                      className="shrink-0 w-full min-h-[44px] p-4 rounded-2xl flex items-center justify-between gap-2 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/60 transition-colors cursor-pointer select-none"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <History size={15} className="text-sky-600 dark:text-sky-400 shrink-0" />
                        <span className="text-xs font-bold tracking-wider text-slate-600 dark:text-slate-300 uppercase truncate">
                          Storico Movimenti Fresa
                        </span>
                        {isLoadingHistory ? (
                          <Loader2 size={13} className="animate-spin text-sky-500 shrink-0" />
                        ) : (
                          <span className="app-caption px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-800 shrink-0">
                            {formatItalianNumber(toolHistory.length)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          {isHistoryOpen ? 'Chiudi' : 'Mostra'}
                        </span>
                        <ChevronDown
                          size={16}
                          className={`text-slate-400 transition-transform duration-200 ${
                            isHistoryOpen ? 'rotate-180 text-sky-600 dark:text-sky-400' : ''
                          }`}
                        />
                      </div>
                    </button>

                    <AnimatePresence initial={false}>
                      {isHistoryOpen && (
                        <motion.div
                          id="tool-history-drawer-content"
                          key="tool-history-drawer-body"
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2, ease: 'easeInOut' }}
                          className="overflow-hidden"
                        >
                          <div className="px-4 pb-4 pt-2.5 border-t border-slate-100 dark:border-slate-700/60 flex flex-col gap-2.5">
                            <div className="flex items-center justify-between">
                              <span className="app-body text-slate-500 dark:text-slate-400">
                                {toolHistory.length === 0
                                  ? 'Nessuna operazione registrata'
                                  : `Ultime ${formatItalianNumber(toolHistory.length)} operazioni registrate`}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  fetchToolHistory();
                                }}
                                disabled={isLoadingHistory}
                                className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
                                title="Aggiorna storico utensile"
                              >
                                <RefreshCw size={12} className={isLoadingHistory ? 'animate-spin text-sky-500' : ''} />
                                <span>Aggiorna</span>
                              </button>
                            </div>

                            {historyError ? (
                              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 flex flex-col items-center gap-2 text-center">
                                <AlertTriangle size={16} className="text-accent-rose" />
                                <p className="app-body text-rose-700 dark:text-rose-300">{historyError}</p>
                              </div>
                            ) : isLoadingHistory && toolHistory.length === 0 ? (
                              <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200/70 dark:border-slate-800/90 flex items-center justify-center gap-2">
                                <Loader2 size={16} className="animate-spin text-sky-500" />
                                <span className="app-body text-slate-500 dark:text-slate-400">Caricamento storico fresa...</span>
                              </div>
                            ) : toolHistory.length === 0 ? (
                              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200/70 dark:border-slate-800/90 flex flex-col items-center justify-center gap-1.5 text-center shadow-inner">
                                <History size={18} className="text-slate-400 dark:text-slate-500" />
                                <p className="app-body text-slate-600 dark:text-slate-300 font-semibold">
                                  Nessun movimento in archivio
                                </p>
                                <p className="app-body text-slate-400 dark:text-slate-500">
                                  I prelievi, depositi e modifiche di questa fresa appariranno qui.
                                </p>
                              </div>
                            ) : (
                              <div className="max-h-72 overflow-y-auto pr-1 flex flex-col gap-2 custom-scrollbar">
                                {toolHistory.map((item) => {
                                  const meta = getMovementMeta(item.tipo_operazione);
                                  const { diffs, recipient } = parseMovementDiff(item, toolStockHistoryMap);
                                  const commessaCode = item.commesse?.codice;

                                  return (
                                    <div
                                      key={item.id}
                                      className="shrink-0 p-3 rounded-xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200/70 dark:border-slate-800/90 flex flex-col gap-1.5 shadow-inner"
                                    >
                                      {/* Riga 1: Badge Operazione, Commessa e Quantità */}
                                      <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                          <span className={`badge text-xs font-black px-2.5 py-0.5 ${meta.badge}`}>
                                            {meta.label}
                                          </span>
                                          {commessaCode && (
                                            <span
                                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 app-caption text-sky-700 dark:text-sky-300 truncate"
                                              title={item.commesse?.ubicazione ? `${commessaCode} · ${item.commesse.ubicazione}` : commessaCode}
                                            >
                                              <Briefcase size={10} className="shrink-0" />
                                              <span>{commessaCode}</span>
                                            </span>
                                          )}
                                        </div>
                                        <span className={`app-qty-sm font-mono font-black shrink-0 ${meta.text}`}>
                                          {formatMovementQty(item.tipo_operazione, item.quantita)} pz
                                        </span>
                                      </div>

                                      {/* Riga 2: Variazioni Giacenza / Attributi (Prima → Dopo) */}
                                      {diffs.length > 0 && (
                                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                          {diffs.map((d, idx) => (
                                            <span
                                              key={idx}
                                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border app-caption ${
                                                d.isStock
                                                  ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                                                  : 'bg-amber-500/10 border-amber-500/25 text-amber-800 dark:text-amber-300'
                                              }`}
                                            >
                                              {!d.isStock && <FileEdit size={10} className="shrink-0" />}
                                              <span className="font-bold">{d.field}:</span>
                                              {d.from && d.from !== '—' ? (
                                                <span className="inline-flex items-center gap-1">
                                                  <span className="opacity-75">{d.from}</span>
                                                  <ArrowRight size={10} className="text-sky-500 shrink-0" />
                                                  <span className="font-bold">{d.to}</span>
                                                </span>
                                              ) : (
                                                <span className="font-bold">{d.to}</span>
                                              )}
                                            </span>
                                          ))}
                                        </div>
                                      )}

                                      {/* Riga 3: Operatore e Data/Ora */}
                                      <div className="flex items-center justify-between gap-2 pt-0.5 text-slate-500 dark:text-slate-400">
                                        <div className="flex items-center gap-1.5 min-w-0 truncate">
                                          <User size={12} className="text-slate-400 shrink-0" />
                                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 truncate">
                                            {item.operatore || 'Admin'}
                                          </span>
                                          {recipient && (
                                            <span className="text-xs text-slate-500 dark:text-slate-400 truncate" title={recipient}>
                                              → {recipient}
                                            </span>
                                          )}
                                        </div>
                                        <span className="app-caption text-slate-400 dark:text-slate-500 shrink-0">
                                          {formatHistoryDate(item.created_at)}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </div>

              {/* FOOTER DEL DRAWER: AZIONI RAPIDE */}
              <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))] border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex flex-col gap-2 shrink-0">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setOpType('scarico')}
                    disabled={stockQty <= 0 && currentUser?.ruolo !== 'Admin'}
                    className="h-11 bg-rose-600 hover:bg-rose-500 disabled:opacity-40 disabled:pointer-events-none text-white rounded-xl flex items-center justify-center gap-2 font-bold text-xs tracking-wider shadow-sm transition-all duration-150 active:scale-[0.98] group cursor-pointer action-btn-scarica"
                    title={isOperatore ? "Richiedi il prelievo all'amministratore" : "Preleva questo utensile"}
                  >
                    <ArrowUp size={18} className="group-hover:-translate-y-0.5 transition-transform" />
                    <span className="font-extrabold tracking-wider">
                      {isOperatore ? 'RICHIEDI PRELIEVO' : 'PRELEVA'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpType('carico')}
                    className="h-11 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl flex items-center justify-center gap-2 font-bold text-xs tracking-wider shadow-sm transition-all duration-150 active:scale-[0.98] group cursor-pointer action-btn-carica"
                    title={isOperatore ? "Richiedi il deposito all'amministratore" : "Deposita questo utensile"}
                  >
                    <ArrowDown size={18} className="group-hover:translate-y-0.5 transition-transform" />
                    <span className="font-extrabold tracking-wider">
                      {isOperatore ? 'RICHIEDI DEPOSITO' : 'DEPOSITA'}
                    </span>
                  </button>
                </div>

                {isOperatore && (
                  <button
                    type="button"
                    onClick={() => {
                      addMultiItem(selectedTool, 1);
                      if (notify) notify(`${buildDesc(selectedTool)} aggiunto alla distinta di richiesta!`, 'success');
                      handleClose();
                    }}
                    className="w-full h-9 rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50/60 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/60 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ClipboardList size={15} />
                    <span>Aggiungi a Richiesta Multipla</span>
                  </button>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrintBarcode}
                    className="flex-1 h-9 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2 font-semibold text-xs transition-colors shadow-2xs cursor-pointer"
                    title="Stampa etichetta barcode con matricola"
                  >
                    <Printer size={15} className="text-slate-500 dark:text-slate-400" />
                    <span>Stampa Barcode / QR</span>
                  </button>
                  {onOpenOrder && (
                    <button
                      type="button"
                      onClick={() => {
                        handleClose();
                        onOpenOrder();
                      }}
                      className="h-9 px-3 rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/60 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-300 flex items-center justify-center gap-1.5 font-bold text-xs transition-colors shadow-2xs cursor-pointer"
                      title="Crea ordine per questo utensile"
                    >
                      <ShoppingCart size={15} />
                      <span className="hidden sm:inline">Ordine</span>
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          ) : isGuidedStep ? (
            /* VISTA GUIDATA: PRELIEVO / DEPOSITO */
            <motion.div
              key={`guided-${opType}`}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="flex flex-col flex-1 min-h-0 overflow-hidden"
            >
              {opType === 'scarico' ? (
                <PrelievoGuidato
                  tool={selectedTool}
                  onBack={() => setOpType(null)}
                  onDone={onLifecycleDone}
                  onOpenOrder={onOpenOrder ? () => { handleClose(); onOpenOrder(); } : undefined}
                  notify={notify}
                />
              ) : (
                <DepositoGuidato 
                  tool={selectedTool} 
                  onBack={() => setOpType(null)} 
                  onDone={onLifecycleDone} 
                  notify={notify} 
                />
              )}
            </motion.div>
          ) : (
            /* VISTA OPERAZIONE STANDARD CON STEPPER */
            <motion.div
              key="operation-view"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="flex flex-col flex-1 min-h-0"
            >
              <div className="flex-1 overflow-y-auto p-4 flex flex-col justify-center gap-5">
                {/* Indicatore visivo disponibilità */}
                <div className="flex flex-col items-center justify-center gap-1 text-center">
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 shadow-xs">
                    <span className="text-xs font-bold tracking-wider text-slate-500 dark:text-slate-400">
                      {opType === 'scarico' ? 'Disponibili:' : 'Giacenza:'}
                    </span>
                    <span className={`text-xs font-black tabular-nums ${minAvailableStock > 0 ? 'text-accent-emerald' : 'text-accent-rose'}`}>
                      {minAvailableStock} pz
                    </span>
                    {opType === 'carico' && (
                      <span className="text-xs font-bold text-slate-400">
                        → <strong className="text-accent-emerald font-black">{minAvailableStock + (Number(modalQty) || 0)} pz</strong>
                      </span>
                    )}
                  </div>
                </div>

                {/* Stepper Quantità */}
                <div className="flex items-center gap-4 justify-center">
                  <button 
                    type="button"
                    onClick={() => setModalQty(Math.max(1, (Number(modalQty) || 1) - 1))} 
                    className="w-12 h-12 glass-button rounded-full text-xl font-black shrink-0 hover:bg-white/10 hover:scale-105 active:scale-95 transition-all cursor-pointer flex items-center justify-center"
                    aria-label="Riduci quantità"
                  >
                    -
                  </button>
                  <div className="flex flex-col items-center">
                    <p className={`text-xs font-bold tracking-wider mb-1 ${opType === 'scarico' ? 'text-accent-rose' : 'text-accent-emerald'}`}>
                      Quantità {opType === 'carico' ? 'da caricare' : 'da prelevare'}
                    </p>
                    <input 
                      type="number" 
                      inputMode="numeric" 
                      min="1"
                      max={opType === 'scarico' ? Math.max(1, minAvailableStock) : undefined}
                      value={modalQty} 
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        setModalQty(isNaN(val) ? '' : val);
                      }} 
                      className={`w-28 bg-transparent text-center text-4xl font-black outline-none tabular-nums border-b-2 pb-1 transition-all ${
                        isExceedingStock 
                          ? 'text-accent-rose border-accent-rose focus:border-accent-rose' 
                          : 'dark:text-white text-slate-900 dark:border-white/10 border-slate-900/10 focus:border-accent-blue'
                      }`} 
                    />
                  </div>
                  <button 
                    type="button"
                    disabled={opType === 'scarico' && currentQtyNum >= minAvailableStock}
                    onClick={() => setModalQty((Number(modalQty) || 0) + 1)} 
                    className={`w-12 h-12 glass-button rounded-full text-xl font-black shrink-0 transition-all flex items-center justify-center ${
                      opType === 'scarico' && currentQtyNum >= minAvailableStock
                        ? 'opacity-30 cursor-not-allowed pointer-events-none'
                        : 'hover:bg-white/10 hover:scale-105 active:scale-95 cursor-pointer'
                    }`}
                    aria-label="Aumenta quantità"
                  >
                    +
                  </button>
                </div>

                {/* Alert superamento scorte */}
                {isExceedingStock && (
                  <div className="flex items-center justify-center gap-1.5 text-accent-rose text-xs font-bold text-center px-3 py-1.5 bg-rose-500/10 rounded-xl border border-rose-500/20 max-w-xs mx-auto">
                    <AlertTriangle size={15} className="shrink-0" />
                    <span>Supera la giacenza ({minAvailableStock} pz)</span>
                  </div>
                )}

                {/* Preset rapidi di quantità */}
                <div className="flex flex-wrap items-center justify-center gap-2 max-w-xs mx-auto">
                  {opType === 'scarico' ? (
                    <>
                      {[1, 2, 5].filter(q => q <= minAvailableStock && q !== minAvailableStock).map(preset => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setModalQty(preset)}
                          className={`px-3 py-1 rounded-xl text-xs font-bold transition-all glass-button cursor-pointer ${
                            modalQty === preset ? 'bg-accent-blue/20 text-accent-blue border-accent-blue/40 shadow-xs' : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {preset} pz
                        </button>
                      ))}
                      {minAvailableStock > 0 && (
                        <button
                          type="button"
                          onClick={() => setModalQty(minAvailableStock)}
                          className={`px-3 py-1 rounded-xl text-xs font-black tracking-wider transition-all border cursor-pointer ${
                            modalQty === minAvailableStock 
                              ? 'bg-accent-rose text-white border-accent-rose shadow-sm' 
                              : 'bg-rose-500/10 text-accent-rose border-rose-500/30 hover:bg-rose-500/20'
                          }`}
                        >
                          MAX ({minAvailableStock} pz)
                        </button>
                      )}
                    </>
                  ) : (
                    [1, 5, 10, 20].map(preset => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setModalQty(preset)}
                        className={`px-3 py-1 rounded-xl text-xs font-bold transition-all glass-button cursor-pointer ${
                          modalQty === preset ? 'bg-emerald-500/20 text-accent-emerald border-emerald-500/40 shadow-xs' : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        +{preset} pz
                      </button>
                    ))
                  )}
                </div>

                {/* Selezione Commessa */}
                <div className="w-full max-w-xs mx-auto flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <label 
                      htmlFor="movement-commessa-select"
                      className="text-xs font-bold tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5"
                    >
                      <Briefcase size={13} className="text-accent-blue shrink-0" />
                      <span>Commessa</span>
                    </label>
                    {selectedCommessaId && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCommessaId(null);
                          setSelectedMacchinaId('');
                        }}
                        className="text-xs font-bold text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                      >
                        Resetta
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <select
                      id="movement-commessa-select"
                      value={selectedCommessaId || ''}
                      onChange={(e) => setSelectedCommessaId(e.target.value || null)}
                      disabled={isLoadingCommesse}
                      className="glass-input w-full border dark:border-white/10 border-slate-900/10 rounded-xl py-2 pl-3 pr-8 dark:text-white text-slate-900 outline-none focus:border-accent-blue/50 focus:ring-1 focus:ring-accent-blue/50 transition-all font-medium appearance-none text-xs cursor-pointer dark:bg-slate-900 bg-white"
                    >
                      <option value="" className="dark:bg-slate-900 dark:text-white bg-white text-slate-900">
                        {isLoadingCommesse ? 'Caricamento commesse...' : 'Nessuna (Lavorazione generale)'}
                      </option>
                      {activeCommesse.length > 0 && (
                        <optgroup label="Commesse Attive" className="dark:bg-slate-900 dark:text-white bg-white text-slate-900 font-bold">
                          {activeCommesse.map((c) => (
                            <option
                              key={c.id}
                              value={c.id}
                              className="dark:bg-slate-900 dark:text-white bg-white text-slate-900 font-normal"
                            >
                              {c.codice}{c.ubicazione ? ` — ${c.ubicazione}` : ''}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {closedCommesse.length > 0 && (
                        <optgroup label="Commesse Chiuse" className="dark:bg-slate-900 dark:text-slate-400 bg-white text-slate-400 font-bold">
                          {closedCommesse.map((c) => (
                            <option
                              key={c.id}
                              value={c.id}
                              disabled
                              className="dark:bg-slate-900 dark:text-slate-500 bg-white text-slate-400 font-normal italic"
                            >
                              {c.codice} (Chiusa)
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                    <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                      <ChevronDown size={14} />
                    </div>
                  </div>
                </div>

                {/* Selezione Macchina CNC (precompilata in base a commessa) */}
                <div className="w-full max-w-xs mx-auto flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <label 
                      htmlFor="movement-macchina-select"
                      className="text-xs font-bold tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5"
                    >
                      <Cpu size={13} className="text-accent-blue shrink-0" />
                      <span>Macchina CNC</span>
                    </label>
                    {selectedMacchinaId && (
                      <span className="text-xs font-bold text-sky-600 dark:text-sky-400">
                        {commesse.find(c => c.id === selectedCommessaId)?.macchina_id === selectedMacchinaId ? 'Precompilata' : 'Modificata'}
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <select
                      id="movement-macchina-select"
                      value={selectedMacchinaId}
                      onChange={(e) => setSelectedMacchinaId(e.target.value)}
                      className="glass-input w-full border dark:border-white/10 border-slate-900/10 rounded-xl py-2 pl-3 pr-8 dark:text-white text-slate-900 outline-none focus:border-accent-blue/50 focus:ring-1 focus:ring-accent-blue/50 transition-all font-medium appearance-none text-xs cursor-pointer dark:bg-slate-900 bg-white"
                    >
                      <option value="" className="dark:bg-slate-900 dark:text-white bg-white text-slate-900">
                        Nessuna macchina specifica
                      </option>
                      {macchine.filter(m => m.is_active).map((m) => (
                        <option
                          key={m.id}
                          value={m.id}
                          className="dark:bg-slate-900 dark:text-white bg-white text-slate-900 font-normal"
                        >
                          {m.nome} ({m.codice || m.reparto})
                        </option>
                      ))}
                    </select>
                    <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                      <ChevronDown size={14} />
                    </div>
                  </div>
                </div>

                {/* Per ADMIN: Selezione Operatore Destinatario */}
                {!isOperatore && (
                  <div className="w-full max-w-xs mx-auto flex flex-col gap-1">
                    <label 
                      htmlFor="movement-operator-dest"
                      className="text-xs font-bold tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5"
                    >
                      <User size={13} className="text-accent-blue shrink-0" />
                      <span>{opType === 'scarico' ? 'Consegna all\'operatore' : 'Ricevuto dall\'operatore'}</span>
                    </label>
                    <div className="relative">
                      <select
                        id="movement-operator-dest"
                        value={selectedOperatoreDestinatario}
                        onChange={(e) => setSelectedOperatoreDestinatario(e.target.value)}
                        className="glass-input w-full border dark:border-white/10 border-slate-900/10 rounded-xl py-2 pl-3 pr-8 dark:text-white text-slate-900 outline-none focus:border-accent-blue/50 focus:ring-1 focus:ring-accent-blue/50 transition-all font-medium appearance-none text-xs cursor-pointer dark:bg-slate-900 bg-white"
                      >
                        <option value="">Seleziona operatore (opzionale)</option>
                        {availableOperators.map((u) => (
                          <option
                            key={u.id}
                            value={`${u.nome} ${u.cognome || ''}`.trim()}
                            className="dark:bg-slate-900 dark:text-white bg-white text-slate-900 font-normal"
                          >
                            {u.nome} {u.cognome} ({u.codice_id || u.ruolo})
                          </option>
                        ))}
                      </select>
                      <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                        <ChevronDown size={14} />
                      </div>
                    </div>
                  </div>
                )}

                {/* Per OPERATORE: Note Operative per l'Amministratore */}
                {isOperatore && (
                  <div className="w-full max-w-xs mx-auto flex flex-col gap-1">
                    <label 
                      htmlFor="movement-request-note"
                      className="text-xs font-bold tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5"
                    >
                      <span>Note operative per l'amministratore</span>
                    </label>
                    <input
                      id="movement-request-note"
                      type="text"
                      value={requestNote}
                      onChange={(e) => setRequestNote(e.target.value)}
                      placeholder="Es. Da preparare per commessa DMU..."
                      className="glass-input w-full border dark:border-white/10 border-slate-900/10 rounded-xl py-2 px-3 dark:text-white text-slate-900 outline-none focus:border-accent-blue/50 text-xs"
                    />
                  </div>
                )}
              </div>

              {/* Footer di conferma operazione */}
              <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))] border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80 flex items-center gap-2 shrink-0">
                {!isBulkMode && (
                  <button 
                    type="button"
                    onClick={() => setOpType(null)} 
                    className="glass-button px-3.5 py-3 rounded-xl text-slate-600 dark:text-slate-300 font-bold text-xs tracking-wider shrink-0 transition-all cursor-pointer"
                  >
                    Indietro
                  </button>
                )}

                {isOperatore ? (
                  <button
                    type="button"
                    onClick={handleOperatorRequestSubmit}
                    disabled={isConfirmDisabled || isSubmittingRequest}
                    className="flex-1 py-3 rounded-xl text-xs font-black tracking-wider shadow-md transition-all cursor-pointer action-btn action-btn-primary flex items-center justify-center gap-2 disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <Send size={15} />
                    <span>
                      {isSubmittingRequest 
                        ? 'Invio in corso...' 
                        : (opType === 'carico' ? 'INVIA RICHIESTA DI DEPOSITO' : 'INVIA RICHIESTA DI PRELIEVO')}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      useMovementStore.getState().setSelectedMacchinaId(selectedMacchinaId || null);
                      useMovementStore.getState().setSelectedOperatoreDestinatario(selectedOperatoreDestinatario || null);
                      if (onConfirm) onConfirm(selectedCommessaId);
                    }}
                    disabled={isConfirmDisabled}
                    className={`flex-1 py-3 rounded-xl text-xs font-black tracking-wider shadow-md transition-all ${
                      isConfirmDisabled
                        ? 'opacity-40 cursor-not-allowed pointer-events-none bg-slate-300 dark:bg-slate-800 text-slate-500'
                        : `hover:scale-[1.01] active:scale-[0.99] cursor-pointer ${opType === 'carico' ? 'action-btn-carica' : 'action-btn-scarica'}`
                    }`}
                  >
                    CONFERMA {opType === 'carico' ? 'DEPOSITO' : 'PRELIEVO'}
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.aside>

      {/* Modale Modifica Dettagli Utensile (Riservato Amministratori) */}
      {isEditModalOpen && (
        <EditToolModal
          tool={selectedTool}
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          onToolUpdated={(updatedTool) => {
            fetchToolHistory();
            if (notify) {
              const code = updatedTool.Codice || updatedTool['Codice Aziendale'] || '';
              notify(`Utensile ${code ? code + ' ' : ''}aggiornato con successo!`, 'success');
            }
          }}
        />
      )}

      {/* Modale di Conferma Eliminazione Utensile (Tier 1 Alert/Confirmation) */}
      <Dialog open={isDeleteConfirmOpen} onOpenChange={(open) => !open && !isDeleting && setIsDeleteConfirmOpen(false)}>
        <DialogContent size="sm" showCloseButton={false}>
          <ModalHeader 
            icon={<AlertTriangle size={24} className="text-accent-rose" />}
            title="Elimina Riga Utensile" 
            overline="Operazione Irreversibile"
            badge={<span className="badge badge-rose">Admin</span>}
          />
          <ModalBody className="flex flex-col gap-4">
            <p className="app-body text-slate-700 dark:text-slate-300">
              Sei sicuro di voler eliminare definitivamente questo articolo dal catalogo del magazzino?
            </p>

            {/* Scheda riepilogativa utensile da eliminare */}
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="app-h3 truncate text-slate-900 dark:text-white">
                  {toolTitle}
                </span>
                {toolCode && (
                  <span className="app-caption text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 px-1.5 py-0.5 rounded shrink-0">
                    {toolCode}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span>Giacenza attuale: <strong className="text-slate-800 dark:text-slate-200 font-mono">{stockQty} pz</strong></span>
                {selectedTool?.Ubicazione && (
                  <span>· Ubicazione: <strong className="text-slate-800 dark:text-slate-200 font-mono">{selectedTool.Ubicazione}</strong></span>
                )}
              </div>
            </div>

            <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-start gap-2.5">
              <AlertTriangle size={16} className="text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
              <p className="text-xs text-amber-700 dark:text-amber-300 font-medium leading-relaxed">
                Questa operazione rimuoverà la riga dal database e non potrà essere annullata.
              </p>
            </div>
          </ModalBody>
          <ModalFooter>
            <button 
              type="button"
              onClick={() => setIsDeleteConfirmOpen(false)}
              disabled={isDeleting}
              className="px-4 py-2 text-sm font-bold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white disabled:opacity-50 cursor-pointer"
            >
              Annulla
            </button>
            <button 
              type="button"
              onClick={handleDeleteTool}
              disabled={isDeleting}
              className="action-btn action-btn-scarica px-5 py-2.5 rounded-xl text-sm font-black flex items-center justify-center gap-2 shadow-lg shadow-rose-500/20 disabled:opacity-50 cursor-pointer"
            >
              {isDeleting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Eliminazione...</span>
                </>
              ) : (
                <>
                  <Trash2 size={16} />
                  <span>Elimina Definitivamente</span>
                </>
              )}
            </button>
          </ModalFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
});

export default ToolDetailDrawer;
