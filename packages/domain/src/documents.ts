// Reading imported office documents without any dependency: a .docx or .pptx
// is a ZIP of XML parts, both handled by Node's standard library. The text is
// turned into the platform's own markup, so an imported course is searchable,
// readable on a weak connection and accessible, while the original file stays
// downloadable untouched.
import { inflateRawSync } from 'node:zlib';

export interface ArchiveEntry { name: string; data: Buffer }

/** Entries of a ZIP archive, read from its central directory. */
export function readArchive(bytes: Buffer, limit = 400): ArchiveEntry[] {
  const end = findEnd(bytes);
  if (!end) return [];
  const entries: ArchiveEntry[] = [];
  let at = end.offset;
  for (let index = 0; index < Math.min(end.count, limit); index++) {
    if (bytes.readUInt32LE(at) !== 0x02014b50) break;
    const method = bytes.readUInt16LE(at + 10);
    const compressed = bytes.readUInt32LE(at + 20);
    const size = bytes.readUInt32LE(at + 24);
    const nameLength = bytes.readUInt16LE(at + 28);
    const extraLength = bytes.readUInt16LE(at + 30);
    const commentLength = bytes.readUInt16LE(at + 32);
    const local = bytes.readUInt32LE(at + 42);
    const name = bytes.toString('utf8', at + 46, at + 46 + nameLength);
    at += 46 + nameLength + extraLength + commentLength;
    if (size > 40 * 1024 * 1024 || local + 30 > bytes.length) continue;
    const localName = bytes.readUInt16LE(local + 26);
    const localExtra = bytes.readUInt16LE(local + 28);
    const start = local + 30 + localName + localExtra;
    const raw = bytes.subarray(start, start + (method === 0 ? size : compressed));
    try {
      entries.push({ name, data: method === 0 ? Buffer.from(raw) : inflateRawSync(raw, { maxOutputLength: 40 * 1024 * 1024 }) });
    } catch {
      // A damaged part is skipped: the rest of the document stays readable.
    }
  }
  return entries;
}

function findEnd(bytes: Buffer) {
  for (let at = bytes.length - 22; at >= 0 && at > bytes.length - 66_000; at--) {
    if (bytes.readUInt32LE(at) === 0x06054b50) return { count: bytes.readUInt16LE(at + 10), offset: bytes.readUInt32LE(at + 16) };
  }
  return null;
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ' };
const decode = (value: string) => value.replace(/&(#x?[0-9a-fA-F]+|[a-z]+);/g, (all, code: string) =>
  code.startsWith('#x') || code.startsWith('#X') ? String.fromCodePoint(parseInt(code.slice(2), 16))
    : code.startsWith('#') ? String.fromCodePoint(Number(code.slice(1)))
      : entities[code] ?? all);
// The markup gives *, **, # and | their own meaning: they are neutralised in imported text.
const escape = (value: string) => value.replace(/[*#`|$]/g, char => '​' + char).replace(/\s+/g, ' ').trim();

interface Run { text: string; bold: boolean; italic: boolean }

function runsOf(paragraph: string): Run[] {
  const runs: Run[] = [];
  for (const match of paragraph.matchAll(/<w:r(?:\s[^>]*)?>([\s\S]*?)<\/w:r>/g)) {
    const inner = match[1];
    const properties = /<w:rPr>([\s\S]*?)<\/w:rPr>/.exec(inner)?.[1] ?? '';
    const bold = /<w:b(\s[^>]*)?\/?>/.test(properties) && !/<w:b [^>]*w:val="(0|false)"/.test(properties);
    const italic = /<w:i(\s[^>]*)?\/?>/.test(properties) && !/<w:i [^>]*w:val="(0|false)"/.test(properties);
    let text = '';
    for (const piece of inner.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\s*\/>|<w:br\s*\/>/g)) {
      text += piece[1] !== undefined ? decode(piece[1]) : ' ';
    }
    if (text) runs.push({ text, bold, italic });
  }
  return runs;
}

function inlineOf(runs: Run[]) {
  return runs.map(run => {
    const text = escape(run.text);
    if (!text) return '';
    if (run.bold) return `**${text}**`;
    if (run.italic) return `*${text}*`;
    return text;
  }).filter(Boolean).join(' ');
}

const plain = (xml: string) => escape(decode(xml.replace(/<[^>]*>/g, ' ')));

/** Word document → platform markup (headings, lists, emphasis, tables). */
export function docxToMarkup(bytes: Buffer, limit = 400_000) {
  const document = readArchive(bytes).find(entry => entry.name === 'word/document.xml');
  if (!document) return null;
  const xml = document.data.toString('utf8');
  const body = /<w:body>([\s\S]*)<\/w:body>/.exec(xml)?.[1] ?? xml;
  const lines: string[] = [];
  let images = 0;
  // Paragraphs and tables, in the order of the document.
  for (const match of body.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>|<w:tbl>[\s\S]*?<\/w:tbl>/g)) {
    const piece = match[0];
    if (piece.startsWith('<w:tbl>')) {
      const rows = [...piece.matchAll(/<w:tr(?:\s[^>]*)?>([\s\S]*?)<\/w:tr>/g)]
        .map(row => [...row[1].matchAll(/<w:tc(?:\s[^>]*)?>([\s\S]*?)<\/w:tc>/g)].map(cell => plain(cell[1]) || ' '));
      if (!rows.length) continue;
      const width = Math.max(...rows.map(row => row.length));
      lines.push('');
      lines.push('| ' + rows[0].concat(Array(width - rows[0].length).fill(' ')).join(' | ') + ' |');
      lines.push('|' + ' --- |'.repeat(width));
      for (const row of rows.slice(1)) lines.push('| ' + row.concat(Array(width - row.length).fill(' ')).join(' | ') + ' |');
      lines.push('');
      continue;
    }
    if (/<(w:drawing|w:pict)\b/.test(piece)) images++;
    const style = /<w:pStyle[^>]*w:val="([^"]+)"/.exec(piece)?.[1] ?? '';
    const text = inlineOf(runsOf(piece));
    if (!text) { lines.push(''); continue; }
    const heading = /^Heading(\d)|^Titre(\d)/.exec(style);
    if (heading) {
      const level = Math.min(3, Number(heading[1] ?? heading[2]));
      lines.push('', '#'.repeat(level) + ' ' + text, '');
    } else if (/<w:numPr>/.test(piece) || /ListParagraph|Listepuces/i.test(style)) {
      lines.push('- ' + text);
    } else if (/Quote|Citation/i.test(style)) {
      lines.push('', '> ' + text, '');
    } else {
      lines.push(text, '');
    }
  }
  const markup = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, limit);
  return { markup, images };
}

/** PowerPoint deck → one heading and its bullets per slide. */
export function pptxToMarkup(bytes: Buffer, limit = 400_000) {
  const slides = readArchive(bytes)
    .filter(entry => /^ppt\/slides\/slide\d+\.xml$/.test(entry.name))
    .sort((a, b) => Number(/(\d+)/.exec(a.name)![1]) - Number(/(\d+)/.exec(b.name)![1]));
  if (!slides.length) return null;
  const lines: string[] = [];
  slides.forEach((slide, index) => {
    const xml = slide.data.toString('utf8');
    const paragraphs = [...xml.matchAll(/<a:p>([\s\S]*?)<\/a:p>/g)]
      .map(match => escape([...match[1].matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map(piece => decode(piece[1])).join('')))
      .filter(Boolean);
    lines.push('## Diapositive ' + (index + 1) + (paragraphs[0] ? ' — ' + paragraphs[0] : ''), '');
    for (const paragraph of paragraphs.slice(1)) lines.push('- ' + paragraph);
    lines.push('');
  });
  return { markup: lines.join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, limit), slides: slides.length };
}

/** Plain text → markup, paragraphs kept, markup characters neutralised. */
export function textToMarkup(value: string, limit = 400_000) {
  return value.replace(/\r\n?/g, '\n').split('\n').map(line => escape(line)).join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, limit);
}
