// lib/apply-partners.mjs::partners: a typed field is the partner of the field that asks for the same thing, whether its hint or label is
// written inside the box, over it or nowhere on the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { partners } from '../lib/apply-partners.mjs';
import { spaceDiffs } from '../lib/apply-space.mjs';

// A checkout: the draft writes each hint inside its box, the shop floats a label over an empty one.
const checkout = JSON.parse( fs.readFileSync( new URL( './fixtures/space-asked-fields.json', import.meta.url ), 'utf8' ) );
const listed = ( r ) => r.items.map( ( it, i ) => ( { ...it, i, no: it.no ?? i, region: 'page', name: `${ it.kind }:${ it.name }` } ) );
const asked = ( { draft, clone } ) => partners( listed( draft ), listed( clone ), [ draft.root, clone.root ] ).pairs.filter( ( [ d ] ) => 'field' === d.kind && ! d.cue.startsWith( 'type=' ) ).map( ( [ d, c ] ) => [ d.cue, c.cue ] );

test( 'MUST FAIL: each box the shop draws empty is paired with the draft box that asks for the same thing', () => {
	assert.deepEqual( asked( checkout ), [ 'Email', 'Mobile — so I can WhatsApp you updates', 'First name', 'Last name', 'Address', 'Town or city', 'Postcode' ].map( ( cue ) => [ cue, cue ] ) );
} );

test( 'MUST FAIL: the space between the phone box and the tick box under it is compared', () => {
	const space = spaceDiffs( checkout.draft, checkout.clone ).fix.find( ( s ) => s.said.endsWith( '> field:' ) );
	assert.equal( Math.round( space?.delta ), -2 );
} );

test( 'control: a box asking for something the other side never asks for stays unpaired', () => {
	const pairs = asked( checkout );
	for ( const cue of [ 'Card number', 'MM / YY', 'CVC' ] ) {
		assert.ok( ! pairs.some( ( [ d ] ) => d === cue ), cue );
	}
} );

// A booking form of another shape: labels far from their boxes in the clone, two boxes for a guest's name, the boxes in another order.
const box = ( cue, y, shown = '' ) => ( { kind: 'field', name: shown, cue, label: '', x: 0, y, w: 300, h: 40 } );
const side = ( ...items ) => ( { root: { x: 0, y: 0, w: 300, h: 900 }, items } );

test( 'MUST FAIL: invented: boxes in another order are paired by what they ask for, two alike in page order', () => {
	const draft = side( box( 'Party size', 0, 'Party size' ), box( 'Guest name', 60, 'Guest name' ), box( 'Guest name', 120, 'Guest name' ) );
	const clone = side( box( 'Guest name', 400 ), box( 'guest name', 460 ), box( 'Party size', 520 ) );
	const pairs = partners( listed( draft ), listed( clone ) ).pairs.map( ( [ d, c ] ) => [ d.y, c.y ] ).sort( ( a, b ) => a[ 0 ] - b[ 0 ] );
	assert.deepEqual( pairs, [ [ 0, 520 ], [ 60, 400 ], [ 120, 460 ] ] );
} );

test( 'control: invented: an uneven count and a box with its type alone are left to place', () => {
	const draft = side( box( 'Guest name', 0 ), box( 'type=date', 60 ) );
	const clone = side( box( 'Guest name', 660 ), box( 'Guest name', 0 ), box( 'type=date', 720 ), box( 'type=date', 60 ) );
	assert.deepEqual( partners( listed( draft ), listed( clone ) ).pairs.map( ( [ d, c ] ) => [ d.y, c.y ] ).sort( ( a, b ) => a[ 0 ] - b[ 0 ] ), [ [ 0, 0 ], [ 60, 60 ] ] );
} );
