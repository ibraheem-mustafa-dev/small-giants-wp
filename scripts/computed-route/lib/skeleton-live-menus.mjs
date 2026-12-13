// The site's own navigation menus as [ { id, slug } ], read once per site and process, for lib/skeleton-carried.mjs::carriedIds
// `liveMenus`: the menu ids the site build recorded (menu-map.json) are the ids of the site it ran on, and a scratch copy or a
// rebuilt site holds the same menus under other ids. A read-only `wp eval-file`; null when the site cannot be read (no target, a
// run that may not contact a site such as the tests, the site down), so the recorded ids are used as before.
import { readTargets } from './site-targets.mjs';
import { wpEvalRunner } from './calibration-refs.mjs';
import { menusPhp } from './site-build-state.mjs';

// The one menu read the site build's state read uses (lib/site-build-state.mjs::menusPhp), without the item lookups: each menu cut to its id and slug.
const PHP = `$out = array( 'menus' => array() );
${ menusPhp( { items: false } ) }
echo wp_json_encode( array_map( function ( $m ) { return array( 'id' => $m['id'], 'slug' => $m['slug'] ); }, $out['menus'] ) );`;
const seen = new Map();

export function liveMenusOf( { repo, site, targets = null, runPhp = null } ) {
	if ( ! site ) {
		return null;
	}
	if ( ! runPhp && seen.has( site ) ) {
		return seen.get( site );
	}
	let menus = null;
	try {
		const run = runPhp ?? ( ( all ) => ( all[ site ] ? wpEvalRunner( all[ site ], site, repo, { readOnly: true } ) : null ) )( targets ?? readTargets() );
		const text = run ? String( run( PHP ) ) : '';
		const list = JSON.parse( text.slice( text.indexOf( '[' ) ) );
		menus = Array.isArray( list ) && list.every( ( m ) => Number.isInteger( m.id ) && 'string' === typeof m.slug ) ? list : null;
	} catch {
		menus = null;
	}
	runPhp || seen.set( site, menus );
	return menus;
}
