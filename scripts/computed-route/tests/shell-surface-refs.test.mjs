// A page surface whose root is the template's shared wrapper (the main every page under the page template shares) has no
// block of its own in its post, so its `cr-ref-<surface>-0` must reach the live wrapper, or the walker finds no root for the
// surface ("the live page has no element for the surface's root (gen-about-0)"). Eye Care's about, contact, help and
// my-account failed that way on 13 December 2026 once the shell comparison ignored the ref token (1ad70dc9d): the page
// template's main then carried only the first surface's ref. Tests marked MUST FAIL fail on the code before this change.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { contentUnder, shellWithRefs, splitShell } from '../lib/template-copies.mjs';
import { addRefs, refOf } from '../lib/tree.mjs';
import { copyTrees } from '../site-run.mjs';

const MAIN = { tagName: 'main', textColour: 'ink', maxWidth: { desktop: '1100px' } };
const SECTION = ( words ) => ( { name: 'sgs/container', attributes: { tagName: 'section' }, innerBlocks: [ { name: 'sgs/heading', attributes: { content: words } } ] } );
// A surface's Filled tree as Fill writes it: the main wrapper, its sections, every node holding its ref.
const page = ( surface, sections, main = MAIN ) => {
	const tree = [ { name: 'sgs/container', attributes: { ...main }, innerBlocks: sections.map( SECTION ) } ];
	addRefs( tree, surface );
	return tree;
};
const refsIn = ( tree ) => tree.flatMap( ( n ) => [ ...String( n.attributes?.className ?? '' ).split( /\s+/ ).filter( ( t ) => t.startsWith( 'cr-ref-' ) ), ...refsIn( n.innerBlocks || [] ) ] );
const entry = ( slug, from, kids ) => ( { target: { template: slug }, copy: { from, surfaces: kids } } );
const SURFACES = { 'template-page': entry( 'page', 'pages', [ 'prescription-lenses', 'about', 'contact' ] ) };
const buildDir = () => fs.mkdtempSync( path.join( os.tmpdir(), 'shell-refs-' ) );

// The page as served: the template copy with the post's content (the page's tree below the shell) in its post-content block.
const served = ( copy, filledTree ) => {
	const fill = ( nodes ) => nodes.flatMap( ( n ) => ( 'core/post-content' === n.name ? contentUnder( filledTree, copy.shell.chain ) : [ { ...n, innerBlocks: fill( n.innerBlocks || [] ) } ] ) );
	return fill( copy.tree );
};

test( 'MUST FAIL: every ref a page surface\'s Filled tree holds is on a block of the page as served, its shared wrapper\'s included', () => {
	const filled = { 'prescription-lenses': page( 'prescription-lenses', [ 'A', 'B' ] ), about: page( 'about', [ 'C' ] ), contact: page( 'contact', [ 'D', 'E' ] ) };
	const out = copyTrees( { surfaces: SURFACES, keys: [ 'template-page' ], filled, buildDir: buildDir() } ).page;
	assert.equal( out.shell.chain.length, 1, 'the three mains are one shared wrapper' );
	for ( const [ surface, tree ] of Object.entries( filled ) ) {
		const live = new Set( refsIn( served( out, tree ) ) );
		const lost = refsIn( tree ).filter( ( r ) => ! live.has( r ) );
		assert.deepEqual( lost, [], `${ surface }: refs on no served block` );
	}
	assert.ok( refsIn( out.tree ).includes( 'cr-ref-about-0' ), 'the wrapper carries about\'s root ref' );
} );

test( 'MUST FAIL: the shared wrapper holds each sharing surface\'s root ref once, after its own classes, and the shell still compares equal to every page', () => {
	const own = { ...MAIN, className: 'is-style-wide' };
	const filled = { 'prescription-lenses': page( 'prescription-lenses', [ 'A', 'A2' ], own ), about: page( 'about', [ 'B', 'B2' ], own ), contact: page( 'contact', [ 'C', 'C2' ], own ) };
	const { shell } = copyTrees( { surfaces: SURFACES, keys: [ 'template-page' ], filled, buildDir: buildDir() } ).page;
	assert.equal( shell.chain[ 0 ].attributes.className, 'is-style-wide cr-ref-prescription-lenses-0 cr-ref-about-0 cr-ref-contact-0' );
	for ( const tree of Object.values( filled ) ) {
		assert.doesNotThrow( () => contentUnder( tree, shell.chain ), 'a page still builds below the shell' );
	}
	assert.deepEqual( Object.keys( shell.surfaces ), [ 'prescription-lenses', 'about', 'contact' ] );
	assert.equal( refOf( shell.surfaces.about[ 0 ] ), 'cr-ref-about-0', 'the recorded per-surface chains keep their own ref only' );
} );

test( 'a page surface whose root is its own wrapper (no shared shell) keeps its ref on its own post, and the template gains none', () => {
	const filled = { 'prescription-lenses': page( 'prescription-lenses', [ 'A' ] ), about: page( 'about', [ 'B' ], { ...MAIN, textColour: 'white' } ), contact: page( 'contact', [ 'C' ] ) };
	const { tree, shell } = copyTrees( { surfaces: SURFACES, keys: [ 'template-page' ], filled, buildDir: buildDir() } ).page;
	assert.deepEqual( shell.chain, [], 'a different main is no shared shell' );
	assert.deepEqual( refsIn( tree ), [], 'no ref goes onto the template' );
	assert.ok( refsIn( contentUnder( filled.about, shell.chain ) ).includes( 'cr-ref-about-0' ), 'about\'s root stays in its post' );
} );

test( 'only the wrappers of the shared shell take the refs, never a node below it', () => {
	const filled = { 'prescription-lenses': page( 'prescription-lenses', [ 'A', 'A2' ] ), about: page( 'about', [ 'B', 'B2' ] ), contact: page( 'contact', [ 'C', 'C2' ] ) };
	const { tree } = copyTrees( { surfaces: SURFACES, keys: [ 'template-page' ], filled, buildDir: buildDir() } ).page;
	assert.deepEqual( refsIn( tree ).sort(), [ 'cr-ref-about-0', 'cr-ref-contact-0', 'cr-ref-prescription-lenses-0' ], 'the three roots, and none of the sections below them' );
} );

test( 'shellWithRefs adds the refs of the chains aligned from the top, keeps the node otherwise, and is idempotent', () => {
	const a = splitShell( page( 'a', [ 'X' ] ) ).chain;
	const b = splitShell( page( 'b', [ 'Y' ] ) ).chain;
	const once = shellWithRefs( a, [ a, b ] );
	assert.equal( once[ 0 ].attributes.className, 'cr-ref-a-0 cr-ref-b-0' );
	assert.deepEqual( shellWithRefs( once, [ a, b ] ), once, 'the same chains again add nothing' );
	assert.deepEqual( shellWithRefs( [], [ a, b ] ), [], 'no shell, nothing to stamp' );
	assert.equal( a[ 0 ].attributes.className, 'cr-ref-a-0', 'the input chain is not changed' );
	const bare = [ { name: 'sgs/container', attributes: { tagName: 'main' } } ];
	assert.deepEqual( shellWithRefs( bare, [ bare ] ), bare, 'a wrapper with no refs gains no className' );
} );

test( 'a shell of two wrappers takes each level\'s own refs, and a surface with a shorter chain adds none at the deeper level', () => {
	const one = ( surface ) => page( surface, [ 'Only' ] );
	const deep = [ 'prescription-lenses', 'about' ].map( ( s ) => splitShell( one( s ) ).chain );
	assert.equal( deep[ 0 ].length, 2, 'main and its one section are both shell wrappers' );
	const both = shellWithRefs( deep[ 0 ], deep );
	assert.equal( both[ 0 ].attributes.className, 'cr-ref-prescription-lenses-0 cr-ref-about-0' );
	assert.equal( both[ 1 ].attributes.className, 'cr-ref-prescription-lenses-1 cr-ref-about-1' );
	const shallow = splitShell( page( 'help', [ 'A', 'B' ] ) ).chain;
	const mixed = shellWithRefs( deep[ 0 ], [ deep[ 0 ], shallow ] );
	assert.equal( mixed[ 0 ].attributes.className, 'cr-ref-prescription-lenses-0 cr-ref-help-0' );
	assert.equal( mixed[ 1 ].attributes.className, 'cr-ref-prescription-lenses-1', 'the shorter chain has no wrapper at that level' );
} );

// The single-post copy is Filled at its own row (`copy.from: 'fill'`) and every post builds below its shell (`shell: 'single'`,
// lib/manifest-build.mjs): each post's root is that shared wrapper, so its ref must reach it as a page's reaches the page copy's.
// Indus's six articles failed so on 17 December 2026 ("the live page has no element for the surface's root").
const POSTS = {
	'template-single': { target: { template: 'single' }, copy: { from: 'fill', row: 'post:first' } },
	first: { target: { postId: 1 }, shell: 'single', contentOnly: true },
	second: { target: { postId: 2 }, shell: 'single', contentOnly: true },
	about: { target: { postId: 3 }, shell: 'page' },
};

test( 'MUST FAIL: the single copy\'s shared wrapper carries the root ref of every post built below it, and each post still builds below the shell', () => {
	const filled = { 'template-single': page( 'template-single', [ 'Article' ] ), first: page( 'first', [ 'A' ] ), second: page( 'second', [ 'B' ] ), about: page( 'about', [ 'C' ] ) };
	const { tree, shell } = copyTrees( { surfaces: POSTS, keys: [ 'template-single' ], filled, buildDir: buildDir() } ).single;
	assert.equal( shell.chain[ 0 ].attributes.className, 'cr-ref-template-single-0 cr-ref-first-0 cr-ref-second-0' );
	assert.ok( refsIn( tree ).includes( 'cr-ref-second-0' ), 'the template\'s wrapper carries the post\'s root ref' );
	for ( const post of [ 'first', 'second' ] ) {
		assert.doesNotThrow( () => contentUnder( filled[ post ], shell.chain ), `${ post } still builds below the shell` );
	}
	assert.deepEqual( Object.keys( shell.surfaces ), [ 'first', 'second' ], 'a surface under another template adds nothing' );
} );

test( 'a run of the single copy without its posts\' Fills takes each post\'s chain as the copy last recorded it', () => {
	const dir = buildDir();
	const filled = { 'template-single': page( 'template-single', [ 'Article' ] ), first: page( 'first', [ 'A' ] ), second: page( 'second', [ 'B' ] ) };
	const before = copyTrees( { surfaces: POSTS, keys: [ 'template-single' ], filled, buildDir: dir } ).single;
	fs.mkdirSync( path.join( dir, 'trees', 'template' ), { recursive: true } );
	fs.writeFileSync( path.join( dir, 'trees', 'template', 'single.shell.json' ), JSON.stringify( before.shell ) );
	const again = copyTrees( { surfaces: POSTS, keys: [ 'template-single' ], filled: { 'template-single': filled[ 'template-single' ] }, buildDir: dir } ).single;
	assert.equal( again.shell.chain[ 0 ].attributes.className, 'cr-ref-template-single-0 cr-ref-first-0 cr-ref-second-0' );
} );
