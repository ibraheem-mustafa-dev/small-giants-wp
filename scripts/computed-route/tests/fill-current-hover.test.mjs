// The hover look of a list's current item (Spec 48 FR-48-81, lib/fill-current-hover.mjs). A drawer menu's current row is gold and its other
// rows white, and the draft changes no colour on hover, so the hovered current row stays gold in the draft. The block prints its
// hover colour after its current colour, so on the clone the hovered current row turned white. Fill writes the draft's look as a
// rule on the part, `[aria-current]:hover`, only where the draft's current item does not take the hover look like the others.
// Contacts no site (tools/run-tests.mjs). Mutation list: tests/fill-current-hover.mutations.json.
// Run: node --test tests/fill-current-hover.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fillStates } from '../lib/fill-state.mjs';
import { residualCssWrites } from '../lib/fill-residual-css.mjs';
import { parseColour } from '../lib/normalise.mjs';

const db = openDb();
const snapshot = { palette: [ { slug: 'brand-gold-light', colour: parseColour( '#E7D768' ) }, { slug: 'surface-white', colour: parseColour( '#FFFFFF' ) } ], spacing: [], fontSizes: [], fontFamilies: [] };
const W = [ 375, 768, 1440 ];
const BLOCK = 'sgs/nav-drawer-menu';
const LINK = '.sgs-nav-drawer-menu__bar > .sgs-nav-drawer-menu__item:nth-of-type(1) > .sgs-nav-drawer-menu__link';
const GOLD = 'rgb(231, 215, 104)';
const WHITE = 'rgb(255, 255, 255)';
const BLACK = 'rgb(0, 0, 0)';
const perW = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );
const setting = ( property, state, extra = {} ) => ( { slot: LINK, slots: [ LINK ], property, state, forms: [], transform: null, reachedAt: W, effects: [], variants: [ 0 ], ...extra } );
// The block paints a colour on its link at rest, current and hover; hover turns it black by default, current gold.
const cal = () => ( { elements: { '': {}, [ LINK ]: {} }, settings: {
	itemColour: setting( 'color', null ),
	itemColourCurrent: setting( 'color', 'current', { look: { [ LINK ]: { color: perW( GOLD ) } } } ),
	itemColourHover: setting( 'color', 'hover', { look: { [ LINK ]: { color: perW( BLACK ) } } } ),
} } );
const look = ( states, color ) => ( { states, family: 'aria', selector: 'x', tokens: [ '[aria-current]' ], declared: { color }, rendered: { color }, read: 'entered' } );
// The first row's target: it rests white (the shared look of its list) and carries the current look the draft's script paints on it.
// `looks` are the state looks read on it.
function run( { looks, attributes = {} } ) {
	const reads = {
		widths: Object.fromEntries( W.map( ( w ) => [ w, { link: { tag: 'a', styles: { color: WHITE } } } ] ) ),
		states: Object.fromEntries( W.map( ( w ) => [ w, { looks: { link: looks } } ] ) ),
	};
	const tree = [ { name: BLOCK, attributes: { className: 'cr-ref-x-0', ...attributes }, innerBlocks: [] } ];
	const nodes = [ { index: 0, name: BLOCK, parent: null, children: [], targets: [ { id: 'link', slot: LINK, finder: 'a' } ] } ];
	const states = fillStates( { tree, nodes, reads, calFor: () => cal(), db, snapshot } );
	return { states, reads, tree, nodes };
}
const css = ( { states, reads, tree, nodes } ) => {
	const rows = states.unmapped.filter( ( u ) => 'current+hover' === u.state );
	const flat = [ tree[ 0 ] ];
	const out = residualCssWrites( { nodes, flat, refOf: () => states.unmapped[ 0 ]?.node ?? 'n0', reads, db, unmapped: states.unmapped, calFor: () => cal(), snapshot, scope: 'drawer', date: '2026-12-21' } );
	return { rows, out, css: tree[ 0 ].attributes.sgsCustomCss };
};

test( 'MUST FAIL: the draft keeps its current row gold on hover where the block\'s hover colour holds the others white, so the row is a rule', () => {
	const w = run( { looks: [ look( [ 'current' ], GOLD ) ] } );
	const r = css( w );
	assert.match( w.tree[ 0 ].attributes.itemColourHover, /^(#FFFFFF|surface-white)$/i, 'the hover colour is held at the resting white' );
	assert.ok( w.tree[ 0 ].attributes.itemColourCurrent, 'the current colour is written' );
	assert.equal( r.rows.length, 1, 'one current+hover row' );
	assert.deepEqual( [ r.rows[ 0 ].property, r.rows[ 0 ].state ], [ 'color', 'current+hover' ] );
	assert.deepEqual( JSON.parse( r.rows[ 0 ].value ), perW( GOLD ) );
	assert.match( r.css, /& \.sgs-nav-drawer-menu__bar > \.sgs-nav-drawer-menu__item > \.sgs-nav-drawer-menu__link\[aria-current\]:hover \{ color: var\(--wp--preset--color--brand-gold-light\); \}/, 'a rule on the part\'s class, with the gold as the palette token' );
} );

test( 'negative control: a draft whose hover turns the current row the same colour as the others writes no rule', () => {
	const w = run( { looks: [ look( [ 'current' ], GOLD ), look( [ 'hover' ], BLACK ) ] } );
	const r = css( w );
	assert.equal( r.rows.length, 0, 'the hover rule declares the colour, so the cascade between it and the current rule is not guessed' );
	assert.equal( r.css, undefined );
} );

test( 'negative control: a current row the draft hovers to the same look as its resting colour holds no rule where the others rest the same', () => {
	const w = run( { looks: [ look( [ 'current' ], WHITE ) ] } );
	assert.equal( css( w ).rows.length, 0, 'the current row looks like the rest: nothing differs on hover' );
} );

test( 'the draft declaring the hovered current item itself is written as that look; the same as the others\' hover is not', () => {
	const gold = css( run( { looks: [ look( [ 'current' ], GOLD ), look( [ 'hover' ], BLACK ), look( [ 'current', 'hover' ], GOLD ) ] } ) );
	assert.deepEqual( gold.rows.map( ( x ) => JSON.parse( x.value )[ 375 ] ), [ GOLD ], 'a rule the draft declares for current and hover together' );
	assert.match( gold.css, /\[aria-current\]:hover \{ color: var\(--wp--preset--color--brand-gold-light\); \}/ );
	const same = css( run( { looks: [ look( [ 'current' ], GOLD ), look( [ 'hover' ], BLACK ), look( [ 'current', 'hover' ], BLACK ) ] } ) );
	assert.equal( same.rows.length, 0, 'the hovered current item takes the hover colour like any other item' );
} );

test( 'a block with no current setting for the property writes nothing for the current row', () => {
	const w = run( { looks: [ look( [ 'current' ], GOLD ) ] } );
	const { itemColourCurrent, ...rest } = cal().settings;
	const states = fillStates( { tree: [ { name: BLOCK, attributes: {}, innerBlocks: [] } ], nodes: w.nodes, reads: w.reads, calFor: () => ( { ...cal(), settings: rest } ), db, snapshot } );
	assert.equal( states.unmapped.filter( ( u ) => 'current+hover' === u.state ).length, 0 );
	assert.ok( itemColourCurrent );
} );

test( 'a block whose hover colour sits on another part leaves the current row\'s look on hover to the block', () => {
	const w = run( { looks: [ look( [ 'current' ], GOLD ) ] } );
	const other = '.sgs-nav-drawer-menu__bar > .sgs-nav-drawer-menu__item:nth-of-type(1) > .sgs-nav-drawer-menu__caret';
	const moved = { ...cal(), settings: { ...cal().settings, itemColourHover: setting( 'color', 'hover', { slot: other, slots: [ other ], look: { [ other ]: { color: perW( BLACK ) } } } ) } };
	const states = fillStates( { tree: [ { name: BLOCK, attributes: {}, innerBlocks: [] } ], nodes: w.nodes, reads: w.reads, calFor: () => moved, db, snapshot } );
	assert.equal( states.unmapped.filter( ( u ) => 'current+hover' === u.state ).length, 0, 'the link has no hover colour setting, so its current colour is not painted over' );
} );

test( 'a look the draft declares for current and hover together that the block cannot place beside its hover look stays the named combined-state gap', () => {
	const w = run( { looks: [ look( [ 'current', 'hover' ], GOLD ) ] } );
	const { itemColourCurrent, ...rest } = cal().settings;
	const states = fillStates( { tree: [ { name: BLOCK, attributes: {}, innerBlocks: [] } ], nodes: w.nodes, reads: w.reads, calFor: () => ( { ...cal(), settings: rest } ), db, snapshot } );
	const gaps = states.unmapped.filter( ( u ) => 'current+hover' === u.state );
	assert.deepEqual( gaps.map( ( u ) => u.reason.split( ':' )[ 0 ] ), [ 'combined-state' ] );
	assert.ok( itemColourCurrent );
} );

test( 'a text part that only inherits the colour from the link carrying the current setting gets no rule of its own; the link gets it, whichever target is read first', () => {
	const TEXT = `${ LINK } > .sgs-nav-drawer-menu__link-text`;
	const two = ( order ) => {
		const targets = [ { id: 'link', slot: LINK, finder: 'a' }, { id: 'text', slot: TEXT, finder: 'b' } ];
		const reads = {
			widths: Object.fromEntries( W.map( ( w ) => [ w, { link: { tag: 'a', styles: { color: WHITE } }, text: { tag: 'span', styles: { color: WHITE } } } ] ) ),
			// Only the text target carries the current look: the draft's colour is read on the words.
			states: Object.fromEntries( W.map( ( w ) => [ w, { looks: { text: [ look( [ 'current' ], GOLD ) ], link: [ look( [ 'current' ], GOLD ) ] } } ] ) ),
		};
		const c = cal();
		c.elements[ TEXT ] = {};
		const nodes = [ { index: 0, name: BLOCK, parent: null, children: [], targets: order ? targets : [ ...targets ].reverse() } ];
		return fillStates( { tree: [ { name: BLOCK, attributes: {}, innerBlocks: [] } ], nodes, reads, calFor: () => c, db, snapshot } );
	};
	for ( const order of [ true, false ] ) {
		const rows = two( order ).unmapped.filter( ( u ) => 'current+hover' === u.state );
		assert.deepEqual( rows.map( ( r ) => r.slot ), [ LINK ], `one rule, on the link (${ order ? 'link' : 'text' } first)` );
	}
} );

// The block's own current look the draft's current item lacks is held at the draft's resting value, where the draft marks a current item.
const withWeight = () => {
	const c = cal();
	c.settings.itemFontWeightCurrent = setting( 'font-weight', 'current', { look: { [ LINK ]: { 'font-weight': perW( '600' ) } } } );
	return c;
};
const runWeight = ( looks ) => {
	const reads = {
		widths: Object.fromEntries( W.map( ( w ) => [ w, { link: { tag: 'a', styles: { color: WHITE, 'font-weight': '700' } } } ] ) ),
		states: Object.fromEntries( W.map( ( w ) => [ w, { looks: { link: looks } } ] ) ),
	};
	const tree = [ { name: BLOCK, attributes: {}, innerBlocks: [] } ];
	const nodes = [ { index: 0, name: BLOCK, parent: null, children: [], targets: [ { id: 'link', slot: LINK, finder: 'a' } ] } ];
	return { r: fillStates( { tree, nodes, reads, calFor: () => withWeight(), db, snapshot } ), attrs: tree[ 0 ].attributes };
};

test( 'MUST FAIL: a draft that marks its current row but gives it no heavier weight holds the block\'s own current weight at the resting one', () => {
	const { r, attrs } = runWeight( [ look( [ 'current' ], GOLD ) ] );
	assert.ok( r.writes.some( ( w ) => 'itemFontWeightCurrent' === w.attr && 'current' === w.state ), 'the current weight is written' );
	assert.equal( String( attrs.itemFontWeightCurrent ), '700' );
} );

test( 'negative control: a target the draft reads no current look on holds nothing for the current state', () => {
	const { r, attrs } = runWeight( [] );
	assert.equal( attrs.itemFontWeightCurrent, undefined );
	assert.ok( ! r.writes.some( ( w ) => 'current' === w.state ) );
} );
