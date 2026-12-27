// A reclone's refresh (Spec 48 FR-48-55): a run that builds brings the values the pipeline wrote up to date on a site already set up, with
// the site build's own steps: the page map's titles, slugs and parents (`site-build.mjs --fields`) and, where the catalogue step already
// made this site's products (catalogue.json `sites.<site>`), their page text (`--catalogue`). Both leave a value a person changed.
import fs from 'node:fs';
import path from 'node:path';

// The steps this run takes at `when`: [ { key, args } ], none for a run that does not build. 'before-menus': the page fields. The menus step
// compares an item's draft words with its page's title, and WordPress saves words equal to that title as none, so a page renamed after the
// menus would rename its items too. 'built': the products' page text.
export function refreshSteps( { script, client, site, repo, stages, when } ) {
	if ( ! stages.includes( 'build' ) ) {
		return [];
	}
	const args = ( mode ) => [ script, client, '--site', site, mode, '--apply', '--repo', repo ];
	const file = path.join( repo, 'sites', client, 'build', 'catalogue.json' );
	const made = fs.existsSync( file ) && JSON.parse( fs.readFileSync( file, 'utf8' ) ).sites?.[ site ];
	if ( 'before-menus' === when ) {
		return [ { key: 'page-fields', args: args( '--fields' ) } ];
	}
	return made ? [ { key: 'catalogue', args: args( '--catalogue' ) } ] : [];
}

// What a step's log says, for the run's status line: why it stopped, or what a person changed and its closing count.
export function refreshDetail( log ) {
	const lines = String( log ?? '' ).split( /\r?\n/ ).map( ( l ) => l.trim() ).filter( Boolean );
	const stops = lines.filter( ( l ) => /^(STOP|FAILED)\b/.test( l ) );
	const left = lines.filter( ( l ) => /^note: .*(changed on the site|a person|is left)/.test( l ) );
	const done = lines.filter( ( l ) => /(page field|product) step\(s\)/.test( l ) ).at( -1 );
	return ( stops.length ? stops : [ done || 'the step printed no result', ...left ] ).join( ' | ' ).slice( 0, 600 );
}
