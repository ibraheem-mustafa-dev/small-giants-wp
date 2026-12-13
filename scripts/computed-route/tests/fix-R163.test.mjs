// R163: a lone header label (a trust bar holding one badge) takes its grid item's justify-self (end) as the bar's Justify content,
// through the equivalence tier (lib/fill-equivalents.mjs::fillEquivalent; property_equivalents row justify-self -> justify-content,
// hop self, condition sole-child). Today no seed row exists, so Fill refuses it ("no setting for justify-self") and the bar keeps
// flex-start. A bar holding two badges aligns by its own row and is never written from one item's justify-self.
// Clone side unverified (Mama's checkout header): this tests the equivalence tier on the real seed file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { fillEquivalent } from '../lib/fill-equivalents.mjs';

const SEED = JSON.parse( readFileSync( fileURLToPath( new URL( '../../../plugins/sgs-blocks/scripts/data/property-equivalents.json', import.meta.url ) ), 'utf8' ) ).rows;
// property_equivalents answered from the seed file the framework DB is seeded from (the hooks below stand in for the resolver).
const db = { prepare: () => ( { all: ( p ) => SEED.filter( ( r ) => r.draft_property === p ).sort( ( a, b ) => a.setting_property.localeCompare( b.setting_property ) ) } ) };

const bar = ( items ) => ( {
	db,
	nodes: [ { index: 0, name: 'sgs/trust-bar', parent: null, children: [] } ],
	flat: [ { attributes: { items } } ],
	calFor: () => ( { settings: { justifyContent: { property: 'justify-content', slot: '', slots: [ '' ], state: null } } } ),
	reads: { widths: { 1440: { '0:': { styles: { 'justify-self': 'end' }, rect: { h: 40 } } } } },
	snaps: [],
	out: { writes: [] },
} );
function hooks() {
	const calls = { resolve: [], apply: [] };
	return { calls, h: {
		baselineFn: () => () => undefined,
		apply: ( st, rec, ref, target, prop, res ) => calls.apply.push( { prop, how: res.how } ),
		resolve: ( c ) => {
			calls.resolve.push( c );
			return { status: 'written', slot: c.slots[ 0 ], writes: [ { attr: 'justifyContent', value: c.draft[ 1440 ] } ], included: c.draft };
		},
	} };
}

test( 'MUST FAIL: a trust bar holding one badge takes the draft\'s justify-self end as its justify-content (equivalent:self)', () => {
	const st = bar( [ { label: 'Secure checkout' } ] );
	const x = hooks();
	const res = fillEquivalent( st, st.nodes[ 0 ], { slot: '', id: '0:' }, 'justify-self', { 1440: 'end' }, x.h );
	assert.equal( res?.status, 'written', `fillEquivalent returned ${ JSON.stringify( res ) } for a lone label's justify-self: end; expected a write of justify-content` );
	assert.equal( x.calls.resolve[ 0 ].prop, 'justify-content' );
	assert.deepEqual( x.calls.apply, [ { prop: 'justify-self', how: 'equivalent:self' } ] );
} );

test( 'negative control: a bar holding two badges is never written from one item\'s justify-self', () => {
	const st = bar( [ { label: 'Secure checkout' }, { label: 'Free delivery' } ] );
	const x = hooks();
	const res = fillEquivalent( st, st.nodes[ 0 ], { slot: '', id: '0:' }, 'justify-self', { 1440: 'end' }, x.h );
	assert.notEqual( res?.status, 'written' );
	assert.equal( x.calls.apply.length, 0 );
} );
