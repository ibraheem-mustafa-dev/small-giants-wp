// A selector list inside `:is()`, `:not()`, `:where()` or `:has()` is one selector; a comma outside them starts a second one.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { safeSlot } from '../lib/fill-width-ladder.mjs';
import { layoutProps, partCssWrites } from '../lib/fill-part-css.mjs';

const { rules } = JSON.parse( fs.readFileSync( new URL( './fixtures/layout-selector-list.json', import.meta.url ), 'utf8' ) );
const [ alone, afterEither ] = rules;
const db = { prepare: ( sql ) => ( { get: () => 1, all: () => [], run: () => {}, sql } ) };
const write = ( made ) => partCssWrites( { looks: [], layouts: [ { surface: 's', block: 'sgs/x', rules: made } ], nodes: [ { name: 'sgs/x', index: 0, parent: null, targets: [] } ], flat: [ { name: 'sgs/x', attributes: {} } ], refOf: () => 'n1', reads: { widths: {} }, db, unmapped: [], sheet: () => [] } );

test( 'MUST FAIL: a rule naming either of two boxes is written', () => {
	assert.match( afterEither.sel, /^:is\([^)]*, / );
	assert.deepEqual( layoutProps( afterEither ), [ { property: 'margin-top', values: { 375: '-19px', 768: '-19px', 1440: '-19px' } } ] );
	assert.ok( write( rules ).rules.some( ( r ) => r.css.includes( `& ${ afterEither.sel }` ) ) );
} );

test( 'a rule with one selector is written as before', () => {
	assert.equal( layoutProps( alone ).length, 1 );
} );

test( 'a comma outside the brackets of a list is refused, and the report says which rule', () => {
	const two = { sel: '.sgs-x__a, .sgs-x__b', css: { 1440: { gap: '4px' } } };
	assert.deepEqual( layoutProps( two ), [] );
	const got = write( [ two ] );
	assert.equal( got.rules.length, 0 );
	assert.match( got.notes.join( '\n' ), /the arrangement of \.sgs-x__a, \.sgs-x__b is not written/ );
} );

test( 'lists nest, and a list closed does not cover a comma after it', () => {
	[ '.list:where(h2, h3):has(> a:not(:nth-child(2), .x), > b) + p', ':not(.a, .b) > :is(.c, .d)' ].forEach( ( sel ) => assert.equal( safeSlot( sel ), true, sel ) );
	[ ':is(.a), .b', '.a:not(.b),.c', ':nth-child(1, 2)', '.a, .b', ':is(.a, .b) { color: red' ].forEach( ( sel ) => assert.equal( safeSlot( sel ), false, sel ) );
} );
