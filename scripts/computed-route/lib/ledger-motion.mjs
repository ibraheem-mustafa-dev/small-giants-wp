// The clone difference ledger's motion read (tools/clone-ledger.mjs --motion): what moves or fades in on the surface as it paints in, on both sides,
// by the parity walker's own entrance sampler and comparison (parity/lib/entrances.mjs: sampleEntrances for a surface that is on the page at load,
// sampleRegion for an overlay sampled as its opener fires, compareEntrances for the rows). Judged by what paints, so a draft that reveals with a
// script and a clone that reveals with a CSS animation compare on the same terms. Page views only: the opener is the ledger's state action.
import { sampleEntrances, sampleRegion, compareEntrances, NOT_HELD } from '../../parity/lib/entrances.mjs';
import { applyStateRoute } from './state-route.mjs';
import { primeLive } from '../../parity/lib/prime.mjs';
import { loadDraft } from './draft-boot.mjs';
import { onClock } from './page-clock.mjs';
import { serveInternet } from './draft-internet.mjs';
import { settleAfter } from '../../parity/lib/devtools.mjs';

// One side's entrance read at one width: { loops, blocks, refs } (parity/lib/entrances.mjs), null when the page was lost mid-sample.
// `overlay`: the surface exists only while its opener's state holds, so it is sampled from the moment the opener runs (`act`).
export async function readEntrances( browser, url, width, { side, cfg, act = null, overlay = false, prime = null, height = 900 } ) {
	const ctx = await browser.newContext( { viewport: { width, height } } );
	'draft' === side && await serveInternet( ctx );
	try {
		const page = await ctx.newPage();
		if ( prime?.length ) {
			await primeLive( page, prime, url );
		}
		const load = () => page.goto( url, { waitUntil: 'load', timeout: 90000 } );
		await onClock( page );
		await ( 'draft' === side ? loadDraft( page, load, { what: `entrances ${ width }px` } ) : load() );
		await applyStateRoute( page );
		await settleAfter( page, 800 );
		const root = cfg?.auto?.root?.[ side ] ?? null;
		if ( overlay && act && root ) {
			const sampling = sampleRegion( page, side, cfg, root );
			await act( page );
			return await sampling;
		}
		return await sampleEntrances( page, side, cfg ?? {}, { route: String( url ).includes( '#@state/' ) ? () => applyStateRoute( page ) : null } );
	} finally {
		await ctx.close();
	}
}

// The motion account of one width: both sides' reads compared. { draftBlocks, liveBlocks, moved: { draft, live } (blocks that animate),
// loops: { draft, live }, rows: compareEntrances rows (a block animated on one side only, one the draft animates and the clone does not hold, or a start
// or end more than 150 ms apart) }. `elsewhere`: the clone's whole page sampled, for the draft's blocks its surface's own root does not hold.
export function compareMotion( draft, live, elsewhere = null ) {
	const moved = ( s ) => Object.values( s?.blocks || {} ).filter( Boolean ).length;
	return {
		draftBlocks: Object.keys( draft?.blocks || {} ).length,
		liveBlocks: Object.keys( live?.blocks || {} ).length,
		moved: { draft: moved( draft ), live: moved( live ) },
		loops: { draft: ( draft?.loops || [] ).length, live: ( live?.loops || [] ).length },
		rows: compareEntrances( draft, live, 150, elsewhere ),
	};
}

// Whether an account has a draft mover the clone's sample did not hold, so the whole clone page is worth sampling.
export const holdsNotHeld = ( account ) => ( account?.rows ?? [] ).some( ( r ) => NOT_HELD === r.live );
// A walker config with no root on either side: the sampler then reads the whole page.
export const unrooted = ( cfg ) => ( { ...( cfg ?? {} ), auto: { ...( cfg?.auto ?? {} ), root: null, exclude: {} } } );
