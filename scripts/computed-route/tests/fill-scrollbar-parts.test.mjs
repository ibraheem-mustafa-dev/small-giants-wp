// A bar the draft styles through the `::-webkit-scrollbar` parts alone is one box's own: saved on the block that holds it,
// with the draft's one thickness on the site (lib/fill-scrollbar.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { scrollbarPatch } from '../lib/fill-scrollbar.mjs';
import { openDb } from '../lib/db.mjs';

const SNAPSHOT = { roles: {}, palette: [], spacing: [], fontSizes: [], fontFamilies: [] };
const PARTS = { thumb: 'rgb(218, 220, 224)', track: 'rgb(241, 243, 244)', hover: 'rgb(189, 193, 198)', width: '', height: '8px', thumbRadius: '4px', trackRadius: '4px', thumbBorder: null };
const db = openDb();

const run = ( blocks, site = {} ) => {
	const flat = blocks.map( ( [ name ] ) => ( { name, attributes: {}, innerBlocks: [] } ) );
	const nodes = blocks.map( ( [ name ], index ) => ( { index, name, targets: [ { id: `t${ index }`, slot: '' } ] } ) );
	const reads = { widths: { 1440: Object.fromEntries( blocks.map( ( [ , parts ], i ) => [ `t${ i }`, { scrollbarParts: parts } ] ) ) } };
	return { ...scrollbarPatch( { nodes, flat, refOf: ( n ) => n.name, reads, snapshot: SNAPSHOT, site, db } ), flat };
};

test( 'MUST FAIL: a row styled by the scrollbar parts keeps its thumb, track and pointed-at thumb on its block', () => {
	const out = run( [ [ 'sgs/container', PARTS ], [ 'sgs/google-reviews', PARTS ] ] );
	const reviews = out.flat[ 1 ].attributes;
	assert.equal( String( reviews.scrollbarColour ).toLowerCase(), '#dadce0' );
	assert.match( reviews.sgsCustomCss, /& \.sgs-google-reviews__list::-webkit-scrollbar-track \{ background-color: #f1f3f4; border-radius: 4px; \}/i );
	assert.match( reviews.sgsCustomCss, /::-webkit-scrollbar-thumb \{ border: 0; border-radius: 4px; \}/ );
	assert.match( reviews.sgsCustomCss, /::-webkit-scrollbar-thumb:hover \{ background-color: #bdc1c6; \}/i );
	assert.equal( out.patch.settings.custom.scrollbar.thinWidth, '8px' );
	assert.deepEqual( out.flat[ 0 ].attributes, {}, 'a box with no scrollbar setting is left' );
	assert.deepEqual( out.unmapped, [] );
} );

test( 'the site thumb colour is never taken from one box, and nothing is written where the draft states no parts', () => {
	assert.equal( run( [ [ 'sgs/google-reviews', PARTS ] ] ).patch.settings.custom.scrollbar.thumb, undefined );
	const none = run( [ [ 'sgs/google-reviews', null ] ] );
	assert.deepEqual( [ none.patch, none.writes ], [ {}, [] ] );
} );

test( 'two thicknesses make a row and no site width; a bar no block can hold is named', () => {
	const out = run( [ [ 'sgs/google-reviews', PARTS ], [ 'sgs/container', { ...PARTS, thumb: 'rgb(1, 2, 3)', height: '6px' } ] ] );
	assert.equal( out.patch.settings, undefined );
	assert.equal( out.unmapped.length, 2 );
} );
