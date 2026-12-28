// A block drawn two ways the node cannot tell apart (a paint state marked `unsure`): no value is judged equal where they differ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calibrationForNode } from '../lib/paint-state.mjs';
import { baselineSourceFn } from '../lib/fill-resolve-state.mjs';

const paint = ( extra ) => ( { '1440': { _tag: 'span', color: 'rgb(0, 0, 0)', 'padding-top': '0px', ...extra } } );
const cal = {
	elements: { '.sgs-card__price': paint( { 'line-height': '27px' } ) },
	paintStates: { options: { unsure: true, elements: { '.sgs-card__price': paint( { 'line-height': '18px', '_own:line-height': '18px', 'padding-top': '4px' } ) } } },
};
const node = { attributes: {}, innerBlocks: [] };
const rec = { index: 0, name: 'sgs/card', parent: null, targets: [] };
const st = { page: () => ( { own: () => false, value: () => undefined } ), nodes: [], flat: [ node ], reads: null, shown: new Map() };

test( 'a property the two ways draw otherwise has no baseline, and a property they share keeps it', () => {
	const view = calibrationForNode( cal, node );
	assert.equal( view.paintState, undefined );
	assert.deepEqual( view.unsure[ '.sgs-card__price' ][ '1440' ].sort(), [ 'line-height', 'padding-top' ] );
	assert.deepEqual( baselineSourceFn( st, rec, view, 'line-height' )( '.sgs-card__price', 1440 ), { value: undefined, source: 'context-unsure-look' } );
	assert.deepEqual( baselineSourceFn( st, rec, view, 'padding-top' )( '.sgs-card__price', 1920 ), { value: undefined, source: 'context-unsure-look' } );
	assert.equal( view.elements[ '.sgs-card__price' ][ '1440' ].color, 'rgb(0, 0, 0)' );
	assert.notEqual( baselineSourceFn( st, rec, view, 'color' )( '.sgs-card__price', 1440 ).source, 'context-unsure-look' );
} );

test( 'a block with one way of drawing is judged as before', () => {
	const one = { elements: cal.elements };
	const view = calibrationForNode( one, node );
	assert.equal( view.unsure, undefined );
	assert.notEqual( baselineSourceFn( st, rec, view, 'line-height' )( '.sgs-card__price', 1440 ).source, 'context-unsure-look' );
} );
