// Solve on the unsaved drawing (Spec 48 route-accuracy R6), the page side; the pure parts are lib/drawing.mjs. A local site
// with the drawing add-on (scripts/local-wp/mu-plugins/sgs-unsaved-drawing.php) draws one request with trial settings and
// saves nothing, so: each setting of a write round is tried alone against the draft with the trial's judge (lib/trial.mjs::
// judgeTrial; a drawing that differs only in CSS is swapped onto the open page), those kept are judged together, and a guard suspect is undone alone on a drawing the walker reads. Solve
// still ends each round with a real save and a real walk, and leaves the drawing for the trial and guard of a saved site
// when the saved page is not the page drawn.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { settleReveals, settleAfter } from '../../parity/lib/devtools.mjs';
import { judgeTrial, agreedVerdict, anchorTops, turnTrial } from './trial.mjs';
import { isPhoneWidth, viewportOf } from './trial-run.mjs';
import { measureInPage, scopeInPage, anchorInPage, restyleInPage, restyleUndoInPage, rulesPrintInPage } from './trial-page.mjs';
import { drawingHeaders, carryDrawing, postOf, drawable, treeWrites, drawnLines, noiseOf, linesDiffer, stylePatch } from './drawing.mjs';
import { guardRound } from './guard.mjs';
import { regressedRows } from './solve-rows.mjs';
import { refAncestors, nodeByRef, refOf } from './tree.mjs';

const BLOCKS_DIR = path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../../plugins/sgs-blocks/src/blocks' );
const hasRender = ( slug ) => fs.existsSync( path.join( BLOCKS_DIR, slug, 'render.php' ) );
const RESOLVE = resolveFinder.toString();
// Pages drawn side by side.
const AT_ONCE = Number( process.env.SGS_DRAWINGS || 4 );
// A pair that reads this far apart on two loads of one unchanged page moves by itself and is not judged.
const STILL_PX = 0.5;
const STILL = '*,*::before,*::after{transition:none!important;animation:none!important}';
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])$/;

export const holds = ( html, ref ) => new RegExp( `(?<![\\w-])${ ref }(?![\\w-])` ).test( html );

export const settingName = ( x ) => `${ x.ref }|${ x.attr }`;

export async function atOnce( items, limit, run ) {
	const out = new Array( items.length );
	let next = 0;
	await Promise.all( Array.from( { length: Math.min( limit, items.length ) }, async () => {
		while ( next < items.length ) {
			const i = next++;
			out[ i ] = await run( items[ i ], i );
		}
	} ) );
	return out;
}

const moved = ( a, b ) => ! a?.box || ! b?.box || [ 'x', 'y', 'w', 'h' ].some( ( k ) => Math.abs( a.box[ k ] - b.box[ k ] ) > STILL_PX );
const minX = ( pairs, names ) => Math.min( ...names.map( ( n ) => pairs[ n ]?.box?.x ).filter( ( x ) => null != x ) );
const pickOf = ( all, names ) => Object.fromEntries( names.filter( ( n ) => all[ n ] ).map( ( n ) => [ n, all[ n ] ] ) );
const slim = ( p ) => ( p?.box ? { x: Math.round( p.box.x * 10 ) / 10, w: Math.round( p.box.w * 10 ) / 10, h: Math.round( p.box.h * 10 ) / 10 } : null );

// The page as the site serves it with the writes drawn (no writes: the saved page itself). Null when the site did not
// draw it, which a site without the add-on never does.
export async function drawnPage( url, writes ) {
	// One connection per page: a synchronous build blocks the timers that would drop a kept one the server has closed.
	const res = await fetch( url.replace( '{cb}', `${ Date.now() }${ Math.random().toString( 36 ).slice( 2, 6 ) }` ), { headers: { ...drawingHeaders( writes ), connection: 'close' }, signal: AbortSignal.timeout( 90000 ) } );
	const applied = res.headers.get( 'x-sgs-drawing' );
	const html = await res.text();
	return 200 === res.status && null !== applied ? { html, lines: drawnLines( html ), applied: Number( applied ), missed: ( res.headers.get( 'x-sgs-drawing-missed' ) || '' ).split( ' ' ).filter( Boolean ) } : null;
}

// The settings that each passed alone, judged together. judge( list ) is the verdict of the drawing of `list` loaded as a
// page. When the set fails, each member not yet seen on a loaded page is first judged so alone (a CSS swap can pass what a
// loaded page moves: a script sizes boxes at load) and dropped if it fails. A set that still fails drops nothing: each
// member passed alone, a set is measured from another block's top than its members are, and the real save and the guard,
// which read the whole page, decide. Writes each verdict into resultOf.
export async function judgeTogether( cands, resultOf, judge, log ) {
	const of = ( c ) => resultOf.get( settingName( c ) );
	const kept = () => cands.filter( ( c ) => [ 'keep', 'no-box-change' ].includes( of( c ).verdict ) );
	if ( kept().length < 2 ) {
		return;
	}
	let set = await judge( kept() );
	if ( 'reject' !== set.verdict ) {
		return;
	}
	const unseen = kept().filter( ( c ) => 'loaded' !== of( c ).seen );
	const alone = await atOnce( unseen, AT_ONCE, ( c ) => judge( [ c ] ) );
	alone.forEach( ( v, i ) => {
		Object.assign( of( unseen[ i ] ), v );
		'reject' === v.verdict && log( `  drawing ${ unseen[ i ].ref } ${ unseen[ i ].attr }: reject (on its loaded page)` );
	} );
	if ( alone.some( ( v ) => 'reject' === v.verdict ) && kept().length > 1 ) {
		set = await judge( kept() );
	}
	if ( 'reject' !== set.verdict || kept().length < 2 ) {
		return;
	}
	const where = [ ...new Set( ( set.worse || [] ).map( ( x ) => `${ x.pair } at ${ x.width }px` ) ) ].slice( 0, 6 ).join( ', ' );
	const why = `passes alone; the ${ kept().length } settings kept move the page away drawn together${ where ? ` (${ where })` : '' }: left to the real save and the guard`;
	kept().forEach( ( c ) => Object.assign( of( c ), { why } ) );
	log( `  drawing: the ${ kept().length } settings kept fail together${ where ? ` (${ where })` : '' }; none is dropped for it, the real save and the guard decide` );
}

// Opens the drawing for a surface, or says why it cannot be used: { off } | the drawing. walkerCfg is the walker config
// retargeted to the built site, target the surface's build target. A site that is not on this computer is never asked.
export async function openDrawing( { walkerCfg, target, log = console.log } ) {
	const url = walkerCfg?.live?.url;
	if ( ! url || ! LOCAL_HOST.test( new URL( url ).hostname ) ) {
		return { off: 'the site is not on this computer' };
	}
	if ( ! await drawnPage( url, [] ).catch( () => null ) ) {
		return { off: 'the site does not draw unsaved settings (the drawing add-on is not installed: scripts/local-wp/sync-build.sh)' };
	}
	const post = postOf( target );
	const finders = Object.fromEntries( walkerCfg.pairs.filter( ( p ) => p?.name && p.live && 'function' !== typeof p.live ).map( ( p ) => [ p.name, p.live ] ) );
	const { chromium, devices } = await import( 'playwright' );
	const browser = await chromium.launch( { headless: ! process.env.SGS_HEADED, args: [ '--hide-scrollbars' ] } );
	const ctxs = { desktop: await browser.newContext( { viewport: viewportOf( 1440 ) } ), phone: await browser.newContext( { ...devices[ 'iPhone 13' ], viewport: viewportOf( 375 ) } ) };
	const kindOf = ( w ) => ( isPhoneWidth( walkerCfg, w ) ? 'phone' : 'desktop' );

	const load = async ( kind, writes ) => {
		const page = await ctxs[ kind ].newPage();
		await carryDrawing( page, url, drawingHeaders( writes ) );
		const res = await page.goto( url.replace( '{cb}', `${ Date.now() }` ), { waitUntil: 'networkidle', timeout: 90000 } );
		if ( ! res?.headers()[ 'x-sgs-drawing' ] ) {
			await page.close();
			throw new Error( 'the page was not drawn' );
		}
		await settleReveals( page );
		await page.addStyleTag( { content: STILL } );
		return page;
	};
	const resize = async ( page, w ) => {
		await page.setViewportSize( viewportOf( w ) );
		await settleAfter( page, 150 );
	};
	// One page per device profile, each holding the drawing of the writes; the profiles load side by side.
	const loadAll = async ( writes, widths ) => Object.fromEntries( await Promise.all( [ ...new Set( widths.map( kindOf ) ) ].map( async ( kind ) => [ kind, await load( kind, writes ) ] ) ) );
	// Runs `at( page, width )` at every width, then closes the pages.
	const read = async ( pages, widths, at ) => {
		const out = {};
		await Promise.all( Object.entries( pages ).map( async ( [ kind, page ] ) => {
			for ( const w of widths.filter( ( x ) => kindOf( x ) === kind ) ) {
				await resize( page, w );
				out[ w ] = await at( page, w );
			}
		} ) );
		return out;
	};
	const closeAll = ( pages ) => Promise.all( Object.values( pages || {} ).map( ( p ) => p.close().catch( () => {} ) ) );
	const writesOf = ( cands ) => cands.map( ( c ) => ( { post, ref: c.ref, attr: c.attr, value: c.after ?? null } ) );

	// The saved page drawn with nothing changed, loaded twice: each setting's reach and anchor, the pairs that move by
	// themselves, and the lines that differ between two requests. The first load's pages stay open for CSS trials.
	async function basePage( cands, widths ) {
		const [ a, b ] = await Promise.all( [ drawnPage( url, [] ), drawnPage( url, [] ) ] );
		const measure = async ( page ) => ( {
			all: await page.evaluate( measureInPage, [ RESOLVE, finders, 'body' ] ),
			of: Object.fromEntries( await Promise.all( cands.map( async ( c ) => [ settingName( c ), { scope: await page.evaluate( scopeInPage, [ RESOLVE, finders, `.${ c.ref }` ] ), anchor: await page.evaluate( anchorInPage, [ RESOLVE, finders, `.${ c.ref }` ] ) } ] ) ) ),
		} );
		const [ pages, spare ] = await Promise.all( [ loadAll( [], widths ), loadAll( [], widths ) ] );
		const [ one, two ] = await Promise.all( [ read( pages, widths, measure ), read( spare, widths, measure ) ] );
		await closeAll( spare );
		const moving = Object.fromEntries( widths.map( ( w ) => [ w, Object.keys( { ...one[ w ].all.pairs, ...two[ w ].all.pairs } ).filter( ( n ) => moved( one[ w ].all.pairs[ n ], two[ w ].all.pairs[ n ] ) ) ] ) );
		return { lines: a.lines, html: a.html, noise: noiseOf( a.lines, b.lines ), at: one, moving, pages };
	}

	const scopeOf = ( cands, base, w ) => [ ...new Set( cands.flatMap( ( c ) => base.at[ w ].of[ settingName( c ) ].scope ) ) ].filter( ( n ) => ! base.moving[ w ].includes( n ) );
	// One anchor for a set: that of the member reaching the most pairs (the others sit inside what it can move).
	const anchorOf = ( cands, base, w ) => [ ...cands ].sort( ( x, y ) => base.at[ w ].of[ settingName( y ) ].scope.length - base.at[ w ].of[ settingName( x ) ].scope.length ).map( ( c ) => base.at[ w ].of[ settingName( c ) ].anchor )[ 0 ];
	const pickAt = ( cands, base, w ) => {
		const anchor = anchorOf( cands, base, w );
		return pickOf( finders, [ ...scopeOf( cands, base, w ), ...( anchor ? [ anchor ] : [] ) ] );
	};

	// The judge's verdict from each width's measured pairs before and after.
	function verdictOf( cands, base, draft, widths, before, after ) {
		const side = { before: {}, after: {} };
		const blockX = {};
		for ( const w of widths ) {
			const scope = scopeOf( cands, base, w );
			side.before[ w ] = pickOf( before[ w ], scope );
			side.after[ w ] = pickOf( after[ w ], scope );
			const both = scope.filter( ( n ) => side.before[ w ][ n ] && draft[ w ]?.[ n ] );
			blockX[ w ] = { live: minX( side.before[ w ], both ), draft: minX( draft[ w ] || {}, both ) };
		}
		const anchors = Object.fromEntries( widths.map( ( w ) => [ w, anchorOf( cands, base, w ) ] ) );
		const v = judgeTrial( { before: side.before, after: side.after, draft, blockX, anchorY: anchorTops( { before, after, draft, anchors } ) } );
		const pairs = v.pairs.map( ( p ) => ( { ...p, boxBefore: slim( side.before[ p.width ][ p.pair ] ), boxAfter: slim( side.after[ p.width ][ p.pair ] ), boxDraft: slim( draft[ p.width ]?.[ p.pair ] ) } ) );
		return { verdict: v.verdict, delta: v.delta, sumTol: v.sumTol, worse: v.worse, pairs };
	}

	// The set judged on the drawing of it loaded as a page.
	async function loaded( cands, base, draft, widths ) {
		const pages = await loadAll( writesOf( cands ), widths );
		try {
			const after = await read( pages, widths, async ( page, w ) => ( await page.evaluate( measureInPage, [ RESOLVE, pickAt( cands, base, w ), 'body' ] ) ).pairs );
			return { ...verdictOf( cands, base, draft, widths, Object.fromEntries( widths.map( ( w ) => [ w, base.at[ w ].all.pairs ] ) ), after ), seen: 'loaded' };
		} finally {
			await closeAll( pages );
		}
	}
	// A reject is drawn a second time before it counts (lib/trial.mjs::agreedVerdict): one load can differ on its own (a late
	// picture, a moving strip), and a set reaches enough pairs for one of them always to.
	const again = async ( first, cands, base, draft, widths ) => agreedVerdict( first, await loaded( cands, base, draft, widths ) );
	const confirmed = async ( cands, base, draft, widths ) => {
		const v = await loaded( cands, base, draft, widths );
		return 'reject' === v.verdict ? again( v, cands, base, draft, widths ) : v;
	};

	// Settings whose drawing differs from the saved page only in CSS are tried on the open saved page: its <style> texts are
	// swapped for the drawing's, width by width (lib/trial.mjs::turnTrial proves the page came back). Returns a verdict per
	// member of `list` ( [ { cand, patch } ] ), or null where the page could not take the swap.
	async function restyled( list, base, draft, widths ) {
		const got = list.map( () => ( { before: {}, after: {}, ok: true } ) );
		for ( const w of widths ) {
			const page = base.pages[ kindOf( w ) ];
			await resize( page, w );
			for ( const [ i, { cand, patch } ] of list.entries() ) {
				if ( ! got[ i ].ok ) {
					continue;
				}
				let applied = false;
				const pick = pickAt( [ cand ], base, w );
				const t = await turnTrial( {
					read: () => page.evaluate( measureInPage, [ RESOLVE, pick, 'body' ] ), rules: () => page.evaluate( rulesPrintInPage ),
					apply: async () => ( applied = await page.evaluate( restyleInPage, patch ) ), undo: () => page.evaluate( restyleUndoInPage ), wait: () => settleAfter( page, 100 ),
				} );
				got[ i ].ok = applied && t.restored;
				got[ i ].before[ w ] = t.before.pairs;
				got[ i ].after[ w ] = t.after.pairs;
			}
		}
		return list.map( ( { cand }, i ) => ( got[ i ].ok ? { ...verdictOf( [ cand ], base, draft, widths, got[ i ].before, got[ i ].after ), seen: 'restyled' } : null ) );
	}

	// What a candidate's drawing shows before any page is loaded: a verdict, or the CSS to swap in ( { patch } ), or neither
	// (it changes markup).
	async function drawnAlone( cand, base ) {
		if ( ! drawable( cand.block, hasRender ) ) {
			return { verdict: 'needs-rebuild', why: 'the block prints from its saved HTML, which a drawing does not rewrite' };
		}
		const drawn = await drawnPage( url, writesOf( [ cand ] ) );
		if ( ! drawn || drawn.missed.length ) {
			return { verdict: 'needs-rebuild', why: drawn ? 'the saved post holds no block with this ref' : 'the page was not drawn' };
		}
		if ( ! linesDiffer( base.lines, drawn.lines, base.noise ).length && holds( base.html, cand.ref ) ) {
			return { verdict: 'no-change', why: 'the drawn page is the saved page: the setting changes no CSS and no markup' };
		}
		return { patch: stylePatch( base.html, drawn.html, base.noise ) };
	}

	return {
		url,
		post,
		// One write round: every candidate tried alone, then those kept judged together. Returns the trial's result records.
		async trial( cands, draft, widths ) {
			const measured = widths.filter( ( w ) => draft[ w ] );
			const t0 = Date.now();
			const base = await basePage( cands, measured );
			try {
				const first = await atOnce( cands, AT_ONCE, ( cand ) => drawnAlone( cand, base ).catch( ( e ) => ( { verdict: 'error', why: e.message } ) ) );
				const swaps = cands.map( ( cand, i ) => ( { cand, patch: first[ i ].patch, i } ) ).filter( ( x ) => x.patch );
				( await restyled( swaps, base, draft, measured ) ).forEach( ( v, k ) => ( first[ swaps[ k ].i ] = v || {} ) );
				// What no swap could judge is judged on its drawing loaded as a page, and so is every reject the swap found.
				const results = await atOnce( cands, AT_ONCE, async ( cand, i ) => {
					let r = first[ i ];
					if ( ! r.verdict || 'reject' === r.verdict ) {
						r = await ( r.verdict ? again( r, [ cand ], base, draft, measured ) : confirmed( [ cand ], base, draft, measured ) ).catch( ( e ) => ( { verdict: 'error', why: e.message } ) );
					}
					const { patch, ...verdict } = r;
					log( `  drawing ${ cand.ref } ${ cand.attr }: ${ verdict.verdict }${ verdict.why ? ` (${ verdict.why })` : '' }${ null != verdict.delta ? ` delta ${ verdict.delta }` : '' }` );
					return { ref: cand.ref, block: cand.block, attr: cand.attr, group: cand.group, how: 'drawing, alone', ...verdict };
				} );
				const resultOf = new Map( results.map( ( r ) => [ settingName( r ), r ] ) );
				await judgeTogether( cands, resultOf, ( list ) => confirmed( list, base, draft, measured ), log );
				log( `  drawing: ${ cands.length } settings in ${ Math.round( ( Date.now() - t0 ) / 1000 ) }s, ${ swaps.length } by CSS alone` );
				return results;
			} finally {
				await closeAll( base.pages );
			}
		},
		page: ( writes ) => drawnPage( url, writes ),
		// The saved page against the page drawn before the save: the lines that differ, noise between two requests left out.
		async savedDiffers( drawn ) {
			const [ a, b ] = await Promise.all( [ drawnPage( url, [] ), drawnPage( url, [] ) ] );
			return linesDiffer( drawn.lines, a.lines, noiseOf( a.lines, b.lines ) );
		},
		close: () => browser.close(),
	};
}

const rootsOf = ( bad, anc ) => {
	const refs = new Set( bad.map( ( r ) => r.ref ) );
	return [ ...refs ].filter( ( r ) => ! ( anc.get( r ) || [] ).some( ( a ) => refs.has( a ) ) );
};

const copyTrials = ( trials ) => new Map( [ ...trials ].map( ( [ k, v ] ) => [ k, { ...v, tried: new Set( v.tried ) } ] ) );

// The regression guard (lib/guard.mjs::guardRound) with every suspect tried alone on a drawing: each regressed subtree is
// judged on its own copy of the tree, holding one suspect undone at a time, and the walker reads that copy's drawing in
// the states the regression shows in. walkDrawn( writes, states, name ) → report; built is the saved tree. Culprits are
// undone in `tree` and nothing is left under trial. Returns the writes it reverted.
export async function guardOnDrawings( { base, report, tree, built, lastWrites, blocked, calFor, trials, drawing, walkDrawn, round, log = console.log } ) {
	const anc = refAncestors( tree );
	const bad = regressedRows( base, report );
	const under = ( ref, root ) => ref === root || ( anc.get( ref ) || [] ).includes( root );
	const groups = rootsOf( bad, anc ).map( async ( root, i ) => {
		const only = ( r ) => under( r.ref, root );
		const copy = structuredClone( tree );
		const writes = lastWrites.map( ( w ) => ( { ...w } ) );
		const mine = copyTrials( trials );
		const gaps = new Map( blocked );
		// The first state holds most written rows, which the guard reads to tell a setting that already landed.
		const states = [ ...new Set( [ report.runs[ 0 ].state, ...bad.filter( only ).map( ( r ) => r.state ) ] ) ];
		let seen = report;
		for ( let turn = 1; ; turn++ ) {
			if ( ! guardRound( base, seen, copy, writes, gaps, calFor, mine, { only } ).length || ! [ ...mine.values() ].some( ( t ) => t.setting ) ) {
				break;
			}
			seen = await walkDrawn( treeWrites( built, copy, drawing.post, refOf ), states, `r${ round }-${ i }-${ turn }` );
		}
		return { writes, mine };
	} );
	const done = await Promise.all( groups );
	const changed = new Set();
	for ( const { writes, mine } of done ) {
		writes.forEach( ( w, i ) => {
			const real = lastWrites[ i ];
			if ( ! w.reverted || real.reverted ) {
				return;
			}
			const how = String( w.revertReason ).includes( 'calibration names it' ) ? w.revertReason : `${ w.revertReason.replace( /\(proven:[^)]*\)$/, '' ) }(proven on a drawing: undone alone, the regression cleared)`;
			Object.assign( real, { reverted: true, trial: false, revertReason: how } );
			blocked.set( real.group, { gap: 'breaks-layout', detail: `${ real.block } ${ real.attr } holds the draft value but writing it breaks the layout: ${ how }` } );
			changed.add( real );
		} );
		for ( const [ ref, t ] of mine ) {
			const have = trials.get( ref ) || { tried: new Set() };
			t.tried.forEach( ( x ) => have.tried.add( x ) );
			trials.set( ref, { ...have, setting: null } );
		}
	}
	// A reverted setting goes back to the value before its first write of the round.
	for ( const name of new Set( [ ...changed ].map( settingName ) ) ) {
		const first = lastWrites.find( ( w ) => settingName( w ) === name );
		const node = nodeByRef( tree, first.ref );
		null === first.before || undefined === first.before ? delete node.attributes[ first.attr ] : ( node.attributes[ first.attr ] = structuredClone( first.before ) );
	}
	changed.size && log( `guard on drawings: ${ new Set( [ ...changed ].map( settingName ) ).size } setting(s) proven wrong alone, undone without a save` );
	return [ ...changed ];
}

// Solve's use of the drawing over one run: the trial and guard of each round, and the check of every save against the
// drawing of the same tree. `open` returns openDrawing's answer; it is asked once, after the first build. trial() and
// guard() return null where the drawing is off, and Solve then uses its trial and guard of a saved site.
export function drawingSession( { enabled, open, tree, blocked, walkDrawn, log = console.log } ) {
	let drawing = null;
	let off = enabled ? null : '--no-drawing';
	let built = null;
	let compared = 0;
	const dropped = new Set();
	const freed = new Set();
	const stop = async ( why ) => {
		off = why;
		log( `unsaved drawing off: ${ why }` );
		// What the drawing kept from being saved is put to the saved-site trial and guard again.
		dropped.forEach( ( g ) => blocked.delete( g ) && freed.add( g ) );
		dropped.clear();
		await drawing?.close();
		drawing = null;
	};
	const ready = async () => {
		if ( ! off && ! drawing ) {
			const d = await open();
			d.off ? await stop( d.off ) : ( drawing = d );
		}
		return drawing;
	};
	return {
		async trial( cands, draft, widths ) {
			if ( ! await ready() ) {
				return null;
			}
			try {
				return await drawing.trial( cands, draft, widths );
			} catch ( e ) {
				await stop( `a trial on the drawing failed (${ String( e.message || e ).slice( 0, 200 ) })` );
				return null;
			}
		},
		// The writes a trial left out, by group.
		left: ( writes ) => drawing && writes.forEach( ( w ) => dropped.add( w.group ) ),
		async guard( args ) {
			if ( ! built || ! await ready() ) {
				return null;
			}
			return guardOnDrawings( { ...args, tree, built, blocked, drawing, walkDrawn } );
		},
		// One real save, checked: the tree is drawn before it is saved, and the saved page must be that page.
		async build( save ) {
			const writes = drawing && built ? treeWrites( built, tree, drawing.post, refOf ) : [];
			const rewritable = writes.every( ( w ) => drawable( nodeByRef( tree, w.ref )?.name, hasRender ) );
			const drawn = writes.length && rewritable ? await drawing.page( writes ).catch( () => null ) : null;
			const res = await save();
			if ( ! res.ok ) {
				return res;
			}
			built = structuredClone( tree );
			if ( drawn ) {
				const differ = await drawing.savedDiffers( drawn ).catch( ( e ) => [ `not read: ${ e.message }` ] );
				compared++;
				if ( differ.length ) {
					await stop( `the saved page differed from its drawing in ${ differ.length } line(s), e.g. "${ differ[ 0 ].slice( 0, 160 ) }"; this surface used the trial and guard of a saved site from there on` );
				}
			}
			return res;
		},
		// A gap the drawing left that a later write of the saved-site path closed.
		settleGaps( gaps, writes ) {
			freed.forEach( ( g ) => ! blocked.has( g ) && writes.some( ( w ) => w.group === g ) && delete gaps[ g ] );
		},
		note: () => off ? ( '--no-drawing' === off ? 'not used (--no-drawing)' : `off: ${ off }` ) : ( drawing ? `used; ${ compared } save(s) drew the same page as their drawing` : 'not needed: nothing was tried' ),
		close: () => drawing?.close(),
	};
}
