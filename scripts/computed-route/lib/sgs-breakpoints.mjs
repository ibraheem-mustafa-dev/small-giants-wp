// SGS's device switch points, read from the shared source (plugins/sgs-blocks/src/utils/breakpoints.js, the JS twin of
// includes/class-sgs-breakpoints.php; Spec 37 FR-37-16, FP-1) and never typed again here. The source names each tier's
// whole-pixel maximum (`MOBILE_MAX: 767`, `TABLET_MAX: 1023`); the next tier starts one pixel above, so the switch points
// are 768 and 1024. The file is read as text: it is a browser module, and the plugin folder has no `type: module`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// SGS_BREAKPOINTS_SOURCE names another file (a test's planted source); the shared one is the default.
export const BREAKPOINTS_SOURCE = process.env.SGS_BREAKPOINTS_SOURCE || path.resolve( path.dirname( fileURLToPath( import.meta.url ) ), '../../../plugins/sgs-blocks/src/utils/breakpoints.js' );

const maxOf = ( text, name ) => {
	const m = new RegExp( `\\b${ name }\\s*:\\s*(\\d+)\\b` ).exec( text );
	if ( ! m ) {
		throw new Error( `the shared breakpoint source names no ${ name } (plugins/sgs-blocks/src/utils/breakpoints.js SGS_BREAKPOINTS)` );
	}
	return Number( m[ 1 ] );
};

// { mobileMax, tabletMax, tiers: [ first width of the tablet tier, first width of the desktop tier ] } from the source's text.
export function parseSgsBreakpoints( text ) {
	const mobileMax = maxOf( text, 'MOBILE_MAX' );
	const tabletMax = maxOf( text, 'TABLET_MAX' );
	if ( tabletMax <= mobileMax ) {
		throw new Error( `the shared breakpoint source has TABLET_MAX ${ tabletMax } not above MOBILE_MAX ${ mobileMax }` );
	}
	return { mobileMax, tabletMax, tiers: [ mobileMax + 1, tabletMax + 1 ] };
}

export const readSgsBreakpoints = ( file = BREAKPOINTS_SOURCE ) => parseSgsBreakpoints( fs.readFileSync( file, 'utf8' ) );

// The switch points, read once: the first width of the tablet tier and of the desktop tier.
export const SGS_TIERS = Object.freeze( readSgsBreakpoints().tiers );
