// A number over a label keeps both (lib/skeleton-write-content.mjs::contentAttrs, lib/skeleton-write-record.mjs::record). Indus's About
// page draws a stat as a number div "1962" over a label div "Family-run since". A client decision made the number a counter and removed
// the label as absorbed into it. The content writer sent the number's words to the counter's first text setting (its prefix), so the block
// printed prefix 1962 then number 0 (19620), and nothing carried the removed label's words, so the label was missing (R090).
// Input: tests/fixtures/year-stat-counter/*.inventory.json, subtrees of the clones' saved skeleton inventories (Indus About stat; Eye Care
// Product price line and Mama's Home heading as the other clients' numeric and wordless controls).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, propose, nodeAt, rowAt } from './fix-skeleton-helper.mjs';

const DIR = 'year-stat-counter';
const NUMBER = 'Root/362#0';
const LABEL = 'Root/363#0';
const decisions = ( figure, { counter = true, remove = true, label = 'Family-run since' } = {} ) => ( { surfaces: { 'page-about': {
	...( counter ? { [ NUMBER ]: { block: 'sgs/counter', signature: `div|${ figure }`, reason: 'Bean accepted the finaliser\'s pick in the intake review' } } : {} ),
	...( remove ? { [ LABEL ]: { remove: true, signature: `div|${ label }`, reason: 'Bean marked remove in the intake review: the element is absorbed into its parent block' } } : {} ),
} } } );
// above: the label is drawn before the number (the two elements swap places in the inventory).
const stat = ( figure, opts = {} ) => {
	const inv = fixture( DIR, 'indus-about-stat.inventory.json' );
	if ( opts.above ) {
		const [ i, j ] = [ NUMBER, LABEL ].map( ( k ) => inv.elements.findIndex( ( x ) => k === x.key ) );
		[ inv.elements[ i ], inv.elements[ j ] ] = [ inv.elements[ j ], inv.elements[ i ] ];
		[ inv.elements[ i ].order, inv.elements[ j ].order ] = [ inv.elements[ j ].order, inv.elements[ i ].order ];
	}
	const e = inv.elements.find( ( x ) => NUMBER === x.key );
	e.words = figure;
	e.allText = figure;
	opts.label && Object.assign( inv.elements.find( ( x ) => LABEL === x.key ), { words: opts.label, allText: opts.label } );
	return propose( inv, { client: 'indus', surface: 'page-about', clientDecisions: decisions( figure, opts ) } );
};

test( 'R090: the 1962 counter holds the number 1962 (not the prefix), prints it with no thousands comma, and carries the label "Family-run since"', () => {
	const r = stat( '1962' );
	const a = nodeAt( r, NUMBER )?.attributes ?? {};
	assert.equal( a.prefix ?? '', '', `expected no prefix (the draft's 1962 is the number), got attributes ${ JSON.stringify( a ) }` );
	assert.equal( a.suffix ?? '', '' );
	assert.equal( a.number, 1962, `expected number 1962, got attributes ${ JSON.stringify( a ) }` );
	assert.equal( a.label, 'Family-run since', `expected label "Family-run since", got attributes ${ JSON.stringify( a ) }` );
	assert.equal( a.separator, false, 'the draft prints 1962, not 1,962' );
	const row = rowAt( r, LABEL );
	assert.equal( row.action, 'absorbed', 'the label is carried by the counter, not dropped' );
	assert.equal( row.into, NUMBER );
	assert.match( row.reason, /label of sgs\/counter/ );
} );

test( 'other figures: a comma-grouped, a plain and a decimal figure are the number as the draft prints it', () => {
	const grouped = nodeAt( stat( '12,500', { label: 'Pallets a week' } ), NUMBER ).attributes;
	assert.equal( grouped.number, 12500 );
	assert.equal( grouped.separator, undefined, 'a figure the draft groups keeps the block\'s separator' );
	assert.equal( grouped.label, 'Pallets a week' );
	const plain = nodeAt( stat( '250', { label: 'Staff' } ), NUMBER ).attributes;
	assert.equal( plain.number, 250 );
	assert.equal( plain.separator, undefined, 'a three-digit figure needs no separator either way' );
	assert.equal( plain.prefix ?? '', '' );
	const decimal = nodeAt( stat( '4.7', { label: 'Rating' } ), NUMBER ).attributes;
	assert.equal( decimal.number, 4.7 );
	assert.equal( decimal.label, 'Rating' );
} );

test( 'controls: a figure with a mark round it is not turned into a number, and nothing changes where no decision removes the label', () => {
	for ( const words of [ '1962 to 2019', '3rd', '98 %%', '4.7/5' ] ) {
		const a = nodeAt( stat( words, { label: 'Family-run since' } ), NUMBER ).attributes;
		assert.equal( a.number, undefined, `"${ words }" is not entirely a number` );
	}
	const kept = stat( '1962', { remove: false } );
	assert.equal( nodeAt( kept, NUMBER ).attributes.label, undefined, 'a label no decision removed is not taken' );
	assert.notEqual( rowAt( kept, LABEL )?.into, NUMBER );
	assert.equal( nodeAt( kept, NUMBER ).attributes.number, 1962 );
} );

test( 'controls: the same words on a block with no number setting stay in its text setting, and other clients\' numeric and plain elements are unchanged', () => {
	const inv = fixture( DIR, 'indus-about-stat.inventory.json' );
	const heading = propose( inv, { client: 'indus', surface: 'page-about', clientDecisions: { surfaces: { 'page-about': { [ NUMBER ]: { block: 'sgs/heading', signature: 'div|1962', reason: 'test' } } } } } );
	const h = nodeAt( heading, NUMBER );
	assert.equal( h.name, 'sgs/heading' );
	assert.equal( h.attributes.number, undefined );
	assert.ok( Object.values( h.attributes ).includes( '1962' ), `the heading holds the words 1962: ${ JSON.stringify( h.attributes ) }` );
	const ec = propose( fixture( DIR, 'ec-product-price-line.inventory.json' ), { client: 'eye', surface: 'product' } );
	assert.equal( nodeAt( ec, 'Root/366#0' ).attributes.number, undefined );
	assert.ok( Object.values( nodeAt( ec, 'Root/366#0' ).attributes ).includes( '£139' ), 'the price keeps its words' );
	const mm = propose( fixture( DIR, 'mm-home-heading.inventory.json' ), { client: 'mamas', surface: 'home' } );
	assert.equal( rowAt( mm, 'Root/14#0' )?.block, 'sgs/heading' );
	assert.equal( mm.skeleton.length, 1 );
} );

test( 'words that are no figure, on a counter, are its label and not its prefix', () => {
	const r = propose( fixture( DIR, 'indus-about-stat.inventory.json' ), { client: 'indus', surface: 'page-about', clientDecisions: { surfaces: { 'page-about': { [ LABEL ]: { block: 'sgs/counter', signature: 'div|Family-run since', reason: 'test' } } } } } );
	const a = nodeAt( r, LABEL ).attributes;
	assert.equal( a.label, 'Family-run since' );
	assert.equal( a.prefix ?? '', '' );
	assert.equal( a.number, undefined );
} );

test( 'R090 verifier: a label drawn above the number is carried and its row absorbed just as one below it', () => {
	const r = stat( '1962', { above: true } );
	const order = r.proposal.rows.map( ( x ) => x.key );
	assert.ok( order.indexOf( LABEL ) < order.indexOf( NUMBER ), 'the label row is recorded before the number is built' );
	const a = nodeAt( r, NUMBER ).attributes;
	assert.equal( a.number, 1962 );
	assert.equal( a.label, 'Family-run since' );
	const row = rowAt( r, LABEL );
	assert.equal( row.action, 'absorbed', `the label above is absorbed, got ${ row.action }` );
	assert.equal( row.into, NUMBER );
	assert.match( row.reason, /label of sgs\/counter/ );
	// Control: with no decision removing the label, the row above is left alone.
	const kept = stat( '1962', { above: true, remove: false } );
	assert.notEqual( rowAt( kept, LABEL ).action, 'absorbed' );
	assert.equal( nodeAt( kept, NUMBER ).attributes.label, undefined );
} );

test( 'R090 verifier: a figure with a symbol is the number with the symbol as its prefix or suffix, not the label', () => {
	const pct = nodeAt( stat( '98%', { label: 'Customers happy' } ), NUMBER ).attributes;
	assert.deepEqual( [ pct.number, pct.suffix, pct.prefix, pct.label ], [ 98, '%', undefined, 'Customers happy' ] );
	const plus = nodeAt( stat( '10,000+', { label: 'Products' } ), NUMBER ).attributes;
	assert.deepEqual( [ plus.number, plus.suffix, plus.separator, plus.label ], [ 10000, '+', undefined, 'Products' ], 'a comma-grouped figure keeps the separator' );
	const gbp = nodeAt( stat( '£1,200', { label: 'Average order' } ), NUMBER ).attributes;
	assert.deepEqual( [ gbp.number, gbp.prefix, gbp.suffix ], [ 1200, '£', undefined ] );
	const both = nodeAt( stat( '£4.5m', { label: 'x' } ), NUMBER ).attributes;
	assert.equal( both.number, undefined, 'a letter after the figure is a word, not a symbol' );
	const year = nodeAt( stat( '2019+', { label: 'Since' } ), NUMBER ).attributes;
	assert.deepEqual( [ year.number, year.suffix, year.separator ], [ 2019, '+', false ], 'a four-digit figure with a symbol still prints no comma' );
} );

// ---- the count-up: read from the draft's motion records ----
// A draft that counts a stat up writes the figure's text over time (an intake motion record of mechanism js-text-write on its
// element); one that prints it still has no such record. The counter's duration is the draft's tween (or the block's default), or 0
// (no count-up). Indus's stats are printed still (its motion records hold a js-text-write only on the pinned timeline's counter).
const record = ( tpl, extra = {} ) => ( { id: 'J-01', mechanism: 'js-text-write', element: { dc: 'Root', template_tpl_id: String( tpl ) }, duration_ms: 1400, ...extra } );
const factRecord = () => ( { schema: '1', client: 'indus-foods', elements: { 'Root/362': { template: { key: 'Root/362', tag: 'div', realParent: null, parentChain: [], attrs: {}, words: '', holes: [], style: { static: [], dynamic: [] } } }, 'Root/400': { template: { key: 'Root/400', tag: 'span', realParent: 'Root/362', parentChain: [ 'Root/362' ], attrs: {}, words: '', holes: [], style: { static: [], dynamic: [] } } } }, surfaces: {}, sources: { files: {} } } );
const counted = ( animations, figure = '1962' ) => nodeAt( propose( ( ( inv ) => ( Object.assign( inv.elements.find( ( x ) => NUMBER === x.key ), { words: figure, allText: figure } ), inv ) )( fixture( DIR, 'indus-about-stat.inventory.json' ) ), { client: 'indus', surface: 'page-about', clientDecisions: decisions( figure ), factRecord: factRecord(), animations } ), NUMBER ).attributes;

test( 'R090 count-up: a draft that writes the figure over time counts up with its own duration; one with no such record counts nothing', () => {
	assert.equal( counted( { records: [ record( 362 ) ] } ).duration, 1400, 'the draft\'s tween duration' );
	assert.equal( counted( { records: [ record( 400 ) ] } ).duration, 1400, 'a script writing the text of an element inside the figure' );
	assert.equal( counted( { records: [ record( 362, { duration_ms: 0 } ) ] } ).duration, undefined, 'a count-up that states no duration keeps the block\'s default (on)' );
	assert.equal( counted( { records: [ record( 999 ) ] } ).duration, 0, 'a text write on another element is no count-up of this one' );
	assert.equal( counted( { records: [ record( 362, { mechanism: 'waapi' } ) ] } ).duration, 0, 'a style animation is no count-up' );
} );

test( 'R090 count-up: nothing is said where the draft\'s motion inventory is not read, and a block with no duration is not written', () => {
	assert.equal( counted( null ).duration, undefined, 'no inventory: neither on nor off' );
	assert.equal( counted( { records: [] } ).duration, undefined );
	assert.equal( counted( { records: [ record( 362 ) ] }, '1962 to 2019' ).duration, undefined, 'words that are no figure are not a counter' );
	assert.equal( counted( { records: [ record( 362 ) ] }, '98%' ).duration, 1400, 'a figure with a symbol counts up too' );
	assert.equal( counted( { records: [ record( 999 ) ] } ).number, 1962, 'the figure itself is written either way' );
} );
