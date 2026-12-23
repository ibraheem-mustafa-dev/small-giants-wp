// Full-check glue for draft-live-walk.mjs: samples motion after each action, collects each
// pair's painted ground, text inset and (for `inventory: true` roots) inventory, reads what a hover
// visibly does, and compares all of it. GAP-CHECKLIST.md section 11.
import { drawnFrames } from './devtools.mjs';
import { paintedExtras, inventory, timelineSample, hoverDetail } from './chrome.mjs';
import { PAINT_SRC } from './paint.mjs';
import { compareExtras, compareInventory, compareTimeline, hoverEffects, compareHover } from './chrome-compare.mjs';

const SAMPLES = [ 30, 120, 250, 450 ];

// Motion of the timeline roots (pairs with `timeline: true` or `inventory: true`) right after an
// action. Returns the samples and the time spent, so the action's settle wait can be shortened.
export async function sampleTimeline( page, pairs, side, RESOLVE ) {
	const roots = pairs.filter( ( p ) => p.timeline || p.inventory );
	if ( ! roots.length ) {
		return { samples: [], spent: 0 };
	}
	const finders = Object.fromEntries( roots.map( ( p ) => [ p.name, p[ side ] ] ) );
	const samples = [];
	let last = 0;
	for ( const t of SAMPLES ) {
		// A deliberate dwell: the motion is sampled at fixed times after the action, so the time itself is the measurement.
		await page.waitForTimeout( t - last );
		last = t;
		// A tap that navigates destroys the page mid-sample: the sample reads as nothing there.
		const data = await page.evaluate( timelineSample, [ finders, RESOLVE ] ).catch( () => Object.fromEntries( roots.map( ( p ) => [ p.name, null ] ) ) );
		samples.push( { t, data } );
	}
	return { samples, spent: last };
}

export async function collectChrome( page, side, pairs, snap, RESOLVE, timeline ) {
	for ( const p of pairs ) {
		if ( snap[ p.name ].missing ) {
			continue;
		}
		snap[ p.name ].extras = await page.evaluate( paintedExtras, [ p[ side ], RESOLVE, PAINT_SRC, pairs.filter( ( q ) => q !== p ).map( ( q ) => q[ side ] ).filter( Boolean ) ] );
		if ( p.inventory ) {
			snap[ p.name ].inventory = await page.evaluate( inventory, [ p[ side ], RESOLVE ] );
		}
		if ( p.timeline || p.inventory ) {
			snap[ p.name ].timeline = timeline;
		}
	}
}

// Hovers one pair the header-mode way: the rest state, the text 60 and 200ms in (a scramble), and
// the end state, reduced to the effects a visitor sees. `reach` re-runs the state's action when
// the pair is gone (a previous hover closed the panel it lives in); a pair still unreachable is
// reported, never skipped. `hoverAt: [fx, fy]` points at that fraction of the box instead of its
// centre (a label that follows the pointer only moves off-centre); a point clamped to the visible part keeps that point.
export async function hoverChrome( page, p, side, RESOLVE, centreOf, reach, wait, box ) {
	let at = await page.evaluate( centreOf, [ p[ side ], RESOLVE ] );
	if ( ! at && reach ) {
		await reach();
		at = await page.evaluate( centreOf, [ p[ side ], RESOLVE ] );
	}
	// `centreOf` here is collect.mjs::hoverPointOf: null for a missing element, { unreached: true } for one no pointer can reach.
	if ( ! at || at.unreached ) {
		return { unreached: true };
	}
	const rest = await page.evaluate( hoverDetail, [ p[ side ], RESOLVE ] );
	if ( p.hoverAt && box && ! at.clamped ) {
		at = { x: at.x + box.w * ( p.hoverAt[ 0 ] - 0.5 ), y: at.y + box.h * ( p.hoverAt[ 1 ] - 0.5 ) };
	}
	await page.mouse.move( at.x, at.y );
	const mids = [];
	for ( const ms of [ 60, 140 ] ) {
		// A deliberate dwell: the hover is sampled mid-transition at 60 and 140 ms, so the time itself is the measurement.
		await page.waitForTimeout( ms );
		mids.push( await page.evaluate( hoverDetail, [ p[ side ], RESOLVE ] ) );
	}
	// A deliberate dwell: the end look is read after the rule's own transition time.
	await page.waitForTimeout( Math.max( 0, wait - 200 ) );
	// A transition advances only as frames are drawn.
	await drawnFrames( page );
	const end = await page.evaluate( hoverDetail, [ p[ side ], RESOLVE ] );
	return { at, fx: [ ...hoverEffects( rest, end, mids ) ] };
}

// Full-check differences for one pair. The painted ground replaces the element's raw background-color,
// which misreads a ground painted by a ::before or a child; a pseudo layer's own background row stays (its setting).
export function compareChrome( p, d, l, tol, diffs ) {
	const kept = diffs.filter( ( x ) => x.pseudo || ! ( [ 'style', 'hover' ].includes( x.kind ) && 'background-color' === x.key ) );
	if ( d.missing || l.missing ) {
		return kept;
	}
	const out = [ ...kept, ...compareExtras( d.extras, l.extras, tol, false !== p.text, ! [ p.draft, p.live ].some( ( f ) => f?.textRun || f?.group ) ), ...compareInventory( d.inventory, l.inventory, p.inventoryIgnore ) ];
	if ( d.timeline && l.timeline ) {
		out.push( ...compareTimeline( p.name, d.timeline, l.timeline ) );
	}
	if ( p.hover ) {
		if ( d.hoverChrome?.unreached !== l.hoverChrome?.unreached ) {
			out.push( { kind: 'hover', key: 'reached', draft: d.hoverChrome?.unreached ? 'unreached' : 'hovered', live: l.hoverChrome?.unreached ? 'unreached' : 'hovered' } );
		} else if ( d.hoverChrome?.unreached ) {
			out.push( { kind: 'hover', key: 'reached', draft: 'unreached', live: 'unreached' } );
		}
		out.push( ...compareHover( d.hoverChrome?.fx, l.hoverChrome?.fx ) );
	}
	return out;
}
