// A basket line's remove control the draft words ("Remove") names that word in `sgsItemRemoveWord` (data/part-look-modes.json),
// so WooCommerce's bin icon reads as the draft's words; a control the draft draws as a picture alone writes nothing.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { evaluateModes } from '../lib/part-look-modes.mjs';

const { rules } = JSON.parse( fs.readFileSync( new URL( '../data/part-look-modes.json', import.meta.url ), 'utf8' ) ).blocks[ 'woocommerce/cart' ];
const run = ( ...words ) => evaluateModes( {
	block: 'woocommerce/cart', rules, rows: rules.map( ( r ) => ( { attr_name: r.setting } ) ),
	reads: words.length ? { 'line-item-remove': { 1440: words.map( ( text ) => ( { text, styles: {} } ) ) } } : {},
} );
const word = ( out ) => out.writes.find( ( w ) => 'sgsItemRemoveWord' === w.attr )?.value;

test( 'MUST FAIL: the draft\'s own remove word is written', () => {
	assert.equal( word( run( 'Remove', 'Remove' ) ), 'Remove' );
	assert.equal( word( run( 'Take out' ) ), 'Take out' );
} );

test( 'negative control: a draft with no worded remove control writes no word', () => {
	assert.equal( word( run() ), undefined );
} );

test( 'negative control: lines that say different things name no one word', () => {
	const out = run( 'Remove', 'Bin it' );
	assert.equal( word( out ), undefined );
	assert.ok( out.gaps.some( ( g ) => 'sgsItemRemoveWord' === g.setting ) );
} );
