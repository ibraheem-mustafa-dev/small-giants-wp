// A basket line's name that carries one of its product's chosen attributes ("Zookies · 20 pack") writes that attribute and the
// name's wording to the shop's `sgs_cart_line_summary` option (data/part-look-modes.json, `from.nameCarries`); names that carry
// none write nothing.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { evaluateModes } from '../lib/part-look-modes.mjs';
import { siteOptionsOf } from '../lib/fill-part-look-modes.mjs';

const { blocks } = JSON.parse( fs.readFileSync( new URL( '../data/part-look-modes.json', import.meta.url ), 'utf8' ) );
const attribute = ( slug, ...terms ) => ( { slug, label: slug, options: terms.map( ( term ) => ( { term } ) ) } );
const PRODUCTS = [
	{ name: 'Zookies', attributes: [ attribute( 'pack-size', '8', '20', '40' ), attribute( 'base', 'Classic oat', 'Vegan oat' ) ] },
	{ name: 'Taster Trio', attributes: [] },
	{ name: 'Oat Loaf', attributes: [ attribute( 'weight', '400g', '800g' ) ] },
];
const run = ( block, part, ...names ) => {
	const rules = blocks[ block ].rules.filter( ( r ) => r.from?.nameCarries );
	const out = evaluateModes( { block, rules, rows: [], reads: { [ part ]: { 1440: names.map( ( text ) => ( { text, styles: {} } ) ) } }, catalogueProducts: PRODUCTS } );
	const [ option ] = siteOptionsOf( out.writes.map( ( w ) => ( { option: w.siteOption.option, key: w.siteOption.key, value: w.value, record: w.evidence } ) ) );
	return { value: option?.value ?? null, name: option?.option, gaps: out.gaps };
};

test( 'MUST FAIL: the attribute a line name carries, and how the name words it, are written', () => {
	const got = run( 'sgs/cart', 'item-name', 'Zookies · 20 pack', 'Taster Trio' );
	assert.equal( got.name, 'sgs_cart_line_summary' );
	assert.deepEqual( got.value, { nameAttribute: 'pa_pack-size', nameFormat: '{name} · {value} pack' } );
	assert.deepEqual( run( 'woocommerce/cart', 'line-item-name', 'Zookies · 8 pack', 'Zookies · 40 pack' ).value, { nameAttribute: 'pa_pack-size', nameFormat: '{name} · {value} pack' } );
	assert.deepEqual( run( 'sgs/cart', 'item-name', 'Oat Loaf (800g loaf)' ).value, { nameAttribute: 'pa_weight', nameFormat: '{name} ({value} loaf)' } );
} );

test( 'negative control: names that carry no attribute of their product write nothing', () => {
	for ( const names of [ [ 'Zookies', 'Taster Trio' ], [ 'Taster Trio · 20 pack' ], [ 'Zookies · 200 pack' ], [ 'Unknown thing · 20 pack' ] ] ) {
		assert.equal( run( 'sgs/cart', 'item-name', ...names ).value, null, names.join() );
	}
} );

test( 'negative control: two names that word the attribute differently write nothing and say so', () => {
	const got = run( 'sgs/cart', 'item-name', 'Zookies · 20 pack', 'Zookies, 8 cookies' );
	assert.equal( got.value, null );
	assert.ok( got.gaps.length );
} );
