// The clone ledger's pairs inside a block that draws a whole draft region (lib/ledger-parts.mjs): the parts Fill's reader located
// become targets, so an element of a checkout is compared instead of being counted as missing. Small canned records; no browser, no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { keyParts, oneRowPerPartLook, partMissing, partTargets } from '../lib/ledger-parts.mjs';
import { ledgerTargets, unpairedDraft } from '../lib/ledger-pairs.mjs';
import { draftElementOf } from '../part-look.mjs';

const SKELETON = [ { name: 'sgs/container', attributes: {}, draftRef: { tpl: 'Root/1#0' }, innerBlocks: [ { name: 'woocommerce/checkout', attributes: {}, innerBlocks: [] } ] } ];
const nodes = ledgerTargets( SKELETON, 's' );
const KEYS = [ 'Root/1#0', 'Root/2#0', 'Root/3#0', 'Root/3#1', 'Root>Line@9#0/4#0', 'Root/5#0' ];
const at = ( tpl, nth = 0, host = 'Root' ) => ( { text: '', tag: 'div', at: { host, tpl, nth } } );
const report = ( located, liveSelectors ) => ( { surfaces: { checkout: { block: 'woocommerce/checkout', located, liveSelectors } } } );
const LIVE = { label: '.label', line: '.line', name: '.name' };
const run = ( located, live = LIVE ) => partTargets( { report: report( located, live ), targets: nodes, keys: KEYS } );

test( 'a draft key names its innermost component, template element and copy', () => {
	assert.deepEqual( keyParts( 'Root/36#2' ), { host: 'Root', tpl: '36', nth: 2 } );
	assert.deepEqual( keyParts( 'Root>Card@12#1/4#0' ), { host: 'Card', tpl: '4', nth: 0 } );
	assert.equal( keyParts( 'nothing' ), null );
} );

test( 'each located element of a part is a target on the block that draws it, the ith with the ith, its slot the part Fill names', () => {
	const got = run( { label: { 1440: [ at( '2' ) ] }, line: { 1440: [ at( '3' ) ], 375: [ at( '3' ), at( '3', 1 ) ], 768: [ at( '3' ) ] }, name: { 1440: [ at( '4', 0, 'Line' ) ] } } );
	assert.deepEqual( got.targets.map( ( t ) => [ t.id, t.ref, t.slot, t.draftKey, t.liveRoot, t.liveSlot, t.liveNth ] ), [
		[ '1:label', 'cr-ref-s-1', 'label', 'Root/2#0', '.cr-ref-s-1', '.label', 0 ],
		[ '1:line', 'cr-ref-s-1', 'line', 'Root/3#0', '.cr-ref-s-1', '.line', 0 ],
		[ '1:line#1', 'cr-ref-s-1', 'line', 'Root/3#1', '.cr-ref-s-1', '.line', 1 ],
		[ '1:name', 'cr-ref-s-1', 'name', 'Root>Line@9#0/4#0', '.cr-ref-s-1', '.name', 0 ],
	] );
	// The paired elements leave the unpaired list; one no finder located stays on it.
	const inventory = { elements: KEYS.map( ( key ) => ( { key } ) ) };
	assert.deepEqual( unpairedDraft( inventory, null, [ ...nodes, ...got.targets ] ).map( ( u ) => u.key ), [ 'Root/5#0' ] );
} );

test( 'an element a node already names, and a second part on the same live selector, make no second pair', () => {
	const got = run( { label: { 1440: [ at( '1' ) ] }, line: { 1440: [ at( '2' ) ] }, name: { 1440: [ at( '2' ) ] } }, { label: '.label', line: '.line', name: '.line' } );
	assert.deepEqual( got.targets.map( ( t ) => t.id ), [ '1:line' ] );
} );

test( 'a part with no live selector and a report that names no draft element are said, never counted as compared', () => {
	const got = run( { label: { 1440: [ at( '2' ) ] }, line: { 1440: [ { text: '', tag: 'div' } ] } }, { line: '.line' } );
	assert.deepEqual( got, { targets: [], unselected: [ 'label' ], unrecorded: 1 } );
	assert.deepEqual( partTargets( { report: null, targets: nodes, keys: KEYS } ), { targets: [], unselected: [], unrecorded: 0 } );
	// A surface whose block the tree does not hold is left out.
	assert.deepEqual( partTargets( { report: { surfaces: { x: { block: 'sgs/account', located: { label: { 1440: [ at( '2' ) ] } }, liveSelectors: LIVE } } }, targets: nodes, keys: KEYS } ).targets, [] );
} );

test( 'a part the page shows nothing of is the block\'s; a further one of a part it does show is the content', () => {
	const t = { liveRoot: '.cr-ref-s-1', liveSlot: '.line', slot: 'line' };
	assert.equal( partMissing( t, 0 ).stage, 'block-render' );
	assert.equal( partMissing( t, 1 ).stage, 'content' );
	assert.equal( partMissing( t, 0 ).proof.live.selector, '.cr-ref-s-1 .line' );
} );

test( 'a located instance names its draft element, the served page\'s own component as Root', () => {
	assert.deepEqual( draftElementOf( { named: { tpl: '36', host: 'Checkout', nth: 1 } }, 'Checkout' ), { at: { host: 'Root', tpl: '36', nth: 1 } } );
	assert.deepEqual( draftElementOf( { named: { tpl: 4, host: 'Line', nth: 0 } }, 'Checkout' ), { at: { host: 'Line', tpl: '4', nth: 0 } } );
	assert.deepEqual( draftElementOf( { named: null }, 'Checkout' ), {} );
} );

test( 'a draft element that is several parts is one difference, and none where one part draws the look', () => {
	const row = ( id, key, extra = {} ) => ( { id, draftKey: 'Root/2#0', width: 375, key, ...extra } );
	const shown = new Map( [ [ 'Root/2#0', new Set( [ '1:label', '1:wrap' ] ) ] ] );
	// Both differ: one row, on the part a record names. Only one differs: the other draws it, so none.
	const both = [ row( '1:label', 'gap' ), row( '1:wrap', 'gap' ), row( '1:label', 'color' ) ];
	assert.deepEqual( oneRowPerPartLook( both, shown, ( r ) => '1:wrap' === r.id ), { rows: [ both[ 1 ] ], folded: 2 } );
	assert.deepEqual( oneRowPerPartLook( both, shown ).rows, [ both[ 0 ] ] );
	// Another state is another fact, and a row of no part passes.
	const states = [ row( '1:label', 'gap' ), row( '1:wrap', 'gap', { state: 'hover' } ), { id: '0:', draftKey: 'Root/1#0', width: 375, key: 'gap' } ];
	assert.deepEqual( oneRowPerPartLook( states, shown ).rows, [ states[ 2 ] ] );
} );
