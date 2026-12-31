// A form field's line height left to its font (`normal`) climbs to the block
// above (lib/fill-ancestor.mjs::partWideWrites): the host writes the word once, never the pixels. Real case: a form's one-line
// boxes stood on the theme's 1.5 line, 50.5px for the draft's 49px. Run against the real framework DB and resolver, with
// synthetic calibrations. Run: node tools/run-tests.mjs tests/fill-ancestor-natural-line.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { leavesLine } from '../lib/fill-ancestor.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const INPUT = '.sgs-form-field__input';
const HOMES = [ 2, 3, 4 ].map( ( n ) => `.sgs-form__inner > .sgs-form-field:nth-of-type(${ n }) > ${ INPUT }` );
const paint = ( styles ) => Object.fromEntries( THREE.map( ( w ) => [ w, { display: 'block', ...styles } ] ) );
const at = ( slots, property ) => ( { slot: slots[ 0 ], slots, property, state: null, forms: [ 'hex', 'slug', 'px' ], transform: null, reachedAt: THREE, effects: [], variants: [ 0 ] } );
const BLACK = 'rgb(0, 0, 0)';
const INK = 'rgb(30, 42, 60)';
// The host's default paints 21px (1.5 of its own 14px), the very pixels a natural line reads at the draft's 15px.
const HOST = {
	block: 'sgs/form',
	elements: { '': paint( {} ), ...Object.fromEntries( HOMES.map( ( h ) => [ h, paint( { 'line-height': '21px', color: BLACK, 'font-size': '14px' } ) ] ) ) },
	settings: { fieldLineHeight: at( HOMES, 'line-height' ), fieldTextColour: at( HOMES, 'color' ) },
	discovered: {},
};
// The label's colour is calibrated at the label alone, as the real field block is: a control's read is still offered to it and
// then refused as another part's (lib/fill-part-pairing.mjs::unpairedPart).
const LABEL = '.sgs-form-field__label';
const FIELD = {
	block: 'sgs/form-field-text',
	elements: { '': paint( {} ), [ LABEL ]: paint( { 'line-height': '18px', color: 'rgb(90, 90, 90)', 'font-size': '12px' } ), [ INPUT ]: paint( { 'line-height': '22.5px', color: BLACK, 'font-size': '15px' } ) },
	settings: { labelColour: { ...at( [ LABEL ], 'color' ), forms: [ 'hex', 'slug' ], reaches: [ LABEL ] } },
	discovered: {},
};
const snap = ( line ) => ( { styles: { display: 'block', 'line-height': line, 'font-size': '15px', color: INK }, pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 49 }, inFlow: true, words: '', href: null, normalLineHeight: 'normal' === line ? 21 : null } );

// A control whose line height was not read at any width (a message box stating none of its own).
const unread = () => {
	const s = snap( 'normal' );
	delete s.styles[ 'line-height' ];
	return s;
};

// The label's line height, calibrated at the label alone: with it a control's line is refused as another part's.
const LABEL_LINE = { ...at( [ LABEL ], 'line-height' ), reaches: [ LABEL ] };

function run( lines, { partWide, labelLine } = {} ) {
	const field = labelLine ? { ...FIELD, settings: { ...FIELD.settings, labelLineHeight: LABEL_LINE } } : FIELD;
	const skeleton = [ { name: 'sgs/form', draftRef: 'form', attributes: {}, innerBlocks: lines.map( ( l, i ) => ( { name: 'sgs/form-field-text', draftRef: `field${ i }`, attributes: {}, innerBlocks: [], draftSlots: { [ INPUT ]: `input${ i }` } } ) ) } ];
	const nodes = skeletonNodes( skeleton );
	const tree = cleanTree( skeleton );
	addRefs( tree, 'fm' );
	const widths = Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, { '0:': snap( 'normal' ), ...Object.fromEntries( lines.flatMap( ( l, i ) => [ [ `${ i + 1 }:`, snap( l ?? 'normal' ) ], [ `${ i + 1 }:${ INPUT }`, null === l ? unread() : snap( l ) ] ] ) ) } ] ) );
	const reads = { widths, declared: Object.fromEntries( Object.keys( widths ).map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor: ( b ) => ( 'sgs/form' === b ? HOST : field ), ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1', partWide } );
	return { tree, out };
}
const rows = ( out, prop ) => out.unmapped.filter( ( u ) => 'sgs/form-field-text' === u.block && prop === u.property && INPUT === u.slot );

test( 'MUST FAIL: fields leaving their line to the font write the word once on the form, though its default paints the same pixels', () => {
	const { tree, out } = run( [ 'normal', 'normal', 'normal' ] );
	assert.equal( tree[ 0 ].attributes.fieldLineHeightUnit, 'normal', JSON.stringify( rows( out, 'line-height' )[ 0 ] ) );
	assert.equal( tree[ 0 ].attributes.fieldLineHeight, undefined, 'no pixel count' );
	assert.deepEqual( rows( out, 'line-height' ), [] );
} );

test( 'MUST FAIL: a normal line only the label setting would take reaches the hop and is written on the form', () => {
	const { tree, out } = run( [ 'normal', 'normal' ], { labelLine: true } );
	assert.equal( tree[ 0 ].attributes.fieldLineHeightUnit, 'normal', JSON.stringify( rows( out, 'line-height' )[ 0 ] ) );
	assert.deepEqual( rows( out, 'line-height' ), [] );
	assert.ok( ! tree[ 0 ].innerBlocks[ 0 ].attributes.labelLineHeightUnit, 'never on the label' );
} );

test( 'negative control: a colour only the label setting would take keeps its row on the field', () => {
	const { tree, out } = run( [ 'normal', 'normal' ] );
	assert.equal( tree[ 0 ].attributes.fieldTextColour, undefined );
	assert.equal( rows( out, 'color' ).length, 2 );
} );

test( 'MUST FAIL: a field stating its own line keeps the form from writing the word', () => {
	const { tree, out } = run( [ 'normal', 'normal', '30px' ] );
	assert.equal( tree[ 0 ].attributes.fieldLineHeightUnit, undefined );
	assert.equal( rows( out, 'line-height' ).length, 3 );
} );

test( 'negative control: with the hop removed every field keeps its row', () => {
	const { tree, out } = run( [ 'normal', 'normal' ], { partWide: { hop: () => null } } );
	assert.equal( tree[ 0 ].attributes.fieldLineHeightUnit, undefined );
	assert.equal( rows( out, 'line-height' ).length, 2 );
} );

test( 'MUST FAIL: a field whose line was never read keeps the form from writing the word', () => {
	const { tree, out } = run( [ 'normal', 'normal', null ] );
	assert.equal( tree[ 0 ].attributes.fieldLineHeightUnit, undefined );
	assert.equal( rows( out, 'line-height' ).length, 2 );
} );

test( 'a field whose line was never read counts only where it holds a line of its own on that part', () => {
	const m = { rec: { index: 5 }, target: { slot: INPUT } };
	const holding = ( slot ) => ( { out: { writes: [ { index: 5, slot, prop: 'line-height' } ] } } );
	assert.equal( leavesLine( { out: { writes: [] } }, m, {} ), false );
	assert.equal( leavesLine( holding( INPUT ), m, {} ), true );
	assert.equal( leavesLine( holding( LABEL ), m, {} ), false );
} );
