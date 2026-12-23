// A shop draft whose heading follows the filter state: the heading's own logic is read (lib/draft-shop-heading.mjs), its
// settings are placed on the shop template's heading (lib/site-build-shop-blocks.mjs::placeShopHeading), and a link that
// sets the heading's state key carries it in the address (lib/draft-shop-query.mjs::shopQuery).
// Real inputs: the tracked Eye Care and Mama's handoffs and Eye Care's shop artefacts; an invented draft beside them.
// Run: SGS_NO_SITE=1 node --test tests/shop-heading.test.mjs (from scripts/computed-route)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { headingOf } from '../lib/draft-shop-heading.mjs';
import { shopFacts, shopQuery } from '../lib/draft-shop-query.mjs';
import { draftLinksFor, linkWrite, resolveDraftLink } from '../lib/draft-link.mjs';
import { readShopArtefacts, planShopBlocks } from '../lib/site-build-shop-options.mjs';
import { findBlocks, placeShopHeading, placeShopLine } from '../lib/site-build-shop-blocks.mjs';
import { loadCatalogue } from '../lib/catalogue-read.mjs';
import { REPO } from './fixtures/skeleton-widgets/build.mjs';

const folderOf = ( client ) => path.join( REPO, 'sites', client, 'handoff' );

// One invented draft file: `title` is the heading binding's expression, `tag` the element holding it, `values` extra values,
// `line` the expression of a small line above it.
const invented = ( title, { tag = 'h2', values = '', line = '' } = {} ) => {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'shop-heading-' ) );
	fs.writeFileSync( path.join( dir, 'Shop.dc.html' ), `<!DOCTYPE html><html><body><x-dc>${ line ? '<div>{{ eyebrow }}</div>' : '' }<${ tag }>{{ pageName }}</${ tag }></x-dc>
<script type="text/x-dc" data-dc-script>
class Component extends DCLogic {
	state = { section: 'Everything', pick: { kinds: [], makers: [] } };
	renderVals() {
		const S = this.state, q = S.pick;
		const list = ITEMS.filter( p => ( ! q.kinds.length || q.kinds.includes( p.kind ) ) && ( ! q.makers.length || q.makers.includes( p.maker ) ) );
		return { list, ${ values } ${ line ? `eyebrow: ${ line },` : '' } pageName: ${ title } };
	}
}
</script></body></html>` );
	return dir;
};
const read = ( dir ) => headingOf( { folder: dir, facts: shopFacts( { folder: dir } ) } );

test( 'MUST FAIL: the Eye Care draft\'s heading is read as brand, then shape, then the state key links set', () => {
	const h = shopFacts( { folder: folderOf( 'eye-care-ward-end' ) } ).heading;
	assert.deepEqual( h, { binding: 'shopTitle', key: 'shopCat', start: 'Sunglasses', filters: [ 'brands', 'shapes' ], names: [ 'All brands' ], lines: [ { binding: 'shopKicker', words: [ 'Brand', 'Shape' ], own: 'Shop' } ] } );
} );

test( 'the opposite case: a plain fixed heading is no shop heading (Mama\'s)', () => {
	assert.equal( shopFacts( { folder: folderOf( 'mamas-munches-redesign' ) } ).heading, null );
} );

test( 'MUST FAIL: an invented draft with other names and three parts of the same shape is read', () => {
	const dir = invented( '1 === q.makers.length ? q.makers[0] : (q.kinds.length == 1 ? q.kinds[0] : S.section)' );
	assert.deepEqual( read( dir ), { binding: 'pageName', key: 'section', start: 'Everything', filters: [ 'makers', 'kinds' ], names: [], lines: [] } );
} );

test( 'another shape writes nothing: a fixed fall-back, a count of two, a title that is no heading element', () => {
	assert.equal( read( invented( "q.makers.length === 1 ? q.makers[0] : 'Shop'" ) ), null );
	assert.equal( read( invented( 'q.makers.length === 2 ? q.makers[0] : S.section' ) ), null );
	assert.equal( read( invented( 'q.makers.length === 1 ? q.makers[0] : S.section', { tag: 'span' } ) ), null );
	assert.equal( read( invented( 'q.makers.length === 1 ? q.kinds[0] : S.section' ) ), null );
} );

test( 'MUST FAIL: a link setting the heading key to other words carries the saved heading in the address', () => {
	const facts = { facets: [], defaults: { section: 'Everything' }, bounds: {}, filtered: new Set( [ 'makers' ] ), order: () => undefined, heading: { key: 'section', start: 'Everything', filters: [ 'makers' ], names: [ 'New in' ] } };
	assert.deepEqual( shopQuery( [ { key: 'section', value: 'New in' } ], null, facts ), { query: [ [ 'sgs_heading', 'new-in' ] ] } );
	assert.deepEqual( shopQuery( [ { key: 'section', value: 'Everything' } ], null, facts ), { query: [] }, 'the starting value names no heading' );
	assert.deepEqual( shopQuery( [ { key: 'section', value: 'Unsaved' } ], null, facts ), { query: [] }, 'words the shop holds no heading for name none' );
} );

test( 'MUST FAIL: the phone menu\'s Brands link opens the shop headed "All brands"; Sunglasses opens the plain shop', () => {
	const ctx = draftLinksFor( { repo: REPO, client: 'eye-care-ward-end' } );
	const at = ( handler ) => linkWrite( resolveDraftLink( '#', ctx, { file: 'Eye Care Birmingham.dc.html', handler } ), '#' ).value;
	assert.equal( at( '{{ goBrands }}' ), '/shop/?sgs_heading=all-brands' );
	assert.equal( at( '{{ goSun }}' ), '/shop/' );
} );

const nodes = ( t ) => findBlocks( t, 'sgs/heading' ).filter( ( n ) => n.attributes.sgsShopHeadingFilters || n.attributes.sgsShopHeadingNames );

test( 'MUST FAIL: the shop template\'s heading takes the settings, and only that heading', () => {
	const artefacts = readShopArtefacts( { repo: REPO, client: 'eye-care-ward-end' } );
	const plan = planShopBlocks( artefacts, artefacts.tree );
	assert.deepEqual( nodes( plan.tree ).map( ( n ) => [ n.attributes.content, n.attributes.sgsShopHeadingFilters, n.attributes.sgsShopHeadingNames ] ), [
		[ 'Sunglasses', [ 'product_brand', 'pa_style' ], [ { value: 'all-brands', label: 'All brands' } ] ],
	] );
} );

test( 'a shop with a plain heading writes nothing (Mama\'s)', () => {
	const artefacts = readShopArtefacts( { repo: REPO, client: 'mamas-munches-redesign' } );
	assert.deepEqual( nodes( planShopBlocks( artefacts, artefacts.tree ).tree ), [] );
} );

test( 'a filter the catalogue holds no attribute for is named and left out; a held setting is never overwritten', () => {
	const heading = { binding: 'pageName', key: 'section', start: 'Everything', filters: [ 'makers', 'categories', 'shapes' ], names: [] };
	const tree = [ { name: 'sgs/heading', attributes: { content: 'Everything' }, innerBlocks: [] } ];
	const catalogue = loadCatalogue( REPO, 'eye-care-ward-end' );
	const out = placeShopHeading( tree, heading, 'Everything', catalogue.facets );
	assert.deepEqual( tree[ 0 ].attributes.sgsShopHeadingFilters, [ 'product_cat', 'pa_style' ] );
	assert.match( out.notes.join( ' ' ), /"makers"/ );
	tree[ 0 ].attributes.sgsShopHeadingFilters = [ 'product_tag' ];
	const again = placeShopHeading( tree, heading, 'Everything', catalogue.facets );
	assert.deepEqual( tree[ 0 ].attributes.sgsShopHeadingFilters, [ 'product_tag' ] );
	assert.match( again.notes.join( ' ' ), /it is left/ );
} );

test( 'two headings holding the same words are placed on neither', () => {
	const tree = [ 1, 2 ].map( () => ( { name: 'sgs/heading', attributes: { content: 'Everything' }, innerBlocks: [] } ) );
	const out = placeShopHeading( tree, { filters: [ 'categories' ], names: [] }, 'Everything', [] );
	assert.deepEqual( nodes( tree ), [] );
	assert.equal( out.placed, false );
	assert.match( out.notes.join( ' ' ), /2 sgs\/heading/ );
} );

const twoParts = '1 === q.makers.length ? q.makers[0] : (q.kinds.length === 1 ? q.kinds[0] : S.section)';
const linesOf = ( line ) => read( invented( twoParts, { line } ) ).lines;

test( 'MUST FAIL: an invented line following the same chain in other elements and words is read', () => {
	assert.deepEqual( linesOf( "q.makers.length === 1 ? 'Made by' : q.kinds.length === 1 ? 'Sort' : 'Browse'" ), [ { binding: 'eyebrow', words: [ 'Made by', 'Sort' ], own: 'Browse' } ] );
} );

test( 'a line that does not follow the heading\'s chain is not its line', () => {
	for ( const line of [
		"'Browse'",
		"q.makers.length === 1 ? 'Made by' : 'Browse'",
		"q.kinds.length === 1 ? 'Sort' : (q.makers.length === 1 ? 'Made by' : 'Browse')",
		"q.makers.length === 1 ? 'Made by' : (q.kinds.length === 1 ? 'Sort' : S.section)",
		"q.makers.length === 1 ? q.makers[0] : (q.kinds.length === 1 ? 'Sort' : 'Browse')",
		"q.makers.length === 1 ? '' : (q.kinds.length === 1 ? 'Sort' : 'Browse')",
	] ) {
		assert.deepEqual( linesOf( line ), [], line );
	}
} );

const lineNodes = ( t ) => findBlocks( t, 'sgs/label' ).filter( ( n ) => n.attributes.sgsShopLineFilters );

test( 'MUST FAIL: the shop template\'s line above the heading takes the words', () => {
	const artefacts = readShopArtefacts( { repo: REPO, client: 'eye-care-ward-end' } );
	const plan = planShopBlocks( artefacts, artefacts.tree );
	assert.deepEqual( lineNodes( plan.tree ).map( ( n ) => [ n.attributes.text, n.attributes.sgsShopLineFilters ] ), [
		[ 'Shop', [ { taxonomy: 'product_brand', words: 'Brand' }, { taxonomy: 'pa_style', words: 'Shape' } ] ],
	] );
	assert.match( plan.lines.join( '\n' ), /shop line -> sgs\/label/ );
} );

test( 'a shop with a fixed line writes nothing (Mama\'s)', () => {
	const artefacts = readShopArtefacts( { repo: REPO, client: 'mamas-munches-redesign' } );
	assert.deepEqual( lineNodes( planShopBlocks( artefacts, artefacts.tree ).tree ), [] );
} );

test( 'a line keeps each filter\'s words with its taxonomy when one is left out, and a doubled line takes neither', () => {
	const line = { binding: 'eyebrow', words: [ 'Made by', 'Sort' ], own: 'Browse' };
	const tree = [ { name: 'sgs/label', attributes: { text: 'Browse' }, innerBlocks: [] } ];
	placeShopLine( tree, line, [ 'makers', 'categories' ], 'Browse', [] );
	assert.deepEqual( tree[ 0 ].attributes.sgsShopLineFilters, [ { taxonomy: 'product_cat', words: 'Sort' } ] );
	const doubled = [ 1, 2 ].map( () => ( { name: 'sgs/label', attributes: { text: 'Browse' }, innerBlocks: [] } ) );
	const out = placeShopLine( doubled, line, [ 'categories', 'tags' ], 'Browse', [] );
	assert.equal( out.placed, false );
	assert.match( out.notes.join( ' ' ), /2 sgs\/label/ );
} );
