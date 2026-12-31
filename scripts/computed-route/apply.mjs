#!/usr/bin/env node
// The applier: sets existing block settings on an already-built client site from the draft, on the local mirror. It reads each
// paired block's draft and live values, works out which settings differ, and patches them through patch-block-attrs.py. It
// never rebuilds a post, and writes nothing without --write.
// The one block it adds is a bare decorative layer the draft paints and the post lacks (the layers family, lib/apply-family-layers.mjs):
// an `sgs/decorative-image` inserted beside its draft siblings by an insert op of patch-block-attrs.php, rolled back by removing it.
//   node scripts/computed-route/apply.mjs <client> [--surfaces a,b] [--families x,y] [--widths 1440,768,375]
//        [--draft http://127.0.0.1:5181] [--site <local mirror or scratch copy>] [--jobs N] [--fresh] [--retry] [--write]
// --site names the copy of the surfaces' site to read and write (it must share their post ids; default: the first surface's own);
// a --write run on a scratch copy (`local-mediatest*`) runs from a git worktree.
// Output in sites/<client>/build/qa/apply/: <surface>.plan.json (every target's outcome), summary.md, and with --write
// verify.json (the re-read measurements, one row per record, target and state) and no-effect.json (writes rolled back after their re-read; --retry tries them again). Every instance ends written, unchecked (written, no automatic re-read), equal, ledger,
// no-setting, unpaired, structural, no-effect or differs (a state look the live page still shows unlike the draft: Fill writes state looks, the
// applier only reports the difference, lib/apply-state-verify.mjs). A whole run fails while a no-setting row names something the block has a setting for
// (lib/apply-gate.mjs; no-setting-review.json lists them).
// Everything up to the plan only reads, so appliers run side by side; a run with something to write then waits for its place in the site run
// that started it (lib/apply-hold.mjs) and writes and re-reads in the site's turn (lib/apply-write.mjs).
// A surface's blocks live in a post, or in a saved template: a posts page (shell `home`) and a template copy that builds its own tree (cart,
// checkout, product, shop, order confirmation) are read and patched in the template, through the same families (lib/apply-template-surface.mjs).
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const chromium = { launch: async ( ...a ) => { const { chromium: real } = await import( 'playwright' ); return real.launch( ...a ); } }; // loaded when a browser is first opened
import { assertSiteContact } from './lib/site-contact.mjs';
import { assertScratchRunPlace, assertUnprotected, readTargets, siteUrl, surfaceOnSite, targetOf } from './lib/site-targets.mjs';
import { retargetLive } from '../parity/lib/helpers.mjs';
import { applyReadDir, keepable } from './lib/apply-read-cache.mjs';
import { FAMILIES, familyProps } from './lib/apply-families.mjs';
import { clientLedger, ledgerMatch, ledgerNow } from './lib/apply-ledger.mjs';
import { gateRows, gateSettingsOf } from './lib/apply-gate.mjs';
import { summaryTable } from './lib/apply-summary.mjs';
import { finish, noopWhy, rulingFor, same } from './lib/apply-rulings.mjs';
import { changesPost, matches, patchesFor } from './lib/apply-ops.mjs';
import { judgedOn, pendingProblem, recordChecks, undoneOf } from './lib/apply-run-files.mjs';
import { writeAndCheck } from './lib/apply-write.mjs';
import { secondWriter } from './lib/line-writers.mjs';
import { fillRecords, lateWrites, paintsInState } from './lib/apply-late-write.mjs';
import { withBuildTurn } from './lib/build-turn.mjs';
import { workerCeiling } from './lib/worker-pool.mjs';
import { applyOptions, siteWp } from './apply-options.mjs';
import { loadChipRows, readChipTerms } from './lib/apply-chrome-chips.mjs';
import { loadDraftSource } from './lib/apply-intent.mjs';
import { loadPanelGap } from './lib/apply-panel-gap.mjs';
import { extrasOf, motionClose, motionNear, motionOf } from './lib/apply-hover.mjs';
import { drawnNowhere, partReads, partWidth, READ_WIDTHS, widthGate } from './lib/per-width.mjs';
import { reachableIndex } from './lib/apply-reach.mjs';
import { numeric } from './lib/apply-motion-default.mjs';
import { CLOSED_CLOCK, SAME_DAY_CLOCK, bothSides, byWidth, pairKeys, readSurface } from './lib/apply-read.mjs';
import { recordIndexFor } from './lib/apply-records.mjs';
import { loadSkeleton, panelIds } from './lib/apply-skeleton.mjs';
import { motionTools } from './lib/apply-drawer-core.mjs';
import { loadSurfaces, withSkeleton } from './lib/apply-targets.mjs';
import { rootDraftOf } from './lib/key-space.mjs';
import { placeSurfaces, templateReads } from './lib/apply-template-surface.mjs';
import { staleRecordProblems, targetsOffOrigin } from './lib/apply-origin-gate.mjs';
import { layerTargets } from './lib/apply-layer-targets.mjs';
import { hostedFacts } from './lib/apply-group-read.mjs';
import { partsOf, partStyles } from './lib/apply-part-hover.mjs';
import { factsFile } from './lib/fact-record.mjs';
import { factTemplate } from './lib/intake-review.mjs';
import { templateNotice } from './lib/apply-motion-behaviours.mjs';
import { DECISIONS_FILE } from './lib/skeleton-facts.mjs';
import { loadClientData } from './lib/apply-chrome-data.mjs';
import { positionTargets } from './lib/apply-position.mjs';
import { attrsFor } from './lib/db.mjs';
import { partHome } from './lib/fill-part-pairing.mjs';
import { loadCalibration } from './lib/cache.mjs';
import { prepareLooks } from './lib/setting-record.mjs';
import { assertPaints, allowMissingPaintArg } from './lib/paint-gate.mjs';
import { openDb } from './lib/db.mjs';
import { draftLinksFor } from './lib/draft-link.mjs';
import { loadSnapshot } from './lib/normalise.mjs';
import { spaceStep } from './lib/apply-space.mjs';
import { readDraftText } from '../parity/lib/text-colour-ruling.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..' );
const PY = process.platform === 'win32' ? 'python' : 'python3';

const flag = ( name, fallback = null ) => {
	const i = process.argv.indexOf( name );
	return i > -1 ? process.argv[ i + 1 ] : fallback;
};
const has = ( name ) => process.argv.includes( name );

async function pool( items, jobs, work ) {
	const queue = [ ...items ];
	await Promise.all( Array.from( { length: jobs }, async () => {
		while ( queue.length ) {
			await work( queue.shift() );
		}
	} ) );
}

// A stamp of what decides whether a write takes effect on the live page: the site's entrance tokens and the motion render sources.
export function renderStamp( { repo, rawSnapshot } ) {
	const hash = crypto.createHash( 'sha1' ).update( JSON.stringify( rawSnapshot?.settings?.custom?.entrance ?? null ) );
	const root = path.join( repo, 'plugins', 'sgs-blocks' );
	for ( const dir of [ 'includes/motion', 'assets/css', 'assets/js' ] ) {
		const at = path.join( root, dir );
		for ( const f of fs.existsSync( at ) ? fs.readdirSync( at ).sort() : [] ) {
			/^(class-sgs-motion.*\.php|motion.*\.(css|js))$/.test( f ) && hash.update( f ).update( fs.readFileSync( path.join( at, f ) ) );
		}
	}
	return hash.digest( 'hex' ).slice( 0, 16 );
}

// Identifies a write, so a rolled-back one is known again on the next run; a changed value, or a change in what it was judged on
// (`posts`: the saved blocks from before the write), makes it a new write.
const opKeyOn = ( posts, rawSnapshot ) => ( op ) => `${ op.ref }|${ op.family }|${ op.prop }|${ crypto.createHash( 'sha1' ).update( JSON.stringify( op.writes ) ).digest( 'hex' ).slice( 0, 12 ) }|${ judgedOn( { repo: REPO, rawSnapshot, posts, postId: op.postId, ref: op.ref } ) }`;

function readBlocks( site, posts, tmp ) {
	assertSiteContact( { site, readOnly: true } );
	const out = path.join( tmp, `blocks-${ process.pid }-${ Date.now() }.json` );
	const r = spawnSync( PY, [ path.join( REPO, 'scripts/local-wp/read-block-attrs.py' ), '--site', site, '--out', out, ...posts.map( String ) ], { encoding: 'utf8' } );
	if ( 0 !== r.status ) {
		throw new Error( `could not read the blocks of ${ site }: ${ r.stderr }` );
	}
	return JSON.parse( fs.readFileSync( out, 'utf8' ) );
}

function patch( site, postId, ops, tmp, dry ) {
	assertSiteContact( { site, readOnly: dry } );
	const file = path.join( tmp, `patch-${ postId }-${ Date.now() }.json` );
	fs.writeFileSync( file, JSON.stringify( ops ) );
	const r = spawnSync( PY, [ path.join( REPO, 'scripts/local-wp/patch-block-attrs.py' ), '--site', site, '--post', String( postId ), '--patch', file, ...( dry ? [ '--dry-run' ] : [] ) ], { encoding: 'utf8' } );
	if ( 0 !== r.status ) {
		throw new Error( `patch of post ${ postId } refused: ${ r.stdout } ${ r.stderr }` );
	}
}

// The shape of one kept read: a read kept before a fact was added to lib/apply-read.mjs::factsOf (the flow of an element in its flex column) is read again.
const DRAFT_READ_SHAPE = 'flow-2';
// Draft reads are kept, a page read taking seconds: in a folder of the draft's files and the reading code (lib/apply-read-cache.mjs).
async function draftReads( { browser, surface, widths, props, extras, cache, fresh, gate } ) {
	return byWidth( widths, async ( width ) => {
		const key = crypto.createHash( 'sha1' ).update( JSON.stringify( [ surface.cfg.draft.url, surface.pairs, props, width, widths, extras, DRAFT_READ_SHAPE ] ) ).digest( 'hex' ).slice( 0, 12 );
		const file = path.join( cache, `${ surface.name }-${ width }-${ key }.json` );
		if ( ! fresh && fs.existsSync( file ) ) {
			const kept = JSON.parse( fs.readFileSync( file, 'utf8' ) );
			gate.read( width, kept.facts, pairKeys( surface.pairs ) );
			return kept;
		}
		const read = await readSurface( { browser, surface, side: 'draft', width, props, extras, gate } );
		keepable( read ) && fs.writeFileSync( file, JSON.stringify( read ) );
		return read;
	} );
}

const liveReads = ( { browser, surface, widths, props, extras, gate } ) => byWidth( widths, ( width ) => readSurface( { browser, surface, side: 'live', width, props, extras, gate } ) );

// The surface read once more under the closed clock (lib/apply-read.mjs::CLOSED_CLOCK) at `width` (the width the open-status badge
// is judged at), draft and live, for the families
// that ask for it (`closedClock( { saved } )`): { draft: facts, live: facts, sameDay: the draft's facts under the clock before
// that day's opening (SAME_DAY_CLOCK), animate: the draft's Element.animate calls }.
async function closedReads( { browser, surface, props, wanted, width } ) {
	if ( ! wanted ) {
		return null;
	}
	const [ draft, live ] = await bothSides(
		() => readSurface( { browser, surface, side: 'draft', width, props, clock: CLOSED_CLOCK } ),
		() => readSurface( { browser, surface, side: 'live', width, props, clock: CLOSED_CLOCK } )
	);
	const sameDay = await readSurface( { browser, surface, side: 'draft', width, props, clock: SAME_DAY_CLOCK } );
	return { draft: draft.facts, live: live.facts, sameDay: sameDay.facts, animate: draft.animate };
}

// Each family's targets for saved blocks the origin holds by their parts alone and no pair reaches.
export function partTargets( { families, origin = {}, saved, pairs } ) {
	const paired = new Set( pairs.map( ( t ) => t.ref ) );
	return Object.entries( origin ).filter( ( [ ref, row ] ) => row?.slotsOnly && saved[ ref ] && ! paired.has( ref ) )
		.flatMap( ( [ ref, row ] ) => families.flatMap( ( f ) => f.partTargets?.( { ref, block: saved[ ref ], row } ) ?? [] ) );
}

// A skeleton slot's live selector: the calibrated part whose css_element is the slot's name, under the owning block; null when
// no part carries that name (the slot is then read on the draft side only).
function slotLive( db, calFor, block, target ) {
	const element = block && attrsFor( db, block ).map( ( r ) => r.css_element ).find( ( e ) => e && e === target.slot );
	const home = element ? partHome( db, block, calFor( block ), element ) : null;
	return home ? `.${ target.ref } ${ home }` : null;
}

// The properties a text block sharing its wrapper's element answers for (a CSS property, or a setting name about text).
const TEXT_PROP = /^(color|font|letter-spacing|line-height|text|-webkit-text|word-spacing|white-space)|(Colour|Font|LetterSpacing|LineHeight|TextTransform|TextDecoration)/;

// What withSkeleton needs to give a block that draws its own rows their draft elements (lib/apply-targets.mjs::withDrawnRows).
export const drawnRows = ( template, handoff, surface ) => ( {
	blocks: new Set( ( JSON.parse( fs.readFileSync( DECISIONS_FILE, 'utf8' ) ).rules.drawsChildren?.blocks ?? [] ).map( ( d ) => d.block ) ),
	elements: template?.elements,
	mainDc: rootDraftOf( handoff?.drafts, surface.draftIndex )?.dc,
} );

// The row for a hover or form look the draft records and no read can compare: a part drawn at no read width, or one the live page
// does not draw at the narrower width it is judged at. Null where the two sides can be compared.
function unreadLook( { draft, live, prop } ) {
	const why = ( text ) => ( { prop, ...( 'hover' === prop ? { state: 'hover' } : {} ), why: text } );
	if ( drawnNowhere( draft ) ) {
		return why( `the draft draws it at no read width (${ READ_WIDTHS.join( ', ' ) }): its ${ prop } look is not compared` );
	}
	const at = partWidth( draft );
	return at !== READ_WIDTHS[ 0 ] && drawnNowhere( { [ at ]: live[ at ] } ) ? why( `the live page does not draw it at ${ at }, the width the draft shows it: its ${ prop } look is not compared` ) : null;
}

// Each target's outcome per family: the ops to write and the rows to report.
export function decideSurface( { surface, drafts, lives, blocks, families, ledger, db, records, recordsIndex, calFor, clientData = {}, closed = null, skeleton = [], snapshot = null, links = null, rawSnapshot = null, template = null } ) {
	// A hover no pointer can reach never runs in the draft, so no family reads its record.
	const index = reachableIndex( recordsIndex, drafts );
	// Every family asks the agreed differences as their file states them when this surface is decided.
	ledgerNow( ledger );
	const rows = [];
	const ops = [];
	// A ruled value holds at every part of its block, so several pairs of one block ask for the same write: it is planned once.
	const ruledOnce = new Set();
	const widths = Object.keys( drafts );
	const headers = Object.fromEntries( widths.map( ( w ) => [ w, drafts[ w ].headerHeight ] ) );
	const animate = Object.fromEntries( widths.map( ( w ) => [ w, drafts[ w ].animate ] ) );
	const saved = blocks[ surface.postId ]?.blocks ?? {};
	const dupes = new Set( blocks[ surface.postId ]?.duplicates ?? [] );
	const compared = extrasOf( { surface, saved, recordsIndex, db } );
	for ( const target of surface.pairs ) {
		const block = saved[ target.ref ];
		const key = target.key ?? target.ref;
		const draft = Object.fromEntries( widths.map( ( w ) => [ w, drafts[ w ].facts[ key ] ] ) );
		const live = Object.fromEntries( widths.map( ( w ) => [ w, lives[ w ].facts[ key ] ] ) );
		const aux = Object.fromEntries( ( target.aux || [] ).map( ( a ) => [ a.tpl, Object.fromEntries( widths.map( ( w ) => [ w, drafts[ w ].facts[ a.key ] ] ) ) ] ) );
		const row = ( o ) => rows.push( { surface: surface.name, ref: target.ref, key, tpl: target.tpl, block: block?.block ?? null, ...o } );
		if ( ! target.layer && ( ! block || dupes.has( target.ref ) ) ) {
			row( { family: '*', status: 'unpaired', why: block ? 'the ref is on two blocks of the post' : 'no block carries this ref in the post' } );
			continue;
		}
		const looks = [ [ 'hover', compared.hover ], [ 'form', compared.probes ] ].filter( ( [ , keys ] ) => keys.includes( key ) );
		looks.map( ( [ prop ] ) => unreadLook( { draft, live, prop } ) ).filter( Boolean ).forEach( ( unread ) => row( { family: 'state', status: 'unchecked', ...unread } ) );
		// A ruling with an `apply` field (lib/apply-rulings.mjs) takes its removals first, and the families see the block as ruled.
		const rule = rulingFor( ledger, { ref: target.ref, surface: surface.name, block: block?.block ?? null, attrs: block?.attrs ?? {}, part: target.slot ?? null } );
		const ruledNow = rule.writes.filter( ( w ) => ! ruledOnce.has( `${ target.ref } ${ JSON.stringify( w ) }` ) );
		ruledNow.forEach( ( w ) => ruledOnce.add( `${ target.ref } ${ JSON.stringify( w ) }` ) );
		if ( ruledNow.length ) {
			ops.push( { surface: surface.name, postId: surface.postId, ref: target.ref, key, block: block.block, family: 'ruling', status: 'op', prop: 'ruling', why: `${ rule.rows.map( ( r ) => r.id ).join( ', ' ) }: ${ ruledNow.map( ( w ) => ( w.unset ? `remove ${ w.attr }` : `set ${ w.attr }` ) ).join( ', ' ) }`, writes: ruledNow, checks: [] } );
			row( { family: 'ruling', status: 'written', prop: 'ruling', why: `${ rule.rows.map( ( r ) => r.id ).join( ', ' ) } applied` } );
		}
		// A skeleton slot is a part of its owner, read for the families that ask for slots; no other family writes from it.
		// A layer target (lib/apply-layer-targets.mjs) goes to the layers family alone, and no other target does.
		// A target that names a `rule` (a family's partTargets) goes to that rule alone.
		for ( const family of families.filter( ( f ) => ( target.layer ? f.layers : ! f.layers ) && ( ! target.slot || f.slots ) && ( ! target.rule || f.rules?.[ target.rule ] ) ) ) {
			const items = ( target.rule ? family.rules[ target.rule ] : family.decide )( { target, surface, block: block?.block ?? null, saved: rule.attrs, draft, live, aux, clientData, closed, skeleton, headers, animate, records, recordsIndex: index, calFor, db, snapshot, links, rawSnapshot, template, all: { blocks: saved, drafts, lives } } ) || [];
			// A text block sharing its wrapper's draft element (part 'text', lib/pair-wrappers.mjs) is held to the element's text
			// properties only: its box belongs to the wrapper's own pair.
			for ( const item of items.filter( ( i ) => 'text' !== target.part || TEXT_PROP.test( String( i.prop ?? '' ).trim().split( /\s+/ ).pop() ) ) ) {
				const hit = ledgerMatch( ledger, { ref: target.ref, surface: surface.name, block: block?.block ?? null, state: item.state, prop: item.prop, part: target.slot ?? null, template } );
				if ( hit ) {
					row( { family: family.name, status: 'ledger', prop: item.prop, why: hit } );
				} else if ( 'op' === item.status ) {
					// A write the ruling has reduced to the block's ruled settings changes nothing, so it is the ruling's row, not an op.
					const ruled = item.writes ? { writes: finish( item.writes, rule ).filter( ( w ) => ! rule.rows.length || w.unset || ! same( w.value, rule.attrs[ w.attr ] ) ) } : {};
					if ( item.writes && ! ruled.writes.length ) {
						row( { family: family.name, status: 'ledger', prop: item.prop, why: noopWhy( item.writes, rule ) } );
						continue;
					}
					ops.push( { surface: surface.name, postId: surface.postId, ref: target.ref, key, block: block?.block ?? item.insert?.block ?? null, family: family.name, ...item, ...ruled } );
					row( { family: family.name, status: 'written', prop: item.prop, why: item.why, ref: item.ref ?? target.ref } );
				} else {
					row( { family: family.name, status: item.status, prop: item.prop, why: item.why, ...( item.state ? { state: item.state } : {} ), ...( item.block ? { block: item.block } : {} ) } );
				}
			}
		}
	}
	// Coverage: every saved block no pair reaches is a row, with the reason a refresh or the pair guard named, so a gap is never silent.
	if ( false !== surface.coverage ) {
		const paired = new Set( surface.pairs.map( ( t ) => t.ref ) );
		const refused = new Map( ( surface.refused || [] ).map( ( r ) => [ r.ref, r ] ) );
		for ( const [ ref, b ] of Object.entries( saved ) ) {
			paired.has( ref ) || dupes.has( ref ) || rows.push( { surface: surface.name, ref, key: ref, tpl: null, block: b.block, family: '*', status: refused.get( ref )?.structural ? 'structural' : 'unpaired', why: refused.get( ref )?.why ?? 'a saved block no pair reaches' } );
		}
	}
	return { rows, ops };
}

// After a write: each op's checks read on the live page. An op that moved nothing goes back and is reported no-effect.
export function judge( ops, reads ) {
	return ops.map( ( op ) => {
		const results = ( op.checks || [] ).map( ( c ) => {
			const facts = c.hoverHost ? hostedFacts( reads[ op.surface ]?.[ c.width ]?.facts?.[ c.hoverHost ], op.ref, reads[ op.surface ]?.[ c.width ]?.facts?.[ op.ref ] ) : reads[ op.surface ]?.[ c.width ]?.facts?.[ op.ref ];
			const got = c.part ? partStyles( facts, c )?.[ c.prop ] : c.probe ? c.probe.reduce( ( o, k ) => o?.[ k ], facts?.probes )?.[ c.prop ] : ( 'hover' === c.state ? facts?.hover : facts?.styles )?.[ c.prop ];
			if ( c.tracks ) {
				const count = String( facts?.styles?.[ 'grid-template-columns' ] ?? '' ).split( /\s+/ ).filter( ( t ) => /^[\d.]+px$/.test( t ) ).length;
				// A container's grid is on its inner element: no tracks here means this read cannot see it.
				return { ...c, got: count || null, ok: count === c.tracks };
			}
			if ( c.items ) {
				const got = facts?.items ? `${ facts.items[ c.items ] }px` : null;
				return { ...c, got, ok: matches( got, c.want ) };
			}
			if ( c.num ) {
				// A time or length custom property, read as a number; an unset delay is zero.
				const raw = facts?.styles?.[ c.prop ];
				const n = numeric( raw ) ?? ( '--sgs-me-delay' === c.prop && null !== ( raw ?? null ) ? 0 : null );
				return { ...c, got: null === n ? 'unread' : n, ok: null !== n && Math.abs( n - c.want ) < 0.01 };
			}
			if ( c.me ) {
				const shown = !! facts?.data?.includes( 'data-sgs-me' );
				return { ...c, got: shown ? 'entrance' : 'none', ok: shown };
			}
			if ( c.fx ) {
				return { ...c, got: facts?.fx ?? null, ok: String( facts?.fx ?? '' ).split( ' ' ).includes( c.fx ) };
			}
			if ( c.box ) {
				// The layout box of an inserted layer, in whole pixels.
				const got = facts?.layout?.[ c.box ] ?? null;
				return { ...c, got, ok: null !== got && Math.abs( got - c.want ) <= 1 };
			}
			if ( c.motion ) {
				const pose = motionOf( facts?.hover );
				// A magnet moves the element towards the pointer, so a magnetic element's position proves nothing: its scale does.
				const magnetic = /\bmagnet\b/.test( facts?.fx ?? '' );
				// An ambient float scales the same element, so the read holds the hover's scale times the float's: at least the hover's.
				const floating = /\bambient-float\b/.test( facts?.fx ?? '' ) && pose?.scale >= c.want.scale;
				const moved = pose && { ...pose, ...( magnetic ? { x: c.want.x, y: c.want.y } : {} ), ...( floating ? { scale: c.want.scale } : {} ) };
				return { ...c, got: pose, ok: motionNear( moved, c.want ) };
			}
			if ( c.all ) {
				const every = ( facts?.probes?.fields || [] ).filter( ( f ) => ! f.honeypot ).map( ( f ) => f[ c.all ]?.[ c.prop ] ).filter( ( v ) => undefined !== v );
				return { ...c, got: every.join( ' | ' ), ok: every.length > 0 && every.every( ( v ) => matches( v, c.want ) ) };
			}
			// A part the page did not show (a drawer that is not open) or the pointer never reached reads nothing, and nothing proves the write
			// there: it is not kept, unless the part lies inside the block's own element (a part the draft element stands for that a floating
			// button covers), where the census measures it later. A part read under a card's hover (`hoverHost`) is read by the card's own read.
			if ( c.part && ! c.hoverHost && null == got && ! facts?.parts?.[ c.part ]?.inside ) {
				return { ...c, got: null, ok: false, unread: true };
			}
			return { ...c, got, ok: matches( got, c.want ) };
		} );
		// A value that could not be read (a moving marquee tile) proves nothing: the op stays and reports unchecked.
		const unread = results.filter( ( r ) => r.unread );
		const read = results.filter( ( r ) => null !== ( r.got ?? null ) );
		// An op that needs its proof (a removed default-equal entrance) with nothing read, or a value unread, is not kept.
		const proven = ! op.needsProof || ( results.length > 0 && results.every( ( r ) => null !== ( r.got ?? null ) && 'unread' !== r.got ) );
		// An unread part check refuses that part's write. The write goes back whole unless every unread check names the attributes of its own
		// part (`attrs`) and another write of the op stays: then the op is kept without them (`drop`), so a pill's own look survives the
		// drawer parts the same hover was spread to.
		const dropped = new Set( unread.flatMap( ( r ) => r.attrs ?? [] ) );
		const narrowed = unread.length && unread.every( ( r ) => r.attrs?.length ) && ( op.writes ?? [] ).some( ( w ) => ! dropped.has( w.attr ) );
		const refused = unread.length > 0 && ! narrowed;
		return { op, results: [ ...read, ...unread ], ok: read.every( ( r ) => r.ok ) && proven && ! refused, unchecked: ! read.length && proven && ! refused, ...( narrowed ? { drop: [ ...dropped ] } : {} ) };
	} );
}

// The site an apply run reads and writes, and its surfaces on it. `named` is --site (another copy of the surfaces' site that shares
// their post ids: surfaceOnSite refuses any other), else the first surface's own. It must be a local mirror or scratch copy and not
// protected; a --write run on a scratch copy needs a worktree. With `named`, each walker config's live address moves to that site's
// (the apply reads the live page there). Returns { site, surfaces }.
export function applySite( { surfaces, named = null, targets, repo, write = false, layout = null, client } ) {
	const site = named ?? surfaces[ 0 ].site;
	if ( ! /^local-/.test( site ) ) {
		throw new Error( `${ site } is not a local mirror` );
	}
	assertUnprotected( site, targets );
	write && assertScratchRunPlace( site, repo );
	if ( ! named ) {
		return { site, surfaces };
	}
	const moved = surfaces.map( ( s ) => surfaceOnSite( s, named, targets, { layout, client } ) );
	const origin = siteUrl( targetOf( named, targets ), repo );
	return { site, surfaces: moved.map( ( s, i ) => ( { ...s, cfg: surfaces[ i ].cfg?.live?.url ? retargetLive( surfaces[ i ].cfg, origin ) : surfaces[ i ].cfg } ) ) };
}

async function main() {
	const client = process.argv[ 2 ];
	if ( ! client || client.startsWith( '--' ) ) {
		console.error( 'usage: node scripts/computed-route/apply.mjs <client> [--surfaces a,b] [--families x,y] [--widths 1440,768,375] [--draft <origin>] [--site <local mirror or scratch copy>] [--jobs N] [--fresh] [--allow-missing-paint sgs/a,sgs/b] [--write]' );
		process.exit( 2 );
	}
	const write = has( '--write' );
	const widths = ( flag( '--widths', '1440,768,375' ) ).split( ',' ).map( Number );
	const only = flag( '--surfaces' )?.split( ',' ) ?? null;
	const wanted = flag( '--families' )?.split( ',' ) ?? null;
	const families = FAMILIES.filter( ( f ) => ! wanted || wanted.includes( f.name ) );
	const draftOrigin = flag( '--draft', 'http://127.0.0.1:5181' );
	const outDir = flag( '--out', path.join( REPO, 'sites', client, 'build', 'qa', 'apply' ) );
	const tmp = applyReadDir( { base: path.join( os.tmpdir(), 'sgs-apply', client ), handoff: path.join( REPO, 'sites', client, 'handoff' ) } );

	const loaded = await loadSurfaces( { repo: REPO, client, only, draftOrigin } );
	const { skipped } = loaded;
	if ( ! loaded.surfaces.length ) {
		throw new Error( 'no surface to work on' );
	}
	const staleRecords = staleRecordProblems( loaded.surfaces, client );
	if ( staleRecords.length ) {
		throw new Error( `a pair record disagrees with the origin of the run that saved the post, nothing planned:\n${ staleRecords.join( '\n' ) }` );
	}
	// The site this run reads and writes (--site, else the first surface's): checked before anything is written.
	const { site, surfaces: onSite } = applySite( { surfaces: loaded.surfaces, named: flag( '--site' ), targets: readTargets(), repo: REPO, write, client } );
	fs.mkdirSync( outDir, { recursive: true } );
	fs.mkdirSync( tmp, { recursive: true } );
	const ledger = clientLedger( path.join( REPO, 'sites', client, 'build' ) );
	const recordsFile = path.join( REPO, 'sites', client, 'handoff', 'animations.json' );
	const records = fs.existsSync( recordsFile ) ? JSON.parse( readDraftText( recordsFile ) ).records : [];
	const handoff = fs.existsSync( recordsFile ) ? JSON.parse( readDraftText( recordsFile ) ) : {};
	// Each surface runs its own draft as Root, so each has its own index (a one-file-per-page handoff).
	const indexes = new Map();
	const indexOf = ( surface ) => {
		indexes.has( surface.name ) || indexes.set( surface.name, recordIndexFor( handoff, records, surface.draftIndex ) );
		return indexes.get( surface.name );
	};
	const calCache = path.join( HERE, 'cache' );
	const calibrations = new Map();
	const calFor = Object.assign( ( block ) => {
		calibrations.has( block ) || calibrations.set( block, loadCalibration( calCache, block, client ) );
		return calibrations.get( block );
	}, { prepare: ( blocks ) => prepareLooks( blocks, client ) } );
	const props = familyProps( FAMILIES );
	const db = openDb();
	const links = draftLinksFor( { repo: REPO, client } );
	const snapshotFile = path.join( REPO, 'sites', client, 'theme-snapshot.json' );
	const snapshot = fs.existsSync( snapshotFile ) ? loadSnapshot( snapshotFile ) : null;
	const rawSnapshot = fs.existsSync( snapshotFile ) ? JSON.parse( fs.readFileSync( snapshotFile, 'utf8' ) ) : null;
	// A posts page renders through the `home` template, and a template copy Fills and builds its own tree (cart, checkout, product, shop,
	// order confirmation): those surfaces' blocks live in the saved template, so it is read and patched in place of a post
	// (lib/apply-template-surface.mjs). A template the site does not hold has no blocks to read: its surface is skipped with a row.
	const blocks = readBlocks( site, [ ...onSite.map( ( s ) => s.postId ).filter( Boolean ), ...templateReads( onSite ) ], tmp );
	const { placed: surfaces, missing: unplaced } = placeSurfaces( { surfaces: onSite, blocks } );
	unplaced.forEach( ( m ) => console.log( `${ m.surface }: ${ m.why }` ) );
	skipped.push( ...unplaced );
	// Every block saved on the surfaces this run works on has this site's default paint, or is named in --allow-missing-paint
	// (printed), or the run stops here, before any read or write (lib/paint-gate.mjs).
	assertPaints( { blocks: surfaces.flatMap( ( s ) => Object.values( blocks[ s.postId ]?.blocks ?? {} ).map( ( b ) => b?.block ) ).filter( Boolean ), calFor, client, what: `apply ${ client }`, allow: allowMissingPaintArg( process.argv ) } );
	const clientData = { ...loadClientData( REPO, client ), draftSource: loadDraftSource( REPO, client ), panelGap: loadPanelGap( REPO, client ) };
	// The fact record's template: the settings behaviours read their element from it (lib/motion-behaviour-settings.mjs). facts.json
	// is gitignored, so without it the committed cut build/intake/effect-template.json is read (lib/intake-review.mjs::factTemplate);
	// with neither the run says so once before it decides anything (lib/apply-motion-behaviours.mjs::templateNotice).
	const template = factTemplate( factsFile( REPO, client ) );
	const missing = templateNotice( template );
	missing && console.log( `${ client }: ${ missing }` );
	const skeleton = loadSkeleton( REPO, client );
	// A filtered post grid's chip order needs the site's own term IDs (lib/apply-chrome-chips.mjs).
	clientData.chipRows = loadChipRows( REPO, client );
	clientData.terms = readChipTerms( { site, surfaces, blocks, chipRows: clientData.chipRows, run: siteWp } );
	const tools = motionTools( db, rawSnapshot );
	const record = fillRecords( path.join( REPO, 'sites', client, 'build' ) );
	const lateRule = ( op ) => {
		const here = blocks[ op.postId ]?.blocks?.[ op.ref ];
		return lateWrites( { op, saved: here?.attrs, record, paints: ( attr ) => paintsInState( { db, block: here.block, attributes: here.attrs, attr, calFor, rawSnapshot } ) } );
	};
	for ( const surface of surfaces ) {
		const recordsIndex = indexOf( surface );
		const saved = blocks[ surface.postId ]?.blocks ?? {};
		const joined = withSkeleton( surface, saved, skeleton, drawnRows( template, handoff, surface ) );
		surface.pairs = joined.pairs.map( ( t ) => {
			const part = t.slot ? slotLive( db, calFor, saved[ t.ref ]?.block, t ) : undefined;
			const aux = families.flatMap( ( f ) => f.aux?.( { target: t, block: saved[ t.ref ]?.block, recordsIndex, clientData } ) ?? [] );
			const opensPanel = ! t.slot && tools.mdb.opensOf( saved[ t.ref ]?.block ?? '' ).includes( 'panel' );
			const reach = opensPanel ? { reach: [ ...new Set( [ ...( t.reach ?? [] ), ...panelIds( skeleton, surface.name ) ] ) ] } : {};
			return { ...t, ...reach, ...( undefined === part ? {} : { live: part } ), ...( aux.length ? { aux } : {} ) };
		} );
		surface.pairs.push( ...partTargets( { families, origin: surface.origin, saved, pairs: surface.pairs } ) );
		// Bare decorative layers the skeleton found and the post lacks (lib/apply-family-layers.mjs).
		if ( families.some( ( f ) => f.layers ) ) {
			const layered = layerTargets( { repo: REPO, client, surface: surface.name, pairs: surface.pairs, saved, decisions: JSON.parse( fs.readFileSync( DECISIONS_FILE, 'utf8' ) ) } );
			surface.pairs.push( ...layered.targets );
		}
		joined.notes.forEach( ( n ) => console.log( `${ surface.name }: skeleton node ${ n.id } (${ n.block }) unpaired: ${ n.why }` ) );
		surface.pairs.filter( ( t ) => t.via?.startsWith( 'skeleton' ) ).forEach( ( t ) => console.log( `${ surface.name }: skeleton ${ t.key } <- ${ t.tpl } (nearest ${ t.nearest_tpl })` ) );
		Object.entries( joined.aliases ).forEach( ( [ id, ref ] ) => console.log( `${ surface.name }: skeleton wrapper ${ id } resolves to ${ ref }` ) );
	}
	// A rolled-back write is remembered with the stamp of what could have changed its outcome: the site's entrance tokens and the motion
	// render sources (lib/apply-run-files.mjs::undoneOf).
	const stamp = renderStamp( { repo: REPO, rawSnapshot } );
	const undone = undoneOf( outDir, stamp );
	const opKey = opKeyOn( blocks, rawSnapshot );
	const unjudged = write ? pendingProblem( outDir ) : '';
	if ( unjudged ) {
		throw new Error( unjudged );
	}
	// Every planned target is held against the origin once more, with the skeleton's and the layers' targets joined in, before a browser
	// opens or anything is read.
	const offOrigin = surfaces.flatMap( ( surface ) => targetsOffOrigin( surface ).map( ( line ) => `${ surface.name }: ${ line }` ) );
	if ( offOrigin.length ) {
		throw new Error( `a target is not the origin's element, nothing planned:\n${ offOrigin.join( '\n' ) }` );
	}
	const browser = await chromium.launch();
	const allRows = skipped.map( ( s ) => ( { surface: s.surface, family: '*', status: 'unpaired', why: s.why } ) );
	const allOps = [];
	let gate = { judged: [], unresolved: 0, unjudged: 0, confirmed: 0 };
	try {
		const gates = new Map();
		const readAndDecide = async ( surface ) => {
			const recordsIndex = indexOf( surface );
			const extras = extrasOf( { surface, saved: blocks[ surface.postId ]?.blocks, recordsIndex, db } );
			// The width each part's state reads are taken at, kept for the re-read after a write.
			const at = widthGate( widths, pairKeys( surface.pairs ) );
			gates.set( surface.name, at );
			const [ drafts, lives ] = await bothSides(
				() => draftReads( { browser, surface, widths, props, extras, cache: tmp, fresh: has( '--fresh' ), gate: at } ),
				() => liveReads( { browser, surface, widths, props, extras, gate: at } )
			);
			const saved = blocks[ surface.postId ]?.blocks ?? {};
			const badge = surface.pairs.find( ( t ) => 'open-status' === saved[ t.ref ]?.attrs?.displayType );
			const closed = await closedReads( { browser, surface, props, wanted: families.some( ( f ) => f.closedClock?.( { saved } ) ), width: partWidth( partReads( drafts, badge?.key ?? badge?.ref ) ) } );
			const { rows, ops: decided } = decideSurface( { surface, drafts, lives, blocks, families, ledger, db, records, recordsIndex, calFor, clientData, closed, skeleton, snapshot, links, rawSnapshot, template } );
			// Position matching (lib/apply-position.mjs): draft elements no pair reaches, matched to live blocks by where they sit,
			// then read and decided like any pair. --no-position leaves it out.
			const readFacts = async ( side, items, width ) => ( await readSurface( { browser, surface: { ...surface, pairs: items }, side, width, props } ) ).facts;
			const added = has( '--no-position' ) ? [] : await positionTargets( { surface, saved, recordsIndex, readFacts } );
			added.forEach( ( t ) => console.log( `${ surface.name }: position ${ t.tpl } -> ${ t.ref } (overlap ${ t.overlap }, inside ${ t.nearest_tpl })` ) );
			if ( added.length ) {
				const second = { ...surface, pairs: added, coverage: false };
				const addedAt = widthGate( widths, pairKeys( added ) );
				const [ d2, l2 ] = await bothSides(
					() => draftReads( { browser, surface: second, widths, props, extras: extrasOf( { surface: second, saved, recordsIndex, db } ), cache: tmp, fresh: has( '--fresh' ), gate: addedAt } ),
					() => liveReads( { browser, surface: second, widths, props, extras: extrasOf( { surface: second, saved, recordsIndex, db } ), gate: addedAt } )
				);
				const again = decideSurface( { surface: second, drafts: d2, lives: l2, blocks, families, ledger, db, records, recordsIndex, calFor, clientData, closed, skeleton, snapshot, links, rawSnapshot, template } );
				rows.push( ...again.rows );
				decided.push( ...again.ops );
			}
			// A read that cannot see a saved value (a grid on an inner element) proposes what is already saved: that is no change.
			// A write the re-read rolled back stays out until --retry and keeps its no-effect row, so a run settles on zero ops.
			const ops = decided.filter( ( op ) => {
				const row = rows.find( ( r ) => r.ref === ( op.ref ?? r.ref ) && r.family === op.family && r.prop === op.prop && 'written' === r.status );
				// A write over a saved value reads why it was saved, and takes nothing away unread (lib/apply-late-write.mjs).
				const late = lateRule( op );
				if ( late.refused.length ) {
					op.writes = late.writes;
					if ( row ) {
						row.why = `refused: ${ late.refused.map( ( r ) => r.why ).join( '; ' ) }${ late.writes.length ? ` (the op's other writes stand: ${ row.why })` : '' }`;
						row.status = late.writes.length ? row.status : 'differs';
					}
					if ( ! late.writes.length ) {
						return false;
					}
				}
				let changes = changesPost( op, blocks );
				if ( ! changes && row ) {
					row.status = 'equal';
					row.why = 'already saved';
				}
				// One painted edge, one writer (lib/line-writers.mjs): a write that would paint a line a second time stays out.
				const here = blocks[ op.postId ]?.blocks?.[ op.ref ];
				const twice = changes && here ? secondWriter( { db, block: here.block, attributes: here.attrs, writes: op.writes } ) : null;
				if ( twice && row ) {
					row.status = 'differs';
					row.why = `refused: ${ twice }`;
				}
				changes = changes && ! twice;
				const rolledBack = changes && ! has( '--retry' ) && Object.hasOwn( undone, opKey( op ) );
				if ( rolledBack && row ) {
					row.status = 'no-effect';
					row.why = `rolled back by an earlier run: ${ row.why }`;
				}
				return changes && ! rolledBack;
			} );
			allRows.push( ...rows );
			allOps.push( ...ops );
			fs.writeFileSync( path.join( outDir, `${ surface.name }.plan.json` ), JSON.stringify( { rows, ops }, null, 1 ) );
			console.log( `${ surface.name }: ${ ops.length } ops, ${ rows.length } rows` );
		};
		// The browser closes with the last read: a run can wait minutes for its place to write, and the re-read opens its own.
		try {
			await pool( surfaces, Number( flag( '--jobs', workerCeiling() ) ), readAndDecide );
		} finally {
			await browser.close();
		}

		const patches = [ ...patchesFor( allOps, blocks ) ];
		if ( ! write ) {
			patches.forEach( ( [ postId, list ] ) => patch( site, postId, list, tmp, true ) );
		} else if ( ! allOps.length ) {
			recordChecks( { outDir, stamp } );
		} else {
			const judged = await writeAndCheck( {
				site, label: `apply-${ surfaces.map( ( s ) => s.name ).join( ',' ) }`, outDir, stamp, ops: allOps, patches, blocks, judge, keyOf: opKey,
				patch: ( postId, list, dry ) => patch( site, postId, list, tmp, dry ),
				reread: async () => {
					const reader = await chromium.launch();
					const reads = {};
					try {
						await pool( surfaces.filter( ( s ) => allOps.some( ( o ) => o.surface === s.name ) ), Number( flag( '--jobs', workerCeiling() ) ), async ( surface ) => {
							reads[ surface.name ] = await liveReads( { browser: reader, surface, widths, props, extras: { ...extrasOf( { surface, saved: blocks[ surface.postId ]?.blocks, recordsIndex: indexOf( surface ), db } ), parts: partsOf( allOps.filter( ( o ) => o.surface === surface.name ) ) }, gate: gates.get( surface.name ) } );
						} );
					} finally {
						await reader.close();
					}
					return reads;
				},
			} );
			const rowOf = ( op ) => allRows.find( ( r ) => r.ref === op.ref && r.family === op.family && r.prop === op.prop && 'written' === r.status );
			for ( const { op } of judged.filter( ( j ) => j.unchecked ) ) {
				rowOf( op ) && ( rowOf( op ).status = 'unchecked' );
			}
			for ( const { op, drop } of judged.filter( ( j ) => j.drop?.length ) ) {
				console.log( `not kept, no part read: ${ op.ref } ${ op.family } ${ op.prop }: ${ drop.join( ', ' ) }` );
			}
			for ( const { op, results } of judged.filter( ( j ) => ! j.ok ) ) {
				rowOf( op ) && ( rowOf( op ).status = 'no-effect' );
				console.log( `no effect: ${ op.ref } ${ op.family } ${ op.prop }: ${ JSON.stringify( results.filter( ( r ) => ! r.ok ).map( ( r ) => [ r.width, r.prop, r.got, r.want ] ) ) }` );
			}
		}
		// Last, on the page as every write above left it: the spaces inside each block (lib/apply-space.mjs).
		if ( ! has( '--no-space' ) && ( ! wanted || wanted.includes( 'space' ) ) ) {
			const fresh = write ? readBlocks( site, [ ...onSite.map( ( s ) => s.postId ).filter( Boolean ), ...templateReads( onSite ) ], tmp ) : blocks;
			write && placeSurfaces( { surfaces: onSite, blocks: fresh } );
			const spaced = await spaceStep( {
				surfaces, blocks: fresh, launch: () => chromium.launch(), db, ledger, links, write, site, outDir, stamp, undone: has( '--retry' ) ? {} : undone,
				save: { writeAndCheck, patchesFor, patch: ( postId, list, dry ) => patch( site, postId, list, tmp, dry ), keyOf: opKeyOn( fresh, rawSnapshot ) },
			} );
			allRows.push( ...spaced.rows );
		}
		// Before the DB closes: what the block's own settings say about every no-setting row (lib/apply-gate.mjs).
		gate = gateRows( allRows, gateSettingsOf( db ) );
	} finally {
		db.close?.();
	}
	// The site options the draft states (the reading progress bar's gradient, colour and height) go with a whole run.
	const options = () => applyOptions( { repo: REPO, client, site, origin: draftOrigin, write } );
	const optionRows = only || wanted || has( '--no-options' ) ? [] : await ( write ? withBuildTurn( { site, label: 'apply-options' }, options ) : options() );
	const text = `# Applier ${ write ? 'write' : 'dry run' }: ${ client }\n\n${ summaryTable( allRows ) }\n${ optionRows.map( ( o ) => `option ${ o.status } ${ o.name }` ).join( '\n' ) }\n`;
	fs.writeFileSync( path.join( outDir, 'summary.md' ), text );
	console.log( text );
	fs.writeFileSync( path.join( outDir, 'no-setting-review.json' ), JSON.stringify( gate.judged, null, 1 ) );
	console.log( `no-setting rows: ${ gate.confirmed } confirmed, ${ gate.unjudged } unjudged, ${ gate.unresolved } unresolved (no-setting-review.json)` );
	// A look the clone cannot place is listed, never a failed run (Bean 2026-11-20): the rows are in no-setting-review.json and the
	// run report, and the verify and walk that follow judge the page.
	if ( gate.unresolved ) {
		console.log( `${ gate.unresolved } no-setting row(s) name something the block has a setting for, and are listed, not failed: see no-setting-review.json` );
		gate.judged.filter( ( r ) => 'unresolved' === r.verdict ).forEach( ( r ) => console.log( `unresolved: ${ [ r.surface, r.block, r.prop ].filter( Boolean ).join( ' ' ) }: ${ String( r.why ?? '' ).replace( /\s+/g, ' ' ) }` ) );
	}
}

if ( process.argv[ 1 ] && path.resolve( process.argv[ 1 ] ) === fileURLToPath( import.meta.url ) ) {
	await main();
}
