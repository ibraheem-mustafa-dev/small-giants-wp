// A resting value the main pass refused as reach-only is not open when the setting it named is already written from the
// element that sits on it (Spec 48 FR-48-81, G03). A button's icon colour is read on the icon's wrapper and again on its svg,
// which inherits it: the svg's row is refused (the setting only reaches the svg), yet the wrapper's own read wrote iconColour,
// so the svg's resting colour is held. Fill's hover hold used to read the refusal as an open resting row and turn the hold into a
// `rest-open` gap, so no iconColourHover or colourBackgroundHover was written and the block's own navy hover showed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fillStates } from '../lib/fill-state.mjs';
import { recordOwner } from '../lib/fill-resolve-element.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const W = [ 375, 768, 1440 ];
const ICON = '.sgs-button__icon';
const SVG = '.sgs-button__icon > svg';
const BORDERS = [ 'top', 'right', 'bottom', 'left' ].map( ( s ) => `border-${ s }-color` );
const setting = ( slot, property, extra = {} ) => ( { slot, slots: [ slot ], property, state: null, forms: [ 'hex', 'slug' ], transform: null, reachedAt: W, effects: [], variants: [ 0 ], ...extra } );
const rule = ( slot, props, to ) => ( { [ slot ]: Object.fromEntries( props.map( ( p ) => [ p, Object.fromEntries( W.map( ( w ) => [ w, to ] ) ) ] ) ) } );
let TEXT_REACHES = [ '', ICON, SVG ];
const cal = () => ( { elements: { '': {}, [ ICON ]: {}, [ SVG ]: {} }, settings: {
	colourText: setting( '', 'color', { reaches: TEXT_REACHES } ),
	colourBackground: setting( '', 'background-color' ),
	iconColour: setting( ICON, 'color', { reaches: [ ICON, SVG ] } ),
	colourTextHover: setting( '', 'color', { state: 'hover', effects: [ '|background-color', ...BORDERS.map( ( b ) => `|${ b }` ) ], reaches: [ '', ICON, SVG ], look: rule( '', [ 'background-color' ], 'rgb(44, 62, 80)' ) } ),
	colourBackgroundHover: setting( '', 'background-color', { state: 'hover', effects: [ '|color' ], look: rule( '', [ 'color' ], 'rgb(216, 202, 80)' ) } ),
	iconColourHover: setting( ICON, 'color', { state: 'hover', effects: [ `${ ICON }|color` ], reaches: [ ICON, SVG ], look: rule( ICON, [ 'color' ], 'rgb(216, 202, 80)' ) } ),
} } );
const INK = 'rgb(30, 42, 60)';
const GOLD = 'rgb(216, 202, 80)';
const styles = { '': { color: INK, 'background-color': GOLD }, [ ICON ]: { color: INK }, [ SVG ]: { color: INK } };
const targets = [ { id: 'root', slot: '' }, { id: 'icon', slot: ICON }, { id: 'svg', slot: SVG } ];
const idOf = { '': 'root', [ ICON ]: 'icon', [ SVG ]: 'svg' };
const reads = () => ( {
	widths: Object.fromEntries( W.map( ( w ) => [ w, Object.fromEntries( Object.entries( styles ).map( ( [ slot, s ] ) => [ idOf[ slot ], { tag: 'a', styles: s } ] ) ) ] ) ),
	states: {},
} );
const reach = ( refusedAttrs ) => ( { node: 'cr-ref-x-0', block: 'sgs/button', slot: SVG, property: 'color', state: null, value: JSON.stringify( Object.fromEntries( W.map( ( w ) => [ w, INK ] ) ) ), reason: 'reach-only: iconColour is calibrated on another element of sgs/button and only reaches ".sgs-button__icon > svg"; a part\'s inherited value is never written on the whole block', ...( refusedAttrs ? { refusedAttrs } : {} ) } );
const run = ( { open = [ reach( [ 'iconColour' ] ) ], owned = true, direct = true, from = 1, svgColour = INK, rootOwned = false, rootColour = INK } = {} ) => {
	const attributes = { className: 'cr-ref-x-0', iconSvg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><line x1="3" y1="8" x2="12" y2="8"/></svg>', iconColour: 'ink', colourText: 'ink', colourBackground: 'brand-gold' };
	const tree = [ { name: 'sgs/button', attributes, innerBlocks: [] } ];
	const rec = { index: 0, name: 'sgs/button', targets };
	// What the main pass left behind: the wrapper's own read wrote iconColour (lib/fill-resolve-element.mjs::recordOwner).
	owned && recordOwner( { flat: tree }, rec, targets[ from ], 'color', 'iconColour', direct );
	rootOwned && recordOwner( { flat: tree }, rec, targets[ 0 ], 'color', 'colourText', true );
	const r = reads();
	W.forEach( ( w ) => ( r.widths[ w ].svg.styles.color = svgColour ) );
	W.forEach( ( w ) => ( r.widths[ w ].root.styles.color = rootColour ) );
	const out = fillStates( { tree, nodes: [ rec ], reads: r, calFor: () => cal(), db, snapshot, open } );
	return { ...out, attrs: tree[ 0 ].attributes };
};
const holds = ( r ) => r.writes.filter( ( w ) => 'fill-state-hold' === w.how ).map( ( w ) => w.attr ).sort();
const restOpenRows = ( r ) => r.unmapped.filter( ( u ) => /rest-open/.test( u.reason ) );

test( 'MUST FAIL: a resting icon colour refused as reach-only but already written from the icon wrapper is held, so the hover look is held with it', () => {
	const r = run();
	assert.deepEqual( restOpenRows( r ).map( ( u ) => u.reason.slice( 0, 90 ) ), [], 'no hold is turned into a rest-open gap' );
	assert.deepEqual( holds( r ), [ 'colourBackgroundHover', 'colourTextHover', 'iconColourHover' ] );
	assert.equal( r.attrs.iconColourHover, '#1E2A3C', 'the icon turns on hover with the draft\'s resting colour' );
} );

test( 'negative control: a svg colour that differs from the wrapper\'s is not held by the wrapper\'s setting', () => {
	const r = run( { svgColour: 'rgb(255, 255, 255)' } );
	assert.ok( restOpenRows( r ).length > 0, 'the open row stays open: iconColour holds another colour' );
	assert.equal( r.attrs.iconColourHover, undefined );
} );

test( 'negative control: with no setting written from the wrapper, the reach-only row stays open', () => {
	const r = run( { owned: false } );
	assert.ok( restOpenRows( r ).length > 0 );
} );

test( 'negative control: a row that names no setting stays open while no written setting reaches the part', () => {
	const r = run( { open: [ reach( null ) ], owned: false } );
	assert.ok( restOpenRows( r ).length > 0 );
} );

test( 'negative control: a row naming a second setting nothing wrote stays open', () => {
	const r = run( { open: [ reach( [ 'iconColour', 'colourText' ] ) ] } );
	assert.ok( restOpenRows( r ).length > 0 );
} );

test( 'negative control: a setting carried from another element of the node (not sitting on the one that wrote it) does not hold the row', () => {
	const r = run( { direct: false, from: 2 } );
	assert.ok( restOpenRows( r ).length > 0 );
} );

test( 'MUST FAIL: a setting on the element that read it holds the row, though the resolver wrote it through another slot', () => {
	const r = run( { direct: false } );
	assert.deepEqual( restOpenRows( r ).map( ( u ) => u.reason.slice( 0, 90 ) ), [] );
	assert.equal( r.attrs.iconColourHover, '#1E2A3C' );
} );

test( 'MUST FAIL: an unpaired-part row (the root read, a setting painting the item part) is held the same way when the part\'s own element wrote the setting', () => {
	const row = { ...reach( [ 'iconColour' ] ), reason: 'unpaired-part: iconColour paints the icon part (calibrated at ".sgs-button__icon"), but color rgb(30, 42, 60) was read from ".sgs-button__icon > svg", an element the draft does not pair to that part' };
	const r = run( { open: [ row ] } );
	assert.deepEqual( restOpenRows( r ).map( ( u ) => u.reason.slice( 0, 90 ) ), [] );
	assert.equal( r.attrs.iconColourHover, '#1E2A3C' );
} );

test( 'MUST FAIL: a row naming an icon colour nothing wrote is held by the written text colour that reaches the svg, when the svg reads the root\'s colour', () => {
	const r = run( { owned: false, rootOwned: true } );
	assert.deepEqual( restOpenRows( r ).map( ( u ) => u.reason.slice( 0, 90 ) ), [] );
	assert.equal( r.attrs.iconColourHover, '#1E2A3C', 'the icon holds the root\'s resting ink on hover' );
} );

test( 'negative control: the written text colour does not hold the row when the svg reads another colour than the root', () => {
	const r = run( { owned: false, rootOwned: true, svgColour: 'rgb(255, 255, 255)' } );
	assert.ok( restOpenRows( r ).length > 0 );
} );

test( 'negative control: a row naming two written settings is open when one of them holds another colour than the part reads', () => {
	const r = run( { open: [ reach( [ 'iconColour', 'colourText' ] ) ], rootOwned: true, rootColour: 'rgb(255, 255, 255)' } );
	assert.ok( restOpenRows( r ).length > 0 );
} );

test( 'negative control: a written text colour that does not reach the svg does not hold the row', () => {
	TEXT_REACHES = [ '' ];
	try {
		assert.ok( restOpenRows( run( { owned: false, rootOwned: true } ) ).length > 0 );
	} finally {
		TEXT_REACHES = [ '', ICON, SVG ];
	}
} );

test( 'MUST FAIL: the svg is compared with the icon wrapper that wrote the icon colour, not with the root', () => {
	const r = run( { rootColour: 'rgb(255, 255, 255)' } );
	assert.deepEqual( restOpenRows( r ).map( ( u ) => u.reason.slice( 0, 90 ) ), [] );
} );

test( 'MUST FAIL: negative control: an open resting row that is not a reach-only or unpaired-part refusal is never held by a written setting that reaches its slot', () => {
	const row = { ...reach( null ), reason: 'no-setting: nothing paints the svg colour' };
	const r = run( { open: [ row ], owned: false, rootOwned: true } );
	assert.ok( restOpenRows( r ).length > 0, 'the row stays open: no setting refused it for where it sits' );
	assert.equal( r.attrs.iconColourHover, undefined );
} );

test( 'MUST FAIL: an open resting colour on the root does not stop the icon, whose own resting colour is written, holding it on hover', () => {
	const row = { ...reach( null ), slot: '', reason: 'conflict: one colour setting paints this element and parts it reaches' };
	const r = run( { open: [ row ], owned: false } );
	assert.equal( r.attrs.iconColourHover, '#1E2A3C' );
	assert.equal( r.attrs.colourTextHover, undefined, 'the root\'s own colour is still open and held by nothing' );
} );

