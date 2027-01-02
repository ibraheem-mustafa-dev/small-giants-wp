#!/usr/bin/env node
// Skeleton writer (Spec 48 §3.4): turns a Claude Design draft's own elements into an SGS block skeleton with exact draft
// links, plus a review table. Output folder: sites/<client>/build/skeleton/. The draft url is
// sites/<client>/build/surfaces.json[surface].draftUrl.
//   node scripts/computed-route/skeleton.mjs inventory --client <slug> --surface <name> --root <selector> [--route <#/route>] [--reveals]
//     (--route: the fragment the served draft opens at, for a hash-routed page; --reveals: also read the states a click reaches, an
//     accordion's answer or a form's later step, each element carrying `reveal: { component, keys }`: lib/skeleton-reveal.mjs)
//     (a header surface's inventory also holds the strips beside its root, rules.headerSlots)
//   node scripts/computed-route/skeleton.mjs inventory --client <slug> --surface <name> --saved
//     (the inventory intake saved for the surface's intake skeleton, in the served key space: a form surface, which is read at its
//     page's route and has no root selector of its own)
//   node scripts/computed-route/skeleton.mjs propose   --client <slug> --surface <name> [--site-name <text>] [--run-ledger <run.jsonl>]
//     (--run-ledger: append the skeleton's rows to that run ledger file, lib/run-ledger-skeleton.mjs)
//     (a page's proposal holds each form on it as one linked form block, lib/skeleton-form-link.mjs)
//     (the surfaces.json entry names its intake skeleton in `intakeSurface`: the proposal takes that skeleton's kind, name and
//     built post, the intake motion inventory's loops, and the client decisions saved under that slug)
//   node scripts/computed-route/skeleton.mjs review   --client <slug> --surface <name>
//   node scripts/computed-route/skeleton.mjs finalise  --client <slug> --surface <name> [--apply <picks.json>]
//   node scripts/computed-route/skeleton.mjs decide    --client <slug> --surface <name> --key <key> (--block <slug> [--attrs <json>] | --remove) [--reason <text>]
//   node scripts/computed-route/skeleton.mjs decide    --client <slug> --surface <name> --site-name <text>
// Files: <surface>.inventory.json, <surface>.skeleton.json, <surface>.proposal.json, <surface>.review.html,
// <surface>.finalise-request.json, <surface>.picks.json, decisions.json. Reads the framework database read-only; never
// builds a page, calls a model or writes outside the skeleton folder.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { openDb } from './lib/db.mjs';
import { assertDraftPage, serveDraft } from './lib/draft.mjs';
import { readInventory } from './lib/skeleton-inventory.mjs';
import { handoffRecords, pageReveal } from './lib/skeleton-reveal.mjs';
import { inventoryBranches } from './lib/skeleton-data-branches.mjs';
import { loadFacts, decisionsProblems, REPO } from './lib/skeleton-facts.mjs';
import { proposeSkeleton } from './lib/skeleton-propose.mjs';
import { decidePaintingSettings } from './lint.mjs';
import { loopingKeys } from './lib/skeleton-rerun.mjs';
import { isServedInventory, servedDecisions, servedMotion } from './lib/key-space.mjs';
import { reviewHtml } from './lib/skeleton-review.mjs';
import { openRunLedger } from './lib/run-ledger.mjs';
import { skeletonRunRows } from './lib/run-ledger-skeleton.mjs';
import { calKeysFor, calTagsFor, calSettingsFor, calPartsFor, statesOfRecord, thresholdsOf, saleOfFor, assertSkeletonPaints } from './lib/skeleton-context.mjs';
import { allowMissingPaintArg } from './lib/paint-gate.mjs';
import { assertCurrent, assertInventoryCurrent, inventorySources } from './lib/freshness.mjs';
import { carriedIds } from './lib/skeleton-carried.mjs';
import { liveMenusOf } from './lib/skeleton-live-menus.mjs';
import { formLinksFor } from './lib/skeleton-form-link.mjs';
import { draftLinksFor, siteLinkResolver } from './lib/draft-link.mjs';
import { LAYOUT_KINDS, signInPass, customerFacts } from './lib/skeleton-sign-in.mjs';
import { recordFor } from './lib/skeleton-record.mjs';
import { loadDraft } from './lib/intake-ast.mjs';
import { detectReferences } from './lib/references.mjs';
import { withSiteIds } from './lib/intake-pagemap-regen.mjs';
import { savedInventoryOf } from './lib/skeleton-saved-inventory.mjs';
import { markSiteTrail, siteTrailOfSurface, trailBlockTest } from './lib/site-trail.mjs';
import { parseInstanceKey } from './lib/fact-key.mjs';
import { skeletonDir, readDecisions, readPicks, recordDecision, recordSiteName, finaliseRequest, applyPicks } from './lib/skeleton-finalise.mjs';
import { pairingLine, savedPairing, savedSlots, lostSlotsLine } from './lib/skeleton-part-census.mjs';
import { commerceOf, regionRun } from './lib/skeleton-commerce-region.mjs';
import { loadCatalogue } from './lib/catalogue-read.mjs';
import { tileProducts } from './lib/skeleton-product-tile.mjs';
import { builderProducts } from './lib/skeleton-pick-builder.mjs';
import { piecesPass } from './lib/template-pieces-context.mjs';
import { railPass, listPass } from './lib/skeleton-filter-rail.mjs';
import { lookContext } from './lib/written-look.mjs';
import { panelGiftPass, panelUpsellPass } from './lib/skeleton-panel-gift.mjs';
import { nameCardPictures } from './lib/skeleton-child-slots.mjs';
import { nodesByRef } from './lib/skeleton-paint-conservation.mjs';
import { inventoryModel } from './lib/skeleton-model.mjs';
import { catalogueProducts } from './lib/site-build-cart-content.mjs';
import { readTargets, recordSites } from './lib/site-targets.mjs';
import { readDraftText } from '../parity/lib/text-colour-ruling.mjs';
import { unansweredFills } from '../parity/lib/words-ruling.mjs';

const FINALISER_PROMPT = 'scripts/computed-route/prompts/skeleton-finaliser.md';

// The files of one surface's skeleton run, and its draft url.
export function skeletonPaths( { client, surface, repo = REPO } ) {
	const dir = skeletonDir( repo, client );
	const surfaces = JSON.parse( fs.readFileSync( path.join( repo, 'sites', client, 'build', 'surfaces.json' ), 'utf8' ) );
	if ( ! surfaces[ surface ] ) {
		throw new Error( `no surface "${ surface }" in sites/${ client }/build/surfaces.json` );
	}
	const f = ( ext ) => path.join( dir, `${ surface }.${ ext }` );
	return { dir, draftUrl: surfaces[ surface ].draftUrl || null, draftDir: surfaces[ surface ].draftDir ? path.resolve( repo, surfaces[ surface ].draftDir ) : null, draftIndex: surfaces[ surface ].draftIndex || null, inventory: f( 'inventory.json' ), skeleton: f( 'skeleton.json' ), proposal: f( 'proposal.json' ), review: f( 'review.html' ), request: f( 'finalise-request.json' ), picks: f( 'picks.json' ), decisions: path.join( dir, 'decisions.json' ), shots: path.join( dir, 'shots' ) };
}

const write = ( file, text ) => {
	fs.mkdirSync( path.dirname( file ), { recursive: true } );
	fs.writeFileSync( file, text );
};
const json = ( file, value ) => write( file, `${ JSON.stringify( value, null, '\t' ) }\n` );

const readSurface = ( repo, client, surface ) => JSON.parse( fs.readFileSync( path.join( repo, 'sites', client, 'build', 'surfaces.json' ), 'utf8' ) )[ surface ] || {};
const readJson = ( file, fallback ) => ( fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : fallback );

// The siblings a header surface's inventory reads beside its root (rules.headerSlots, lib/skeleton-header-slots.mjs): { exclude:
// [ [ component, tpl ] ], pages } (the roots of the handoff's other surfaces that are not global, which a strip may not hold; whether
// it has page surfaces) when the
// manifest entry's intake skeleton is a header; null otherwise.
export function inventoryStrips( { client, surface, repo = REPO } ) {
	const slug = readSurface( repo, client, surface ).intakeSurface;
	const entry = slug ? readJson( path.join( repo, 'sites', client, 'build', 'intake', 'intake.json' ), null )?.skeletons?.[ slug ] : null;
	const records = readJson( path.join( repo, 'sites', client, 'handoff', 'surfaces.json' ), null )?.records;
	if ( ! [ 'header', 'footer' ].includes( entry?.kind ) || ! records ) {
		return null;
	}
	return { rootComponent: records.find( ( r ) => r.id === entry.id )?.dc ?? null, ...( 'footer' === entry.kind ? { floating: true } : {} ), exclude: records.filter( ( r ) => r.id !== entry.id && 'global' !== r.kind && null != r.template_tpl_id ).map( ( r ) => [ r.dc, String( [].concat( r.template_tpl_id ).at( -1 ) ) ] ), pages: records.some( ( r ) => 'page' === r.kind ) };
}

// The intake context of a surface, as lib/skeleton-rerun.mjs::rerunSkeletons passes it: the intake skeleton the manifest
// entry names in `intakeSurface` (its slug, id, kind, name and root component), the client's built post for it and the
// intake motion inventory's looping templates. Throws when the entry has no usable link.
export function intakeContext( { client, surface, repo = REPO, site = null } ) {
	const slug = readSurface( repo, client, surface ).intakeSurface;
	if ( ! slug ) {
		throw new Error( `sites/${ client }/build/surfaces.json "${ surface }" has no intakeSurface: the slug of its intake.json skeletons entry (node scripts/computed-route/manifest.mjs ${ client } --site <site> --only ${ surface } --apply sets it)` );
	}
	const intake = readJson( path.join( repo, 'sites', client, 'build', 'intake', 'intake.json' ), null );
	intake && assertCurrent( intake, path.join( repo, 'sites', client, 'handoff' ), { label: `sites/${ client }/build/intake/intake.json` } );
	const entry = intake?.skeletons?.[ slug ];
	if ( ! entry ) {
		throw new Error( `"${ surface }" names intakeSurface "${ slug }", which is not in sites/${ client }/build/intake/intake.json skeletons` );
	}
	const built = readJson( path.join( skeletonDir( repo, client ), 'built-surfaces.json' ), {} ).surfaces || {};
	// The handoff record of the same id carries the states (with the sc-if templates each shows); the draft's width thresholds are intake's.
	const states = statesOfRecord( { repo, client, id: entry.id } );
	const thresholds = thresholdsOf( intake.breakpoints );
	return { slug, id: entry.id ?? null, route: entry.route ?? null, pageMap: withSiteIds( { repo, client, rows: intake.pageMap || [], site } ), kind: entry.kind, name: entry.name, built: built[ entry.id ] || built[ slug ] || null, rootComponent: entry.inventory?.checks?.rootName || null, motion: loopingKeys( intake.inventory?.animations ), animations: intake.inventory?.animations ?? null, states, thresholds };
}

// The intake context and the saved client decisions of a surface as propose and review read them: decisions under the intake
// slug, and for a served inventory their root-host keys in the served space.
export function surfaceDecisions( { client, surface, repo = REPO, inventory, file, site = null } ) {
	const ctx = intakeContext( { client, surface, repo, site } );
	const saved = readDecisions( file );
	const served = isServedInventory( inventory );
	const clientDecisions = served ? { ...saved, surfaces: { ...saved.surfaces, [ ctx.slug ]: servedDecisions( saved.surfaces?.[ ctx.slug ], ctx.rootComponent ) } } : saved;
	return { ctx, saved, served, clientDecisions };
}

// The review table's html for a surface, from the files on disk.
export function reviewSurface( { client, surface, repo = REPO } ) {
	const p = skeletonPaths( { client, surface, repo } );
	const proposal = JSON.parse( fs.readFileSync( p.proposal, 'utf8' ) );
	const inventory = JSON.parse( fs.readFileSync( p.inventory, 'utf8' ) );
	const { ctx, clientDecisions } = surfaceDecisions( { client, surface, repo, inventory, file: p.decisions } );
	return reviewHtml( { inventory, proposal, surface: ctx.slug, clientDecisions, picks: readPicks( p.picks ) } );
}

// A trail at the top of the page's first section that another draft page repeats is the site's (lib/site-trail.mjs): its node is
// marked, so Fill reads the host without it and no build puts it in the page's content.
function markSiteTrailOf( { r, repo, client, surface, inventory, facts } ) {
	const buildDir = path.join( repo, 'sites', client, 'build' );
	const surfaces = JSON.parse( fs.readFileSync( path.join( buildDir, 'surfaces.json' ), 'utf8' ) );
	const trail = siteTrailOfSurface( { buildDir, surfaces, surface, inventory } );
	const isTrail = trailBlockTest( facts );
	const node = trail ? markSiteTrail( r.skeleton, { trail, isTrail, finder: ( key ) => ( parseInstanceKey( key ) ? { tpl: key } : null ) } ) : null;
	if ( node ) {
		const row = r.proposal.rows.find( ( x ) => x.key === trail.key );
		row && ( row.rowNote = [ row.rowNote, `the site's trail (also on ${ trail.pages.length } other page${ 1 === trail.pages.length ? '' : 's' } of the draft): the plugin draws it from the breadcrumbs part, so no page holds it` ].filter( Boolean ).join( '; ' ) );
	}
}

// Runs propose from the files on disk and writes <surface>.skeleton.json and <surface>.proposal.json. Returns the result.
// A served inventory (`Root/…` keys) is proposed with the decisions and motion keys written in intake's space rewritten
// to its root (lib/key-space.mjs). `cache`: a folder of fixture records (tests), else the setting record and the client's
// look. A skeleton that uses a block with no default look for the client is not written
// (lib/skeleton-context.mjs::assertSkeletonPaints), unless `allowMissingPaint` (--allow-missing-paint) names the block; the
// result's `withoutLook` lists the blocks the skeleton uses with no look. Each block's look is built the first time propose
// reads it (lib/setting-record.mjs::siteLook), so only the blocks it reads are built.
// `site`: the site the run is aimed at (site-run's --site), whose carried menu, menu items, logo and shop attributes
// propose reads (lib/skeleton-carried.mjs::carriedIds). Default: the surface entry's site. The blocks' keys, tags,
// settings and parts are the client's look, whatever the site.
export function proposeSurface( { client, surface, repo = REPO, siteName = null, db = openDb(), propose = proposeSkeleton, cache = undefined, allowMissingPaint = [], site: runSite = null, runLedger = null } ) {
	const p = skeletonPaths( { client, surface, repo } );
	const inventory = JSON.parse( fs.readFileSync( p.inventory, 'utf8' ) );
	assertInventoryCurrent( inventory, { repo, client, surface } );
	const site = runSite ?? readSurface( repo, client, surface ).site;
	const { ctx, saved, served, clientDecisions } = surfaceDecisions( { client, surface, repo, inventory, file: p.decisions, site } );
	const facts = loadFacts( { db, client, repo, siteName: siteName || saved.siteName || null } );
	const bad = decisionsProblems( facts );
	if ( bad.length ) {
		throw new Error( `the decisions data is not sound:\n- ${ bad.join( '\n- ' ) }` );
	}
	const refs = detectReferences();
	const formLinks = formLinksFor( { repo, client, refs } );
	// A WooCommerce page's template surface places WooCommerce's piece at the draft's commerce region (lib/skeleton-commerce-region.mjs),
	// and the shop's its filter rail from the draft catalogue's facets (lib/skeleton-filter-rail.mjs).
	const pageRows = readJson( path.join( repo, 'sites', client, 'build', 'page-map.json' ), [] );
	const catalogue = loadCatalogue( repo, client );
	const commerce = commerceOf( readSurface( repo, client, surface ), pageRows, catalogue );
	// The catalogue products a page that is not a WooCommerce page binds its product tiles to (lib/skeleton-product-tile.mjs):
	// the surface's template, else its page row's.
	const target = readSurface( repo, client, surface ).target || {};
	const template = target.template ?? pageRows.find( ( row ) => null != target.postId && row.id === target.postId )?.template ?? null;
	const products = tileProducts( { catalogue, template, commerce } );
	// The catalogue products with a pick group a page's inline pick builder becomes the buy box of (lib/skeleton-pick-builder.mjs).
	const builders = builderProducts( { catalogue, template, commerce } );
	const draftFile = p.draftDir && p.draftIndex ? path.join( p.draftDir, p.draftIndex ) : null;
	const draftSource = draftFile && fs.existsSync( draftFile ) ? readDraftText( draftFile ) : null;
	const r = propose( { inventory, facts, formLinks, refs, draftLinks: draftLinksFor( { repo, client } ), surface: ctx.slug, singlePost: 'single' === template, surfaceKind: ctx.kind, surfaceName: ctx.name, draftSource, commerce, products, builders, facets: commerce ? null : catalogue?.facets ?? null, saleOf: saleOfFor( { repo, client, catalogue } ), built: ctx.built, carried: carriedIds( { repo, client, site, rootComponent: served ? ctx.rootComponent : null, liveMenus: liveMenusOf( { repo, site } ) } ), motion: served ? servedMotion( ctx.motion, ctx.rootComponent ) : ctx.motion, animations: ctx.animations, clientDecisions, rootComponent: served ? ctx.rootComponent : null, picks: readPicks( p.picks ), calKeys: calKeysFor( client, cache ), calTags: calTagsFor( client, cache ), calSettings: calSettingsFor( client, cache ), calParts: calPartsFor( client, cache ), states: ctx.states, thresholds: ctx.thresholds, pageMap: ctx.pageMap, surfaceId: ctx.id, surfaceRoute: ctx.route, db } );
	// A template's working pieces (the buy box, the bound title, the shop's sorting) replace the draft's imitation of them (data/template-pieces.json).
	// Paint conservation is then checked again on the tree with the pieces in it, its lines replacing the proposal's; the paint
	// inside a piece's replaced draft elements that no located part reads is the piece's missing features (lib/template-pieces-context.mjs::piecesPaint).
	// The shop's filter rail, placed by the rules, is a replaced run too, and the draft's own filter button leaves the tree for the theme's
	// trigger (lib/skeleton-filter-rail.mjs::railPass); so is the commerce region the rules' WooCommerce block stands for whole
	// (lib/skeleton-commerce-region.mjs::regionRun: the shop's product collection, its cards and their state copies).
	// A page's own filtered product list goes inside one filterable product collection (lib/skeleton-filter-rail.mjs::listPass).
	const listed = listPass( { skeleton: r.skeleton, inventory, source: draftSource, rule: facts.decisions.rules?.commerceRegion?.roles?.shop, facets: catalogue?.facets ?? [], looks: lookContext( { client, repo, db, draftFile } ) } );
	r.skeleton = listed.skeleton;
	// The settings the list's own message states are the skeleton's, as every other node's are, so they travel in `decided`.
	decidePaintingSettings( r.skeleton, db );
	const railed = railPass( { inventory, proposal: r.proposal, skeleton: r.skeleton, source: draftSource } );
	Object.assign( r.proposal, railed.proposal );
	r.skeleton = railed.skeleton;
	const pieces = piecesPass( { repo, client, entry: readSurface( repo, client, surface ), tree: r.skeleton, inventory, site, paint: { runs: [ listed.run, railed.run, regionRun( { proposal: r.proposal, skeleton: r.skeleton, inventory } ) ].filter( Boolean ), problems: r.problems, rows: r.proposal.rows, facts, rootComponent: served ? ctx.rootComponent : null, calibration: calSettingsFor( client, cache ) } } );
	const paint = pieces.paint;
	paint && Object.assign( r.proposal, { problems: paint.problems, paintUnread: paint.unread } );
	Object.assign( r, { skeleton: pieces.tree, problems: [ ...( paint?.problems ?? r.problems ), ...pieces.problems ] } );
	r.proposal.templatePieces = { placed: pieces.placed, problems: pieces.problems, notes: [ ...pieces.notes, ...( paint?.notes ?? [] ) ], missingFeatures: paint?.missing ?? [] };
	r.problems.push( ...listed.problems );
	r.proposal.templatePieces.notes.push( ...listed.notes );
	// A part every page carries is built both ways where it changes on sign-in (lib/skeleton-sign-in.mjs).
	if ( LAYOUT_KINDS.includes( ctx.kind ) && p.draftDir && fs.existsSync( p.draftDir ) ) {
		const resolve = siteLinkResolver( draftLinksFor( { repo, client } ), ctx.rootComponent );
		const draftOf = ( dc ) => ( fs.existsSync( path.join( p.draftDir, `${ dc }.dc.html` ) ) ? loadDraft( p.draftDir, `${ dc }.dc.html` ) : null );
		const link = ( href, e ) => ( ( to ) => ( [ 'address', 'site', 'external' ].includes( to.kind ) ? to.value : null ) )( resolve( href, { ...e, attrs: { ...e.attrs, href } } ) );
		const signIn = signInPass( { tree: r.skeleton, inventory, record: recordFor( facts ) ?? { elements: {} }, entry: ctx.rootComponent ?? path.basename( p.draftIndex ?? '' ).replace( /\.dc\.html$/i, '' ), draftOf, link, customer: customerFacts( p.draftDir ), db } );
		r.proposal.templatePieces.placed.push( ...signIn.placed.map( ( x ) => ( { id: 'sign-in', ...x } ) ) );
		r.problems.push( ...signIn.problems );
	}
	// The basket panel's gift switch is a working block inside each basket block (lib/skeleton-panel-gift.mjs).
	const panelGift = panelGiftPass( { tree: r.skeleton, records: handoffRecords( { repo, client } ), draftDir: p.draftDir, mainFile: p.draftIndex } );
	r.skeleton = panelGift.tree;
	r.proposal.templatePieces.placed.push( ...panelGift.placed );
	r.proposal.templatePieces.notes.push( ...panelGift.notes.map( ( n ) => `${ surface }: ${ n }` ) );
	// The panel's one-product offer is the basket blocks' own upsell settings, its product the site's (the catalogue's recorded ids).
	const panelUpsell = panelUpsellPass( { tree: r.skeleton, records: handoffRecords( { repo, client } ), draftDir: p.draftDir, mainFile: p.draftIndex, products: () => catalogueProducts( catalogue, site ? recordSites( site, readTargets() ) : [] ) } );
	r.proposal.templatePieces.placed.push( ...panelUpsell.placed );
	r.proposal.templatePieces.notes.push( ...panelUpsell.notes.map( ( n ) => `${ surface }: ${ n }` ) );
	// A product card a piece placed names its picture as the proposed cards do.
	nameCardPictures( { nodes: nodesByRef( r.skeleton ), m: inventoryModel( inventory ), rule: facts.decisions.rules?.productTile } );
	markSiteTrailOf( { r, repo, client, surface, inventory, facts } );
	// A text the draft's code fills is saved as fixed words only with an answer in the site's register.
	const register = path.join( repo, 'sites', client, 'build', 'qa', 'divergences.json' );
	const unanswered = unansweredFills( r.skeleton, fs.existsSync( register ) ? JSON.parse( fs.readFileSync( register, 'utf8' ) ) : [] );
	r.problems.push( ...unanswered.map( ( text ) => `the draft's code fills ${ JSON.stringify( text ) } and it would be saved as fixed words: answer it in sites/${ client }/build/qa/divergences.json with a wording entry (fill: 'keep' or 'data'; draft and written for other words)` ) );
	const withoutLook = assertSkeletonPaints( { skeleton: r.skeleton, client, what: `skeleton propose ${ surface }`, cache, allow: allowMissingPaint } );
	// The draft hashes the inventory was read from: Fill refuses a skeleton whose records do not match the draft (lib/freshness.mjs).
	inventory.sources && ( r.proposal.sources = inventory.sources );
	json( p.skeleton, r.skeleton );
	json( p.proposal, r.proposal );
	// The run ledger (lib/run-ledger.mjs, a writer from openRunLedger): what the proposal did with each painted element it does
	// not carry on, appended after the proposal and skeleton are written (lib/run-ledger-skeleton.mjs).
	runLedger?.append( skeletonRunRows( { surface, inventory, proposal: r.proposal, skeleton: r.skeleton, calTags: calTagsFor( client, cache ) } ) );
	return { ...r, paths: p, facts, inventory, clientDecisions, withoutLook, unanswered };
}

export async function main( argv, { read = readInventory, repo = REPO, cache = undefined } = {} ) {
	const cmd = argv[ 0 ];
	const flag = ( n ) => ( argv.includes( n ) ? argv[ argv.indexOf( n ) + 1 ] : null );
	const client = flag( '--client' );
	const surface = flag( '--surface' );
	if ( ! [ 'inventory', 'propose', 'review', 'finalise', 'decide' ].includes( cmd ) || ! client || ! surface ) {
		throw new Error( 'usage: skeleton.mjs <inventory|propose|review|finalise|decide> --client <slug> --surface <name> [options] (see the header of skeleton.mjs)' );
	}
	const p = skeletonPaths( { client, surface, repo } );
	const log = ( m ) => console.log( m );
	if ( 'inventory' === cmd && argv.includes( '--saved' ) ) {
		const surfaces = JSON.parse( fs.readFileSync( path.join( repo, 'sites', client, 'build', 'surfaces.json' ), 'utf8' ) );
		const inv = savedInventoryOf( { repo, client, surface, surfaces, intake: readJson( path.join( repo, 'sites', client, 'build', 'intake', 'intake.json' ), null ) } );
		json( p.inventory, inv );
		log( `inventory ${ surface }: ${ inv.elements.length } elements (intake's saved inventory, in the served key space)` );
	} else if ( 'inventory' === cmd ) {
		const root = flag( '--root' );
		if ( ! root || ! ( p.draftUrl || p.draftDir ) ) {
			throw new Error( '--root <selector> is required, and the surface needs a draftUrl or a draftDir in surfaces.json' );
		}
		// A hand-set draftUrl wins; otherwise the handoff folder is served as Fill serves it, and closed afterwards.
		const served = p.draftUrl ? null : await serveDraft( assertDraftPage( p.draftDir, p.draftIndex ), { index: p.draftIndex } );
		const sources = inventorySources( repo, client );
		let inv;
		try {
			inv = await read( { url: `${ served ? served.url : p.draftUrl }${ flag( '--route' ) ?? '' }`, root, shotsDir: p.shots, log, strips: inventoryStrips( { client, surface, repo } ), reveal: argv.includes( '--reveals' ) ? pageReveal( { repo, client, draftIndex: p.draftIndex } ) : null, branches: inventoryBranches( { repo, client, surface } ) } );
		} finally {
			served && await served.close();
		}
		json( p.inventory, { ...inv, ...sources } );
		log( `inventory ${ surface }: ${ inv.elements.length } elements, ${ Object.keys( inv.elements.reduce( ( a, e ) => Object.assign( a, e.screenshots ), {} ) ).length ? 'screenshots in' : 'no screenshots in' } ${ p.shots }, ${ inv.checks.duplicateKeys } duplicate keys` );
	} else if ( 'propose' === cmd ) {
		const earlier = savedPairing( p.proposal );
		const slotsBefore = savedSlots( p.proposal );
		const r = proposeSurface( { client, surface, repo, cache, siteName: flag( '--site-name' ), allowMissingPaint: allowMissingPaintArg( argv ), runLedger: openRunLedger( flag( '--run-ledger' ) ) } );
		const c = r.proposal.counts;
		log( `propose ${ surface }: ${ c.skeletonNodes } skeleton nodes (${ c.expandedNodes } with Fill's generated icons), ${ c.low } low confidence, ${ c.removed } removed or absorbed, ${ c.unresolved } unresolved, ${ r.problems.length } problems` );
		r.problems.forEach( ( x ) => log( ` - ${ x }` ) );
		const unread = r.proposal.paintUnread || [];
		unread.length && log( `paint not shown: ${ unread.length } painted element${ 1 === unread.length ? '' : 's' } no block reads (recorded, not conserved): ${ Object.entries( unread.reduce( ( o, x ) => ( { ...o, [ x.block ]: ( o[ x.block ] || 0 ) + 1 } ), {} ) ).map( ( [ b, n ] ) => [ b, n ].join( ' ' ) ).join( ', ' ) }` );
		const said = pairingLine( { client, now: { [ surface ]: r.proposal.partPairing }, before: { [ surface ]: earlier } } );
		said && log( said );
		const lost = lostSlotsLine( { surface, before: slotsBefore, after: savedSlots( p.proposal ) } );
		lost && log( lost );
		process.exitCode = r.problems.length ? 1 : 0;
	} else if ( 'review' === cmd ) {
		write( p.review, reviewSurface( { client, surface, repo } ) );
		log( `review ${ surface }: ${ p.review }` );
	} else if ( 'finalise' === cmd ) {
		const proposal = JSON.parse( fs.readFileSync( p.proposal, 'utf8' ) );
		const inventory = JSON.parse( fs.readFileSync( p.inventory, 'utf8' ) );
		if ( flag( '--apply' ) ) {
			const db = openDb();
			const facts = loadFacts( { db, client, repo } );
			const known = ( s ) => !! facts.composition[ s ] || facts.q( 'SELECT 1 FROM blocks WHERE slug = ?', s ).length > 0;
			const merged = applyPicks( { picks: JSON.parse( fs.readFileSync( path.resolve( flag( '--apply' ) ), 'utf8' ) ), request: JSON.parse( fs.readFileSync( p.request, 'utf8' ) ), knownBlock: known, file: p.picks } );
			const r = proposeSurface( { client, surface, repo, db } );
			log( `finalise ${ surface }: ${ Object.keys( merged ).length } picks merged; skeleton rewritten (${ r.proposal.counts.low } still low confidence, ${ r.problems.length } problems)` );
		} else {
			const req = finaliseRequest( { inventory, proposal, surface, promptFile: FINALISER_PROMPT } );
			json( p.request, req );
			log( `finalise ${ surface }: ${ req.rows.length } low-confidence rows written to ${ p.request }; run ${ FINALISER_PROMPT } over it as a subagent, then finalise --apply <picks.json>` );
		}
	} else if ( flag( '--site-name' ) ) {
		recordSiteName( { file: p.decisions, siteName: flag( '--site-name' ) } );
		log( `site name recorded in ${ p.decisions }` );
	} else {
		const inventory = JSON.parse( fs.readFileSync( p.inventory, 'utf8' ) );
		const key = flag( '--key' );
		const element = inventory.elements.find( ( e ) => e.key === key );
		if ( ! element ) {
			throw new Error( `no inventory element with key "${ key }"` );
		}
		const block = flag( '--block' );
		if ( block ) {
			const facts = loadFacts( { db: openDb(), client, repo } );
			if ( ! facts.composition[ block ] && ! facts.q( 'SELECT 1 FROM blocks WHERE slug = ?', block ).length ) {
				throw new Error( `${ block } is not in the framework database` );
			}
		}
		recordDecision( { file: p.decisions, surface: intakeContext( { client, surface, repo } ).slug, element, choice: argv.includes( '--remove' ) ? { remove: true } : { block, attributes: flag( '--attrs' ) ? JSON.parse( flag( '--attrs' ) ) : undefined }, reason: flag( '--reason' ) } );
		log( `decided ${ key }: ${ argv.includes( '--remove' ) ? 'remove' : block }. Run propose and review again.` );
	}
}

if ( process.argv[ 1 ] && path.resolve( process.argv[ 1 ] ) === fileURLToPath( import.meta.url ) ) {
	main( process.argv.slice( 2 ) ).catch( ( e ) => {
		console.error( e.message );
		process.exit( 2 );
	} );
}
