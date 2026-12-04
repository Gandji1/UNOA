import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync, crc32 } from 'node:zlib';
import { docxToMarkup, pptxToMarkup, readArchive, textToMarkup } from '../src/documents.ts';

// Minimal ZIP writer, only for the tests: one entry per part, stored or deflated.
function zip(parts, deflate = true) {
  const locals = [];
  const central = [];
  let offset = 0;
  for (const [name, content] of Object.entries(parts)) {
    const raw = Buffer.from(content, 'utf8');
    const data = deflate ? deflateRawSync(raw) : raw;
    const nameBytes = Buffer.from(name, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(deflate ? 8 : 0, 8);
    local.writeUInt32LE(crc32(raw), 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    locals.push(local, nameBytes, data);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 6); entry.writeUInt16LE(deflate ? 8 : 0, 10);
    entry.writeUInt32LE(crc32(raw), 16); entry.writeUInt32LE(data.length, 20); entry.writeUInt32LE(raw.length, 24);
    entry.writeUInt16LE(nameBytes.length, 28); entry.writeUInt32LE(offset, 42);
    central.push(entry, nameBytes);
    offset += local.length + nameBytes.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(parts).length, 8); end.writeUInt16LE(Object.keys(parts).length, 10);
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

const paragraph = (text, style, extra = '') => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/>${extra}</w:pPr>` : extra ? `<w:pPr>${extra}</w:pPr>` : ''}${text}</w:p>`;
const run = (text, properties = '') => `<w:r>${properties ? `<w:rPr>${properties}</w:rPr>` : ''}<w:t>${text}</w:t></w:r>`;

test('Document Word : titres, listes, emphase, tableau et comptage des images', () => {
  const document = `<?xml version="1.0"?><w:document><w:body>
    ${paragraph(run('Chapitre premier'), 'Heading1')}
    ${paragraph(run('Un texte ') + run('important', '<w:b/>') + run(' et ') + run('nuancé', '<w:i/>'))}
    ${paragraph(run('Premier point'), 'ListParagraph', '<w:numPr><w:ilvl w:val="0"/></w:numPr>')}
    ${paragraph(run('Second point'), 'ListParagraph', '<w:numPr><w:ilvl w:val="0"/></w:numPr>')}
    ${paragraph(run('Figure') + '<w:drawing/>')}
    <w:tbl><w:tr><w:tc>${run('Année')}</w:tc><w:tc>${run('Effectif')}</w:tc></w:tr>
      <w:tr><w:tc>${run('2026')}</w:tc><w:tc>${run('120')}</w:tc></w:tr></w:tbl>
    ${paragraph(run('Caract&#232;res sp&#233;ciaux : 5 * 3 # total'))}
  </w:body></w:document>`;
  const result = docxToMarkup(zip({ '[Content_Types].xml': '<Types/>', 'word/document.xml': document }));
  assert.match(result.markup, /^# Chapitre premier/m);
  assert.match(result.markup, /\*\*important\*\*/);
  assert.match(result.markup, /^- Premier point$/m);
  assert.match(result.markup, /^\| Année \| Effectif \|$/m);
  assert.match(result.markup, /^\| 2026 \| 120 \|$/m);
  assert.equal(result.images, 1);
  assert.match(result.markup, /Caractères spéciaux/);
  assert.ok(!/ 5 \* 3 /.test(result.markup), 'les caractères du balisage sont neutralisés');
});

test('Archive non compressée et document illisible', () => {
  const stored = zip({ 'word/document.xml': `<w:document><w:body>${paragraph(run('Texte simple'))}</w:body></w:document>` }, false);
  assert.match(docxToMarkup(stored).markup, /Texte simple/);
  assert.equal(docxToMarkup(Buffer.from('ceci n’est pas une archive')), null);
  assert.equal(readArchive(Buffer.alloc(10)).length, 0);
  assert.equal(docxToMarkup(zip({ 'autre.xml': '<x/>' })), null);
});

test('Présentation PowerPoint : une section par diapositive', () => {
  const slide = texts => `<p:sld><p:cSld><p:spTree>${texts.map(text => `<a:p><a:r><a:t>${text}</a:t></a:r></a:p>`).join('')}</p:spTree></p:cSld></p:sld>`;
  const result = pptxToMarkup(zip({ 'ppt/slides/slide1.xml': slide(['Introduction', 'Objectifs', 'Plan']), 'ppt/slides/slide2.xml': slide(['Méthode']) }));
  assert.equal(result.slides, 2);
  assert.match(result.markup, /^## Diapositive 1 — Introduction$/m);
  assert.match(result.markup, /^- Objectifs$/m);
  assert.match(result.markup, /^## Diapositive 2 — Méthode$/m);
});

test('Texte simple : paragraphes conservés', () => {
  assert.equal(textToMarkup('Première ligne\n\n\n\nSeconde ligne'), 'Première ligne\n\nSeconde ligne');
});
