import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { 
  getCachedCatalog, 
  saveCatalogToCache, 
  updateToolInCache, 
  addToolToCache, 
  removeToolFromCache,
  mergeCatalogDelta
} from '../lib/catalogCache';
import { generateSearchIndex } from '../lib/searchUtils';

/**
 * Arricchisce un array di utensili aggiungendo _searchIndex pre-calcolato
 */
function enrichToolsWithIndex(toolsList) {
  if (!Array.isArray(toolsList)) return [];
  return toolsList.map(t => {
    if (t._searchIndex) return t;
    return {
      ...t,
      _searchIndex: generateSearchIndex(t)
    };
  });
}

/**
 * Fallback resiliente: scarica tutti i record a blocchi di 1000 righe
 * per superare il limite nativo PostgREST se la funzione RPC non è ancora definita.
 */
async function fetchAllToolsInChunks() {
  const PAGE_SIZE = 1000;
  let allData = [];
  let from = 0;
  let hasMore = true;

  while (hasMore) {
    const { data, error } = await supabase
      .from('Utensili_B1')
      .select('*')
      .order('Tipologia', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (error) throw error;
    if (data && data.length > 0) {
      allData = allData.concat(data);
      if (data.length < PAGE_SIZE) {
        hasMore = false;
      } else {
        from += PAGE_SIZE;
      }
    } else {
      hasMore = false;
    }
  }
  return allData;
}

let realtimeChannel = null;

export const useInventoryStore = create((set, get) => ({
  tools: [],
  isLoading: true,
  isSyncing: false,
  lastSyncTime: null,

  setTools: (toolsOrCallback) => set((state) => {
    const resolved = typeof toolsOrCallback === 'function' ? toolsOrCallback(state.tools) : toolsOrCallback;
    const enriched = enrichToolsWithIndex(resolved);
    return { tools: enriched };
  }),

  /**
   * Aggiorna selettivamente un singolo utensile nello store e nella cache locale
   */
  updateTool: (updatedTool) => {
    if (!updatedTool || !updatedTool.id) return;
    const currentTools = get().tools;
    const existing = currentTools.find(t => t.id === updatedTool.id);
    const merged = existing ? { ...existing, ...updatedTool } : updatedTool;
    const enriched = { ...merged, _searchIndex: generateSearchIndex(merged) };
    set({
      tools: currentTools.map(t => t.id === updatedTool.id ? enriched : t)
    });
    updateToolInCache(updatedTool.id, enriched);
  },

  /**
   * Rimuove selettivamente un singolo utensile dallo store e dalla cache locale
   */
  removeTool: (toolId) => {
    if (!toolId) return;
    const currentTools = get().tools;
    set({
      tools: currentTools.filter(t => t.id !== toolId)
    });
    removeToolFromCache(toolId);
  },

  /**
   * Sincronizzazione Catalogo ad alte prestazioni (Delta Sync + Offline-First):
   * 1. Legge all'istante dalla cache IndexedDB locale (render immediato < 5ms).
   * 2. Se esiste un serverSyncTime valido, esegue Delta Sync via `get_tools_delta(p_since)`
   *    scaricando solo i record aggiunti/modificati/eliminati dall'ultimo sync.
   * 3. Al primo avvio, con `forceNetwork = true`, o se la RPC delta non è ancora presente,
   *    esegue full sync (`get_tools_catalog()` o Range Batching) e salva il nuovo watermark.
   */
  fetchTools: async (forceNetwork = false) => {
    let serverSyncTime = null;

    // Fase 1: Cache locale (Offline-first)
    try {
      const cached = await getCachedCatalog();
      if (cached) {
        serverSyncTime = cached.serverSyncTime || null;
        if (!forceNetwork && get().tools.length === 0 && cached.tools && cached.tools.length > 0) {
          const enrichedCached = enrichToolsWithIndex(cached.tools);
          set({ 
            tools: enrichedCached, 
            isLoading: false, 
            lastSyncTime: cached.lastUpdated 
          });
        }
      }
    } catch (cacheErr) {
      console.warn('Lettura cache iniziale non riuscita:', cacheErr);
    }

    set({ isSyncing: true });

    // Fase 2: Delta Sync incrementale (se non forzato e abbiamo già catalogo + watermark)
    if (!forceNetwork && serverSyncTime && get().tools.length > 0) {
      try {
        const { data: deltaData, error: deltaError } = await supabase.rpc('get_tools_delta', {
          p_since: serverSyncTime
        });

        if (!deltaError && deltaData && typeof deltaData === 'object') {
          const upserts = Array.isArray(deltaData.upserts) ? deltaData.upserts : [];
          const deletedIds = Array.isArray(deltaData.deleted_ids) ? deltaData.deleted_ids : [];
          const nextServerTime = deltaData.server_time || serverSyncTime;

          if (upserts.length === 0 && deletedIds.length === 0) {
            // Nessuna modifica: aggiorna solo il watermark senza toccare la lista in RAM
            set({ isLoading: false, isSyncing: false, lastSyncTime: Date.now() });
            saveCatalogToCache(get().tools, nextServerTime);
            return;
          }

          const merged = mergeCatalogDelta(get().tools, upserts, deletedIds);
          const enriched = enrichToolsWithIndex(merged);
          set({
            tools: enriched,
            isLoading: false,
            isSyncing: false,
            lastSyncTime: Date.now()
          });
          saveCatalogToCache(enriched, nextServerTime);
          return;
        }
      } catch (deltaErr) {
        console.warn('Delta sync non disponibile, fallback a full sync:', deltaErr);
      }
    }

    // Fase 3: Full Sync con Supabase (primo avvio, forceNetwork o fallback)
    try {
      let rawTools = null;

      // Prova prima la stored procedure solo se include la colonna Prezzo
      const { data: rpcData, error: rpcError } = await supabase.rpc('get_tools_catalog');
      
      if (!rpcError && Array.isArray(rpcData) && rpcData.length > 0 && ('Prezzo' in rpcData[0])) {
        rawTools = rpcData;
      } else {
        // Fallback automatico a blocchi di 1000 righe con select('*')
        rawTools = await fetchAllToolsInChunks();
      }

      if (rawTools && Array.isArray(rawTools)) {
        const activeTools = rawTools.filter(t => t && t.Stato !== 'ELIMINATO');
        const enriched = enrichToolsWithIndex(activeTools);

        // Ricava il watermark server più recente solo se la colonna updated_at è già attiva sul DB
        let latestUpdatedAt = null;
        for (const t of rawTools) {
          if (t?.updated_at && (!latestUpdatedAt || t.updated_at > latestUpdatedAt)) {
            latestUpdatedAt = t.updated_at;
          }
        }
        const nextSyncTime = latestUpdatedAt || null;

        set({ 
          tools: enriched, 
          isLoading: false, 
          isSyncing: false, 
          lastSyncTime: Date.now() 
        });

        // Salva in IndexedDB in background
        saveCatalogToCache(enriched, nextSyncTime);
      } else {
        set({ isLoading: false, isSyncing: false });
      }
    } catch (err) {
      console.error('Errore sincronizzazione catalogo:', err);
      // Se fallisce ma avevamo la cache locale, rimaniamo usabili
      set({ isLoading: false, isSyncing: false });
    }
  },

  /**
   * Canale Supabase Realtime per ricezione microeventi da altri dispositivi/utenti
   */
  initRealtime: () => {
    if (realtimeChannel) return;

    realtimeChannel = supabase
      .channel('realtime:Utensili_B1')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'Utensili_B1' },
        (payload) => {
          const { eventType, new: newRecord, old: oldRecord } = payload;
          const currentTools = get().tools;

          if (eventType === 'UPDATE' && newRecord) {
            if (newRecord.Stato === 'ELIMINATO') {
              set({
                tools: currentTools.filter(t => t.id !== newRecord.id)
              });
              removeToolFromCache(newRecord.id);
              return;
            }

            // Aggiorna l'utensile mantenendo le proprietà calcolate
            const existing = currentTools.find(t => t.id === newRecord.id);
            const merged = existing ? { ...existing, ...newRecord } : newRecord;
            const enriched = { ...merged, _searchIndex: generateSearchIndex(merged) };

            set({
              tools: currentTools.map(t => t.id === newRecord.id ? enriched : t)
            });
            updateToolInCache(newRecord.id, enriched);
          } else if (eventType === 'INSERT' && newRecord) {
            if (newRecord.Stato === 'ELIMINATO') return;
            // Inserisci nuovo articolo
            const enriched = { ...newRecord, _searchIndex: generateSearchIndex(newRecord) };
            if (!currentTools.some(t => t.id === newRecord.id)) {
              set({ tools: [enriched, ...currentTools] });
              addToolToCache(enriched);
            }
          } else if (eventType === 'DELETE' && oldRecord) {
            // Rimuovi articolo cancellato
            set({
              tools: currentTools.filter(t => t.id !== oldRecord.id)
            });
            removeToolFromCache(oldRecord.id);
          }
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          // Canale Realtime connesso e attivo
        }
      });
  },

  cleanupRealtime: () => {
    if (realtimeChannel) {
      supabase.removeChannel(realtimeChannel);
      realtimeChannel = null;
    }
  }
}));
