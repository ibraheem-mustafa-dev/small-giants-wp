// R104 inside the site run (lib/site-run-nav-current.mjs): the one full rerun, `site-run.mjs <client> --site <site> --stages
// inventory,propose,fill,build,solve,apply,shop-look,walk`, reads the draft's header marks before it proposes and writes each page's and product's own
// menu item after it builds, recording the menus' item identifiers first; the skeleton then carries markPageOwnItem on the header and drawer menus.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { navCurrentReadStep, navCurrentSteps, navCurrentWriteStep } from '../lib/site-run-nav-current.mjs';
import { runPasses } from '../lib/site-run-solve.mjs';
import { carriedIds } from '../lib/skeleton-carried.mjs';
import { makeContent } from '../lib/skeleton-write-content.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';
import { NAV_CURRENT_META } from '../lib/nav-current-item.mjs';
import { fakeWp } from './r104-fake-wp.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const FULL = 'inventory,propose,fill,build,solve,apply,shop-look,walk'.split( ',' );
const row = ( o ) => ( { route: null, parent: null, template: null, menus: [], collection: 'static', flags: [], id: null, ...o } );

function repoWith( { navCurrent } ) {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'r104-run-' ) );
	const build = path.join( repo, 'sites', 'c', 'build' );
	fs.mkdirSync( build, { recursive: true } );
	fs.writeFileSync( path.join( build, 'page-map.json' ), `${ JSON.stringify( [ row( { route: 'Product.dc.html', slug: 'product', postType: 'product' } ), row( { route: 'Help.dc.html', slug: 'help', postType: 'page', id: 7 } ) ], null, 2 ) }\n` );
	navCurrent && fs.writeFileSync( path.join( build, 'nav-current.json' ), JSON.stringify( navCurrent ) );
	return repo;
}
const state = { menus: [ { slug: 'header', owner: 'header', id: 3, items: [ { title: 'Shop', shown: 'Shop', objectId: 11, parent: 0 }, { title: 'Gifts', shown: 'Gifts', objectId: 12, parent: 0 } ] } ] };
// The site: the site state read answers with the menus; the writer's own PHP runs for real over a store.
const siteOf = ( o ) => {
	const wp = fakeWp( o );
	const asked = [];
	return { wp, asked, runPhp: ( code ) => ( asked.push( code.includes( NAV_CURRENT_META ) ? 'nav' : 'state' ), code.includes( NAV_CURRENT_META ) ? wp.runPhp( code ) : JSON.stringify( state ) ) };
};

test( 'the stage list of the one full rerun runs both the reader and the writer; a list without propose and build runs neither', () => {
	assert.deepEqual( navCurrentSteps( FULL ), { read: true, write: true } );
	assert.deepEqual( navCurrentSteps( [ 'inventory', 'propose' ] ), { read: true, write: false } );
	assert.deepEqual( navCurrentSteps( [ 'build' ] ), { read: false, write: true } );
	assert.deepEqual( navCurrentSteps( [ 'solve', 'apply', 'shop-look', 'walk' ] ), { read: false, write: false }, 'negative control: a run of the later stages alone touches neither' );
} );

test( 'the reader runs for the full rerun with the repository and client, and not for a run that does not propose', async () => {
	const calls = [];
	const read = async ( o ) => ( calls.push( o ), 0 );
	assert.deepEqual( ( await navCurrentReadStep( { repo: 'R', client: 'c', stages: FULL, read } ) ).ran, true );
	assert.deepEqual( calls, [ { repo: 'R', client: 'c' } ] );
	assert.equal( ( await navCurrentReadStep( { repo: 'R', client: 'c', stages: [ 'build', 'solve' ], read } ) ).ran, false );
	assert.equal( calls.length, 1, 'a run without inventory or propose does not read' );
	assert.equal( ( await navCurrentReadStep( { repo: 'R', client: 'c', stages: FULL, read: async () => 1 } ) ).code, 1, 'a failed read is the stage\'s exit code' );
} );

test( 'the writer records the header menu\'s item identifiers first, then writes the product\'s and page\'s own item once, with no hand step', () => {
	const repo = repoWith( { navCurrent: { pages: { 'page:help': 'Gifts' }, products: { zookies: 'Shop' } } } );
	const site = siteOf( { products: { zookies: 51 }, posts: [ 7 ] } );
	const r = navCurrentWriteStep( { repo, client: 'c', site: 's', targets: {}, stages: FULL, runPhp: site.runPhp } );
	assert.equal( r.code, 0, r.lines.join( '\n' ) );
	assert.equal( site.asked[ 0 ], 'state', 'the menus are read and recorded before the meta is written' );
	const map = JSON.parse( fs.readFileSync( path.join( repo, 'sites', 'c', 'build', 'menu-map.json' ), 'utf8' ) );
	assert.deepEqual( map.sites.s.items.header, { Shop: 'id:11', Gifts: 'id:12' } );
	assert.deepEqual( site.wp.meta, { 51: 'id:11', 7: 'id:12' } );
	const again = navCurrentWriteStep( { repo, client: 'c', site: 's', targets: {}, stages: FULL, runPhp: site.runPhp } );
	assert.equal( again.code, 0 );
	assert.match( again.lines.join( '\n' ), /already hold their own menu item/, 'a second run writes nothing' );
	const skipped = navCurrentWriteStep( { repo, client: 'c', site: 's', targets: {}, stages: [ 'propose' ], runPhp: site.runPhp } );
	assert.equal( skipped.ran, false, 'negative control: a run with no build stage writes nothing' );
} );

test( 'a run in which the draft marks no item writes nothing and still succeeds', () => {
	const repo = repoWith( { navCurrent: { pages: {}, products: {} } } );
	const site = siteOf( {} );
	const r = navCurrentWriteStep( { repo, client: 'c', site: 's', targets: {}, stages: FULL, runPhp: site.runPhp } );
	assert.equal( r.code, 0 );
	assert.deepEqual( site.asked, [ 'state' ] );
} );

test( 'runPasses writes the own menu items after every surface is built and before Solve measures anything', async () => {
	const order = [];
	const pool = async ( list, fn ) => Promise.all( list.map( fn ) );
	await runPasses( {
		ready: [ 'a', 'b' ], pool, waves: ( l ) => [ l ],
		build: async ( c ) => ( order.push( `build ${ c }` ), c ), toast: async () => order.push( 'toast' ), navCurrent: async () => order.push( 'nav-current' ),
		solve: async ( c ) => ( order.push( `solve ${ c }` ), c ), apply: async ( c ) => ( order.push( `apply ${ c }` ), c ), shopLook: async () => {}, walk: async () => {},
	} );
	assert.deepEqual( order.slice( 0, 5 ), [ 'build a', 'build b', 'toast', 'nav-current', 'solve a' ] );
} );

test( 'site-run.mjs calls the reader before the surfaces are proposed and hands the writer to runPasses', () => {
	const src = fs.readFileSync( path.resolve( HERE, '../site-run.mjs' ), 'utf8' );
	const read = src.indexOf( 'navCurrentReadStep( {' );
	const looked = src.indexOf( 'const looked =' );
	const prepared = src.indexOf( 'await pool( hostsFirst( keys, hostOf )' );
	assert.ok( read > 0 && read < looked && looked < prepared, 'the reader runs before the first surface is prepared (inventory, propose)' );
	assert.match( src, /navCurrent: async \(\) => \{[^]*navCurrentWriteStep\( \{ repo: REPO, client, site, targets: readTargets\(\), stages, runPhp \} \)/ );
	assert.match( src, /if \( navCurrentSteps\( stages \)\.read \) \{\s+const t = Date\.now\(\);\s+const r = await navCurrentReadStep\( \{ repo: REPO, client, stages \} \)/, 'the reader runs when the stage list asks for it' );
	assert.match( src, /if \( ! navCurrentSteps\( stages \)\.write \) \{\s+return;\s+\}\s+const t = Date\.now\(\);\s+try \{\s+const r = navCurrentWriteStep/, 'the writer returns only for a list without build' );
	assert.match( src, /import \{ navCurrentReadStep, navCurrentSteps, navCurrentWriteStep \} from '\.\/lib\/site-run-nav-current\.mjs'/ );
} );

// The skeleton's side, with the attribute present (the framework database learns it on a reseed): a header or drawer menu block carries markPageOwnItem only
// when the file the reader wrote marks something.
const db = openDb( fixtureDb( {
	blocks: [ { slug: 'sgs/navlike', title: 'navlike', category: 'sgs', type: 'dynamic' } ],
	block_attributes: [ { block_slug: 'sgs/navlike', attr_name: 'markPageOwnItem', attr_type: 'boolean' } ],
	block_composition: [ { block_slug: 'sgs/navlike', composition_role: 'leaf' } ],
} ) );
const facts = loadFacts( { db, client: '' } );
const carriedAttrsOf = ( repo, surfaceKind ) => {
	const els = [ { key: 'root', tag: 'aside', parentKey: null, allText: '', attrs: {} }, { key: 'n', tag: 'nav', parentKey: 'root', allText: 'Home', attrs: {} }, { key: 'n/a', tag: 'a', parentKey: 'n', allText: 'Home', words: 'Home', attrs: { href: '#/x' } } ];
	const m = { words: () => '', textWithBreaks: () => '', ownWords: () => '', blockKids: () => [], els, byKey: Object.fromEntries( els.map( ( e ) => [ e.key, e ] ) ) };
	const carried = { ...carriedIds( { repo, client: 'c', site: 's' } ), menu: () => null, items: () => ( {} ) };
	return makeContent( { m, facts, view: 1440, carried, draftLinks: { menuItems: [] }, surfaceKind, surfaceId: 'S-02', siteLink: () => ( { kind: 'none' } ) } ).carriedAttrs( 'sgs/navlike', els[ 1 ] ).attrs;
};

test( 'the skeleton carries markPageOwnItem on the header and drawer menus once the reader has written a mark, and not before', () => {
	const marked = repoWith( { navCurrent: { pages: {}, products: { zookies: 'Shop' } } } );
	assert.equal( carriedAttrsOf( marked, 'header' ).markPageOwnItem, true );
	assert.equal( carriedAttrsOf( marked, 'drawer' ).markPageOwnItem, true );
	assert.equal( carriedAttrsOf( marked, 'footer' ).markPageOwnItem, undefined, 'a footer menu is no header item' );
	assert.equal( carriedAttrsOf( repoWith( { navCurrent: { pages: {}, products: {} } } ), 'header' ).markPageOwnItem, undefined, 'a draft that marks nothing leaves the setting unset' );
	assert.equal( carriedAttrsOf( repoWith( {} ), 'header' ).markPageOwnItem, undefined, 'no file: unset' );
} );
