// Scientific formulas: a focused TeX reader producing a MathML tree.
// MathML is read natively by browsers and by screen readers, needs no script
// and works offline, so a formula stays legible on a weak connection and in a
// printed page. The tree is rendered as elements, never as an HTML string.

export type MathNode =
  | { tag: 'mi' | 'mn' | 'mo' | 'mtext'; text: string; stretchy?: boolean }
  | { tag: 'mrow' | 'mfrac' | 'msqrt' | 'msup' | 'msub' | 'msubsup' | 'munderover' | 'mover' | 'munder' | 'mtable' | 'mtr' | 'mtd' | 'mphantom'; children: MathNode[] }
  | { tag: 'mroot'; children: MathNode[] }
  | { tag: 'mfenced'; open: string; close: string; children: MathNode[] };

// Named symbols: Greek letters, operators and the usual university notations.
const symbols: Record<string, [MathNode['tag'] & ('mi' | 'mo' | 'mn'), string]> = {
  alpha: ['mi', 'α'], beta: ['mi', 'β'], gamma: ['mi', 'γ'], delta: ['mi', 'δ'], epsilon: ['mi', 'ε'], varepsilon: ['mi', 'ε'],
  zeta: ['mi', 'ζ'], eta: ['mi', 'η'], theta: ['mi', 'θ'], vartheta: ['mi', 'ϑ'], iota: ['mi', 'ι'], kappa: ['mi', 'κ'],
  lambda: ['mi', 'λ'], mu: ['mi', 'μ'], nu: ['mi', 'ν'], xi: ['mi', 'ξ'], pi: ['mi', 'π'], rho: ['mi', 'ρ'], sigma: ['mi', 'σ'],
  tau: ['mi', 'τ'], upsilon: ['mi', 'υ'], phi: ['mi', 'φ'], varphi: ['mi', 'ϕ'], chi: ['mi', 'χ'], psi: ['mi', 'ψ'], omega: ['mi', 'ω'],
  Gamma: ['mi', 'Γ'], Delta: ['mi', 'Δ'], Theta: ['mi', 'Θ'], Lambda: ['mi', 'Λ'], Xi: ['mi', 'Ξ'], Pi: ['mi', 'Π'],
  Sigma: ['mi', 'Σ'], Phi: ['mi', 'Φ'], Psi: ['mi', 'Ψ'], Omega: ['mi', 'Ω'],
  infty: ['mn', '∞'], partial: ['mi', '∂'], nabla: ['mi', '∇'], ell: ['mi', 'ℓ'], hbar: ['mi', 'ℏ'], Re: ['mi', 'ℜ'], Im: ['mi', 'ℑ'],
  times: ['mo', '×'], div: ['mo', '÷'], pm: ['mo', '±'], mp: ['mo', '∓'], cdot: ['mo', '⋅'], cdots: ['mo', '⋯'], ldots: ['mo', '…'],
  leq: ['mo', '≤'], le: ['mo', '≤'], geq: ['mo', '≥'], ge: ['mo', '≥'], neq: ['mo', '≠'], ne: ['mo', '≠'], approx: ['mo', '≈'],
  equiv: ['mo', '≡'], sim: ['mo', '∼'], propto: ['mo', '∝'], ll: ['mo', '≪'], gg: ['mo', '≫'],
  in: ['mo', '∈'], notin: ['mo', '∉'], subset: ['mo', '⊂'], subseteq: ['mo', '⊆'], supset: ['mo', '⊃'], supseteq: ['mo', '⊇'],
  cup: ['mo', '∪'], cap: ['mo', '∩'], setminus: ['mo', '∖'], emptyset: ['mn', '∅'], forall: ['mo', '∀'], exists: ['mo', '∃'],
  rightarrow: ['mo', '→'], to: ['mo', '→'], leftarrow: ['mo', '←'], leftrightarrow: ['mo', '↔'], Rightarrow: ['mo', '⇒'],
  Leftarrow: ['mo', '⇐'], Leftrightarrow: ['mo', '⇔'], mapsto: ['mo', '↦'], implies: ['mo', '⟹'],
  circ: ['mo', '∘'], bullet: ['mo', '∙'], star: ['mo', '⋆'], oplus: ['mo', '⊕'], otimes: ['mo', '⊗'], perp: ['mo', '⊥'],
  angle: ['mo', '∠'], degree: ['mo', '°'], prime: ['mo', '′'], therefore: ['mo', '∴'], because: ['mo', '∵'], mid: ['mo', '∣'],
  langle: ['mo', '⟨'], rangle: ['mo', '⟩'], lfloor: ['mo', '⌊'], rfloor: ['mo', '⌋'], lceil: ['mo', '⌈'], rceil: ['mo', '⌉'],
  aleph: ['mi', 'ℵ'], wp: ['mi', '℘'], surd: ['mo', '√'], checkmark: ['mo', '✓'], square: ['mo', '□'],
};
// Large operators: a limit written after them sits above and below.
const operators: Record<string, string> = {
  sum: '∑', prod: '∏', coprod: '∐', int: '∫', iint: '∬', iiint: '∭', oint: '∮', bigcup: '⋃', bigcap: '⋂', lim: 'lim', max: 'max', min: 'min',
};
// Functions written upright.
const functions = new Set(['sin', 'cos', 'tan', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'log', 'ln', 'exp', 'det', 'dim', 'ker', 'deg', 'gcd', 'mod', 'sup', 'inf', 'arg', 'Pr']);
const accents: Record<string, string> = { hat: '^', bar: '‾', vec: '→', dot: '˙', ddot: '¨', tilde: '~', widehat: '^', overline: '‾', overrightarrow: '→' };
const fences: Record<string, [string, string]> = { '(': ['(', ')'], '[': ['[', ']'], '\\{': ['{', '}'], '|': ['|', '|'] };
const environments: Record<string, [string, string]> = {
  matrix: ['', ''], pmatrix: ['(', ')'], bmatrix: ['[', ']'], vmatrix: ['|', '|'], Bmatrix: ['{', '}'], cases: ['{', ''], array: ['', ''], aligned: ['', ''],
};

class Reader {
  index = 0;
  readonly source: string;
  constructor(source: string) { this.source = source; }
  get done() { return this.index >= this.source.length; }
  peek(at = 0) { return this.source[this.index + at] ?? ''; }
  take() { return this.source[this.index++] ?? ''; }
  skipSpaces() { while (/\s/.test(this.peek())) this.index++; }
  // A command name: \alpha, \frac, \\ or an escaped character.
  command() {
    this.index++;
    if (/[a-zA-Z]/.test(this.peek())) {
      let name = '';
      while (/[a-zA-Z]/.test(this.peek())) name += this.take();
      return name;
    }
    return this.take();
  }
}

const row = (children: MathNode[]): MathNode => children.length === 1 ? children[0] : { tag: 'mrow', children };
const text = (tag: 'mi' | 'mn' | 'mo' | 'mtext', value: string): MathNode => ({ tag, text: value });

// One group: {…}, a single character, or a command with its arguments.
function group(reader: Reader, limit: number): MathNode {
  reader.skipSpaces();
  if (reader.peek() === '{') {
    reader.take();
    return row(sequence(reader, limit, '}'));
  }
  return atom(reader, limit) ?? text('mi', '');
}

function environment(reader: Reader, limit: number, name: string): MathNode {
  const [open, close] = environments[name] ?? ['', ''];
  const rows: MathNode[] = [];
  let cells: MathNode[] = [];
  let current: MathNode[] = [];
  const endCell = () => { cells.push({ tag: 'mtd', children: [row(current.length ? current : [text('mtext', '')])] }); current = []; };
  const endRow = () => { endCell(); rows.push({ tag: 'mtr', children: cells }); cells = []; };
  for (;;) {
    reader.skipSpaces();
    if (reader.done) break;
    if (reader.peek() === '&') { reader.take(); endCell(); continue; }
    if (reader.peek() === '\\' && reader.peek(1) === '\\') { reader.index += 2; endRow(); continue; }
    if (reader.peek() === '\\') {
      const save = reader.index;
      const command = reader.command();
      if (command === 'end') { group(reader, limit); break; }
      reader.index = save;
    }
    const node = atom(reader, limit);
    if (!node) break;
    current.push(node);
  }
  if (current.length || cells.length) endRow();
  const table: MathNode = { tag: 'mtable', children: rows };
  return open || close ? { tag: 'mfenced', open, close, children: [table] } : table;
}

function atom(reader: Reader, limit: number): MathNode | null {
  if (limit <= 0) return null;
  reader.skipSpaces();
  if (reader.done) return null;
  const char = reader.peek();
  if (char === '}' || char === '&') return null;
  if (char === '\\') {
    const save = reader.index;
    const name = reader.command();
    if (name === 'begin') {
      const label = plain(group(reader, limit));
      return environment(reader, limit - 1, label);
    }
    if (name === 'end') { reader.index = save; return null; }
    if (name === 'frac' || name === 'dfrac' || name === 'tfrac') return { tag: 'mfrac', children: [group(reader, limit - 1), group(reader, limit - 1)] };
    if (name === 'binom') return { tag: 'mfenced', open: '(', close: ')', children: [{ tag: 'mfrac', children: [group(reader, limit - 1), group(reader, limit - 1)] }] };
    if (name === 'sqrt') {
      if (reader.peek() === '[') {
        reader.take();
        const degree = row(sequence(reader, limit - 1, ']'));
        return { tag: 'mroot', children: [group(reader, limit - 1), degree] };
      }
      return { tag: 'msqrt', children: [group(reader, limit - 1)] };
    }
    if (name === 'text' || name === 'mathrm' || name === 'operatorname' || name === 'mbox') return text('mtext', rawGroup(reader));
    if (accents[name]) return { tag: 'mover', children: [group(reader, limit - 1), text('mo', accents[name])] };
    if (operators[name]) return text(name === 'lim' || name === 'max' || name === 'min' ? 'mo' : 'mo', operators[name]);
    if (functions.has(name)) return text('mtext', name);
    if (symbols[name]) { const [tag, value] = symbols[name]; return text(tag, value); }
    if (name === 'left' || name === 'right') {
      const delimiter = reader.peek() === '\\' ? '\\' + reader.source[reader.index + 1] : reader.peek();
      reader.index += delimiter.length;
      if (name === 'right') return text('mo', delimiter === '.' ? '' : delimiter.replace('\\', ''));
      const pair = fences[delimiter] ?? [delimiter.replace('\\', ''), ''];
      const inner: MathNode[] = [];
      for (;;) {
        const save = reader.index;
        reader.skipSpaces();
        if (reader.done) break;
        if (reader.peek() === '\\') {
          const command = reader.command();
          if (command === 'right') {
            const closing = reader.peek() === '\\' ? '\\' + reader.source[reader.index + 1] : reader.peek();
            reader.index += closing.length;
            return { tag: 'mfenced', open: pair[0], close: closing === '.' ? '' : closing.replace('\\', ''), children: [row(inner)] };
          }
          reader.index = save;
        }
        const node = atom(reader, limit - 1);
        if (!node) break;
        inner.push(node);
      }
      return { tag: 'mfenced', open: pair[0], close: pair[1], children: [row(inner)] };
    }
    if (name === ',' || name === ';' || name === ' ' || name === 'quad' || name === 'qquad' || name === '!') return text('mtext', name === '!' ? '' : ' ');
    if (name === '\\') return text('mo', '');
    return text('mi', name);
  }
  if (char === '{') return group(reader, limit - 1);
  if (/[0-9]/.test(char)) {
    let value = '';
    while (/[0-9]/.test(reader.peek())) value += reader.take();
    if (reader.peek() === '.' && /[0-9]/.test(reader.peek(1))) { value += reader.take(); while (/[0-9]/.test(reader.peek())) value += reader.take(); }
    if (reader.peek() === ',' && /[0-9]/.test(reader.peek(1))) { value += reader.take(); while (/[0-9]/.test(reader.peek())) value += reader.take(); }
    return text('mn', value);
  }
  if (/[a-zA-Z]/.test(char)) return text('mi', reader.take());
  if (char === '(' || char === ')' || char === '[' || char === ']') { reader.take(); return text('mo', char); }
  reader.take();
  return text('mo', char);
}

// \text{…} keeps its content verbatim, spaces included.
function rawGroup(reader: Reader) {
  reader.skipSpaces();
  if (reader.peek() !== '{') return plain(group(reader, 2));
  reader.take();
  let value = '';
  let depth = 1;
  while (!reader.done) {
    const char = reader.take();
    if (char === '{') depth++;
    else if (char === '}') { depth--; if (!depth) break; }
    value += char;
  }
  return value.slice(0, 500);
}

function plain(node: MathNode): string {
  if ('text' in node) return node.text;
  return node.children.map(plain).join('');
}

// Exponents and indices attach to the atom before them.
function sequence(reader: Reader, limit: number, stop?: string): MathNode[] {
  const nodes: MathNode[] = [];
  for (;;) {
    reader.skipSpaces();
    if (reader.done) break;
    if (stop && reader.peek() === stop) { reader.take(); break; }
    if (reader.peek() === '^' || reader.peek() === '_') {
      const marks: Record<string, MathNode> = {};
      while (reader.peek() === '^' || reader.peek() === '_') {
        const mark = reader.take();
        marks[mark] = group(reader, limit - 1);
      }
      const base = nodes.pop() ?? text('mi', '');
      const big = 'text' in base && Object.values(operators).includes(base.text) && base.text !== 'lim';
      const under = 'text' in base && ['∑', '∏', '∐', '⋃', '⋂', 'lim', 'max', 'min'].includes(base.text);
      if (marks['^'] && marks['_']) nodes.push({ tag: under ? 'munderover' : 'msubsup', children: [base, marks['_'], marks['^']] });
      else if (marks['^']) nodes.push({ tag: under && !big ? 'mover' : 'msup', children: [base, marks['^']] });
      else nodes.push({ tag: under ? 'munder' : 'msub', children: [base, marks['_']] });
      continue;
    }
    const node = atom(reader, limit);
    if (!node) {
      if (stop && reader.peek() === stop) { reader.take(); }
      break;
    }
    nodes.push(node);
  }
  return nodes;
}

export interface Formula { nodes: MathNode[]; source: string; display: boolean }

/** Reads a TeX formula. Returns null when the source is empty or too long. */
export function parseMath(source: string, display = false): Formula | null {
  const value = source.trim();
  if (!value || value.length > 4000) return null;
  const nodes = sequence(new Reader(value), 200);
  return nodes.length ? { nodes, source: value, display } : null;
}

/** Plain reading of a formula, used as the accessible fallback text. */
export function describeMath(formula: Formula) {
  return formula.source;
}
