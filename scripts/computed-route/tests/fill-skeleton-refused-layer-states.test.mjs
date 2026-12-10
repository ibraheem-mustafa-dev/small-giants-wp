// A pseudo-layer slot Fill does not read is taken off the skeleton (lib/fill-skeleton.mjs::dropRefusedLayers), and what the proposal
// wrote about that slot goes with it: the Eye Care product page's tabs nav draws an underline layer (".sgs-tabs__nav::after", state
// "current"), which was dropped from draftSlots and left in draftSlotStates, so the skeleton failed its own check ("draftSlotStates
// must name a draftSlots path") and Fill refused the surface. Tests marked MUST FAIL fail without the code they name.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dropRefusedLayers, skeletonProblems } from '../lib/fill-skeleton.mjs';

const tabs = ( extra = {} ) => ( [ { name: 'sgs/tabs', attributes: {}, draftRef: { tpl: 'Root/415#0' }, innerBlocks: [], draftSlots: { '.sgs-tabs__nav': { tpl: 'Root/416#0' }, '.sgs-tabs__nav::after': { tpl: 'Root/417#0' } }, draftSlotStates: { '.sgs-tabs__nav::after': 'current' }, ...extra } ] );

test( 'MUST FAIL: a refused pseudo layer takes its state and reveal with it, leaving a skeleton that passes its own check', () => {
	const tree = tabs( { draftSlotReveals: { '.sgs-tabs__nav::after': { component: 'Root', keys: { tab: { 1: true } } } } } );
	const said = dropRefusedLayers( tree );
	assert.equal( said.length, 1 );
	assert.deepEqual( Object.keys( tree[ 0 ].draftSlots ), [ '.sgs-tabs__nav' ] );
	assert.equal( tree[ 0 ].draftSlotStates, undefined );
	assert.equal( tree[ 0 ].draftSlotReveals, undefined );
	assert.deepEqual( skeletonProblems( tree ).filter( ( p ) => /draftSlotStates|draftSlotReveals/.test( p ) ), [] );
} );

test( 'negative controls: a state on a slot that stays is kept, and only the dropped slot\'s entry goes', () => {
	const tree = tabs( { draftSlotStates: { '.sgs-tabs__nav::after': 'current', '.sgs-tabs__nav': 'current' } } );
	dropRefusedLayers( tree );
	assert.deepEqual( tree[ 0 ].draftSlotStates, { '.sgs-tabs__nav': 'current' } );
	const layered = tabs( { draftLayers: { '.sgs-tabs__nav::after': [ { tpl: 'Root/417#0' } ] } } );
	assert.deepEqual( dropRefusedLayers( layered ), [] );
	assert.deepEqual( layered[ 0 ].draftSlotStates, { '.sgs-tabs__nav::after': 'current' } );
} );
