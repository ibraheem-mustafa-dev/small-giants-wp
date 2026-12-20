// A block whose child sits outside the markup its other children render in (lib/part-derive.mjs::liftedChild, ::deriveSlotTargets):
// a nav drawer draws a run of social icons in its top row (a part of its own), so the icons are no child of its body, and the body
// (the child host) is still read at the draft element that holds the other children. The host reads only the properties a setting
// that takes a value paints there: an on/off setting paints one fixed value and cannot carry the draft's, so what only it paints stays
// a row of the root.
// Tests marked MUST FAIL fail without the code they name. Planted draft model and calibration; the framework DB is the committed one.
import assert from 'node:assert/strict';
import test from 'node:test';
import { deriveSlotTargets, liftedChild, partKeys } from '../lib/part-derive.mjs';

const set = ( slot, property ) => ( { slot, property } );
const BODY = '.sgs-nav-drawer__body';
const CHROME = '.sgs-nav-drawer__chrome';
const at = ( w, h ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( x ) => [ x, { width: w, height: h } ] ) );
const DRAWER = {
	block: 'sgs/nav-drawer',
	settings: {
		drawerAlign: set( BODY, 'align-items' ), drawerPadding: set( BODY, 'padding' ), chromeSticky: { slot: BODY, property: 'overflow-x', properties: [ 'overflow-x', 'overflow-y' ] },
		drawerBackground: set( '', 'background-color' ),
	},
	elements: { '': at( '375px', '800px' ), [ CHROME ]: at( '375px', '60px' ), [ BODY ]: at( '375px', '700px' ), [ `${ BODY } > .sgs-container:nth-of-type(1)` ]: {}, [ `${ BODY } > .sgs-container:nth-of-type(1) > .sgs-container__inner > .sgs-button` ]: {} },
};
const BLOCKS = new Set( [ 'sgs/nav-drawer', 'sgs/container', 'sgs/social-icons', 'sgs/button' ] );
const isBlock = ( s ) => BLOCKS.has( s );
const calFor = ( b ) => ( 'sgs/nav-drawer' === b ? DRAWER : null );
// Draft elements: the panel (Root/2), its top row (Root/3) holding the icons run (Root/5, template 55), and two containers (Root/4 and Root/6).
const model = ( rows ) => ( { byKey: Object.fromEntries( rows.map( ( [ key, parentKey ] ) => [ key, { key, parentKey } ] ) ), els: rows.map( ( [ key, parentKey, tpl ] ) => ( { key, parentKey, tpl } ) ) } );
const LIFTED = model( [ [ 'Root/1#0', null, 1 ], [ 'Root/2#0', 'Root/1#0', 2 ], [ 'Root/3#0', 'Root/2#0', 3 ], [ 'Root/4#0', 'Root/2#0', 4 ], [ 'Root/5#0', 'Root/3#0', 55 ], [ 'Root/6#0', 'Root/2#0', 6 ] ] );
const OUTSIDE = model( [ [ 'Root/1#0', null, 1 ], [ 'Root/2#0', 'Root/1#0', 2 ], [ 'Root/3#0', 'Root/2#0', 3 ], [ 'Root/4#0', 'Root/2#0', 4 ], [ 'Root/5#0', 'Root/2#0', 55 ], [ 'Root/6#0', 'Root/2#0', 6 ] ] );
const SELECTOR = 'div[data-dc-tpl="2"] [data-dc-tpl="55"]';
const tree = () => [
	{ index: 0, name: 'sgs/nav-drawer', children: [ 1, 2, 3 ], targets: [ { id: '0:', index: 0, slot: '', finder: { tpl: 'Root/2#0' }, scoped: false }, { id: `0:${ CHROME }`, index: 0, slot: CHROME, finder: { tpl: 'Root/3#0' }, scoped: true } ] },
	{ index: 1, name: 'sgs/container', children: [], targets: [ { id: '1:', index: 1, slot: '', finder: { tpl: 'Root/4#0' }, scoped: false } ] },
	{ index: 3, name: 'sgs/container', children: [], targets: [ { id: '3:', index: 3, slot: '', finder: { tpl: 'Root/6#0' }, scoped: false } ] },
	{ index: 2, name: 'sgs/social-icons', children: [], targets: [ { id: '2:', index: 2, slot: '', finder: SELECTOR, scoped: false } ] },
];
const hostOf = ( nodes, m ) => ( { out: deriveSlotTargets( { nodes, calFor, m, isBlock } ), target: nodes[ 0 ].targets.find( ( t ) => BODY === t.slot ) } );

test( 'liftedChild: a child found by template number is lifted when its element lies inside an element the node reads at a part', () => {
	const nodes = tree();
	assert.deepEqual( [ ...partKeys( nodes[ 0 ] ) ], [ 'Root/3#0' ] );
	assert.ok( liftedChild( { m: LIFTED, finder: SELECTOR, parts: partKeys( nodes[ 0 ] ) } ) );
	// Negative controls: an element outside every part, a tpl finder (not a selector), no model, and a number no element has.
	assert.ok( ! liftedChild( { m: OUTSIDE, finder: SELECTOR, parts: partKeys( nodes[ 0 ] ) } ) );
	assert.ok( ! liftedChild( { m: LIFTED, finder: { tpl: 'Root/5#0' }, parts: partKeys( nodes[ 0 ] ) } ) );
	assert.ok( ! liftedChild( { m: null, finder: SELECTOR, parts: partKeys( nodes[ 0 ] ) } ) );
	assert.ok( ! liftedChild( { m: LIFTED, finder: 'div[data-dc-tpl="99"]', parts: partKeys( nodes[ 0 ] ) } ) );
} );

test( 'MUST FAIL: the host is derived at the panel element although one child is drawn in the top row; a child outside every part blocks it', () => {
	const { out, target } = hostOf( tree(), LIFTED );
	assert.deepEqual( out.derived, [ { index: 0, block: 'sgs/nav-drawer', slot: BODY, kind: 'host' } ] );
	assert.deepEqual( target.finder, { tpl: 'Root/2#0' } );
	const blocked = hostOf( tree(), OUTSIDE );
	assert.deepEqual( blocked.out.derived, [] );
	assert.match( blocked.out.notes[ 0 ], /its child host is not derived/ );
} );

test( 'MUST FAIL: the host reads the properties its value-taking settings paint, not those of an on/off setting; the root keeps the rest', () => {
	const { target } = hostOf( tree(), LIFTED );
	assert.deepEqual( [ ...target.only ].sort(), [ 'align-items', 'padding-bottom', 'padding-left', 'padding-right', 'padding-top' ] );
	assert.ok( ! target.only.includes( 'overflow-y' ), 'chromeSticky is a boolean: it paints one fixed overflow' );
	assert.ok( target.drop.includes( 'background-color' ) && ! target.drop.includes( 'overflow-y' ), 'the root setting keeps its own property' );
} );
