// `intake.mjs --siteinfo <client>` (Spec 48 FR-48-32, FR-48-17): the Site Info proposal read again without the other intake
// stages, so a change to the Site Info reader reaches a client's committed intake without a full intake run. The
// secret-free worker (lib/intake-run-worker.mjs through lib/intake-process.mjs::runIsolated) runs only the routing,
// replay, census (one width: the census gives the rows their draft IDs and the drafts' titles) and 'site info' stages
// against the saved replay file, so no site is contacted. intake.json's `siteInfo` block is replaced, its review marks
// carried over (only the Site Info rows; a row whose value changed loses its mark, as on any rerun; `--apply-review --section siteinfo
// --go-through` gives it the default again), the record is validated and review.md rendered again. Nothing else in
// intake.json changes. Returns the exit code.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { recheckManifest } from './intake-sandbox.mjs';
import { runIsolated } from './intake-process.mjs';
import { pathsFor } from './intake-run.mjs';
import { carrySection, renderReview, factTemplate } from './intake-review.mjs';
import { loadAjv, schemaProblems } from './handoff.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const WORKER = path.join( HERE, 'intake-run-worker.mjs' );
const INTAKE_SCHEMA = path.join( HERE, '..', 'data', 'intake.schema.json' );

export const SITEINFO_STAGES = Object.freeze( [ 'routing', 'replay', 'census', 'site info' ] );
// The census reads one width: Site Info takes only its sources (draft IDs and titles), which every width gives alike.
export const SITEINFO_WIDTHS = Object.freeze( [ 1440 ] );

// The rows whose key and value differ between two siteInfo blocks: { added: [key=value], removed: [key=value] }.
export function siteInfoChanges( before, after ) {
	const line = ( r ) => `${ r.key }=${ typeof r.value === 'string' ? r.value : JSON.stringify( r.value ) }`;
	const had = new Set( ( before?.rows || [] ).map( line ) );
	const now = new Set( ( after?.rows || [] ).map( line ) );
	return { added: [ ...now ].filter( ( l ) => ! had.has( l ) ), removed: [ ...had ].filter( ( l ) => ! now.has( l ) ) };
}

// intake.json with `siteInfo` replaced and its Site Info review rows carried over (lib/intake-review-carry.mjs::carrySection);
// every other field and review row is the record's own.
export function siteInfoIntoIntake( intake, siteInfo, { template = null } = {} ) {
	const next = { ...intake, siteInfo };
	next.review = carrySection( intake, next, 'site-info', { template } );
	return next;
}

export async function runSiteInfo( o, { log = ( l ) => process.stderr.write( `${ l }\n` ), isolate = runIsolated, ajv = null } = {} ) {
	const t0 = Date.now();
	const at = pathsFor( o.repo, o.client );
	const say = ( l ) => log( `[intake --siteinfo] ${ l }` );
	if ( ! fs.existsSync( at.intake ) ) {
		say( `${ path.relative( o.repo, at.intake ) } is missing: run the full intake first` );
		return 1;
	}
	let manifest;
	try {
		manifest = recheckManifest( at.folder );
	} catch ( e ) {
		say( `manifest re-check FAILED for ${ at.folder }: ${ e.message }` );
		return 1;
	}
	const harPath = at.replay( manifest.manifestHash );
	if ( ! fs.existsSync( harPath ) ) {
		say( `no replay file ${ harPath } for this export: run the full intake with --record` );
		return 1;
	}
	const m = JSON.parse( fs.readFileSync( path.join( at.folder, 'MANIFEST.json' ), 'utf8' ) );
	const work = fs.mkdtempSync( path.join( os.tmpdir(), 'sgs-siteinfo-' ) );
	const job = { repo: o.repo, client: o.client, folder: at.folder, entry: m.entry_drafts?.[ 0 ], harPath, record: false, widths: [ ...SITEINFO_WIDTHS ], stages: SITEINFO_STAGES,
		runtimeSha: m.runtime_sha256 ?? 'none', progressFile: path.join( work, 'progress.log' ), outFile: path.join( work, 'result.json' ) };
	fs.writeFileSync( path.join( work, 'job.json' ), JSON.stringify( job ) );
	fs.writeFileSync( job.progressFile, '' );
	try {
		await isolate( WORKER, [ path.join( work, 'job.json' ) ], { cwd: work, timeout: 3600 * 1000 } );
		fs.readFileSync( job.progressFile, 'utf8' ).split( '\n' ).filter( Boolean ).forEach( say );
		const r = JSON.parse( fs.readFileSync( job.outFile, 'utf8' ) );
		const siteInfo = r.parts?.[ 'site info' ]?.siteInfo;
		if ( ! siteInfo ) {
			say( `the site info stage FAILED: ${ ( r.gaps || [] ).filter( ( g ) => /site info|census|replay|routing/.test( g.stage ) ).map( ( g ) => g.error ).join( '; ' ) || 'no site info part' }` );
			return 1;
		}
		const intake = JSON.parse( fs.readFileSync( at.intake, 'utf8' ) );
		const template = factTemplate( at.facts );
		const next = siteInfoIntoIntake( intake, siteInfo, { template } );
		const problems = schemaProblems( ajv || loadAjv(), INTAKE_SCHEMA, next );
		if ( problems.length ) {
			say( `intake.json with the new Site Info does not validate, left as it is:\n${ problems.map( ( p ) => `  - ${ p }` ).join( '\n' ) }` );
			return 1;
		}
		const changes = siteInfoChanges( intake.siteInfo, siteInfo );
		changes.removed.forEach( ( l ) => say( `- ${ l }` ) );
		changes.added.forEach( ( l ) => say( `+ ${ l }` ) );
		fs.writeFileSync( at.intake, `${ JSON.stringify( next, null, 1 ) }\n` );
		fs.writeFileSync( at.review, renderReview( next, { template } ) );
		say( `${ o.client }: ${ siteInfo.rows.length } Site Info rows (${ changes.added.length } new or changed, ${ changes.removed.length } gone) written into ${ path.relative( o.repo, at.intake ) } and review.md rendered again in ${ ( ( Date.now() - t0 ) / 1000 ).toFixed( 1 ) }s` );
		return 0;
	} catch ( e ) {
		say( `the worker FAILED: ${ e.message }` );
		return 1;
	} finally {
		fs.rmSync( work, { recursive: true, force: true } );
	}
}
