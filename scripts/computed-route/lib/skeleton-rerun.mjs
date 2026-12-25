// The skeleton step again, offline (Spec 48 FR-48-6): every surface proposed afresh from the inventories the last intake
// run saved (sites/<client>/build/intake/inventories/<surface>.json, written by lib/intake-skeletons.mjs::proposeSkeletons'
// `inventoriesDir`), with today's rules, standing decisions and framework database. No browser opens, so a rule change
// is measured against a whole client in seconds. Surface ids, kinds and names come from intake.json's `skeletons` (the
// roots the run read) and built posts from the client's built-surfaces.json, as in the intake run.
import fs from 'fs';
import path from 'path';
import { proposeSkeleton } from './skeleton-propose.mjs';
import { loadFacts, decisionsProblems, REPO } from './skeleton-facts.mjs';
import { readDecisions, skeletonDir } from './skeleton-finalise.mjs';
import { rowsOf, summaryOf } from './intake-skeletons.mjs';
import { collapseSkeletons } from './intake-run-collapse.mjs';
import { templateKey } from './fact-key.mjs';
import { proposalContext, assertSkeletonPaints } from './skeleton-context.mjs';
import { assertCurrent, sourcesOf } from './freshness.mjs';
import { fingerprintsOf } from './identity.mjs';
import { prepareLooks } from './setting-record.mjs';
import { withSiteIds } from './intake-pagemap-regen.mjs';

// The template keys (`<component>/<tpl>`) whose own animation loops a translate for ever, from intake.json's re-derived
// motion inventory (`inventory.animations.records`, FR-48-25): the mechanism of a marquee track, read from the record, never
// from a name. A record names its element by `template_tpl_id`; only a record with no `template_tpl_id` (a strip built in
// code and bound into the template through a hole) is named by the `nearest_tpl_id` of the element holding that hole, and
// a template record's own `nearest_tpl_id` never adds a key. A record counts only when it is a translate transform with an
// infinite iteration that runs one way, so an element merely near an animation is never a track: a track never turns
// back, so an alternating direction or a translate that ends where it starts (a float or bob) is not one.
const tplIds = ( v ) => ( null == v ? [] : [].concat( v ) );
const oneWay = ( a, p ) => ! /^alternate/.test( String( a.direction ?? '' ) ) && ( null != p.formula || String( p.from ?? '' ).replace( /\s+/g, '' ) !== String( p.to ?? '' ).replace( /\s+/g, '' ) );
const translatesForEver = ( a ) => 'infinite' === String( a.iterations ) && ( a.properties || [] ).some( ( p ) => 'transform' === p.property && /translate/.test( `${ p.from ?? '' } ${ p.to ?? '' } ${ p.formula ?? '' }` ) && oneWay( a, p ) );
export const loopingKeys = ( animations ) => new Set( ( animations?.records || [] ).filter( translatesForEver ).flatMap( ( a ) => ( null == a.element?.template_tpl_id ? tplIds( a.element?.nearest_tpl_id ) : tplIds( a.element.template_tpl_id ) ).map( ( tpl ) => templateKey( { dc: a.element.dc, tpl } ) ) ) );

// The breakpoints in the client's saved intake.json: the width thresholds the proposals collapse at when the caller does not pass its own.
const savedBreakpoints = ( repo, client ) => {
	const file = path.join( repo, 'sites', client, 'build', 'intake', 'intake.json' );
	return fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ).breakpoints || [] : [];
};
// The page map in the client's saved intake.json, with the ids the site build wrote (lib/intake-pagemap-regen.mjs::withSiteIds): which surface is a choice flow or a block-owned part (lib/skeleton-surface-role.mjs).
const savedPageMap = ( repo, client ) => {
	const file = path.join( repo, 'sites', client, 'build', 'intake', 'intake.json' );
	return fs.existsSync( file ) ? withSiteIds( { repo, client, rows: JSON.parse( fs.readFileSync( file, 'utf8' ) ).pageMap || [] } ) : [];
};

// o: { client, db, repo?, skeletons (intake.json's `skeletons`: { <slug>: { id, kind, name } }), motion? (loopingKeys), animations? (the intake motion inventory, `inventory.animations`: lib/skeleton-pinned-track.mjs reads its records), picks? ({ surface: { key:
// decision } }), useBuilt? (false proposes even a surface the client built, to measure the rules on it), breakpoints? (intake.json's
// `breakpoints`; the saved file's by default), pageMap? (intake.json's `pageMap`; the saved file's by default), propose? (the proposer; proposeSkeleton by default), cache? (the calibration cache folder; the route's own by default), allowMissingPaint? (blocks that may go without default paint, --allow-missing-paint) }. Each surface is proposed with the context `skeleton.mjs propose` passes
// (lib/skeleton-context.mjs::proposalContext): its handoff states, the thresholds, and the calibration keys and settings.
// A surface whose proposed skeleton uses a block with no default look for the client stops the run (lib/skeleton-context.mjs::assertSkeletonPaints).
// Returns { surfaces: { <slug>: { kind, name, built, rows, counts, problems, skeleton } }, missing: [slug], absorbed: { <slug>: { into (the header surface's slug), root (the strip's root key) } } }; throws when
// the decisions data is not sound (lib/skeleton-facts.mjs::decisionsProblems), as the intake run refuses it.
export function rerunSkeletons( { client, db, repo = REPO, skeletons, motion = new Set(), animations = null, picks = {}, useBuilt = true, breakpoints = savedBreakpoints( repo, client ), pageMap = savedPageMap( repo, client ), propose = proposeSkeleton, cache = undefined, allowMissingPaint = [] } ) {
	const dir = path.join( repo, 'sites', client, 'build', 'intake', 'inventories' );
	const builtFile = path.join( repo, 'sites', client, 'build', 'skeleton', 'built-surfaces.json' );
	const built = useBuilt && fs.existsSync( builtFile ) ? JSON.parse( fs.readFileSync( builtFile, 'utf8' ) ).surfaces || {} : {};
	const decisionsFile = path.join( skeletonDir( repo, client ), 'decisions.json' );
	const clientDecisions = fs.existsSync( decisionsFile ) ? readDecisions( decisionsFile ) : {};
	const facts = loadFacts( { db, client, repo, siteName: clientDecisions.siteName || null } );
	const bad = decisionsProblems( facts );
	if ( bad.length ) {
		throw new Error( `the decisions data is not sound: ${ bad.join( '; ' ) }` );
	}
	// A surface the run failed to read (a gap, no inventory) is never refilled from an older run's saved inventory: it keeps
	// its failed entry and is listed as missing.
	const read = ( x ) => ! x.gap && null != x.inventory;
	const surfaces = Object.entries( skeletons ).filter( ( [ , x ] ) => read( x ) ).map( ( [ slug, x ] ) => ( { slug, id: x.id, kind: x.kind, name: x.name, route: x.route ?? null } ) );
	const out = {};
	const missing = [];
	const handoffRoot = path.join( repo, 'sites', client, 'handoff' );
	const unchecked = [];
	// The export is hashed once per run, not once per surface.
	const current = fs.existsSync( handoffRoot ) ? sourcesOf( handoffRoot ) : null;
	// A header or footer surface is proposed first: the strips it reads beside itself (rules.headerSlots, rules.footerSlots) are its rows, so a global
	// surface whose root is one of them is that header's, never a surface of its own.
	const absorbedKeys = new Map();
	const absorbed = {};
	for ( const s of [ ...surfaces ].sort( ( a, b ) => Number( ! [ 'header', 'footer' ].includes( a.kind ) ) - Number( ! [ 'header', 'footer' ].includes( b.kind ) ) ) ) {
		const file = path.join( dir, `${ s.slug }.json` );
		if ( ! fs.existsSync( file ) ) {
			missing.push( s.slug );
			continue;
		}
		const inventory = JSON.parse( fs.readFileSync( file, 'utf8' ) );
		assertCurrent( inventory, handoffRoot, { label: `${ client } inventory ${ s.slug }`, warn: () => unchecked.push( s.slug ), ...( current ? { current } : {} ) } );
		if ( 'global' === s.kind && absorbedKeys.has( inventory.checks?.rootKey ) ) {
			absorbed[ s.slug ] = { into: absorbedKeys.get( inventory.checks.rootKey ), root: inventory.checks.rootKey };
			continue;
		}
		const b = built[ s.id ] || built[ s.slug ] || null;
		const ctx = proposalContext( { repo, client, slug: s.slug, id: s.id, breakpoints, cache } );
		const r = propose( { inventory, facts, surface: s.slug, surfaceKind: s.kind, surfaceName: s.name, built: b, motion, animations, clientDecisions, picks: picks[ s.slug ] || {}, ...ctx, db, pageMap, surfaceId: s.id, surfaceRoute: s.route } );
		assertSkeletonPaints( { skeleton: r.skeleton, client, what: `skeleton ${ s.slug }`, cache, allow: allowMissingPaint } );
		r.proposal.stripRoots?.forEach( ( k ) => absorbedKeys.set( k, s.slug ) );
		out[ s.slug ] = { kind: s.kind, name: s.name, built: b, rows: r.proposal.rows, counts: r.proposal.counts, problems: r.problems, skeleton: r.skeleton, entry: entryOf( s.slug, skeletons[ s.slug ], r, inventory ), fingerprints: fingerprintsOf( inventory ) };
	}
	Object.entries( skeletons ).filter( ( [ , x ] ) => ! read( x ) ).forEach( ( [ slug ] ) => missing.push( slug ) );
	const ordered = Object.fromEntries( Object.keys( skeletons ).filter( ( k ) => out[ k ] ).map( ( k ) => [ k, out[ k ] ] ) );
	unchecked.length && console.warn( `freshness: ${ unchecked.length } saved inventor${ 1 === unchecked.length ? 'y has' : 'ies have' } no sources (written before the route recorded them); currency is not checked` );
	return { surfaces: ordered, missing, absorbed };
}

// One surface's entry in the shape the intake run writes (lib/intake-skeletons.mjs::proposeSkeletons), keeping the root
// and opener the run recorded.
const entryOf = ( slug, was, r, inventory ) => ( {
	surface: slug, id: was.id, kind: was.kind, name: was.name, route: was.route ?? null, ...( was.root ? { root: was.root } : {} ), ...( was.opened ? { opened: was.opened } : {} ),
	inventory: summaryOf( inventory ), rows: rowsOf( slug, r.proposal, inventory ), counts: r.proposal.counts, problems: r.problems,
} );

// Every block the saved rows name, chosen or scored: the looks a proposal from the same inventories reads.
export const blocksOfRows = ( skeletons ) => [ ...new Set( Object.values( skeletons ).flatMap( ( s ) => ( s.rows || [] ).flatMap( ( r ) => [ r.block, ...( r.candidates || [] ).map( ( c ) => c.block ) ] ) ).filter( Boolean ) ) ];

// intake.json with its `skeletons` proposed again offline and collapsed as the intake run collapses them. A surface
// whose inventory was not saved keeps its old entry and is listed in `missing`; with `only` the other surfaces keep their entries without being proposed again. The looks the saved rows name are built first in one parallel batch (`prepare`, lib/setting-record.mjs::prepareLooks):
// the proposal itself builds each missing look on its own, minutes a block. Returns { intake, missing, before, after }.
export function refreshIntakeSkeletons( { intake, client, db, repo = REPO, allowMissingPaint = [], prepare = prepareLooks, propose = undefined, only = null } ) {
	// `only` (slugs): the surfaces proposed again; every other entry stays as it was saved, with its rows and the marks on them (an intake run that read
	// some surfaces again with --surfaces, and a site run that reads one stale saved inventory again, leave the rest alone).
	const again = only ? Object.fromEntries( Object.entries( intake.skeletons ).filter( ( [ slug ] ) => only.includes( slug ) ) ) : intake.skeletons;
	prepare( blocksOfRows( again ), client, { repo } );
	const run = rerunSkeletons( { client, db, repo, allowMissingPaint, propose, skeletons: again, motion: loopingKeys( intake.inventory?.animations ), animations: intake.inventory?.animations ?? null, breakpoints: intake.breakpoints || [], pageMap: withSiteIds( { repo, client, rows: intake.pageMap || [] } ) } );
	const entries = Object.keys( intake.skeletons ).filter( ( slug ) => ! run.absorbed[ slug ] ).map( ( slug ) => run.surfaces[ slug ]?.entry || { surface: slug, ...intake.skeletons[ slug ] } );
	const c = collapseSkeletons( entries );
	// Every surface is proposed again, so the note that an earlier try of this pass failed (lib/intake-run.mjs) no longer holds.
	const gaps = intake.gaps && ! only ? { gaps: intake.gaps.filter( ( g ) => 'skeleton-refresh' !== g.construct ) } : {};
	return { intake: { ...intake, ...gaps, skeletons: c.skeletons }, missing: run.missing, before: c.before, after: c.after };
}
