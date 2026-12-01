#!/usr/bin/env node
/**
 * Script CLI per pubblicare o aggiornare un Changelog / Avviso su Supabase (`app_announcements`).
 *
 * Uso:
 *   npm run announce -- announcements/2026-12-01-novita.json
 *   npm run announce -- announcements/2026-12-01-novita.json --dry-run
 *   npm run announce -- --list
 */

import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';

const VALID_KINDS = new Set(['changelog', 'announcement', 'maintenance']);
const VALID_PRIORITIES = new Set(['normal', 'important', 'urgent']);
const VALID_ROLES = new Set(['Operatore', 'Admin', 'Manager']);
const VALID_ITEM_CATEGORIES = new Set(['feature', 'improvement', 'fix', 'notice']);

// Caricamento opzionale variabili da .env locale (senza dipendenze extra)
function loadDotEnv() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf-8').split('\n');
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadDotEnv();

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://avihnvlaidllmimxqouh.supabase.co';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF2aWhudmxhaWRsbG1pbXhxb3VoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMyMjc2NzIsImV4cCI6MjA4ODgwMzY3Mn0.EF_FIzhmhF2CsIbylU2ZIBoDPYY8F79W3svzz0kE1BY';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

function validatePayload(raw, sourceFile) {
  const errors = [];

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Il file JSON deve contenere un oggetto radice.');
  }

  const slug =
    typeof raw.slug === 'string' && raw.slug.trim()
      ? raw.slug.trim()
      : path.basename(sourceFile, path.extname(sourceFile));

  const title = typeof raw.title === 'string' ? raw.title.trim() : '';

  const kind = raw.kind || 'changelog';
  if (!VALID_KINDS.has(kind)) {
    errors.push(`"kind" non valido (${kind}). Valori ammessi: ${[...VALID_KINDS].join(', ')}.`);
  }

  const priority = raw.priority || 'normal';
  if (!VALID_PRIORITIES.has(priority)) {
    errors.push(`"priority" non valido (${priority}). Valori ammessi: ${[...VALID_PRIORITIES].join(', ')}.`);
  }

  const targetRoles = Array.isArray(raw.target_roles) && raw.target_roles.length > 0
    ? raw.target_roles
    : ['Operatore', 'Admin', 'Manager'];

  for (const role of targetRoles) {
    if (!VALID_ROLES.has(role)) {
      errors.push(`Ruolo non valido in "target_roles": "${role}". Valori ammessi: ${[...VALID_ROLES].join(', ')}.`);
    }
  }

  const items = Array.isArray(raw.items) ? raw.items : [];
  items.forEach((item, idx) => {
    if (!item || typeof item !== 'object') {
      errors.push(`items[${idx}] deve essere un oggetto.`);
      return;
    }
    if (item.category && !VALID_ITEM_CATEGORIES.has(item.category)) {
      errors.push(`items[${idx}].category non valido (${item.category}). Valori ammessi: ${[...VALID_ITEM_CATEGORIES].join(', ')}.`);
    }
    if (typeof item.text !== 'string' || !item.text.trim()) {
      errors.push(`items[${idx}].text è obbligatorio.`);
    }
  });

  if (errors.length > 0) {
    throw new Error(`Validazione fallita:\n - ${errors.join('\n - ')}`);
  }

  return {
    slug,
    title,
    summary: typeof raw.summary === 'string' && raw.summary.trim() ? raw.summary.trim() : null,
    items: items.map((item) => ({
      category: item.category || 'feature',
      ...(item.area ? { area: String(item.area).trim() } : {}),
      text: item.text.trim(),
      ...(typeof item.details === 'string' && item.details.trim() ? { details: item.details.trim() } : {}),
      ...(Array.isArray(item.benefits) && item.benefits.length > 0
        ? { benefits: item.benefits.map((b) => String(b).trim()).filter(Boolean) }
        : {}),
      ...(Array.isArray(item.images) && item.images.length > 0
        ? {
            images: item.images
              .filter((img) => img && typeof img.src === 'string' && img.src.trim())
              .map((img) => ({
                src: img.src.trim(),
                ...(img.caption ? { caption: String(img.caption).trim() } : {}),
              })),
          }
        : {}),
      ...(item.targetView ? { targetView: String(item.targetView).trim() } : {}),
      ...(item.actionLabel ? { actionLabel: String(item.actionLabel).trim() } : {}),
    })),
    kind,
    priority,
    target_roles: [...new Set(targetRoles)],
    version: typeof raw.version === 'string' && raw.version.trim() ? raw.version.trim() : null,
    is_published: raw.is_published !== false,
    published_at: raw.published_at || new Date().toISOString(),
  };
}

async function listAnnouncements() {
  const { data, error } = await supabase
    .from('app_announcements')
    .select('slug, title, kind, priority, version, is_published, published_at, target_roles')
    .order('published_at', { ascending: false })
    .limit(20);

  if (error) {
    console.error('❌ Errore lettura annunci:', error.message);
    process.exit(1);
  }

  if (!data || data.length === 0) {
    console.log('ℹ️ Nessun annuncio presente in app_announcements.');
    return;
  }

  console.log(`\n📢 Ultimi ${data.length} annunci su Supabase:\n`);
  for (const row of data) {
    const status = row.is_published ? 'PUBBLICATO' : 'BOZZA';
    const date = new Date(row.published_at).toLocaleDateString('it-IT');
    console.log(
      `  • [${status}] (${row.kind}/${row.priority}) ${row.title}` +
      `${row.version ? ` [${row.version}]` : ''} — ${date}`
    );
    console.log(`    slug: ${row.slug || '-'} | ruoli: ${(row.target_roles || []).join(', ')}`);
  }
  console.log('');
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    console.log(`
Uso:
  npm run announce -- <file.json> [--dry-run]
  npm run announce -- --list

Opzioni:
  --dry-run   Valida il JSON e mostra il payload senza inviarlo a Supabase
  --list      Mostra gli ultimi 20 annunci presenti sul database
`);
    process.exit(0);
  }

  if (args.includes('--list')) {
    await listAnnouncements();
    return;
  }

  const dryRun = args.includes('--dry-run');
  const fileArg = args.find((a) => !a.startsWith('--'));
  if (!fileArg) {
    console.error('❌ Specifica il percorso del file JSON da pubblicare.');
    process.exit(1);
  }

  const resolvedPath = path.resolve(process.cwd(), fileArg);
  if (!fs.existsSync(resolvedPath)) {
    console.error(`❌ File non trovato: ${resolvedPath}`);
    process.exit(1);
  }

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(resolvedPath, 'utf-8'));
  } catch (err) {
    console.error('❌ Errore parsing JSON:', err.message);
    process.exit(1);
  }

  let payload;
  try {
    payload = validatePayload(parsed, resolvedPath);
  } catch (err) {
    console.error(`❌ ${err.message}`);
    process.exit(1);
  }

  if (dryRun) {
    console.log('✅ Validazione superata (DRY RUN — nessuna scrittura su DB):');
    console.log(JSON.stringify(payload, null, 2));
    return;
  }

  const { data, error } = await supabase
    .from('app_announcements')
    .upsert(payload, { onConflict: 'slug' })
    .select('id, slug, title, published_at, is_published')
    .single();

  if (error) {
    console.error('❌ Errore invio su Supabase:', error.message);
    process.exit(1);
  }

  console.log('✅ Annuncio pubblicato/aggiornato con successo!');
  console.log(`   ID:           ${data.id}`);
  console.log(`   Slug:         ${data.slug}`);
  console.log(`   Titolo:       ${data.title}`);
  console.log(`   Stato:        ${data.is_published ? 'Pubblicato' : 'Bozza'}`);
  console.log(`   Pubblicato:   ${new Date(data.published_at).toLocaleString('it-IT')}`);
}

main();
