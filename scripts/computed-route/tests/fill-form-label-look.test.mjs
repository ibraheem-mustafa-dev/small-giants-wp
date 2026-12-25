// The form's label settings follow the labels and group questions the draft draws (lib/fill-form-behaviour.mjs::labelLookWrites).
import test from 'node:test';
import assert from 'node:assert/strict';
import { labelLookWrites } from '../lib/fill-form-behaviour.mjs';

const at = ( size, weight = '700', colour = 'rgb(58, 46, 38)' ) => ( { size, weight, colour } );
const views = ( d, t = d, m = t ) => ( { desktop: d, tablet: t, mobile: m } );
const has = () => true;
const run = ( o ) => Object.fromEntries( labelLookWrites( { has, ...o } ).map( ( w ) => [ w.attr, w.value ] ) );

test( 'agreeing labels and questions give the label settings alone', () => {
	const w = run( { labels: [ views( at( 13.5 ) ), views( at( 13.5 ) ) ], legends: [ views( at( 13.5 ) ) ] } );
	assert.deepEqual( w, { labelColour: '#3A2E26', labelFontSize: { desktop: 13.5 }, labelFontWeight: '700' } );
} );

test( 'a question drawn another way takes the legend settings', () => {
	const w = run( { labels: [ views( at( 13 ), at( 13 ), at( 12 ) ) ], legends: [ views( at( 15 ) ) ] } );
	assert.deepEqual( w.labelFontSize, { desktop: 13, mobile: 12 } );
	assert.deepEqual( w.legendFontSize, { desktop: 15 } );
} );

test( 'labels that disagree, or none drawn, write nothing; a saved value is not written again', () => {
	assert.deepEqual( run( { labels: [ views( at( 13 ) ), views( at( 14 ) ) ] } ), {} );
	assert.deepEqual( run( {} ), {} );
	assert.deepEqual( run( { labels: [ views( at( 13 ) ) ], attributes: { labelFontSize: { desktop: 13 }, labelFontWeight: '700', labelColour: '#3A2E26' } } ), {} );
} );
