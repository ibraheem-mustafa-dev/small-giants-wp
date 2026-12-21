// Fill writes settings.custom.focus.blockLinkRing: outside where the draft rings its links at a gap of 0 or more, so the site's
// block-link overlays ring outside too (includes/hover-effects/link-overlay.php::block_link_ring_outside, Spec 32 section 14).
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fillStates } from '../lib/fill-state.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const WIDTHS = [ 375, 768, 1440 ];
const perWidth = ( v ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, v ] ) );
const cal = { elements: { '': {} }, settings: {} };
const ring = ( offset ) => ( { states: [ 'focus' ], declared: { 'outline-style': 'solid', 'outline-width': '3px', 'outline-color': 'rgb(58, 42, 34)', 'outline-offset': offset }, rendered: { 'outline-style': 'solid', 'outline-width': '3px', 'outline-color': 'rgb(58, 42, 34)', 'outline-offset': offset } } );
const run = ( looks, snap ) => fillStates( {
	tree: [ { name: 'sgs/text', attributes: { className: 'cr-ref-x-0' }, innerBlocks: [] } ],
	nodes: [ { index: 0, name: 'sgs/text', targets: [ { id: 't', slot: '' } ] } ],
	reads: { states: perWidth( { looks: { t: looks } } ), widths: perWidth( { t: snap } ) },
	calFor: () => cal, db, snapshot,
} );
const focusOf = ( r ) => r.patch.settings?.custom?.focus || {};

test( 'MUST FAIL: a draft link ringed 3px outside writes offset 3px and blockLinkRing outside', () => {
	const f = focusOf( run( [ ring( '3px' ) ], { tag: 'a', href: '/x', styles: {} } ) );
	assert.equal( f.offset, '3px' );
	assert.equal( f.blockLinkRing, 'outside' );
} );

test( 'negative control: a ring drawn inside the element (a negative gap) leaves blockLinkRing unset', () => {
	const f = focusOf( run( [ ring( '-3px' ) ], { tag: 'a', href: '/x', styles: {} } ) );
	assert.equal( f.offset, '-3px' );
	assert.equal( 'blockLinkRing' in f, false );
} );

test( 'a link with no focus look of its own takes the browser ring (a 1px gap) and the outside block-link ring with it', () => {
	const f = focusOf( run( [], { tag: 'a', href: '/x', styles: {} } ) );
	assert.equal( f.offset, '1px' );
	assert.equal( f.blockLinkRing, 'outside' );
} );
