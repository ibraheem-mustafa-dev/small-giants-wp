// The shop settings of the site a run writes (Spec 48 FR-48-55): the options the shop and checkout drafts call for, set by the site build's
// own steps (lib/site-build-shop-options.mjs, lib/site-build-checkout-content.mjs). A site built before a step existed, or before the draft
// asked for an option, gets it with the next run that builds the surface the option is read from. Each step reads the site first, sets what
// is not set yet and keeps a value changed on the site.
import { runShopOptions, readShopArtefacts } from './site-build-shop-options.mjs';
import { runCheckoutOptions, readCheckoutArtefacts } from './site-build-checkout-content.mjs';

const STEPS = [
	{ stage: 'shop-options', read: readShopArtefacts, run: runShopOptions },
	{ stage: 'checkout-options', read: readCheckoutArtefacts, run: runCheckoutOptions },
];
// The lines worth a run's record: what was written, what was kept and why, and any failure.
const TOLD = /( -> |^note: |done: |written: |^FAILED)/;

// Each step whose surface is one of `keys`: { stage, ok, detail }. A client with no such surface has no step.
export function applyShopSettings( { repo, client, keys, runPhp, steps = STEPS } ) {
	return steps.filter( ( s ) => keys.includes( s.read( { repo, client } )?.key ) ).map( ( s ) => {
		const lines = [];
		const say = ( line ) => lines.push( String( line ).trim() );
		const code = s.run( { repo, client, runPhp, apply: true, log: say, error: say } );
		return { stage: s.stage, ok: 0 === code, detail: lines.filter( ( l ) => TOLD.test( l ) && ! l.includes( 'when the site build makes' ) ).join( '; ' ) || 'every option the draft calls for is set' };
	} );
}
