import { createElement, type ReactNode } from 'react';
import { parseMarkup, type Inline } from '@unoa/domain/learning';
import type { Formula, MathNode } from '@unoa/domain/math';
import { Gallery } from './gallery';

// Renders the restricted markup as React elements: no HTML string is ever
// injected, so any tag typed by an author stays visible text. Formulas become
// MathML elements, read natively by browsers and by screen readers.

function nodeOf(node: MathNode, key: number): ReactNode {
  if ('text' in node) return createElement(node.tag, { key }, node.text);
  if (node.tag === 'mfenced') {
    return createElement('mrow', { key },
      node.open ? createElement('mo', { key: 'o', stretchy: 'true' }, node.open) : null,
      ...node.children.map((child, index) => nodeOf(child, index)),
      node.close ? createElement('mo', { key: 'c', stretchy: 'true' }, node.close) : null);
  }
  return createElement(node.tag, { key }, ...node.children.map((child, index) => nodeOf(child, index)));
}

export function Math({ formula }: { formula: Formula }) {
  return createElement('math', {
    className: 'markup-math', display: formula.display ? 'block' : 'inline', 'aria-label': formula.source,
  }, ...formula.nodes.map((node, index) => nodeOf(node, index)));
}

/** Source of an image: an uploaded file of the platform, or an address. */
export function imageSource(src: string) {
  return src.startsWith('fichier:') ? '/api/v1/lms/files/' + src.slice(8) : src;
}

function Inlines({ items }: { items: Inline[] }) {
  return <>{items.map((item, index) => {
    if (item.type === 'strong') return <strong key={index}>{item.value}</strong>;
    if (item.type === 'em') return <em key={index}>{item.value}</em>;
    if (item.type === 'code') return <code key={index}>{item.value}</code>;
    if (item.type === 'math') return <Math key={index} formula={item.formula} />;
    if (item.type === 'link') return <a key={index} href={item.href} rel="noopener noreferrer nofollow" target="_blank">{item.value}</a>;
    return <span key={index}>{item.value}</span>;
  })}</>;
}

export function Markup({ source }: { source: string }) {
  return (
    <div className="markup">
      {parseMarkup(source).map((block, index) => {
        if (block.type === 'heading') {
          const Tag = (`h${block.level + 1}`) as 'h3' | 'h4' | 'h5';
          return <Tag key={index}><Inlines items={block.inlines} /></Tag>;
        }
        if (block.type === 'image') return (
          <figure key={index} className="markup-figure">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageSource(block.src)} alt={block.alt} loading="lazy" />
            {block.caption && <figcaption>{block.caption}</figcaption>}
          </figure>
        );
        if (block.type === 'gallery') return <Gallery key={index} images={block.images.map(item => ({ ...item, src: imageSource(item.src) }))} />;
        if (block.type === 'math') return <p key={index} className="markup-display"><Math formula={block.formula} /></p>;
        if (block.type === 'table') return (
          <div key={index} className="studio-table" role="region" aria-label="Tableau" tabIndex={0}>
            <table>
              <thead><tr>{block.head.map((cell, at) => <th key={at} scope="col"><Inlines items={cell} /></th>)}</tr></thead>
              <tbody>{block.rows.map((row, at) => <tr key={at}>{row.map((cell, column) => <td key={column}><Inlines items={cell} /></td>)}</tr>)}</tbody>
            </table>
          </div>
        );
        if (block.type === 'callout') return <aside key={index} className={'markup-callout markup-' + block.tone}><Inlines items={block.inlines} /></aside>;
        if (block.type === 'list') return <ul key={index}>{block.items.map((item, at) => <li key={at}><Inlines items={item} /></li>)}</ul>;
        return <p key={index}><Inlines items={block.inlines} /></p>;
      })}
    </div>
  );
}
