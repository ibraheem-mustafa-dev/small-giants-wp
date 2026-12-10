// A node whose draft elements only a draft state shows (a tab's panel while that tab is chosen, `draftReveal`:
// lib/skeleton-propose.mjs) is read with the draft in that state: every target of the node (its element and each slot) carries the
// state, a slot's own reveal keeps its own, the origin map and the applier's pairs carry it, and a malformed one is refused.
// Tests marked MUST FAIL fail without the code they name.
import test from 'node:test';
import assert from 'node:assert/strict';
import { originMap, skeletonNodes, skeletonProblems, cleanTree } from '../lib/fill-skeleton.mjs';
import { pairsReport } from '../lib/apply-targets.mjs';
import { jobsFor } from '../lib/fill-read.mjs';

const state = { component: 'Root', keys: { tab: 'details' } };
const tree = () => [ { name: 'sgs/tab', attributes: {}, draftRef: { tpl: 'Root/427#0' }, draftReveal: state, draftSlots: { '.sgs-tab__title': { tpl: 'Root/428#0' }, '.sgs-tab__body': { tpl: 'Root/429#0' } }, draftSlotReveals: { '.sgs-tab__body': { component: 'Root', keys: { tab: 'details', other: 1 } } }, innerBlocks: [] } ];

test( 'MUST FAIL: every target of a node in a state carries the state, and a slot\'s own reveal wins', () => {
	const [ node ] = skeletonNodes( tree() );
	assert.deepEqual( node.targets.map( ( t ) => [ t.slot, t.reveal ] ), [ [ '', state ], [ '.sgs-tab__title', state ], [ '.sgs-tab__body', { component: 'Root', keys: { tab: 'details', other: 1 } } ] ] );
	assert.ok( jobsFor( skeletonNodes( tree() ) ).every( ( j ) => j.reveal ), 'the read jobs carry it, so lib/fill-read.mjs::readRevealed reads them with the draft in it' );
} );

test( 'MUST FAIL: the origin map and the applier\'s pairs carry the state, and the cleaned tree does not', () => {
	const nodes = skeletonNodes( tree() );
	const origin = originMap( nodes, [ 'cr-ref-1' ] );
	assert.deepEqual( origin[ 'cr-ref-1' ].reveal, state );
	assert.deepEqual( pairsReport( {}, origin ).pairs[ 0 ].reveal, state );
	assert.equal( 'draftReveal' in cleanTree( tree() )[ 0 ], false );
} );

test( 'negative control: a node in no state has no reveal anywhere, and a malformed draftReveal is a problem', () => {
	const plain = [ { name: 'sgs/tab', attributes: {}, draftRef: { tpl: 'Root/430#0' }, innerBlocks: [] } ];
	assert.ok( skeletonNodes( plain )[ 0 ].targets.every( ( t ) => undefined === t.reveal ) );
	assert.equal( pairsReport( {}, originMap( skeletonNodes( plain ), [ 'cr-ref-2' ] ) ).pairs[ 0 ].reveal, undefined );
	assert.deepEqual( skeletonProblems( tree() ).filter( ( p ) => /draftReveal/.test( p ) ), [] );
	for ( const bad of [ { component: 'Root' }, { component: 'Root', keys: {} }, { keys: { tab: 'a' } } ] ) {
		assert.ok( skeletonProblems( [ { ...plain[ 0 ], draftReveal: bad } ] ).some( ( p ) => /draftReveal must be the state that shows it/.test( p ) ), JSON.stringify( bad ) );
	}
} );
