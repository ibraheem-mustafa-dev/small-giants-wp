// An item's own text colour (a link painted its own colour inside one list, Spec 48 FR-48-82, Spec 02 FR-2-53) is written the way
// every colour of the site is: the palette token the site's snapshot carries for it, else the hex (Spec 32 FR-32-29)
// (lib/fill-item-colours.mjs). The item key is found by its framework DB role, never by name. Contacts no site (tools/run-tests.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { itemOwnColourWrites, itemTextColourWrites } from '../lib/fill-item-colours.mjs';

// The `array_item_schema` rows this pass reads: sgs/icon-list holds a `textColour` item key of role colour-text.
const ROWS = [ { block_slug: 'sgs/icon-list', array_attr: 'items', field_key: 'textColour', role: 'colour-text' } ];
const db = { prepare: () => ( { all: ( block, role ) => ROWS.filter( ( r ) => r.block_slug === block && r.role === role ) } ) };
const snapshot = { palette: [ { slug: 'success', colour: { r: 27, g: 127, b: 67, a: 1 } }, { slug: 'ink', colour: { r: 20, g: 20, b: 20, a: 1 } } ] };

function run( items, { block = 'sgs/icon-list', snap = snapshot, rows = ROWS } = {} ) {
	ROWS.length = 0;
	ROWS.push( ...rows );
	const flat = [ { name: block, attributes: { items }, ref: 'n0' } ];
	const r = itemTextColourWrites( { nodes: [ { index: 0, name: block } ], flat, refOf: ( n ) => n.ref, db, snapshot: snap } );
	return { r, items: flat[ 0 ].attributes.items };
}
const keep = [ ...ROWS ];

test( 'MUST FAIL: an item colour the draft spells as rgb() is written as the palette token the site carries for it', () => {
	const { r, items } = run( [ { text: 'Contact' }, { text: 'WhatsApp me', textColour: 'rgb(27, 127, 67)' } ], { rows: keep } );
	assert.deepEqual( items.map( ( i ) => i.textColour ?? null ), [ null, 'success' ] );
	assert.equal( r.writes.length, 1 );
	assert.equal( r.writes[ 0 ].attr, 'items' );
	assert.equal( r.writes[ 0 ].how, 'content' );
	assert.deepEqual( r.unmapped, [] );
} );

test( 'MUST FAIL: a colour no token carries is written as a hex, in one spelling', () => {
	const { items } = run( [ { text: 'a', textColour: 'rgb(1, 2, 3)' } ], { rows: keep } );
	assert.equal( items[ 0 ].textColour, '#010203' );
} );

test( 'negative control: a value that is no solid colour is left as it stands and listed', () => {
	const { r, items } = run( [ { text: 'a', textColour: 'inherit' }, { text: 'b', textColour: 'rgba(0, 0, 0, 0)' } ], { rows: keep } );
	assert.deepEqual( items.map( ( i ) => i.textColour ), [ 'inherit', 'rgba(0, 0, 0, 0)' ] );
	assert.equal( r.unmapped.length, 2 );
	assert.equal( r.writes.length, 0 );
} );

test( 'negative control: items holding no colour, a block with no colour-text key and a list that is no array write nothing', () => {
	assert.equal( run( [ { text: 'a' }, { text: 'b' } ], { rows: keep } ).r.writes.length, 0 );
	assert.equal( run( [ { text: 'a', textColour: 'rgb(27, 127, 67)' } ], { rows: [] } ).r.writes.length, 0 );
	assert.equal( run( 'x', { rows: keep } ).r.writes.length, 0 );
	assert.equal( run( [ { text: 'a', textColour: '#1B7F43' } ], { block: 'sgs/other', rows: keep } ).r.writes.length, 0 );
} );

test( 'negative control: a colour already in the written form is not written again', () => {
	const again = run( [ { text: 'a', textColour: 'success' } ], { rows: keep } );
	assert.deepEqual( [ again.r.writes.length, again.r.unmapped.length ], [ 0, 0 ], 'a palette slug is the written form' );
} );

const CIRCLE = '.sgs-icon-list > .sgs-icon-list__item:nth-of-type(N) > .sgs-icon-list__icon';
const clash = ( n, value, more = {} ) => ( { node: 'n0', block: 'sgs/icon-list', slot: CIRCLE.replace( 'N', n ), value: JSON.stringify( value ), reason: 'conflict: iconBackgroundColour (one setting, two elements): background-color differs at every tier; the setting keeps the first value', ...more } );
function own( unmapped, { role = 'color', items = [ { text: 'a' }, { text: 'b' }, { text: 'c' } ] } = {} ) {
	const flat = [ { name: 'sgs/icon-list', attributes: { items, iconBackgroundColour: 'pink' }, ref: 'n0' } ];
	const dbOwn = { prepare: () => ( { all: ( block, asked ) => ( asked === role ? [ { array_attr: 'items', field_key: 'iconBackgroundColour' } ] : [] ) } ) };
	const r = itemOwnColourWrites( { nodes: [ { index: 0, name: 'sgs/icon-list' } ], flat, refOf: ( n ) => n.ref, db: dbOwn, unmapped } );
	return { r, items: flat[ 0 ].attributes.items };
}

test( 'MUST FAIL: items whose circle differs from the first take their own colour, and the conflict is answered', () => {
	const rows = [ clash( 2, 'yellow' ), clash( 3, 'paper' ) ];
	const { r, items } = own( rows );
	assert.deepEqual( items.map( ( i ) => i.iconBackgroundColour ?? null ), [ null, 'yellow', 'paper' ] );
	assert.deepEqual( [ r.writes.length, r.writes[ 0 ].attr, r.answered.length ], [ 1, 'items', 2 ] );
} );

test( 'negative control: a conflict at some widths only, another block\'s row, a hover row, an item that is not there and a setting no item holds are left listed', () => {
	const some = clash( 2, 'yellow', { reason: 'conflict: iconBackgroundColour (one setting, two elements): differs at 375; the setting keeps the first value' } );
	for ( const row of [ some, clash( 2, 'yellow', { block: 'sgs/other' } ), clash( 2, 'yellow', { state: 'hover' } ), clash( 9, 'yellow' ) ] ) {
		assert.deepEqual( [ own( [ row ] ).r.writes.length, own( [ row ] ).r.answered.length ], [ 0, 0 ] );
	}
	assert.equal( own( [ clash( 2, 'yellow' ) ], { role: 'text-content' } ).r.writes.length, 0 );
	assert.equal( own( [ clash( 2, 'yellow' ) ], { items: [ { text: 'a' }, { text: 'b', iconBackgroundColour: 'ink' } ] } ).items[ 1 ].iconBackgroundColour, 'ink' );
} );
