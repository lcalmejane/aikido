// workflow-sync/1 (Pilotage PIL-36, synchronisation § 2 to § 4). Pure decisions shared by every host: three-way state
// (common base, here, there), digest, preview with per-side counters, explicit plan, apply guarded by the expected
// fingerprint at the destination. The common base only moves on ack; deletions and conflicts are never automatic.
import { createHash } from 'node:crypto';
import { hashWorkflow } from './index.mjs';

export const SYNC_SCHEMA = 'workflow-sync/1';
const sha = item => item?.sha256 ?? null;

/** Digest entry of a definition: id, version, fingerprint of the normalized content, origin metadata. */
export function syncItem(definition, meta = {}) {
  return { id: definition.id, version: definition.version, sha256: hashWorkflow(definition),
    updatedAt: meta.updatedAt ?? null, updatedBy: meta.updatedBy ?? null };
}

/** Global fingerprint and sorted list; equal global fingerprints mean nothing to compare. */
export function syncDigest(items) {
  const sorted = [...items].sort((a, b) => a.id.localeCompare(b.id));
  const sha256 = createHash('sha256').update(JSON.stringify(sorted.map(item => [item.id, item.version, item.sha256]))).digest('hex');
  return { schemaVersion: SYNC_SCHEMA, sha256, items: sorted };
}

/** State of one element. here/there/base: { version, sha256 } or null. First contact with different contents: conflict. */
export function classifySync(here, there, base, { reachable = true } = {}) {
  if (!reachable) return 'unknown';
  const h = sha(here), t = sha(there), b = sha(base);
  if (h && t) {
    if (h === t) return 'identical';
    if (!b) return 'conflict';
    if (h === b) return 'modified-there';
    if (t === b) return 'modified-here';
    return 'conflict';
  }
  if (h) return !b ? 'only-here' : h === b ? 'deleted-there' : 'conflict';
  if (t) return !b ? 'only-there' : t === b ? 'deleted-here' : 'conflict';
  return 'identical';
}

const ACTIONS = { identical: null, 'modified-here': 'publish', 'only-here': 'publish', 'modified-there': 'fetch', 'only-there': 'fetch',
  conflict: 'merge', 'deleted-here': 'confirm-delete', 'deleted-there': 'confirm-delete', unknown: null };
const SIDE = { 'modified-here': 'here', 'only-here': 'here', 'deleted-here': 'here', 'modified-there': 'there', 'only-there': 'there', 'deleted-there': 'there' };

/**
 * Preview: one row per element with its state, proposed action and missing dependencies; counters
 * { here, there, conflicts, missing, unknown }. `there: null` means the peer is unreachable or lacks the contract.
 */
export function syncPreview({ here, there, bases = {}, dependencies = {} }) {
  const reachable = Array.isArray(there);
  const mine = new Map(here.map(item => [item.id, item])), theirs = new Map((there ?? []).map(item => [item.id, item]));
  const ids = [...new Set([...mine.keys(), ...theirs.keys(), ...Object.keys(bases)])].sort();
  const differences = { here: 0, there: 0, conflicts: 0, missing: 0, unknown: 0 };
  const rows = [];
  for (const id of ids) {
    const h = mine.get(id) ?? null, t = theirs.get(id) ?? null, b = bases[id] ?? null;
    if (reachable && !h && !t) continue;
    const state = classifySync(h, t, b, { reachable });
    const row = { id, state, action: ACTIONS[state], here: h, there: t, base: b,
      ack: state === 'identical' && sha(h) !== sha(b) };
    if (state === 'unknown') differences.unknown += 1;
    else if (state === 'conflict') differences.conflicts += 1;
    else if (SIDE[state]) differences[SIDE[state]] += 1;
    if (row.action === 'publish') {
      const missing = (dependencies[id] ?? []).filter(dep => !theirs.has(dep));
      if (missing.length) { row.missing = missing; differences.missing += 1; }
    }
    rows.push(row);
  }
  return { schemaVersion: SYNC_SCHEMA, rows, differences };
}

/** Automatic selection per peer mode: manual → nothing; pull → changes from there; mirror → both ways. Never conflicts or deletions. */
export function selectSync(preview, mode = 'manual') {
  const allowed = mode === 'pull' ? ['modified-there', 'only-there']
    : mode === 'mirror' ? ['modified-there', 'only-there', 'modified-here', 'only-here'] : [];
  return preview.rows.filter(row => allowed.includes(row.state) && !row.missing);
}

/** Explicit plan from chosen rows: direction is where the write happens; expected is the destination fingerprint now. */
export function planSyncApply(preview, selection) {
  return selection.map(choice => {
    const row = preview.rows.find(item => item.id === choice.id);
    if (!row) throw new Error(`Élément ${choice.id} absent de l'aperçu.`);
    const toThere = { direction: 'there', expected: sha(row.there), source: sha(row.here) };
    const toHere = { direction: 'here', expected: sha(row.here), source: sha(row.there) };
    switch (row.state) {
      case 'modified-here': case 'only-here': return { id: row.id, op: 'write', ...toThere };
      case 'modified-there': case 'only-there': return { id: row.id, op: 'write', ...toHere };
      case 'deleted-there':
        if (choice.restore) return { id: row.id, op: 'write', ...toThere };
        if (choice.confirmDelete) return { id: row.id, op: 'delete', ...toHere, confirmDelete: true };
        throw new Error(`Suppression de ${row.id} : confirmation explicite requise (confirmDelete ou restore).`);
      case 'deleted-here':
        if (choice.restore) return { id: row.id, op: 'write', ...toHere };
        if (choice.confirmDelete) return { id: row.id, op: 'delete', ...toThere, confirmDelete: true };
        throw new Error(`Suppression de ${row.id} : confirmation explicite requise (confirmDelete ou restore).`);
      case 'conflict': throw new Error(`Conflit non résolu sur ${row.id} : fusionner ou choisir d'abord.`);
      default: throw new Error(`Rien à synchroniser pour ${row.id} (${row.state}).`);
    }
  });
}

/**
 * Decision at the destination. current: { sha256 } or null. Same content already there → nothing written (replay).
 * Destination changed since the preview → conflict, never an overwrite. Delete only with explicit confirmation.
 */
export function applySyncWrite(current, write) {
  const now = sha(current), expected = write.expected ?? null;
  if (write.delete) {
    if (!write.confirmDelete) return { conflict: true, reason: 'confirmation de suppression requise' };
    if (!now) return { ok: true, delete: false };
    return now === expected ? { ok: true, delete: true } : { conflict: true, reason: 'destination modifiée depuis l\'aperçu' };
  }
  if (now && now === hashWorkflow(write.definition)) return { ok: true, write: false };
  return now === expected ? { ok: true, write: true } : { conflict: true, reason: 'destination modifiée depuis l\'aperçu' };
}

/** Editing on a Core Agent: draft `version + patch`, marked modified (author, date, origin fingerprint); published untouched. */
export function draftFromPublished(published, edited, { author, at }) {
  let version = '1.0.0';
  if (published) { const [major, minor, patch] = published.version.split('.').map(Number); version = `${major}.${minor}.${patch + 1}`; }
  return { definition: { ...structuredClone(edited), version },
    modified: { author, at, origin: published ? hashWorkflow(published) : null, originVersion: published?.version ?? null } };
}
