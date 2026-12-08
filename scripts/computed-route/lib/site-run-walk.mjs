// The walk stage of a site run (site-run.mjs): why a surface is not walked (walkNone) and the walk's command line: the walker, a surface's config, its output folder and widths, and the flags that
// let a later run reuse this run's draft walk. The draft side is read once and kept in sites/<client>/build/qa/parity/draft-cache/<surface>.json
// (gitignored with the rest of qa/); the walker keys it by the draft's files, its own code and the config's draft side
// (scripts/parity/lib/draft-cache.mjs), so a changed input walks the draft afresh. `fresh` (--fresh-draft) leaves the cache flags out.
import path from 'path';

// Why the surface has no walk of its own, or null: a template copy made from its pages' shell is walked with them, one made from the page copy
// plays no draft surface, and a copy whose live `address` is null shows only at a WooCommerce endpoint.
export function walkNone( { entry, address } ) {
	const from = entry.copy?.from;
	if ( 'pages' === from ) {
		return `walked with its pages (${ entry.copy.surfaces.join( ', ' ) })`;
	}
	if ( 'page' === from ) {
		return 'no draft surface plays it';
	}
	return entry.target?.template && entry.copy && null === address ? `the ${ entry.target.template } template shows only at a WooCommerce endpoint` : null;
}

// The cache file of one surface's draft walk.
export const draftCacheFile = ( { build, key } ) => path.join( build, 'qa', 'parity', 'draft-cache', `${ key }.json` );

// The arguments of `node` for one surface's walk. `parity`: the build's qa/parity folder; `walkerFull`: the entry's walker config
// path; `draftDir`: the folder the surface's draft is served from; `headless`: the walker's browser flags.
export function walkArgs( { build, key, parity, walkerFull, draftDir, widths, headless = [], fresh = false } ) {
	return [
		'scripts/parity/draft-live-walk.mjs', path.join( parity, path.basename( walkerFull ) ),
		'--out', path.join( parity, 'out', key ), '--widths', widths, ...headless, '--no-review',
		...( fresh ? [] : [ '--draft-cache', draftCacheFile( { build, key } ), '--draft-dir', draftDir ] ),
	];
}
