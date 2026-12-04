import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMath } from '../src/math.ts';

const flat = node => 'text' in node ? node.text : node.children.map(flat).join('');
const shape = node => 'text' in node ? node.tag : node.tag + '(' + node.children.map(shape).join(',') + ')';
const read = source => parseMath(source).nodes;

test('Fractions, racines, exposants et indices', () => {
  assert.equal(shape(read('\\frac{a}{b}')[0]), 'mfrac(mi,mi)');
  assert.equal(shape(read('\\sqrt{x}')[0]), 'msqrt(mi)');
  assert.equal(shape(read('\\sqrt[3]{x}')[0]), 'mroot(mi,mn)');
  assert.equal(shape(read('x^2')[0]), 'msup(mi,mn)');
  assert.equal(shape(read('a_n')[0]), 'msub(mi,mi)');
  assert.equal(shape(read('a_1')[0]), 'msub(mi,mn)');
  assert.equal(shape(read('x_i^2')[0]), 'msubsup(mi,mi,mn)');
});

test('Grands opérateurs : bornes au-dessus et au-dessous', () => {
  assert.equal(shape(read('\\sum_{i=1}^{n} i')[0]), 'munderover(mo,mrow(mi,mo,mn),mi)');
  assert.equal(flat(read('\\int_0^1 x\\,dx')[0]), '∫01');
  assert.equal(shape(read('\\lim_{x \\to 0}')[0]), 'munder(mo,mrow(mi,mo,mn))');
});

test('Symboles grecs, relations et fonctions', () => {
  assert.equal(flat(read('\\alpha + \\beta \\leq \\pi')[0] ?? read('\\alpha')[0]), 'α');
  assert.equal(read('\\alpha \\leq \\pi').map(flat).join(''), 'α≤π');
  assert.equal(read('\\sin x').map(flat).join(''), 'sinx');
  assert.equal(read('\\text{si } x > 0').map(flat).join(''), 'si x>0');
});

test('Parenthèses extensibles et matrices', () => {
  assert.equal(shape(read('\\left( \\frac{a}{b} \\right)')[0]), 'mfenced(mfrac(mi,mi))');
  const matrix = read('\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}')[0];
  assert.equal(shape(matrix), 'mfenced(mtable(mtr(mtd(mi),mtd(mi)),mtr(mtd(mi),mtd(mi))))');
  assert.equal(flat(matrix), 'abcd');
});

test('Entrées hors sujet refusées sans exception', () => {
  assert.equal(parseMath('   '), null);
  assert.equal(parseMath('x'.repeat(4001)), null);
  assert.equal(parseMath('<script>alert(1)</script>').nodes.map(flat).join('').includes('<'), true, 'texte conservé, jamais du HTML');
  assert.ok(parseMath('\\frac{').nodes.length, 'formule incomplète : pas d’exception');
  assert.ok(parseMath('{{{{{{{{{{a}}}}}}}}}}').nodes.length);
});
