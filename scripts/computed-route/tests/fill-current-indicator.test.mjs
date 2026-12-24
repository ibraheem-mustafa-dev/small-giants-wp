// The underline a draft reveals under the current item is written as the block's own border settings (Spec 48 FR-48-81, G131, IN-207).
// The draft shows a 2px gold bar at the bottom of the current nav item, spanning its text. `sgs/nav-bar-menu` paints the same mark
// with a resting transparent bottom border (itemBorderWidth, itemBorderColour) and a current colour (itemBorderColourCurrent), scoped
// to the label (itemBorderScope). Against the real framework DB and a planted calibration of the block's border settings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fillStates } from '../lib/fill-state.mjs';
import { borderScope, indicatorOf } from '../lib/fill-current-indicator.mjs';

const db = openDb();
const W = [ 375, 768, 1440 ];
const LINK = '.sgs-nav-bar-menu__bar > .sgs-nav-bar-menu__item:nth-of-type(1) > .sgs-nav-bar-menu__link';
const snapshot = { palette: [ { slug: 'accent', colour: { r: 216, g: 202, b: 80, a: 1 } }, { slug: 'transparent', colour: { r: 0, g: 0, b: 0, a: 0 } } ], spacing: [], fontSizes: [] };
const setting = ( property, extra = {} ) => ( { slot: LINK, slots: [ LINK ], property, state: null, forms: [ 'hex', 'slug' ], transform: null, reachedAt: W, effects: [], variants: [ 0 ], ...extra } );
const cal = ( { withWidth = true } = {} ) => ( { elements: { '': {}, '.sgs-nav-bar-menu__bar': {}, [ LINK.replace( ' > .sgs-nav-bar-menu__link', '' ) ]: {}, [ LINK ]: {} }, settings: {
	...( withWidth ? { itemBorderWidth: setting( 'border-width', { forms: [], sides: [ 'flat', 'device' ] } ) } : {} ),
	itemBorderStyle: setting( 'border-style', { forms: [] } ),
	itemBorderColour: setting( 'border-color' ),
	itemBorderColourCurrent: setting( 'border-color', { state: 'current' } ),
	itemBorderColourHover: setting( 'border-color', { state: 'hover' } ),
} } );
const bar = ( extra = {} ) => ( { height: 2, colour: 'rgb(216, 202, 80)', left: 16, right: 16, padLeft: 16, padRight: 16, ...extra } );
export const run = ( { indicator = bar(), withWidth = true, restingBorder = '0px', block = 'sgs/nav-bar-menu', hover = [] } = {} ) => {
	const tree = [ { name: block, attributes: { className: 'cr-ref-x-0' }, innerBlocks: [] } ];
	const reads = {
		widths: Object.fromEntries( W.map( ( w ) => [ w, { link: { tag: 'a', styles: { 'border-bottom-width': restingBorder, 'border-bottom-color': 'rgb(30, 42, 60)' } } } ] ) ),
		states: Object.fromEntries( W.map( ( w ) => [ w, { looks: hover.length ? { link: hover } : {}, indicators: indicator ? { link: indicator } : {} } ] ) ),
	};
	const out = fillStates( { tree, nodes: [ { index: 0, name: block, targets: [ { id: 'link', slot: LINK } ] } ], reads, calFor: () => cal( { withWidth } ), db, snapshot } );
	return { ...out, attrs: tree[ 0 ].attributes };
};

test( 'the framework DB names the block\'s border scope setting by its two values', () => {
	assert.equal( borderScope( db, 'sgs/nav-bar-menu' ), 'itemBorderScope' );
	assert.equal( borderScope( db, 'sgs/button' ), null );
} );

test( 'indicatorOf reads the first width that read an indicator', () => {
	assert.equal( indicatorOf( { states: { 375: { indicators: {} }, 768: { indicators: { a: bar() } } } }, 'a' ).height, 2 );
	assert.equal( indicatorOf( { states: {} }, 'a' ), null );
} );

test( 'MUST FAIL: a 2px bar under the current item\'s text is written as a resting transparent bottom border, a current colour and the label scope', () => {
	const r = run();
	const writes = r.writes.filter( ( w ) => 'fill-current-indicator' === w.how );
	assert.ok( writes.some( ( w ) => 'itemBorderWidth' === w.attr ), 'resting width' );
	assert.equal( r.attrs.itemBorderWidth?.bottom ?? r.attrs.itemBorderWidth?.desktop?.bottom, '2px' );
	assert.equal( r.attrs.itemBorderColour?.desktop ?? r.attrs.itemBorderColour, 'transparent', 'the item rests with a transparent border' );
	assert.ok( r.attrs.itemBorderStyle, 'a solid style' );
	assert.equal( r.attrs.itemBorderColourCurrent, 'accent' );
	assert.equal( r.attrs.itemBorderScope, 'label' );
} );

test( 'MUST FAIL: a label bar lifted off the item\'s edge is the block\'s line gap setting, never custom CSS; a bar on the edge or across the item writes none', () => {
	const r = run( { indicator: bar( { bottom: 3 } ) } );
	assert.equal( r.attrs.itemBorderOffset, '3px' );
	assert.equal( r.attrs.sgsCustomCss, undefined );
	assert.equal( run( { indicator: bar( { bottom: 0 } ) } ).attrs.itemBorderOffset, undefined );
	assert.equal( run( { indicator: bar( { left: 0, right: 0, bottom: 3 } ) } ).attrs.itemBorderOffset, undefined, 'a border on the whole item cannot be lifted' );
	assert.equal( run( { indicator: bar( { bottom: 3 } ), withWidth: false } ).attrs.itemBorderOffset, undefined, 'no line, no gap' );
} );

test( 'negative control: a block with no resting border width setting leaves the bar unmapped and writes nothing of it', () => {
	const r = run( { withWidth: false } );
	assert.equal( r.writes.filter( ( w ) => 'fill-current-indicator' === w.how ).length, 0 );
	assert.ok( r.unmapped.some( ( u ) => /^current-indicator:/.test( u.reason ) ) );
} );

test( 'negative control: no indicator read writes nothing', () => {
	const r = run( { indicator: null } );
	assert.equal( r.writes.filter( ( w ) => 'fill-current-indicator' === w.how ).length, 0 );
} );

test( 'a bar spanning the whole item keeps the default scope', () => {
	const r = run( { indicator: bar( { left: 0, right: 0 } ) } );
	assert.equal( r.attrs.itemBorderScope, undefined );
	assert.equal( r.attrs.itemBorderColourCurrent, 'accent' );
	assert.equal( r.unmapped.filter( ( u ) => /^current-indicator:/.test( u.reason ) ).length, 0, 'a whole-width bar is no gap' );
} );

test( 'a bar spanning an item that has no padding is the whole item, not its label', () => {
	const r = run( { indicator: bar( { left: 0, right: 0, padLeft: 0, padRight: 0 } ) } );
	assert.equal( r.attrs.itemBorderScope, undefined );
} );

const nothingWritten = ( r ) => {
	assert.equal( r.writes.filter( ( w ) => 'fill-current-indicator' === w.how ).length, 0, 'no border setting is written' );
	assert.equal( r.attrs.itemBorderWidth, undefined );
	assert.equal( r.attrs.itemBorderColour, undefined );
	// A block whose current border has a default saves it empty (lib/fill-state.mjs::answerStateDefaults); no colour is written.
	assert.ok( ! r.attrs.itemBorderColourCurrent, 'no current border colour' );
	assert.equal( r.attrs.itemBorderScope, undefined );
};

test( 'MUST FAIL: a bar inset by neither the padding nor nothing (a centred dot or short dash) is a gap and writes no border at all', () => {
	const r = run( { indicator: bar( { left: 6, right: 6 } ) } );
	nothingWritten( r );
	assert.ok( r.unmapped.some( ( u ) => /neither the item's whole width nor its label's/.test( u.reason ) ) );
} );

test( 'MUST FAIL: a short dash against the item\'s left edge (right inset large) writes no border', () => {
	nothingWritten( run( { indicator: bar( { left: 0, right: 70 } ) } ) );
} );

test( 'MUST FAIL: an item that rests with its own 1px bottom border (a divider) keeps it: nothing is written and the gap says so', () => {
	const r = run( { restingBorder: '1px' } );
	nothingWritten( r );
	assert.ok( r.unmapped.some( ( u ) => /rests with a bottom border of its own/.test( u.reason ) ) );
} );

test( 'negative control: an item that rests with a 0px bottom border takes the bar', () => {
	const r = run( { restingBorder: '0px' } );
	assert.equal( r.attrs.itemBorderColourCurrent, 'accent' );
} );

test( 'MUST FAIL: a bar as wide as the label is a gap, written as nothing, on a block with no setting that scopes a border to the label', () => {
	assert.equal( borderScope( db, 'sgs/button' ), null );
	const r = run( { block: 'sgs/button' } );
	nothingWritten( r );
	assert.ok( r.unmapped.some( ( u ) => /has no setting that scopes a border to the label/.test( u.reason ) ) );
} );

test( 'MUST FAIL: the hover border colour is held at the resting transparent colour, so hovering an item draws no line the draft\'s hover never draws', () => {
	const r = run();
	assert.equal( r.attrs.itemBorderColourHover?.desktop ?? r.attrs.itemBorderColourHover, 'transparent' );
	assert.ok( r.writes.some( ( w ) => 'fill-current-indicator' === w.how && 'itemBorderColourHover' === w.attr && 'hover' === w.state ) );
} );

test( 'negative control: a hover that paints the item\'s own bottom border keeps the draft\'s colour, not the held transparent one', () => {
	const gold = 'rgb(216, 202, 80)';
	const r = run( { hover: [ { states: [ 'hover' ], declared: { 'border-bottom-color': gold }, rendered: { 'border-bottom-color': gold } } ] } );
	assert.ok( ! r.writes.some( ( w ) => 'fill-current-indicator' === w.how && 'itemBorderColourHover' === w.attr ) );
	assert.notEqual( r.attrs.itemBorderColourHover?.desktop ?? r.attrs.itemBorderColourHover, 'transparent' );
} );
