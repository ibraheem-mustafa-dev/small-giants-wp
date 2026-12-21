// An inherited property the draft's element states, that the clone's element does not show and no setting paints on that element, is not
// equal because ANOTHER part of the block shows the value. Mama's header top bar: the draft's bar root is 13px, the block's root shows 16px,
// and the block's title part paints 13px by its own stylesheet, so the resolver asked the title slot after the root, found it equal and
// settled the root as equal. The root (and the separator dots that inherit from it) rendered 16px on the clone, the dots being judged
// against the root's recorded "shown" 13px. lib/fill-prop.mjs::resolveProperty keeps the element's own no-setting gap when a later slot is
// equal. Pure functions only. Mutation list: tests/fill-prop-inherited-elsewhere.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveProperty } from '../lib/fill-prop.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const TITLE = '.sgs-trust-bar__title';
const SEP = '.sgs-trust-bar__separator';
const THREE = { 1440: '13px', 768: '13px', 375: '13px' };
const cal = { elements: { '': {}, [ TITLE ]: {}, [ SEP ]: {} }, settings: { titleFontSize: { slot: TITLE, slots: [ TITLE ], reaches: [ TITLE ], property: 'font-size', state: null, forms: [ 'px' ], transform: null, reachedAt: [ 375, 768, 1440 ], effects: [], variants: [ 0 ] } } };
const run = ( prop, baseline, slots, draft = THREE ) => resolveProperty( { node: { attributes: {} }, block: 'sgs/trust-bar', prop, draft, baseline, slots, calibration: cal, db, snapshot, log: [] } );
const shows = ( root ) => ( slot ) => ( '' === slot || SEP === slot ? root : '13px' );

test( 'MUST FAIL: a root font size the root does not show is a gap when only the title part shows it', () => {
	const r = run( 'font-size', shows( '16px' ), [ '', TITLE ] );
	assert.equal( r.status, 'gap' );
	assert.equal( r.gap, 'no-setting' );
	assert.equal( r.slot, '' );
} );

test( 'MUST FAIL: a separator read the clone shows at the root size is a gap, not equal at the title part', () => {
	const r = run( 'font-size', shows( '16px' ), [ SEP, TITLE ] );
	assert.equal( r.status, 'gap' );
	assert.equal( r.slot, SEP );
} );

test( 'negative controls: equal on the element itself stays equal, a part that differs is still written, a non-inherited property is unchanged', () => {
	assert.equal( run( 'font-size', shows( '13px' ), [ '', TITLE ] ).status, 'equal', 'the root shows 13px itself' );
	assert.equal( run( 'font-size', shows( '13px' ), [ '' ] ).status, 'equal' );
	assert.equal( run( 'font-size', ( slot ) => ( SEP === slot ? '16px' : '13px' ), [ '', SEP, TITLE ] ).status, 'equal', 'the root shows 13px: a later gap on the separator slot is not the root\'s' );
	const written = run( 'font-size', ( slot ) => ( TITLE === slot ? '20px' : '16px' ), [ '', TITLE ] );
	assert.equal( written.status, 'written', 'the title part shows another size: the setting carries the draft value' );
	assert.equal( written.slot, TITLE );
	const flex = run( 'row-gap', ( slot ) => ( '' === slot ? '9px' : '13px' ), [ '', TITLE ], { 1440: '13px', 768: '13px', 375: '13px' } );
	assert.equal( flex.status, 'equal', 'a property the root does not pass down keeps the verdict of the slot that shows it' );
} );
