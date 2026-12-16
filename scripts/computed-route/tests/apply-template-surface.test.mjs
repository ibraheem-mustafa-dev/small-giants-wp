// A template copy runs the same Apply a page does (R245, Spec 48 FR-48-94): the applier reads and patches the saved template a copy's blocks
// live in, through the same families, and the site run's apply stage no longer skips it. Run: node --test tests/apply-template-surface.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { decideSurface } from '../apply.mjs';
import { FAMILIES } from '../lib/apply-families.mjs';
import { loadSurfaces } from '../lib/apply-targets.mjs';
import { recordIndex } from '../lib/apply-records.mjs';
import { openDb } from '../lib/db.mjs';

const db = openDb();
const rawSnapshot = JSON.parse( fs.readFileSync( new URL( '../../../sites/indus-foods/theme-snapshot.json', import.meta.url ), 'utf8' ) );
const source = fs.readFileSync( new URL( '../site-run.mjs', import.meta.url ), 'utf8' );
const applier = fs.readFileSync( new URL( '../apply.mjs', import.meta.url ), 'utf8' );
const later = ( file ) => import( file );

// A planted client: a page (`about`, post 5), a basket template copy that builds its own tree, a shell copy from its pages and a single-post copy.
function planted() {
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'r245-' ) );
	const build = path.join( repo, 'sites', 'c', 'build' );
	fs.mkdirSync( path.join( build, 'qa', 'parity' ), { recursive: true } );
	const entry = ( target, extra = {} ) => ( { site: 'local-c', target, ...extra } );
	fs.writeFileSync( path.join( build, 'surfaces.json' ), JSON.stringify( {
		about: entry( { postId: 5 }, { shell: 'page' } ),
		'template-cart': entry( { template: 'cart' }, { copy: { from: 'fill', row: 'page:cart' } } ),
		'template-single': entry( { template: 'single' }, { copy: { from: 'fill', row: 'post:x' } } ),
		'template-page': entry( { template: 'page' }, { copy: { from: 'pages', surfaces: [ 'about' ] } } ),
	} ) );
	for ( const [ name, ref, tpl ] of [ [ 'about', 'cr-ref-about-1', 'Root/9#0' ], [ 'template-cart', 'cr-ref-template-cart-1', 'Root/9#0' ], [ 'template-single', 'cr-ref-template-single-1', 'Root/9#0' ] ] ) {
		fs.writeFileSync( path.join( build, 'qa', 'parity', `${ name }.fill.mjs` ), `export default { draft: { url: 'http://127.0.0.1:1/' }, live: { url: 'http://localhost:1/' }, pairs: [ { live: '.${ ref }', draft: { tpl: '${ tpl }' } } ] };\n` );
		fs.writeFileSync( path.join( build, `${ name }.origin.json` ), JSON.stringify( { [ ref ]: { tpl, fingerprint: { tag: 'div' } } } ) );
	}
	return repo;
}

test( 'MUST FAIL: loadSurfaces holds a template copy that builds its own tree, with its template, and no other template copy', async () => {
	const { surfaces, skipped } = await loadSurfaces( { repo: planted(), client: 'c', draftOrigin: 'http://127.0.0.1:5181' } );
	assert.deepEqual( surfaces.map( ( s ) => [ s.name, s.postId, s.template ?? null ] ), [ [ 'about', 5, null ], [ 'template-cart', null, 'cart' ] ] );
	assert.deepEqual( skipped.map( ( s ) => s.surface ).sort(), [ 'template-page', 'template-single' ] );
} );

test( 'MUST FAIL: a template surface takes the saved template\'s post, and a template the site does not hold is listed, not read', async () => {
	const { placeSurfaces, templateReads } = await later( '../lib/apply-template-surface.mjs' );
	const surfaces = [ { name: 'about', postId: 5 }, { name: 'template-cart', postId: null, template: 'cart' }, { name: 'template-checkout', postId: null, template: 'checkout' }, { name: 'blog', postId: 131, shell: 'home' } ];
	assert.deepEqual( templateReads( surfaces ), [ 'template:cart', 'template:checkout', 'template:home' ] );
	const { placed, missing } = placeSurfaces( { surfaces, blocks: { templates: { cart: 77, checkout: 0, home: 88 } } } );
	assert.deepEqual( placed.map( ( s ) => [ s.name, s.postId ] ), [ [ 'about', 5 ], [ 'template-cart', 77 ], [ 'blog', 88 ] ] );
	assert.deepEqual( missing.map( ( m ) => m.surface ), [ 'template-checkout' ] );
	assert.match( missing[ 0 ].why, /checkout template is not saved/ );
	// A posts page whose template is not saved keeps its page, as it did before.
	assert.deepEqual( placeSurfaces( { surfaces: [ { name: 'blog', postId: 131, shell: 'home' } ], blocks: { templates: { home: 0 } } } ).placed.map( ( s ) => s.postId ), [ 131 ] );
} );

test( 'MUST FAIL: the applier reads the saved template of each template surface and places the surfaces on it before it decides anything', () => {
	assert.match( applier, /readBlocks\( site, \[ \.\.\.onSite\.map\( \( s \) => s\.postId \)\.filter\( Boolean \), \.\.\.templateReads\( onSite \) \], tmp \)/ );
	assert.match( applier, /placeSurfaces\( \{ surfaces: onSite, blocks \} \)/ );
} );

test( 'MUST FAIL: the apply stage skips a shell copy, a surface with no post and a non-local site, and runs a template copy that builds its own tree', async () => {
	const { applySkip } = await later( '../lib/site-run-apply-skip.mjs' );
	const cart = { target: { template: 'cart' }, copy: { from: 'fill' } };
	assert.equal( applySkip( { entry: cart, site: 'local-c', address: '/cart/' } ), null );
	assert.equal( applySkip( { entry: { target: { postId: 5 } }, site: 'local-c', address: '/about/' } ), null );
	assert.match( applySkip( { entry: { target: { template: 'page' }, copy: { from: 'pages' } }, site: 'local-c', address: '/' } ).why, /no draft surface of its own/ );
	assert.match( applySkip( { entry: { target: { template: 'single' }, copy: { from: 'fill' } }, site: 'local-c', address: '/' } ).why, /no draft surface of its own/ );
	assert.match( applySkip( { entry: { target: {} }, site: 'local-c', address: '/' } ).why, /no post behind/ );
	assert.match( applySkip( { entry: cart, site: 'local-c', address: null } ).why, /only at a WooCommerce endpoint/ );
	assert.deepEqual( applySkip( { entry: cart, site: 'indus-test', address: '/cart/' } ), { why: 'indus-test is not a local mirror', na: false } );
	assert.match( source, /const skip = applySkip\( \{ entry, site, address: ctx\.address \} \);/ );
} );

// The same draft element on a page and on a template copy: an entrance (the motion family) and a hover indent (the state-motion family).
const records = [ { id: 'TR-9', element: { dc: 'D', template_tpl_id: '9' }, trigger: { type: 'hover' }, properties: [ { property: 'padding-left', from: null, to: '12px', duration_ms: 220, delay_ms: 0, easing: 'ease-out' } ], mechanism: 'css-transition', duration_ms: 220 } ];
const entrance = ( key ) => ( { key, own: true, frames: [ { opacity: 0, transform: 'translateY(28px)', filter: 'blur(8px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' } ], options: { duration: 900, delay: 80, easing: 'ease' } } );
function opsOf( surface, ref, blockName ) {
	const side = { 1440: { facts: { [ ref ]: { box: { y: 240 }, styles: { 'padding-left': '6px' } } }, headerHeight: 0, animate: [ entrance( ref ) ] } };
	const live = { 1440: { facts: { [ ref ]: { styles: {} } } } };
	const blocks = { [ surface.postId ]: { blocks: { [ ref ]: { block: blockName, attrs: { className: ref } } }, duplicates: [] } };
	const calFor = Object.assign( () => null, { prepare: () => {} } );
	const s = { ...surface, pairs: [ { key: ref, ref, tpl: 'Root/9#0', owns: [], reach: [] } ], coverage: false };
	return decideSurface( { surface: s, drafts: side, lives: live, blocks, families: FAMILIES, ledger: new Map(), db, records, recordsIndex: recordIndex( records, 'D' ), calFor, rawSnapshot, skeleton: [] } ).ops;
}

test( 'MUST FAIL: a template copy takes the same Apply writes as a page from the same draft, an entrance and a state motion included', async () => {
	const { placeSurfaces } = await later( '../lib/apply-template-surface.mjs' );
	const { placed: [ page, copy ] } = placeSurfaces( { surfaces: [ { name: 'about', postId: 5 }, { name: 'template-cart', postId: null, template: 'cart' } ], blocks: { templates: { cart: 77 } } } );
	const onPage = opsOf( page, 'cr-ref-about-1', 'sgs/container' );
	const onCopy = opsOf( copy, 'cr-ref-template-cart-1', 'sgs/container' );
	const shape = ( ops ) => ops.map( ( o ) => [ o.family, o.prop, JSON.stringify( o.writes ) ] );
	assert.ok( onPage.some( ( o ) => 'motion' === o.family ), 'the page takes an entrance' );
	assert.ok( onPage.some( ( o ) => 'statemotion' === o.family ), 'the page takes the hover indent' );
	assert.deepEqual( shape( onCopy ), shape( onPage ) );
	assert.ok( onCopy.every( ( o ) => 77 === o.postId ), 'each write goes to the saved template\'s post' );
} );
