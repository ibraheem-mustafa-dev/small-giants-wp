// Fix card R124 (IN-124, IN-129..IN-135, IN-137, IN-138): the blog page and the article template carry the draft's design. WordPress prints
// the `home` template for the page set as the posts page and never that page's own content, and the `single` copy held the theme's stock
// article (a second breadcrumb, the title, byline, featured image, post navigation and comments) around posts that already hold the
// draft's whole article. The settled change: the posts page is a draft page whose whole Filled tree is the home template (like a
// WooCommerce page), and the single copy is the shell around the post's own content, with each post's tree below that shell.
// Inputs: each client's real page map (tests/fixtures/blog-template/<client>.page-map.json) and the theme's real single template.
// Open: binding the article banner to the post's own fields and moving the related-posts grid into the template (see the spec note).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { THEME_TEMPLATES, commonChain, contentUnder, copySource, copyTree, servedTemplates, splitShell, themeContent } from '../lib/template-copies.mjs';
import { builtTemplate } from '../lib/site-build-map.mjs';
import { planBuild } from '../lib/site-build-plan.mjs';
import { buildManifest, templateSurfaces } from '../lib/manifest-build.mjs';
import { copyTrees } from '../site-run.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const rowsOf = ( client ) => JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'blog-template', `${ client }.page-map.json` ), 'utf8' ) );
const all = ( tree, out = [] ) => {
	tree.forEach( ( n ) => {
		out.push( n );
		all( n.innerBlocks || [], out );
	} );
	return out;
};
const SECTION = ( t ) => ( { name: 'sgs/container', attributes: { tagName: 'section' }, innerBlocks: [ { name: 'sgs/heading', attributes: { content: t } } ] } );
const PAGE = ( ...ts ) => [ { name: 'sgs/container', attributes: { tagName: 'div', backgroundColour: 'cream' }, innerBlocks: ts.map( SECTION ) } ];
const target = { envFile: 'e.env', envKey: 'K' };
const manifestOf = ( rows ) => buildManifest( {
	client: 'c', site: 's', rows, target, entryFile: 'Site.dc.html', vocab: [ { state: 'hover' } ],
	records: rows.filter( ( r ) => [ 'page', 'post' ].includes( r.postType ) ).map( ( r, i ) => ( { id: `S-${ i }`, kind: 'page', name: r.title ?? r.slug, page_key: r.route ?? r.slug, route: `/${ r.route ?? r.slug }`, states: [ { name: 'Default', keys: {} } ], dc: 'Site' } ) ),
} );
const STOCK = themeContent( 'single', THEME_TEMPLATES );
// The stock article's own blocks, never its structure (the containers and the frame's template parts a copy holds too).
const STRUCTURE = [ 'core/post-content', 'sgs/container', 'core/template-part' ];
const stockNames = [ ...new Set( all( STOCK ).map( ( n ) => n.name ) ) ].filter( ( n ) => ! STRUCTURE.includes( n ) );

test( 'harness: the theme\'s own single template still holds the stock article blocks the copy must leave out', () => {
	for ( const name of [ 'core/post-title', 'core/post-featured-image', 'core/post-navigation-link', 'core/comments', 'sgs/breadcrumbs' ] ) {
		assert.ok( stockNames.includes( name ), `${ name } is in the theme's single template` );
	}
} );

test( 'MUST FAIL: Indus\'s single copy is the shell around the post\'s own content, with none of the theme\'s stock article blocks', () => {
	const surfaces = manifestOf( rowsOf( 'indus' ) ).entries;
	const out = copyTrees( { surfaces, keys: Object.keys( surfaces ), filled: { 'template-single': PAGE( 'Article', 'More from the blog' ) }, buildDir: fs.mkdtempSync( path.join( os.tmpdir(), 'r124-' ) ) } );
	const names = all( out.single.tree ).map( ( n ) => n.name );
	assert.deepEqual( names.filter( ( n ) => stockNames.includes( n ) ), [], 'the single copy holds the theme\'s stock blocks' );
	assert.ok( names.includes( 'core/post-content' ) );
	assert.deepEqual( [ out.single.tree[ 0 ].attributes.slug, out.single.tree.at( -1 ).attributes.slug ], [ 'header', 'footer' ] );
	assert.deepEqual( out.single.shell.chain.map( ( n ) => n.attributes.backgroundColour ), [ 'cream' ], 'the draft\'s wrapper is the copy\'s shell' );
	assert.equal( names.filter( ( n ) => 'sgs/heading' === n ).length, 0, 'the article\'s own words stay in each post, never in the template' );
} );

test( 'MUST FAIL: planBuild builds the same single copy from Indus\'s page map', () => {
	const rows = rowsOf( 'indus' ).map( ( r ) => ( { ...r, id: null } ) );
	const files = { 'sites/c/build/trees/post/supporting-the-trade-through-ramadan.json': PAGE( 'Article' ) };
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'r124-plan-' ) );
	for ( const [ rel, body ] of Object.entries( files ) ) {
		fs.mkdirSync( path.dirname( path.join( repo, rel ) ), { recursive: true } );
		fs.writeFileSync( path.join( repo, rel ), JSON.stringify( body ) );
	}
	const state = { holders: {}, posts: {}, marked: {}, menus: [], locations: {}, registeredLocations: [ 'primary', 'footer' ], templates: { page: [] }, options: { show_on_front: 'posts', page_on_front: '0', page_for_posts: '0', permalink_structure: '/%postname%/' }, pointers: { header: 0, footer: 0, drawer: 0 }, pointerKeys: {}, templateHashes: {}, templateContent: {}, templateSaved: {}, customTemplates: [], wooDefaults: {} };
	const single = planBuild( { rows, state, repo, client: 'c' } ).actions.find( ( a ) => 'template' === a.type && 'single' === a.template );
	assert.deepEqual( all( single.tree ).map( ( n ) => n.name ).filter( ( n ) => stockNames.includes( n ) ), [] );
	assert.ok( all( single.tree ).some( ( n ) => 'core/post-content' === n.name ) );
} );

test( 'MUST FAIL: Indus\'s posts page is the draft blog page\'s whole filled tree, and its six posts sit under the single shell', () => {
	const rows = rowsOf( 'indus' );
	assert.equal( copySource( rows, 'home' ), 'whole' );
	const blog = rows.find( ( r ) => 'blog' === r.slug );
	assert.equal( builtTemplate( blog ), 'home' );
	const out = manifestOf( rows );
	assert.deepEqual( out.entries.blog.copy, { from: 'whole' } );
	assert.deepEqual( out.entries.blog.target, { template: 'home' } );
	assert.equal( 'template-home' in out.entries, false, 'no second surface builds the home template' );
	assert.equal( 'shell' in out.entries.blog, false );
	const posts = rows.filter( ( r ) => 'post' === r.postType );
	assert.equal( posts.length, 6 );
	posts.forEach( ( r ) => {
		const e = out.entries[ `post:${ r.slug }` ] ?? Object.values( out.entries ).find( ( x ) => x.target?.postId === r.id );
		assert.equal( e.shell, 'single', `${ r.slug } sits under the single shell` );
		assert.equal( e.contentOnly, true );
	} );
	assert.equal( out.entries[ 'template-single' ].copy.from, 'fill' );
	// The whole blog tree goes in the frame: the draft's banner, filter row, post list and call to action, no stock home loop.
	const whole = copyTree( { slug: 'home', whole: PAGE( 'Blog banner', 'Filter row', 'Posts', 'Call to action' ) } );
	assert.deepEqual( all( whole ).filter( ( n ) => 'sgs/heading' === n.name ).map( ( n ) => n.attributes.content ), [ 'Blog banner', 'Filter row', 'Posts', 'Call to action' ] );
	assert.ok( ! all( whole ).some( ( n ) => 'core/query' === n.name ) );
} );

test( 'controls: Mama\'s and Eye Care have no posts page and no posts, so no template or row changes (their page rows keep their templates and shells)', () => {
	for ( const client of [ 'mamas', 'eyecare' ] ) {
		const rows = rowsOf( client );
		assert.ok( ! servedTemplates( rows ).includes( 'home' ) && ! servedTemplates( rows ).includes( 'single' ), client );
		assert.equal( copySource( rows, 'home' ), null );
		assert.equal( rows.filter( ( r ) => builtTemplate( r ) === 'home' ).length, 0 );
		assert.ok( ! templateSurfaces( rows ).some( ( c ) => [ 'home', 'single' ].includes( c.slug ) ) );
		const out = manifestOf( rows );
		assert.ok( ! Object.values( out.entries ).some( ( e ) => 'single' === e.shell ) );
	}
	const front = { slug: 'home', postType: 'page', template: 'front-page', id: 1 };
	const plain = { slug: 'about', postType: 'page', template: 'page', id: 2 };
	assert.deepEqual( [ builtTemplate( front ), builtTemplate( plain ), builtTemplate( { slug: 'x', postType: 'post', template: 'home' } ) ], [ null, null, null ], 'only a page row naming home is the posts page' );
} );

// The shell a post sits under: the template's recorded chain (tests/fixtures/blog-template/indus-single.shell.json, the real one) names its
// main container by the template surface's `cr-ref-` handle, and each post's tree names its own by the post's, so the comparison reads
// everything else. The post trees are Indus's real Ramadan and Falak posts, kept to their top three levels.
const readJson = ( f ) => JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'blog-template', f ), 'utf8' ) );
const SHELL = readJson( 'indus-single.shell.json' ).chain;
const POSTS = { ramadan: readJson( 'indus-post-supporting.tree.json' ), falak: readJson( 'indus-post-falak.tree.json' ) };

test( 'MUST FAIL: a real Indus post builds under the single template\'s recorded shell, whose main container carries another surface\'s cr-ref handle', () => {
	assert.match( SHELL[ 0 ].attributes.className, /^cr-ref-template-single-0$/ );
	for ( const [ name, tree ] of Object.entries( POSTS ) ) {
		assert.notEqual( tree[ 0 ].attributes.className, SHELL[ 0 ].attributes.className, `${ name } has its own handle` );
		const content = contentUnder( tree, SHELL );
		assert.deepEqual( content.map( ( n ) => n.name ), tree[ 0 ].innerBlocks.map( ( n ) => n.name ), `${ name }: the post holds what sits below the main container` );
	}
	assert.deepEqual( commonChain( Object.values( POSTS ).map( ( t ) => splitShell( t ).chain.slice( 0, 1 ) ) ).map( ( n ) => n.attributes.tagName ), [ 'main' ], 'two posts share the wrapper though their handles differ' );
} );

test( 'a post prints its banner, article body and related-posts grid once: the single copy\'s post-content is replaced by the post\'s own content', () => {
	for ( const [ name, tree ] of Object.entries( POSTS ) ) {
		const copy = copyTree( { slug: 'single', chain: SHELL } );
		const printed = ( nodes ) => nodes.flatMap( ( n ) => ( 'core/post-content' === n.name ? contentUnder( tree, SHELL ) : [ { ...n, innerBlocks: printed( n.innerBlocks || [] ) } ] ) );
		const page = all( printed( copy ) );
		const count = ( test ) => page.filter( test ).length;
		assert.equal( count( ( n ) => 'sgs/hero' === n.name ), 1, `${ name }: one banner` );
		assert.equal( count( ( n ) => 'article' === n.attributes?.tagName ), 1, `${ name }: one article body` );
		assert.equal( count( ( n ) => 'sgs/post-grid' === n.name ), 1, `${ name }: one related-posts grid` );
		assert.equal( count( ( n ) => 'main' === n.attributes?.tagName ), 1, `${ name }: one main container` );
		assert.equal( count( ( n ) => 'sgs/breadcrumbs' === n.name ), 1, `${ name }: one breadcrumb trail (the banner\'s)` );
		assert.equal( count( ( n ) => [ 'core/post-title', 'core/post-featured-image', 'core/post-navigation-link', 'core/comments' ].includes( n.name ) ), 0 );
	}
} );

test( 'negative controls: a post whose main container differs in any setting other than its handle still does not sit under the shell, and a class beside the handle counts', () => {
	const other = JSON.parse( JSON.stringify( POSTS.ramadan ) );
	other[ 0 ].attributes.textColour = 'cream';
	assert.throws( () => contentUnder( other, SHELL ), /does not start with the template's shell/ );
	const classed = JSON.parse( JSON.stringify( POSTS.ramadan ) );
	classed[ 0 ].attributes.className += ' is-style-wide';
	assert.throws( () => contentUnder( classed, SHELL ), /does not start with the template's shell/ );
	assert.throws( () => contentUnder( [ { ...POSTS.ramadan[ 0 ], name: 'sgs/section' } ], SHELL ), /does not start with the template's shell/ );
} );
