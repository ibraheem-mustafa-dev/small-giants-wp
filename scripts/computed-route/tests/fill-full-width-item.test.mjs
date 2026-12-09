// A block root the draft declares `width: 100%` where the clone's parent block lays its children out in a flex row
// (lib/fill-parent-item.mjs::fullWidthItem): a flex item sizes to its content, so the clone's trust bar shrank to 1325px
// and centred in a 1440px header row; the child sizing setting fills the row instead.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { dimensionWrites } from '../lib/fill-dimensions.mjs';
import { fullWidthItem, parentRowsChildren, FILL_SIZE } from '../lib/fill-parent-item.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const at = ( v ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...v } ] ) );
const INNER = '.sgs-container__inner';
const CHILD = `${ INNER } > p`;
// A header row's look: its content band is a flex row holding the fixture's child block.
const rowLook = ( band = { display: 'flex', 'flex-direction': 'row' } ) => ( {
	block: 'sgs/site-header-row',
	elements: { '': at( { display: 'block' } ), [ INNER ]: at( band ), [ CHILD ]: at( { display: 'block' } ) },
	pathClasses: { '': [ 'wp-block-sgs-site-header-row' ], [ INNER ]: [ 'sgs-container__inner' ], [ CHILD ]: [ 'wp-block-sgs-text' ] },
} );
const looks = ( row = rowLook() ) => ( b ) => ( 'sgs/site-header-row' === b ? row : { elements: {} } );

const ROW = { node: 'cr-ref-x-2', slot: '', property: 'width', value: '{"375":"1440px","768":"768px","1440":"1440px"}', reason: 'used-value: width is the box\'s used size, not a declared value (the draft declares {"375":"max-content","768":"100%","1440":"100%"})' };

function setup( { declared = { 375: 'max-content', 768: '100%', 1440: '100%' }, parentAttrs = {}, childAttrs = {}, block = 'sgs/trust-bar' } = {} ) {
	const flat = [ { name: 'sgs/site-header-row', attributes: { className: 'cr-ref-x-1', ...parentAttrs } }, { name: block, attributes: { className: 'cr-ref-x-2', ...childAttrs } } ];
	const nodes = [ { index: 0, name: 'sgs/site-header-row', parent: null, targets: [ { id: '0:', slot: '' } ] }, { index: 1, name: block, parent: 0, targets: [ { id: '1:', slot: '' } ] } ];
	const reads = { widths: {}, declared: Object.fromEntries( Object.entries( declared ).map( ( [ w, v ] ) => [ w, { '1:': { width: v } } ] ) ) };
	return { flat, nodes, reads, refOf: ( n ) => n.attributes.className, db, out: { writes: [], unmapped: [], answered: [], notes: [], ledger: [] } };
}

test( 'MUST FAIL without fullWidthItem: a 100% wide bar in a flex row fills the row at the widths it declares 100%', () => {
	const s = setup();
	const res = fullWidthItem( { row: ROW, ...s, calFor: looks() } );
	assert.deepEqual( res, { answered: [ 768, 1440 ] } );
	assert.deepEqual( s.flat[ 1 ].attributes.sgsChildSizing, { tablet: FILL_SIZE, desktop: FILL_SIZE } );
	assert.match( s.out.writes[ 0 ].note, /declares width 100% at 768, 1440/ );
} );

test( 'MUST FAIL: the dimension pass sends a used-value width row to the full-width rule', () => {
	const s = setup();
	const res = dimensionWrites( { nodes: s.nodes, flat: s.flat, refOf: s.refOf, reads: s.reads, db, unmapped: [ ROW ], calFor: looks() } );
	assert.equal( res.answered.length, 1, JSON.stringify( res.unmapped ) );
	assert.equal( s.flat[ 1 ].attributes.sgsChildSizing?.desktop, FILL_SIZE );
} );

test( 'negative controls: a column parent, a block-flow parent, a parent written as a column, no 100% width, a state row and a held sizing', () => {
	assert.equal( fullWidthItem( { row: ROW, ...setup(), calFor: looks( rowLook( { display: 'flex', 'flex-direction': 'column' } ) ) } ), null, 'a column stretches its items already' );
	assert.equal( fullWidthItem( { row: ROW, ...setup(), calFor: looks( rowLook( { display: 'block' } ) ) } ), null, 'a block-flow box fills by itself' );
	assert.equal( fullWidthItem( { row: ROW, ...setup( { parentAttrs: { flexDirection: { desktop: 'column' } } } ), calFor: looks() } ), null, 'the parent node writes a column' );
	assert.equal( fullWidthItem( { row: ROW, ...setup( { declared: { 768: '50%', 1440: '1200px' } } ), calFor: looks() } ), null, 'only a full 100% width spans the row' );
	assert.equal( fullWidthItem( { row: ROW, ...setup(), calFor: () => ( { elements: {} } ) } ), null, 'a parent look with no child block says nothing' );
	const held = setup( { childAttrs: { sgsChildSizing: { desktop: 'fit' } } } );
	assert.match( fullWidthItem( { row: ROW, ...held, calFor: looks() } ).raise, /already holds/ );
	const s = setup();
	const res = dimensionWrites( { nodes: s.nodes, flat: s.flat, refOf: s.refOf, reads: s.reads, db, unmapped: [ { ...ROW, state: 'hover' } ], calFor: looks() } );
	assert.equal( res.answered.length, 0, 'a state row is not this rule' );
	assert.equal( parentRowsChildren( looks(), { name: 'sgs/site-header-row', attributes: {} }, 1920 ), true, '1920 reads as 1440' );
} );
