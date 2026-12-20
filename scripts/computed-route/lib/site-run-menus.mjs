// The site's menus inside the site run (Spec 48 FR-48-55 part 3): a header, footer or drawer shows the site's WordPress menus, which only
// `site-build.mjs --menus` writes, so a run that builds one of those surfaces brings the menus up to date with the page map before it
// proposes. The skeleton then carries the items' current identifiers (build/menu-map.json), and the comparison never reports an item the
// draft read gained after the site was first built.
// The skeleton kinds whose navigation blocks show a menu (lib/site-run-order.mjs::SHARED_KINDS holds every kind a page links).
export const MENU_KINDS = [ 'header', 'footer', 'drawer' ];

// Whether this run writes the menus: it proposes and builds (a run that only reads, or only walks, changes nothing on the site) and builds
// a surface that shows one. `kinds` is the skeleton kind of each surface of the run.
export const menusDue = ( { stages, kinds } ) => stages.includes( 'propose' ) && stages.includes( 'build' ) && kinds.some( ( k ) => MENU_KINDS.includes( k ) );

// The arguments of the site build's own menus step for this run.
export const menusArgs = ( { script, client, site, repo } ) => [ script, client, '--site', site, '--menus', '--apply', '--repo', repo ];

// What the step's log says, for the run's status line: the steps it ran (or that it had none), or why it stopped.
export function menusDetail( log ) {
	const lines = String( log ?? '' ).split( /\r?\n/ ).map( ( l ) => l.trim() ).filter( Boolean );
	const stops = lines.filter( ( l ) => /^(STOP|FAILED)\b/.test( l ) );
	return ( stops.length ? stops.join( ' | ' ) : lines.filter( ( l ) => /\bmenu step\(s\)/.test( l ) ).at( -1 ) || 'the menus step printed no result' ).slice( 0, 400 );
}
