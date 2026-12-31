// The proposal context a surface's skeleton is proposed with (lib/skeleton-propose.mjs::proposeSkeleton): the surface's
// handoff states, the draft's width thresholds, and the calibration cache's element keys and settings for its block
// slugs on its site, and the client's draft-link context (lib/draft-link.mjs). skeleton.mjs::intakeContext and lib/skeleton-rerun.mjs::rerunSkeletons both read them here, so an
// intake-generated proposal and `skeleton.mjs propose` carry the same child slots and collapse points, and the same form links
// (lib/skeleton-form-link.mjs).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadCalibration } from './cache.mjs';
import { prepareLooks, withEveryPart } from './setting-record.mjs';
import { calibrationForNode } from './paint-state.mjs';
import { assertPaints, treeBlocks } from './paint-gate.mjs';
import { formLinksFor } from './skeleton-form-link.mjs';
import { detectReferences } from './references.mjs';
import { draftLinksFor } from './draft-link.mjs';
import { loadCatalogue } from './catalogue-read.mjs';
import { flowSale } from './flow-product.mjs';
import { declaredControls } from './fill-builtin-button.mjs';

const CACHE = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'cache' );

// A block's setting record in one client's look (lib/cache.mjs::loadCalibration), the reader the ones below and
// assertSkeletonPaints share. `dir` holds a test's fixture records (lib/setting-record.mjs::writeRecordFixture). A block's
// look is built the first time one of them reads it (lib/setting-record.mjs::siteLook): a proposal gets the look of every
// block it reads, a chosen block or a helper a rule names, and builds no other.
export const calibrationsAt = ( client, dir = CACHE ) => Object.assign( ( slug ) => loadCalibration( dir, slug, client ), { prepare: ( blocks ) => prepareLooks( blocks, client ) } );

// The element keys of a block's default look for a client (slot targets), or none when it has no look.
export const calKeysFor = ( client, dir = CACHE ) => ( slug ) => Object.keys( calibrationsAt( client, dir )( slug )?.elements || {} );

// The tag of each element in a block's default look for a client ({ slot: tag }, from the look's `_tag`), or {}.
export const calTagsFor = ( client, dir = CACHE ) => ( slug ) => Object.fromEntries( Object.entries( calibrationsAt( client, dir )( slug )?.elements || {} ).map( ( [ k, byWidth ] ) => [ k, Object.values( byWidth || {} ).find( ( v ) => v?._tag )?._tag ?? null ] ) );

// A block's look as a node draws it: the look of the paint state the node matches (lib/paint-state.mjs::calibrationForNode), the default look
// for no node or no state. A card grid with no variant set draws the card style, whose parts are not its overlay style's.
const lookFor = ( client, dir, slug, node ) => {
	const cal = withEveryPart( calibrationsAt( client, dir )( slug ) );
	return cal && node ? calibrationForNode( cal, node ) : cal;
};

// The record's settings (each with the slot it paints) for a block, as `node` draws it when one is given.
export const calSettingsFor = ( client, dir = CACHE ) => ( slug, node = null ) => lookFor( client, dir, slug, node )?.settings || {};

// A block's parts for the general pairing (lib/skeleton-part-pairing.mjs): its default look for the client, with its
// settings, text fields, the attributes its elements carry (`pathAttrs`, absent when the look records none) and the parts only
// a page that sets a setting draws (`conditionalParts`, offered after the default parts fail) and what each setting value shows
// and hides (`presence`, which sets the parts a node in a mode draws: lib/skeleton-part-pairing.mjs::drawnAs), and the controls the
// block declares it draws itself (`controls`, offered only where the node prints them). Null for a block with no record.
export const calPartsFor = ( client, dir = CACHE ) => ( slug, node = null ) => {
	const cal = lookFor( client, dir, slug, node );
	return cal ? { elements: cal.elements || {}, parts: cal.parts || {}, settings: cal.settings || {}, text: cal.text || {}, controls: declaredControls( slug ), ...( cal.pathAttrs ? { pathAttrs: cal.pathAttrs } : {} ), ...( cal.conditionalParts ? { conditionalParts: cal.conditionalParts } : {} ), ...( cal.presence ? { presence: cal.presence } : {} ) } : null;
};

// A proposed skeleton is written only when every block it uses has a default look for `client`, since calKeysFor reads
// none for a block without it (lib/paint-gate.mjs::assertPaints); a block named in `allow` (--allow-missing-paint) goes
// on without it and is printed. Returns the named blocks the skeleton used without a look.
export const assertSkeletonPaints = ( { skeleton, client, what, cache: dir = CACHE, allow = [], log = console.log } ) => assertPaints( { blocks: treeBlocks( skeleton ), calFor: calibrationsAt( client, dir ), client, what, allow, log } );

const readJson = ( file, fallback ) => ( fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : fallback );

// The states of the handoff record with surface id `id`: each carries the sc-if templates it shows.
export const statesOfRecord = ( { repo, client, id } ) => ( readJson( path.join( repo, 'sites', client, 'handoff', 'surfaces.json' ), {} ).records || [] ).find( ( r ) => r.id === id )?.states || [];

// The distinct width thresholds the draft's code uses, from intake.json's `breakpoints`.
export const thresholdsOf = ( breakpoints ) => [ ...new Set( ( breakpoints || [] ).flatMap( ( b ) => ( b.thresholds || [] ).map( ( t ) => Number( t.value ) ) ) ) ];

// The site that sites/<client>/build/surfaces.json records for the manifest entry naming intake skeleton `slug`, or null
// when the client has no such entry.
export function siteOf( { repo, client, slug } ) {
	const surfaces = readJson( path.join( repo, 'sites', client, 'build', 'surfaces.json' ), {} );
	return Object.values( surfaces ).find( ( s ) => s && s.intakeSurface === slug )?.site || null;
}

// The product a choice flow drawn by a component adds to the basket, with the questions that are its attributes
// (lib/flow-product.mjs), from the client's catalogue.json.
export const saleOfFor = ( { repo, client, catalogue = loadCatalogue( repo, client ) } ) => ( component ) => flowSale( { folder: path.join( repo, 'sites', client, 'handoff' ), component, catalogue } );

// Everything proposeSkeleton takes beyond the inventory and the decisions, for one intake skeleton. `cache`: a folder of
// fixture records (tests), else the setting record and the client's look.
export function proposalContext( { repo, client, slug, id, breakpoints, cache = CACHE } ) {
	const refs = detectReferences();
	return { calKeys: calKeysFor( client, cache ), calTags: calTagsFor( client, cache ), calSettings: calSettingsFor( client, cache ), calParts: calPartsFor( client, cache ), states: statesOfRecord( { repo, client, id } ), thresholds: thresholdsOf( breakpoints ), formLinks: formLinksFor( { repo, client, refs } ), refs, draftLinks: draftLinksFor( { repo, client } ), saleOf: saleOfFor( { repo, client } ) };
}
