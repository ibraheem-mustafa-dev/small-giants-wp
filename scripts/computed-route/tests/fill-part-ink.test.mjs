// The colour of a box of words no calibrated element stands for (lib/fill-part-ink.mjs): the pending line saves it in its
// setting, any other box on its class in the block's Custom CSS. MUST FAIL where the rows stay unmapped elements.
import test from 'node:test';
import assert from 'node:assert/strict';
import { partInkWrites } from '../lib/fill-part-ink.mjs';

const SKIP = '.sgs-choice-flow__skip';
const LINE = '.sgs-choice-flow__summary-lines li.is-pending';
const reads = ( by ) => ( { widths: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, Object.fromEntries( Object.entries( by ).map( ( [ id, c ] ) => [ id, { styles: { color: Array.isArray( c ) ? c[ [ 375, 768, 1440 ].indexOf( w ) ] : c } } ] ) ) ] ) ) } );
const run = ( targets, colours, declared = () => true ) => {
	const node = { name: 'sgs/choice-flow', attributes: {} };
	const unmapped = targets.map( ( t ) => ( { node: 'n0', block: node.name, slot: t.slot, property: '(element)', value: '{}', reason: 'unmapped-element' } ) );
	const out = partInkWrites( { nodes: [ { index: 0, name: node.name, targets } ], flat: [ node ], refOf: () => 'n0', reads: reads( colours ), unmapped, snapshot: null, declares: declared } );
	return { node, out };
};

test( 'a box with a setting saves the colour there; one without takes it on its class, and its rows are answered', () => {
	const { node, out } = run( [ { id: 'a', slot: LINE }, { id: 'b', slot: SKIP } ], { a: 'rgb(139, 132, 120)', b: 'rgb(107, 101, 94)' } );
	assert.equal( node.attributes.summaryMutedLineColour, 'rgb(139, 132, 120)' );
	assert.equal( node.attributes.sgsCustomCss, `& ${ SKIP }{color:rgb(107, 101, 94);}` );
	assert.ok( node.attributes.sgsCustomCssId );
	assert.deepEqual( out.unmapped, [] );
	assert.equal( out.answered.length, 2 );
} );

test( 'a colour that differs on a narrower screen takes that width\'s own rule', () => {
	const { node } = run( [ { id: 'b', slot: SKIP } ], { b: [ 'rgb(1, 2, 3)', 'rgb(4, 5, 6)', 'rgb(4, 5, 6)' ] } );
	assert.equal( node.attributes.sgsCustomCss, `& ${ SKIP }{color:rgb(4, 5, 6);} @media (max-width: 767px) { & ${ SKIP }{color:rgb(1, 2, 3);} }` );
} );

test( 'negative control: a calibrated element, a state and a block without the attribute are left alone', () => {
	for ( const [ targets, declared ] of [
		[ [ { id: 'a', slot: '.sgs-choice-flow__skip-button' } ] ],
		[ [ { id: 'a', slot: SKIP, state: 'hover' } ] ],
		[ [ { id: 'a', slot: SKIP } ], () => false ],
	] ) {
		const { node, out } = run( targets, { a: 'rgb(1, 2, 3)' }, declared );
		assert.deepEqual( node.attributes, {} );
		assert.equal( out.writes.length, 0 );
		assert.equal( out.unmapped.length, 1 );
	}
} );
