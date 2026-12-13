// R104 inside the site run: the header item a page marks as its own is read from the draft before the surfaces are proposed and written to the
// site after they are built, so the one full rerun (`site-run.mjs <client> --site <site> --stages inventory,propose,fill,build,...`) needs no
// separate command. The reader is lib/nav-current-run.mjs, the writer lib/site-build-nav-current.mjs; the menus' item identifiers are recorded
// first by the site build's own writer (lib/site-build-map.mjs::writeMenuMap) from the site's current menus.
import path from 'path';
import { runNavCurrentRead } from './nav-current-run.mjs';
import { runNavCurrent } from './site-build-nav-current.mjs';
import { readIdsSite, readPageMap, rowsForSite, writeMenuMap } from './site-build-map.mjs';
import { readState } from './site-build-state.mjs';

// What a stage list runs of it: the reader with the stage that proposes (so the skeletons carry markPageOwnItem from the file it writes), the
// writer with the stage that builds the pages (before Solve measures them).
export const navCurrentSteps = ( stages ) => ( {
	read: stages.includes( 'inventory' ) || stages.includes( 'propose' ),
	write: stages.includes( 'build' ),
} );

// Reads the draft's header marks into sites/<client>/build/nav-current.json. Returns { ran, code, lines }; `read` and `log` are for tests.
export async function navCurrentReadStep( { repo, client, stages, read = runNavCurrentRead } ) {
	if ( ! navCurrentSteps( stages ).read ) {
		return { ran: false, code: 0, lines: [] };
	}
	const lines = [];
	const code = await read( { repo, client }, { log: ( l ) => lines.push( l ) } );
	return { ran: true, code, lines };
}

// Records the site's menus' item identifiers (menu-map.json), then writes each page's and product's own menu item. Returns { ran, code, lines }.
export function navCurrentWriteStep( { repo, client, site, targets, stages, runPhp, apply = true } ) {
	if ( ! navCurrentSteps( stages ).write ) {
		return { ran: false, code: 0, lines: [] };
	}
	const lines = [];
	const mapFile = path.join( repo, 'sites', client, 'build', 'page-map.json' );
	const rows = rowsForSite( readPageMap( mapFile ), readIdsSite( mapFile ), site, targets );
	writeMenuMap( path.join( repo, 'sites', client, 'build', 'menu-map.json' ), site, readState( runPhp, rows ).menus );
	const code = runNavCurrent( { repo, client, site, rows, runPhp, apply, log: ( l ) => lines.push( l ), error: ( l ) => lines.push( `ERR ${ l }` ) } );
	return { ran: true, code, lines };
}
