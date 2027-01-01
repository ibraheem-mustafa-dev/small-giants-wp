// The one time every page of a clone is read at. A draft and a built page mark things from the clock (today's row in a list of
// opening hours, whether the shop is open now), and a clone's stages run hours or days apart, so each page a stage opens, on either side, is
// told the same moment: otherwise one stage takes a part for today's that the next finds ordinary. A reader that needs another moment
// (apply-read.mjs's closed clock) or a clock it can stop (the intake's harness, which starts at this same moment) sets its own before the page loads, and it is kept.

// A Monday at 10:00 UTC, inside every UK opening-hours window.
export const OPEN_CLOCK = Date.UTC( 2026, 0, 5, 10, 0, 0 );

// In-page, self-contained, before any script of the page: its Date starts at `fixed` and runs on from there. The first clock stays.
export function fixClock( { fixed } ) {
	if ( window.__sgsClock || window.__pwClock ) {
		return;
	}
	window.__sgsClock = fixed;
	const RealDate = Date;
	const now = () => fixed + performance.now();
	// A proxy, so `Date()` without `new` (the time as words) and a date's own `constructor` answer with this clock too.
	const Told = new Proxy( RealDate, {
		construct: ( T, a, N ) => Reflect.construct( T, a.length ? a : [ fixed ], N === Told ? T : N ),
		apply: () => new RealDate( fixed ).toString(),
		get: ( T, k ) => ( 'now' === k ? now : Reflect.get( T, k ) ),
	} );
	RealDate.prototype.constructor = Told;
	// eslint-disable-next-line no-global-assign
	Date = Told;
}

const told = new WeakSet();

// Tells `page` the time, once; called before each load of a page a stage reads.
export async function onClock( page, fixed = OPEN_CLOCK ) {
	if ( ! told.has( page ) ) {
		told.add( page );
		await page.addInitScript?.( fixClock, { fixed } );
	}
	return page;
}
