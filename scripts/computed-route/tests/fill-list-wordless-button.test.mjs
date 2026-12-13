// R218: a wordless dot button keeps its label for screen readers only. Mama's home gift carousel's dots are four `<button
// aria-label="{{ d.label }}">` with no words (sc-for giftDots, "Go to gift 1" to "Go to gift 4"), 12px dots. The skeleton makes them an
// sgs/multi-button of four sgs/button blocks; Fill's list pass (lib/fill-list-content.mjs::listContentWrites) reads each item's
// aria-label hole as an item field and writes it into the child button's `label`, the visible text, so each 12px dot became an 85px-tall
// pill of squeezed words. The draft's aria-label is the button's accessible name (`ariaLabel`), never its visible words.
// Inputs: Mama's saved fact record and skeleton inventory for the home page, trimmed to the dots' elements (tests/fixtures/fix-R218/).
// Run: node tools/run-tests.mjs tests/fix-R218.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.mjs';
import { blockSchema } from '../lib/resolve.mjs';
import { listContentWrites, listDecisions, listTarget } from '../lib/fill-list-content.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const read = ( f ) => JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'fix-R218', f ), 'utf8' ) );
const facts = read( 'facts.json' );
const inventory = read( 'inventory.json' );
const db = openDb();

const run = ( { facts: f = facts, inv = inventory } = {} ) => {
	const kids = [ 0, 1, 2, 3 ].map( () => ( { name: 'sgs/button', attributes: { label: '' }, innerBlocks: [] } ) );
	const host = { name: 'sgs/multi-button', attributes: { className: 'cr-ref-home-106' }, innerBlocks: kids };
	const flat = [ host, ...kids ];
	const nodes = [ { index: 0, name: 'sgs/multi-button', targets: [ { id: '0:', slot: '', finder: { tpl: 'Root/146#0' } } ] } ];
	const r = listContentWrites( { nodes, flat, refOf: ( n ) => n.attributes?.className ?? 'kid', facts: f, inventory: inv, idxFor: () => null, db, schemaOf: blockSchema, media: {}, pages: null, rootComponent: 'Home' } );
	return { r, kids };
};

test( 'MUST FAIL: a wordless dot keeps the draft\'s aria-label ("Go to gift N") out of its visible label', () => {
	const { r, kids } = run();
	assert.deepEqual( kids.map( ( k ) => k.attributes.label ), [ '', '', '', '' ], `no visible words on a wordless dot (the writes: ${ JSON.stringify( r.writes.map( ( w ) => [ w.attr, w.after ] ) ) })` );
	assert.equal( r.writes.some( ( w ) => 'label' === w.attr ), false, 'no write of the visible label' );
	// The accessible name (`ariaLabel`) is written by lib/fill-link-attrs.mjs in the same Fill run (fill-report: "(content) ariaLabel = Go to gift 1").
} );

test( 'control: the same loop with words printed inside each button keeps those words as the visible label', () => {
	const f = structuredClone( facts );
	// The draft's buttons print the field as words (a text hole) instead of naming themselves by aria-label.
	f.elements[ 'Home/148' ].template.holes = [ { id: 'text#0', where: 'text', expr: 'd.label', path: 'd.label' } ];
	f.elements[ 'Home/148' ].template.attrs = { onClick: '{{ d.go }}' };
	const inv = structuredClone( inventory );
	inv.elements.filter( ( e ) => e.key.startsWith( 'Root/148#' ) ).forEach( ( e, i ) => { e.words = `Go to gift ${ i + 1 }`; e.allText = e.words; e.attrs = {}; } );
	const { kids } = run( { facts: f, inv } );
	assert.deepEqual( kids.map( ( k ) => k.attributes.label ), [ 1, 2, 3, 4 ].map( ( n ) => `Go to gift ${ n }` ) );
} );

// ---- widened: the rule is the child block's, and a field that is words stays words ----
test( 'the real target: the multi-button\'s child button has an accessible-name setting, so the target is named', () => {
	const t = listTarget( db, 'sgs/multi-button', blockSchema );
	assert.equal( t?.kind, 'children' );
	assert.equal( t?.named, true );
} );

const fieldsOf = ( nameOnly ) => [ { name: 'label', image: false, text: ! nameOnly, ...( nameOnly ? { nameOnly: true } : {} ) } ];
const decide = ( target, nameOnly ) => listDecisions( {
	block: 'sgs/multi-button', target, node: { innerBlocks: [] },
	list: { items: [ { label: 'Go to gift 1' }, { label: 'Go to gift 2' } ], fields: fieldsOf( nameOnly ), source: 'test' },
} );
const TARGET = { kind: 'children', child: 'sgs/button', keys: [ { key: 'label', type: 'string', role: 'text-content', html: false } ] };

test( 'a name-only field of a child block with an accessible-name setting writes no visible label and says why', () => {
	const r = decide( { ...TARGET, named: true }, true );
	assert.deepEqual( r.children ?? [], [] );
	assert.equal( JSON.stringify( r ).includes( 'Go to gift' ), false, 'the name is nowhere in the written children' );
	assert.ok( r.notes.some( ( n ) => /accessible name/.test( n ) ) );
} );

test( 'control: the same field on a child block with no accessible-name setting is still the item\'s label', () => {
	const r = decide( TARGET, true );
	assert.equal( JSON.stringify( r.children ).includes( 'Go to gift 1' ), true );
} );

test( 'control: a field the draft prints as words is the label on a named child block', () => {
	const r = decide( { ...TARGET, named: true }, false );
	assert.equal( JSON.stringify( r.children ).includes( 'Go to gift 1' ), true );
} );
