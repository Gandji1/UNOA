import 'server-only';
import { createHash } from 'node:crypto';
import { docxToMarkup, pptxToMarkup, textToMarkup } from '@unoa/domain/documents';
import type { IamSettings } from '@/lib/iam/settings';
import { database } from '@/lib/iam/sessions';
import { boundedText, choice, ensure, optional, Problem, text, uuid, type Input } from '@/lib/shared/validation';
import { audit, transaction, type Queryable } from '@/lib/server/db';
import { rights } from './studio';
import type { Key } from '@unoa/domain/i18n';

// Media library of a scope: a teacher imports documents, images, audio and
// video into the platform itself. The original file is kept untouched and
// stays downloadable; a Word or PowerPoint file also gains a readable version
// in the platform's markup, and a PDF is displayed by the browser's own viewer.

export const assetKinds: Record<string, Key> = {
  document: 'lms.asset_kinds.document', image: 'lms.asset_kinds.image', audio: 'lms.asset_kinds.audio', video: 'lms.asset_kinds.video', slides: 'lms.asset_kinds.slides', captions: 'lms.asset_kinds.captions',
};
// Format → nature, media type and the first bytes that identify the file.
const formats: Record<string, { kind: keyof typeof assetKinds; mime: string; magic: number[][]; limit: number }> = {
  pdf: { kind: 'document', mime: 'application/pdf', magic: [[0x25, 0x50, 0x44, 0x46]], limit: 50 },
  docx: { kind: 'document', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', magic: [[0x50, 0x4b, 0x03, 0x04]], limit: 30 },
  odt: { kind: 'document', mime: 'application/vnd.oasis.opendocument.text', magic: [[0x50, 0x4b, 0x03, 0x04]], limit: 30 },
  pptx: { kind: 'slides', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', magic: [[0x50, 0x4b, 0x03, 0x04]], limit: 60 },
  png: { kind: 'image', mime: 'image/png', magic: [[0x89, 0x50, 0x4e, 0x47]], limit: 10 },
  jpg: { kind: 'image', mime: 'image/jpeg', magic: [[0xff, 0xd8, 0xff]], limit: 10 },
  webp: { kind: 'image', mime: 'image/webp', magic: [[0x52, 0x49, 0x46, 0x46]], limit: 10 },
  svg: { kind: 'image', mime: 'image/svg+xml', magic: [], limit: 2 },
  mp3: { kind: 'audio', mime: 'audio/mpeg', magic: [[0x49, 0x44, 0x33], [0xff, 0xfb], [0xff, 0xf3], [0xff, 0xf2]], limit: 60 },
  ogg: { kind: 'audio', mime: 'audio/ogg', magic: [[0x4f, 0x67, 0x67, 0x53]], limit: 60 },
  mp4: { kind: 'video', mime: 'video/mp4', magic: [], limit: 200 },
  webm: { kind: 'video', mime: 'video/webm', magic: [[0x1a, 0x45, 0xdf, 0xa3]], limit: 200 },
  vtt: { kind: 'captions', mime: 'text/vtt', magic: [], limit: 1 },
  txt: { kind: 'document', mime: 'text/plain; charset=utf-8', magic: [], limit: 2 },
  csv: { kind: 'document', mime: 'text/csv; charset=utf-8', magic: [], limit: 5 },
};
export const acceptedExtensions = Object.keys(formats).map(item => '.' + item).join(',');
// Space allowed to one scope's library; raised in the settings of the establishment when needed.
export const libraryQuotaBytes = 4 * 1024 * 1024 * 1024;

const sha = (value: Uint8Array) => createHash('sha256').update(value).digest('hex');
export const assetMime = (format: string) => formats[format]?.mime ?? 'application/octet-stream';
export const formatOf = (filename: string) => {
  const extension = filename.toLowerCase().split('.').pop() ?? '';
  return extension === 'jpeg' ? 'jpg' : extension;
};

function checkContent(format: string, bytes: Uint8Array) {
  const rule = formats[format];
  ensure(rule, 400, 'Format non accepté. Formats admis : ' + Object.keys(formats).join(', '));
  ensure(bytes.byteLength > 0 && bytes.byteLength <= rule.limit * 1024 * 1024, 413, `Fichier de ${rule.limit} Mo au plus pour ce format`);
  if (rule.magic.length) {
    const matches = rule.magic.some(magic => magic.every((byte, index) => bytes[index] === byte));
    ensure(matches, 400, 'Le contenu du fichier ne correspond pas à son extension');
  }
  if (format === 'mp4') {
    const header = Buffer.from(bytes.subarray(4, 8)).toString('latin1');
    ensure(header === 'ftyp', 400, 'Le contenu du fichier ne correspond pas à son extension');
  }
  if (format === 'svg') {
    const source = Buffer.from(bytes.subarray(0, 4096)).toString('utf8');
    ensure(/<svg[\s>]/i.test(source), 400, 'Image SVG attendue');
    ensure(!/<script|javascript:|onload\s*=|<foreignObject/i.test(Buffer.from(bytes).toString('utf8')), 400, 'Une image SVG ne peut pas contenir de script');
  }
  if (format === 'vtt') {
    ensure(Buffer.from(bytes.subarray(0, 16)).toString('utf8').replace(/^﻿/, '').startsWith('WEBVTT'), 400, 'Fichier de sous-titres WebVTT attendu');
  }
  return rule;
}

// Readable version of an imported document, when the format allows it.
function extract(format: string, bytes: Buffer): { extraction: 'none' | 'text' | 'embedded' | 'failed'; extracted: string | null } {
  try {
    if (format === 'docx') {
      const result = docxToMarkup(bytes);
      return result?.markup ? { extraction: 'text', extracted: result.markup } : { extraction: 'failed', extracted: null };
    }
    if (format === 'pptx') {
      const result = pptxToMarkup(bytes);
      return result?.markup ? { extraction: 'text', extracted: result.markup } : { extraction: 'failed', extracted: null };
    }
    if (format === 'txt' || format === 'csv') return { extraction: 'text', extracted: textToMarkup(bytes.toString('utf8')) };
    // A PDF keeps its own layout: the browser's viewer displays it in place.
    if (format === 'pdf' || format === 'odt') return { extraction: 'embedded', extracted: null };
    return { extraction: 'none', extracted: null };
  } catch {
    return { extraction: 'failed', extracted: null };
  }
}

async function requireLibrary(store: Queryable, actor: string, scopeId: string) {
  const granted = await rights(store, actor, scopeId);
  ensure(granted?.write, 403, 'Médiathèque réservée aux personnes qui rédigent les cours');
  const { rows: [files] } = await store.query<{ files: boolean }>("SELECT unoa.has_scope_permission($1, 'lms.files', $2) AS files", [actor, scopeId]);
  ensure(files?.files, 403, 'Importation de fichiers non autorisée');
  return granted;
}

export async function uploadAsset(settings: IamSettings, actor: string, input: Input, correlation: string) {
  const file = input.file;
  ensure(file instanceof File && file.size > 0, 400, 'Fichier requis');
  const scopeId = uuid(input.scopeId);
  const format = formatOf(file.name);
  const bytes = Buffer.from(await file.arrayBuffer());
  const rule = checkContent(format, bytes);
  const title = optional(input.title, text(200, 'Titre')) ?? file.name.replace(/\.[^.]+$/, '').slice(0, 200);
  const alt = optional(input.altText, text(400, 'Description'));
  ensure(rule.kind !== 'image' || (alt && alt.trim().length >= 3), 422, 'Une image porte une description pour les personnes qui ne la voient pas');
  const rightsNote = boundedText(input.rights, 500, 'Droits et licence');
  const digest = sha(bytes);
  return transaction(settings, 'unoa.lms.assets.' + scopeId, async store => {
    await requireLibrary(store, actor, scopeId);
    const { rows: [used] } = await store.query<{ used: string }>('SELECT unoa.asset_usage($1) AS used', [scopeId]);
    ensure(Number(used.used) + bytes.byteLength <= libraryQuotaBytes, 507, 'Médiathèque pleine : archivez des fichiers avant d’en importer d’autres');
    const { rows: [twin] } = await store.query<{ id: string; title: string }>(
      'SELECT id, title FROM unoa.lesson_asset WHERE scope_id = $1 AND sha256 = $2 AND archived_at IS NULL', [scopeId, digest]);
    if (twin) return { assetId: twin.id, scopeId, duplicate: twin.title };
    const { extraction, extracted } = extract(format, bytes);
    const { rows } = await store.query<{ id: string }>(`INSERT INTO unoa.lesson_asset(scope_id, kind, format, filename, title, alt_text, size_bytes, sha256, content, extracted, extraction, rights, uploaded_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id`,
      [scopeId, rule.kind, format, file.name.slice(0, 200), title, alt, bytes.byteLength, digest, bytes, extracted, extraction, rightsNote, actor]);
    await audit(store, actor, scopeId, 'lms.asset_imported', correlation, rows[0].id);
    return { assetId: rows[0].id, scopeId, extraction };
  });
}

export async function assetAction(settings: IamSettings, actor: string, action: string, input: Input, correlation: string) {
  return transaction(settings, 'unoa.lms.asset', async store => {
    const { rows: [asset] } = await store.query<{ id: string; scope_id: string; kind: string }>(
      'SELECT id, scope_id, kind FROM unoa.lesson_asset WHERE id = $1 FOR UPDATE', [uuid(input.assetId)]);
    ensure(asset, 404, 'Fichier introuvable');
    await requireLibrary(store, actor, asset.scope_id);
    if (action === 'archive-file') {
      const { rows: [used] } = await store.query<{ total: number }>('SELECT count(*)::int AS total FROM unoa.lesson WHERE asset_id = $1 OR captions_asset_id = $1', [asset.id]);
      ensure(used.total === 0, 409, 'Fichier employé par une leçon : retirez-le d’abord des leçons');
      await store.query('UPDATE unoa.lesson_asset SET archived_at = now() WHERE id = $1', [asset.id]);
      await audit(store, actor, asset.scope_id, 'lms.asset_archived', correlation, asset.id);
      return { scopeId: asset.scope_id };
    }
    if (action === 'describe-file') {
      const alt = optional(input.altText, text(400, 'Description'));
      ensure(asset.kind !== 'image' || (alt && alt.trim().length >= 3), 422, 'Une image porte une description');
      await store.query('UPDATE unoa.lesson_asset SET title = $2, alt_text = $3, rights = $4 WHERE id = $1',
        [asset.id, boundedText(input.title, 200, 'Titre'), alt, boundedText(input.rights, 500, 'Droits et licence')]);
      return { scopeId: asset.scope_id };
    }
    throw new Problem(404, 'Opération inconnue');
  });
}

export async function assetFile(settings: IamSettings, actor: string | null, id: string) {
  const store = database(settings);
  const { rows: [asset] } = await store.query<{ id: string; scope_id: string; format: string; filename: string; kind: string; content: Buffer }>(
    'SELECT id, scope_id, format, filename, kind, content FROM unoa.lesson_asset WHERE id = $1 AND archived_at IS NULL', [uuid(id)]);
  ensure(asset, 404, 'Fichier introuvable');
  // A file is served to the teaching team of its scope and to the learners of an offering that uses it.
  if (actor) {
    const granted = await rights(store, actor, asset.scope_id);
    if (granted?.read) return asset;
    // The file may be the lesson's medium, its captions, or an image placed in its text.
    const { rows } = await store.query(`SELECT 1 FROM unoa.lesson JOIN unoa.course_offering AS offering ON offering.course_version_id = lesson.version_id
      JOIN unoa.offering_member AS member ON member.offering_id = offering.id AND member.account_id = $2 AND member.removed_at IS NULL
      WHERE lesson.asset_id = $1 OR lesson.captions_asset_id = $1 OR position($1::text IN coalesce(lesson.body, '')) > 0 LIMIT 1`, [asset.id, actor]);
    ensure(rows[0], 403, 'Fichier réservé aux personnes inscrites au cours');
    return asset;
  }
  throw new Problem(401, 'Session institutionnelle requise');
}

export async function libraryOf(store: Queryable, scopeId: string) {
  const [assets, usage] = await Promise.all([
    store.query<{ id: string; kind: string; format: string; title: string; filename: string; alt_text: string | null; size_bytes: number; extraction: string;
      rights: string; created_at: Date; uses: number }>(`
      SELECT asset.id, asset.kind, asset.format, asset.title, asset.filename, asset.alt_text, asset.size_bytes, asset.extraction, asset.rights, asset.created_at,
        (SELECT count(*)::int FROM unoa.lesson WHERE asset_id = asset.id OR captions_asset_id = asset.id) AS uses
      FROM unoa.lesson_asset AS asset WHERE asset.scope_id = $1 AND asset.archived_at IS NULL ORDER BY asset.created_at DESC LIMIT 500`, [scopeId]),
    store.query<{ used: string }>('SELECT unoa.asset_usage($1) AS used', [scopeId]),
  ]);
  return { assets: assets.rows, used: Number(usage.rows[0].used), quota: libraryQuotaBytes };
}

export async function assetMarkup(store: Queryable, id: string) {
  const { rows } = await store.query<{ extracted: string | null }>('SELECT extracted FROM unoa.lesson_asset WHERE id = $1', [id]);
  return rows[0]?.extracted ?? null;
}
