import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  CheckCheck,
  Sparkles,
  Megaphone,
  Wrench,
  ArrowRight,
  ZoomIn,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  ModalHeader,
  ModalBody,
  ModalFooter,
} from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { useAnnouncementsStore } from '@/store/useAnnouncementsStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useNavigationStore } from '@/store/useNavigationStore';

const KIND_META = {
  changelog: {
    label: 'Novità',
    icon: Sparkles,
    badgeClass: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20',
  },
  announcement: {
    label: 'Avviso',
    icon: Megaphone,
    badgeClass: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25',
  },
  maintenance: {
    label: 'Manutenzione',
    icon: Wrench,
    badgeClass: 'bg-orange-500/12 text-orange-700 dark:text-orange-300 border-orange-500/25',
  },
};

const ALLOWED_VIEWS_BY_ROLE = {
  Operatore: new Set(['home', 'requests', 'multimovement', 'produzione', 'history']),
  Manager: new Set([
    'home',
    'requests',
    'multimovement',
    'produzione',
    'riaffilature',
    'commesse',
    'history',
    'manager_dashboard',
    'manager_costs',
    'manager_commesse',
  ]),
  Admin: null,
};

function canAccessView(view, role) {
  if (!view) return false;
  const allowed = ALLOWED_VIEWS_BY_ROLE[role || 'Operatore'];
  if (!allowed) return true;
  return allowed.has(view);
}

function formatRelativeDate(isoDate) {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';

  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Adesso';
  if (diffMin < 60) return `${diffMin} min fa`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h fa`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Ieri';
  if (diffDays < 7) return `${diffDays} giorni fa`;

  return date.toLocaleDateString('it-IT', {
    day: '2-digit',
    month: 'short',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

function flattenEntries(announcements) {
  const entries = [];
  for (const announcement of announcements || []) {
    const items = Array.isArray(announcement.items) ? announcement.items : [];
    const isAdminOnly =
      Array.isArray(announcement.target_roles) &&
      announcement.target_roles.length === 1 &&
      announcement.target_roles[0] === 'Admin';

    items.forEach((item, idx) => {
      entries.push({
        key: `${announcement.id}:${idx}`,
        announcementId: announcement.id,
        kind: announcement.kind || 'changelog',
        priority: announcement.priority || 'normal',
        publishedAt: announcement.published_at,
        isAdminOnly,
        item,
      });
    });
  }
  return entries;
}

/**
 * Pannello minimale "Novità e Avvisi" dentro il menu Utente (Sidebar).
 * - Solo titolo autodescrittivo con "Dettagli →" inline + anteprima immagine leggibile.
 * - Cliccando su una voce o "Dettagli →" apre il modale centrale portando a quella sezione.
 */
export function AnnouncementsMiniPanel({ onRequestCloseMenu }) {
  const currentUser = useAuthStore((s) => s.currentUser);
  const announcements = useAnnouncementsStore((s) => s.announcements);
  const readIds = useAnnouncementsStore((s) => s.readIds);
  const hideAnnouncementsPopup = useAnnouncementsStore((s) => s.hideAnnouncementsPopup);
  const setHideAnnouncementsPopup = useAnnouncementsStore((s) => s.setHideAnnouncementsPopup);
  const markAsRead = useAnnouncementsStore((s) => s.markAsRead);
  const markAllAsRead = useAnnouncementsStore((s) => s.markAllAsRead);
  const openArchive = useAnnouncementsStore((s) => s.openArchive);

  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const entries = useMemo(() => flattenEntries(announcements), [announcements]);
  const unreadCount = useMemo(
    () => announcements.filter((a) => !readSet.has(a.id)).length,
    [announcements, readSet]
  );

  if (!currentUser) return null;

  const userId = currentUser.id;

  const handleOpenDetail = (entry) => {
    if (!readSet.has(entry.announcementId)) {
      markAsRead(entry.announcementId, userId);
    }
    if (onRequestCloseMenu) onRequestCloseMenu();
    openArchive(entry.key);
  };

  const handleOpenAll = () => {
    if (onRequestCloseMenu) onRequestCloseMenu();
    openArchive(null);
  };

  return (
    <div className="flex flex-col max-h-[min(480px,68dvh)]">
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar divide-y divide-slate-200/80 dark:divide-slate-800 pr-1">
        {entries.length === 0 ? (
          <div className="py-8 px-2 text-center">
            <Sparkles size={18} className="mx-auto text-slate-400 mb-1.5" />
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
              Nessuna novità al momento
            </p>
          </div>
        ) : (
          entries.map((entry) => {
            const isUnread = !readSet.has(entry.announcementId);
            const isUrgent = entry.priority === 'urgent' || entry.priority === 'important';
            const previewImg = Array.isArray(entry.item.images) ? entry.item.images[0] : null;
            const selfDescriptiveTitle = entry.item.area || entry.item.text;

            return (
              <div
                key={entry.key}
                onClick={() => handleOpenDetail(entry)}
                className="py-3 first:pt-1 last:pb-1 cursor-pointer group space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {isUnread && (
                      <span
                        className={cn(
                          'w-2 h-2 rounded-full shrink-0',
                          isUrgent ? 'bg-accent-orange' : 'bg-sky-500'
                        )}
                        aria-label="Non letto"
                      />
                    )}
                    {entry.isAdminOnly && (
                      <span className="px-1.5 py-0.5 rounded-md bg-amber-500/12 text-amber-700 dark:text-amber-300 text-xs font-bold leading-none">
                        Admin
                      </span>
                    )}
                    <span className="app-caption text-slate-400 dark:text-slate-500">
                      {formatRelativeDate(entry.publishedAt)}
                    </span>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-slate-800 dark:text-slate-100">
                  <span className="font-bold">{selfDescriptiveTitle}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpenDetail(entry);
                    }}
                    className="inline-flex items-center gap-0.5 ml-1.5 font-bold text-sky-600 dark:text-sky-400 group-hover:underline cursor-pointer align-baseline"
                  >
                    <span>Dettagli</span>
                    <ArrowRight size={12} className="shrink-0" />
                  </button>
                </p>

                {previewImg && (
                  <div className="rounded-xl overflow-hidden border border-slate-200/80 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950 group-hover:border-sky-400 dark:group-hover:border-sky-600 transition-colors">
                    <img
                      src={previewImg.src}
                      alt={previewImg.caption || selfDescriptiveTitle}
                      loading="lazy"
                      className="w-full h-auto max-h-40 object-contain"
                    />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="pt-2.5 mt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-2 shrink-0">
        <button
          type="button"
          role="switch"
          aria-checked={!hideAnnouncementsPopup}
          onClick={() => setHideAnnouncementsPopup(!hideAnnouncementsPopup, userId)}
          className="w-full py-1 px-1 rounded-lg flex items-center justify-between gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
        >
          <span>Mostra novità all&apos;avvio</span>
          <Switch
            checked={!hideAnnouncementsPopup}
            tabIndex={-1}
            aria-hidden="true"
            className="pointer-events-none"
          />
        </button>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          {unreadCount > 0 ? (
            <button
              type="button"
              onClick={() => markAllAsRead(userId)}
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 transition-colors cursor-pointer"
            >
              <CheckCheck size={13} />
              <span>Segna letti</span>
            </button>
          ) : (
            <span className="app-caption text-slate-400 dark:text-slate-500">Tutto letto</span>
          )}

          {entries.length > 0 && (
            <button
              type="button"
              onClick={handleOpenAll}
              className="inline-flex items-center gap-1 text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
            >
              <span>Apri tutte</span>
              <ArrowRight size={12} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Modale Centrale "Novità e Avvisi" (Archivio completo + Pop-up intelligente all'avvio).
 * - Header editoriale compatto e deciso (icona nitida + titolo forte + X allineata).
 * - Separazione chiara tra le novità tramite blocchi puliti su canvas neutro (zero doppi box annidati).
 */
export function AnnouncementsArchiveModal() {
  const currentUser = useAuthStore((s) => s.currentUser);
  const setCurrentView = useNavigationStore((s) => s.setCurrentView);

  const announcements = useAnnouncementsStore((s) => s.announcements);
  const readIds = useAnnouncementsStore((s) => s.readIds);
  const isArchiveOpen = useAnnouncementsStore((s) => s.isArchiveOpen);
  const focusedItemKey = useAnnouncementsStore((s) => s.focusedItemKey);
  const hideAnnouncementsPopup = useAnnouncementsStore((s) => s.hideAnnouncementsPopup);
  const closeArchive = useAnnouncementsStore((s) => s.closeArchive);
  const clearFocusedItem = useAnnouncementsStore((s) => s.clearFocusedItem);
  const markAsRead = useAnnouncementsStore((s) => s.markAsRead);
  const markAllAsRead = useAnnouncementsStore((s) => s.markAllAsRead);
  const setHideAnnouncementsPopup = useAnnouncementsStore((s) => s.setHideAnnouncementsPopup);

  const [previewImage, setPreviewImage] = useState(null);
  const [highlightedKey, setHighlightedKey] = useState(null);
  const sectionRefs = useRef(new Map());

  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const entries = useMemo(() => flattenEntries(announcements), [announcements]);
  const unreadCount = useMemo(
    () => announcements.filter((a) => !readSet.has(a.id)).length,
    [announcements, readSet]
  );

  useEffect(() => {
    if (!isArchiveOpen || !focusedItemKey) return;

    const timer = setTimeout(() => {
      const node = sectionRefs.current.get(focusedItemKey);
      if (node) {
        node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setHighlightedKey(focusedItemKey);
      clearFocusedItem();
    }, 120);

    return () => clearTimeout(timer);
  }, [isArchiveOpen, focusedItemKey, clearFocusedItem]);

  useEffect(() => {
    if (!highlightedKey) return;
    const clearTimer = setTimeout(() => setHighlightedKey(null), 2200);
    return () => clearTimeout(clearTimer);
  }, [highlightedKey]);

  if (!currentUser) return null;

  const userId = currentUser.id;
  const userRole = currentUser.ruolo || 'Operatore';

  const handleNavigate = (targetView, announcementId) => {
    if (!readSet.has(announcementId)) {
      markAsRead(announcementId, userId);
    }
    closeArchive();
    setCurrentView(targetView);
  };

  return (
    <>
      <Dialog
        open={isArchiveOpen}
        onOpenChange={(open) => {
          if (!open) closeArchive();
        }}
      >
        <DialogContent size="lg" showCloseButton={false}>
          {/* Header editoriale compatto e nitido */}
          <div className="px-5 sm:px-7 py-4 border-b border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Bell size={18} />
              </div>
              <div className="flex items-center gap-2.5 min-w-0">
                <DialogTitle className="text-lg font-black tracking-tight text-slate-900 dark:text-white leading-none">
                  Novità e Avvisi
                </DialogTitle>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-sky-500/12 text-sky-700 dark:text-sky-300 text-xs font-bold leading-none">
                    {unreadCount} {unreadCount === 1 ? 'nuovo' : 'nuovi'}
                  </span>
                )}
              </div>
            </div>

            <DialogClose
              aria-label="Chiudi"
              className="shrink-0 w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X size={18} />
            </DialogClose>
          </div>

          {/* Canvas leggermente tinteggiato con card ben separate */}
          <ModalBody className="p-4 sm:p-6 bg-slate-100/70 dark:bg-slate-950/70">
            {entries.length === 0 ? (
              <p className="app-body text-sm text-slate-500 dark:text-slate-400 text-center py-12 px-6">
                Nessuna novità o comunicazione presente al momento.
              </p>
            ) : (
              <div className="space-y-4">
                {entries.map((entry) => {
                  const isUnread = !readSet.has(entry.announcementId);
                  const isUrgent = entry.priority === 'urgent' || entry.priority === 'important';
                  const isHighlighted = highlightedKey === entry.key;
                  const kindMeta = KIND_META[entry.kind] || KIND_META.changelog;
                  const KindIcon = kindMeta.icon;
                  const benefits = Array.isArray(entry.item.benefits) ? entry.item.benefits : [];
                  const images = Array.isArray(entry.item.images) ? entry.item.images : [];
                  const showAction = canAccessView(entry.item.targetView, userRole);
                  const shortTitle = entry.item.area || entry.item.text;
                  const fullDescription = entry.item.details || entry.item.text;

                  return (
                    <section
                      key={entry.key}
                      ref={(el) => {
                        if (el) sectionRefs.current.set(entry.key, el);
                        else sectionRefs.current.delete(entry.key);
                      }}
                      onClick={() => {
                        if (isUnread) markAsRead(entry.announcementId, userId);
                      }}
                      className={cn(
                        'rounded-2xl border bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs transition-all duration-300',
                        isHighlighted
                          ? 'border-sky-400 dark:border-sky-500 ring-2 ring-sky-500/25'
                          : isUnread
                          ? isUrgent
                            ? 'border-orange-300/80 dark:border-orange-800/80 border-l-4 border-l-accent-orange'
                            : 'border-slate-200/90 dark:border-slate-800 border-l-4 border-l-sky-500'
                          : 'border-slate-200/80 dark:border-slate-800'
                      )}
                    >
                      {/* Metadati */}
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-bold',
                              kindMeta.badgeClass
                            )}
                          >
                            <KindIcon size={12} className="shrink-0" />
                            <span>{kindMeta.label}</span>
                          </span>

                          {entry.isAdminOnly && (
                            <span className="px-1.5 py-0.5 rounded-md border border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-bold">
                              Admin
                            </span>
                          )}

                          {isUnread && (
                            <span
                              className={cn(
                                'px-1.5 py-0.5 rounded-full text-xs font-bold text-white',
                                isUrgent ? 'bg-accent-orange' : 'bg-sky-600'
                              )}
                            >
                              Nuovo
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="app-caption text-slate-400 dark:text-slate-500">
                            {formatRelativeDate(entry.publishedAt)}
                          </span>
                          {isUnread && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                markAsRead(entry.announcementId, userId);
                              }}
                              aria-label="Segna come letto"
                              title="Segna come letto"
                              className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-sky-600 hover:bg-sky-500/10 dark:hover:text-sky-400 transition-colors cursor-pointer"
                            >
                              <Check size={14} />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Titolo */}
                      <h3 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white leading-snug">
                        {shortTitle}
                      </h3>

                      {/* Descrizione */}
                      {fullDescription && fullDescription !== shortTitle && (
                        <p className="app-body text-sm text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                          {fullDescription}
                        </p>
                      )}

                      {/* Benefici */}
                      {benefits.length > 0 && (
                        <ul className="mt-3 space-y-1.5">
                          {benefits.map((benefit, bIdx) => (
                            <li
                              key={bIdx}
                              className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed"
                            >
                              <Check
                                size={14}
                                className="text-emerald-500 shrink-0 mt-0.5"
                                aria-hidden="true"
                              />
                              <span className="app-body text-xs">{benefit}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {/* Immagini ad alta nitidezza */}
                      {images.length > 0 && (
                        <div
                          className={cn(
                            'grid gap-3 mt-4',
                            images.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                          )}
                        >
                          {images.map((img, iIdx) => (
                            <button
                              key={iIdx}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setPreviewImage(img);
                              }}
                              className="group relative text-left rounded-xl overflow-hidden border border-slate-200/90 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950 hover:border-sky-400 dark:hover:border-sky-600 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue/50"
                            >
                              <img
                                src={img.src}
                                alt={img.caption || shortTitle}
                                loading="lazy"
                                className="w-full h-auto max-h-80 object-contain mx-auto"
                              />
                              <span className="absolute top-2 right-2 w-7 h-7 rounded-lg bg-slate-900/75 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                <ZoomIn size={14} />
                              </span>
                              {img.caption && (
                                <div className="px-3 py-2 bg-white dark:bg-slate-900 border-t border-slate-200/80 dark:border-slate-800">
                                  <p className="app-body text-xs text-slate-500 dark:text-slate-400 leading-snug">
                                    {img.caption}
                                  </p>
                                </div>
                              )}
                            </button>
                          ))}
                        </div>
                      )}

                      {showAction && (
                        <div className="mt-3.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleNavigate(entry.item.targetView, entry.announcementId);
                            }}
                            className="inline-flex items-center gap-1 text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                          >
                            <span>{entry.item.actionLabel || 'Apri sezione'}</span>
                            <ArrowRight size={13} />
                          </button>
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            )}
          </ModalBody>

          <ModalFooter className="flex-wrap gap-3 px-5 sm:px-7 py-4 bg-white dark:bg-slate-900 border-t border-slate-200/80 dark:border-slate-800">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
              <Checkbox
                checked={hideAnnouncementsPopup}
                onCheckedChange={(checked) => setHideAnnouncementsPopup(Boolean(checked), userId)}
              />
              <span>Non mostrare più all&apos;avvio</span>
            </label>

            <div className="flex items-center gap-2 ml-auto">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => markAllAsRead(userId)}
                  className="action-btn action-btn-secondary py-2 px-3.5 rounded-xl text-xs font-black tracking-wider whitespace-nowrap flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCheck size={14} />
                  <span>Segna tutti letti</span>
                </button>
              )}
              <button
                type="button"
                onClick={closeArchive}
                className="action-btn action-btn-primary py-2 px-4 rounded-xl text-xs font-black tracking-wider whitespace-nowrap cursor-pointer"
              >
                Chiudi
              </button>
            </div>
          </ModalFooter>
        </DialogContent>
      </Dialog>

      {/* Lightbox Anteprima Screenshot */}
      <Dialog open={Boolean(previewImage)} onOpenChange={(open) => !open && setPreviewImage(null)}>
        <DialogContent size="xl" showCloseButton={false} className="z-[var(--z-dialog-2)]">
          <ModalHeader
            icon={<ZoomIn size={20} />}
            title={previewImage?.caption || 'Anteprima schermata'}
          />
          <ModalBody className="p-4 sm:p-6 flex items-center justify-center bg-slate-100/70 dark:bg-slate-950/70">
            {previewImage && (
              <img
                src={previewImage.src}
                alt={previewImage.caption || 'Anteprima novità'}
                className="max-w-full max-h-[72dvh] rounded-xl border border-slate-200 dark:border-slate-800 shadow-lg object-contain"
              />
            )}
          </ModalBody>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default AnnouncementsArchiveModal;
