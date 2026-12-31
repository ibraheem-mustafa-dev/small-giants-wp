// A value the block's default holds at the read width only is checked just below the draft's step (lib/fill-below-step.mjs):
// where the default changes before the step, the draft's value is written for the draft's own range.
import test from 'node:test';
import assert from 'node:assert/strict';
import { belowStepWrites, heldUpToStep } from '../lib/fill-below-step.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const db = openDb( fixtureDb( {
	blocks: [ { slug: 'sgs/bar', title: 'Bar', category: 'sgs', type: 'dynamic' }, { slug: 'sgs/tiers', title: 'Tiers', category: 'sgs', type: 'dynamic' } ],
	block_attributes: [ { block_slug: 'sgs/tiers', attr_name: 'buttonWidth', css_property: 'width', css_element: null, attr_type: 'object', tier_shape: 'tier_object', is_responsive: 1, role: 'layout' } ],
} ) );

function world( block, row = {}, at = 768 ) {
	const flat = [ { name: block, attributes: {}, ref: 'n0' } ];
	const nodes = [ { index: 0, name: block, parent: null, children: [], targets: [ { id: '0:.go', index: 0, slot: '.go', finder: 'x' } ] } ];
	const settled = [ { node: 'n0', block, slot: '.go', property: 'width', value: '100%', widths: [ 375 ], reason: 'equal', baseline: 'calibrated-default', ...row } ];
	const steps = at ? [ { node: 'n0', slot: '.go', prop: 'width', at } ] : [];
	return { flat, nodes, settled, steps, refOf: ( n ) => n.ref };
}
// The default fills the row under `below` and is its own width from there.
const measureWith = ( below, asked = [] ) => ( block, client, widths ) => {
	asked.push( widths );
	return { elements: { '.go': Object.fromEntries( widths.map( ( w ) => [ w, { width: w < below ? '100%' : 'auto' } ] ) ) } };
};
const run = ( w, measure ) => belowStepWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, db, settled: w.settled, steps: w.steps, client: 'x', calFor: () => ( { settings: { buttonWidth: { slot: '.go' } } } ), measure } );

test( 'MUST FAIL without the check: a default that stops filling under 600px is written up to the draft step at 768', () => {
	const w = world( 'sgs/bar' );
	const asked = [];
	const r = run( w, measureWith( 600, asked ) );
	assert.deepEqual( asked, [ [ 375, 767 ] ] );
	assert.match( w.flat[ 0 ].attributes.sgsCustomCss, /@media \(max-width: 767px\) \{ .*\.go[^{]*\{ width: 100%; \} \}/ );
	assert.equal( r.writes[ 0 ].how, 'width-gate' );
	assert.deepEqual( r.writes[ 0 ].widths, [ 375 ] );
	assert.equal( r.writes[ 0 ].covers, 'width' );
} );

test( 'a setting that paints the element holds the mobile range', () => {
	const w = world( 'sgs/tiers' );
	run( w, measureWith( 600 ) );
	assert.deepEqual( w.flat[ 0 ].attributes.buttonWidth, { mobile: '100%' } );
	assert.equal( w.flat[ 0 ].attributes.sgsCustomCss, undefined );
} );

test( 'negative control: a default that holds up to the step writes nothing', () => {
	const w = world( 'sgs/bar' );
	assert.deepEqual( run( w, measureWith( 768 ) ).writes, [] );
	assert.deepEqual( w.flat[ 0 ].attributes, {} );
} );

test( 'negative control: no step, another source or a state asks for no measurement', () => {
	for ( const w of [ world( 'sgs/bar', {}, 0 ), world( 'sgs/bar', { baseline: 'theme' } ), world( 'sgs/bar', { state: 'hover' } ) ] ) {
		assert.deepEqual( heldUpToStep( w.settled, w.steps ), [] );
		const asked = [];
		assert.deepEqual( run( w, measureWith( 600, asked ) ).writes, [] );
		assert.deepEqual( asked, [] );
	}
} );

test( 'a step within 5% of a tier is checked at the tier, and an unmeasured default is reported and left', () => {
	const w = world( 'sgs/bar', {}, 752 );
	assert.equal( heldUpToStep( w.settled, w.steps )[ 0 ].at, 768 );
	const r = run( w, () => ( { missing: 'not measured' } ) );
	assert.deepEqual( r.writes, [] );
	assert.match( r.notes[ 0 ], /^not measured; / );
} );
