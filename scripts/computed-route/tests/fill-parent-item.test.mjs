// What a block paints on every block inside it as a flex item (lib/fill-parent-item.mjs): a row block whose stylesheet grows
// each child (`flex: 1 1 16rem`) grows a child the draft keeps at its content size, though the child alone paints flex-grow 0.
// Fill judges the child's unstated flex-grow 0 against the parent's paint, compares it with that paint, and writes the child
// sizing setting's content size where the parent grows it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { dimensionWrites } from '../lib/fill-dimensions.mjs';
import { childBlocks, parentItemPaint, itemGrowth, inheritsBelow, ITEM_PROPS, CONTENT_SIZE } from '../lib/fill-parent-item.mjs';

const db = openDb();
const THREE = [ 375, 768, 1440 ];
const FIVE = [ 375, 768, 1024, 1440, 1920 ];
const at = ( v ) => Object.fromEntries( THREE.map( ( w ) => [ w, { ...v } ] ) );
const INNER = '.sgs-container__inner';
const CHILD = `${ INNER } > p`;
// A row block's look: its content host and the fixture's child block (sgs/text), which the row grows.
const rowLook = ( grow = '1', extra = {} ) => ( {
	block: 'sgs/site-footer-row',
	elements: { '': at( { display: 'block', 'flex-grow': '0' } ), [ INNER ]: at( { display: 'flex', 'flex-grow': '1' } ), [ CHILD ]: at( { display: 'block', 'flex-grow': grow, 'flex-basis': '256px', opacity: '0.5' } ), ...extra.elements },
	pathClasses: { '': [ 'sgs-site-footer-row', 'wp-block-sgs-site-footer-row' ], [ INNER ]: [ 'sgs-container__inner' ], [ CHILD ]: [ 'wp-block-sgs-text', 'sgs-text-3e8c6965' ], ...extra.pathClasses },
	settings: {},
	discovered: {},
} );
const alone = ( grow = '0' ) => ( { elements: { '': at( { display: 'block', 'flex-grow': grow, 'flex-basis': 'auto', opacity: '1' } ) }, settings: {}, discovered: {} } );
const looks = ( row = rowLook(), text = alone(), box = alone() ) => ( b ) => ( { 'sgs/site-footer-row': row, 'sgs/text': text }[ b ] ?? box );

test( 'ITEM_PROPS are the flex-item longhands, from mdn-data', () => {
	assert.deepEqual( [ ...ITEM_PROPS ].sort(), [ 'flex-basis', 'flex-grow', 'flex-shrink' ] );
} );

test( 'childBlocks: the outermost element carrying another block\'s root class; the parent\'s own class and a child\'s inner parts are not children', () => {
	assert.deepEqual( childBlocks( rowLook(), 'sgs/site-footer-row' ), [ { path: CHILD, block: 'sgs/text' } ] );
	const nested = rowLook( '1', { elements: { [ `${ CHILD } > span` ]: at( {} ) }, pathClasses: { [ `${ CHILD } > span` ]: [ 'wp-block-sgs-icon' ] } } );
	assert.deepEqual( childBlocks( nested, 'sgs/site-footer-row' ).map( ( c ) => c.block ), [ 'sgs/text' ] );
	assert.deepEqual( childBlocks( { elements: { '': at( {} ), '.inner': at( {} ) }, pathClasses: { '': [ 'wp-block-sgs-x' ], '.inner': [ 'wp-block-sgs-x' ] } }, 'sgs/x' ), [], "the parent's own class is no child" );
} );

test( 'MUST FAIL without parentItemPaint: the parent paints flex-grow 1 on a child whose block alone paints 0', () => {
	for ( const w of THREE ) {
		assert.equal( parentItemPaint( looks(), 'sgs/site-footer-row', 'flex-grow', w ), '1' );
	}
	assert.equal( parentItemPaint( looks(), 'sgs/site-footer-row', 'flex-grow', 1920 ), '1', '1920 reads as 1440' );
	assert.equal( parentItemPaint( looks(), 'sgs/site-footer-row', 'flex-basis', 1440 ), '256px' );
} );

test( 'parentItemPaint claims nothing where the child paints the value itself, the evidence is missing or the children disagree (negative controls)', () => {
	assert.equal( parentItemPaint( looks( rowLook(), alone( '1' ) ), 'sgs/site-footer-row', 'flex-grow', 1440 ), undefined, 'the child block grows by itself' );
	assert.equal( parentItemPaint( looks( rowLook( '0' ) ), 'sgs/site-footer-row', 'flex-grow', 1440 ), undefined, 'the parent grows nothing' );
	assert.equal( parentItemPaint( looks( rowLook(), { elements: {} } ), 'sgs/site-footer-row', 'flex-grow', 1440 ), undefined, 'no look of the child alone' );
	assert.equal( parentItemPaint( looks(), 'sgs/site-footer-row', 'opacity', 1440 ), undefined, 'not a flex-item property, though the parent paints it otherwise' );
	assert.equal( parentItemPaint( looks(), null, 'flex-grow', 1440 ), undefined, 'no parent' );
	const two = rowLook( '1', { elements: { [ `${ INNER } > div` ]: at( { 'flex-grow': '2' } ) }, pathClasses: { [ `${ INNER } > div` ]: [ 'wp-block-sgs-box' ] } } );
	assert.equal( parentItemPaint( looks( two ), 'sgs/site-footer-row', 'flex-grow', 1440 ), undefined, 'two children painted differently' );
} );

// A row (flex) holding one container the draft keeps at its content size: flex-grow 0, flex-shrink 1, nothing declared.
function run( { row = rowLook(), shrink = '1', declared = true } = {} ) {
	const skeleton = [ { name: 'sgs/site-footer-row', draftRef: '.row', attributes: {}, innerBlocks: [ { name: 'sgs/container', draftRef: '.group', attributes: {} } ] } ];
	const tree = cleanTree( skeleton );
	addRefs( tree, 'fx' );
	const read = ( styles, layout ) => ( { styles: { opacity: '1', ...styles }, layoutDisplay: layout, pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 40 }, inFlow: true, words: 'A', href: null } );
	const widths = Object.fromEntries( FIVE.map( ( w ) => [ w, { '0:': read( { display: 'flex', 'flex-grow': '0' }, 'flex' ), '1:': read( { display: 'flex', 'flex-grow': '0', 'flex-shrink': shrink }, 'flex' ) } ] ) );
	const decl = declared ? Object.fromEntries( FIVE.map( ( w ) => [ w, { '0:': { display: 'flex' }, '1:': { display: 'flex' } } ] ) ) : {};
	const nodes = skeletonNodes( skeleton );
	const calFor = looks( row );
	const out = fillTree( { tree, nodes, reads: { widths, declared: decl, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
	const flat = [];
	const walkTree = ( list ) => list.forEach( ( n ) => {
		flat.push( n );
		walkTree( n.innerBlocks || [] );
	} );
	walkTree( tree );
	const refOf = ( n ) => n.attributes.className.split( ' ' ).find( ( c ) => c.startsWith( 'cr-ref-' ) );
	return { out, tree, flat, nodes, refOf, calFor, reads: { widths, declared: decl } };
}
const growRows = ( list, ref ) => list.filter( ( r ) => 'flex-grow' === r.property && r.node === ref && '' === ( r.slot ?? '' ) );

test( 'MUST FAIL without the parent paint in Fill: the child\'s unstated flex-grow 0 is a row, not settled as the block\'s own layout or as equal', () => {
	const r = run();
	const child = r.refOf( r.flat[ 1 ] );
	assert.deepEqual( growRows( r.out.settled, child ).map( ( s ) => s.reason ), [], 'not settled not-painted or equal' );
	const rows = growRows( r.out.unmapped, child );
	assert.equal( rows.length, 1 );
	assert.match( rows[ 0 ].reason, /^no-setting/ );
	// The dimension pass writes the content size at every tier.
	const dims = dimensionWrites( { nodes: r.nodes, flat: r.flat, refOf: r.refOf, reads: r.reads, db, unmapped: r.out.unmapped, calFor: r.calFor, scope: 'footer' } );
	assert.deepEqual( r.flat[ 1 ].attributes.sgsChildSizing, { mobile: CONTENT_SIZE, tablet: CONTENT_SIZE, desktop: CONTENT_SIZE } );
	assert.equal( growRows( dims.unmapped, child ).length, 0, 'the row is answered' );
	assert.ok( dims.writes.some( ( w ) => 'sgsChildSizing' === w.attr && 'flex-grow' === w.prop && 'dimension' === w.how ) );
} );

test( 'a parent that grows nothing leaves the child\'s flex-grow 0 settled as its own layout (negative control)', () => {
	const r = run( { row: rowLook( '0' ) } );
	const child = r.refOf( r.flat[ 1 ] );
	assert.equal( growRows( r.out.unmapped, child ).length, 0 );
	assert.ok( growRows( r.out.settled, child ).every( ( s ) => 'not-painted' === s.reason ) && growRows( r.out.settled, child ).length );
	assert.equal( r.flat[ 1 ].attributes.sgsChildSizing, undefined );
} );

// itemGrowth over one hand-made row.
function world( { parent = 'sgs/site-footer-row', block = 'sgs/container', slot = '', shrink = '1', held = undefined, row = { layoutDisplay: 'flex', styles: { display: 'flex', 'flex-direction': 'row' } } } = {} ) {
	const flat = [ { name: parent, attributes: {}, ref: 'p' }, { name: block, attributes: held ? { sgsChildSizing: held } : {}, ref: 'c' } ];
	const nodes = [ { index: 0, name: parent, parent: null, targets: [ { id: '0:', slot: '' } ] }, { index: 1, name: block, parent: 0, targets: [ { id: '1:', slot } ] } ];
	const reads = { widths: Object.fromEntries( THREE.map( ( w ) => [ w, { '0:': 'function' === typeof row ? row( w ) : row, '1:': { styles: { 'flex-grow': '0', 'flex-shrink': shrink } } } ] ) ) };
	return { flat, nodes, reads, refOf: ( n ) => n.ref };
}
const grow = ( w, o = {} ) => {
	const out = { writes: [], notes: [] };
	const res = itemGrowth( { row: { node: 'c', slot: o.slot ?? '', property: 'flex-grow', value: o.value ?? '0', reason: 'no-setting: x' }, nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db: o.db ?? db, calFor: o.calFor ?? looks(), out } );
	return { res, out };
};

test( 'itemGrowth writes the content size where the parent grows the item, and only there', () => {
	const w = world();
	const { res, out } = grow( w );
	assert.deepEqual( res, { answered: THREE } );
	assert.deepEqual( w.flat[ 1 ].attributes.sgsChildSizing, { mobile: 'fit', tablet: 'fit', desktop: 'fit' } );
	assert.match( out.writes[ 0 ].note, /sgs\/site-footer-row grows every child/ );
	// Only the tiers where the parent grows it.
	const narrow = rowLook();
	narrow.elements[ CHILD ][ 1440 ][ 'flex-grow' ] = '0';
	const w2 = world();
	assert.deepEqual( grow( w2, { calFor: looks( narrow ) } ).res, { answered: [ 375, 768 ] } );
	assert.deepEqual( w2.flat[ 1 ].attributes.sgsChildSizing, { mobile: 'fit', tablet: 'fit' } );
	// A tier the parent does not grow keeps what the node holds there.
	const w3 = world( { held: { desktop: 'fixed' } } );
	assert.deepEqual( grow( w3, { calFor: looks( narrow ) } ).res, { answered: [ 375, 768 ] } );
	assert.deepEqual( w3.flat[ 1 ].attributes.sgsChildSizing, { desktop: 'fixed', mobile: 'fit', tablet: 'fit' } );
} );

test( 'itemGrowth leaves the row: no parent growth, a part, an item the draft keeps from shrinking, a column or no flex parent; it raises over a held size or a block with no content size (negative controls)', () => {
	assert.equal( grow( world(), { calFor: looks( rowLook( '0' ) ) } ).res, null );
	assert.equal( grow( world( { slot: '.x' } ), { slot: '.x' } ).res, null );
	assert.equal( grow( world( { shrink: '0' } ) ).res, null, 'fixed sizing holds an item kept from shrinking' );
	assert.equal( grow( world( { row: { layoutDisplay: 'flex', styles: { display: 'flex', 'flex-direction': 'column' } } } ) ).res, null, 'in a column the growth is a height' );
	assert.equal( grow( world( { row: { layoutDisplay: 'block', styles: { display: 'block' } } } ) ).res, null, 'a parent laying out no flex items' );
	assert.equal( grow( world( { row: null } ) ).res, null, 'a parent the draft did not read' );
	assert.match( grow( world( { held: { desktop: 'fixed' } } ) ).res.raise, /already holds/ );
	assert.deepEqual( grow( world( { held: { desktop: 'fit' } } ) ).res, { answered: THREE }, 'a held content size is kept' );
	assert.match( grow( world( { block: 'sgs/site-footer-row' } ) ).res.raise, /no content-size child sizing/ );
	const fixedOnly = { prepare: () => ( { get: () => ( { attr_name: 'sgsChildSizing', enum_values: '["fixed"]' } ) } ) };
	assert.match( grow( world(), { db: fixedOnly } ).res.raise, /no content-size child sizing/, 'a child sizing with no content size' );
} );

test( 'inheritsBelow: the widths a blank tier would take a written value at, from the nearest written tier above', () => {
	assert.deepEqual( inheritsBelow( { desktop: 'fill', tablet: 'fill' }, 'fill' ), [ 375 ] );
	assert.deepEqual( inheritsBelow( { desktop: 'fill' }, 'fill' ), [ 768, 375 ] );
	assert.deepEqual( inheritsBelow( { desktop: 'fill', tablet: 'fit' }, 'fill' ), [], 'a tier holding its own value stops the inheritance' );
	assert.deepEqual( inheritsBelow( { desktop: 'fill', tablet: '', mobile: 'inherit' }, 'fill' ), [ 768, 375 ], "'' and inherit take the tier above" );
	assert.deepEqual( inheritsBelow( { tablet: 'fill' }, 'fill' ), [ 375 ], 'a blank desktop takes nothing' );
	assert.deepEqual( inheritsBelow( { desktop: 'fit', tablet: 'fill' }, 'fit' ), [] );
} );

test( 'MUST FAIL: itemGrowth refuses a content size that a blank lower tier would inherit where the draft stacks the items', () => {
	// The footer row is a flex row at 768 and 1440 and a column at 375: the content size written at 768 would reach 375,
	// where it would stop the item stretching across the column.
	const stacked = world( { row: ( w ) => ( 375 === w ? { layoutDisplay: 'flex', styles: { display: 'flex', 'flex-direction': 'column' } } : { layoutDisplay: 'flex', styles: { display: 'flex', 'flex-direction': 'row' } } ) } );
	const res = grow( stacked ).res;
	assert.match( res.raise ?? '', /would reach 375/ );
	assert.equal( stacked.flat[ 1 ].attributes.sgsChildSizing, undefined, 'nothing is written' );
	// A row at 375 where the draft grows the item: the inherited content size would stop the growth.
	const grows = world();
	assert.match( grow( grows, { value: '{"375":"1","768":"0","1440":"0"}' } ).res.raise ?? '', /would reach 375/ );
	// Negative control: where the parent grows nothing at 375 and the draft keeps the item at its content size in a row there,
	// the inherited content size is what the draft shows.
	const narrow = rowLook();
	narrow.elements[ CHILD ][ 375 ][ 'flex-grow' ] = '0';
	const kept = world();
	assert.deepEqual( grow( kept, { calFor: looks( narrow ) } ).res, { answered: [ 768, 1440 ] } );
	assert.deepEqual( kept.flat[ 1 ].attributes.sgsChildSizing, { tablet: 'fit', desktop: 'fit' } );
} );
