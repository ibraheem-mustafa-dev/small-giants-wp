// Fix card R038: a setting the block paints by default on a part the draft does not draw is held off (IN-056).
// sgs/gallery draws a blue overlay over a hovered tile by default (overlayColourHover, painted on the tile's `.sgs-gallery__img-wrap::after` (the image
// wrap's ::after layer). Indus's mega-menu brands gallery draws no overlay at all, so there is no draft element for Fill to read and nothing writes
// the setting off: the clone's hovered tile keeps the default tint. The part census (lib/skeleton-part-census.mjs) already sees which parts the
// draft does not draw; Fill must write the setting's own off value (transparent, the initial value of its background-color property) for such a part.
// Inputs: Indus's saved brands mega-menu inventory (tests/fixtures/fix-R038/) and the sgs/gallery record fixture (tests/fixtures/records/indus-foods),
// run through the skeleton proposal and fillTree with a draft that reads its grid and tiles and nothing else. A draft with a
// real hover overlay element is not held off: that negative control belongs with the build (a draft that draws the overlay keeps it unpaired).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { calKeysFor, calTagsFor, calSettingsFor, calPartsFor, calibrationsAt } from '../lib/skeleton-context.mjs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { fillStates } from '../lib/fill-state.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '../../..' );
const CACHE = path.join( HERE, 'fixtures', 'records' );
const CLIENT = 'indus-foods';
const inventory = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'fix-R038', 'indus-brands.inventory.json' ), 'utf8' ) );
const db = openDb();
const BOX = { display: 'block', color: 'rgb(20, 20, 20)', 'font-size': '16px', 'line-height': '24px', 'padding-top': '0px', 'padding-right': '0px', 'padding-bottom': '0px', 'padding-left': '0px' };

function fill() {
	const log = console.log;
	console.log = () => {};
	try {
		const facts = loadFacts( { db, client: CLIENT, repo: REPO } );
		const r = proposeSkeleton( { inventory, facts, surface: 'mega-brands', surfaceKind: 'panel', surfaceName: 'Brands', db, factRecord: null, motion: new Set(), openers: {}, calKeys: calKeysFor( CLIENT, CACHE ), calTags: calTagsFor( CLIENT, CACHE ), calSettings: calSettingsFor( CLIENT, CACHE ), calParts: calPartsFor( CLIENT, CACHE ) } );
		const tree = cleanTree( r.skeleton );
		addRefs( tree, 'fx' );
		const nodes = skeletonNodes( r.skeleton );
		const el = ( rect ) => ( { styles: { ...BOX }, pseudo: {}, rect, inFlow: true, words: '', href: null } );
		const ids = nodes.flatMap( ( n ) => n.targets.map( ( t ) => t.id ) );
		const widths = Object.fromEntries( [ 375, 768, 1024, 1440, 1920 ].map( ( w ) => [ w, Object.fromEntries( ids.map( ( id ) => [ id, el( { x: 0, y: 0, w: 300, h: 64 } ) ] ) ) ] ) );
		const cal = calibrationsAt( CLIENT, CACHE );
		const out = fillTree( { tree, nodes, reads: { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' }, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: { settings: { custom: {} } }, calFor: ( b ) => ( 'sgs/gallery' === b ? cal( b ) : null ), partPairing: r.proposal.partPairing, proposal: r.proposal } );
		// Fill's state pass runs after the main pass (fill.mjs), on the same reads.
		const calFor = ( b ) => ( 'sgs/gallery' === b ? cal( b ) : null );
		const states = fillStates( { tree, nodes, reads: { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' }, calFor, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: { settings: { custom: {} } }, open: out.unmapped } );
		const gallery = nodes.find( ( n ) => 'sgs/gallery' === n.name );
		return { out, states, gallery, tree };
	} finally {
		console.log = log;
	}
}
const find = ( list, name ) => list.flatMap( ( n ) => [ n, ...find( n.innerBlocks || [], name ) ] ).filter( ( n ) => name === n.name );

test( 'harness: the gallery is read at its grid and tiles and holds no overlay finder', () => {
	const { gallery } = fill();
	assert.ok( gallery.targets.some( ( t ) => /__item/.test( t.slot ) ) );
	assert.ok( ! gallery.targets.some( ( t ) => /::after|overlay/.test( t.slot ) ) );
} );

test( 'MUST FAIL: the hover overlay the draft does not draw is written off (overlayColourHover transparent)', () => {
	const { tree } = fill();
	const g = find( Array.isArray( tree ) ? tree : [ tree ], 'sgs/gallery' )[ 0 ] ?? find( tree.innerBlocks || [], 'sgs/gallery' )[ 0 ];
	assert.equal( g?.attributes?.overlayColourHover, 'transparent', `overlayColourHover is ${ JSON.stringify( g?.attributes?.overlayColourHover ) } (attributes: ${ JSON.stringify( g?.attributes ) })` );
} );

// holdAbsentLayers (lib/fill-state.mjs): the layer is held off only where the draft draws no such part. Each control changes one thing
// from the node the card's test fills.
import { holdAbsentLayers, interactionStates } from '../lib/fill-state.mjs';
const galleryCal = calibrationsAt( CLIENT, CACHE )( 'sgs/gallery' );
const LAYER = galleryCal.settings.overlayColourHover.slots[ 0 ];
const HOST = LAYER.replace( /::after$/, '' );
function layers( { cal = galleryCal, targets = [ '' ], attributes = {}, states = {}, taken = new Map() } = {} ) {
	const node = { name: 'sgs/gallery', attributes: { ...attributes } };
	const rec = { name: 'sgs/gallery', index: 0, targets: targets.map( ( slot, i ) => ( { id: `t${ i }`, slot, finder: {}, state: null } ) ) };
	const out = holdAbsentLayers( { node, ref: 'n0', rec, cal, interaction: interactionStates( db ), reads: { widths: {}, states }, taken } );
	return { node, ...out };
}

test( 'holdAbsentLayers: a gallery read at its root writes the tint off, once, with the write recorded', () => {
	const r = layers();
	assert.deepEqual( r.writes.map( ( w ) => [ w.attr, w.after, w.how ] ), [ [ 'overlayColourHover', 'transparent', 'fill-state-absent-layer' ] ] );
	assert.equal( r.node.attributes.overlayColourHoverGradient, undefined, 'the gradient companion has no default and is left alone' );
} );

test( 'negative control: a draft element read at the layer, or at the part that carries it, is the draft\'s overlay and nothing is written', () => {
	assert.deepEqual( layers( { targets: [ '', LAYER ] } ).writes, [] );
	assert.deepEqual( layers( { targets: [ '', HOST ] } ).writes, [] );
} );

test( 'negative control: a look the draft states on a pseudo-element layer of any element of the node keeps the tint with the draft', () => {
	const look = { states: [ 'hover' ], declared: { 'background-color': 'red' }, rendered: { 'background-color': 'rgb(255, 0, 0)' }, pseudo: '::after' };
	const states = Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { looks: { t0: [ look ] } } ] ) );
	assert.deepEqual( layers( { states } ).writes, [] );
} );

test( 'negative control: a value the node already holds, or one an earlier hold took, is never replaced', () => {
	const held = layers( { attributes: { overlayColourHover: 'primary' } } );
	assert.deepEqual( held.writes, [] );
	assert.equal( held.node.attributes.overlayColourHover, 'primary' );
	assert.deepEqual( layers( { taken: new Map( [ [ 'overlayColourHover', 'primary' ] ] ) } ).writes, [] );
} );

test( 'negative control: a setting that is not a hover-like state, or paints another property or an element that is no layer, is left alone', () => {
	const withSetting = ( over ) => ( { ...galleryCal, settings: { ...galleryCal.settings, overlayColourHover: { ...galleryCal.settings.overlayColourHover, ...over } } } );
	assert.deepEqual( layers( { cal: withSetting( { state: 'checked' } ) } ).writes, [] );
	assert.deepEqual( layers( { cal: withSetting( { property: 'color' } ) } ).writes, [] );
	assert.deepEqual( layers( { cal: withSetting( { slots: [ HOST ], slot: HOST } ) } ).writes, [] );
} );

test( 'negative control: a setting the block paints nothing for by default (an empty default) is not written', () => {
	const cal = { ...galleryCal, settings: { overlayColourHoverGradient: { ...galleryCal.settings.overlayColourHover, property: 'background-color' } } };
	assert.deepEqual( layers( { cal } ).writes, [] );
} );
