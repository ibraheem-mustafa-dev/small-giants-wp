// Merges a write's value into what a setting holds at every level (other tiers and sides are kept): the merge
// lib/tree.mjs::setAttr applies for a 'deep' write, and the one lib/resolve.mjs::ownedClash judges a write by.
const isObj = ( v ) => v && typeof v === 'object' && ! Array.isArray( v );

// A box setting is read by tier alone once it holds any tier key, so sides saved flat beside tier keys never paint. A patch that
// carries tier keys lifts the base's flat sides into the desktop tier first (the tier a flat box stood for).
const TIERS = [ 'desktop', 'tablet', 'mobile' ];
const SIDE = /^(?:top|right|bottom|left)$/;
export function liftFlatSides( base, patch ) {
	if ( ! isObj( base ) || ! isObj( patch ) || ! TIERS.some( ( t ) => t in patch ) ) {
		return base;
	}
	const keys = Object.keys( base );
	if ( ! keys.some( ( k ) => SIDE.test( k ) ) || keys.some( ( k ) => ! SIDE.test( k ) && ! TIERS.includes( k ) ) ) {
		return base;
	}
	const flat = Object.fromEntries( keys.filter( ( k ) => SIDE.test( k ) ).map( ( k ) => [ k, base[ k ] ] ) );
	const tiered = Object.fromEntries( keys.filter( ( k ) => TIERS.includes( k ) ).map( ( k ) => [ k, base[ k ] ] ) );
	return { ...tiered, desktop: { ...flat, ...( isObj( tiered.desktop ) ? tiered.desktop : {} ) } };
}

export function deepMerge( base, patch ) {
	const out = isObj( base ) ? { ...liftFlatSides( base, patch ) } : {};
	for ( const [ k, v ] of Object.entries( patch ) ) {
		out[ k ] = isObj( v ) && isObj( out[ k ] ) ? deepMerge( out[ k ], v ) : v;
	}
	return out;
}
