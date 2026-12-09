// A look a child block's own settings cannot hold that the block holding it can (lib/fill-host-holds.mjs): a mega panel's
// asideWidth and groupPadding hold the width and padding of the aside and the links group it renders, and the panel's root
// settings hold the background and padding of the one grid that fills it. Run: node --test tests/fill-host-holds.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { hostHoldsWrites } from '../lib/fill-host-holds.mjs';

const W = 1440;
const ASIDE = '.sgs-mega-panel__content > .sgs-mega-aside';
const GROUP = '.sgs-mega-panel__content > .sgs-mega-group';
// The panel's look: its content part, and the two child blocks it renders there (their root classes).
const panelLook = ( classes = {} ) => ( {
	elements: { '': {}, '.sgs-mega-panel__content': {}, [ GROUP ]: {}, [ ASIDE ]: {} },
	pathClasses: { '': [ 'sgs-mega-panel', 'wp-block-sgs-mega-panel' ], '.sgs-mega-panel__content': [ 'sgs-mega-panel__content' ], [ GROUP ]: [ 'sgs-mega-group', 'wp-block-sgs-mega-group' ], [ ASIDE ]: [ 'sgs-mega-aside', 'wp-block-sgs-mega-aside' ], ...classes },
	settings: {},
} );
const looks = ( panel = panelLook() ) => ( b ) => ( 'sgs/mega-panel' === b ? panel : { elements: { '': {} }, pathClasses: {}, settings: {} } );

// A skeleton: the panel (0) holding children named by block; reads per node id at 1440.
function surface( children, { hostStyles = {}, hostRect = { w: 620, h: 500 } } = {} ) {
	const nodes = [ { index: 0, name: 'sgs/mega-panel', parent: null, targets: [ { id: 't0', slot: '' } ] }, ...children.map( ( c, i ) => ( { index: i + 1, name: c.block, parent: 0, targets: [ { id: `t${ i + 1 }`, slot: '' } ] } ) ) ];
	const flat = nodes.map( ( n ) => ( { ref: `n${ n.index }`, attributes: {} } ) );
	const widths = { [ W ]: { t0: { styles: { 'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px', 'background-image': 'none', 'border-left-width': '1px', 'border-right-width': '1px', 'border-top-width': '1px', 'border-bottom-width': '1px', ...hostStyles }, rect: { w: hostRect.w, h: hostRect.h } } } };
	const declared = { [ W ]: {} };
	children.forEach( ( c, i ) => {
		widths[ W ][ `t${ i + 1 }` ] = { styles: c.styles || {}, rect: c.rect || { w: 100, h: 100 } };
		declared[ W ][ `t${ i + 1 }` ] = c.declared || {};
	} );
	return { nodes, flat, refOf: ( n ) => n.ref, reads: { widths, declared } };
}
const row = ( node, property, value ) => ( { node, block: 'x', slot: '', property, value, reason: `no-setting: x has no setting for ${ property }`, widths: [ W ] } );
// The resolver Fill uses, stubbed: it writes `<slot> <prop>` with the draft's value, and records each call.
const stub = ( calls, status = 'written' ) => ( ctx ) => {
	calls.push( { block: ctx.block, slot: ctx.slots[ 0 ], prop: ctx.prop, draft: ctx.draft } );
	return 'written' === status ? { status, writes: [ { attr: `${ ctx.slots[ 0 ] || 'root' }|${ ctx.prop }`, value: ctx.draft[ W ] } ] } : { status, gap: 'no-setting', detail: '' };
};
const run = ( s, unmapped, { panel, status } = {} ) => {
	const calls = [];
	const out = hostHoldsWrites( { ...s, db: null, unmapped, calFor: looks( panel ), resolver: stub( calls, status ) } );
	return { out, calls };
};

test( 'MUST FAIL: the aside\'s declared width is written on the panel setting that sizes the aside it renders', () => {
	const s = surface( [ { block: 'sgs/mega-group', styles: {} }, { block: 'sgs/mega-aside', styles: { width: '300px' }, declared: { width: '300px' } } ] );
	const { out, calls } = run( s, [ row( 'n2', 'width', '300px' ) ] );
	assert.deepEqual( calls, [ { block: 'sgs/mega-panel', slot: ASIDE, prop: 'width', draft: { [ W ]: '300px' } } ] );
	assert.equal( out.unmapped.length, 0, 'the aside\'s row is answered by the panel write' );
	assert.equal( s.flat[ 0 ].attributes[ `${ ASIDE }|width` ], '300px' );
} );

test( 'MUST FAIL: the links group\'s padding is written on the panel setting that pads the group', () => {
	const s = surface( [ { block: 'sgs/mega-group', styles: { 'padding-top': '24px' } }, { block: 'sgs/mega-aside', styles: {} } ] );
	const { out, calls } = run( s, [ row( 'n1', 'padding-top', '24px' ) ] );
	assert.deepEqual( calls.map( ( c ) => [ c.slot, c.prop ] ), [ [ GROUP, 'padding-top' ] ] );
	assert.equal( out.unmapped.length, 0 );
} );

test( 'controls: no host write for a child the host look does not render, children that disagree, an undeclared size, a state or a host that cannot hold it', () => {
	const two = surface( [ { block: 'sgs/mega-group', styles: { 'padding-top': '24px' } }, { block: 'sgs/mega-group', styles: { 'padding-top': '10px' } } ] );
	assert.equal( run( two, [ row( 'n1', 'padding-top', '24px' ) ] ).calls.length, 0, 'two groups asking different paddings: no one value' );
	const same = surface( [ { block: 'sgs/mega-group', styles: { 'padding-top': '24px' } }, { block: 'sgs/mega-group', styles: { 'padding-top': '24px' } } ] );
	assert.equal( run( same, [ row( 'n1', 'padding-top', '24px' ) ] ).calls.length, 1, 'two groups asking the same padding: one write' );
	const fluid = surface( [ { block: 'sgs/mega-aside', styles: { width: '300px' }, declared: {} } ] );
	assert.equal( run( fluid, [ row( 'n1', 'width', '300px' ) ] ).calls.filter( ( c ) => c.slot === ASIDE ).length, 0, 'a used size the draft does not declare is the dimension pass\'s' );
	const other = surface( [ { block: 'sgs/mega-aside', styles: { width: '300px' }, declared: { width: '300px' } } ] );
	assert.equal( run( other, [ row( 'n1', 'width', '300px' ) ], { panel: panelLook( { [ ASIDE ]: [ 'sgs-mega-aside' ] } ) } ).calls.filter( ( c ) => c.slot === ASIDE ).length, 0, 'a look that does not render the child block at that part' );
	const hovered = surface( [ { block: 'sgs/mega-aside', styles: { width: '300px' }, declared: { width: '300px' } } ] );
	assert.equal( run( hovered, [ { ...row( 'n1', 'width', '300px' ), state: 'hover' } ] ).calls.length, 0, 'a state row' );
	const refused = surface( [ { block: 'sgs/mega-group', styles: { 'padding-top': '24px' } }, { block: 'sgs/mega-aside', styles: {} } ] );
	const r = run( refused, [ row( 'n1', 'padding-top', '24px' ) ], { status: 'unmapped' } );
	assert.equal( r.out.unmapped.length, 1, 'a host the resolver cannot write leaves the row' );
	assert.equal( r.out.writes.length, 0 );
} );

// Sectors: one grid filling the panel (620 less the 1px borders), painting a gradient and 28px padding.
const GRADIENT = 'linear-gradient(120deg, rgb(235, 221, 120) 0%, rgb(10, 126, 168) 100%)';
const grid = ( styles = {}, rect = { w: 618, h: 498 } ) => ( { block: 'sgs/card-grid', styles: { 'background-image': GRADIENT, 'background-color': 'rgba(0, 0, 0, 0)', 'padding-top': '28px', ...styles }, rect } );
const gridRows = () => [ row( 'n1', 'background-image', GRADIENT ), row( 'n1', 'padding-top', '28px' ) ];

test( 'MUST FAIL: the one grid that fills the panel gives the panel its background and padding', () => {
	const s = surface( [ grid() ] );
	const { out, calls } = run( s, gridRows() );
	assert.deepEqual( calls.map( ( c ) => [ c.block, c.slot, c.prop ] ), [ [ 'sgs/mega-panel', '', 'background-image' ], [ 'sgs/mega-panel', '', 'padding-top' ] ] );
	assert.equal( out.unmapped.length, 0 );
} );

test( 'controls: the grid keeps its look when it shares the panel, does not fill it, the panel paints its own, or something would sit inside the moved padding', () => {
	const shared = surface( [ grid(), { block: 'sgs/text', styles: {} } ] );
	assert.equal( run( shared, gridRows() ).calls.length, 0, 'a sibling: the grid is not the panel\'s only content' );
	const small = surface( [ grid( {}, { w: 500, h: 498 } ) ] );
	assert.equal( run( small, gridRows() ).calls.length, 0, 'a grid narrower than the panel\'s content box' );
	const ownImage = surface( [ grid() ], { hostStyles: { 'background-image': 'linear-gradient(red, blue)' } } );
	assert.deepEqual( run( ownImage, gridRows() ).calls.map( ( c ) => c.prop ), [], 'the panel paints its own image, so neither moves (the padding would leave the grid\'s image inside it)' );
	const unread = surface( [ grid() ], { hostStyles: { 'background-image': undefined } } );
	assert.deepEqual( run( unread, gridRows() ).calls.map( ( c ) => c.prop ), [], 'a panel whose own background was never read is not taken as painting none' );
	const bordered = surface( [ grid( { 'border-top-width': '2px' } ) ] );
	assert.deepEqual( run( bordered, gridRows() ).calls.map( ( c ) => c.prop ), [ 'background-image' ], 'a border stays on the grid, so its padding stays too' );
	const filled = surface( [ grid( { 'background-color': 'rgb(255, 0, 0)' } ) ] );
	assert.deepEqual( run( filled, gridRows() ).calls.map( ( c ) => c.prop ), [ 'background-image' ], 'a colour left on the grid keeps its padding there' );
	const padded = surface( [ grid() ], { hostStyles: { 'padding-top': '8px' }, hostRect: { w: 620, h: 508 } } );
	assert.deepEqual( run( padded, gridRows() ).calls.map( ( c ) => c.prop ), [ 'background-image' ], 'the panel pads itself, so the grid\'s padding is not moved onto it' );
	const coloured = surface( [ grid( { color: 'rgb(1, 2, 3)' } ) ], { hostStyles: { color: 'rgba(0, 0, 0, 0)' } } );
	assert.ok( ! run( coloured, [ row( 'n1', 'color', 'rgb(1, 2, 3)' ) ] ).calls.length, 'an inherited property never moves, even off a host whose own value paints nothing (every other descendant would take it)' );
} );
