// rules.typedDivider and rules.dotMarker (Spec 48 FR-48-6): a divider that sits BETWEEN two worded siblings (a "|" between a copyright and a credit,
// a "/" between the links of a breadcrumb, a 4px dot between the parts of a post's meta line) is kept as a block of its own in the row. Only a mark
// that leads a line of words, or trails it, goes with the block that draws the line. Before this the dividers were removed on the promise that the
// row's separators setting draws them: no stage writes that setting and it draws border lines, never a glyph or a dot, so the clone ran the words
// together and the gaps closed up (IN-038, IN-125: 18 + 4 + 18 = 40 became 18).
// Real inputs: the Indus footer's legal row, the Indus article meta line, Mama's and Eye Care's product breadcrumbs, Eye Care's payments line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, propose, nodeAt, rowAt } from './fix-skeleton-helper.mjs';

const DIR = 'skeleton-divider-between-words';
const run = ( file, client, surface = 'fixture', kind = 'page' ) => propose( fixture( DIR, file ), { client, surface, kind } );

test( 'MUST FAIL: the typed "|" between the Indus footer\'s copyright and credit is kept as a text block, and the one before the photography note the clone does not draw goes with the note', () => {
	const r = run( 'indus-footer-legal.inventory.json', 'indus', 'footer', 'footer' );
	assert.notEqual( rowAt( r, 'Root/722#0' ).action, 'remove' );
	assert.equal( rowAt( r, 'Root/722#0' ).block, 'sgs/text' );
	assert.equal( nodeAt( r, 'Root/722#0' )?.attributes.text, '|', 'keeps its glyph' );
	assert.equal( rowAt( r, 'Root/725#0' ).action, 'remove', 'the photography note is not drawn' );
	assert.equal( rowAt( r, 'Root/724#0' ).action, 'remove', 'nor the divider before it' );
	assert.notEqual( rowAt( r, 'Root/721#0' ).action, 'remove', 'the words beside them are kept' );
} );

test( 'MUST FAIL: the painted dots between the parts of the Indus article meta line are kept as empty fixed-size blocks', () => {
	const r = run( 'indus-article-meta.inventory.json', 'indus', 'single' );
	for ( const key of [ 'Root/621#0', 'Root/623#0' ] ) {
		const row = rowAt( r, key );
		assert.notEqual( row.action, 'remove', `${ key }: ${ row.rule }` );
		assert.equal( row.block, 'sgs/container', key );
		assert.ok( nodeAt( r, key ), `${ key } has a node of its own, read at its own element` );
	}
	assert.deepEqual( [ 619, 620, 622, 624 ].map( ( n ) => rowAt( r, `Root/${ n }#0` ).action ), [ null, null, null, null ].map( () => rowAt( r, 'Root/619#0' ).action ), 'the worded parts are as they were' );
} );

test( 'MUST FAIL: the "/" between the links of Mama\'s and Eye Care\'s product breadcrumbs, and the "·" in Eye Care\'s payments line, are kept', () => {
	const mamas = run( 'mamas-breadcrumb.inventory.json', 'mamas', 'product' );
	const eye = run( 'eye-breadcrumb.inventory.json', 'eye', 'product' );
	const pay = run( 'eye-payments-line.inventory.json', 'eye', 'product' );
	for ( const [ r, key, glyph ] of [ [ mamas, 'Root/11#0', '/' ], [ mamas, 'Root/13#0', '/' ], [ eye, 'Root/336#0', '/' ], [ eye, 'Root/338#0', '/' ], [ pay, 'Root/402#0', '·' ] ] ) {
		assert.notEqual( rowAt( r, key ).action, 'remove', key );
		assert.equal( nodeAt( r, key )?.attributes.text, glyph, key );
	}
} );

// ---- controls: a mark that leads or trails a line, or sits where no words are on both sides, is removed as before ----
const num = ( key ) => Number( /\/(\d+)#/.exec( key )[ 1 ] );
const place = ( x, y, w = 60, h = 20 ) => ( { 375: { x, y, w, h }, 768: { x, y, w, h }, 1440: { x, y, w, h } } );
const el = ( key, parentKey, tag, words = '', x = {} ) => ( { key, parentKey, depth: x.depth ?? 2, tag, template: 'Root', tpl: num( key ), attrs: x.attrs || {}, words, allText: x.allText ?? words, membership: [], srcTag: tag, srcOwnText: words,
	snippet: x.snippet ?? `<${ tag } data-dc-tpl="${ num( key ) }">${ words }</${ tag }>`, box: x.box || place( 0, 100 ), visible: { 375: true, 768: true, 1440: true }, display: x.display || 'inline', flexDirection: 'row', screenshots: {}, widths: [ 375, 768, 1440 ] } );
const inv = ( elements ) => ( { generated: 'test', source: 'test', root: 'main', keyFormat: 'tpl', checks: { duplicateKeys: 0 }, elements } );
const DOT = '<span style="width:4px;height:4px;border-radius:50%;background:#A3ADB7;" data-dc-tpl="N"></span>';
const line = ( parts ) => [
	el( 'Root/1#0', null, 'main', '', { depth: 0, display: 'block' } ),
	el( 'Root/2#0', 'Root/1#0', 'div', '', { depth: 1, display: 'flex', box: place( 0, 100, 400, 20 ) } ),
	...parts.map( ( p, i ) => ( 'dot' === p ? el( `Root/${ 10 + i }#0`, 'Root/2#0', 'span', '', { snippet: DOT.replace( 'N', String( 10 + i ) ), attrs: { style: 'width: 4px; height: 4px; border-radius: 50%; background: rgb(163, 173, 183);' }, display: 'block', box: place( 100 * i, 108, 4, 4 ) } ) : '|' === p ? el( `Root/${ 10 + i }#0`, 'Root/2#0', 'span', '|', { box: place( 100 * i, 100, 6, 20 ) } ) : el( `Root/${ 10 + i }#0`, 'Root/2#0', 'span', p, { box: place( 100 * i, 100 ) } ) ) ),
	el( 'Root/90#0', 'Root/1#0', 'p', 'Visit us in store' ),
];
const at = ( i ) => `Root/${ 10 + i }#0`;

test( 'control: a "|" between words is kept; one that leads the line, trails it, or has words on one side only goes', () => {
	const between = propose( inv( line( [ 'Alpha', '|', 'Beta' ] ) ), { client: 'indus', surface: 'fixture' } );
	assert.notEqual( rowAt( between, at( 1 ) ).action, 'remove' );
	const leading = propose( inv( line( [ '|', 'Alpha', 'Beta' ] ) ), { client: 'indus', surface: 'fixture' } );
	assert.equal( rowAt( leading, at( 0 ) ).action, 'remove', 'leads the line' );
	const trailing = propose( inv( line( [ 'Alpha', 'Beta', '|' ] ) ), { client: 'indus', surface: 'fixture' } );
	assert.equal( rowAt( trailing, at( 2 ) ).action, 'remove', 'trails the line' );
	const alone = propose( inv( line( [ '|' ] ) ), { client: 'indus', surface: 'fixture' } );
	assert.equal( rowAt( alone, at( 0 ) ).action, 'remove', 'no words at all' );
	const wordless = propose( inv( line( [ '|', '|', 'Alpha' ] ) ), { client: 'indus', surface: 'fixture' } );
	assert.equal( rowAt( wordless, at( 1 ) ).action, 'remove', 'no words before it: the line has not begun' );
} );

test( 'MUST FAIL: a line the clone does not draw is no word of the row: the dividers round it leave one, or none at its ends', () => {
	const note = 'Placeholder photography via Unsplash';
	const acts = ( parts ) => { const r = propose( inv( line( parts ) ), { client: 'indus', surface: 'fixture' } ); return parts.map( ( p, i ) => [ p, i ] ).filter( ( [ p ] ) => '|' === p ).map( ( [ , i ] ) => 'remove' === rowAt( r, at( i ) ).action ); };
	assert.deepEqual( acts( [ 'Alpha', '|', note, '|', 'Beta' ] ), [ true, false ], 'one divider is left between the two drawn' );
	assert.deepEqual( acts( [ 'Alpha', '|', 'Beta', '|', note ] ), [ false, true ] );
	assert.deepEqual( acts( [ note, '|', 'Alpha' ] ), [ true ] );
} );

test( 'control: a painted dot between words is kept; one that leads the line, trails it, or has words on one side only goes', () => {
	const between = propose( inv( line( [ 'Alpha', 'dot', 'Beta' ] ) ), { client: 'indus', surface: 'fixture' } );
	assert.notEqual( rowAt( between, at( 1 ) ).action, 'remove' );
	assert.equal( rowAt( between, at( 1 ) ).block, 'sgs/container' );
	const leading = propose( inv( line( [ 'dot', 'Alpha', 'Beta' ] ) ), { client: 'indus', surface: 'fixture' } );
	assert.equal( rowAt( leading, at( 0 ) ).action, 'remove', 'leads the line' );
	const trailing = propose( inv( line( [ 'Alpha', 'Beta', 'dot' ] ) ), { client: 'indus', surface: 'fixture' } );
	assert.equal( rowAt( trailing, at( 2 ) ).action, 'remove', 'trails the line' );
	const twoDots = propose( inv( line( [ 'dot', 'dot', 'Alpha' ] ) ), { client: 'indus', surface: 'fixture' } );
	assert.equal( rowAt( twoDots, at( 1 ) ).action, 'remove', 'no words before it' );
} );

test( 'control: an unlisted glyph between words is text as before (no change), and a glyph with children is no divider', () => {
	const star = propose( inv( line( [ 'Alpha', '★', 'Beta' ] ) ), { client: 'indus', surface: 'fixture' } );
	assert.notEqual( rowAt( star, at( 1 ) ).action, 'remove' );
	assert.equal( rowAt( star, at( 1 ) ).rule, null );
} );
