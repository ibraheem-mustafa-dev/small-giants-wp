// Merges a write's value into what a setting holds at every level (other tiers and sides are kept): the merge
// lib/tree.mjs::setAttr applies for a 'deep' write, and the one lib/resolve.mjs::ownedClash judges a write by.
const isObj = ( v ) => v && typeof v === 'object' && ! Array.isArray( v );

export function deepMerge( base, patch ) {
	const out = isObj( base ) ? { ...base } : {};
	for ( const [ k, v ] of Object.entries( patch ) ) {
		out[ k ] = isObj( v ) && isObj( out[ k ] ) ? deepMerge( out[ k ], v ) : v;
	}
	return out;
}
