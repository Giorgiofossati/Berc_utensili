// Come mostrare ogni tipo_operazione di movements_history (contratto §2.8, domanda D1).
// `direzione` è rispetto alla giacenza di magazzino ("Quantità"):
//   'in'      → entra in magazzino/cassetto (verde, +N)
//   'out'     → esce dal magazzino o dal sistema (rosso, −N)
//   'interno' → si sposta fuori dal magazzino, la giacenza non cambia (blu, N)
const TIPI = {
  carico: { label: 'Deposito', dettaglio: 'Movimento di Deposito', direzione: 'in' },
  deposito: { label: 'Deposito', dettaglio: 'Deposito in magazzino', direzione: 'in' },
  smontaggio_rientro: { label: 'Rientro', dettaglio: 'Rientrato dalla macchina', direzione: 'in' },
  rientro_riaffilatura: { label: 'Riaffilato', dettaglio: 'Rientrato dalla riaffilatura', direzione: 'in' },

  scarico: { label: 'Prelievo', dettaglio: 'Movimento di Prelievo', direzione: 'out' },
  prelievo: { label: 'Prelievo', dettaglio: 'Prelevato verso la macchina', direzione: 'out' },
  smontaggio_scarto: { label: 'Scarto', dettaglio: 'Scartato in reparto', direzione: 'out' },
  scarto_fornitore: { label: 'Scarto', dettaglio: 'Scartato dal fornitore', direzione: 'out' },

  spostamento: { label: 'Spostamento', dettaglio: 'Spostato nel cassetto commessa', direzione: 'interno' },
  spostamento_produzione: { label: 'Spostamento', dettaglio: 'Spostato tra macchine o commesse', direzione: 'interno' },
  smontaggio_cestello: { label: 'Cestello', dettaglio: 'Smontato, nel cestello da riaffilare', direzione: 'interno' },
  spedizione_riaffilatura: { label: 'Spedito', dettaglio: 'Spedito in riaffilatura', direzione: 'interno' },
  annullo: { label: 'Annullo', dettaglio: 'Operazione annullata', direzione: 'interno' },
  creazione: { label: 'Creazione', dettaglio: 'Creazione nuovo articolo', direzione: 'creazione' },
  creazione_utensile: { label: 'Creazione', dettaglio: 'Creazione nuovo articolo', direzione: 'creazione' },
  modifica: { label: 'Modifica', dettaglio: 'Modifica anagrafica articolo', direzione: 'modifica' },
  modifica_utensile: { label: 'Modifica', dettaglio: 'Modifica anagrafica articolo', direzione: 'modifica' }
};

const STILE = {
  in: { badge: 'badge-emerald', text: 'text-accent-emerald', segno: '+' },
  out: { badge: 'badge-rose', text: 'text-accent-rose', segno: '-' },
  interno: { badge: 'badge-blue', text: 'text-accent-blue', segno: '' },
  creazione: { badge: 'badge-emerald', text: 'text-accent-emerald', segno: '+' },
  modifica: { badge: 'badge-orange', text: 'text-orange-500 dark:text-orange-400', segno: '' }
};

export function getMovementMeta(tipo) {
  const base = TIPI[tipo] || { label: tipo || '—', dettaglio: 'Movimento', direzione: 'interno' };
  return { ...base, ...STILE[base.direzione] };
}

export function formatMovementQty(tipo, quantita) {
  const meta = getMovementMeta(tipo);
  const q = quantita ?? 0;
  if (tipo === 'modifica' || tipo === 'modifica_utensile') {
    return `${q}`;
  }
  if (tipo === 'creazione' || tipo === 'creazione_utensile') {
    return q > 0 ? `+${q}` : `${q}`;
  }
  return `${meta.segno}${q}`;
}

/**
 * Ricostruisce la sequenza cronologica delle giacenze (prima → dopo) per ogni movimento.
 * Gestisce sia il calcolo all'indietro partendo dalla giacenza attuale del tool,
 * sia il calcolo in avanti a partire dalla creazione (giacenza 0).
 */
export function computeStockHistoryMap(history) {
  if (!Array.isArray(history) || history.length === 0) return new Map();

  // Raggruppa i movimenti per tool_id
  const byTool = new Map();
  for (const item of history) {
    if (!item.tool_id) continue;
    if (!byTool.has(item.tool_id)) {
      byTool.set(item.tool_id, []);
    }
    byTool.get(item.tool_id).push(item);
  }

  const resultMap = new Map();

  for (const [, list] of byTool.entries()) {
    // Ordina cronologicamente dal più vecchio al più recente
    const sorted = [...list].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    const currentStock = list[0]?.Utensili_B1?.Quantità;
    const hasCreation = sorted.length > 0 && (sorted[0].tipo_operazione === 'creazione' || sorted[0].tipo_operazione === 'creazione_utensile');

    if (hasCreation) {
      let running = 0;
      for (let i = 0; i < sorted.length; i++) {
        const m = sorted[i];
        const q = Number(m.quantita) || 0;
        const tipo = m.tipo_operazione;
        let prevQty = running;
        let nextQty = running;

        const noteMatch = (m.operatore_destinatario || '').match(/Giacenza:\s*(\d+)\s*→\s*(\d+)/);
        if (noteMatch) {
          prevQty = Number(noteMatch[1]);
          nextQty = Number(noteMatch[2]);
        } else if (tipo === 'creazione' || tipo === 'creazione_utensile') {
          prevQty = 0;
          nextQty = q;
        } else if (tipo === 'carico' || tipo === 'deposito' || tipo === 'smontaggio_rientro' || tipo === 'rientro_riaffilatura') {
          prevQty = running;
          nextQty = running + q;
        } else if (tipo === 'scarico' || tipo === 'prelievo' || tipo === 'smontaggio_scarto' || tipo === 'scarto_fornitore') {
          prevQty = running;
          nextQty = Math.max(0, running - q);
        } else {
          prevQty = running;
          nextQty = running;
        }
        running = nextQty;
        resultMap.set(m.id, { prevQty, nextQty, delta: nextQty - prevQty });
      }
    } else if (typeof currentStock === 'number' && !isNaN(currentStock)) {
      let running = currentStock;
      for (let i = sorted.length - 1; i >= 0; i--) {
        const m = sorted[i];
        const q = Number(m.quantita) || 0;
        const tipo = m.tipo_operazione;
        let prevQty, nextQty;

        const noteMatch = (m.operatore_destinatario || '').match(/Giacenza:\s*(\d+)\s*→\s*(\d+)/);
        if (noteMatch) {
          prevQty = Number(noteMatch[1]);
          nextQty = Number(noteMatch[2]);
          running = prevQty;
        } else if (tipo === 'carico' || tipo === 'deposito' || tipo === 'smontaggio_rientro' || tipo === 'rientro_riaffilatura') {
          nextQty = running;
          prevQty = Math.max(0, running - q);
          running = prevQty;
        } else if (tipo === 'scarico' || tipo === 'prelievo' || tipo === 'smontaggio_scarto' || tipo === 'scarto_fornitore') {
          nextQty = running;
          prevQty = running + q;
          running = prevQty;
        } else {
          nextQty = running;
          prevQty = running;
        }
        resultMap.set(m.id, { prevQty, nextQty, delta: nextQty - prevQty });
      }
    } else {
      let running = 0;
      for (let i = 0; i < sorted.length; i++) {
        const m = sorted[i];
        const q = Number(m.quantita) || 0;
        const tipo = m.tipo_operazione;
        let prevQty = running;
        let nextQty = running;
        if (tipo === 'carico' || tipo === 'deposito') nextQty = running + q;
        else if (tipo === 'scarico' || tipo === 'prelievo') nextQty = Math.max(0, running - q);
        running = nextQty;
        resultMap.set(m.id, { prevQty, nextQty, delta: nextQty - prevQty });
      }
    }
  }

  return resultMap;
}

function cleanStockDiff(field, from, to) {
  let delta = null;
  const isStock = field.toLowerCase().includes('giacenza');

  if (isStock) {
    const matchDelta = to.match(/^(\d+)\s*\(([^)]+)\)$/);
    if (matchDelta) {
      to = `${matchDelta[1]} pz`;
      delta = matchDelta[2];
    }
    if (/^\d+$/.test(from.trim())) from = `${from.trim()} pz`;
    if (/^\d+$/.test(to.trim())) to = `${to.trim()} pz`;

    if (!delta) {
      const fromN = parseInt(from, 10);
      const toN = parseInt(to, 10);
      if (!isNaN(fromN) && !isNaN(toN) && toN !== fromN) {
        const diff = toN - fromN;
        delta = `${diff > 0 ? '+' : ''}${diff} pz`;
      }
    }
  }

  return { field, from, to, delta, isStock };
}

function parseStringIntoDiffs(str, diffs, item) {
  if (!str) return;
  const s = String(str).trim();

  if (s.startsWith('Modifica: ')) {
    const body = s.replace(/^Modifica:\s*/, '').trim();
    const parts = body.includes(' • ') ? body.split(' • ') : body.split(/,\s*/);
    for (const part of parts) {
      const parenMatch = part.match(/^([^(]+?)\s*\(\s*(.*?)\s*→\s*(.*?)\s*\)$/);
      const colonMatch = part.match(/^([^:]+):\s*(.*?)\s*→\s*(.*)$/);
      if (parenMatch) {
        diffs.push(cleanStockDiff(parenMatch[1].trim(), parenMatch[2].trim(), parenMatch[3].trim()));
      } else if (colonMatch) {
        diffs.push(cleanStockDiff(colonMatch[1].trim(), colonMatch[2].trim(), colonMatch[3].trim()));
      } else if (part.trim()) {
        const fieldName = part.trim();
        const currentVal = item?.Utensili_B1?.[fieldName];
        diffs.push({
          field: fieldName,
          from: '—',
          to: currentVal != null && currentVal !== '' ? String(currentVal) : 'Aggiornato',
          delta: null,
          isStock: fieldName.toLowerCase().includes('giacenza')
        });
      }
    }
  } else if (/attributo\s+[^:]+:/i.test(s)) {
    const attrMatch = s.match(/attributo\s+([^:]+):\s*"?([^"→]+?)"?\s*→\s*"?([^"(]+?)"?(?:\s*\(\d+\s*art\.\))?$/i);
    if (attrMatch) {
      diffs.push({
        field: attrMatch[1].trim(),
        from: attrMatch[2].trim(),
        to: attrMatch[3].trim(),
        delta: null,
        isStock: false
      });
    }
  } else if (s.includes('→')) {
    const parts = s.split(' • ');
    for (const part of parts) {
      const match = part.match(/^([^:]+):\s*(.*?)\s*→\s*(.*)$/);
      if (match) {
        const f = match[1].trim();
        const from = match[2].trim();
        const to = match[3].trim();
        diffs.push(cleanStockDiff(f, from, to));
      } else {
        diffs.push({ field: 'Dettaglio', from: '—', to: part, delta: null, isStock: false });
      }
    }
  } else if (s === 'Modifica anagrafica') {
    diffs.push({ field: 'Anagrafica', from: '—', to: 'Modificata', delta: null, isStock: false });
  }
}

/**
 * Estrae e normalizza i dettagli delle modifiche prima → dopo da una riga dello storico.
 * Supporta la colonna dedicata `dettagli` (jsonb strutturato o stringa) con fallback
 * su `operatore_destinatario` per retrocompatibilità.
 */
export function parseMovementDiff(item, stockMap) {
  if (!item) return { diffs: [], recipient: null, stockInfo: null };

  const stockInfo = stockMap?.get(item.id);
  const tipo = item.tipo_operazione;
  const isModifica = tipo === 'modifica' || tipo === 'modifica_utensile';
  const diffs = [];
  let recipient = null;

  // 1. Estrazione Destinatario reale (se presente)
  const rawDest = (item.operatore_destinatario || '').trim();
  if (rawDest && !isModifica && !rawDest.startsWith('Nuovo articolo') && !rawDest.includes('→') && !rawDest.startsWith('Modifica')) {
    recipient = rawDest;
  }

  // 2. Lettura Dettagli strutturati da colonna `dettagli` (jsonb / object / string)
  const rawDettagli = item.dettagli;
  let parsedFromDettagli = false;

  if (rawDettagli) {
    if (Array.isArray(rawDettagli)) {
      for (const d of rawDettagli) {
        if (d && typeof d === 'object') {
          const field = d.campo || d.field || 'Dettaglio';
          const from = d.prima != null ? String(d.prima) : (d.from != null ? String(d.from) : '—');
          const to = d.dopo != null ? String(d.dopo) : (d.to != null ? String(d.to) : '—');
          diffs.push(cleanStockDiff(field, from, to));
          parsedFromDettagli = true;
        }
      }
    } else if (typeof rawDettagli === 'object') {
      // Formato unione o rinomina attributo massiva
      if (rawDettagli.evento === 'unione_attributo' || rawDettagli.attributo) {
        diffs.push({
          field: rawDettagli.attributo || 'Attributo',
          from: rawDettagli.prima || '—',
          to: rawDettagli.dopo || '—',
          delta: null,
          isStock: false
        });
        parsedFromDettagli = true;
      }

      // Formato standard variazioni
      if (Array.isArray(rawDettagli.variazioni)) {
        for (const d of rawDettagli.variazioni) {
          if (d && typeof d === 'object') {
            const field = d.campo || d.field || 'Dettaglio';
            const from = d.prima != null ? String(d.prima) : (d.from != null ? String(d.from) : '—');
            const to = d.dopo != null ? String(d.dopo) : (d.to != null ? String(d.to) : '—');
            diffs.push(cleanStockDiff(field, from, to));
            parsedFromDettagli = true;
          }
        }
      }

      // Formato creazione o note generiche
      if (!parsedFromDettagli && rawDettagli.note) {
        parseStringIntoDiffs(rawDettagli.note, diffs, item);
        parsedFromDettagli = true;
      }
    } else if (typeof rawDettagli === 'string') {
      parseStringIntoDiffs(rawDettagli, diffs, item);
      parsedFromDettagli = true;
    }
  }

  // 3. Fallback retrocompatibilità su operatore_destinatario se dettagli non è ancora valorizzato
  if (!parsedFromDettagli && rawDest && (isModifica || rawDest.startsWith('Nuovo articolo') || rawDest.includes('→') || rawDest.startsWith('Modifica'))) {
    parseStringIntoDiffs(rawDest, diffs, item);
  }

  // 4. Aggiunta automatica del diff di Giacenza se non presente
  const hasStockDiff = diffs.some(d => d.isStock || d.field.toLowerCase().includes('giacenza'));
  if (!hasStockDiff) {
    if (tipo === 'creazione' || tipo === 'creazione_utensile') {
      const q = Number(item.quantita) || 0;
      diffs.unshift({
        field: 'Giacenza',
        from: '0 pz',
        to: `${q} pz`,
        delta: `+${q} pz`,
        isStock: true
      });
    } else if (stockInfo && stockInfo.prevQty !== undefined && stockInfo.nextQty !== undefined) {
      if (!isModifica || stockInfo.delta !== 0) {
        const deltaSign = stockInfo.delta > 0 ? `+${stockInfo.delta}` : `${stockInfo.delta}`;
        diffs.unshift({
          field: 'Giacenza',
          from: `${stockInfo.prevQty} pz`,
          to: `${stockInfo.nextQty} pz`,
          delta: stockInfo.delta !== 0 ? `${deltaSign} pz` : null,
          isStock: true
        });
      }
    }
  }

  return { diffs, recipient, stockInfo };
}

