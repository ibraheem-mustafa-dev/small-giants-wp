// A width the draft declares fit-content or max-content on an inline-level box is written as the box's content size, whatever
// display Fill measured (lib/fill-inline-box.mjs::inlineBox, lib/fill-dimensions.mjs::dimensionWrites). Indus's mega-menu
// "Own Brands" pill is declared `display: inline-block; width: fit-content` inside a flex column, so its computed display is
// `block` and the display row carries `block`: the clone kept the block's full width (248px where the draft's pill is 96.8px).
// Real inputs: the pill from the Indus build record (intake/inventories/brands-mega-menu.json, element 103: style, displayAt
// block, box 96.8 x 28.6 at 375, 768 and 1440), and Eye Care's marquee track (page-home inventory, element 125: `display: flex;
// width: max-content`), which is no inline box and stays untouched. Harness as tests/fill-inline-box.test.mjs: the real
// framework database, a stub resolver with no fit-content width setting (sgs/label offers the child sizing `fit`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { dimensionWrites } from '../lib/fill-dimensions.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const W = [ 375, 768, 1440 ];
const gapFor = ( { prop } ) => ( { status: 'gap', gap: 'no-setting', detail: `no ${ prop } setting` } );
const paint = ( display ) => ( { elements: { '': Object.fromEntries( W.map( ( w ) => [ w, { display } ] ) ) } } );
// node 0 the parent column (a flex column), node 1 the box; `box` the rect per width, `declared` the draft's declarations per width.
function world( { block = 'sgs/label', declared, box = { x: 985, y: 202.1, w: 96.8, h: 28.6 }, at: measured = W } ) {
	const flat = [ { name: 'sgs/container', attributes: {}, ref: 'p' }, { name: block, attributes: {}, ref: 'h' } ];
	const nodes = flat.map( ( n, index ) => ( { index, name: n.name, parent: index ? 0 : null, node: n, children: index ? [] : [ 1 ], targets: [ { id: `${ index }:`, index, slot: '', finder: 'x' } ] } ) );
	const at = ( w ) => ( 'function' === typeof declared ? declared( w ) : declared );
	const widths = Object.fromEntries( measured.map( ( w ) => [ w, { '0:': { rect: { x: 0, y: 0, w: 300, h: 400 }, tag: 'div', styles: {} }, '1:': { rect: box, tag: 'span', styles: { display: 'block' } } } ] ) );
	return { flat, nodes, reads: { widths, declared: Object.fromEntries( measured.map( ( w ) => [ w, { '0:': {}, '1:': at( w ) } ] ) ) }, refOf: ( n ) => n.ref };
}
const rowOf = ( value, block = 'sgs/label' ) => ( { node: 'h', block, slot: '', property: 'display', value, reason: `no-setting: no layout setting holds display:${ value } on ${ block } ""` } );
const run = ( w, rows, o = {} ) => dimensionWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db, unmapped: rows, calFor: () => paint( o.paint ?? 'block' ), scope: 'home', resolver: o.resolver ?? gapFor, date: '2026-12-12' } );

// Indus: the declared style of the pill, as the build record holds it.
const PILL = { display: 'inline-block', width: 'fit-content', 'margin-bottom': '12px', 'padding-top': '5px' };

for ( const keyword of [ 'fit-content', 'max-content' ] ) {
	test( `MUST FAIL: a box declared inline-block with width ${ keyword } is sized to its content through the child sizing, whatever display was read`, () => {
		const w = world( { declared: { display: 'inline-block', width: keyword } } );
		const r = run( w, [ rowOf( 'block' ) ] );
		assert.deepEqual( w.flat[ 1 ].attributes.sgsChildSizing, { desktop: 'fit' } );
		assert.deepEqual( r.unmapped, [], 'the display row settles' );
		assert.ok( r.writes.every( ( x ) => 'dimension' === x.how ) );
	} );
}

test( 'real input (Indus): the Own Brands pill declared inline-block, width fit-content, read block at 375, 768 and 1440, takes the content size', () => {
	const w = world( { declared: PILL } );
	const r = run( w, [ rowOf( 'block' ) ] );
	assert.deepEqual( w.flat[ 1 ].attributes.sgsChildSizing, { desktop: 'fit' } );
	assert.deepEqual( r.unmapped, [] );
	assert.ok( r.notes.some( ( n ) => /declared inline-level, width fit-content/.test( n ) && /sgsChildSizing/.test( n ) ), r.notes.join( '|' ) );
} );

test( 'a width setting that prints the declared keyword is asked for that keyword, and the child sizing is then not written', () => {
	const asked = [];
	const resolver = ( { prop, draft } ) => {
		asked.push( [ prop, ...Object.values( draft ) ] );
		return { status: 'written', writes: [ { attr: 'customWidth', value: { desktop: draft[ 1440 ] }, merge: 'deep' } ], included: draft };
	};
	const w = world( { block: 'sgs/heading', declared: { display: 'inline-block', width: 'max-content' } } );
	run( w, [ rowOf( 'block', 'sgs/heading' ) ], { resolver } );
	assert.ok( asked.some( ( a ) => 'width' === a[ 0 ] && a.slice( 1 ).every( ( v ) => 'max-content' === v ) ), JSON.stringify( asked ) );
	assert.deepEqual( w.flat[ 1 ].attributes.customWidth, { desktop: 'max-content' } );
	assert.equal( w.flat[ 1 ].attributes.sgsChildSizing, undefined );
} );

test( 'only the widths where the draft declares the pair take the content size: a pair declared at 375 alone is written on the mobile tier', () => {
	const w = world( { declared: ( width ) => ( 375 === width ? PILL : { display: 'block', width: '97px' } ) } );
	run( w, [ rowOf( 'block' ) ] );
	assert.deepEqual( w.flat[ 1 ].attributes.sgsChildSizing, { mobile: 'fit' } );
} );

test( 'a pair declared at desktop alone is raised, not written: a blank lower tier would inherit the content size', () => {
	const w = world( { declared: ( width ) => ( 1440 === width ? PILL : { display: 'block', width: '97px' } ) } );
	const r = run( w, [ rowOf( 'block' ) ] );
	assert.equal( w.flat[ 1 ].attributes.sgsChildSizing, undefined );
	assert.match( r.unmapped[ 0 ].reason, /dimension: inline-box: .*lower sgsChildSizing tier cannot return/ );
} );

test( 'control (Eye Care marquee track): a flex box declared width max-content is no inline box and its display row is left as it was', () => {
	const w = world( { declared: { display: 'flex', width: 'max-content' }, block: 'sgs/brand-strip' } );
	const r = run( w, [ rowOf( 'flex', 'sgs/brand-strip' ) ], { paint: 'block' } );
	assert.equal( w.flat[ 1 ].attributes.sgsChildSizing, undefined );
	assert.equal( r.unmapped.length, 1 );
	assert.equal( r.unmapped[ 0 ].reason, rowOf( 'flex', 'sgs/brand-strip' ).reason, 'the row carries no dimension note' );
} );

test( 'control: a block-level box with no content-size width declared is left at the block\'s own width', () => {
	const w = world( { declared: { display: 'block' } } );
	run( w, [ rowOf( 'block' ) ] );
	assert.equal( w.flat[ 1 ].attributes.sgsChildSizing, undefined );
} );

test( 'control: a box declared inline-block with a length width is not given the content-size child sizing', () => {
	const w = world( { declared: { display: 'inline-block', width: '97px' } } );
	run( w, [ rowOf( 'block' ) ] );
	assert.equal( w.flat[ 1 ].attributes.sgsChildSizing, undefined );
} );

test( 'control: a box declared a keyword with no inline display is not an inline box', () => {
	const w = world( { declared: { display: 'block', width: 'fit-content' } } );
	run( w, [ rowOf( 'block' ) ] );
	assert.equal( w.flat[ 1 ].attributes.sgsChildSizing, undefined );
} );

test( 'control: the existing inline-block display row (a heading read inline-block, no width declared) still takes width fit-content', () => {
	const asked = [];
	const resolver = ( { prop, draft } ) => {
		asked.push( prop );
		return { status: 'written', writes: [ { attr: 'customWidth', value: { desktop: draft[ 1440 ] }, merge: 'deep' } ], included: draft };
	};
	const w = world( { block: 'sgs/heading', declared: { display: 'inline-block' }, box: { x: 570, y: 20, w: 298, h: 60 } } );
	run( w, [ rowOf( 'inline-block', 'sgs/heading' ) ], { resolver } );
	assert.ok( asked.includes( 'width' ) );
	assert.deepEqual( w.flat[ 1 ].attributes.customWidth, { desktop: 'fit-content' } );
} );

// Real input (Mama's home trust bar, cr-ref-home-30): its display row is a per-width map, inline-flex at 375 and 768 and grid at 1440,
// and the draft declares no width keyword. It is unmapped (no setting holds the display) and stays so: the content-size child sizing
// ({ tablet: fit }) would shrink the live marquee at 768 and below.
test( 'control (Mama\'s trust bar, cr-ref-home-30): a per-width display map with no declared width keyword writes nothing and the row stays unmapped', () => {
	const map = '{"375":"inline-flex","768":"inline-flex","1440":"grid"}';
	const w = world( { block: 'sgs/trust-bar', declared: ( width ) => ( { display: 1440 === width ? 'grid' : 'inline-flex' } ) } );
	const row = { ...rowOf( map, 'sgs/trust-bar' ), reason: 'no-setting: no layout setting holds display:inline-flex on sgs/trust-bar ""' };
	const r = run( w, [ row ], { paint: 'grid' } );
	assert.equal( w.flat[ 1 ].attributes.sgsChildSizing, undefined );
	assert.deepEqual( r.writes, [] );
	assert.deepEqual( r.unmapped, [ row ] );
	assert.deepEqual( r.notes, [] );
} );

// The real run (Indus mega-brands, fill report 2026-12-12T20-05-27): the pill's display row is settled "equal" (the label's own
// display is block and the draft box reads block), so no display row reaches the dimension pass; the one row left is the width
// the draft declared (`{"1440":"fit-content"}`), refused as the box's used size. The mega panel is drawn at 1440 alone.
const usedWidth = ( declares, block = 'sgs/label' ) => ( { node: 'h', block, slot: '', property: 'width', value: '96.7969px', state: null, reason: `used-value: width is the box's used size, not a declared value (the draft declares ${ JSON.stringify( declares ) })` } );
const usedAtDesktop = usedWidth( { 1440: 'fit-content' } );

test( 'real row (Indus mega-brands-5): the used-value width row of a declared inline-block fit-content pill, its display row settled equal, takes the content size and is answered', () => {
	const w = world( { declared: PILL, at: [ 1440 ] } );
	const r = run( w, [ usedAtDesktop ] );
	assert.deepEqual( w.flat[ 1 ].attributes.sgsChildSizing, { desktop: 'fit' } );
	assert.deepEqual( r.unmapped, [], 'the width row settles' );
	assert.equal( r.answered.length, 1 );
	assert.ok( r.writes.length > 0 && r.writes.every( ( x ) => 'dimension' === x.how ), JSON.stringify( r.writes ) );
} );

for ( const keyword of [ 'fit-content', 'max-content' ] ) {
	test( `the used-value width row of a box drawn at all three widths and declared inline-block with width ${ keyword } takes the content size on every tier`, () => {
		const w = world( { declared: { display: 'inline-block', width: keyword } } );
		run( w, [ usedWidth( { 375: keyword, 768: keyword, 1440: keyword } ) ] );
		assert.deepEqual( w.flat[ 1 ].attributes.sgsChildSizing, { desktop: 'fit' } );
	} );
}

test( 'the settled-row case writes once when the display row is open as well (both rows of the box read one answer)', () => {
	const w = world( { declared: PILL, at: [ 1440 ] } );
	const r = run( w, [ rowOf( 'block' ), usedAtDesktop ] );
	assert.deepEqual( w.flat[ 1 ].attributes.sgsChildSizing, { desktop: 'fit' } );
	assert.deepEqual( r.unmapped, [] );
	assert.equal( r.answered.length, 2 );
	assert.equal( r.writes.filter( ( x ) => 'sgsChildSizing' === x.attr ).length, 1, JSON.stringify( r.writes ) );
} );

test( 'a pill drawn full width at 768 while declared inline-block fit-content at 1440 alone is still raised, with the width row', () => {
	const w = world( { declared: ( width ) => ( 1440 === width ? PILL : { display: 'block', width: '97px' } ) } );
	const r = run( w, [ usedAtDesktop ] );
	assert.equal( w.flat[ 1 ].attributes.sgsChildSizing, undefined );
	assert.match( r.unmapped[ 0 ].reason, /dimension: inline-box: .*lower sgsChildSizing tier cannot return/ );
} );

test( 'control: a used-value width row of a box declared inline-block with a length width is left unmapped', () => {
	const w = world( { declared: { display: 'inline-block', width: '97px' }, at: [ 1440 ] } );
	const row = usedWidth( { 1440: '97px' } );
	const r = run( w, [ row ] );
	assert.equal( w.flat[ 1 ].attributes.sgsChildSizing, undefined );
	assert.deepEqual( r.unmapped.map( ( x ) => x.property ), [ 'width' ] );
} );

test( 'control: a used-value width row of a block-level box declared width fit-content is not an inline box', () => {
	const w = world( { declared: { display: 'block', width: 'fit-content' }, at: [ 1440 ] } );
	run( w, [ usedAtDesktop ] );
	assert.equal( w.flat[ 1 ].attributes.sgsChildSizing, undefined );
} );

test( 'control (Eye Care marquee track): a used-value width row of a flex box declared width max-content is left as it was', () => {
	const w = world( { declared: { display: 'flex', width: 'max-content' }, block: 'sgs/brand-strip', at: [ 1440 ] } );
	const row = usedWidth( { 1440: 'max-content' }, 'sgs/brand-strip' );
	const r = run( w, [ row ], { paint: 'block' } );
	assert.equal( w.flat[ 1 ].attributes.sgsChildSizing, undefined );
	assert.deepEqual( r.writes, [] );
	assert.equal( r.unmapped.length, 1 );
	assert.equal( r.unmapped[ 0 ].reason, row.reason );
} );

test( 'control (Mama\'s trust bar): a used-value width row with no declared keyword writes nothing', () => {
	const w = world( { block: 'sgs/trust-bar', declared: { display: 'inline-flex' }, at: [ 1440 ] } );
	const row = usedWidth( {}, 'sgs/trust-bar' );
	const r = run( w, [ row ], { paint: 'grid' } );
	assert.equal( w.flat[ 1 ].attributes.sgsChildSizing, undefined );
	assert.deepEqual( r.writes, [] );
} );
