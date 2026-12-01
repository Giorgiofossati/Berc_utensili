import { create } from 'zustand';
import { supabase } from '../lib/supabase';

const CACHE_KEY = 'berc_announcements_v1';
const readsKey = (userId) => `berc_announcement_reads_v1_${userId}`;
const prefsKey = (userId) => `berc_announcement_prefs_v1_${userId}`;

const loadJson = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore storage errors
  }
  return fallback;
};

const saveJson = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
};

const filterByRole = (list, role) => {
  const effectiveRole = role || 'Operatore';
  return (list || []).filter((item) => {
    if (!Array.isArray(item.target_roles) || item.target_roles.length === 0) return true;
    return item.target_roles.includes(effectiveRole);
  });
};

let realtimeChannel = null;
let realtimeDebounceTimer = null;

export const useAnnouncementsStore = create((set, get) => ({
  announcements: [],
  readIds: [],
  isLoading: false,
  error: null,
  activeUserId: null,
  activeRole: null,

  // Preferenze pop-up automatico all'avvio (sincronizzate su `utenti` + localStorage)
  hideAnnouncementsPopup: false,
  popupSeenAt: null,
  hasAutoTriggeredThisSession: false,

  // Stato globale del modale centrale "Novità e Avvisi" (Archivio completo)
  isArchiveOpen: false,
  focusedItemKey: null,
  openedAutomatically: false,

  openArchive: (itemKey = null, { autoOpened = false } = {}) => {
    set({
      isArchiveOpen: true,
      focusedItemKey: itemKey,
      openedAutomatically: autoOpened,
    });
  },

  clearFocusedItem: () => set({ focusedItemKey: null }),

  closeArchive: () => {
    const { announcements, activeUserId, hideAnnouncementsPopup, popupSeenAt } = get();
    const latestPublishedAt = announcements[0]?.published_at || null;

    set({
      isArchiveOpen: false,
      focusedItemKey: null,
      openedAutomatically: false,
    });

    // Registra che il pop-up è stato visto fino alla release più recente
    // così non si riapre ai reload successivi pur mantenendo il contatore non letti.
    if (activeUserId && latestPublishedAt) {
      const currentSeenMs = popupSeenAt ? new Date(popupSeenAt).getTime() : 0;
      const latestMs = new Date(latestPublishedAt).getTime();
      if (!Number.isNaN(latestMs) && latestMs > currentSeenMs) {
        const nextPrefs = {
          hideAnnouncementsPopup,
          popupSeenAt: latestPublishedAt,
        };
        saveJson(prefsKey(activeUserId), nextPrefs);
        set({ popupSeenAt: latestPublishedAt });

        supabase
          .from('utenti')
          .update({ announcements_popup_seen_at: latestPublishedAt })
          .eq('id', activeUserId)
          .then(({ error }) => {
            if (error) {
              console.warn('Aggiornamento announcements_popup_seen_at saltato:', error.message);
            }
          });
      }
    }
  },

  setHideAnnouncementsPopup: async (hide, userId) => {
    const uid = userId || get().activeUserId;
    const nextHide = Boolean(hide);
    set({ hideAnnouncementsPopup: nextHide });

    if (!uid) return;
    const nextPrefs = {
      hideAnnouncementsPopup: nextHide,
      popupSeenAt: get().popupSeenAt,
    };
    saveJson(prefsKey(uid), nextPrefs);

    try {
      const { error } = await supabase
        .from('utenti')
        .update({ hide_announcements_popup: nextHide })
        .eq('id', uid);
      if (error) {
        console.warn('Aggiornamento hide_announcements_popup saltato:', error.message);
      }
    } catch (err) {
      console.warn('Errore rete hide_announcements_popup:', err?.message || err);
    }
  },

  fetchAnnouncements: async (userId, role) => {
    if (!userId) return;
    const effectiveRole = role || 'Operatore';

    const cachedAnnouncements = filterByRole(loadJson(CACHE_KEY, []), effectiveRole);
    const cachedReads = loadJson(readsKey(userId), []);
    const cachedPrefs = loadJson(prefsKey(userId), {
      hideAnnouncementsPopup: false,
      popupSeenAt: null,
    });

    if (get().activeUserId !== userId || get().announcements.length === 0) {
      set({
        announcements: cachedAnnouncements,
        readIds: cachedReads,
        hideAnnouncementsPopup: Boolean(cachedPrefs.hideAnnouncementsPopup),
        popupSeenAt: cachedPrefs.popupSeenAt || null,
        activeUserId: userId,
        activeRole: effectiveRole,
      });
    }

    set({ isLoading: true, error: null, activeUserId: userId, activeRole: effectiveRole });

    try {
      const [annRes, readsRes, prefsRes] = await Promise.all([
        supabase
          .from('app_announcements')
          .select('id, slug, title, summary, items, kind, priority, target_roles, version, is_published, published_at, created_at')
          .eq('is_published', true)
          .order('published_at', { ascending: false })
          .limit(50),
        supabase
          .from('app_announcement_reads')
          .select('announcement_id')
          .eq('user_id', userId),
        supabase
          .from('utenti')
          .select('hide_announcements_popup, announcements_popup_seen_at')
          .eq('id', userId)
          .maybeSingle(),
      ]);

      if (annRes.error) {
        console.warn('app_announcements fetch skipped/fallback:', annRes.error.message);
        set({ isLoading: false, error: null });
        return;
      }

      const rawList = Array.isArray(annRes.data) ? annRes.data : [];
      saveJson(CACHE_KEY, rawList);
      const visibleList = filterByRole(rawList, effectiveRole);

      let nextReadIds = cachedReads;
      if (!readsRes.error && Array.isArray(readsRes.data)) {
        nextReadIds = readsRes.data.map((r) => r.announcement_id);
        saveJson(readsKey(userId), nextReadIds);
      }

      let nextHidePopup = Boolean(cachedPrefs.hideAnnouncementsPopup);
      let nextPopupSeenAt = cachedPrefs.popupSeenAt || null;
      if (!prefsRes.error && prefsRes.data) {
        nextHidePopup = Boolean(prefsRes.data.hide_announcements_popup);
        // Supabase è sempre la fonte di verità: se azzerato a NULL sul DB, non riusare il vecchio cache locale
        nextPopupSeenAt = prefsRes.data.announcements_popup_seen_at ?? null;
        saveJson(prefsKey(userId), {
          hideAnnouncementsPopup: nextHidePopup,
          popupSeenAt: nextPopupSeenAt,
        });
      }

      set({
        announcements: visibleList,
        readIds: nextReadIds,
        hideAnnouncementsPopup: nextHidePopup,
        popupSeenAt: nextPopupSeenAt,
        isLoading: false,
        error: null,
      });

      // Pop-up intelligente all'avvio:
      // si apre una sola volta per sessione solo se:
      // 1. l'utente non ha disattivato il pop-up (`hideAnnouncementsPopup === false`)
      // 2. esistono annunci non letti pubblicati dopo `popupSeenAt` (o mai visti prima)
      if (!get().hasAutoTriggeredThisSession && !nextHidePopup && visibleList.length > 0) {
        const readSet = new Set(nextReadIds);
        const seenMs = nextPopupSeenAt ? new Date(nextPopupSeenAt).getTime() : 0;
        const hasUnseenUnread = visibleList.some((a) => {
          if (readSet.has(a.id)) return false;
          const pubMs = new Date(a.published_at).getTime();
          return Number.isNaN(pubMs) ? !nextPopupSeenAt : pubMs > seenMs;
        });

        set({ hasAutoTriggeredThisSession: true });
        if (hasUnseenUnread) {
          get().openArchive(null, { autoOpened: true });
        }
      }
    } catch (err) {
      console.warn('Errore caricamento annunci:', err?.message || err);
      set({ isLoading: false, error: null });
    }
  },

  markAsRead: async (announcementId, userId) => {
    const uid = userId || get().activeUserId;
    if (!announcementId || !uid) return;

    const currentReadIds = get().readIds;
    if (currentReadIds.includes(announcementId)) return;

    const updated = [...currentReadIds, announcementId];
    saveJson(readsKey(uid), updated);
    set({ readIds: updated });

    try {
      const { error } = await supabase
        .from('app_announcement_reads')
        .upsert(
          { announcement_id: announcementId, user_id: uid, read_at: new Date().toISOString() },
          { onConflict: 'announcement_id,user_id' }
        );
      if (error) {
        console.warn('Errore salvataggio lettura annuncio:', error.message);
      }
    } catch (err) {
      console.warn('Errore rete salvataggio lettura annuncio:', err?.message || err);
    }
  },

  markAllAsRead: async (userId) => {
    const uid = userId || get().activeUserId;
    if (!uid) return;

    const { announcements, readIds } = get();
    const readSet = new Set(readIds);
    const unreadIds = announcements.map((a) => a.id).filter((id) => !readSet.has(id));
    if (unreadIds.length === 0) return;

    const updated = [...readIds, ...unreadIds];
    saveJson(readsKey(uid), updated);
    set({ readIds: updated });

    try {
      const now = new Date().toISOString();
      const rows = unreadIds.map((id) => ({
        announcement_id: id,
        user_id: uid,
        read_at: now,
      }));
      const { error } = await supabase
        .from('app_announcement_reads')
        .upsert(rows, { onConflict: 'announcement_id,user_id' });
      if (error) {
        console.warn('Errore salvataggio lettura multipla annunci:', error.message);
      }
    } catch (err) {
      console.warn('Errore rete lettura multipla annunci:', err?.message || err);
    }
  },

  initRealtime: (userId, role) => {
    if (!userId) return;
    get().cleanupRealtime();

    realtimeChannel = supabase
      .channel('realtime:app_announcements')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'app_announcements' },
        () => {
          clearTimeout(realtimeDebounceTimer);
          realtimeDebounceTimer = setTimeout(() => {
            get().fetchAnnouncements(userId, role);
          }, 350);
        }
      )
      .subscribe();
  },

  cleanupRealtime: () => {
    clearTimeout(realtimeDebounceTimer);
    if (realtimeChannel) {
      supabase.removeChannel(realtimeChannel);
      realtimeChannel = null;
    }
  },

  reset: () => {
    get().cleanupRealtime();
    set({
      announcements: [],
      readIds: [],
      isLoading: false,
      error: null,
      activeUserId: null,
      activeRole: null,
      hideAnnouncementsPopup: false,
      popupSeenAt: null,
      hasAutoTriggeredThisSession: false,
      isArchiveOpen: false,
      focusedItemKey: null,
      openedAutomatically: false,
    });
  },
}));
