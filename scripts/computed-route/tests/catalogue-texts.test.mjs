// Spec 48 FR-48-116: the product page's texts that change from product to product (lib/catalogue-texts.mjs). A text the same at
// every product is static, one a catalogue field prints at every product is bound to that field, one no field prints is a per-product
// meta, and one missing at some product is never bound. Tests marked MUST FAIL fail on the module before the rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyTexts, metaKeyOf, renderings, textsFromRows, textsOf, varyingPart, withTexts } from '../lib/catalogue-texts.mjs';

const products = [
	{ draftId: '1', brand: 'Ray-Ban', code: 'RB3025', facets: { style: [ 'Pilot' ], gender: [ 'Women', 'Men' ] } },
	{ draftId: '2', brand: 'Gucci', code: 'GG0034', facets: { style: [ 'Cat-eye' ], gender: [ 'Women' ] } },
];
const ids = [ '1', '2' ];

test( 'MUST FAIL: a text the same at every product is static, one a catalogue field prints at every product is bound to it', () => {
	const rows = classifyTexts( { ids, products, reads: {
		'Root/1#0': [ 'In stock', 'In stock' ],
		'Root/2#0': [ 'Ray-Ban', 'Gucci' ],
		'Root/3#0': [ 'RB3025', 'GG0034' ],
		'Root/4#0': [ 'Pilot', 'Cat-eye' ],
		'Root/5#0': [ 'Women, Men', 'Women' ],
	} } );
	assert.deepEqual( rows.map( ( r ) => [ r.key, r.kind, r.field ] ), [ [ 'Root/2#0', 'bound', 'brand' ], [ 'Root/3#0', 'bound', 'meta._sgs_code' ], [ 'Root/4#0', 'bound', 'attribute.pa_style' ], [ 'Root/5#0', 'bound', 'attribute.pa_gender' ] ] );
} );

test( 'MUST FAIL: a text that no field prints at every product is a per-product meta holding each product\'s own text', () => {
	const rows = classifyTexts( { ids, products, reads: { 'Root/432#2': [ '58 mm', '52 mm' ], 'Root/9#0': [ 'Ray-Ban', 'Prada' ] } } );
	assert.deepEqual( rows.map( ( r ) => [ r.key, r.kind, r.meta ] ), [ [ 'Root/432#2', 'meta', '_sgs_pt_432_2' ], [ 'Root/9#0', 'meta', '_sgs_pt_9_0' ] ] );
	assert.deepEqual( rows[ 0 ].values, { 1: '58 mm', 2: '52 mm' } );
	assert.deepEqual( textsFromRows( rows ), { _sgs_pt_432_2: { element: 'Root/432#2', values: { 1: '58 mm', 2: '52 mm' } }, _sgs_pt_9_0: { element: 'Root/9#0', values: { 1: 'Ray-Ban', 2: 'Prada' } } } );
} );

test( 'negative control: a text drawn at only some products is partial and never bound; a field that matches one product only is no match', () => {
	const rows = classifyTexts( { ids, products, reads: { 'Root/7#0': [ 'Sale', null ], 'Root/8#0': [ 'Ray-Ban', 'Ray-Ban' ], 'Root/6#0': [ 'Pilot', 'Round' ] } } );
	assert.deepEqual( rows.map( ( r ) => [ r.key, r.kind ] ), [ [ 'Root/7#0', 'partial' ], [ 'Root/6#0', 'meta' ] ] );
} );

test( 'the catalogue gets texts for the meta rows only, replacing any it held, and textsOf gives one product\'s', () => {
	const rows = classifyTexts( { ids, products, reads: { 'Root/432#2': [ '58 mm', '52 mm' ], 'Root/2#0': [ 'Ray-Ban', 'Gucci' ] } } );
	const next = withTexts( { client: 'x', texts: { _sgs_pt_old: { element: 'Root/1#0', values: { 1: 'a' } } } }, rows );
	assert.deepEqual( Object.keys( next.texts ), [ '_sgs_pt_432_2' ] );
	assert.deepEqual( textsOf( next, '2' ), { _sgs_pt_432_2: '52 mm' } );
	assert.equal( 'texts' in withTexts( next, [] ), false, 'no meta row removes the key' );
	assert.deepEqual( textsOf( {}, '1' ), {} );
	assert.equal( metaKeyOf( 'Root/432#2' ), '_sgs_pt_432_2' );
	assert.deepEqual( renderings( products[ 0 ] ).map( ( r ) => r.key ), [ 'brand', 'meta._sgs_code', 'attribute.pa_style', 'attribute.pa_gender' ] );
} );

test( 'MUST FAIL: a sentence that holds another element also writes the run of its own words that changes', () => {
	const own = [ 'Lens height ( 43 mm here) matters.', 'Lens height ( 39 mm here) matters.' ];
	const elements = new Map( [ [ 'Root/8#0', { parentKey: null, words: own[ 0 ] } ], [ 'Root/9#0', { parentKey: 'Root/8#0', words: '58' } ] ] );
	const rows = classifyTexts( { ids, products, elements, reads: { 'Root/8#0': own, 'Root/9#0': [ '58', '49' ], 'Root/7#0': [ 'Pilot shape', 'Round shape' ] } } );
	const texts = textsFromRows( rows );
	assert.deepEqual( texts._sgs_pt_8_0_part, { element: 'Root/8#0', values: { 1: '43', 2: '39' } } );
	assert.deepEqual( Object.keys( texts ).sort(), [ '_sgs_pt_7_0', '_sgs_pt_8_0', '_sgs_pt_8_0_part', '_sgs_pt_9_0' ] );
} );

test( 'the changing run: one product with a word more, and texts that share nothing', () => {
	assert.deepEqual( varyingPart( { 1: 'Comes in Gold only', 2: 'Comes in Rose Gold only' } ).values, { 1: 'in', 2: 'in Rose' } );
	assert.equal( varyingPart( { 1: 'Gold', 2: 'Black' } ), null );
} );
