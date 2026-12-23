// A drawer whose sums print a whole amount with its pence ("£5.00") keeps pennies on them (`panelKeepPennies` on sgs/cart,
// data/part-look-modes.json), so a shop that drops ".00" from product prices does not drop it from the drawer's sums. Sums that
// print a whole amount bare, or no whole amount, write nothing.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { evaluateModes } from '../lib/part-look-modes.mjs';

const { rules } = JSON.parse( fs.readFileSync( new URL( '../data/part-look-modes.json', import.meta.url ), 'utf8' ) ).blocks[ 'sgs/cart' ];
const run = ( { lines = [], subtotal = [] } ) => evaluateModes( {
	block: 'sgs/cart', rules, rows: rules.map( ( r ) => ( { attr_name: r.setting } ) ),
	reads: { 'item-price': { 1440: lines.map( ( text ) => ( { text, styles: {} } ) ) }, subtotalValue: { 1440: subtotal.map( ( text ) => ( { text, styles: {} } ) ) } },
} ).writes.find( ( w ) => 'panelKeepPennies' === w.attr )?.value;

test( 'MUST FAIL: sums printing a whole amount with its pence keep pennies', () => {
	assert.equal( run( { lines: [ '£21.50', '£5.00' ], subtotal: [ '£26.50' ] } ), true );
	assert.equal( run( { lines: [ '12,50 €' ], subtotal: [ '30.00€' ] } ), true );
} );

test( 'negative control: sums that print a whole amount bare write nothing', () => {
	assert.equal( run( { lines: [ '£89' ], subtotal: [ '£89' ] } ), undefined );
	assert.equal( run( { lines: [ '£5.00' ], subtotal: [ '£5' ] } ), undefined );
} );

test( 'negative control: sums with no whole amount, or no sums, write nothing', () => {
	assert.equal( run( { lines: [ '£21.50' ], subtotal: [ '£26.50' ] } ), undefined );
	assert.equal( run( {} ), undefined );
} );
