// One finder and one opener for the shop looks (R247, Spec 48 FR-48-60 to FR-48-62 and FR-48-87):
// - lib/part-derive.mjs is the one deriver: lib/part-derive.mjs::deriveTargets gives Fill every extra target a surface takes (the shop
//   parts' located elements, then the elements found by structure) in one pass, and part-look reads the same module; the three modules
//   it replaced (fill-derived-slots, fill-shop-targets, part-look-derive) are gone.
// - part-look opens a draft's documented state through lib/fill-open.mjs::openState from the opener lib/fill-open.mjs::stateOpener
//   builds, as Fill opens a surface that exists only while a state holds; its own script-in-the-page opener is gone.
// Tests marked MUST FAIL fail without the code they name. Planted records and a stub browser; the shop-parts record and the framework
// DB are the committed ones.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deriveTargets, deriveSlotTargets, shopPartTargets, deriveInputs, deriveOnLive } from '../lib/part-derive.mjs';
import { chooseEmptied, chooseOpenings, documentedOpenings } from '../lib/part-look-opening.mjs';
import { openPage } from '../lib/part-look-run.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { openDb } from '../lib/db.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const ROUTE = path.join( HERE, '..' );
const read = ( f ) => fs.readFileSync( path.join( ROUTE, f ), 'utf8' );
const record = JSON.parse( fs.readFileSync( path.join( HERE, '../../../sites/mamas-munches-redesign/build/shop-parts.json' ), 'utf8' ) );
const db = openDb();
const THREE = [ 375, 768, 1440 ];
const SLOT = '.sgs-cart__panel > .sgs-cart__item-thumb';
const at = ( slot ) => ( { slot, slots: [ slot ], reaches: [ slot ], property: 'background-color', state: null, forms: [], transform: null, reachedAt: THREE, effects: [], variants: [ 0 ] } );
const cal = { block: 'sgs/cart', elements: { '': {}, [ SLOT ]: {} }, settings: { itemThumbBg: at( SLOT ) }, discovered: {} };
const calFor = ( b ) => ( 'sgs/cart' === b ? cal : null );
const facts = { elements: Object.fromEntries( record.surfaces.flatMap( ( s ) => s.parts ).flatMap( ( p ) => p.locators || [] ).map( ( k ) => [ k, { instances: [ { key: `${ k }#0`, state: 'x' } ] } ] ) ) };
const nodesOf = () => skeletonNodes( [ { name: 'sgs/cart', draftRef: { tpl: 'Root/1#0' }, attributes: {}, innerBlocks: [] } ] );

test( 'MUST FAIL: the one deriver gives a surface its shop-part target once, through one entry', () => {
	const nodes = nodesOf();
	const out = deriveTargets( { nodes, calFor, shop: { record, facts, rootComponent: 'Product', db } } );
	assert.deepEqual( out.added.filter( ( a ) => 'drawer-line-image' === a.part ).map( ( a ) => a.slot ), [ SLOT ] );
	assert.equal( nodes[ 0 ].targets.filter( ( t ) => t.slot === SLOT ).length, 1, 'the slot is one target on the node' );
	// A second pass over the same nodes adds nothing: the slot is already read.
	assert.deepEqual( deriveTargets( { nodes, calFor, shop: { record, facts, rootComponent: 'Product', db } } ).added, [] );
	// Negative control: no shop record is the structure pass alone, and the two parts it is made of stay exported for part-look.
	const bare = nodesOf();
	const alone = deriveTargets( { nodes: bare, calFor } );
	assert.deepEqual( alone.added, [] );
	assert.deepEqual( alone.derived, deriveSlotTargets( { nodes: nodesOf(), calFor } ).derived );
	for ( const f of [ shopPartTargets, deriveInputs, deriveOnLive ] ) {
		assert.equal( typeof f, 'function' );
	}
} );

test( 'MUST FAIL: Fill calls the one deriver once, and the three modules it replaced are gone', () => {
	const fill = read( 'fill.mjs' );
	assert.equal( ( fill.match( /\bderiveTargets\(/g ) || [] ).length, 1, 'fill.mjs derives its extra targets in one call' );
	assert.doesNotMatch( fill, /shopPartTargets\(|deriveSlotTargets\(/, 'and does not call the two halves itself' );
	for ( const gone of [ 'fill-derived-slots', 'fill-shop-targets', 'part-look-derive' ] ) {
		assert.equal( fs.existsSync( path.join( ROUTE, 'lib', `${ gone }.mjs` ) ), false, gone );
		for ( const f of [ 'fill.mjs', 'part-look.mjs', 'lib/part-derive.mjs', 'lib/part-look-opening.mjs', 'lib/part-look-run.mjs' ] ) {
			assert.doesNotMatch( read( f ), new RegExp( `${ gone }[.]mjs` ), `${ f } names ${ gone }` );
		}
	}
	// The one script run in the page is the client's own part-look.json `init` (a data branch: the file's text, run as given), never
	// a step part-look derives from the handoff record.
	assert.doesNotMatch( read( 'lib/part-look-opening.mjs' ), /new Function|isScript/, 'part-look reads no handoff step as script' );
} );

const S04 = { id: 'S-04', kind: 'drawer', states: [ { name: 'open, empty', how_to_reach: 'MM.cart.clear(); dcLogic(\'SiteHeader\').setState({ basket: true })' } ] };

test( 'MUST FAIL: the one entry also finds what the structure pass finds, in the same pass as the shop parts', () => {
	const set = ( slot, property ) => ( { slot, property } );
	const ICON = { settings: { iconSize: set( '.sgs-icon__shape > .sgs-icon__glyph', 'width' ), iconFill: set( '.sgs-icon__shape > .sgs-icon__glyph > svg', 'fill' ) }, elements: { '': {}, '.sgs-icon__shape': {}, '.sgs-icon__shape > .sgs-icon__glyph': {}, '.sgs-icon__shape > .sgs-icon__glyph > svg': {} } };
	const nodes = [ ...nodesOf(), { index: 5, name: 'sgs/icon', children: [], targets: [ { id: '5:', index: 5, slot: '', finder: { tpl: 'Root/9#0' }, scoped: false } ] } ];
	const out = deriveTargets( { nodes, calFor: ( b ) => ( 'sgs/icon' === b ? ICON : calFor( b ) ), shop: { record, facts, rootComponent: 'Product', db } } );
	assert.deepEqual( out.derived.map( ( d ) => [ d.index, d.slot, d.kind ] ), [ [ 5, '.sgs-icon__shape > .sgs-icon__glyph', 'graphic' ], [ 5, '.sgs-icon__shape > .sgs-icon__glyph > svg', 'graphic' ] ] );
	assert.deepEqual( out.added.map( ( a ) => [ a.node, a.slot ] ), [ [ 0, SLOT ] ] );
} );

test( 'MUST FAIL: the opener of the filled and of the emptied drawer reaches the read, so each is opened as Fill opens a state', () => {
	const [ opening ] = documentedOpenings( [ S04 ] );
	const probe = ( label, located, extra = {} ) => ( { label, script: label, opener: opening.opener, located, stamps: {}, ...extra } );
	assert.equal( chooseOpenings( [ probe( 'items', [ 'panel', 'item' ] ) ], [ 'panel' ] ).opener, opening.opener );
	assert.equal( chooseEmptied( [ probe( 'empty', [ 'panel', 'emptyMessage' ] ) ], probe( 'filled', [ 'panel', 'item' ] ) ).opener, opening.opener );
} );

// A stub browser that records what the page is asked to run, so the opening is seen without a draft.
function stubBrowser() {
	const calls = [];
	const page = {
		goto: async () => {},
		waitForLoadState: () => Promise.resolve(),
		waitForFunction: () => Promise.resolve(),
		waitForTimeout: async () => {},
		viewportSize: () => ( { width: 1440, height: 900 } ),
		evaluate: async ( fn, arg ) => {
			calls.push( { name: fn?.name || '', arg } );
			// The page came up (lib/draft-boot.mjs::draftUp).
			return 'logicState' === fn?.name ? 1 : 'draftUp' === fn?.name || undefined;
		},
	};
	const ctx = { newPage: async () => page, route: async () => {}, close: async () => {} };
	return { calls, browser: { newContext: async () => ctx } };
}


test( 'MUST FAIL: part-look opens a documented state through Fill\'s openState, running the calls of the opener stateOpener built', async () => {
	const [ opening ] = documentedOpenings( [ S04 ] );
	assert.ok( opening.opener?.ways?.length, 'the state has a way Fill\'s stateOpener built' );
	const { calls, browser } = stubBrowser();
	await openPage( browser, { url: 'http://x/', width: 1440, config: { opener: opening.opener } } );
	const reach = calls.find( ( c ) => 'logicState' === c.name );
	assert.ok( reach, 'the way was run on the page' );
	assert.equal( reach.arg.op, 'reach' );
	assert.deepEqual( reach.arg.patch.calls.map( ( c ) => c.ident ), [ 'MM', 'dcLogic' ] );
	assert.equal( reach.arg.patch.calls[ 1 ].component, 'SiteHeader' );
	assert.ok( ! calls.some( ( c ) => c.arg && 'object' === typeof c.arg && 'init' in c.arg ), 'no script of the draft\'s own is run beside it' );
	// Negative control: with no opener the page is only loaded.
	const idle = stubBrowser();
	await openPage( idle.browser, { url: 'http://x/', width: 1440, config: null } );
	assert.ok( ! idle.calls.some( ( c ) => 'logicState' === c.name ) );
} );

test( 'a state no way opens at the width fails the open with the reason, and closes the page', async () => {
	const [ opening ] = documentedOpenings( [ S04 ] );
	const shut = { ...opening.opener, ways: opening.opener.ways.map( ( w ) => ( { ...w, bounds: [ { key: 'mobile', min: 0, max: 100 } ] } ) ) };
	const { browser } = stubBrowser();
	await assert.rejects( openPage( browser, { url: 'http://x/', width: 1440, config: { opener: shut } } ), /no state of S-04 holds at 1440px|reached no live|did not open/ );
} );
