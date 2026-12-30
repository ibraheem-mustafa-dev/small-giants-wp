// parity/lib/text-colour-ruling.mjs: a site's register may say a draft text colour is not copied and which colour is written instead
// (Spec 48 FR-48-137). It rules the colour of words alone, in what the route reads off the draft and in the checks' rows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { match, validate } from '../lib/ledger.mjs';
import { ledgerIndex } from '../lib/apply-ledger.mjs';
import { divergenceFor } from '../../parity/lib/divergences.mjs';
import { recolourDraftRead, recolourPartReads, splitRuled, textColourRuling } from '../../parity/lib/text-colour-ruling.mjs';

const PALE = 'rgb(107, 101, 94)';
const FAINT = 'rgb(163, 156, 144)';
const INK = 'rgb(20, 20, 20)';
const ENTRY = {
	id: 'B-1', scope: 'Every surface', node: '*', state: '*', property: 'text-colour', expected: { rule: 'bean-choice' },
	textColour: { notCopied: [ '#6B655E', '#77716A' ], written: '#141414' }, reason: 'hard to read', decided: '2026-12-30 ruling',
};
const ruling = textColourRuling( [ ENTRY ] );

test( 'the entry is valid, and only under its own property and node "*"', () => {
	assert.equal( validate( [ ENTRY ] ), true );
	assert.throws( () => validate( [ { ...ENTRY, property: 'color' } ] ), /text-colour/ );
	assert.throws( () => validate( [ { ...ENTRY, node: 'sgs/text' } ] ), /text-colour/ );
	assert.throws( () => validate( [ { ...ENTRY, textColour: { notCopied: [], written: '#141414' } } ] ), /notCopied/ );
	assert.deepEqual( ledgerIndex( [ ENTRY ] ), [], 'the applier rules no write by it' );
	assert.equal( textColourRuling( [ { id: 'B-2' } ] ), null, 'a register with no such entry rules nothing' );
} );

test( 'MUST FAIL without the ruling: a text colour row is agreed; the same colour on a background, or another draft colour, is not', () => {
	const row = { ref: 'n1', property: 'color', width: 375, draft: PALE, live: INK };
	assert.equal( match( [ ENTRY ], row ), ENTRY );
	assert.equal( match( [ ENTRY ], { ...row, property: 'background-color' } ), null );
	assert.equal( match( [ ENTRY ], { ...row, property: 'border-top-color' } ), null );
	assert.equal( match( [ ENTRY ], { ...row, draft: FAINT } ), null );
	assert.equal( match( [ ENTRY ], { ...row, live: PALE, draft: INK } ), null );
	assert.equal( match( [ ENTRY ], { ref: 'n1', property: 'color' } ), null, 'a row with no values is never covered' );
	const diff = { ref: 'n1', key: 'color', draft: PALE, live: INK, kind: 'style' };
	assert.equal( divergenceFor( [ ENTRY ], { width: 375, state: 'rest' }, diff ), ENTRY );
	assert.equal( divergenceFor( [ ENTRY ], { width: 375, state: 'rest' }, { ...diff, key: 'fill' } ), null );
} );

test( 'MUST FAIL without the ruling: the draft read hands every writer the written colour for words, and keeps every other paint', () => {
	const box = () => ( { color: PALE, 'background-color': PALE, 'border-top-color': PALE, fill: PALE } );
	const read = {
		widths: { 375: {
			words: { tag: 'p', textless: null, styles: box(), '::before': { content: '"-"', color: PALE }, '::after': { content: '""', color: PALE } },
			icon: { tag: 'svg', textless: 'svg', styles: { color: PALE } },
			field: { tag: 'input', textless: 'other', styles: { color: PALE } },
			faint: { tag: 'span', textless: null, styles: { color: FAINT } },
		} },
		declared: { 375: { words: { color: 'var(--text-muted)' }, icon: { color: PALE } } },
		declaredWritten: { 375: { words: { color: 'var(--text-muted)' } } },
		sweep: { words: { color: [ { width: 375, value: PALE }, { width: 768, value: INK } ], 'border-top-color': [ { width: 375, value: PALE } ] } },
		states: { hover: { looks: { words: [ { declared: { color: '#77716A' }, rendered: { color: PALE, 'background-color': PALE } } ], icon: [ { rendered: { color: PALE } } ] } } },
	};
	assert.ok( recolourDraftRead( read, ruling ) > 0 );
	const snaps = read.widths[ 375 ];
	assert.deepEqual( snaps.words.styles, { ...box(), color: INK } );
	assert.equal( snaps.words[ '::before' ].color, INK );
	assert.equal( snaps.words[ '::after' ].color, PALE, 'a layer with no words draws a shape' );
	assert.equal( snaps.icon.styles.color, PALE );
	assert.equal( snaps.field.styles.color, INK );
	assert.equal( snaps.faint.styles.color, FAINT );
	assert.equal( read.declared[ 375 ].words.color, INK );
	assert.equal( read.declared[ 375 ].icon.color, PALE );
	assert.equal( read.declaredWritten[ 375 ].words.color, undefined );
	assert.deepEqual( read.sweep.words.color.map( ( s ) => s.value ), [ INK, INK ] );
	assert.equal( read.sweep.words[ 'border-top-color' ][ 0 ].value, PALE );
	assert.deepEqual( read.states.hover.looks.words[ 0 ], { declared: { color: INK }, rendered: { color: INK, 'background-color': PALE } } );
	assert.equal( read.states.hover.looks.icon[ 0 ].rendered.color, PALE );
} );

test( 'MUST FAIL without the ruling: a part-look instance with words or a field is recoloured, a wordless icon is not', () => {
	const reads = { count: { 375: [
		{ tag: 'span', text: '2', styles: { color: PALE, 'border-top-color': PALE }, hover: { color: PALE } },
		{ tag: 'i', text: '', styles: { color: PALE } },
	] } };
	assert.equal( recolourPartReads( reads, ruling ), 2 );
	assert.deepEqual( reads.count[ 375 ][ 0 ].styles, { color: INK, 'border-top-color': PALE } );
	assert.equal( reads.count[ 375 ][ 1 ].styles.color, PALE );
} );

test( 'the page comparison sets the ruled rows aside as agreed', () => {
	const rows = [
		{ kind: 'words', what: 'colour', draft: PALE, clone: INK },
		{ kind: 'words', what: 'colour', draft: FAINT, clone: INK },
		{ kind: 'box', what: 'colour', draft: PALE, clone: INK },
		{ kind: 'field', what: 'hint', draft: `${ PALE } 1`, clone: `${ INK } 1` },
		{ kind: 'field', what: 'hint', draft: `${ PALE } 1`, clone: `${ INK } 0.5` },
	];
	const { rows: left, agreed } = splitRuled( rows, [ ENTRY ] );
	assert.deepEqual( agreed, [ rows[ 0 ], rows[ 3 ] ] );
	assert.deepEqual( left, [ rows[ 1 ], rows[ 2 ], rows[ 4 ] ] );
} );
