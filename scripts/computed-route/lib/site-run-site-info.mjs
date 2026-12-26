// The site's own details (Site Info, the site title and tagline) on a run of a site already set up: the set-up step's command
// (lib/foundation-plan.mjs) run again with `--refresh`, so a confirmed intake value the site does not hold yet reaches it. The script
// keeps a value changed on the site (plugins/sgs-blocks/scripts/provision-site-info-from-draft.py).
import fs from 'node:fs';
import path from 'node:path';
import { commands } from './foundation-plan.mjs';

// The lines worth a run's record: each key written, the totals and any failure.
const TOLD = /(\| WRITE\b|\d+ to write|^FAILED|^ERROR)/;

// { ok, detail }, or null when the client has no confirmed intake to read.
export async function refreshSiteInfo( { repo, client, site, run, logFile } ) {
	if ( ! fs.existsSync( path.join( repo, 'sites', client, 'build', 'intake', 'intake.json' ) ) ) {
		return null;
	}
	const [ cmd, args ] = commands.siteInfo( { client, site } );
	const r = await run( cmd, [ ...args, '--refresh' ], { logFile } );
	const lines = fs.readFileSync( logFile, 'utf8' ).split( /\r?\n/ ).map( ( l ) => l.trim() ).filter( ( l ) => TOLD.test( l ) );
	return { ok: 0 === r.code, detail: lines.join( '; ' ) || r.tail };
}
