// A draft element holding two of a block's parts draws their line; the variant of skeleton-built items follows what they print.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { linePartWrites } from '../lib/fill-line-part.mjs';

const DATE = '.sgs-quote__footer > .sgs-quote__date';
const NAME = '.sgs-quote__footer > .sgs-quote__meta > .sgs-quote__name';
function makeDb() {
	const db = new DatabaseSync( ':memory:' );
	db.exec( 'CREATE TABLE blocks ( slug TEXT, variant_attr TEXT ); CREATE TABLE variant_slots ( block_slug TEXT, variant_value TEXT, unique_slot TEXT ); CREATE TABLE block_supports ( block_slug TEXT, support_name TEXT, support_value TEXT )' );
	db.prepare( 'INSERT INTO blocks VALUES (?, ?)' ).run( 'sgs/quote-card', 'variant' );
	db.prepare( 'INSERT INTO block_supports VALUES (?, ?, ?)' ).run( 'sgs/quote-card', 'sgs', JSON.stringify( {
		variants: { plain: [], review: [ 'date', 'footerBorder' ] },
		elements: {
			foot: { selector: '.sgs-quote__footer--review', attrMap: { 'css:border-top-width': 'footerBorder', 'css:border-top-style': 'footerBorder', 'css:border-top-color': 'footerBorder' }, absentIn: [ 'plain' ] },
			date: { selector: '.sgs-quote__date', prefix: 'date' },
		},
	} ) );
	return db;
}
const run = ( { variant = 'review', holder = 'Root/2#0', date = '· June', held, snapshot = null } = {} ) => {
	const flat = [ { name: 'sgs/quote-card', attributes: { variant, date, ...( held ? { footerBorder: held } : {} ) } } ];
	const nodes = [ { index: 0, name: 'sgs/quote-card', parent: null, targets: [ { id: '0:d', index: 0, slot: DATE, finder: { tpl: 'Root/2#0' } }, { id: '0:n', index: 0, slot: NAME, finder: { tpl: 'Root/3#0' } } ] } ];
	const inventory = { elements: [ { key: 'Root/1#0' }, { key: 'Root/2#0', parentKey: 'Root/1#0' }, { key: 'Root/3#0', parentKey: holder } ] };
	const row = ( property, value ) => ( { node: 'n0', block: 'sgs/quote-card', slot: DATE, property, value } );
	const unmapped = [ row( 'border-top-width', '2px' ), row( 'border-top-style', 'dashed' ), row( 'border-top-color', 'rgba(1, 2, 3, 0.3)' ), row( 'padding-top', '12px' ), row( 'font-style', 'italic' ) ];
	const out = linePartWrites( { db: makeDb(), nodes, flat, refOf: () => 'n0', inventory, unmapped, snapshot } );
	return { out, node: flat[ 0 ] };
};

test( 'the element holding the name and the date gives its border to the line setting and its box rows to the line', () => {
	const { out, node } = run();
	assert.deepEqual( node.attributes.footerBorder, { desktop: { width: '2px', style: 'dashed', colour: 'rgba(1, 2, 3, 0.3)' } } );
	assert.equal( node.attributes.date, 'June' );
	assert.deepEqual( out.unmapped.map( ( r ) => [ r.property, r.slot ] ), [ [ 'padding-top', '.sgs-quote__footer--review' ], [ 'font-style', DATE ] ] );
} );

test( 'the opposite: parts whose draft elements sit side by side keep their own boxes', () => {
	const { out, node } = run( { holder: 'Root/1#0' } );
	assert.equal( node.attributes.footerBorder, undefined );
	assert.equal( node.attributes.date, '· June' );
	assert.equal( out.unmapped.length, 5 );
} );

test( 'a variant that prints no line element moves nothing', () => {
	const { out, node } = run( { variant: 'plain' } );
	assert.equal( node.attributes.footerBorder, undefined );
	assert.equal( out.unmapped.every( ( r ) => r.slot === DATE ), true );
} );

test( 'MUST FAIL: a line setting already written from the line\'s own slot holds the other part\'s border rows too, so they are not written again', () => {
	const snapshot = { palette: [ { slug: 'rule', colour: { r: 1, g: 2, b: 3, a: 0.3 } } ] };
	const { out } = run( { held: { desktop: { width: '2px', style: 'dashed', colour: '#0102034D' } }, snapshot } );
	assert.deepEqual( out.writes.map( ( w ) => w.attr ), [ 'date' ] );
	assert.ok( ! out.unmapped.some( ( r ) => r.property.startsWith( 'border-' ) ) );
} );

test( 'the opposite: a line setting holding another look leaves the rows to be answered', () => {
	const { out, node } = run( { held: { desktop: { width: '1px', style: 'solid' } } } );
	assert.equal( node.attributes.footerBorder.desktop.width, '1px' );
	assert.equal( out.unmapped.filter( ( r ) => r.property.startsWith( 'border-' ) ).length, 3 );
} );
