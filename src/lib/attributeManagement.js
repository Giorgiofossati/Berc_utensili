import { supabase } from './supabase';
import { buildDesc } from './toolUtils';
import { useInventoryStore } from '../store/useInventoryStore';
import { useMovementStore } from '../store/useMovementStore';
import { useAuthStore } from '../store/useAuthStore';
import { saveCatalogToCache } from './catalogCache';
import { generateSearchIndex } from './searchUtils';

const CUSTOM_OPTIONS_STORAGE_KEY = 'berc_custom_tool_options';
const DESC_DEPENDENT_FIELDS = ['Tipologia', 'Forma', 'Diametro', 'Fornitore'];
const NUMERIC_ATTRIBUTE_FIELDS = ['Raggio', 'Passo'];

function sanitizeDouble(val) {
  if (val === '' || val === null || val === undefined) return null;
  const num = typeof val === 'number' ? val : parseFloat(String(val).replace(',', '.'));
  return isNaN(num) ? null : num;
}

function toDbValue(fieldName, rawValue) {
  const trimmed = String(rawValue ?? '').trim();
  if (NUMERIC_ATTRIBUTE_FIELDS.includes(fieldName)) {
    const parsed = sanitizeDouble(trimmed);
    return parsed !== null ? parsed : trimmed;
  }
  return trimmed;
}

/**
 * Conta quanti utensili a catalogo utilizzano attualmente un determinato valore per l'attributo specificato.
 */
export function countToolsWithAttribute(tools, fieldName, value) {
  if (!Array.isArray(tools) || !fieldName || value === null || value === undefined) return 0;
  const target = String(value).trim();
  if (!target) return 0;
  return tools.filter(t => t && String(t[fieldName] ?? '').trim() === target).length;
}

/**
 * Aggiorna la cache locale delle opzioni personalizzate (localStorage) rimuovendo il vecchio valore
 * ed eventualmente registrando il nuovo.
 */
export function updateCustomOptionsStorage(fieldName, oldValue, newValue = null) {
  if (!fieldName) return;
  try {
    const cached = JSON.parse(localStorage.getItem(CUSTOM_OPTIONS_STORAGE_KEY) || '{}');
    const list = Array.isArray(cached[fieldName]) ? cached[fieldName] : [];
    const oldTrimmed = String(oldValue ?? '').trim();
    const newTrimmed = newValue !== null && newValue !== undefined ? String(newValue).trim() : '';

    let updatedList = list.filter(item => String(item).trim() !== oldTrimmed);
    if (newTrimmed && !updatedList.some(item => String(item).trim().toLowerCase() === newTrimmed.toLowerCase())) {
      updatedList = [...updatedList, newTrimmed];
    }

    cached[fieldName] = updatedList;
    localStorage.setItem(CUSTOM_OPTIONS_STORAGE_KEY, JSON.stringify(cached));
  } catch {
    /* ignore storage errors */
  }
}

/**
 * Rinomina massivamente un attributo o lo unisce (Auto-Merge) a una voce già esistente
 * su tutti gli utensili coinvolti nel database, nello store e nella cache locale.
 */
export async function renameOrMergeAttribute({
  fieldName,
  oldValue,
  newValue
}) {
  const currentUser = useAuthStore.getState().currentUser;
  if (currentUser?.ruolo !== 'Admin') {
    throw new Error('Solo gli amministratori possono modificare o eliminare gli attributi di catalogo.');
  }

  const cleanOld = String(oldValue ?? '').trim();
  const cleanNew = String(newValue ?? '').trim();

  if (!fieldName || !cleanOld) {
    throw new Error('Attributo di origine non valido.');
  }
  if (!cleanNew) {
    throw new Error('Inserisci un valore di destinazione valido.');
  }
  if (cleanOld === cleanNew) {
    return { updatedCount: 0, newValue: cleanNew };
  }

  const inventoryStore = useInventoryStore.getState();
  const currentTools = inventoryStore.tools || [];
  const affectedTools = currentTools.filter(t => t && String(t[fieldName] ?? '').trim() === cleanOld);
  const dbNewValue = toDbValue(fieldName, cleanNew);
  const dbOldValue = toDbValue(fieldName, cleanOld);

  // 1. Aggiornamento su Supabase Utensili_B1
  if (affectedTools.length > 0) {
    if (DESC_DEPENDENT_FIELDS.includes(fieldName)) {
      // Se cambia Tipologia, Forma, Diametro o Fornitore, ricalcoliamo anche Descrizione Originale (e Diametro Nominale)
      const updatePromises = affectedTools.map(tool => {
        const updatedToolDraft = { ...tool, [fieldName]: dbNewValue };
        const payload = {
          [fieldName]: dbNewValue,
          'Descrizione Originale': buildDesc(updatedToolDraft) || tool['Descrizione Originale'] || 'Utensile'
        };

        if (fieldName === 'Diametro') {
          const cleanD = String(cleanNew).replace(/^[ØøDd]/, '').trim();
          const numD = sanitizeDouble(cleanD);
          if (numD !== null) {
            payload['Diametro Nominale'] = numD;
          }
        }

        return supabase
          .from('Utensili_B1')
          .update(payload)
          .eq('id', tool.id);
      });

      const results = await Promise.all(updatePromises);
      const firstErr = results.find(r => r.error)?.error;
      if (firstErr) throw firstErr;
    } else {
      const { error: updateErr } = await supabase
        .from('Utensili_B1')
        .update({ [fieldName]: dbNewValue })
        .in('id', affectedTools.map(t => t.id));

      if (updateErr) throw updateErr;
    }
  } else {
    // Anche se 0 nello store locale, eseguiamo comunque una pulizia sul DB per sicurezza
    await supabase
      .from('Utensili_B1')
      .update({ [fieldName]: dbNewValue })
      .eq(fieldName, dbOldValue);
  }

  // 2. Aggiornamento immediato dello Store Zustand e della cache IndexedDB
  if (affectedTools.length > 0) {
    const affectedIds = new Set(affectedTools.map(t => t.id));
    const updatedToolsList = currentTools.map(tool => {
      if (!affectedIds.has(tool.id)) return tool;

      const updatedTool = {
        ...tool,
        [fieldName]: dbNewValue
      };

      if (fieldName === 'Diametro') {
        const cleanD = String(cleanNew).replace(/^[ØøDd]/, '').trim();
        const numD = sanitizeDouble(cleanD);
        if (numD !== null) {
          updatedTool['Diametro Nominale'] = numD;
        }
      }

      if (DESC_DEPENDENT_FIELDS.includes(fieldName)) {
        updatedTool['Descrizione Originale'] = buildDesc(updatedTool) || tool['Descrizione Originale'] || 'Utensile';
      }

      updatedTool._searchIndex = generateSearchIndex(updatedTool);
      return updatedTool;
    });

    inventoryStore.setTools(updatedToolsList);
    saveCatalogToCache(updatedToolsList);

    // Se l'utensile attualmente selezionato in useMovementStore era tra quelli modificati, sincronizzalo
    const selectedTool = useMovementStore.getState().selectedTool;
    if (selectedTool && affectedIds.has(selectedTool.id)) {
      const refreshedSelected = updatedToolsList.find(t => t.id === selectedTool.id);
      if (refreshedSelected) {
        useMovementStore.getState().setSelectedTool(refreshedSelected);
      }
    }
  }

  // 3. Pulizia e allineamento opzioni custom in localStorage
  updateCustomOptionsStorage(fieldName, cleanOld, cleanNew);

  // 4. Registrazione traccia di audit in movements_history (formato standard "Campo: Prima → Dopo")
  if (affectedTools.length > 0) {
    try {
      const operatorName = currentUser ? `${currentUser.nome} ${currentUser.cognome || ''}`.trim() : 'Admin';
      const nowIso = new Date().toISOString();
      const historyRows = affectedTools.slice(0, 50).map(t => ({
        tool_id: t.id,
        tipo_operazione: 'modifica',
        quantita: Number(t['Quantità']) || 0,
        operatore: operatorName || 'Admin',
        operatore_destinatario: null,
        dettagli: {
          tipo: 'modifica',
          variazioni: [
            { campo: fieldName, prima: cleanOld || '—', dopo: cleanNew || '—', isStock: false }
          ]
        },
        created_at: nowIso
      }));
      await supabase.from('movements_history').insert(historyRows);
    } catch (histErr) {
      console.warn('Errore registrazione audit attributo in movements_history:', histErr);
    }
  }

  return {
    updatedCount: affectedTools.length,
    newValue: String(dbNewValue)
  };
}

/**
 * Elimina un valore di attributo garantendo la regola "Zero Record Orfani":
 * - Se 0 utensili usano la voce, la rimuove subito dalle opzioni.
 * - Se >= 1 utensili usano la voce, richiede obbligatoriamente una voce di destinazione (targetValue)
 *   a cui trasferire tutti gli utensili prima di rimuovere la voce.
 */
export async function deleteAndTransferAttribute({
  fieldName,
  oldValue,
  targetValue = ''
}) {
  const currentUser = useAuthStore.getState().currentUser;
  if (currentUser?.ruolo !== 'Admin') {
    throw new Error('Solo gli amministratori possono eliminare gli attributi di catalogo.');
  }

  const cleanOld = String(oldValue ?? '').trim();
  const cleanTarget = String(targetValue ?? '').trim();

  if (!fieldName || !cleanOld) {
    throw new Error('Attributo da eliminare non valido.');
  }

  const currentTools = useInventoryStore.getState().tools || [];
  const affectedCount = countToolsWithAttribute(currentTools, fieldName, cleanOld);

  if (affectedCount > 0) {
    if (!cleanTarget) {
      throw new Error(
        `Questa voce è assegnata a ${affectedCount} ${affectedCount === 1 ? 'utensile' : 'utensili'}. Seleziona o inserisci una voce di destinazione per non perdere i record.`
      );
    }
    if (cleanTarget.toLowerCase() === cleanOld.toLowerCase()) {
      throw new Error('La voce di destinazione deve essere diversa da quella che stai eliminando.');
    }

    return await renameOrMergeAttribute({
      fieldName,
      oldValue: cleanOld,
      newValue: cleanTarget,
      isDeleteTransfer: true
    });
  }

  // Se nessun utensile a catalogo usa questa voce, rimuoviamola dalla cache opzioni locale
  updateCustomOptionsStorage(fieldName, cleanOld, null);

  return {
    updatedCount: 0,
    newValue: cleanTarget || ''
  };
}
