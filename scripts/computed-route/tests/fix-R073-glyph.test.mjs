// Fix card R073 (half 3): the tile symbols of a picture-tile grid are uploaded and named in the cards' `glyphImage` (Bean's ruling Z1#4,
// 2026-12-13: reuse glyphImage, no new setting, set glyphSize from the draft's drawn width).
// A draft draws each tile's symbol as an inline svg. Before this, the proposal left a handover ("upload each card's glyph as its glyph
// image") and nothing was uploaded. Now:
//   propose  lib/skeleton-picture-tiles.mjs reads each tile's one svg (markup with its computed paint, width at 1440) into the proposal's
//            `pictureTileGrids.glyphs` and decides `glyphSize` from the drawn width, with no handover;
//   place    lib/tile-glyphs.mjs::placeTileGlyphs writes the files, uploads and names each hit in the grid node's `tileGlyphs`;
//   fill     lib/fill-list-content.mjs::withTileGlyphs gives item k the glyphImage of tile k.
// Offline: a synthetic loop (as tests/skeleton-picture-tiles.test.mjs), the real Home inventory fixture (tests/fixtures/fix-R073), the real
// framework DB, a temp folder for the files and a fake upload. The upload itself is lib/media-upload.mjs (proved by its own tests).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.mjs';
import { blockSchema } from '../lib/resolve.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { calKeysFor, calTagsFor, calSettingsFor, calPartsFor } from '../lib/skeleton-context.mjs';
import { inventoryModel } from '../lib/skeleton-model.mjs';
import { pictureTileGrids } from '../lib/skeleton-picture-tiles.mjs';
import { tileGlyph, glyphSizeOf, glyphFile, glyphDir, writeGlyphs, placeTileGlyphs } from '../lib/tile-glyphs.mjs';
import { withTileGlyphs, listContentWrites } from '../lib/fill-list-content.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '../../..' );
const CACHE = path.join( HERE, 'fixtures', 'records' );
const CLIENT = 'eye-care-ward-end';
const db = openDb();
const quiet = ( fn ) => {
	const log = console.log;
	console.log = () => {};
	try {
		return fn();
	} finally {
		console.log = log;
	}
};
const nodes = ( list ) => list.flatMap( ( n ) => [ n, ...nodes( n.innerBlocks || [] ) ] );

// ---- propose ---------------------------------------------------------------------------------------------------------------------------
const SVG = ( i ) => `<svg viewBox="0 0 24 24" width="72" height="72" fill="none" stroke="rgb(20, 40, ${ i })"><path d="M2 ${ i }h20"/></svg>`;
const num = ( key ) => Number( /\/(\d+)#/.exec( key )[ 1 ] );
const place = ( x ) => ( { 375: { x, y: 300, w: 300, h: 360 }, 768: { x, y: 300, w: 300, h: 360 }, 1440: { x, y: 300, w: 300, h: 360 } } );
const el = ( key, parentKey, tag, words = '', x = {} ) => ( { key, parentKey, depth: x.depth ?? 1, tag, template: 'Root', tpl: num( key ), attrs: x.attrs || {}, words, allText: words, membership: x.loop ? [ { kind: 'sc-for', list: '{{ tiles }}', as: 's', tpl: String( x.loop ) } ] : [], srcTag: tag, srcOwnText: words, snippet: x.snippet ?? `<${ tag } data-dc-tpl="${ num( key ) }">${ words }</${ tag }>`, box: x.box || place( 0, 100, 1200, 80 ), visible: { 375: true, 768: true, 1440: true }, display: 'block', flexDirection: 'row', screenshots: {}, ...( x.position ? { position: x.position } : {} ), ...( x.svg ? { svg: x.svg } : {} ) } );
const inv = ( elements ) => ( { generated: 'test', source: 'test', root: 'div', keyFormat: 'tpl', checks: { duplicateKeys: 0 }, elements } );
const TITLES = [ 'Pilot', 'Wayfarer', 'Round', 'Square' ];
const ABS = { 375: 'absolute', 768: 'absolute', 1440: 'absolute' };
const PHOTO = ( i ) => `background-size: cover; background-image: url("https://example.com/shape-${ i }.jpg");`;
// A tile: a link with an address holding a picture layer, a title, and (when `svg` is a function) one inline svg symbol of the width it draws.
const tile = ( i, svg ) => [
	el( `Root/10#${ i }`, 'Root/4#0', 'a', '', { depth: 3, loop: 9, box: place( i * 320 ), attrs: { href: `https://example.com/shop/${ i }/` } } ),
	el( `Root/13#${ i }`, `Root/10#${ i }`, 'span', '', { depth: 4, loop: 9, position: ABS, attrs: { style: PHOTO( i ) } } ),
	...( svg ? [ svg( i ) ] : [] ),
	el( `Root/12#${ i }`, `Root/10#${ i }`, 'span', TITLES[ i ], { depth: 4, loop: 9 } ),
];
const glyphEl = ( i, w = 72, markup = SVG( i ) ) => el( `Root/11#${ i }`, `Root/10#${ i }`, 'svg', '', { depth: 4, loop: 9, box: { 375: { x: 0, y: 0, w, h: w }, 768: { x: 0, y: 0, w, h: w }, 1440: { x: 0, y: 0, w, h: w } }, svg: markup } );
const page = ( tiles ) => [
	el( 'Root/1#0', null, 'div', '', { depth: 0 } ),
	el( 'Root/2#0', 'Root/1#0', 'section', '', { depth: 1 } ),
	el( 'Root/3#0', 'Root/2#0', 'h2', 'Start with a shape', { depth: 2 } ),
	el( 'Root/4#0', 'Root/2#0', 'div', '', { depth: 2 } ),
	...tiles,
	el( 'Root/20#0', 'Root/1#0', 'section', 'Visit us in store', { depth: 1 } ),
];
const facts = () => loadFacts( { db, client: CLIENT, repo: REPO, siteName: 'Acme' } );
const grids = ( elements ) => pictureTileGrids( { m: inventoryModel( inv( elements ) ), rule: facts().decisions.rules.pictureTileGrid, money: facts().decisions.rules.commerceRegion.money } );
const four = ( svg ) => [ 0, 1, 2, 3 ].flatMap( ( i ) => tile( i, svg ) );

test( 'MUST FAIL: tiles that each draw one readable svg give the grid their glyph files, a glyphSize from the drawn width and no handover', () => {
	const g = grids( page( four( ( i ) => glyphEl( i ) ) ) ).grids.get( 'Root/4#0' );
	assert.equal( g.tiles.length, 4 );
	assert.equal( g.glyphs.length, 4 );
	assert.ok( g.glyphs.every( ( x ) => /^tile-glyph-[0-9a-f]{12}\.svg$/.test( x.file ) && /^<svg\b[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test( x.svg ) ) );
	assert.equal( new Set( g.glyphs.map( ( x ) => x.file ) ).size, 4, 'four different drawings are four files' );
	assert.equal( g.attributes.glyphSize, '72px' );
	assert.deepEqual( g.handovers.filter( ( h ) => /glyph/.test( h.detail ) ), [] );
	const { proposal, skeleton } = quiet( () => proposeSkeleton( { inventory: inv( page( four( ( i ) => glyphEl( i ) ) ) ), facts: facts(), surface: 'test', db } ) );
	assert.deepEqual( Object.keys( proposal.pictureTileGrids.glyphs ), [ 'Root/4#0' ] );
	assert.equal( proposal.pictureTileGrids.glyphs[ 'Root/4#0' ].length, 4 );
	assert.deepEqual( nodes( skeleton ).find( ( n ) => 'sgs/card-grid' === n.name ).decided, { glyphSize: '72px' } );
} );

test( 'MUST FAIL: the real Home grid (six tiles of 72px symbols) gets six glyph files and glyphSize 72px', () => {
	const inventory = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'fix-R073', 'eye-home.inventory.json' ), 'utf8' ) );
	const r = quiet( () => proposeSkeleton( { inventory, facts: loadFacts( { db, client: CLIENT, repo: REPO } ), surface: 'home', surfaceKind: 'page', surfaceName: 'Home', db, factRecord: null, motion: new Set(), openers: {}, calKeys: calKeysFor( CLIENT, CACHE ), calTags: calTagsFor( CLIENT, CACHE ), calSettings: calSettingsFor( CLIENT, CACHE ), calParts: calPartsFor( CLIENT, CACHE ) } ) );
	const grid = nodes( r.skeleton ).find( ( n ) => 'sgs/card-grid' === n.name );
	const glyphs = r.proposal.pictureTileGrids.glyphs[ grid.draftRef.tpl ];
	assert.equal( glyphs.length, 6 );
	assert.ok( glyphs.every( ( g ) => g?.file && g.svg.startsWith( '<svg' ) ) );
	assert.equal( grid.decided.glyphSize, '72px' );
	assert.deepEqual( ( grid.handover || [] ).filter( ( h ) => /glyph/.test( h.detail || '' ) ), [], 'no glyph handover remains' );
} );

test( 'negative controls: no svg draws no glyphs; an svg the inventory could not read keeps the handover; mixed widths set no size', () => {
	const none = grids( page( four( null ) ) ).grids.get( 'Root/4#0' );
	assert.equal( none.glyphs, undefined );
	assert.equal( none.attributes.glyphSize, undefined );
	assert.deepEqual( none.handovers.filter( ( h ) => /glyph/.test( h.detail ) ), [] );
	const unread = grids( page( four( ( i ) => glyphEl( i, 72, 2 === i ? null : SVG( i ) ) ) ) ).grids.get( 'Root/4#0' );
	assert.ok( unread.handovers.some( ( h ) => /glyph image/.test( h.detail ) ), 'one unreadable symbol keeps the handover for the grid' );
	assert.equal( unread.glyphs, undefined, 'and no partial set is uploaded' );
	assert.equal( unread.attributes.glyphSize, undefined );
	const mixed = grids( page( four( ( i ) => glyphEl( i, 0 === i ? 48 : 72 ) ) ) ).grids.get( 'Root/4#0' );
	assert.equal( mixed.glyphs.length, 4 );
	assert.equal( mixed.attributes.glyphSize, undefined, 'tiles drawn at different widths share no one block-wide size' );
} );

// ---- tileGlyph / glyphSizeOf / writeGlyphs ---------------------------------------------------------------------------------------------
test( 'tileGlyph reads exactly one svg, adds the namespace an img needs and names the file by its bytes', () => {
	const els = [ { tag: 'span' }, { tag: 'svg', svg: '<svg viewBox="0 0 8 8"><path d="M0 0"/></svg>', box: { 1440: { w: 71.999 } } } ];
	const g = tileGlyph( els );
	assert.match( g.svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 8 8">/ );
	assert.equal( g.file, glyphFile( g.svg ) );
	assert.equal( g.width, 72 );
	assert.equal( tileGlyph( [ { tag: 'svg', svg: '<svg></svg>', box: { 1440: { w: 72.456 } } } ] ).width, 72.46, 'the drawn width keeps two decimals' );
	const own = tileGlyph( [ { tag: 'svg', svg: '<svg xmlns="http://www.w3.org/2000/svg" width="4"></svg>', box: { 1440: { w: 4 } } } ] );
	assert.equal( ( own.svg.match( /xmlns=/g ) || [] ).length, 1, 'an existing namespace is kept, not doubled' );
	assert.equal( tileGlyph( [ { tag: 'svg', svg: '<svg></svg>' }, { tag: 'svg', svg: '<svg></svg>' } ] ), null, 'two svgs are no single glyph' );
	assert.equal( tileGlyph( [ { tag: 'svg' } ] ), null );
	assert.equal( tileGlyph( [ { tag: 'svg', svg: '<div>not an svg</div>' } ] ), null );
	assert.equal( tileGlyph( [] ), null );
	assert.equal( tileGlyph( [ { tag: 'svg', svg: '<svg></svg>', box: {} } ] ).width, null, 'a width that was not measured is no width' );
	assert.notEqual( glyphFile( '<svg a="1"/>' ), glyphFile( '<svg a="2"/>' ) );
} );

test( 'glyphSizeOf: one shared drawn width is the size; none, an unmeasured or mixed width is null', () => {
	assert.equal( glyphSizeOf( [ { width: 72 }, null, { width: 72 } ] ), '72px' );
	assert.equal( glyphSizeOf( [ { width: 72.5 } ] ), '72.5px' );
	assert.equal( glyphSizeOf( [ { width: 72 }, { width: 48 } ] ), null );
	assert.equal( glyphSizeOf( [ { width: null } ] ), null );
	assert.equal( glyphSizeOf( [ null ] ), null );
} );

const tmp = () => fs.mkdtempSync( path.join( process.env.TEMP || os.tmpdir(), 'tile-glyph-' ) );

test( 'writeGlyphs writes each file under the client\'s assets and rewrites one whose bytes changed', () => {
	const repo = tmp();
	const a = { file: 'tile-glyph-aaaaaaaaaaaa.svg', svg: '<svg xmlns="http://www.w3.org/2000/svg"/>' };
	assert.deepEqual( writeGlyphs( { repo, client: 'acme', glyphs: [ a, null ] } ), [ `${ glyphDir( 'acme' ) }/${ a.file }` ] );
	const file = path.join( repo, glyphDir( 'acme' ), a.file );
	assert.equal( fs.readFileSync( file, 'utf8' ), a.svg );
	fs.writeFileSync( file, 'stale' );
	writeGlyphs( { repo, client: 'acme', glyphs: [ a ] } );
	assert.equal( fs.readFileSync( file, 'utf8' ), a.svg );
} );

// ---- place ---------------------------------------------------------------------------------------------------------------------------
const placeWorld = ( { hit = () => true, skeleton } = {} ) => {
	const repo = tmp();
	const glyphs = [ { file: 'tile-glyph-111111111111.svg', svg: '<svg xmlns="http://www.w3.org/2000/svg" id="a"/>' }, null, { file: 'tile-glyph-333333333333.svg', svg: '<svg xmlns="http://www.w3.org/2000/svg" id="c"/>' } ];
	const proposalFile = path.join( repo, 'proposal.json' );
	const skeletonFile = path.join( repo, 'skeleton.json' );
	fs.writeFileSync( proposalFile, JSON.stringify( { pictureTileGrids: { grids: { 'Root/4#0': 3 }, glyphs: { 'Root/4#0': glyphs } } } ) );
	fs.writeFileSync( skeletonFile, JSON.stringify( skeleton || [ { name: 'sgs/section', innerBlocks: [ { name: 'sgs/card-grid', draftRef: { tpl: 'Root/4#0' }, attributes: {}, innerBlocks: [] } ] } ] ) );
	const calls = [];
	const upload = async () => ( calls.push( 'upload' ), { files: {} } );
	const mapEntries = ( _map, site, rel ) => ( calls.push( `${ site }:${ rel }` ), hit( rel ) ? [ { id: 40 + calls.length, url: `https://x.test/${ path.basename( rel ) }` } ] : [] );
	return { repo, proposalFile, skeletonFile, upload, mapEntries, calls };
};

test( 'MUST FAIL: placeTileGlyphs writes the files, uploads once and names each tile\'s hit in the grid node', async () => {
	const w = placeWorld();
	const r = await placeTileGlyphs( { repo: w.repo, client: 'acme', site: 'acme-test', proposalFile: w.proposalFile, skeletonFile: w.skeletonFile, upload: w.upload, mapEntries: w.mapEntries } );
	assert.deepEqual( r, { placed: 2, missing: [] } );
	assert.equal( w.calls.filter( ( c ) => 'upload' === c ).length, 1 );
	assert.ok( fs.existsSync( path.join( w.repo, glyphDir( 'acme' ), 'tile-glyph-111111111111.svg' ) ) );
	assert.ok( w.calls.some( ( c ) => c === `acme-test:${ glyphDir( 'acme' ) }/tile-glyph-333333333333.svg` ), 'the map is read for the site and the file' );
	const grid = JSON.parse( fs.readFileSync( w.skeletonFile, 'utf8' ) )[ 0 ].innerBlocks[ 0 ];
	assert.equal( grid.tileGlyphs.length, 3 );
	assert.equal( grid.tileGlyphs[ 1 ], null, 'a tile with no glyph holds none' );
	assert.deepEqual( Object.keys( grid.tileGlyphs[ 0 ] ), [ 'id', 'url' ] );
	assert.match( grid.tileGlyphs[ 2 ].url, /tile-glyph-333333333333\.svg$/ );
} );

test( 'placeTileGlyphs reports a file the upload did not return, and a grid the skeleton does not hold; no glyphs is no upload', async () => {
	const w = placeWorld( { hit: ( rel ) => ! /111111/.test( rel ) } );
	const r = await placeTileGlyphs( { repo: w.repo, client: 'acme', site: 's', proposalFile: w.proposalFile, skeletonFile: w.skeletonFile, upload: w.upload, mapEntries: w.mapEntries } );
	assert.deepEqual( r, { placed: 1, missing: [ 'tile-glyph-111111111111.svg' ] } );
	assert.equal( JSON.parse( fs.readFileSync( w.skeletonFile, 'utf8' ) )[ 0 ].innerBlocks[ 0 ].tileGlyphs[ 0 ], null );
	const gone = placeWorld( { skeleton: [ { name: 'sgs/section', innerBlocks: [] } ] } );
	const g = await placeTileGlyphs( { repo: gone.repo, client: 'acme', site: 's', proposalFile: gone.proposalFile, skeletonFile: gone.skeletonFile, upload: gone.upload, mapEntries: gone.mapEntries } );
	assert.equal( g.missing.length, 2 );
	const bare = placeWorld();
	fs.writeFileSync( bare.proposalFile, JSON.stringify( { pictureTileGrids: { grids: {} } } ) );
	const b = await placeTileGlyphs( { repo: bare.repo, client: 'acme', site: 's', proposalFile: bare.proposalFile, skeletonFile: bare.skeletonFile, upload: bare.upload, mapEntries: bare.mapEntries } );
	assert.deepEqual( b, { placed: 0, missing: [] } );
	assert.deepEqual( bare.calls, [], 'nothing is uploaded when the proposal holds no glyphs' );
} );

// ---- fill ----------------------------------------------------------------------------------------------------------------------------
const KEYS = [ { key: 'title' }, { key: 'glyphImage' } ];
const G = [ { id: 7, url: 'https://x.test/a.svg' }, null, { id: 9, url: 'https://x.test/c.svg' } ];

test( 'MUST FAIL: withTileGlyphs gives item k the glyphImage of tile k, with an empty alt, and keeps one an item already holds', () => {
	const r = withTileGlyphs( { items: [ { title: 'a' }, { title: 'b' }, { title: 'c', glyphImage: { id: 1, url: 'u', alt: 'x' } } ], tileGlyphs: G, keys: KEYS } );
	assert.deepEqual( r.items[ 0 ].glyphImage, { id: 7, url: 'https://x.test/a.svg', alt: '' } );
	assert.equal( r.items[ 1 ].glyphImage, undefined );
	assert.deepEqual( r.items[ 2 ].glyphImage, { id: 1, url: 'u', alt: 'x' } );
	assert.deepEqual( r.notes, [] );
} );

test( 'withTileGlyphs leaves the items and says why when the counts differ or the block has no glyphImage', () => {
	const items = [ { title: 'a' }, { title: 'b' } ];
	const short = withTileGlyphs( { items, tileGlyphs: G, keys: KEYS } );
	assert.equal( short.items, items );
	assert.match( short.notes[ 0 ], /3 uploaded tile glyphs are not placed: the items written are 2/ );
	const nokey = withTileGlyphs( { items: [ {}, {}, {} ], tileGlyphs: G, keys: [ { key: 'title' } ] } );
	assert.match( nokey.notes[ 0 ], /no glyphImage setting/ );
	assert.deepEqual( withTileGlyphs( { items, tileGlyphs: [ null, null ], keys: KEYS } ), { items, notes: [] } );
	assert.deepEqual( withTileGlyphs( { items, tileGlyphs: undefined, keys: KEYS } ), { items, notes: [] } );
} );

// A card grid whose draft is a loop of three tiles, each one link holding its title; the skeleton node carries the uploaded glyphs.
function fillGrid( tileGlyphs ) {
	const C = 'Home';
	const f = ( n, tag, holes = [], chain = [] ) => [ `${ C }/${ n }`, { template: { key: `${ C }/${ n }`, tag, realTag: tag, holes: holes.map( ( [ where, p ] ) => ( { where, path: p } ) ), chain: chain.map( ( c ) => `${ C }/${ c }` ), membership: {} } } ];
	const facts = { elements: Object.fromEntries( [ f( 4, 'div' ), f( 9, 'sc-for', [ [ 'attr:list', 'tiles' ] ], [ 4 ] ), f( 10, 'a', [ [ 'attr:href', 's.href' ] ], [ 9, 4 ] ), f( 12, 'span', [ [ 'text', 's.title' ] ], [ 10, 9, 4 ] ) ] ) };
	facts.elements[ `${ C }/10` ].template.membership = { scFor: [ { as: 's', key: `${ C }/9` } ] };
	facts.elements[ `${ C }/12` ].template.membership = { scFor: [ { as: 's', key: `${ C }/9` } ] };
	const mem = [ { kind: 'sc-for', tpl: '9', as: 's' } ];
	const e = ( key, parentKey, tag, words = '', attrs = {} ) => ( { key, parentKey, tag, words, attrs, membership: 'Root/4#0' === key ? [] : mem } );
	const inventory = { elements: [ e( 'Root/4#0', null, 'div' ), ...[ 0, 1, 2 ].flatMap( ( i ) => [ e( `Root/10#${ i }`, 'Root/4#0', 'a', '', { href: `https://example.com/${ i }/` } ), e( `Root/12#${ i }`, `Root/10#${ i }`, 'span', `Tile ${ i }` ) ] ) ] };
	const grid = { name: 'sgs/card-grid', attributes: { className: 'cr-ref-0' }, innerBlocks: [], ...( tileGlyphs ? { tileGlyphs } : {} ) };
	const flat = [ grid ];
	const rec = [ { index: 0, name: 'sgs/card-grid', children: [], node: grid, targets: [ { id: '0:', slot: '', finder: { tpl: 'Root/4#0' } } ] } ];
	const r = listContentWrites( { nodes: rec, flat, refOf: ( n ) => n.attributes.className, facts, inventory, idxFor: () => null, db, schemaOf: blockSchema, media: {}, rootComponent: C } );
	return { r, grid };
}

test( 'MUST FAIL: listContentWrites writes the grid\'s items with the uploaded glyphs as their glyphImage', () => {
	const { grid } = fillGrid( [ { id: 5, url: 'https://x.test/1.svg' }, { id: 6, url: 'https://x.test/2.svg' }, { id: 7, url: 'https://x.test/3.svg' } ] );
	assert.equal( grid.attributes.items.length, 3 );
	assert.deepEqual( grid.attributes.items.map( ( it ) => it.glyphImage?.id ), [ 5, 6, 7 ] );
	assert.deepEqual( grid.attributes.items.map( ( it ) => it.title ), [ 'Tile 0', 'Tile 1', 'Tile 2' ] );
} );

test( 'a grid with no uploaded glyphs writes its items without glyphImage (unchanged)', () => {
	const { grid } = fillGrid( null );
	assert.equal( grid.attributes.items.length, 3 );
	assert.ok( grid.attributes.items.every( ( it ) => undefined === it.glyphImage ) );
} );
