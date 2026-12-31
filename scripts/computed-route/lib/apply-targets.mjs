// The applier's targets (scripts/computed-route/apply.mjs): every surface with a post behind it or a saved template of its own
// (lib/apply-template-surface.mjs), its walker config, and one target per paired block. Pairing comes from the surface's `<surface>.fill.mjs`, then its `<surface>.origin.json`. A surface
// without a post or template, or without a config, is reported, never skipped silently.
import fs from 'node:fs';
import { templateKey } from './fact-key.mjs';
import { draftId } from './apply-records.mjs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadSkeleton, skeletonTargets, surfaceFor } from './apply-skeleton.mjs';
import { pairId } from './reveal-merge.mjs';
import { ownsWithoutPaired } from './apply-owned.mjs';
import { ownTemplateOf } from './apply-template-surface.mjs';
import { revealsOf, signInOf } from './apply-space-states.mjs';

const readJson = ( f, fallback = null ) => ( fs.existsSync( f ) ? JSON.parse( fs.readFileSync( f, 'utf8' ) ) : fallback );

// One { ref, tpl, via } per block a surface pairs: `cr-ref-about-3`, `Root/333#0`. Order: pair, origin; the skeleton adds the rest
// once the post's blocks are known (withSkeleton).
export const pairsOf = ( cfg, origin = {}, refreshed = null ) => pairsReport( cfg, origin, refreshed ).pairs;

// { pairs, refused, stale, disagree }. The origin file (`<surface>.origin.json`, written by the same run that saved the post) holds each saved
// block's exact draft element, so it wins over every other source for a ref it holds: a config pair or a `<surface>.pairs.json` pair that
// names another element is a stale record, left out and listed in `disagree` as { ref, source: 'pair' | 'refresh', was, origin } (loadSurfaces
// carries it to the applier, which refuses to run on it). `refreshed` is `<surface>.pairs.json` (lib/refresh-pairs.mjs): its pairs replace the
// config's for a ref the origin does not hold, and a ref it names unpaired is dropped with its reason. A ref the origin holds is never
// dropped by the refreshed file (not named, structural or unpaired): its pair stays the origin's element. A refreshed `part` or `reveal` is
// copied onto a ref the origin holds only when it names the origin's element; one on another element is listed in `disagree` like any other
// pair, and the origin's pair stays. A pair with `reveal` is an element the draft shows only in that state, read with the draft put in it
// (lib/apply-reveal-read.mjs). A draft element that several refs claim with different
// content (their origin fingerprints' text differs) is refused for all of them: a write for one block would land on the others.
export function pairsReport( cfg, origin = {}, refreshed = null ) {
	const out = new Map();
	for ( const p of cfg?.pairs || [] ) {
		const ref = /^\.(cr-ref-[\w-]+)$/.exec( String( p.live ?? '' ) )?.[ 1 ];
		if ( ref && p.draft?.tpl ) {
			out.set( ref, { key: ref, ref, tpl: p.draft.tpl, via: 'pair' } );
		}
	}
	const disagree = [];
	for ( const [ ref, row ] of Object.entries( origin ) ) {
		if ( ! row?.tpl ) {
			continue;
		}
		if ( out.has( ref ) && out.get( ref ).tpl !== row.tpl ) {
			disagree.push( { ref, source: 'pair', was: out.get( ref ).tpl, origin: row.tpl } );
		}
		out.set( ref, { key: ref, ref, tpl: row.tpl, via: out.has( ref ) && out.get( ref ).tpl === row.tpl ? 'pair' : 'origin', ...( row.reveal ? { reveal: row.reveal } : {} ) } );
	}
	// The site's trail (lib/site-trail.mjs) is in no post: the plugin draws it from the breadcrumbs part.
	Object.entries( origin ).filter( ( [ , row ] ) => row?.siteTrail ).forEach( ( [ ref ] ) => out.delete( ref ) );
	const refused = [];
	// The refreshed file names every saved block, paired or with a reason: an old pair whose ref it does not name is on no block of
	// the post any more, so it is dropped (reported in `stale`), not left to show as a pair without a block.
	const held = ( ref ) => !! origin[ ref ]?.tpl;
	const stale = refreshed ? [ ...out.keys() ].filter( ( ref ) => ! held( ref ) && ! ( ref in ( refreshed.pairs || {} ) ) && ! ( ref in ( refreshed.unpaired || {} ) ) && ! ( ref in ( refreshed.structural || {} ) ) ) : [];
	stale.forEach( ( ref ) => out.delete( ref ) );
	for ( const [ ref, tpl ] of Object.entries( refreshed?.pairs || {} ) ) {
		const held = origin[ ref ]?.tpl;
		if ( held && held !== tpl.tpl ) {
			disagree.push( { ref, source: 'refresh', was: tpl.tpl, origin: held } );
			continue;
		}
		out.set( ref, { key: ref, ref, tpl: tpl.tpl, via: 'refresh', ...( tpl.reveal ? { reveal: tpl.reveal } : {} ), ...( tpl.part ? { part: tpl.part } : {} ) } );
	}
	// A structural block is one the draft draws no element for (lib/pair-wrappers.mjs): reported, never paired.
	for ( const [ ref, why ] of Object.entries( refreshed?.structural || {} ).filter( ( [ ref ] ) => ! held( ref ) ) ) {
		out.delete( ref );
		refused.push( { ref, why, structural: true } );
	}
	for ( const [ ref, why ] of Object.entries( refreshed?.unpaired || {} ).filter( ( [ ref ] ) => ! held( ref ) ) ) {
		out.delete( ref );
		refused.push( { ref, why } );
	}
	const byTpl = new Map();
	for ( const p of [ ...out.values() ].filter( ( x ) => ! x.part ) ) {
		byTpl.set( pairId( p ), [ ...( byTpl.get( pairId( p ) ) || [] ), p.ref ] );
	}
	for ( const [ tpl, refs ] of byTpl ) {
		const content = new Set( refs.map( ( r ) => origin[ r ]?.fingerprint?.textHash ?? '' ).filter( Boolean ) );
		if ( refs.length > 1 && content.size > 1 ) {
			refs.forEach( ( ref ) => {
				out.delete( ref );
				refused.push( { ref, why: `draft element ${ tpl } is claimed by ${ refs.length } blocks with different content; refresh the pairs (refresh-pairs.mjs)` } );
			} );
		}
	}
	// A disagreement for a ref no pair is left for (the claim check above refused it) has nothing to correct: the refusal reports it.
	return { pairs: [ ...out.values() ], refused, stale, disagree: disagree.filter( ( d ) => out.has( d.ref ) ) };
}

// The draft's address for a surface, on the origin the draft is served from now: a config records the port of its own run.
export function draftUrl( url, origin ) {
	return String( url ).replace( /^https?:\/\/[^/]+/, origin.replace( /\/$/, '' ) );
}

// The surface's pairs plus the skeleton's targets (lib/apply-skeleton.mjs), each with `nearest_tpl`. Every pair also carries `owns`,
// the draft ids its skeleton node owns, so a record that names a wrapper reaches the paired block. `saved`: { ref: { block } }.
// Returns { pairs, notes, aliases }; a client with no skeleton gets its pairs back unchanged.
// The draft elements a block that draws its own rows owns (decisions rules.drawsChildren: a menu, breadcrumbs, site info):
// every element inside its draft element, read from the fact record's template, less those another pair holds. Such a block
// has no child block to hold a row's records, so every rule reads them as the block's own. `drawn` is { blocks: Set of block
// names, elements: the template's elements, mainDc: the component the surface runs as Root }. Sets `owns` and `drawn`. A target
// that already has ids from a skeleton node keeps those: the skeleton says which of them belong to other blocks.
export function withDrawnRows( pairs, saved, drawn ) {
	if ( ! drawn?.elements ) {
		return pairs;
	}
	const at = ( tpl ) => {
		const id = draftId( tpl );
		return id ? { dc: 'Root' === id.dc ? drawn.mainDc : id.dc, id: Number( id.id ) } : null;
	};
	return pairs.map( ( p ) => {
		const own = ! p.slot && ! p.owns?.length && drawn.blocks.has( saved[ p.ref ]?.block ) && at( p.tpl );
		if ( ! own ) {
			return p;
		}
		const key = templateKey( { dc: own.dc, tpl: own.id } );
		const held = new Set( pairs.filter( ( q ) => q.ref !== p.ref && ! q.part ).map( ( q ) => at( q.tpl ) ).filter( ( q ) => q?.dc === own.dc ).map( ( q ) => q.id ) );
		const rows = Object.entries( drawn.elements )
			.filter( ( [ k, e ] ) => k.startsWith( `${ own.dc }/` ) && e.parentChain?.includes( key ) )
			.map( ( [ k ] ) => Number( k.slice( own.dc.length + 1 ) ) )
			.filter( ( id ) => ! held.has( id ) )
			.sort( ( a, b ) => a - b );
		return rows.length ? { ...p, owns: [ own.id, ...rows ], drawn: rows } : p;
	} );
}

export function withSkeleton( surface, saved, skeleton, drawn = null ) {
	const sk = surfaceFor( skeleton || [], surface.name );
	if ( ! sk ) {
		return { pairs: withDrawnRows( surface.pairs, saved, drawn ), notes: [], aliases: {} };
	}
	const held = new Set( Object.entries( surface.origin ?? {} ).filter( ( [ , row ] ) => row?.tpl ).map( ( [ ref ] ) => ref ) );
	const { targets, owners, notes, aliases } = skeletonTargets( { nodes: sk.nodes, pairs: surface.pairs, saved, held } );
	const all = [ ...surface.pairs, ...targets ];
	const mine = ( p, span ) => [ ...new Set( owners.get( p.ref )[ span ] ) ];
	const pairs = surface.pairs.map( ( p ) => ( owners.has( p.ref ) ? { ...p, owns: ownsWithoutPaired( mine( p, 'owns' ), p, all ), reach: mine( p, 'reach' ) } : p ) );
	return { pairs: withDrawnRows( [ ...pairs, ...targets.map( ( t ) => ( { ...t, owns: ownsWithoutPaired( t.owns, t, all ) } ) ) ], saved, drawn ), notes, aliases };
}

export async function loadSurfaces( { repo, client, only = null, draftOrigin } ) {
	const build = path.join( repo, 'sites', client, 'build' );
	const surfaces = readJson( path.join( build, 'surfaces.json' ), {} );
	const out = [];
	const skipped = [];
	const rows = readJson( path.join( build, 'page-map.json' ), [] );
	for ( const [ name, s ] of Object.entries( surfaces ) ) {
		if ( only && ! only.includes( name ) ) {
			continue;
		}
		const postId = s.target?.postId;
		// A template copy that Fills and builds its own tree holds its blocks in the saved template (lib/apply-template-surface.mjs).
		const template = ownTemplateOf( s );
		const config = path.join( build, 'qa', 'parity', `${ name }.fill.mjs` );
		if ( ! ( postId || template ) || ! fs.existsSync( config ) ) {
			skipped.push( { surface: name, why: postId || template ? 'no walker config' : 'no post behind this surface' } );
			continue;
		}
		const cfg = ( await import( pathToFileURL( config ).href ) ).default;
		const origin = readJson( path.join( build, `${ name }.origin.json` ), {} );
		const { pairs, refused, disagree } = pairsReport( cfg, origin, readJson( path.join( build, `${ name }.pairs.json` ) ) );
		out.push( { name, tree: s.tree, drawerTwin: s.drawerTwin ?? null, disagree, origin, postId: postId ? Number( postId ) : null, template, shell: s.shell ?? null, draftIndex: s.draftIndex ?? null, site: s.site, cfg: { ...cfg, draft: { ...cfg.draft, url: draftUrl( cfg.draft.url, draftOrigin ) } }, pairs, refused, reveals: revealsOf( path.join( build, 'skeleton', `${ name }.inventory.json` ) ), signIn: signInOf( name, s, rows ) } );
	}
	return { surfaces: out, skipped };
}
