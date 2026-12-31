// The weight of a sentence's heavier words (Spec 48 FR-48-109, lib/skeleton-inline-weight.mjs): a bold tag is drawn relative
// to the words round it, so where it would not draw the draft's weight the block's Custom CSS states that weight, and the
// weight is no longer reported as lost. Pure functions and a temporary folder only.
// Mutation list: tests/skeleton-inline-weight.mutations.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bolder, drawnWeight, weighedParts, weightSettings } from '../lib/skeleton-inline-weight.mjs';
import { N, run, find } from './fixtures/skeleton-widgets/build.mjs';

const LOGIC = 'class Component { renderVals() { return {}; } }';
const read = ( ...weights ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w, i ) => [ w, { 'font-weight': String( weights[ i ] ?? weights[ 0 ] ) } ] ) );
const T = ( tag, o, ...parts ) => {
	const kids = parts.filter( ( x ) => 'string' !== typeof x );
	return N( tag, { ...o, words: parts.filter( ( x ) => 'string' === typeof x ).join( '' ).replace( /\s+/g, ' ' ).trim(), parts: parts.map( ( x ) => ( 'string' === typeof x ? x : kids.indexOf( x ) ) ) }, kids );
};
const part = ( words, weight, tag = 'span', style = `font-weight:${ weight }` ) => N( tag, { words, resolved: read( weight ), ...( style ? { style } : {} ) } );
const said = ( around, tag, ...parts ) => {
	const [ r ] = find( run( N( 'section', {}, [ N( 'div', {}, [ T( tag, { resolved: read( around ) }, ...parts ) ] ) ] ), LOGIC ).skeleton, ( n ) => 'sgs/text' === n.name );
	return { text: r.attributes.text, css: r.attributes.sgsCustomCss, id: r.attributes.sgsCustomCssId, note: r.attributes.sgsCustomCssNote, lost: ( r.handover || [] ).map( ( h ) => h.detail ).filter( ( d ) => d.includes( 'font-weight' ) ) };
};

test( 'words at 500 in a sentence of 400 take the bold tag and a rule of 500, and no weight is reported lost', () => {
	const r = said( 400, 'p', 'Written as ', part( '48 20 135', 500 ), ' inside the arm.' );
	assert.equal( r.text, 'Written as <strong>48 20 135</strong> inside the arm.' );
	assert.equal( r.css, '& strong { font-weight: 500; }' );
	assert.match( r.id, /^[a-z][a-z0-9]+$/ );
	assert.equal( r.note, 'The weight of the bold words' );
	assert.deepEqual( r.lost, [] );
} );

test( 'a bold tag that draws the draft\'s own weight needs no rule', () => {
	for ( const [ around, weight ] of [ [ 400, 700 ], [ 300, 400 ], [ 500, 700 ], [ 600, 900 ] ] ) {
		const r = said( around, 'p', 'One ', part( 'two', weight ), ' three.' );
		assert.deepEqual( [ r.text, r.css, r.lost ], [ 'One <strong>two</strong> three.', undefined, [] ], `${ weight } in ${ around }` );
	}
} );

test( 'a rule is written wherever the tag would draw another weight, the draft\'s own bold tag included', () => {
	for ( const [ around, weight, tag, style ] of [ [ 600, 700 ], [ 300, 700 ], [ 400, 600 ], [ 600, 700, 'b', '' ], [ 400, 500, 'strong' ] ] ) {
		const r = said( around, 'p', 'One ', part( 'two', weight, tag, style ), ' three.' );
		assert.deepEqual( [ r.text, r.css, r.lost ], [ 'One <strong>two</strong> three.', `& strong { font-weight: ${ weight }; }`, [] ], `${ weight } in ${ around }` );
	}
} );

test( 'parts of different weights are told apart by their place among the bold tags', () => {
	assert.equal( said( 400, 'p', 'One ', part( 'two', 500 ), ' three ', part( 'four', 600 ), ' five.' ).css, '& strong:nth-of-type(1) { font-weight: 500; } & strong:nth-of-type(2) { font-weight: 600; }' );
	assert.equal( said( 400, 'p', 'One ', part( 'two', 700 ), ' three ', part( 'four', 500 ), ' five.' ).css, '& strong:nth-of-type(2) { font-weight: 500; }' );
	assert.equal( said( 400, 'p', 'One ', part( 'two', 500 ), ' three ', part( 'four', 500 ), ' five.' ).css, '& strong { font-weight: 500; }' );
} );

test( 'words that are lighter, the same, a link, or of a weight that changes with the width are left as they were', () => {
	assert.deepEqual( [ said( 400, 'p', 'One ', part( 'two', 300 ), ' three.' ) ].map( ( r ) => [ r.text, r.css, r.lost.length ] ), [ [ 'One two three.', undefined, 1 ] ] );
	assert.equal( said( 400, 'p', 'One ', N( 'a', { words: 'two', attrs: { href: 'https://example.org/x' }, style: 'font-weight:500', resolved: read( 500 ) } ), ' three.' ).css, undefined );
	const varies = said( 400, 'p', 'One ', N( 'span', { words: 'two', style: 'font-weight:500', resolved: read( 500, 400, 400 ) } ), ' three.' );
	assert.deepEqual( [ varies.text, varies.css, varies.lost.length ], [ 'One two three.', undefined, 1 ] );
	assert.equal( drawnWeight( {} ), null );
} );

test( 'a control\'s label keeps today\'s words and names the weight', () => {
	const [ button ] = find( run( N( 'section', {}, [ N( 'div', {}, [ T( 'a', { style: 'padding:12px 24px;background:#141414', attrs: { href: 'https://example.org/shop' }, resolved: read( 400 ) }, 'Buy ', part( 'two', 500 ), ' now' ) ] ) ] ), LOGIC ).skeleton, ( n ) => 'sgs/button' === n.name );
	assert.equal( button.attributes.label, 'Buy two now' );
	assert.equal( button.attributes.sgsCustomCss, undefined );
	assert.ok( button.handover.some( ( h ) => h.detail.includes( 'font-weight 500' ) ), JSON.stringify( button.handover ) );
} );

test( 'parts of different weights, one of them inside another child, stay as they were', () => {
	const el = { a: { key: 'a', parentKey: 'e', tag: 'em', resolved: read( 400 ) }, b: { key: 'b', parentKey: 'a', tag: 'span', resolved: read( 500 ) }, c: { key: 'c', parentKey: 'e', tag: 'span', resolved: read( 600 ) } };
	const m = { byKey: { e: { resolved: read( 400 ) }, ...el }, kids: ( x ) => ( 'a' === x.key ? [ el.b ] : [] ) };
	assert.deepEqual( weighedParts( m, [ el.a, el.c ], { keepsBold: () => false, skip: () => false } ), { keys: new Set(), css: '' } );
} );

test( 'the weight a bold tag draws follows the words round it', () => {
	assert.deepEqual( [ 100, 300, 400, 500, 600, 700, 900 ].map( bolder ), [ 400, 400, 700, 700, 900, 900, 900 ] );
} );

test( 'the Custom CSS a block already holds, a decision\'s included, keeps its lines beside the weight\'s', () => {
	const held = { sgsCustomCss: '& { max-width: 40ch; }', sgsCustomCssId: 'held1234', sgsCustomCssNote: 'Line length' };
	assert.deepEqual( weightSettings( '& strong { font-weight: 500; }', 'a', held ), { sgsCustomCss: '& { max-width: 40ch; } & strong { font-weight: 500; }', sgsCustomCssId: 'held1234', sgsCustomCssNote: 'Line length; The weight of the bold words' } );
	assert.deepEqual( weightSettings( '', 'a', held ), {} );
} );
