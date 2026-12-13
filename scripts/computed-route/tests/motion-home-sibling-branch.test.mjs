// R173: Eye Care product page. The main photo's hover zoom (TR-030, tpl 344 inside `sc-if cur.hasImg`) sits in a branch no surface draws: the page draws the
// `cur.noImg` placeholder branch (tpl 346) under the same parent (tpl 342), which is the located main-photo frame target. makeHomeOf must home the record on that
// target (through `within`) instead of treating its undrawn element as another page's branch; a record with no drawn sibling or ancestor stays "another page".
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHomeOf, silentRows } from '../lib/fill-motion-account.mjs';

const tr = ( id, tpl ) => ( { id, mechanism: 'css-transition', status: 'active', trigger: { type: 'hover' }, source: {}, element: { dc: 'Root', template_tpl_id: String( tpl ) }, properties: [ { property: 'transform', from: null, to: 'scale(1.04)' } ] } );
const frame = { name: 'sgs/buybox', targets: [ { id: '0:frame', finder: 'Root/342', slot: '.sgs-buybox__main-photo-frame' } ] };
const template = { elements: {
	'Root/344': { parent: 'Root/342', parentChain: [ 'Root/342', 'Root/340' ] },
	'Root/346': { parent: 'Root/342', parentChain: [ 'Root/342', 'Root/340' ] },
	'Root/342': { parent: 'Root/340', parentChain: [ 'Root/340' ] },
	'Root/900': { parent: 'Root/901', parentChain: [ 'Root/901' ] },
} };
// What the product surface's skeleton inventory draws: the frame and the placeholder branch, not the photo branch.
const drawn = new Set( [ 'Root/342', 'Root/346', 'Root/340' ] );
const make = ( records ) => makeHomeOf( { records, nodes: [ frame ], keyOf: ( f ) => f, idx: { hostedFor: () => [] }, template, drawn } );

test( 'a hover record on an undrawn branch is homed on the drawn sibling branch\'s target', () => {
	const records = [ tr( 'TR-030', 344 ) ];
	const homeOf = make( records );
	const home = homeOf.within( records[ 0 ] );
	assert.equal( home?.slot, '.sgs-buybox__main-photo-frame', `expected the main-photo-frame target, got ${ JSON.stringify( home ) }` );
} );

test( 'a record whose undrawn element has no drawn sibling or ancestor stays another page\'s', () => {
	const records = [ tr( 'TR-900', 900 ) ];
	assert.equal( make( records ).within( records[ 0 ] ), null );
	assert.deepEqual( silentRows( { records, accounted: new Set(), refOf: () => 'r0', homeOf: make( records ) } ), [] );
} );

test( 'control: an undrawn branch whose parent the page does not draw stays another page\'s even where a sibling is drawn', () => {
	const tpl = { elements: { ...template.elements, 'Root/960': { parent: 'Root/950', parentChain: [ 'Root/950', 'Root/340' ] }, 'Root/961': { parent: 'Root/950', parentChain: [ 'Root/950', 'Root/340' ] } } };
	const records = [ tr( 'TR-960', 960 ) ];
	const outer = { name: 'sgs/buybox', targets: [ { id: '0:outer', finder: 'Root/340', slot: '.sgs-buybox' } ] };
	const homeOf = makeHomeOf( { records, nodes: [ frame, outer ], keyOf: ( f ) => f, idx: { hostedFor: () => [] }, template: tpl, drawn: new Set( [ 'Root/342', 'Root/961', 'Root/340' ] ) } );
	assert.equal( homeOf.within( records[ 0 ] ), null );
} );

test( 'control: a drawn element still homes at the target above it, as before', () => {
	const records = [ tr( 'TR-346', 346 ) ];
	assert.equal( make( records ).within( records[ 0 ] )?.slot, '.sgs-buybox__main-photo-frame' );
} );
