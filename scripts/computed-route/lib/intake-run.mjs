// The intake command (Spec 48 FR-48-17, FR-48-35, §9): stage 1 on sites/<client>/handoff/, closed by Bean's one
// batched review. This parent process reads and writes files only: it re-checks MANIFEST.json (a version other than
// "1.0" stops the run before any browser starts), checks the replay file, starts the secret-free worker
// (lib/intake-run-worker.mjs, through lib/intake-process.mjs::runIsolated) that runs every stage that renders or reads
// the draft, then assembles intake.json, validates it against data/intake.schema.json (an invalid record is never
// written), carries Bean's marks over from the previous intake.json (kept as intake.prev.json), and writes review.md
// and page-map.json. `--apply-review` reads review.md back and writes the marks, the confirmed page map and Bean's
// confirmed skeleton choices (the client decisions file). `--finalise`, `--apply-picks` and `--render` are
// lib/intake-run-finalise.mjs.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { recheckManifest } from './intake-sandbox.mjs';
import { runIsolated } from './intake-process.mjs';
import { loadAjv, schemaProblems } from './handoff.mjs';
import { pageMapProblems } from './intake-pagemap.mjs';
import { renderReview, applyReview, carryOver, reviewRows, isoDay, withDefaultsLine, ROW_TYPES, factTemplate, missingFacts, NO_FACTS_NOTICE } from './intake-review.mjs';
import { withUnappliedMarks, writeProposedPageMap, writeConfirmedPageMap } from './intake-review-carry.mjs';
import { carryIds, lostIds } from './intake-pagemap-regen.mjs';
import { mergeBlocked } from './intake-run-collapse.mjs';
import { savedElements } from './skeleton-saved-inventory.mjs';
import { reviewDecisions, recordReviewDecisions, decisionsFile, dbKnownBlock } from './intake-run-finalise.mjs';
import { refreshIntakeSkeletons } from './skeleton-rerun.mjs';
import { prepareLooksAhead } from './setting-record.mjs';
import { parseAllowMissingPaint } from './paint-gate.mjs';
import { openDb } from './db.mjs';
import { sourcesOf, assertCurrent, changedSources } from './freshness.mjs';
import { rereadBasis, basisProblem } from './intake-reread-basis.mjs';
import { recordReader, readerAfterRun } from './record-reader.mjs';
import { saveable } from './intake-defects-store.mjs';
import { writeCatalogue } from './intake-catalogue-run.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
export const REPO = path.resolve( HERE, '..', '..', '..' );
export const INTAKE_SCHEMA = path.join( HERE, '..', 'data', 'intake.schema.json' );
const WORKER = path.join( HERE, 'intake-run-worker.mjs' );
const WIDTHS = [ 375, 768, 1440 ];
export const USAGE = [
	'usage: node scripts/computed-route/intake.mjs <client> [--record] [--widths 375,768,1440] [--surfaces a,b] [--allow-missing-paint sgs/a,sgs/b] [--rerun-defects] [--repo <path>]',
	'       node scripts/computed-route/intake.mjs --apply-review <client> [--section <row type>[,<row type>...]] [--go-through] [--repo <path>]',
	'       node scripts/computed-route/intake.mjs --finalise <client> | --apply-picks <client> | --render <client> | --rerun-skeletons <client> | --facts <client> | --page-map <client> | --catalogue <client> | --siteinfo <client> | --nav-current <client> [--repo <path>]',
	'       node scripts/computed-route/intake.mjs --palette-only <client> [--record] [--into-intake] [--repo <path>]',
].join( '\n' );

const MODES = { '--apply-review': 'apply', '--finalise': 'finalise', '--apply-picks': 'apply-picks', '--render': 'render', '--rerun-skeletons': 'rerun-skeletons', '--facts': 'facts', '--page-map': 'page-map', '--palette-only': 'palette-only', '--catalogue': 'catalogue', '--siteinfo': 'siteinfo', '--nav-current': 'nav-current' };

// argv (after the script) to { mode: 'run'|'apply'|'finalise'|'apply-picks'|'render'|'rerun-skeletons'|'facts'|'page-map'|'palette-only'|'catalogue'|'siteinfo'|'nav-current', client, record, widths, surfaces,
// repo } or { error }.
export function parseArgs( argv ) {
	const o = { mode: 'run', client: null, record: false, intoIntake: false, sections: null, goThrough: false, widths: WIDTHS, surfaces: null, repo: REPO, allowMissingPaint: [], rerunDefects: false, allStages: false };
	for ( let i = 0; i < argv.length; i++ ) {
		const a = argv[ i ];
		const value = () => ( i + 1 < argv.length && ! argv[ i + 1 ].startsWith( '--' ) ? argv[ ++i ] : null );
		if ( '--record' === a ) {
			o.record = true;
		} else if ( '--into-intake' === a ) {
			o.intoIntake = true;
		} else if ( '--rerun-defects' === a ) {
			o.rerunDefects = true;
		} else if ( '--all-stages' === a ) {
			o.allStages = true;
		} else if ( '--go-through' === a ) {
			o.goThrough = true;
		} else if ( '--section' === a ) {
			const v = value();
			o.sections = v ? v.split( ',' ).map( ( s ) => s.trim() ).filter( Boolean ) : [];
			const bad = o.sections.find( ( s ) => ! ROW_TYPES.includes( s ) );
			if ( ! o.sections.length || bad ) {
				return { error: `--section needs a comma list of review sections (${ ROW_TYPES.join( ', ' ) }), not ${ JSON.stringify( bad ?? v ) }` };
			}
		} else if ( a in MODES ) {
			if ( 'run' !== o.mode ) {
				return { error: `one mode only (got ${ a } after another)` };
			}
			o.mode = MODES[ a ];
		} else if ( '--widths' === a ) {
			const v = value();
			o.widths = v ? v.split( ',' ).map( Number ) : [];
			if ( ! o.widths.length || o.widths.some( ( w ) => ! Number.isInteger( w ) || w < 200 || w > 4000 ) ) {
				return { error: `--widths needs a comma list of widths in pixels, not ${ JSON.stringify( v ) }` };
			}
		} else if ( '--surfaces' === a ) {
			const v = value();
			if ( ! v ) {
				return { error: '--surfaces needs a comma list of surface slugs or surfaces.json ids' };
			}
			o.surfaces = v.split( ',' ).map( ( s ) => s.trim() ).filter( Boolean );
		} else if ( '--allow-missing-paint' === a ) {
			try {
				o.allowMissingPaint = parseAllowMissingPaint( value() ?? '' );
			} catch ( e ) {
				return { error: e.message };
			}
		} else if ( '--repo' === a ) {
			const v = value();
			if ( ! v ) {
				return { error: '--repo needs a path' };
			}
			o.repo = path.resolve( v );
		} else if ( a.startsWith( '--' ) ) {
			return { error: `unknown option ${ a }` };
		} else if ( o.client ) {
			return { error: `one client only (got ${ o.client } and ${ a })` };
		} else {
			o.client = a;
		}
	}
	if ( ! o.client || ! /^[a-z0-9-]+$/.test( o.client ) ) {
		return { error: o.client ? `client "${ o.client }" is not a slug` : 'no client given' };
	}
	if ( o.sections && 'apply' !== o.mode ) {
		return { error: '--section goes with --apply-review only' };
	}
	if ( o.goThrough && 'apply' !== o.mode ) {
		return { error: '--go-through goes with --apply-review only' };
	}
	if ( o.intoIntake && 'palette-only' !== o.mode ) {
		return { error: '--into-intake goes with --palette-only only' };
	}
	if ( 'run' !== o.mode && ( ( o.record && 'palette-only' !== o.mode ) || o.surfaces || o.widths !== WIDTHS || o.rerunDefects || o.allStages ) ) {
		return { error: `${ Object.keys( MODES ).find( ( k ) => MODES[ k ] === o.mode ) } takes only the client (and --repo)` };
	}
	return o;
}

// Where a client's intake reads and writes.
export function pathsFor( repo, client ) {
	const build = path.join( repo, 'sites', client, 'build' );
	const dir = path.join( build, 'intake' );
	return { folder: path.join( repo, 'sites', client, 'handoff' ), dir, intake: path.join( dir, 'intake.json' ), prev: path.join( dir, 'intake.prev.json' ), review: path.join( dir, 'review.md' ), inventories: path.join( dir, 'inventories' ), facts: path.join( dir, 'facts.json' ), defects: path.join( dir, 'defects-saved.json' ), pageMap: path.join( build, 'page-map.json' ), goThroughOpen: path.join( dir, 'go-through-open.json' ), confirmed: path.join( dir, 'page-map.confirmed.json' ), replay: ( hash ) => path.join( dir, 'replay', `${ hash }.har` ) };
}

const secs = ( ms ) => `${ ( ms / 1000 ).toFixed( 1 ) }s`;
const readJson = ( file ) => JSON.parse( fs.readFileSync( file, 'utf8' ) );

// Starts the site-look builder (lib/setting-record.mjs::prepareLooksAhead) for the blocks the worker names in `file`, once, as soon
// as the file exists. finish() starts it if the worker ended first and returns the promise of the builder's end (null when none ran).
function lookBuilder( file, o, say ) {
	let running = null;
	const start = () => {
		if ( running || ! fs.existsSync( file ) ) {
			return;
		}
		try {
			const blocks = readJson( file );
			const at = Date.now();
			say( `site looks: building ahead for ${ blocks.length } blocks beside the running stages` );
			running = prepareLooksAhead( blocks, o.client, { repo: o.repo } ).then( ( code ) => {
				say( `site looks: built ahead in ${ secs( Date.now() - at ) }${ null === code ? ' (nothing to build)' : `, builder exit ${ code }` }` );
			} );
		} catch {
			running = Promise.resolve();
		}
	};
	const timer = setInterval( start, 500 );
	return {
		stop: () => clearInterval( timer ),
		finish: () => {
			clearInterval( timer );
			start();
			return running ?? Promise.resolve();
		},
	};
}

// Echoes new whole lines of the worker's progress file to `log` every half second; returns stop().
function tail( file, log ) {
	let pos = 0;
	const tick = () => {
		let text;
		try {
			text = fs.readFileSync( file, 'utf8' );
		} catch {
			return;
		}
		const end = text.lastIndexOf( '\n' ) + 1;
		if ( end > pos ) {
			text.slice( pos, end ).split( '\n' ).filter( Boolean ).forEach( ( l ) => log( l ) );
			pos = end;
		}
	};
	const timer = setInterval( tick, 500 );
	return () => {
		clearInterval( timer );
		tick();
	};
}

// The intake record from the worker's result (Appendix C "Intake record"), review rows unmarked until carryOver.
export function buildRecord( { client, takenOn, manifest, result, sources = null } ) {
	const p = result.parts;
	const gaps = [ ...result.gaps ];
	const attempts = ( p.replay?.proxyAttempts ?? 0 ) + ( p.skeletons?.proxyAttempts ?? 0 );
	if ( attempts ) {
		gaps.push( { construct: 'sandbox', draftId: client, error: `the trap proxy saw ${ attempts } connection attempt(s): something tried the live network`, stage: 'replay' } );
	}
	const r = p.routing?.routing;
	const record = {
		schemaVersion: '1', client, takenOn, ...( sources ? { sources } : {} ),
		manifest: { schema_version: manifest.schemaVersion, files: Object.fromEntries( manifest.files.map( ( f ) => [ f.path, f.sha256 ] ) ) },
		tools: result.tools, harness: result.harness,
		census: p.census?.census?.rows ?? [],
		inventory: p.inventory?.inventory ?? { animations: null, surfaces: null, diff: [] },
		routing: r ? { adapter: r.adapter, routes: r.routes, links: r.links } : { adapter: null, routes: [], links: [] },
		breakpoints: p.breakpoints?.breakpoints ?? [],
		pageMap: p[ 'page map' ]?.pageMap ?? [],
		palette: p[ 'tokens and palette' ]?.palette ?? { tokens: [], rows: [], unused: [], oneOff: [] },
		siteInfo: p[ 'site info' ]?.siteInfo ?? { rows: [], refused: [] },
		flags: p.flags?.flags ?? [],
		draftDefects: p[ 'draft defects' ]?.draftDefects ?? [],
		notDefects: p[ 'draft defects' ]?.notDefects ?? [],
		missingFeatures: p[ 'missing features' ]?.missingFeatures ?? [],
		skeletons: p.skeletons?.skeletons ?? {},
		notices: { prose: p.notices?.prose ?? [], blockedHosts: mergeBlocked( result.blocked ?? Object.values( p ).flatMap( ( x ) => x?.blocked ?? [] ) ) },
		gaps,
		review: [],
	};
	return { record, attempts };
}

// Rows per review section: { rowType: n }.
export const sectionCounts = ( intake, { template = null } = {} ) => Object.fromEntries( ROW_TYPES.map( ( t ) => [ t, reviewRows( intake, { template } ).filter( ( r ) => r.rowType === t ).length ] ) );

// Every problem that stops the record being written: the intake schema and the page-map rows.
export function recordProblems( record, ajv = loadAjv() ) {
	return [ ...schemaProblems( ajv, INTAKE_SCHEMA, record ).map( ( p ) => `intake.json ${ p }` ), ...pageMapProblems( record.pageMap, ajv ).map( ( p ) => `page map ${ p }` ) ];
}

// The surfaces a `--surfaces` run does not read again: the saved intake.json's skeleton entries other than the named ones (slugs or
// surfaces.json ids), so the run's record still holds every surface (the skeletons stage builds its entries from the named surfaces
// alone: Mama's lost 30 of 31 on 2026-11-01, and a site run that read one stale surface again would lose the rest). With no saved
// intake.json (a first run) there is nothing to keep. Throws, naming the cause, when a kept surface's saved inventory is missing or no
// longer describes the export (a run that kept those entries would pair their rows with the wrong elements: only a full run is right
// then). `hashed` is sourcesOf( the export ).
export function keptSurfaces( at, want, hashed ) {
	if ( ! fs.existsSync( at.intake ) ) {
		return { saved: {}, kept: {} };
	}
	const saved = readJson( at.intake ).skeletons || {};
	const named = ( slug, x ) => want.includes( slug ) || want.includes( x?.id );
	const kept = Object.fromEntries( Object.entries( saved ).filter( ( [ slug, x ] ) => ! named( slug, x ) ) );
	const stale = [];
	for ( const slug of Object.keys( kept ).filter( ( k ) => ! kept[ k ].gap && null != kept[ k ].inventory ) ) {
		try {
			assertCurrent( JSON.parse( fs.readFileSync( path.join( at.inventories, `${ slug }.json` ), 'utf8' ) ), at.folder, { label: `inventory ${ slug }`, current: hashed } );
		} catch ( e ) {
			stale.push( `${ slug } (${ e.code === 'ENOENT' ? 'no saved inventory' : e.message })` );
		}
	}
	if ( stale.length ) {
		throw new Error( `the saved skeletons of ${ stale.length } other surface(s) are missing or stale, so only a full run (without --surfaces) keeps them: ${ stale.slice( 0, 5 ).join( '; ' ) }${ stale.length > 5 ? '; ...' : '' }` );
	}
	return { saved, kept };
}

// The stages a `--surfaces` run leaves out when the saved intake.json holds their results: the palette reads (a browser visit per route)
// and the two-pass draft defects (a forced visit per route and width). Each is a function of the export alone, which a `--surfaces`
// run already holds unchanged (keptSurfaces), and each is among the longest stages of a run (in a measured 9-surface reread of 2,201 s: 537 s
// of palette reads and 1,897 s of draft defects; in an 8-surface one of 3,120 s: 2,504 s of draft defects); no surface's skeleton reads either. The stages that read the
// surfaces (routing, replay, census, page map, skeletons, inventory, facts, missing features) all still run.
export const REREAD_SKIPPED = Object.freeze( [ 'tokens and palette', 'draft defects' ] );
// The record fields each skipped stage supplies.
const SKIPPED_FIELDS = Object.freeze( { 'tokens and palette': [ 'palette' ], 'draft defects': [ 'draftDefects', 'notDefects' ] } );

// { skip: [ stage names ], saved, why } for a run: the stages whose saved results the record takes (none for a full run). A full run
// (empty `skip`, `why` naming the reason) when: the run names no surfaces, `--all-stages` or `--rerun-defects` asks for every stage,
// there is no saved intake.json, it is a palette-only record or lacks a field of a skipped stage, it was taken from another
// version of the export (a draft file changed: its palette and defects describe other pages), at other widths or by other
// palette and draft-defect code (`rereadBasis`, lib/intake-reread-basis.mjs; none recorded is a mismatch), or a skipped stage
// failed there (`failedStage`). `basis` (default: this run's) is what the run records in its own intake.json.
export function rereadPlan( { at, o, hashed, basis = rereadBasis( o.widths ) } ) {
	const full = ( why ) => ( { skip: [], saved: null, why, basis } );
	if ( ! o.surfaces ) {
		return full( 'no --surfaces' );
	}
	if ( o.allStages || o.rerunDefects ) {
		return full( o.allStages ? '--all-stages' : '--rerun-defects' );
	}
	let saved;
	try {
		saved = readJson( at.intake );
	} catch {
		return full( 'no saved intake.json that parses' );
	}
	const fields = Object.values( SKIPPED_FIELDS ).flat();
	if ( saved.paletteOnly || fields.some( ( f ) => null == saved[ f ] ) || ! Array.isArray( saved.draftDefects ) || ! Array.isArray( saved.notDefects ) ) {
		return full( 'the saved intake.json lacks the palette or the draft defects' );
	}
	if ( ! saved.sources ) {
		return full( 'the saved intake.json records no sources, so it cannot be shown to describe this export' );
	}
	const changed = changedSources( saved.sources, at.folder, hashed );
	if ( changed.length ) {
		return full( `the export changed since the saved intake.json (${ changed.slice( 0, 3 ).join( '; ' ) }${ changed.length > 3 ? '; ...' : '' })` );
	}
	const other = basisProblem( saved.rereadBasis, basis );
	if ( other ) {
		return full( other );
	}
	const failed = failedStage( saved.gaps || [] );
	return failed ? full( failed ) : { skip: [ ...REREAD_SKIPPED ], saved, why: null, basis };
}

// Why a saved skipped stage's result cannot stand in for a clean one, or null: the stage threw (its record fields are then the empty defaults),
// a forced defect visit timed out (a result intake-defects-store.mjs::saveable never saves), or a palette route read failed (a partial usage).
export function failedStage( gaps ) {
	const stage = gaps.find( ( g ) => REREAD_SKIPPED.includes( g.stage ) && String( g.construct ).startsWith( 'stage:' ) );
	if ( stage ) {
		return `the saved intake.json's ${ stage.stage } stage failed (${ String( stage.error ).slice( 0, 80 ) })`;
	}
	if ( ! saveable( { gaps } ) ) {
		return 'a forced draft-defect visit timed out in the saved intake.json, so its draft defects are partial';
	}
	return gaps.some( ( g ) => 'palette-usage' === g.construct && 'tokens and palette' === g.stage ) ? 'a route\'s palette reading failed in the saved intake.json, so its palette usage is partial' : null;
}

// The record of a run that left stages out: the fields and gap rows of each skipped stage as the saved record holds them, and the
// blocked hosts of both runs (a merged list merged again changes nothing).
export function withSavedStages( record, { skip, saved } ) {
	const kept = Object.fromEntries( skip.flatMap( ( stage ) => SKIPPED_FIELDS[ stage ].map( ( f ) => [ f, saved[ f ] ] ) ) );
	const gaps = ( saved.gaps || [] ).filter( ( g ) => skip.includes( g.stage ) );
	return { ...record, ...kept, gaps: [ ...record.gaps, ...gaps ], notices: { ...record.notices, blockedHosts: mergeBlocked( [ ...( saved.notices?.blockedHosts ?? [] ), ...record.notices.blockedHosts ] ) } };
}

// The record's skeleton entries once a `--surfaces` run has read some surfaces again: every saved entry in its saved order, the read
// surfaces' own entries from this run (a surface the saved record lacked comes last), the rest as saved.
export function withKeptSkeletons( read, { saved, kept } ) {
	const order = [ ...Object.keys( saved ), ...Object.keys( read ).filter( ( k ) => ! ( k in saved ) ) ];
	return Object.fromEntries( order.filter( ( k ) => k in read || k in kept ).map( ( k ) => [ k, k in read ? read[ k ] : kept[ k ] ] ) );
}

// Stage 1. Returns the exit code; every line goes to `log`.
export async function runIntake( o, { log = ( l ) => process.stderr.write( `${ l }\n` ) } = {} ) {
	const t0 = Date.now();
	const at = pathsFor( o.repo, o.client );
	// Every line carries the seconds since the run began; the worker's lines (lib/intake-run-worker.mjs) carry the same clock.
	const say = ( l ) => log( `[intake] [+${ ( ( Date.now() - t0 ) / 1000 ).toFixed( 1 ) }s] ${ l }` );
	const echo = ( l ) => log( `[intake] ${ l }` );
	let manifest;
	try {
		manifest = recheckManifest( at.folder );
	} catch ( e ) {
		say( `manifest re-check FAILED for ${ at.folder }: ${ e.message }` );
		return 1;
	}
	say( `manifest re-check: schema_version ${ manifest.schemaVersion }, ${ manifest.files.length } files, hash ${ manifest.manifestHash.slice( 0, 16 ) } (${ secs( Date.now() - t0 ) })` );
	const harPath = at.replay( manifest.manifestHash );
	if ( ! o.record && ! fs.existsSync( harPath ) ) {
		say( `no replay file ${ harPath } for this export: run again with --record to record it (fonts, stock images and the pinned runtime scripts)` );
		return 1;
	}
	const m = readJson( path.join( at.folder, 'MANIFEST.json' ) );
	// The inputs are hashed before the worker reads any of them, so a draft edited during the run leaves a stale record.
	const hashed = sourcesOf( at.folder );
	const reader = recordReader( 'intake.json' );
	const work = fs.mkdtempSync( path.join( os.tmpdir(), 'sgs-intake-' ) );
	let keep = { saved: {}, kept: {} };
	if ( o.surfaces ) {
		try {
			keep = keptSurfaces( at, o.surfaces, hashed );
		} catch ( e ) {
			say( `--surfaces refused: ${ e.message }` );
			fs.rmSync( work, { recursive: true, force: true } );
			return 1;
		}
		say( `--surfaces ${ o.surfaces.join( ',' ) }: those surfaces are read again; the other ${ Object.keys( keep.kept ).length } keep their saved skeletons` );
	}
	const plan = rereadPlan( { at, o, hashed } );
	o.surfaces && say( plan.skip.length
		? `--surfaces: ${ plan.skip.join( ' and ' ) } are not read again; the saved intake.json taken on ${ String( plan.saved.takenOn ).slice( 0, 10 ) } holds them (--all-stages reads every stage)`
		: `--surfaces: every stage runs (${ plan.why })` );
	const job = { t0, skipStages: plan.skip, reuse: plan.skip.length ? { notDefects: plan.saved.notDefects } : null, manifestHash: manifest.manifestHash, defectsFile: at.defects, rerunDefects: o.rerunDefects, repo: o.repo, client: o.client, folder: at.folder, sources: hashed, entry: m.entry_drafts?.[ 0 ], harPath, record: o.record, widths: o.widths, surfaces: o.surfaces, inventoriesDir: at.inventories, factsFile: at.facts, runtimeSha: m.runtime_sha256 ?? 'none', progressFile: path.join( work, 'progress.log' ), blocksFile: path.join( work, 'look-blocks.json' ), outFile: path.join( work, 'result.json' ) };
	fs.mkdirSync( at.inventories, { recursive: true } );
	fs.writeFileSync( path.join( work, 'job.json' ), JSON.stringify( job ) );
	fs.writeFileSync( job.progressFile, '' );
	say( 'secret-free worker: starting (allowlisted environment; the worker refuses to start with a secret variable)' );
	const stop = tail( job.progressFile, echo );
	// The skeleton stage names the blocks whose site looks the record's skeletons read; the looks are built beside the stages
	// still running (the draft defects take most of a from-blank run and need none), so refreshIntakeSkeletons finds them current.
	const ahead = lookBuilder( job.blocksFile, o, say );
	let result;
	try {
		await runIsolated( WORKER, [ path.join( work, 'job.json' ) ], { cwd: work, timeout: 6 * 3600 * 1000 } );
		result = readJson( job.outFile );
	} catch ( e ) {
		ahead.stop();
		stop();
		say( `the worker FAILED: ${ e.message }` );
		fs.rmSync( work, { recursive: true, force: true } );
		return 1;
	}
	stop();
	const looksReady = ahead.finish();
	fs.rmSync( work, { recursive: true, force: true } );
	let lapAt = Date.now();
	const lap = ( what ) => {
		say( `${ what }: done in ${ secs( Date.now() - lapAt ) }` );
		lapAt = Date.now();
	};
	lap( 'worker result read' );
	await looksReady;
	lap( 'site looks built ahead (waited for)' );
	const built = buildRecord( { client: o.client, takenOn: new Date().toISOString(), manifest, result, sources: hashed } );
	const { attempts } = built;
	let { record } = built;
	plan.skip.length && ( record = withSavedStages( record, plan ) );
	record = { ...record, rereadBasis: plan.skip.length ? plan.saved.rereadBasis : plan.basis };
	// The code that read the record (lib/record-reader.mjs); a partial re-read brings no kept surface up to date.
	const kept = Object.keys( keep.kept ).length;
	const read = readerAfterRun( { reader, kept, saved: kept ? readJson( at.intake ).sources?.reader : null } );
	record = { ...record, sources: { ...hashed, ...( read ? { reader: read } : {} ) } };
	// The skeleton rows of the surfaces this run did not read are proposed again below from their saved inventories, with the read ones.
	const readAgain = Object.keys( record.skeletons );
	o.surfaces && ( record = { ...record, skeletons: withKeptSkeletons( record.skeletons, keep ) } );
	// The skeleton rows proposed once more from the inventories this run saved, now the motion inventory is known (a
	// marquee is recognised by its recorded loop): the rows `--rerun-skeletons` gives, so both paths agree.
	const fw = openDb();
	try {
		record = refreshIntakeSkeletons( { intake: record, client: o.client, db: fw, repo: o.repo, only: o.surfaces ? readAgain : null, allowMissingPaint: o.allowMissingPaint } ).intake;
	} catch ( e ) {
		const error = `the motion-aware skeleton pass failed (${ e.message.split( '\n' )[ 0 ] }); the run's own skeleton rows are kept, so motion-dependent rules (a marquee) did not apply`;
		say( error );
		record = { ...record, gaps: [ ...( record.gaps || [] ), { construct: 'skeleton-refresh', draftId: o.client, error, stage: 'skeletons' } ] };
	} finally {
		fw.close();
	}
	lap( 'skeleton refresh' );
	let previous = null;
	if ( fs.existsSync( at.intake ) ) {
		try {
			previous = readJson( at.intake );
		} catch ( e ) {
			say( `the previous intake.json does not parse (${ e.message }); no marks are carried` );
		}
	}
	if ( previous && fs.existsSync( at.review ) ) {
		const kept = withUnappliedMarks( previous, fs.readFileSync( at.review, 'utf8' ), { day: fs.statSync( at.review ).mtime.toISOString().slice( 0, 10 ) } );
		previous = kept.intake;
		if ( kept.carried.length ) {
			say( `review.md: ${ kept.carried.length } mark(s) not yet applied are carried (${ kept.carried.slice( 0, 5 ).join( ', ' ) }${ kept.carried.length > 5 ? ', …' : '' })` );
		}
		if ( kept.refused.length ) {
			say( `review.md: ${ kept.refused.length } mark(s) --apply-review would refuse are not carried: ${ kept.refused.join( '; ' ) }` );
		}
		if ( kept.acceptAll.length ) {
			say( `review.md: Accept all was ticked in ${ kept.acceptAll.join( ', ' ) }; a tick is not carried, so tick it again in the new review.md` );
		}
	}
	lap( 'previous marks read' );
	// The draft catalogue (FR-48-92) from the page map this run proposed: catalogue.json, and its summary for the review.
	const cat = writeCatalogue( { repo: o.repo, client: o.client, rows: record.pageMap, intake: previous, log: say } );
	if ( cat.code ) {
		return 1;
	}
	record.catalogue = cat.summary;
	lap( 'catalogue' );
	// The fact record this run wrote (job.factsFile): the effect rows are read with its template.
	const template = factTemplate( at.facts );
	missingFacts( record, template ) && say( NO_FACTS_NOTICE );
	const carried = carryOver( previous, record, { template } );
	record.review = carried.review;
	lap( 'marks carried' );
	carried.realigned.length && say( `review: ${ carried.realigned.length } mark(s) followed their element to a renumbered row: ${ carried.realigned.slice( 0, 5 ).join( '; ' ) }${ carried.realigned.length > 5 ? '; ...' : '' }` );
	carried.refused.length && say( `review: ${ carried.refused.length } mark(s) NOT carried (the element changed or is gone): ${ carried.refused.join( '; ' ) }` );
	const problems = recordProblems( record );
	if ( problems.length ) {
		say( `intake.json does NOT validate, nothing written:\n${ problems.map( ( p ) => `  - ${ p }` ).join( '\n' ) }` );
		return 1;
	}
	lap( 'record validated' );
	fs.mkdirSync( at.dir, { recursive: true } );
	previous && fs.copyFileSync( at.intake, at.prev );
	fs.writeFileSync( at.intake, `${ JSON.stringify( record, null, 1 ) }\n` );
	fs.writeFileSync( at.review, renderReview( record, { template } ) );
	lap( 'intake.json and review.md written' );
	const mapKept = ! writeProposedPageMap( at, `${ JSON.stringify( record.pageMap, null, 2 ) }\n` ).written;
	mapKept && say( `${ path.relative( o.repo, at.pageMap ) } is confirmed, so this run leaves it as it is (the new proposal is in intake.json; --apply-review replaces it)` );
	const counts = sectionCounts( record, { template } );
	const p = result.parts;
	const sk = p.skeletons?.collapse?.skeletons ?? [ 0, 0 ];
	say( `collapsed: skeleton rows ${ sk[ 0 ] } -> ${ p.skeletons?.collapse?.skeletonsWithinSurfaces ?? 0 } within surfaces -> ${ sk[ 1 ] } across surfaces, flag rows ${ ( p.flags?.collapse?.flags ?? [ 0, 0 ] ).join( ' -> ' ) }, missing-feature rows ${ ( p[ 'missing features' ]?.collapse?.missing ?? [ 0, 0 ] ).join( ' -> ' ) }` );
	say( `review rows: ${ Object.entries( counts ).map( ( [ t, n ] ) => `${ t } ${ n }` ).join( ', ' ) }; carried marks ${ carried.review.filter( ( r ) => r.mark ).length }, changed ${ carried.changed.length }` );
	say( `${ o.client }: wrote ${ path.relative( o.repo, at.intake ) }, review.md (${ Object.values( counts ).reduce( ( a, b ) => a + b, 0 ) } rows) and ${ path.relative( o.repo, at.pageMap ) } in ${ secs( Date.now() - t0 ) }; census ${ p.census?.census?.pass ? 'pass' : 'FAIL' }; ${ record.gaps.length } gap rows; ${ record.notices.blockedHosts.length } blocked requests; proxy attempts ${ attempts }` );
	return 0;
}

// The confirmed page map: `drop`ped rows removed, `edit:<field>=<value>` marks applied ("null" or empty clears parent
// and template).
export function confirmedPageMap( intake ) {
	const ids = reviewRows( intake ).filter( ( r ) => 'page-map' === r.rowType ).map( ( r ) => r.rowId );
	const marks = new Map( ( intake.review || [] ).map( ( r ) => [ r.rowId, r.mark ] ) );
	return intake.pageMap.flatMap( ( row, i ) => {
		const mark = marks.get( ids[ i ] ) ?? null;
		if ( 'drop' === mark ) {
			return [];
		}
		const e = /^edit:([A-Za-z]+)=(.*)$/.exec( mark || '' );
		if ( ! e ) {
			return [ row ];
		}
		const value = [ 'parent', 'template' ].includes( e[ 1 ] ) && [ '', 'null' ].includes( e[ 2 ] ) ? null : e[ 2 ];
		return [ { ...row, [ e[ 1 ] ]: value } ];
	} );
}

// --apply-review --go-through, after intake.json is written: lists the rows with no proposal to take in
// build/intake/go-through-open.json (a sectioned apply replaces its own sections' entries and keeps the other
// sections' as they were), sets review.md's "Taken by default" line (nothing else in the file changes) and says how
// many rows took a default and how many are open.
function writeGoThrough( at, res, o, today, say ) {
	let kept = [];
	if ( o.sections && fs.existsSync( at.goThroughOpen ) ) {
		try {
			kept = ( readJson( at.goThroughOpen ).rows || [] ).filter( ( r ) => ! o.sections.includes( r.rowType ) );
		} catch {
			kept = [];
		}
	}
	const rows = [ ...kept, ...res.open ];
	const file = {
		client: o.client, writtenOn: today,
		note: '--apply-review --go-through marked every other row with its proposal (review entries with by: "go-through"); these rows had no proposal to take, so they carry no mark and the run did not stop for them. `downstream` is what the route does with each today. Mark a row in review.md and apply again to settle it.',
		count: rows.length, rows,
	};
	fs.writeFileSync( at.goThroughOpen, `${ JSON.stringify( file, null, 1 ) }
` );
	fs.writeFileSync( at.review, withDefaultsLine( fs.readFileSync( at.review, 'utf8' ), res.intake, { template: factTemplate( at.facts ) } ) );
	const byType = ( list ) => [ ...list.reduce( ( m, r ) => m.set( r.rowType, ( m.get( r.rowType ) || 0 ) + 1 ), new Map() ) ].map( ( [ t, n ] ) => `${ t } ${ n }` ).join( ', ' );
	const types = new Map( res.intake.review.map( ( r ) => [ r.rowId, r.rowType ] ) );
	say( `go-through: ${ res.taken.length } rows took their proposal as a default mark (by: go-through${ res.taken.length ? `; ${ byType( res.taken.map( ( id ) => ( { rowType: types.get( id ) } ) ) ) }` : '' }); ${ res.open.length } rows had no proposal to take and are open${ res.open.length ? ` (${ byType( res.open ) })` : '' }, listed in ${ path.relative( o.repo, at.goThroughOpen ) } (${ rows.length } in the file)` );
}

// --apply-review. Returns the exit code. Bean's confirmed skeleton choices (intake-run-finalise.mjs::reviewDecisions)
// go into sites/<client>/build/skeleton/decisions.json; `knownBlock` (default: the framework DB, read-only) must know
// every block they name, or nothing is written.
export function applyIntakeReview( o, { log = ( l ) => process.stderr.write( `${ l }\n` ), today = isoDay(), knownBlock = null } = {} ) {
	const at = pathsFor( o.repo, o.client );
	const say = ( l ) => log( `[intake --apply-review] ${ l }` );
	for ( const f of [ at.intake, at.review ] ) {
		if ( ! fs.existsSync( f ) ) {
			say( `${ f } is missing: run the intake first` );
			return 1;
		}
	}
	const res = applyReview( readJson( at.intake ), fs.readFileSync( at.review, 'utf8' ), { today, sections: o.sections, goThrough: o.goThrough, template: factTemplate( at.facts ) } );
	if ( res.problems.length || res.missing.length ) {
		say( `review.md is not complete, nothing written:\n${ [ ...res.problems, ...res.missing.map( ( r ) => `row ${ r.rowId } (${ r.rowType }) needs a mark: ${ r.why }` ) ].map( ( p ) => `  - ${ p }` ).join( '\n' ) }` );
		return 1;
	}
	// A palette-only record (lib/intake-palette-into.mjs) holds no page map or skeleton rows: its marks are written as they are.
	// A sectioned apply (--section) writes the marks of its sections only: the confirmed page map is written only when the
	// page-map section is named and Bean's skeleton choices only when the skeleton-block section is.
	if ( o.sections && ! res.intake.paletteOnly ) {
		const problems = recordProblems( res.intake );
		if ( problems.length ) {
			say( `the marked record does not validate, nothing written:\n${ problems.map( ( p ) => `  - ${ p }` ).join( '\n' ) }` );
			return 1;
		}
		if ( o.sections.includes( 'page-map' ) || o.sections.includes( 'skeleton-block' ) ) {
			say( '--section with page-map or skeleton-block: run --apply-review without --section to confirm the page map and skeleton choices' );
			return 1;
		}
		fs.writeFileSync( at.intake, `${ JSON.stringify( res.intake, null, 1 ) }\n` );
		const n = res.intake.review.filter( ( r ) => o.sections.includes( r.rowType ) && null !== r.mark ).length;
		say( `${ o.client }: ${ n } rows of ${ o.sections.join( ', ' ) } marked (dated ${ today }); every other row and its mark is as it was` );
		o.goThrough && writeGoThrough( at, res, o, today, say );
		return 0;
	}
	if ( res.intake.paletteOnly ) {
		fs.writeFileSync( at.intake, `${ JSON.stringify( res.intake, null, 1 ) }\n` );
		say( `${ o.client }: ${ res.intake.review.filter( ( r ) => null !== r.mark ).length } palette rows marked (dated ${ today }); the record is palette-only, so no page map or skeleton choices are written` );
		o.goThrough && writeGoThrough( at, res, o, today, say );
		return 0;
	}
	// The confirmed map keeps each row's WordPress id the site build wrote into the current page-map.json (by row key,
	// as `--page-map` does); a row holding an id that the confirmed map would lose stops the write unless Bean dropped it.
	const current = fs.existsSync( at.pageMap ) ? readJson( at.pageMap ) : [];
	const pageMap = carryIds( confirmedPageMap( res.intake ), Array.isArray( current ) ? current : [] );
	const marks = new Map( ( res.intake.review || [] ).filter( ( r ) => 'page-map' === r.rowType ).map( ( r ) => [ r.rowId, r.mark ] ) );
	const ajv = loadAjv();
	const problems = [ ...recordProblems( res.intake, ajv ), ...pageMapProblems( pageMap, ajv ).map( ( p ) => `confirmed page map ${ p }` ),
		...lostIds( Array.isArray( current ) ? current : [], pageMap, marks ).map( ( g ) => `confirmed page map loses the WordPress id of ${ g }; mark that row drop to remove it` ) ];
	const decisions = reviewDecisions( res.intake, today, savedElements( o.repo, o.client ) );
	if ( decisions.length ) {
		const db = knownBlock ? null : dbKnownBlock();
		try {
			const known = knownBlock || db.known;
			decisions.filter( ( d ) => d.choice.block && ! known( d.choice.block ) ).forEach( ( d ) => problems.push( `skeleton ${ d.surface } ${ d.element.key }: ${ d.choice.block } is not a block in the framework database` ) );
		} finally {
			db?.close();
		}
	}
	if ( problems.length ) {
		say( `the marked record does not validate, nothing written:\n${ problems.map( ( p ) => `  - ${ p }` ).join( '\n' ) }` );
		return 1;
	}
	fs.writeFileSync( at.intake, `${ JSON.stringify( res.intake, null, 1 ) }\n` );
	const file = decisionsFile( o.repo, o.client );
	const saved = recordReviewDecisions( decisions, file );
	writeConfirmedPageMap( at, `${ JSON.stringify( pageMap, null, 2 ) }\n`, today );
	const dropped = res.intake.pageMap.length - pageMap.length;
	say( `${ o.client }: ${ res.intake.review.filter( ( r ) => null !== r.mark ).length } rows marked (dated ${ today }); page-map.json confirmed with ${ pageMap.length } rows${ dropped ? ` (${ dropped } dropped)` : '' }; ${ saved } skeleton choices saved to ${ path.relative( o.repo, file ) } (block:<slug> marks and accepted finaliser picks)` );
	o.goThrough && writeGoThrough( at, res, o, today, say );
	return 0;
}
