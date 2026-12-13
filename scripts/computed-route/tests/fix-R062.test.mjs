// Fix card R062: the drawer's top icon run (phone, mail) is carried to the drawer's own icon slot. The skeleton rule `drawerIconRun`
// (data/skeleton-decisions.json) already decides a run of icon-only Site Info links in a drawer's top row is one sgs/social-icons group and records the
// slot it belongs in (lib/skeleton-write-units.mjs::buildIcons, row slot { block sgs/nav-drawer, attribute chromeSlotType, value icons }), but nothing
// consumes that slot: the sgs/nav-drawer node keeps no attributes, so the block never lifts the icons into its top row (includes/nav-drawer-chrome-icons.php).
// Reversible call (the card says "Apply (or Fill)"): the test reads the outcome on the proposed skeleton's nav-drawer node, the one place that holds both the
// rule's slot and the drawer node, so the slot is written once, before Fill and Apply run. Synthetic drawer from tests/fixtures/skeleton-widgets/build.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { N } from './fixtures/skeleton-widgets/build.mjs';
import { runWidgets, nodes } from './fix-skeleton-helper.mjs';
import { drawerSlot } from '../lib/skeleton-drawer-slot.mjs';

const link = ( href ) => N( 'a', { attrs: { href, 'aria-label': 'x' }, style: 'display:flex' }, [ N( 'svg', { box: [ 20, 20 ] }, [ N( 'path' ) ] ) ] );
const run = ( links ) => runWidgets(
	N( 'div', { style: 'display:flex;flex-direction:column' }, [
		N( 'div', { style: 'display:flex' }, [ N( 'span', { words: 'Indus' } ), N( 'div', { style: 'display:flex' }, links ) ] ),
		N( 'div', {}, [ N( 'p', { words: 'Menu body' } ) ] ),
	] ),
	'class Component { renderVals() { return {}; } }',
	{ kind: 'drawer' }
);
const drawerOf = ( r ) => nodes( r.skeleton ).find( ( n ) => 'sgs/nav-drawer' === n.name );

test( 'MUST FAIL: a drawer whose top row holds a phone and mail icon run is written chromeSlotType icons with a chromeSlotPlacement', () => {
	const r = run( [ link( 'tel:01217714330' ), link( 'mailto:amir@indusfoodsltd.com' ) ] );
	assert.ok( nodes( r.skeleton ).some( ( n ) => 'sgs/social-icons' === n.name && n.siteInfoRow?.length === 2 ), 'the run is one social icons group (drawerIconRun fired)' );
	const drawer = drawerOf( r );
	assert.equal( drawer.attributes.chromeSlotType, 'icons', `the nav drawer's attributes are ${ JSON.stringify( drawer.attributes ) }` );
	assert.ok( [ 'after-logo', 'center', 'end' ].includes( drawer.attributes.chromeSlotPlacement ), `chromeSlotPlacement is ${ drawer.attributes.chromeSlotPlacement }` );
} );

test( 'negative control: a drawer whose top row holds one icon link (not a run) takes no icon slot', () => {
	const r = run( [ link( 'tel:01217714330' ) ] );
	assert.equal( drawerOf( r ).attributes.chromeSlotType, undefined );
} );

// Placement, from the boxes at the drawer's width (375): the drawer is 300 wide from x 0.
const at = ( x, w ) => ( { box: { 375: { x, y: 0, w, h: 20 } } } );
const D = { slot: { block: 'sgs/nav-drawer', attribute: 'chromeSlotType', value: 'icons' } };
const place = ( group, close, extra = {} ) => drawerSlot( {
	D, groups: [ 'g' ], root: { key: 'root' }, m: { byKey: { root: at( 0, 300 ), g: at( ...group ), ...( close ? { c: at( ...close ) } : {} ) } },
	rows: [ ...( close ? [ { key: 'c', rule: 'drawerClose' } ] : [] ) ], ...extra,
} );

test( 'placement: a group ending beside the close is end, a centred group center, any other after-logo', () => {
	assert.equal( place( [ 190, 60 ], [ 260, 28 ] ).placement, 'end', 'its right edge 250 is 10 from the close at 260' );
	assert.equal( place( [ 120, 60 ], null ).placement, 'center', 'centre 150 of 300, no close' );
	assert.equal( place( [ 70, 60 ], [ 260, 28 ] ).placement, 'after-logo', 'left of the middle, far from the close' );
	assert.equal( place( [ 120, 60 ], [ 260, 28 ] ).placement, 'center', 'centred and not beside the close' );
	assert.equal( place( [ 230, 40 ], [ 200, 28 ] ).placement, 'after-logo', 'a group past the close is not beside it' );
	assert.equal( place( [ 0, 0 ], null, { m: { byKey: {} } } ).placement, 'after-logo', 'no boxes: the block\'s default' );
	assert.equal( drawerSlot( { D, groups: [], rows: [], root: { key: 'root' }, m: { byKey: {} } } ), null, 'no group in the top row: no slot' );
	assert.equal( drawerSlot( { D: null, groups: [ 'g' ], rows: [], root: { key: 'root' }, m: { byKey: {} } } ), null, 'no rule entry: no slot' );
	assert.deepEqual( ( ( s ) => [ s.attribute, s.value ] )( place( [ 190, 60 ], null ) ), [ 'chromeSlotType', 'icons' ] );
} );

test( 'a group in a body below the top row takes no slot', () => {
	const r = runWidgets(
		N( 'div', { style: 'display:flex;flex-direction:column' }, [
			N( 'div', { style: 'display:flex' }, [ N( 'span', { words: 'Indus' } ) ] ),
			N( 'div', { style: 'display:flex' }, [ link( 'tel:01217714330' ), link( 'mailto:amir@indusfoodsltd.com' ) ] ),
		] ),
		'class Component { renderVals() { return {}; } }',
		{ kind: 'drawer' }
	);
	assert.equal( drawerOf( r ).attributes.chromeSlotType, undefined );
} );
