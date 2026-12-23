// Proves the site trail (lib/site-trail.mjs, lib/site-trail-site.mjs, Spec 48 FR-48-123): a trail at the top of a first section
// that another draft page repeats leaves the page's tree and becomes one look, one option and each page's own values, while a
// trail drawn once, on a product page or lower down stays as it is. The fixtures are an invented client with no real names.
// Run: node --test tests/site-trail.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { markSiteTrail, mergeAsks, planSiteTrail, recordTrails, siteTrailOfSurface, topTrail, trailIn, viewType, withoutSiteTrail } from '../lib/site-trail.mjs';
import { asksFile, recordSiteTrail, saveAsks, siteTrailPhp, solveTrail, takeAsks, writeSiteTrail } from '../lib/site-trail-site.mjs';
import { originMap, skeletonNodes } from '../lib/fill-skeleton.mjs';
import { filledByRef } from '../lib/run-ledger-build.mjs';
import { writeRound } from '../solve.mjs';

const made = [];
test.after( () => made.forEach( ( d ) => fs.rmSync( d, { recursive: true, force: true } ) ) );
const tmp = () => {
	const d = fs.mkdtempSync( path.join( os.tmpdir(), 'site-trail-' ) );
	made.push( d );
	return d;
};
const writeJson = ( file, data ) => {
	fs.mkdirSync( path.dirname( file ), { recursive: true } );
	fs.writeFileSync( file, JSON.stringify( data ) );
};

// An inventory whose first section holds a trail (Start / Sheds / Potting sheds), then a heading. `home`: the first crumb's
// words. `lead`: words drawn before the section, so the trail is no longer at the top.
function inventory( { home = 'Start', lead = null, separator = '/', last = 'Potting sheds' } = {} ) {
	const el = ( key, parentKey, words, extra = {} ) => ( { key, parentKey, tag: 'div', words, attrs: {}, ...extra } );
	return { elements: [
		...( lead ? [ el( 'b', null, lead ) ] : [] ),
		el( 'S', null, '', { tag: 'section' } ),
		el( 'W', 'S', '' ),
		el( 'T', 'W', '' ),
		el( 'a1', 'T', home, { tag: 'a', attrs: { href: '#/' } } ),
		el( 's1', 'T', separator, { tag: 'span' } ),
		el( 'a2', 'T', 'Sheds', { tag: 'a', attrs: { href: '#/sheds' } } ),
		el( 's2', 'T', separator, { tag: 'span' } ),
		el( 'c', 'T', last, { tag: 'span' } ),
		el( 'B', 'W', '' ),
		el( 'h', 'B', last, { tag: 'h1' } ),
	] };
}

test( 'the trail at the top of the first section is found, with the element drawn after it', () => {
	const t = topTrail( inventory() );
	assert.equal( t.key, 'T' );
	assert.equal( t.next, 'B' );
	assert.equal( topTrail( inventory( { lead: 'Sale ends Friday' } ) ), null, 'negative control: words before it, so it is not the top' );
	const loose = inventory();
	loose.elements.splice( loose.elements.findIndex( ( e ) => 's2' === e.key ), 1 );
	assert.equal( topTrail( loose ), null, 'a separator missing between two crumbs' );
} );

// A client of three pages: two share a trail, the third is a product page.
function client( pages ) {
	const buildDir = tmp();
	const surfaces = {};
	for ( const [ key, p ] of Object.entries( pages ) ) {
		surfaces[ key ] = { intakeSurface: `page-${ key }`, target: p.template ? { template: p.template } : { postId: 1 }, ...( p.copy ? { copy: p.copy } : {} ) };
		p.inventory && writeJson( path.join( buildDir, 'skeleton', `${ key }.inventory.json` ), p.inventory );
	}
	return { buildDir, surfaces };
}

test( 'MUST FAIL: a trail another page repeats is a site trail; one drawn once or on a product page is not', () => {
	const two = client( { sheds: { inventory: inventory() }, fences: { inventory: inventory( { last: 'Fences' } ) }, item: { inventory: inventory(), template: 'single-product' } } );
	const found = siteTrailOfSurface( { ...two, surface: 'sheds', inventory: inventory() } );
	assert.deepEqual( found, { key: 'T', next: 'B', pages: [ 'page-fences' ] } );
	assert.equal( siteTrailOfSurface( { ...two, surface: 'item', inventory: inventory() } ), null, 'the product page\'s trail is the shop\'s own' );
	const one = client( { sheds: { inventory: inventory() }, fences: { inventory: inventory( { home: 'Shop' } ) } } );
	assert.equal( siteTrailOfSurface( { ...one, surface: 'sheds', inventory: inventory() } ), null, 'no other page draws the same trail' );
} );

const trail = ( ref, attributes = {} ) => ( { name: 'sgs/breadcrumbs', draftRef: { tpl: 'T' }, attributes: { className: ref, ...attributes }, innerBlocks: [] } );
const hero = ( kids, textColour ) => [ { name: 'sgs/hero', attributes: textColour ? { textColour } : {}, innerBlocks: kids } ];
const isTrail = ( name ) => 'sgs/breadcrumbs' === name;

test( 'the marked trail leaves the built tree and stays in the Filled tree', () => {
	const tree = hero( [ trail( 'cr-ref-sheds-1' ), { name: 'sgs/heading', attributes: {}, innerBlocks: [] } ] );
	const node = markSiteTrail( tree, { trail: { key: 'T', next: 'B' }, isTrail, finder: ( key ) => ( { tpl: key } ) } );
	assert.equal( node, tree[ 0 ].innerBlocks[ 0 ] );
	assert.equal( node.siteTrail, true );
	assert.deepEqual( node.draftSpaceAfter, { tpl: 'B' } );
	const bare = withoutSiteTrail( tree );
	assert.deepEqual( bare[ 0 ].innerBlocks.map( ( n ) => n.name ), [ 'sgs/heading' ] );
	assert.equal( tree[ 0 ].innerBlocks.length, 2, 'the Filled tree is untouched' );
	assert.equal( withoutSiteTrail( bare ), bare, 'negative control: a tree with no site trail is the same object' );
	const other = hero( [ { ...trail( 'x' ), draftRef: { tpl: 'Z' } } ] );
	assert.equal( markSiteTrail( other, { trail: { key: 'T', next: null }, isTrail, finder: () => null } ), null, 'a trail elsewhere is left as it was' );
} );

test( 'MUST FAIL: Fill reads the trail as a node but not as its host\'s child, and records it in the origin map', () => {
	const tree = hero( [ trail( 'a' ), { name: 'sgs/heading', draftRef: { tpl: 'h' }, attributes: {}, innerBlocks: [] } ] );
	Object.assign( tree[ 0 ].innerBlocks[ 0 ], { siteTrail: true, draftRef: { tpl: 'Root/5#0' } } );
	const nodes = skeletonNodes( tree );
	assert.equal( nodes.length, 3, 'every node is read' );
	assert.deepEqual( nodes[ 0 ].children, [ 2 ], 'the host\'s children leave the trail out' );
	assert.equal( originMap( nodes, { 0: 'r0', 1: 'r1', 2: 'r2' } ).r1.siteTrail, true );
} );

test( 'the record holds a site trail, an absence, and nothing for a page that places its own', () => {
	const surfaces = { a: { intakeSurface: 'page-a', target: {} }, b: { intakeSurface: 'page-b', target: {} }, c: { intakeSurface: 'page-c', target: {} }, header: { intakeSurface: 'header', target: {} } };
	const marked = hero( [ { ...trail( 'cr-ref-a-1', { separator: '/' } ), siteTrail: true } ], 'ink' );
	const out = recordTrails( { b: { old: true }, c: null }, { trees: { a: marked, b: hero( [] ), c: hero( [ trail( 'x' ) ] ), header: hero( [] ) }, surfaces, isTrail } );
	assert.deepEqual( out.a, { block: 'sgs/breadcrumbs', ref: 'cr-ref-a-1', attributes: { separator: '/' }, textColour: 'ink' } );
	assert.equal( out.b, null );
	assert.equal( 'c' in out, false, 'a placed trail says nothing about the site\'s' );
	assert.equal( 'header' in out, false );
	assert.deepEqual( trailIn( marked, isTrail ).site.textColour, 'ink' );
} );

test( 'the view type is the plugin\'s own name for the page', () => {
	assert.equal( viewType( { postType: 'page', slug: 'news', template: 'home' } ), 'archive' );
	assert.equal( viewType( { postType: 'page', slug: 'basket', template: 'page' } ), 'shop-steps' );
	assert.equal( viewType( { postType: 'shop', slug: 'store' } ), 'shop' );
	assert.equal( viewType( { postType: 'post', slug: 'a', template: 'single' } ), 'post' );
} );

const SNAPSHOT = { settings: { color: { palette: [ { slug: 'ink', color: '#222222' }, { slug: 'paper', color: '#ffffff' }, { slug: 'moss', color: '#335533' } ] } }, styles: { color: { text: 'var(--wp--preset--color--ink)' } } };
const ROWS = [
	{ postType: 'page', slug: 'home', title: 'Home', template: 'front-page' },
	{ postType: 'page', slug: 'sheds', title: 'Sheds', template: 'page' },
	{ postType: 'page', slug: 'potting', title: 'Potting sheds', parent: 'sheds', template: 'page' },
	{ postType: 'page', slug: 'fences', title: 'Fences', template: 'page' },
	{ postType: 'page', slug: 'plain', title: 'Plain', template: 'page' },
	{ postType: 'post', slug: 'news-one', title: 'News one', template: 'single' },
	{ postType: 'post', slug: 'news-two', title: 'News two', template: 'single' },
];
const look = ( more = {} ) => ( { separator: '/', fontWeight: '600', linkColour: 'ink', separatorColour: 'ink', currentColour: 'ink', sgsCustomCss: '& { color: var(--wp--preset--color--ink); }', ...more } );
const rec = ( ref, attributes, textColour = null ) => ( { block: 'sgs/breadcrumbs', ref, attributes, textColour } );
const address = ( row ) => `/${ row.slug }/`;

test( 'MUST FAIL: one look, the section colour left unset, and each page only what WordPress does not know', () => {
	const recorded = {
		sheds: rec( 'cr-ref-sheds-1', look( { middleCrumbLabel: 'Garden', middleCrumbUrl: '/garden/', currentCrumbLabel: 'Sheds' } ) ),
		potting: rec( 'cr-ref-potting-1', look( { middleCrumbLabel: 'Sheds', middleCrumbUrl: '/sheds/', currentCrumbLabel: 'Potting' } ) ),
		fences: rec( 'cr-ref-fences-1', look( { linkColour: 'paper', separatorColour: 'paper', currentColour: 'paper', sgsCustomCss: '& { color: var(--wp--preset--color--paper); }' } ), 'paper' ),
		plain: null,
		home: null,
	};
	const plan = planSiteTrail( { recorded, surfaces: {}, rows: ROWS, snapshot: SNAPSHOT, address } );
	assert.deepEqual( plan.part, { fontWeight: '600', separator: '/', linkUnderline: 'none' }, 'no colour: each equals its section\'s own' );
	assert.deepEqual( plan.option, { mode: 'automatic', types: [ 'page' ] } );
	const meta = Object.fromEntries( plan.pages.map( ( p ) => [ p.slug, p.meta ] ) );
	assert.deepEqual( meta.sheds, { sectionLabel: 'Garden', sectionUrl: '/garden/', className: 'cr-ref-sheds-1' } );
	assert.deepEqual( meta.potting, { label: 'Potting', className: 'cr-ref-potting-1' }, 'the parent page is the section WordPress already names' );
	assert.deepEqual( meta.plain, { hide: true } );
	assert.equal( meta.home, undefined, 'the front page draws none' );
	assert.deepEqual( plan.disagreements, [] );
} );

test( 'a colour of its own goes to the part, or to the page where pages differ, and every other difference is reported', () => {
	const recorded = {
		sheds: rec( 'r1', look( { linkColour: 'moss', fontWeight: '600' } ) ),
		fences: rec( 'r2', look( { fontWeight: '500' } ) ),
		plain: rec( 'r3', look( { linkColour: 'moss', fontWeight: '600' } ) ),
	};
	const plan = planSiteTrail( { recorded, surfaces: {}, rows: ROWS, snapshot: SNAPSHOT, address } );
	assert.equal( plan.part.fontWeight, '600', 'the value most pages hold' );
	assert.equal( plan.part.linkColour, undefined );
	const meta = Object.fromEntries( plan.pages.map( ( p ) => [ p.slug, p.meta ] ) );
	assert.equal( meta.sheds.colour, 'moss' );
	assert.equal( meta.fences.colour, undefined, 'the section\'s own colour is not a page colour' );
	assert.deepEqual( plan.disagreements.map( ( d ) => d.setting ), [ 'fontWeight', 'linkColour' ] );
	const all = planSiteTrail( { recorded: { sheds: rec( 'r1', look( { linkColour: 'moss' } ) ), fences: rec( 'r2', look( { linkColour: 'moss' } ) ) }, surfaces: {}, rows: ROWS, snapshot: SNAPSHOT, address } );
	assert.equal( all.part.linkColour, 'moss' );
	assert.equal( all.part.linkColourHover, 'moss', 'a placed block keeps its link colour on hover' );
} );

test( 'MUST FAIL: a hover colour that is the section\'s own on most pages is left unset, and the pages that differ are reported', () => {
	// The white section's page holds the other sections' text colour as its hover colour: written to the part, its trail would
	// turn that colour under the pointer.
	const white = { linkColour: 'paper', linkColourHover: 'ink', sgsCustomCss: '& { color: var(--wp--preset--color--paper); }' };
	const recorded = { sheds: rec( 'r1', look( { linkColourHover: 'ink' } ) ), potting: rec( 'r2', look( { linkColourHover: 'ink' } ) ), fences: rec( 'r3', look( white ), 'paper' ) };
	const plan = planSiteTrail( { recorded, surfaces: {}, rows: ROWS, snapshot: SNAPSHOT, address } );
	assert.equal( plan.part.linkColourHover, undefined );
	assert.deepEqual( plan.disagreements.filter( ( d ) => 'linkColourHover' === d.setting ).map( ( d ) => d.chosen ), [ 'each page keeps its section\'s own colour' ] );
	// Negative control: a hover colour no section holds is the trail's own.
	const own = planSiteTrail( { recorded: { sheds: rec( 'r1', look( { linkColourHover: 'moss' } ) ), potting: rec( 'r2', look( { linkColourHover: 'moss' } ) ) }, surfaces: {}, rows: ROWS, snapshot: SNAPSHOT, address } );
	assert.equal( own.part.linkColourHover, 'moss' );
} );

test( 'a template surface speaks for the posts with no record of their own, and its ref rides on the post it is walked at', () => {
	const surfaces = { 'template-single': { copy: { from: 'fill' }, target: { template: 'single' } } };
	const recorded = { 'template-single': rec( 't1', look( { middleCrumbLabel: 'News', middleCrumbUrl: '/news/', currentCrumbLabel: 'Article' } ) ), 'news-one': rec( 'p1', look( { currentCrumbLabel: 'News one' } ) ) };
	const plan = planSiteTrail( { recorded, surfaces, rows: ROWS, snapshot: SNAPSHOT, address } );
	const meta = Object.fromEntries( plan.pages.map( ( p ) => [ p.slug, p.meta ] ) );
	assert.equal( meta[ 'news-one' ].className, 'p1 t1' );
	assert.equal( meta[ 'news-two' ].label, 'Article' );
	assert.equal( meta[ 'news-two' ].className, 't1' );
	assert.equal( planSiteTrail( { recorded: { plain: null }, surfaces: {}, rows: ROWS, snapshot: SNAPSHOT, address } ), null, 'no page shows a site trail' );
} );

test( 'MUST FAIL: the record, the part\'s tree and the writes', async () => {
	const buildDir = tmp();
	const surfaces = { sheds: { intakeSurface: 'page-sheds', target: {} } };
	const trees = { sheds: hero( [ { ...trail( 'cr-ref-sheds-1', look() ), siteTrail: true } ] ) };
	const plan = recordSiteTrail( { buildDir, surfaces, trees, rows: ROWS, snapshot: SNAPSHOT } );
	assert.equal( plan.block, 'sgs/breadcrumbs' );
	const part = JSON.parse( fs.readFileSync( path.join( buildDir, 'trees', 'template-part', 'breadcrumbs.json' ), 'utf8' ) );
	assert.deepEqual( part, [ { name: 'sgs/breadcrumbs', attributes: plan.part, innerBlocks: [] } ] );
	assert.deepEqual( solveTrail( buildDir, 'sheds' ), { ref: 'cr-ref-sheds-1', block: 'sgs/breadcrumbs', part: plan.part } );
	assert.equal( solveTrail( buildDir, 'fences' ), null );

	const built = [];
	const answers = { option: plan.option, written: 1, missing: [] };
	const ok = await writeSiteTrail( { buildDir, plan, rows: ROWS, buildPart: async ( slug ) => built.push( slug ), runPhp: () => `notice\n${ JSON.stringify( answers ) }` } );
	assert.deepEqual( built, [ 'breadcrumbs' ] );
	assert.equal( ok.ok, true );
	const old = await writeSiteTrail( { buildDir, plan, buildPart: async () => {}, runPhp: () => 'null' } );
	assert.equal( old.ok, false, 'a plugin with no site trail is said, never passed' );
	const lost = await writeSiteTrail( { buildDir, plan, buildPart: async () => {}, runPhp: () => JSON.stringify( { ...answers, missing: [ 'page/sheds' ] } ) } );
	assert.match( lost.detail, /page\/sheds/ );
	assert.match( siteTrailPhp( plan ), /array_merge\( is_array\( \$stored \)/, 'what the site already hides stays' );
} );

// The writes' PHP run by the php CLI against a stand-in for the site's posts: [ id, type, slug, parent id, row key ].
// Returns { <post id>: its trail meta }.
function written( php, posts ) {
	const file = path.join( tmp(), 'write.php' );
	fs.writeFileSync( file, `<?php
namespace SGS\\Blocks { class Page_Breadcrumbs {} }
namespace {
define( 'OBJECT', 'OBJECT' );
$GLOBALS['posts'] = array();
foreach ( json_decode( '${ JSON.stringify( posts ) }' ) as $p ) {
	$GLOBALS['posts'][ $p[0] ] = (object) array( 'ID' => $p[0], 'post_type' => $p[1], 'post_name' => $p[2], 'post_parent' => $p[3], 'row' => $p[4], 'meta' => null );
}
function get_option( $n, $d = false ) { return $GLOBALS['options'][ $n ] ?? $d; }
function update_option( $n, $v ) { $GLOBALS['options'][ $n ] = $v; }
function wp_slash( $v ) { return $v; }
function wp_json_encode( $v ) { return json_encode( $v ); }
function get_post( $id ) { return $GLOBALS['posts'][ $id ] ?? null; }
function get_post_meta( $id, $key, $one ) { return $GLOBALS['posts'][ $id ]->row; }
function update_post_meta( $id, $key, $v ) { $GLOBALS['posts'][ $id ]->meta = $v; }
function delete_post_meta( $id, $key ) { $GLOBALS['posts'][ $id ]->meta = null; }
function get_posts( $q ) {
	return array_values( array_filter( $GLOBALS['posts'], fn( $p ) => $p->post_type === $q['post_type'] && ( isset( $q['name'] ) ? $p->post_name === $q['name'] : $p->row === $q['meta_value'] ) ) );
}
function get_page_by_path( $path, $output, $type ) {
	foreach ( $GLOBALS['posts'] as $p ) {
		$up = array();
		for ( $at = $p; $at; $at = get_post( $at->post_parent ) ) {
			array_unshift( $up, $at->post_name );
		}
		if ( $p->post_type === $type && implode( '/', $up ) === $path ) {
			return $p;
		}
	}
	return null;
}
${ php }
echo "\\n", json_encode( array_map( fn( $p ) => $p->meta, $GLOBALS['posts'] ) );
}
` );
	return JSON.parse( execFileSync( 'php', [ file ], { encoding: 'utf8' } ).trim().split( /\r?\n/ ).pop() );
}

test( 'MUST FAIL: of two pages with one slug under different parents, the row\'s own page is written', () => {
	const rows = [
		{ postType: 'page', slug: 'careers', route: 'careers' },
		{ postType: 'page', slug: 'apply', route: 'careers-apply', parent: 'careers' },
	];
	const php = ( plan ) => siteTrailPhp( { option: { mode: 'automatic', types: [ 'page' ] }, pages: [ { postType: 'page', slug: 'apply', meta: { label: 'Join' } } ] }, plan );
	// Post 5 is another page with the slug, made before the row's own (post 9, under Careers).
	const site = [ [ 3, 'page', 'trade', 0, '' ], [ 4, 'page', 'careers', 0, '' ], [ 5, 'page', 'apply', 3, '' ], [ 9, 'page', 'apply', 4, '' ] ];
	const own = { 5: null, 9: { label: 'Join' } };
	const metaOf = ( out ) => ( { 5: out[ 5 ], 9: out[ 9 ] } );
	assert.deepEqual( metaOf( written( php( rows ), site ) ), own, 'by its full path' );
	const marked = site.map( ( p ) => ( 9 === p[ 0 ] ? [ 9, 'page', 'apply-2', 0, 'page:apply' ] : p ) );
	assert.deepEqual( metaOf( written( php( rows ), marked ) ), own, 'by the row key the site build marked' );
	// The row's recorded id is taken only where the post there is the row's: an id can come from another copy of the site.
	const withId = ( id ) => rows.map( ( r ) => ( 'apply' === r.slug ? { ...r, id } : r ) );
	assert.deepEqual( metaOf( written( php( withId( 9 ) ), site ) ), own );
	assert.deepEqual( metaOf( written( php( withId( 4 ) ), site ) ), own, 'an id naming another slug is not the row\'s' );
	const other = site.map( ( p ) => ( 5 === p[ 0 ] ? [ 5, 'page', 'apply', 3, 'page:trade-apply' ] : p ) );
	assert.deepEqual( metaOf( written( php( withId( 5 ) ), other ) ), own, 'an id another row made is not the row\'s' );
} );

test( 'MUST FAIL: the part takes only what every compared page asks, at one value', () => {
	assert.deepEqual( mergeAsks( { a: [ { attr: 'fontSize', value: 14 } ], b: [ { attr: 'fontSize', value: 14 } ] } ).apply, { fontSize: 14 } );
	const some = mergeAsks( { a: [ { attr: 'fontSize', value: 14 } ], b: [] } );
	assert.deepEqual( some.apply, {} );
	assert.deepEqual( some.report, [ { attr: 'fontSize', value: 14, surfaces: [ 'a' ] } ] );
	assert.deepEqual( mergeAsks( { a: [ { attr: 'fontSize', value: 14 } ] } ).apply, {}, 'one page is never every page' );
	assert.deepEqual( mergeAsks( { a: [ { attr: 'currentCrumbLabel', value: 'x' } ], b: [ { attr: 'currentCrumbLabel', value: 'x' } ] } ).apply, {} );
	// The draft spaces its trail with its parent's gap, so its computed margin is 0: the space under it is Fill's alone.
	const flat = { attr: 'margin', value: { desktop: { bottom: '0px' } } };
	const spaced = mergeAsks( { a: [ flat ], b: [ flat ] } );
	assert.deepEqual( [ spaced.apply, spaced.report.length ], [ {}, 1 ] );
} );

test( 'the asks a run saved are joined into the record\'s part, and older ones are not', () => {
	const buildDir = tmp();
	writeJson( path.join( buildDir, 'site-trail.json' ), { surfaces: {}, block: 'sgs/breadcrumbs', part: { separator: '/' }, option: { mode: 'automatic', types: [] }, pages: [], disagreements: [] } );
	saveAsks( buildDir, 'a', [ { attr: 'fontWeight', after: '600' } ] );
	saveAsks( buildDir, 'b', [ { attr: 'fontWeight', after: '600' } ] );
	const stale = takeAsks( { buildDir, keys: [ 'a', 'b' ], since: Date.now() + 60000 } );
	assert.equal( stale.compared, 0 );
	const now = takeAsks( { buildDir, keys: [ 'a', 'b', 'c' ] } );
	assert.equal( now.compared, 2 );
	assert.deepEqual( JSON.parse( fs.readFileSync( path.join( buildDir, 'site-trail.json' ), 'utf8' ) ).part, { separator: '/', fontWeight: '600' } );
	assert.ok( fs.existsSync( asksFile( buildDir, 'a' ) ) );
} );

test( 'a ledger row finds its node by the ref it carries, so a tree without the trail keeps its numbers', () => {
	const bare = hero( [ { name: 'sgs/heading', attributes: { className: 'cr-ref-s-2' }, innerBlocks: [] } ] );
	bare[ 0 ].attributes.className = 'cr-ref-s-0';
	assert.equal( filledByRef( bare, 's' ).get( 'cr-ref-s-2' ).block, 'sgs/heading' );
} );

test( 'MUST FAIL: Solve says the trail\'s rows belong to the part, never that the tree lost the node', () => {
	const rows = [ { kind: 'style', key: 'font-weight', draft: '600', live: '400', ref: 'cr-ref-s-1', path: '' } ];
	const run = ( width ) => ( { state: 'opening', width, pairs: { t: { draft: { styles: { 'font-weight': '600' } }, diffs: rows.map( ( r ) => ( { ...r } ) ) } } } );
	const report = { runs: [ run( 375 ), run( 768 ), run( 1440 ) ] };
	const opts = { db: null, snapshot: { palette: [] }, log: [], stateMap: { opening: null }, calFor: () => null, round: 1 };
	const r = writeRound( report, hero( [] ), { ...opts, outside: new Map( [ [ 'cr-ref-s-1', { gap: 'linked', detail: 'the part' } ] ] ) } );
	assert.deepEqual( Object.values( r.gaps ).map( ( g ) => g.gap ), [ 'linked' ] );
	const bare = writeRound( report, hero( [] ), opts );
	assert.deepEqual( Object.values( bare.gaps ).map( ( g ) => g.gap ), [ 'unmapped' ], 'negative control' );
} );
