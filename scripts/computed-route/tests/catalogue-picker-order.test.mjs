// Spec 48 FR-48-92: the attributes of a product come in the order the draft's product page shows their pickers (the order of the
// loops drawing their options in the page's template), not the order the basket line happens to read their state keys in, with an
// inferred choice (lib/catalogue-omitted.mjs) always last. The export (tests/fixtures/catalogue/omitted/Store.dc.html) draws Size,
// then Shade, then Finish, and its basket line reads Size only; each test moves a picker in the template. The variations' SKUs keep the
// basket line's order whatever the pickers' order, so a site built earlier keeps its variations. Tests marked MUST FAIL fail on
// the catalogue reader before the rule.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { repoWith } from './fixtures/catalogue/repo.mjs';
import { readCatalogue } from '../lib/catalogue-read.mjs';
import { catalogueProblems } from '../lib/intake-catalogue-run.mjs';
import { inPickerOrder } from '../lib/catalogue-labels.mjs';

const ROWS = [ { route: 'shop', slug: 'shop', postType: 'shop', collection: 'live' }, { route: 'product', slug: 'product', postType: 'product', collection: 'live' } ];
const read = ( edit ) => readCatalogue( { repo: repoWith( 'omitted', edit ), client: 'demo', rows: ROWS } ).catalogue;
const SIZE = '  <div><span>Size</span><sc-for list="{{ sizes }}" as="s"><button onClick="{{ s.pick }}">{{ s.name }}</button></sc-for></div>\n';
const FINISH = '  <div><span>Finish</span></div>\n  <sc-for list="{{ finishTiles }}" as="f"><button onClick="{{ f.pick }}">{{ f.name }}</button></sc-for>\n';
const TONE = '  <div><span>Shade</span><span>{{ cur.toneName }}</span></div>\n  <sc-for list="{{ toneTiles }}" as="t"><button onClick="{{ t.pick }}">{{ t.name }}</button></sc-for>\n';
// The product page with its pickers moved: `from` (a template block) cut and put back just before `before`.
const moved = ( from, before ) => ( dir ) => {
	const f = path.join( dir, 'Store.dc.html' );
	const text = fs.readFileSync( f, 'utf8' ).replace( /\r\n/g, '\n' );
	assert.ok( text.includes( from ) && text.includes( before ), 'fixture holds both blocks' );
	fs.writeFileSync( f, text.replace( from, '' ).replace( before, from + before ) );
};
const keys = ( cat, id ) => cat.products.find( ( p ) => p.draftId === id ).attributes.map( ( a ) => a.key );

test( 'negative control: the pickers in the order the basket line reads them leave the attribute order as it was', () => {
	const cat = read();
	assert.deepEqual( keys( cat, '1' ), [ 'curSize', 'curTone', 'curFinish' ] );
} );

test( 'MUST FAIL: an inferred choice whose picker the page draws above the basket line\'s own comes first', () => {
	const cat = read( moved( SIZE, '  <div><span>View</span></div>\n' ) );
	assert.deepEqual( keys( cat, '1' ), [ 'curTone', 'curFinish', 'curSize' ] );
	assert.deepEqual( catalogueProblems( cat ), [] );
	assert.equal( cat.products.find( ( p ) => '1' === p.draftId ).variations.length, 18 );
} );

test( 'MUST FAIL: two inferred choices follow the order of their own pickers', () => {
	const cat = read( moved( FINISH, TONE ) );
	assert.deepEqual( keys( cat, '1' ), [ 'curSize', 'curFinish', 'curTone' ] );
} );

test( 'MUST FAIL: the variations\' SKUs and option sets stay as the basket line\'s order made them, whatever the pickers\' order', () => {
	const before = read().products.find( ( p ) => '1' === p.draftId ).variations;
	const after = read( moved( SIZE, '  <div><span>View</span></div>\n' ) ).products.find( ( p ) => '1' === p.draftId ).variations;
	assert.deepEqual( after.map( ( v ) => v.sku ), before.map( ( v ) => v.sku ) );
	assert.deepEqual( after.map( ( v ) => v.options ), before.map( ( v ) => v.options ) );
	assert.match( after[ 0 ].sku, /^sgs-draft-1-s-ink-matt$/ );
} );

test( 'inPickerOrder: a choice with no place, or places in two files, leaves the order as given; the sort is stable', () => {
	const c = ( key, file, at ) => ( { key, place: null === at ? null : { file, at } } );
	assert.deepEqual( inPickerOrder( [ c( 'a', 'x', 9 ), c( 'b', 'x', 2 ) ] ).map( ( x ) => x.key ), [ 'b', 'a' ] );
	assert.deepEqual( inPickerOrder( [ c( 'a', 'x', 9 ), c( 'b', 'x', null ) ] ).map( ( x ) => x.key ), [ 'a', 'b' ] );
	assert.deepEqual( inPickerOrder( [ c( 'a', 'x', 9 ), c( 'b', 'y', 2 ) ] ).map( ( x ) => x.key ), [ 'a', 'b' ] );
	assert.deepEqual( inPickerOrder( [ c( 'a', 'x', 5 ), c( 'b', 'x', 5 ), c( 'c', 'x', 1 ) ] ).map( ( x ) => x.key ), [ 'c', 'a', 'b' ] );
	assert.deepEqual( inPickerOrder( [ c( 'a', 'x', 5 ) ] ).map( ( x ) => x.key ), [ 'a' ] );
} );
