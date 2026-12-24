// A block's default for a current or open state is always answered (Spec 48 FR-48-81, lib/fill-state.mjs::answerStateDefaults). A menu
// block paints its current item heavier and with an accent border by default; a clone that saved nothing showed those defaults. Where
// the draft shows no look of that state the setting is saved empty, so the block prints no current rule and the item keeps its resting
// look and its hover. A state look is read for every property a block's state setting paints (stateLookProps).
// Contacts no site (tools/run-tests.mjs). Mutation list: tests/fill-state-default-off.mutations.json.
// Run: node --test tests/fill-state-default-off.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../lib/db.mjs';
import { fillStates, answerStateDefaults } from '../lib/fill-state.mjs';
import { STATE_LOOK_PROPS, stateLookProps } from '../lib/calibrate-instances.mjs';
import { planFor } from '../tools/site-look-bridge.mjs';
import { RECORD_FIXTURES } from '../lib/setting-record.mjs';
import { parseColour } from '../lib/normalise.mjs';

const db = openDb();
const snapshot = { palette: [ { slug: 'brand-gold-light', colour: parseColour( '#E7D768' ) }, { slug: 'surface-white', colour: parseColour( '#FFFFFF' ) } ], spacing: [], fontSizes: [], fontFamilies: [] };
const W = [ 375, 768, 1440 ];
const BLOCK = 'sgs/nav-drawer-menu';
const LINK = '.sgs-nav-drawer-menu__bar > .sgs-nav-drawer-menu__item:nth-of-type(1) > .sgs-nav-drawer-menu__link';
const GOLD = 'rgb(231, 215, 104)';
const WHITE = 'rgb(255, 255, 255)';
const perW = ( v ) => Object.fromEntries( W.map( ( w ) => [ w, v ] ) );
const setting = ( property, state, look ) => ( { slot: LINK, slots: [ LINK ], property, state, forms: [], transform: null, reachedAt: W, effects: [], variants: [ 0 ], look: { [ LINK ]: { [ property ]: perW( look ) } } } );
const cal = () => ( { elements: { '': {}, [ LINK ]: {} }, settings: { itemFontWeightCurrent: setting( 'font-weight', 'current', '600' ) } } );
const look = ( states, declared ) => ( { states, family: 'aria', selector: 'x', tokens: [ '[aria-current]' ], declared, rendered: declared, read: 'entered' } );
const reading = ( looks, styles = { color: WHITE, 'font-weight': '700' } ) => ( {
	widths: Object.fromEntries( W.map( ( w ) => [ w, { link: { tag: 'a', styles } } ] ) ),
	states: Object.fromEntries( W.map( ( w ) => [ w, { looks: { link: looks } } ] ) ),
} );
const nodesFor = ( name ) => [ { index: 0, name, parent: null, children: [], targets: [ { id: 'link', slot: LINK, finder: 'a' } ] } ];
const run = ( looks, attributes = {} ) => {
	const tree = [ { name: BLOCK, attributes: { ...attributes }, innerBlocks: [] } ];
	const r = fillStates( { tree, nodes: nodesFor( BLOCK ), reads: reading( looks ), calFor: cal, db, snapshot } );
	return { r, attrs: tree[ 0 ].attributes };
};
const answered = ( r, attr ) => r.writes.filter( ( w ) => attr === w.attr );

test( 'MUST FAIL: a draft whose current row has a colour and no heavier weight or border saves the block\'s current weight and border empty', () => {
	const { r, attrs } = run( [ look( [ 'current' ], { color: GOLD } ) ] );
	assert.equal( attrs.itemFontWeightCurrent, '', 'not a copy of the resting 700, which would outrank the hover' );
	assert.equal( attrs.itemBorderColourCurrent, '' );
	assert.deepEqual( answered( r, 'itemFontWeightCurrent' ).map( ( w ) => [ w.state, w.after, w.how ] ), [ [ 'current', '', 'fill-state-default-off' ] ] );
} );

test( 'MUST FAIL: a draft that marks no current item still answers the block\'s current defaults', () => {
	const { attrs } = run( [] );
	assert.equal( attrs.itemFontWeightCurrent, '' );
	assert.equal( attrs.itemBorderColourCurrent, '' );
} );

test( 'MUST FAIL: a current weight that only repeats the resting one, on a part the draft restyles under the pointer, is not saved as a copy', () => {
	const { r, attrs } = run( [ look( [ 'current' ], { 'font-weight': '700' } ), look( [ 'hover' ], { 'font-weight': '900' } ) ] );
	assert.equal( attrs.itemFontWeightCurrent, '' );
	assert.ok( r.ledger.some( ( l ) => 'judged-equal' === l.kind && /^current-copy:/.test( l.reason ) ) );
} );

test( 'negative control: the same repeat is saved where the draft changes nothing under the pointer, or keeps it on the hovered current item', () => {
	for ( const looks of [ [], [ look( [ 'hover' ], { 'font-weight': '900' } ), look( [ 'current', 'hover' ], { 'font-weight': '700' } ) ] ] ) {
		const { attrs } = run( [ look( [ 'current' ], { 'font-weight': '700' } ), ...looks ] );
		assert.equal( String( attrs.itemFontWeightCurrent ), '700' );
	}
} );

test( 'negative control: a current weight the draft does give is saved, not emptied', () => {
	const { r, attrs } = run( [ look( [ 'current' ], { 'font-weight': '800' } ) ] );
	assert.equal( String( attrs.itemFontWeightCurrent ), '800' );
	assert.ok( ! answered( r, 'itemFontWeightCurrent' ).some( ( w ) => 'fill-state-default-off' === w.how ) );
} );

test( 'negative control: a setting already saved, a hover default and a default with no resting twin are left as they are', () => {
	const { r, attrs } = run( [], { itemFontWeightCurrent: '500' } );
	assert.equal( attrs.itemFontWeightCurrent, '500' );
	assert.ok( ! r.writes.some( ( w ) => 'fill-state-default-off' === w.how && /hover|focus/.test( w.state ) ) );
	const menu = { name: BLOCK, attributes: {} };
	const hovers = answerStateDefaults( { node: menu, ref: 'n0', rec: nodesFor( BLOCK )[ 0 ], nodes: nodesFor( BLOCK ), cal: null, db, reads: reading( [] ) } );
	assert.equal( menu.attributes.itemBorderColourHover, undefined );
	assert.deepEqual( hovers.held.filter( ( h ) => /hover|focus/.test( h.state ) ), [], 'a hover default is the state holds\' to answer' );
	const node = { name: 'sgs/breadcrumbs', attributes: {} };
	const crumbs = answerStateDefaults( { node, ref: 'n0', rec: nodesFor( 'sgs/breadcrumbs' )[ 0 ], nodes: nodesFor( 'sgs/breadcrumbs' ), cal: null, db, reads: reading( [] ) } );
	assert.equal( node.attributes.currentColour, undefined, 'the current crumb has no resting colour setting: emptying it would lose its only paint' );
	assert.ok( ! crumbs.writes.some( ( w ) => 'currentColour' === w.attr ) );
} );

test( 'a node no read reached keeps its defaults: nothing is known about the draft there', () => {
	const node = { name: BLOCK, attributes: {} };
	const reads = { widths: Object.fromEntries( W.map( ( w ) => [ w, {} ] ) ), states: {} };
	const out = answerStateDefaults( { node, ref: 'n0', rec: nodesFor( BLOCK )[ 0 ], nodes: nodesFor( BLOCK ), cal: null, db, reads } );
	assert.deepEqual( out.writes, [] );
	assert.deepEqual( node.attributes, {} );
} );

// An accordion's headers are child blocks: the draft's open look is read on their targets, not the accordion's own.
const accordion = ( looks ) => {
	const node = { name: 'sgs/accordion', attributes: {} };
	const nodes = [
		{ index: 0, name: 'sgs/accordion', parent: null, children: [ 1 ], targets: [ { id: 'root', slot: '', finder: 'div' } ] },
		{ index: 1, name: 'sgs/accordion-item', parent: 0, children: [], targets: [ { id: 'head', slot: '.sgs-accordion-item__header', finder: 'button' } ] },
	];
	const reads = {
		widths: Object.fromEntries( W.map( ( w ) => [ w, { root: { tag: 'div', styles: { color: WHITE } }, head: { tag: 'button', styles: { 'font-weight': '500' } } } ] ) ),
		states: Object.fromEntries( W.map( ( w ) => [ w, { looks: { head: looks } } ] ) ),
	};
	answerStateDefaults( { node, ref: 'n0', rec: nodes[ 0 ], nodes, cal: null, db, reads } );
	return node.attributes;
};

test( 'an open look read on a block inside keeps the parent\'s open default; with none the default is saved empty', () => {
	assert.equal( accordion( [ look( [ 'open' ], { 'font-weight': '700' } ) ] ).headerFontWeightOpen, undefined );
	assert.equal( accordion( [] ).headerFontWeightOpen, '' );
} );

test( 'a current default that cannot be saved empty is a kept row with its reason', () => {
	const node = { name: 'sgs/buybox', attributes: {} };
	const out = answerStateDefaults( { node, ref: 'n0', rec: nodesFor( 'sgs/buybox' )[ 0 ], nodes: nodesFor( 'sgs/buybox' ), cal: null, db, reads: reading( [] ) } );
	assert.equal( node.attributes.thumbSelectedScale, undefined );
	assert.ok( out.held.some( ( h ) => /^kept: sgs\/buybox paints thumbSelectedScale/.test( h.reason ) ) );
} );

test( 'MUST FAIL: a state look records every property the block\'s own state settings paint, the current weight among them, and no other block\'s', () => {
	const props = stateLookProps( db, BLOCK );
	assert.ok( ! STATE_LOOK_PROPS.includes( 'font-weight' ) );
	assert.ok( props.includes( 'font-weight' ) );
	assert.ok( STATE_LOOK_PROPS.every( ( p ) => props.includes( p ) ) );
	assert.deepEqual( stateLookProps( db, 'sgs/none-such' ), STATE_LOOK_PROPS );
	assert.ok( planFor( BLOCK, { db, fixtures: JSON.parse( fs.readFileSync( RECORD_FIXTURES, 'utf8' ) ).blocks ?? JSON.parse( fs.readFileSync( RECORD_FIXTURES, 'utf8' ) ), snapshot } ).stateLookProps.includes( 'font-weight' ) );
} );
