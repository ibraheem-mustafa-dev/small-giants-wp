// Fix card R073 (half 2, the pairing): the draft's caption wrapper is the block's caption layer, not its glyph part.
// Eye Care home's tile caption is one in-flow span holding the symbol and the title (Root/165: svg Root/166, title Root/168). sgs/card-grid
// draws that as `.sgs-card-grid__overlay` (a layer, absolute) holding `.sgs-card-grid__glyph` and `.sgs-card-grid__title`. The general
// pairing prefers a part drawn in flow for an element drawn in flow, so it took the wrapper for the glyph box (a flow box), and the
// wrapper's padding, gap and placement were read for the glyph. The overlay-style picture-tile rule (lib/skeleton-picture-tiles.mjs
// `captionAt`, `rules.pictureTileGrid.captionSettings`, `captionTitleSettings`) now names the wrapper and the title as the draft elements
// the block's caption settings are read at, in the overlay slot and the title slot calibration measured them at; the pairing is unchanged.
// Inputs: Eye Care's saved Home inventory (tests/fixtures/fix-R073) and the sgs/card-grid record fixture, proposed offline with the real
// facts and framework DB; synthetic tiles for the controls. Contacts no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { calKeysFor, calTagsFor, calSettingsFor, calPartsFor } from '../lib/skeleton-context.mjs';
import { inventoryModel } from '../lib/skeleton-model.mjs';
import { pictureTileGrids } from '../lib/skeleton-picture-tiles.mjs';
import { calOf } from './fixtures/fix-pipeline-world.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '../../..' );
const CACHE = path.join( HERE, 'fixtures', 'records' );
const CLIENT = 'eye-care-ward-end';
const db = openDb();
const inventory = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'fix-R073', 'eye-home.inventory.json' ), 'utf8' ) );
const OVERLAY = '.sgs-card-grid__item:nth-of-type(1) > .sgs-card-grid__image-wrap > .sgs-card-grid__overlay';
const nodes = ( list ) => list.flatMap( ( n ) => [ n, ...nodes( n.innerBlocks || [] ) ] );

function propose( { drop = [], calSettings = calSettingsFor( CLIENT, CACHE ) } = {} ) {
	const log = console.log;
	console.log = () => {};
	try {
		const facts = loadFacts( { db, client: CLIENT, repo: REPO } );
		drop.forEach( ( k ) => delete facts.decisions.rules.pictureTileGrid[ k ] );
		const r = proposeSkeleton( { inventory, facts, surface: 'home', surfaceKind: 'page', surfaceName: 'Home', db, factRecord: null, motion: new Set(), openers: {}, calKeys: calKeysFor( CLIENT, CACHE ), calTags: calTagsFor( CLIENT, CACHE ), calSettings, calParts: calPartsFor( CLIENT, CACHE ) } );
		return { grid: nodes( r.skeleton ).find( ( n ) => 'sgs/card-grid' === n.name ), row: r.proposal.rows.find( ( x ) => 'sgs/card-grid' === x.block ) };
	} finally {
		console.log = log;
	}
}

test( 'harness: the record measures the overlay as a layer, its padding setting at the overlay slot, and no padding setting at the glyph', () => {
	const cal = calOf( 'sgs/card-grid', CLIENT );
	assert.equal( cal.elements[ OVERLAY ][ 1440 ].position, 'absolute' );
	assert.equal( cal.settings.cardPadding.slot, OVERLAY );
	assert.equal( cal.settings.titleColour.slot, `${ OVERLAY } > .sgs-card-grid__title` );
	const glyph = Object.entries( cal.settings ).filter( ( [ , s ] ) => s.slot === `${ OVERLAY } > .sgs-card-grid__glyph` ).map( ( [ k ] ) => k );
	assert.ok( ! glyph.some( ( k ) => /padding|gap|margin/i.test( k ) ), glyph.join( ', ' ) );
} );

test( 'MUST FAIL: the caption wrapper (Root/165) is read at the overlay slot and the title (Root/168) at the title slot, never at the glyph', () => {
	const { grid, row } = propose();
	assert.deepEqual( grid.draftSlots[ OVERLAY ], { tpl: 'Root/165#0' } );
	assert.deepEqual( grid.draftSlots[ `${ OVERLAY } > .sgs-card-grid__title` ], { tpl: 'Root/168#0' } );
	const glyphSlots = Object.entries( grid.draftSlots ).filter( ( [ k ] ) => k.endsWith( '__glyph' ) );
	assert.deepEqual( glyphSlots, [], 'no draft element is read as the glyph box' );
	assert.deepEqual( ( row.slotNotes || [] ).filter( ( n ) => /^Root\/16[58]#/.test( n ) ), [], 'the wrapper and the title are no longer listed as unplaced or ambiguous' );
} );

test( 'before the rule: the same wrapper is the glyph part (the fault this fixes)', () => {
	const { grid, row } = propose( { drop: [ 'captionSettings', 'captionTitleSettings' ] } );
	assert.equal( grid.draftSlots[ `${ OVERLAY } > .sgs-card-grid__glyph` ]?.tpl, 'Root/165#0' );
	assert.equal( grid.draftSlots[ OVERLAY ], undefined );
	assert.ok( ( row.slotNotes || [] ).some( ( n ) => /^Root\/165#0 is sgs\/card-grid's part .*__glyph/.test( n ) ) );
} );

// A card grid with no variant draws the card style, whose caption sits elsewhere: the caption's slots are the node's own.
test( 'the caption’s slots are those of the card the node draws (overlay), not of the block’s default card', () => {
	const real = calSettingsFor( CLIENT, CACHE );
	const { grid } = propose( { calSettings: ( slug, node ) => ( 'sgs/card-grid' === slug && 'overlay' !== node?.attributes?.variant ? {} : real( slug, node ) ) } );
	assert.deepEqual( grid.draftSlots[ OVERLAY ], { tpl: 'Root/165#0' } );
	assert.deepEqual( grid.draftSlots[ `${ OVERLAY } > .sgs-card-grid__title` ], { tpl: 'Root/168#0' } );
} );

test( 'the other tile slots are unchanged: items, the picture frames and the photo-to-come labels', () => {
	const { grid } = propose();
	assert.equal( Object.keys( grid.draftSlots ).filter( ( k ) => /nth-of-type\(\d\)$/.test( k ) ).length, 6 );
	assert.deepEqual( grid.draftSlots[ '.sgs-card-grid__item:nth-of-type(2) > .sgs-card-grid__image-wrap' ], { tpl: 'Root/161#0' } );
	assert.deepEqual( grid.draftSlots[ '.sgs-card-grid__item:nth-of-type(1) > .sgs-card-grid__image-wrap > .sgs-card-grid__no-image-label' ], { tpl: 'Root/164#0' } );
} );

// ---- the rule's controls (synthetic tiles) ---------------------------------------------------------------------------------------------
const num = ( key ) => Number( /\/(\d+)#/.exec( key )[ 1 ] );
const place = ( x ) => ( { 375: { x, y: 300, w: 300, h: 360 }, 768: { x, y: 300, w: 300, h: 360 }, 1440: { x, y: 300, w: 300, h: 360 } } );
const ABS = { 375: 'absolute', 768: 'absolute', 1440: 'absolute' };
const el = ( key, parentKey, tag, words = '', x = {} ) => ( { key, parentKey, depth: x.depth ?? 1, tag, template: 'Root', tpl: num( key ), attrs: x.attrs || {}, words, allText: words, membership: x.loop ? [ { kind: 'sc-for', list: '{{ tiles }}', as: 's', tpl: String( x.loop ) } ] : [], srcTag: tag, srcOwnText: words, snippet: `<${ tag } data-dc-tpl="${ num( key ) }">${ words }</${ tag }>`, box: x.box || place( 0 ), visible: { 375: true, 768: true, 1440: true }, display: 'block', flexDirection: 'row', screenshots: {}, ...( x.position ? { position: x.position } : {} ) } );
// A tile: a link holding a picture layer and a title; `wrap`: 'flow' puts the title in an in-flow caption span, 'layer' in an out-of-flow one, none puts it in the tile.
const tile = ( i, wrap ) => [
	el( `Root/10#${ i }`, 'Root/4#0', 'a', '', { depth: 3, loop: 9, box: place( i * 320 ), attrs: { href: `https://example.com/${ i }/` } } ),
	el( `Root/11#${ i }`, `Root/10#${ i }`, 'span', '', { depth: 4, loop: 9, position: ABS, attrs: { style: `background-image: url("https://example.com/${ i }.jpg");` } } ),
	...( wrap ? [ el( `Root/13#${ i }`, `Root/10#${ i }`, 'span', '', { depth: 4, loop: 9, ...( 'layer' === wrap ? { position: ABS } : {} ) } ) ] : [] ),
	el( `Root/12#${ i }`, wrap ? `Root/13#${ i }` : `Root/10#${ i }`, 'span', `Title ${ i }`, { depth: 5, loop: 9 } ),
];
const page = ( tiles ) => [ el( 'Root/1#0', null, 'div', '', { depth: 0 } ), el( 'Root/2#0', 'Root/1#0', 'section', '', { depth: 1 } ), el( 'Root/4#0', 'Root/2#0', 'div', '', { depth: 2 } ), ...tiles ];
const inv = ( elements ) => ( { generated: 'test', source: 'test', root: 'div', keyFormat: 'tpl', checks: { duplicateKeys: 0 }, elements } );
const grids = ( wrap, rule ) => pictureTileGrids( { m: inventoryModel( inv( page( [ 0, 1, 2 ].flatMap( ( i ) => tile( i, wrap ) ) ) ) ), rule: rule ?? loadFacts( { db, client: CLIENT, repo: REPO, siteName: 'Acme' } ).decisions.rules.pictureTileGrid, money: null } ).grids.get( 'Root/4#0' );

test( 'captionAt: the in-flow element holding the title is the caption; the title element is named with it', () => {
	const g = grids( 'flow' );
	assert.equal( g.attributes.variant, 'overlay' );
	assert.equal( g.captionAt, 'Root/13#0' );
	assert.equal( g.captionTitleAt, 'Root/12#0' );
} );

test( 'negative controls: a title straight in the tile, a caption drawn out of flow, and a rule with no caption settings name no caption', () => {
	assert.equal( grids( null ).captionAt, undefined, 'the title is a child of the tile: there is no wrapper' );
	assert.equal( grids( 'layer' ).captionAt, undefined, 'an out-of-flow caption is the layer already' );
	const rule = { ...loadFacts( { db, client: CLIENT, repo: REPO, siteName: 'Acme' } ).decisions.rules.pictureTileGrid };
	delete rule.captionSettings;
	assert.equal( grids( 'flow', rule ).captionAt, undefined );
} );

test( 'negative control: the card style (the picture beside the title) draws its title in the body, so no caption layer is named', () => {
	const elements = page( [ 0, 1, 2 ].flatMap( ( i ) => [
		el( `Root/10#${ i }`, 'Root/4#0', 'a', '', { depth: 3, loop: 9, box: place( i * 320 ), attrs: { href: `https://example.com/${ i }/` } } ),
		el( `Root/11#${ i }`, `Root/10#${ i }`, 'img', '', { depth: 4, loop: 9, attrs: { src: `https://example.com/${ i }.jpg`, alt: '' } } ),
		el( `Root/13#${ i }`, `Root/10#${ i }`, 'span', '', { depth: 4, loop: 9 } ),
		el( `Root/12#${ i }`, `Root/13#${ i }`, 'span', `Title ${ i }`, { depth: 5, loop: 9 } ),
	] ) );
	const g = pictureTileGrids( { m: inventoryModel( inv( elements ) ), rule: loadFacts( { db, client: CLIENT, repo: REPO, siteName: 'Acme' } ).decisions.rules.pictureTileGrid, money: null } ).grids.get( 'Root/4#0' );
	assert.equal( g.attributes.variant, 'card' );
	assert.equal( g.captionAt, undefined );
} );

test( 'a "photo to come" label drawn out of flow after the caption is no title: the caption is still named', () => {
	const elements = page( [ 0, 1, 2 ].flatMap( ( i ) => [ ...tile( i, 'flow' ), el( `Root/14#${ i }`, `Root/10#${ i }`, 'span', 'Photo to come', { depth: 4, loop: 9, position: ABS } ) ] ) );
	const g = pictureTileGrids( { m: inventoryModel( inv( elements ) ), rule: loadFacts( { db, client: CLIENT, repo: REPO, siteName: 'Acme' } ).decisions.rules.pictureTileGrid, money: null } ).grids.get( 'Root/4#0' );
	assert.equal( g.captionAt, 'Root/13#0' );
	assert.equal( g.captionTitleAt, 'Root/12#0' );
} );

// An overlay tile is its picture's frame: the ratio, the fade over the photo and the no-photo ground are the grid's own.
test( 'the tiles’ shape, fade and no-photo ground are written on the grid', () => {
	const { grid } = propose();
	// A painting setting is the node's decision (`decided`), which Fill writes; the others are its attributes.
	const set = { ...grid.attributes, ...grid.decided };
	assert.deepEqual( set.imageRatio, { desktop: '4 / 5' } );
	assert.equal( set.overlayGradient, 'linear-gradient(rgba(20, 20, 20, 0) 38%, rgba(20, 20, 20, 0.72) 100%)' );
	assert.equal( set.imageFallback, true );
	assert.equal( set.imageFallbackColour, 'rgb(43, 39, 33)' );
	assert.equal( set.captionAlign, 'center' );
	assert.equal( set.glyphHeight, '30px' );
} );
