import { create } from 'zustand';

export const ROW_DENSITY_CONFIG = {
  ultra: { id: 'ultra', label: 'Ultra', shortLabel: '36px', height: 36, headerPy: 'py-1.5', cellPy: 'py-1' },
  compact: { id: 'compact', label: 'Compatta', shortLabel: '44px', height: 44, headerPy: 'py-2', cellPy: 'py-1.5' },
  standard: { id: 'standard', label: 'Standard', shortLabel: '52px', height: 52, headerPy: 'py-2.5', cellPy: 'py-2' },
  comfortable: { id: 'comfortable', label: 'Comoda', shortLabel: '60px', height: 60, headerPy: 'py-3', cellPy: 'py-2.5' },
};

export const TEXT_SCALE_CONFIG = {
  sm: { id: 'sm', label: 'Piccolo', factor: 0.88, pct: '88%' },
  md: { id: 'md', label: 'Normale', factor: 1.0, pct: '100%' },
  lg: { id: 'lg', label: 'Grande', factor: 1.12, pct: '112%' },
  xl: { id: 'xl', label: 'Extra', factor: 1.24, pct: '124%' },
};

export const DISPLAY_PRESETS = {
  auto: { id: 'auto', label: 'Smart Auto', description: 'Calibrato sullo schermo' },
  dense: { id: 'dense', label: 'Massima Densità', description: 'Più righe visibili', rowDensity: 'ultra', appScale: 'sm', tableScale: 'sm' },
  balanced: { id: 'balanced', label: 'Bilanciato', description: 'Equilibrio ottimale', rowDensity: 'compact', appScale: 'md', tableScale: 'md' },
  readable: { id: 'readable', label: 'Alta Leggibilità', description: 'Testo e righe ampi', rowDensity: 'comfortable', appScale: 'lg', tableScale: 'lg' },
  custom: { id: 'custom', label: 'Personalizzato', description: 'Controllo manuale' },
};

export function computeSmartProfile(width, height) {
  const w = width ?? (typeof window !== 'undefined' ? window.innerWidth : 1280);
  const h = height ?? (typeof window !== 'undefined' ? window.innerHeight : 800);

  if (w < 768 || h < 680) {
    return {
      rowDensity: 'compact',
      appScale: 'md',
      tableScale: 'md',
      reason: 'Schermo compatto / Touch',
    };
  }
  if (w >= 1440 && h >= 880) {
    return {
      rowDensity: 'standard',
      appScale: 'lg',
      tableScale: 'lg',
      reason: 'Monitor ampio',
    };
  }
  return {
    rowDensity: 'compact',
    appScale: 'md',
    tableScale: 'md',
    reason: 'Desktop standard',
  };
}

function getStorageKey(userId) {
  return `berc_ui_prefs_${userId || 'guest'}`;
}

function getCurrentUserId() {
  try {
    const raw = localStorage.getItem('berc_user');
    if (raw) {
      const parsed = JSON.parse(raw);
      return parsed?.id || 'guest';
    }
  } catch { /* ignore */ }
  return 'guest';
}

function loadPrefs(userId) {
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        preset: DISPLAY_PRESETS[parsed.preset] ? parsed.preset : 'auto',
        rowDensity: ROW_DENSITY_CONFIG[parsed.rowDensity] ? parsed.rowDensity : 'compact',
        linkTextScale: typeof parsed.linkTextScale === 'boolean' ? parsed.linkTextScale : true,
        appScale: TEXT_SCALE_CONFIG[parsed.appScale] ? parsed.appScale : 'md',
        tableScale: TEXT_SCALE_CONFIG[parsed.tableScale] ? parsed.tableScale : 'md',
      };
    }
  } catch { /* ignore */ }
  return {
    preset: 'auto',
    rowDensity: 'compact',
    linkTextScale: true,
    appScale: 'md',
    tableScale: 'md',
  };
}

function savePrefs(userId, prefs) {
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify({
      preset: prefs.preset,
      rowDensity: prefs.rowDensity,
      linkTextScale: prefs.linkTextScale,
      appScale: prefs.appScale,
      tableScale: prefs.tableScale,
    }));
  } catch { /* ignore */ }
}

export function resolveEffectiveProfile(state) {
  if (state.preset === 'auto') {
    const smart = state.smartProfile || computeSmartProfile();
    return {
      rowDensity: smart.rowDensity,
      appScale: smart.appScale,
      tableScale: smart.tableScale,
      reason: smart.reason,
    };
  }
  return {
    rowDensity: state.rowDensity,
    appScale: state.appScale,
    tableScale: state.linkTextScale ? state.appScale : state.tableScale,
    reason: DISPLAY_PRESETS[state.preset]?.description || 'Personalizzato',
  };
}

export function applyUiScaleCss(effective) {
  if (typeof document === 'undefined') return;
  const appFactor = TEXT_SCALE_CONFIG[effective.appScale]?.factor ?? 1;
  const tableFactor = TEXT_SCALE_CONFIG[effective.tableScale]?.factor ?? 1;
  const root = document.documentElement;
  root.style.setProperty('--app-font-scale', String(appFactor));
  root.style.setProperty('--table-font-scale', String(tableFactor));
}

const initialUserId = getCurrentUserId();
const initialPrefs = loadPrefs(initialUserId);
const initialSmart = computeSmartProfile();
applyUiScaleCss(resolveEffectiveProfile({ ...initialPrefs, smartProfile: initialSmart }));

export const useUiPreferencesStore = create((set, get) => ({
  userId: initialUserId,
  ...initialPrefs,
  smartProfile: initialSmart,

  syncForUser: (userId) => {
    const uid = userId || 'guest';
    const loaded = loadPrefs(uid);
    const smart = computeSmartProfile();
    set({ userId: uid, ...loaded, smartProfile: smart });
    applyUiScaleCss(resolveEffectiveProfile({ ...loaded, smartProfile: smart }));
  },

  updateViewport: () => {
    const smart = computeSmartProfile();
    const state = get();
    if (
      state.smartProfile.rowDensity === smart.rowDensity &&
      state.smartProfile.appScale === smart.appScale &&
      state.smartProfile.tableScale === smart.tableScale
    ) {
      return;
    }
    set({ smartProfile: smart });
    applyUiScaleCss(resolveEffectiveProfile({ ...state, smartProfile: smart }));
  },

  setPreset: (presetId) => set((state) => {
    const presetDef = DISPLAY_PRESETS[presetId];
    if (!presetDef) return state;

    const next = { ...state, preset: presetId };
    if (presetId !== 'auto' && presetId !== 'custom') {
      next.rowDensity = presetDef.rowDensity;
      next.appScale = presetDef.appScale;
      next.tableScale = presetDef.tableScale;
      next.linkTextScale = true;
    }
    savePrefs(state.userId, next);
    applyUiScaleCss(resolveEffectiveProfile(next));
    return next;
  }),

  setRowDensity: (rowDensity) => set((state) => {
    if (!ROW_DENSITY_CONFIG[rowDensity]) return state;
    const baseEffective = resolveEffectiveProfile(state);
    const next = {
      ...state,
      preset: 'custom',
      rowDensity,
      appScale: state.preset === 'auto' ? baseEffective.appScale : state.appScale,
      tableScale: state.preset === 'auto' ? baseEffective.tableScale : state.tableScale,
    };
    savePrefs(state.userId, next);
    applyUiScaleCss(resolveEffectiveProfile(next));
    return next;
  }),

  cycleRowDensity: () => {
    const order = ['ultra', 'compact', 'standard', 'comfortable'];
    const current = resolveEffectiveProfile(get()).rowDensity;
    const nextDensity = order[(order.indexOf(current) + 1) % order.length];
    get().setRowDensity(nextDensity);
  },

  setLinkTextScale: (linked) => set((state) => {
    const baseEffective = resolveEffectiveProfile(state);
    const next = {
      ...state,
      preset: state.preset === 'auto' ? 'custom' : state.preset,
      linkTextScale: Boolean(linked),
      appScale: state.preset === 'auto' ? baseEffective.appScale : state.appScale,
      tableScale: linked
        ? (state.preset === 'auto' ? baseEffective.appScale : state.appScale)
        : (state.preset === 'auto' ? baseEffective.tableScale : state.tableScale),
    };
    savePrefs(state.userId, next);
    applyUiScaleCss(resolveEffectiveProfile(next));
    return next;
  }),

  setAppScale: (appScale) => set((state) => {
    if (!TEXT_SCALE_CONFIG[appScale]) return state;
    const baseEffective = resolveEffectiveProfile(state);
    const next = {
      ...state,
      preset: 'custom',
      rowDensity: state.preset === 'auto' ? baseEffective.rowDensity : state.rowDensity,
      appScale,
      tableScale: state.linkTextScale
        ? appScale
        : (state.preset === 'auto' ? baseEffective.tableScale : state.tableScale),
    };
    savePrefs(state.userId, next);
    applyUiScaleCss(resolveEffectiveProfile(next));
    return next;
  }),

  setTableScale: (tableScale) => set((state) => {
    if (!TEXT_SCALE_CONFIG[tableScale]) return state;
    const baseEffective = resolveEffectiveProfile(state);
    const next = {
      ...state,
      preset: 'custom',
      rowDensity: state.preset === 'auto' ? baseEffective.rowDensity : state.rowDensity,
      appScale: state.linkTextScale
        ? tableScale
        : (state.preset === 'auto' ? baseEffective.appScale : state.appScale),
      tableScale,
    };
    savePrefs(state.userId, next);
    applyUiScaleCss(resolveEffectiveProfile(next));
    return next;
  }),

  resetToDefaults: () => set((state) => {
    const smart = computeSmartProfile();
    const next = {
      ...state,
      preset: 'auto',
      rowDensity: 'compact',
      linkTextScale: true,
      appScale: 'md',
      tableScale: 'md',
      smartProfile: smart,
    };
    savePrefs(state.userId, next);
    applyUiScaleCss(resolveEffectiveProfile(next));
    return next;
  }),
}));
