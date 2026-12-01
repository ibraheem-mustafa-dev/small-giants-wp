// One line of text a draft centres in a fixed box with flex or grid (lib/fill-centred-line.mjs, called from
// lib/fill-dimensions.mjs::dimensionWrites). Real case: the 2026-11-28 Mama's Munches gifts page, "How gifting works": each step
// number is one element, a 52px disc (2px border, no padding) laid out `display:flex; align-items:center;
// justify-content:center`, holding the digit. sgs/text has no layout setting, so the three rows stayed no-setting and the
// clone drew the digit at the disc's top left. The rule writes the block's own settings instead: textAlign centre, a line
// height equal to the box's content height (52 - 2 - 2 = 48px) and the box's width. The resolver is stood in for by a fixture
// that records what it is asked; the setting record check is in the commit message.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dimensionWrites } from '../lib/fill-dimensions.mjs';
import { centredLineBox } from '../lib/fill-centred-line.mjs';

const W = [ 375, 768, 1440 ];
const ATTR = { 'text-align': 'textAlign', 'line-height': 'lineHeight', width: 'customWidth', 'margin-left': 'marginLeft', 'margin-right': 'marginRight' };
let calls = [];
const resolver = ( { prop, draft, block, node } ) => {
	calls.push( { prop, draft: { ...draft } } );
	if ( 'sgs/noalign' === block && 'text-align' === prop ) {
		return { status: 'gap', gap: 'no-setting', detail: 'no text-align setting' };
	}
	if ( 'sgs/nomargin' === block && /^margin-/.test( prop ) ) {
		return { status: 'gap', gap: 'no-setting', detail: 'no margin setting' };
	}
	if ( 'width' === prop && node.attributes.customWidth?.desktop === draft[ 1440 ] ) {
		return { status: 'equal' };
	}
	return { status: 'written', writes: [ { attr: ATTR[ prop ], value: { desktop: draft[ 1440 ] }, merge: 'deep' } ], included: draft };
};
const DISC = { display: 'flex', 'justify-content': 'center', 'align-items': 'center', 'padding-top': '0px', 'padding-bottom': '0px', 'border-top-width': '2px', 'border-bottom-width': '2px', 'font-size': '24px', 'line-height': '34px' };
// The draft disc declares its size: `width:52px;height:52px` (Gifts.dc.html's step number). `parent`: a measured parent box
// around the disc (its rect at every width).
const FIXED = { width: '52px', height: '52px' };
function world( { block = 'sgs/text', styles = DISC, lines = 1, box = { w: 52, h: 52 }, declared = {}, attributes = {}, parent = null } = {} ) {
	const flat = [ { name: block, attributes: { ...attributes }, ref: 'n' }, ...( parent ? [ { name: 'sgs/container', attributes: {}, ref: 'p' } ] : [] ) ];
	const disc = { index: 0, name: block, parent: parent ? 1 : null, node: flat[ 0 ], children: [], targets: [ { id: '0:', index: 0, slot: '', finder: 'x' } ] };
	const nodes = [ disc, ...( parent ? [ { index: 1, name: 'sgs/container', parent: null, node: flat[ 1 ], children: [ 0 ], targets: [ { id: '1:', index: 1, slot: '', finder: 'p' } ] } ] : [] ) ];
	const widths = Object.fromEntries( W.map( ( w ) => [ w, { '0:': { rect: { x: 10, y: 10, ...box }, tag: 'div', styles: { ...styles }, ...( null === lines ? {} : { textLines: lines } ) }, ...( parent ? { '1:': { rect: parent, tag: 'div', styles: {} } } : {} ) } ] ) );
	return { flat, nodes, reads: { widths, declared: Object.fromEntries( W.map( ( w ) => [ w, { '0:': { ...FIXED, ...declared } } ] ) ) }, refOf: ( n ) => n.ref };
}
const row = ( property, value, block = 'sgs/text' ) => ( { node: 'n', block, slot: '', property, value, reason: `no-setting: ${ block } has no setting for ${ property }` } );
const ROWS = ( block ) => [ row( 'display', 'flex', block ), row( 'justify-content', 'center', block ), row( 'align-items', 'center', block ) ];
const run = ( w, rows ) => {
	calls = [];
	return dimensionWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db: null, unmapped: rows, calFor: () => ( { elements: {} } ), scope: 'gifts', resolver, date: '2026-12-01' } );
};

test( 'MUST FAIL: the gifts step disc (one digit centred by flex in a 52px bordered box) writes textAlign centre, a 48px line height and the 52px width, and its three rows settle', () => {
	const w = world();
	const r = run( w, ROWS() );
	assert.deepEqual( r.unmapped, [], JSON.stringify( r.unmapped.map( ( u ) => u.reason ) ) );
	assert.deepEqual( w.flat[ 0 ].attributes, { textAlign: { desktop: 'center' }, lineHeight: { desktop: '48px' }, customWidth: { desktop: '52px' } } );
	assert.deepEqual( calls.map( ( c ) => [ c.prop, c.draft[ 1440 ] ] ), [ [ 'text-align', 'center' ], [ 'line-height', '48px' ], [ 'width', '52px' ] ], 'asked once for the box, not once per row' );
	assert.deepEqual( r.answered.map( ( a ) => [ a.property, a.widths ] ), [ [ 'display', W ], [ 'justify-content', W ], [ 'align-items', W ] ] );
	assert.ok( r.writes.every( ( x ) => 'centred-line' === x.how ) );
	assert.match( r.notes.join( ' ' ), /centred-line: .*one line centred in its box/ );
} );

test( 'the same box in grid (place-items centre), in a column flex box, with padding, and a width already held', () => {
	const grid = world( { styles: { ...DISC, display: 'grid', 'justify-content': 'normal' }, declared: { 'justify-items': 'center' } } );
	assert.deepEqual( run( grid, ROWS() ).unmapped, [], 'grid: justify-items centre and align-items centre' );
	const column = world( { styles: { ...DISC, 'justify-content': 'center', 'align-items': 'center' }, declared: { 'flex-direction': 'column' } } );
	assert.deepEqual( run( column, ROWS() ).unmapped, [], 'a column flex box centres on both axes too' );
	const padded = world( { styles: { ...DISC, 'padding-top': '4px', 'padding-bottom': '6px' } } );
	run( padded, ROWS() );
	assert.deepEqual( padded.flat[ 0 ].attributes.lineHeight, { desktop: '38px' }, 'the content height leaves out the padding and the border' );
	const inline = world( { styles: { ...DISC, display: 'inline-flex' } } );
	assert.deepEqual( run( inline, [ row( 'display', 'inline-flex' ), row( 'justify-content', 'center' ), row( 'align-items', 'center' ) ] ).unmapped, [], 'an inline-flex disc: the rule answers its display row before the inline-box rule' );
	const held = world( { attributes: { customWidth: { desktop: '52px' } } } );
	assert.deepEqual( run( held, ROWS() ).unmapped, [], 'a width the block already holds is equal, not a failure' );
	assert.deepEqual( centredLineBox( { reads: grid.reads, target: grid.nodes[ 0 ].targets[ 0 ], w: 1440 } ), { lines: 1, content: 48, width: 52 } );
} );

test( 'negative control: a box holding several lines keeps today\'s rows, named for the rule', () => {
	const w = world( { lines: 2 } );
	const r = run( w, ROWS() );
	assert.equal( r.unmapped.length, 3 );
	assert.ok( r.unmapped.every( ( u ) => /; dimension: centred-line: the box holds 2 lines at 375, 768, 1440/.test( u.reason ) ), JSON.stringify( r.unmapped.map( ( u ) => u.reason ) ) );
	assert.deepEqual( w.flat[ 0 ].attributes, {} );
	assert.deepEqual( calls, [], 'nothing asked' );
	const unread = run( world( { lines: null } ), ROWS() ).unmapped;
	assert.equal( unread.length, 3, 'a line count not read is never taken as one line' );
	assert.ok( unread.every( ( u ) => /centred-line: the draft read counts no line/.test( u.reason ) ) );
} );

test( 'negative control: a flex box that does not centre its line is not this rule\'s, and its rows keep their reason', () => {
	for ( const styles of [ { ...DISC, 'justify-content': 'flex-start' }, { ...DISC, 'align-items': 'flex-start' }, { ...DISC, display: 'block' } ] ) {
		const w = world( { styles } );
		const r = run( w, ROWS() );
		assert.equal( r.unmapped.length, 3, JSON.stringify( styles ) );
		assert.ok( r.unmapped.every( ( u ) => ! /centred-line/.test( u.reason ) ), JSON.stringify( r.unmapped.map( ( u ) => u.reason ) ) );
		assert.deepEqual( w.flat[ 0 ].attributes, {} );
	}
	const oneWidth = world();
	oneWidth.reads.widths[ 375 ][ '0:' ].styles[ 'justify-content' ] = 'flex-start';
	assert.equal( run( oneWidth, ROWS() ).unmapped.length, 3, 'centred at some widths only: not written' );
} );

test( 'negative control: a block that cannot hold one of the settings writes none of them', () => {
	const w = world( { block: 'sgs/noalign' } );
	const r = run( w, ROWS( 'sgs/noalign' ) );
	assert.equal( r.unmapped.length, 3 );
	assert.ok( r.unmapped.every( ( u ) => /centred-line: text-align: no-setting/.test( u.reason ) ), JSON.stringify( r.unmapped.map( ( u ) => u.reason ) ) );
	assert.deepEqual( w.flat[ 0 ].attributes, {} );
	const state = world();
	const hovered = run( state, ROWS().map( ( x ) => ( { ...x, state: 'hover' } ) ) );
	assert.equal( hovered.unmapped.length, 3, 'a state row is not this rule\'s' );
	const inner = world();
	assert.equal( run( inner, ROWS().map( ( x ) => ( { ...x, slot: '.inner' } ) ) ).unmapped.length, 3, 'nor a part\'s row' );
} );

test( 'MUST FAIL: a box whose size the draft leaves fluid (a full-width banner centring one line) is not pinned to its rendered pixels', () => {
	for ( const declared of [ { width: '100%', height: '', 'min-height': '200px' }, { width: 'auto' }, { width: '', height: '' }, { width: '52px', height: '50vh' }, { width: 'calc(100% - 2rem)' } ] ) {
		const w = world( { box: { w: 1200, h: 200 }, declared } );
		const r = run( w, ROWS() );
		assert.equal( r.unmapped.length, 3, JSON.stringify( declared ) );
		assert.ok( r.unmapped.every( ( u ) => /centred-line: the draft sizes the box /.test( u.reason ) ), JSON.stringify( r.unmapped.map( ( u ) => u.reason ) ) );
		assert.deepEqual( w.flat[ 0 ].attributes, {}, JSON.stringify( declared ) );
	}
	const rem = world( { declared: { width: '3.25rem', height: '', 'min-height': '3.25rem' } } );
	assert.deepEqual( run( rem, ROWS() ).unmapped, [], 'a fixed size in rem, the height from min-height, is the rule\'s' );
} );

test( 'MUST FAIL: an inline-flex disc the draft centres in its parent keeps the automatic side margins that centre it', () => {
	const rows = [ row( 'display', 'inline-flex' ), row( 'justify-content', 'center' ), row( 'align-items', 'center' ) ];
	const parent = { x: -164, y: 0, w: 400, h: 60 };
	const w = world( { styles: { ...DISC, display: 'inline-flex' }, parent } );
	assert.deepEqual( run( w, rows ).unmapped, [] );
	assert.deepEqual( w.flat[ 0 ].attributes.marginLeft, { desktop: 'auto' } );
	assert.deepEqual( w.flat[ 0 ].attributes.marginRight, { desktop: 'auto' } );
	const none = world( { block: 'sgs/nomargin', styles: { ...DISC, display: 'inline-flex' }, parent } );
	const r = run( none, rows.map( ( x ) => ( { ...x, block: 'sgs/nomargin' } ) ) );
	assert.equal( r.unmapped.length, 3, 'a block that cannot centre the disc writes none of the settings' );
	assert.deepEqual( none.flat[ 0 ].attributes, {} );
	const left = world( { styles: { ...DISC, display: 'inline-flex' }, parent: { x: 10, y: 0, w: 400, h: 60 } } );
	run( left, rows );
	assert.equal( left.flat[ 0 ].attributes.marginLeft, undefined, 'a disc at its parent\'s left edge takes no margins' );
	const block = world( { parent } );
	run( block, ROWS() );
	assert.equal( block.flat[ 0 ].attributes.marginLeft, undefined, 'a block-level flex box is not centred by margins here' );
} );

test( 'MUST FAIL: a grid that centres only its tracks, with a fill track on that axis, does not centre the line', () => {
	const tracks = { ...DISC, display: 'grid', 'justify-content': 'center', 'align-content': 'center', 'align-items': 'normal' };
	for ( const declared of [ { 'grid-template-columns': '1fr' }, { 'grid-template-rows': 'minmax(0, 1fr)' }, { 'grid-template-columns': '100%' } ] ) {
		const w = world( { styles: tracks, declared } );
		assert.equal( run( w, ROWS() ).unmapped.length, 3, JSON.stringify( declared ) );
		assert.deepEqual( w.flat[ 0 ].attributes, {} );
	}
	assert.deepEqual( run( world( { styles: tracks } ), ROWS() ).unmapped, [], 'with no explicit tracks the content alignment centres the line' );
	assert.deepEqual( run( world( { styles: tracks, declared: { 'grid-template-columns': 'auto' } } ), ROWS() ).unmapped, [], 'an auto track does not stretch under centre' );
} );

test( 'MUST FAIL: once the box is centred, a sibling layout row with another reason is answered too', () => {
	const w = world();
	const rows = [ row( 'display', 'flex' ), row( 'justify-content', 'center' ), { ...row( 'align-items', 'center' ), reason: 'not-plain: align-items center on sgs/text' } ];
	const r = run( w, rows );
	assert.deepEqual( r.unmapped, [], JSON.stringify( r.unmapped.map( ( u ) => u.reason ) ) );
	const alone = run( world(), [ rows[ 2 ] ] );
	assert.equal( alone.unmapped.length, 1, 'a row with another reason does not start the rule on its own' );
} );
