// lib/layout-posts.mjs: a run takes a header, footer or drawer surface's post from the site it builds on, never from an id a
// committed file recorded on another copy (Spec 48 FR-48-55). A stub answers for the site (no live site is read). Each test
// marked MUST FAIL fails without the code it names; the negative controls pass either way.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { layoutEntryOnSite, layoutPostsPhp, layoutRowOf, layoutRowsOnSite, pickLayoutPost, readLayoutPosts } from '../lib/layout-posts.mjs';
import { scratchEntry, surfaceOnSite, surfacesOnSite } from '../lib/site-targets.mjs';
import { prepareSite, POST_STAGES } from '../site-run.mjs';
import { applySite } from '../apply.mjs';
import { siteOverride } from '../solve.mjs';

const ROUTE = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '..' );
const source = ( f ) => fs.readFileSync( path.join( ROUTE, f ), 'utf8' );

// The posts a scratch copy holds after its layouts were made again: the committed ids (201, 203, 205) are not among them.
const POSTS = [
	{ id: 2221, type: 'sgs_header', slug: 'header', status: 'publish', rowKey: 'sgs_header:header' },
	{ id: 2223, type: 'sgs_drawer', slug: 'site-menu', status: 'publish', rowKey: 'sgs_drawer:site-menu' },
	{ id: 2225, type: 'sgs_footer', slug: 'footer', status: 'publish', rowKey: 'sgs_footer:footer' },
];
const ROW = { postType: 'sgs_header', slug: 'header', id: 201 };
const committed = {
	'indus-test': { envFile: '.claude/secrets/indus-test.env', envKey: 'INDUSTEST', postId: 9 },
	'local-indus': { envFile: '.claude/secrets/local-indus.env', envKey: 'LOCALINDUS', mirrorOf: 'indus-test', postId: 9, pluginDir: '//wsl.localhost/Ubuntu/var/www/local-indus/wp-content/plugins/sgs-blocks' },
};
const targets = { ...committed, 'local-mediatest-x': scratchEntry( { name: 'local-mediatest-x', source: 'local-indus', url: 'http://localhost:8179' }, committed ) };
const surface = ( tree, id, extra = {} ) => ( { tree, envFile: '.claude/secrets/local-indus.env', envKey: 'LOCALINDUS', site: 'local-indus', target: { postId: id }, ...extra } );
const manifest = () => ( {
	header: surface( 'trees/sgs_header/header.json', 201 ),
	'drawer-site-menu': surface( 'trees/sgs_drawer/site-menu.json', 203 ),
	footer: surface( 'trees/sgs_footer/footer.json', 205 ),
	home: surface( 'trees/page/home.json', 90 ),
	'template-page': surface( 'trees/template/page.json', undefined, { target: { template: 'page' } } ),
} );

test( 'layoutRowOf reads the row a surface builds from its tree path, and nothing for any other surface', () => {
	assert.deepEqual( layoutRowOf( { tree: 'trees/sgs_header/header.json' } ), { postType: 'sgs_header', slug: 'header', key: 'sgs_header:header' } );
	assert.deepEqual( layoutRowOf( { tree: 'trees\\sgs_drawer\\drawer-menu.json' } ), { postType: 'sgs_drawer', slug: 'drawer-menu', key: 'sgs_drawer:drawer-menu' } );
	assert.equal( layoutRowOf( { tree: 'trees/sgs_footer/footer.json' } ).key, 'sgs_footer:footer' );
	assert.equal( layoutRowOf( { tree: 'trees/page/home.json' } ), null, 'a page' );
	assert.equal( layoutRowOf( { tree: 'trees/sgs_form/enquiry.json' } ), null, 'a form is no layout' );
	assert.equal( layoutRowOf( {} ), null );
} );

test( 'MUST FAIL: pickLayoutPost takes the post carrying the row key, whatever id the file stored', () => {
	assert.deepEqual( pickLayoutPost( { row: ROW, posts: POSTS, site: 'x' } ), { id: 2221, how: 'row key' } );
	const both = [ ...POSTS, { id: 201, type: 'sgs_header', slug: 'other', status: 'publish', rowKey: 'sgs_header:old' } ];
	assert.equal( pickLayoutPost( { row: ROW, posts: both, site: 'x' } ).id, 2221, 'the stored id names another row\'s post: not taken' );
	const twins = [ ...POSTS, { id: 201, type: 'sgs_header', slug: 'header', status: 'draft', rowKey: 'sgs_header:header' } ];
	assert.equal( pickLayoutPost( { row: ROW, posts: twins, site: 'x' } ).id, 201, 'two posts carry the key: the stored id breaks the tie' );
	assert.throws( () => pickLayoutPost( { row: { ...ROW, id: 7 }, posts: twins, site: 'x' } ), /2 posts carry its row key \(2221, 201\)/ );
	assert.equal( pickLayoutPost( { row: ROW, posts: [ ...POSTS, { ...POSTS[ 0 ], id: 2300, status: 'trash' } ], site: 'x' } ).id, 2221, 'a trashed post is never taken' );
	assert.throws( () => pickLayoutPost( { row: ROW, posts: [ { id: 201, type: 'sgs_header', slug: 'header', status: 'publish', rowKey: 'sgs_header:old' } ], site: 'x' } ), /has no post there/, 'a stored id that carries another row\'s key is that row\'s post, even with the slug of this one' );
} );

test( 'MUST FAIL: pickLayoutPost keeps an unmarked stored id, falls back to the one post of that slug, and refuses otherwise', () => {
	const unmarked = [ { id: 201, type: 'sgs_header', slug: 'renamed', status: 'publish', rowKey: '' } ];
	assert.deepEqual( pickLayoutPost( { row: ROW, posts: unmarked, site: 'x' } ), { id: 201, how: 'stored id' } );
	const bySlug = [ { id: 300, type: 'sgs_header', slug: 'header', status: 'publish', rowKey: '' } ];
	assert.deepEqual( pickLayoutPost( { row: ROW, posts: bySlug, site: 'x' } ), { id: 300, how: 'slug' } );
	const two = [ ...bySlug, { id: 301, type: 'sgs_header', slug: 'header', status: 'publish', rowKey: '' } ];
	assert.throws( () => pickLayoutPost( { row: ROW, posts: two, site: 'x' } ), /has no post there/, 'two same-slug posts cannot be told apart' );
	assert.throws( () => pickLayoutPost( { row: ROW, posts: [ { id: 201, type: 'sgs_footer', slug: 'header', status: 'publish', rowKey: '' } ], site: 'x' } ), /has no post there/, 'the stored id names a post of another type' );
	assert.throws( () => pickLayoutPost( { row: ROW, posts: [ { id: 201, type: 'sgs_header', slug: 'header', status: 'trash', rowKey: '' } ], site: 'x' } ), /has no post there/, 'a trashed stored id' );
	assert.throws( () => pickLayoutPost( { row: ROW, posts: [], site: 'local-mediatest-x', client: 'indus-foods' } ), /layout row sgs_header:header on local-mediatest-x has no post there: its stored id 201 .*site-build\.mjs indus-foods --site local-mediatest-x/ );
	assert.throws( () => pickLayoutPost( { row: { ...ROW, id: null }, posts: [], site: 'x' } ), /stored id none/ );
} );

test( 'MUST FAIL: layoutEntryOnSite puts the site\'s own post id where the entry holds it, and reads the site only for a layout entry on another site', () => {
	let reads = 0;
	const posts = () => ( reads++, POSTS );
	const header = layoutEntryOnSite( surface( 'trees/sgs_header/header.json', 201 ), 'local-mediatest-x', { posts } );
	assert.equal( header.target.postId, 2221 );
	assert.equal( header.tree, 'trees/sgs_header/header.json', 'the rest of the entry is kept' );
	const applyShape = layoutEntryOnSite( { name: 'header', site: 'local-indus', tree: 'trees/sgs_header/header.json', postId: 201 }, 'local-mediatest-x', { posts } );
	assert.equal( applyShape.postId, 2221, 'apply holds the id as postId' );
	assert.equal( 'target' in applyShape, false );
	assert.equal( reads, 2 );
	layoutEntryOnSite( surface( 'trees/page/home.json', 90 ), 'local-mediatest-x', { posts } );
	layoutEntryOnSite( surface( 'trees/sgs_header/header.json', 201 ), 'local-indus', { posts } );
	layoutEntryOnSite( surface( 'trees/sgs_header/header.json', 201 ), null, { posts } );
	assert.equal( reads, 2, 'a page, the entry\'s own site and no site read nothing' );
	const own = surface( 'trees/sgs_header/header.json', 201 );
	assert.equal( layoutEntryOnSite( own, 'local-indus', { posts } ), own, 'negative control: on its own site the entry is returned as it is' );
} );

test( 'MUST FAIL: surfaceOnSite and surfacesOnSite move a layout surface onto the site\'s post and keep every other post id', () => {
	const on = surfacesOnSite( manifest(), 'local-mediatest-x', targets, { layout: POSTS } );
	assert.deepEqual( [ on.header.target.postId, on[ 'drawer-site-menu' ].target.postId, on.footer.target.postId ], [ 2221, 2223, 2225 ] );
	assert.equal( on.home.target.postId, 90, 'a page keeps its id: a copy holds the same pages under the same ids' );
	assert.deepEqual( on[ 'template-page' ].target, { template: 'page' } );
	assert.equal( on.header.envKey, 'LOCALMEDIATESTX', 'still moved onto the site' );
	assert.equal( surfaceOnSite( manifest().header, 'local-mediatest-x', targets, { layout: POSTS } ).target.postId, 2221 );
	assert.throws( () => surfaceOnSite( manifest().header, 'local-mediatest-x', targets, { layout: [], client: 'indus-foods' } ), /layout row sgs_header:header on local-mediatest-x has no post there/ );
	assert.throws( () => surfaceOnSite( manifest().header, 'local-mediatest-x', targets, { layout: () => { throw new Error( 'read' ); } } ), /read/, 'the stub is the only source' );
} );

test( 'MUST FAIL: a layout surface outside `only` is not looked up, so a site without that layout still runs the others', () => {
	const none = [];
	const on = surfacesOnSite( manifest(), 'local-mediatest-x', targets, { only: [ 'home' ], layout: none } );
	assert.equal( on.header.target.postId, 201, 'kept: nothing builds it' );
	assert.equal( on.header.site, 'local-mediatest-x' );
	assert.throws( () => surfacesOnSite( manifest(), 'local-mediatest-x', targets, { only: [ 'home', 'footer' ], layout: none } ), /sgs_footer:footer/ );
	assert.throws( () => surfacesOnSite( manifest(), 'local-mediatest-x', targets, { layout: none } ), /sgs_header:header/, 'no `only`: every surface is run' );
	assert.equal( surfacesOnSite( manifest(), 'local-mediatest-x', targets, { layout: false } ).header.target.postId, 201, '`false` leaves every layout id' );
} );

test( 'MUST FAIL: layoutRowsOnSite gives each layout row the id of the surface that builds it, so the row and its surface name one post', () => {
	const rows = [ { postType: 'sgs_header', slug: 'header', id: 201 }, { postType: 'sgs_footer', slug: 'footer', id: 205 }, { postType: 'page', slug: 'home', id: 90 }, { postType: 'sgs_drawer', slug: 'site-menu', id: 203 } ];
	const on = layoutRowsOnSite( rows, surfacesOnSite( manifest(), 'local-mediatest-x', targets, { layout: POSTS } ) );
	assert.deepEqual( on.map( ( r ) => r.id ), [ 2221, 2225, 90, 2223 ] );
	assert.equal( rows[ 0 ].id, 201, 'the input is not changed' );
	const kept = layoutRowsOnSite( rows, surfacesOnSite( manifest(), 'local-mediatest-x', targets, { only: [ 'home' ], layout: [] } ) );
	assert.equal( kept[ 0 ].id, 201, 'negative control: a surface that was not looked up leaves its row' );
	assert.equal( layoutRowsOnSite( [ { postType: 'page', slug: 'header', id: 5 } ], { header: surface( 'trees/sgs_header/header.json', 9 ) } )[ 0 ].id, 5, 'only a layout row takes an id' );
} );

test( 'MUST FAIL: readLayoutPosts reads the marker line among a site\'s notices, and says what came back when it is missing', () => {
	const asked = [];
	const wp = ( args, input ) => ( asked.push( { args, input } ), `Notice: a plugin said something\nSGS_LAYOUT_POSTS:${ JSON.stringify( POSTS ) }\n` );
	assert.deepEqual( readLayoutPosts( wp ), POSTS );
	assert.deepEqual( asked[ 0 ].args, [ 'eval-file', '-' ] );
	assert.match( asked[ 0 ].input, /^<\?php\n/ );
	assert.throws( () => readLayoutPosts( () => 'Fatal error: boom' ), /could not be read from the site: Fatal error: boom/ );
	assert.throws( () => readLayoutPosts( () => '' ), /no output/ );
	const php = layoutPostsPhp();
	for ( const t of [ 'sgs_header', 'sgs_drawer', 'sgs_footer' ] ) {
		assert.ok( php.includes( `'${ t }'` ), `${ t } is listed` );
	}
	assert.ok( php.includes( '_sgs_site_build_row' ), 'the row key meta' );
	assert.ok( ! php.includes( 'trash' ), 'trashed posts are never listed' );
	assert.ok( ! /update_|delete_|wp_insert/.test( php ), 'the read writes nothing' );
} );

// The secrets file of the scratch copy the apply reads the address from.
function withSecrets( fn ) {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'cr-layout-' ) );
	fs.mkdirSync( path.join( dir, '.claude', 'secrets' ), { recursive: true } );
	fs.writeFileSync( path.join( dir, '.claude', 'secrets', 'local-mediatest-x.env' ), 'WP_URL_LOCALMEDIATESTX=http://localhost:8179\n' );
	const was = process.env.SGS_SECRETS_ROOT;
	process.env.SGS_SECRETS_ROOT = dir;
	try {
		return fn();
	} finally {
		undefined === was ? delete process.env.SGS_SECRETS_ROOT : ( process.env.SGS_SECRETS_ROOT = was );
	}
}

test( 'MUST FAIL: site-run, apply and solve all move a layout surface onto the site\'s post', () => withSecrets( () => {
	const run = prepareSite( { site: 'local-mediatest-x', surfaces: manifest(), targets, repo: '/nowhere', layout: POSTS, client: 'indus-foods', liveOverride: 'http://localhost:8179' } );
	assert.equal( run.surfaces.header.target.postId, 2221, 'site-run builds the post the site holds' );
	assert.equal( run.surfaces.home.target.postId, 90 );
	const loaded = [ { name: 'header', site: 'local-indus', tree: 'trees/sgs_header/header.json', postId: 201, cfg: {} } ];
	assert.equal( applySite( { surfaces: loaded, named: 'local-mediatest-x', targets, repo: '/nowhere', layout: POSTS } ).surfaces[ 0 ].postId, 2221 );
	assert.equal( siteOverride( manifest().footer, 'local-mediatest-x', targets, () => 'http://localhost:8179', { layout: POSTS } ).surface.target.postId, 2225, 'solve writes the post the site holds' );
	assert.equal( siteOverride( manifest().footer, null, targets, () => '' ).surface.target.postId, 205, 'negative control: no --site, the surface as it is' );
	assert.deepEqual( POST_STAGES.slice().sort(), [ 'apply', 'build', 'shop-look', 'solve', 'verify', 'walk' ], 'the stages that open a surface\'s post on the site' );
} ) );

test( 'MUST FAIL: the commands that open a layout post on a site read its id from the surface moved onto that site', () => {
	assert.match( source( 'part-look.mjs' ), /own && site \? layoutEntryOnSite\( own, site, \{ posts: \(\) => layoutPostsOf\( site, readTargets\(\) \), client \} \) : own/, 'part-look: the header entry on --site' );
	assert.match( source( 'solve.mjs' ), /assertWritable\( s\.target, \{ calibrationTargets: targets, surfaces: \{ \.\.\.surfaces, \[ surface \]: s \} \} \)/, 'solve: R-47-11 judges the post it writes' );
	assert.match( source( 'trial.mjs' ), /walkerCfg, target: placed\.target \}/, 'trial: opens the post of the site' );
	assert.match( source( 'site-run.mjs' ), /layoutRowsOnSite\( readJson\( path\.join\( build, 'page-map\.json' \) \), surfaces \)/, 'site-run: the rows follow the surfaces' );
} );
