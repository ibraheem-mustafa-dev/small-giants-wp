#!/usr/bin/env node
// The group sweep (Bean's rule of 2026-12-21: at the START of a group of surfaces one sweep covers every visible aspect without prompting, and at the END
// the same sweep checks everything). It reads every surface of a group of a client's clone against the client's Claude Design draft, and writes a coverage
// matrix: surface x state x width cells with their difference counts, the breakpoint list with SGS alignment and how the route handled each, the motion
// rows, the vocabulary states, and every cell that is neither read nor marked not applicable.
//   node scripts/computed-route/tools/sweep-matrix.mjs <client> --site <scratch copy | url> --records <build dir> --out <dir>
//        [--surfaces a,b,c | --group header] [--widths 375,768,1024,1440,1920] [--parallel n] [--pages n] [--reuse] [--check] [--no-run]
// A group is named by --surfaces, or by --group header (the surfaces whose saved tree is a site header, a nav drawer or a mega menu: surfaces.json `tree`).
// The comparison engine is tools/clone-ledger.mjs, looped by tools/ledger-run-all.mjs, which this runs twice: once at the fixed widths (and 1 px either
// side of every draft flip) in every state (rest or open, the walker's states, the surface's expanders opened, scrolled, hover, focus, active, the entrances
// sampled), once at the flip widths in the first state. --reuse reads the ledgers already under <out>/ledger and <out>/flips; --no-run is --reuse that fails
// when they are not there. Writes <out>/matrix.json and <out>/MATRIX.md: both are replaced as the sweep starts by ones marked NOT COMPLETE (the last complete
// pair kept as *.previous.*), so a sweep that stops partway says so. tools/act-check.mjs (what a press and a scroll do, what a control paints, the declared line
// widths) runs with it where a site header is read, and its rows are differences too. Exit 0; with --check 1 when a cell is missing or a difference is not on the client's accepted list
// (lib/sweep-verdict.mjs), 2 usage.
// Reads only: the site is viewed, never written (the ledger's own rule).
import fs from 'fs';
import { SLOT_DIR_VAR } from '../lib/page-slots.mjs';
import path from 'path';
import { spawn, execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { stateRows } from '../lib/state-vocab.mjs';
import { stateMap, diffReasons } from '../lib/state-map.mjs';
import { loadReasons } from '../lib/state-map-io.mjs';
import { rootComponentOf } from '../lib/draft-branches-io.mjs';
import { drawnKeys } from '../lib/fill-motion.mjs';
import { templateKeyOf } from '../lib/fact-key.mjs';
import { draftFlips, handledBy, flipReadWidths, surfaceScIfKeys } from '../lib/sweep-breakpoints.mjs';
import { BASE_WIDTHS, sweepWidths, missingFamilies, VOCABULARY_FAMILIES, stateCells, vocabularyRows, flipCells, motionCells, propertyCells, missingCells, matrixMarkdown, statusEvidence, conditionShown, surfacesWithoutLedger, staleBuild, copyLevel } from '../lib/sweep-matrix.mjs';
import { visibleCells, visibleRows, rankLedgerRows } from '../lib/sweep-visible.mjs';
import { motionRows, splitAccepted, verdict } from '../lib/sweep-verdict.mjs';
import { beginSweep, setAsideLedgers } from '../lib/sweep-files.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const argv = process.argv.slice( 2 );
const flag = ( n, d = null ) => ( -1 === argv.indexOf( n ) ? d : argv[ argv.indexOf( n ) + 1 ] );
const client = argv[ 0 ] && ! argv[ 0 ].startsWith( '--' ) ? argv[ 0 ] : null;
if ( ! client || ! flag( '--site' ) || ! flag( '--records' ) || ! flag( '--out' ) || ! ( flag( '--surfaces' ) || flag( '--group' ) ) ) {
	console.error( 'usage: sweep-matrix.mjs <client> --site <scratch copy | url> --records <build dir> --out <dir> (--surfaces a,b,c | --group header) [--widths 375,...] [--parallel n] [--reuse | --no-run] [--check]' );
	process.exit( 2 );
}
const records = path.resolve( flag( '--records' ) );
const out = path.resolve( flag( '--out' ) );
const site = flag( '--site' );
const readJson = ( f ) => JSON.parse( fs.readFileSync( f, 'utf8' ) );
// A ledger a run left empty or cut short (a disk that filled mid-write) is read as no ledger: the surface is read again, and counts as missing if it still has none.
const readable = ( f ) => {
	try {
		return fs.existsSync( f ) && ( JSON.parse( fs.readFileSync( f, 'utf8' ) ), true );
	} catch {
		return false;
	}
};
const maybe = ( f ) => ( readable( f ) ? readJson( f ) : null );
const manifest = readJson( path.join( records, 'surfaces.json' ) );
const intake = maybe( path.join( records, 'intake', 'intake.json' ) );
const facts = maybe( path.join( records, 'intake', 'facts.json' ) );
const divergences = maybe( path.join( records, 'qa', 'divergences.json' ) ) ?? [];

// The group: named surfaces, or every surface whose saved tree is a header, a nav drawer or a mega menu.
const GROUPS = { header: /^trees\/sgs_(?:header|drawer|mega_menu)\// };
const group = flag( '--group' );
if ( group && ! GROUPS[ group ] ) {
	console.error( `--group ${ group } is not defined (${ Object.keys( GROUPS ).join( ', ' ) }); name the surfaces with --surfaces a,b,c` );
	process.exit( 2 );
}
const named = flag( '--surfaces' ) ? flag( '--surfaces' ).split( ',' ) : Object.keys( manifest ).filter( ( s ) => GROUPS[ group ].test( String( manifest[ s ]?.tree ?? '' ) ) );
const unknown = named.filter( ( s ) => ! manifest[ s ] );
if ( ! named.length || unknown.length ) {
	console.error( `the group has ${ named.length ? '' : 'no surfaces; ' }${ unknown.length ? `surfaces with no manifest entry: ${ unknown.join( ', ' ) }` : '' }` );
	process.exit( 2 );
}
// From here the folder holds an unfinished sweep until the last line writes the result over the marker.
beginSweep( out, `${ client } ${ group ?? named.join( ' ' ) }` );
// A surface the route has not built on this copy (no skeleton inventory) is not read, and is one missing cell naming it: the sweep builds nothing.
const notBuilt = named.filter( ( s ) => ! fs.existsSync( path.join( records, 'skeleton', `${ s }.inventory.json` ) ) );
const surfaces = named.filter( ( s ) => ! notBuilt.includes( s ) );
if ( ! surfaces.length ) {
	console.error( `no surface of the group has a skeleton inventory: ${ notBuilt.join( ', ' ) }` );
	process.exit( 2 );
}
// The latest commit to the code that builds a page (the route's lib and data, less the reading tools of the ledger and the sweep, which change what is measured and never what is built).
const codeStamp = () => {
	try {
		const [ commit, at ] = execFileSync( 'git', [ 'log', '-1', '--format=%H %ct', '--', '.', ':(exclude)lib/ledger-*', ':(exclude)lib/sweep-*', ':(exclude)lib/act-*', ':(exclude)lib/page-slots.mjs', ':(exclude)tools', ':(exclude)tests', ':(exclude)README.md' ], { cwd: path.join( HERE, '..' ), encoding: 'utf8' } ).trim().split( ' ' );
		return commit ? { commit, at: Number( at ) * 1000 } : null;
	} catch {
		return null;
	}
};
const code = codeStamp();
const mtime = ( f ) => ( fs.existsSync( f ) ? fs.statSync( f ).mtimeMs : null );
const staleLines = surfaces.map( ( s ) => {
	const root = path.join( records, 'qa', 'fill', s );
	const dir = ! fs.existsSync( root ) ? null : fs.readdirSync( root ).sort().reverse().map( ( d ) => path.join( root, d, 'fill-report.json' ) ).find( ( f ) => fs.existsSync( f ) );
	return staleBuild( { surface: s, fillAt: dir ? mtime( dir ) : null, applyAt: mtime( path.join( records, 'qa', 'apply', `${ s }.plan.json` ) ), code } );
} ).filter( Boolean );
staleLines.forEach( ( l ) => console.error( `STALE ${ l }` ) );
const vocab = stateRows();
const absent = missingFamilies( vocab );
if ( absent.length ) {
	console.error( `the framework DB's states table names no ${ absent.join( ', ' ) }: the sweep's state list and the table disagree` );
	process.exit( 2 );
}

// What each surface draws and what the route did with it.
const kindOf = ( s ) => String( manifest[ s ].tree ?? '' ).split( '/' )[ 1 ]?.replace( /^sgs_/, '' ) ?? 'surface';
const latest = ( s ) => {
	const root = path.join( records, 'qa', 'fill', s );
	return ! fs.existsSync( root ) ? undefined : fs.readdirSync( root ).sort().reverse().map( ( d ) => path.join( root, d ) ).find( ( d ) => fs.existsSync( path.join( d, 'fill-report.json' ) ) );
};
const info = {};
for ( const s of surfaces ) {
	const fill = latest( s );
	const inventory = readJson( path.join( records, 'skeleton', `${ s }.inventory.json` ) );
	const rootComponent = rootComponentOf( intake, manifest[ s ].draftIndex );
	const drawn = drawnKeys( inventory, rootComponent );
	const dcs = [ ...new Set( [ ...drawn ].map( ( k ) => k.slice( 0, k.lastIndexOf( '/' ) ) ) ) ];
	const report = fill ? readJson( path.join( fill, 'fill-report.json' ) ) : { writes: [] };
	const steps = fill && fs.existsSync( path.join( fill, 'breakpoints.json' ) ) ? readJson( path.join( fill, 'breakpoints.json' ) ) : [];
	const flips = draftFlips( { intake: intake?.breakpoints ?? [], drafts: dcs.map( ( d ) => `${ d }.dc.html` ), steps, facts: facts?.elements ?? null, scIfKeys: surfaceScIfKeys( inventory, rootComponent ) } )
		.map( ( f ) => ( { ...f, handled: handledBy( f, { writes: report.writes || [], divergences, surface: s } ) } ) );
	info[ s ] = { fill, inventory, rootComponent, drawn, dcs, flips };
}
const allFlips = new Map();
for ( const s of surfaces ) {
	for ( const f of info[ s ].flips ) {
		const row = allFlips.get( f.flip ) ?? allFlips.set( f.flip, { flip: f.flip, range: f.range, sources: [], aligned: f.aligned, tier: f.tier, distance: f.distance, perSurface: {} } ).get( f.flip );
		row.sources.push( ...f.sources.map( ( x ) => ( { ...x, surface: s } ) ) );
		row.perSurface[ s ] = f.handled;
		row.range = [ Math.min( row.range[ 0 ], f.range[ 0 ] ), Math.max( row.range[ 1 ], f.range[ 1 ] ) ];
	}
}
const breakpoints = [ ...allFlips.values() ].sort( ( a, b ) => a.flip - b.flip ).map( ( b ) => ( { ...b, handled: { how: [ ...new Set( Object.values( b.perSurface ).map( ( h ) => h.how ) ) ].join( ' / ' ), evidence: Object.entries( b.perSurface ).map( ( [ s, h ] ) => `${ s }: ${ h.evidence }` ).join( '; ' ) } } ) );
const baseWidths = flag( '--widths' ) ? flag( '--widths' ).split( ',' ).map( Number ) : BASE_WIDTHS;
const widths = sweepWidths( breakpoints, baseWidths );
// A value step the sweep only bracketed (an interval wider than a pixel) is bisected to the pixel on each side: the run holding both edges reads it, so the flip run reads those edges even where a fixed width also holds them.
const bracketed = breakpoints.filter( ( b ) => b.range[ 1 ] - b.range[ 0 ] > 1 ).map( ( b ) => b.range );
const edges = new Set( bracketed.flat() );
const flipWidths = flipReadWidths( breakpoints ).filter( ( w ) => ! baseWidths.includes( w ) || edges.has( w ) );

// The ledger runs.
const runOnce = ( dir, args, only ) => new Promise( ( resolve ) => {
	fs.mkdirSync( dir, { recursive: true } );
	const p = spawn( process.execPath, [ path.join( HERE, 'ledger-run-all.mjs' ), client, '--site', site, '--records', records, '--out', dir, '--only', only.join( ',' ), ...( flag( '--parallel' ) ? [ '--parallel', flag( '--parallel' ) ] : [ '--parallel', '2' ] ), ...( flag( '--pages' ) ? [ '--pages', flag( '--pages' ) ] : [] ), ...args ], { stdio: [ 'ignore', 'pipe', 'pipe' ], env: { ...process.env, [ SLOT_DIR_VAR ]: slotDir } } );
	let log = '';
	p.stdout.on( 'data', ( d ) => ( log += d ) );
	p.stderr.on( 'data', ( d ) => ( log += d ) );
	p.on( 'close', ( code ) => resolve( { code, log } ) );
} );
// A surface whose read ended without a ledger (a page load that stalled on a machine shared with other runs) is read once more, alone; a second failure stays missing.
const runAll = async ( dir, args, these ) => {
	const first = await runOnce( dir, args, these );
	const again = surfacesWithoutLedger( these, dir, readable );
	// A failed read's log is kept beside the second try's, so its reason can be read.
	again.forEach( ( s ) => fs.existsSync( path.join( dir, `${ s }.log` ) ) && fs.copyFileSync( path.join( dir, `${ s }.log` ), path.join( dir, `${ s }.first.log` ) ) );
	if ( ! again.length ) {
		return first;
	}
	const second = await runOnce( dir, args, again );
	return { code: second.code, log: `${ first.log }\nretried ${ again.join( ', ' ) }\n${ second.log }` };
};
// A surface that needs a basket is read with the basket answered in the browser (--mock-basket), never primed: the sweep writes nothing to a site.
const basketArgs = [ '--mock-basket', flag( '--mock-basket' ) || '2' ];
const mainDir = path.join( out, 'ledger' );
// The pages the ledger runs hold open at once, shared between all their processes (lib/page-slots.mjs, --pages).
const slotDir = path.join( out, '.slots' );
fs.rmSync( slotDir, { recursive: true, force: true } );
const flipDir = path.join( out, 'flips' );
// A drawer copy of a panel (surfaces.json `versionOf`) draws nothing until the drawer's level is opened, which the drawer's own read opens and compares:
// each opened state is read once for the group. One no drawer of the group holds is read on its own.
const drawers = surfaces.filter( ( s ) => 'drawer' === kindOf( s ) );
const versions = drawers.length ? surfaces.filter( ( s ) => manifest[ s ].versionOf ) : [];
const heldBy = () => Object.fromEntries( versions.map( ( s ) => [ s, copyLevel( manifest[ s ].versionOf, drawers.map( ( d ) => ( { surface: d, ledger: maybe( path.join( mainDir, d, 'ledger.json' ) ) } ) ) ) ] ).filter( ( [ , held ] ) => held ) );
const own = surfaces.filter( ( s ) => ! versions.includes( s ) );
const have = ( dir ) => surfaces.every( ( s ) => heldBy()[ s ] || readable( path.join( dir, s, 'ledger.json' ) ) );
const actDir = path.join( out, 'act' );
// A sweep that reads a site header also reads what only doing shows (tools/act-check.mjs); its own verdict is not read (its rows are, below).
const acts = surfaces.some( ( s ) => String( manifest[ s ]?.tree ?? '' ).startsWith( 'trees/sgs_header/' ) );
const actRun = () => new Promise( ( resolve ) => {
	const p = spawn( process.execPath, [ path.join( HERE, 'act-check.mjs' ), client, '--site', site, '--records', records, '--out', actDir ], { stdio: [ 'ignore', 'inherit', 'inherit' ] } );
	p.on( 'close', resolve );
} );
if ( ! argv.includes( '--reuse' ) && ! argv.includes( '--no-run' ) ) {
	setAsideLedgers( [ mainDir, flipDir, actDir ], surfaces );
	const mainArgs = [ '--widths', baseWidths.join( ',' ), '--focus-active', '--expand', '--scrolled', '--motion', '--cart', '--visible', ...basketArgs ];
	const flipArgs = [ '--widths', flipWidths.join( ',' ), '--states', 'rest,open', '--no-hover', '--visible', ...basketArgs, ...( bracketed.length ? [ '--bisect', bracketed.map( ( r ) => r.join( '-' ) ).join( ',' ) ] : [] ) ];
	const both = ( these ) => Promise.all( [ runAll( mainDir, mainArgs, these ), ...( flipWidths.length ? [ runAll( flipDir, flipArgs, these ) ] : [] ) ] );
	const said = ( runs ) => runs.forEach( ( r ) => console.error( r.log.split( '\n' ).filter( ( l ) => /surfaces,|FAILED/.test( l ) ).join( '\n' ) ) );
	said( await both( own ) );
	const loose = versions.filter( ( s ) => ! heldBy()[ s ] );
	loose.length && said( await both( loose ) );
	// Alone, after the ledgers: its timings are read on a quiet machine and no more than two browsers read the site at once.
	acts && await actRun();
} else if ( argv.includes( '--no-run' ) && ! have( mainDir ) ) {
	console.error( `--no-run: no ledgers under ${ mainDir }` );
	process.exit( 2 );
}

// The cells.
const cells = [];
const surfaceRows = [];
const stateSummary = [];
const vocabulary = {};
const reasons = loadReasons();
// What a person reads first (lib/sweep-visible.mjs): the visible differences, then the rows a rule or a ruling keeps apart.
const reading = { noticed: [], hover: [], technical: [], accepted: [], motion: [], rest: {} };
const surfaceCell = ( surface, key, status, reason ) => cells.push( { surface, axis: 'surface', key, status, ...( reason ? { reason } : {} ) } );
const held = heldBy();
for ( const s of surfaces ) {
	if ( held[ s ] ) {
		const how = `the drawer copy of ${ manifest[ s ].versionOf }: ${ held[ s ].in }'s read opens its level "${ held[ s ].level }" and compares it there`;
		surfaceRows.push( { surface: s, kind: 'copy in another context', from: `${ held[ s ].in } expander levels`, status: 'read', reason: how } );
		cells.push( { surface: s, axis: 'surface', key: 'copy in the drawer', status: 'read', diffs: 0, compared: how } );
		continue;
	}
	const f = path.join( mainDir, s, 'ledger.json' );
	const ledger = maybe( f );
	const from = `${ manifest[ s ].draftIndex ?? '' } (${ info[ s ].dcs.join( ', ' ) })`;
	if ( ! ledger ) {
		surfaceRows.push( { surface: s, kind: kindOf( s ), from, status: 'missing', reason: `no ledger at ${ f } (the run failed: see ${ path.join( out, 'ledger', `${ s }.log` ) })` } );
		const said = ( () => {
			const lf = path.join( mainDir, `${ s }.log` );
			const lines = fs.existsSync( lf ) ? fs.readFileSync( lf, 'utf8' ).split( '\n' ).map( ( l ) => l.trim() ).filter( Boolean ) : [];
			return lines.filter( ( l ) => ! /MODULE_TYPELESS|Reparsing|type": "module"|trace-warnings/.test( l ) ).pop();
		} )();
		const unbuilt = ! said && ! fs.existsSync( path.join( records, 'qa', 'fill', s ) );
		surfaceCell( s, 'ledger', 'missing', `no ledger.json: the surface was not read${ said ? ` (${ said.slice( 0, 240 ) })` : unbuilt ? ' (no Fill run of this surface on this copy: no qa/fill folder, so the route has not built it here)' : '' }` );
		continue;
	}
	surfaceRows.push( { surface: s, kind: kindOf( s ), from, status: 'read', reason: null } );
	const flipLedger = maybe( path.join( flipDir, s, 'ledger.json' ) );
	cells.push( ...visibleCells( s, ledger, widths.filter( ( w ) => baseWidths.includes( w ) ) ) );
	// The flip widths are states read too.
	flipLedger && cells.push( ...visibleCells( s, flipLedger, widths.filter( ( w ) => ! baseWidths.includes( w ) ) ) );
	const ranked = rankLedgerRows( ledger, divergences, s );
	const seen = [ ...visibleRows( s, ledger ), ...( flipLedger ? visibleRows( s, { visible: Object.fromEntries( Object.entries( flipLedger.visible ?? {} ).map( ( [ st, byW ] ) => [ st, Object.fromEntries( Object.entries( byW ).filter( ( [ w ] ) => ! baseWidths.includes( Number( w ) ) ) ) ] ) ) } ) : [] ) ];
	reading.noticed.push( ...seen.filter( ( r ) => ! r.technical ) );
	reading.technical.push( ...seen.filter( ( r ) => r.technical ), ...ranked.technical.map( ( r ) => ( { ...r, surface: s } ) ) );
	reading.hover.push( ...ranked.hover.map( ( r ) => ( { ...r, surface: s } ) ) );
	reading.accepted.push( ...ranked.accepted.map( ( r ) => ( { ...r, surface: s } ) ) );
	reading.rest[ s ] = ranked.rest.length;
	reading.motion.push( ...motionRows( s, ledger ) );
	const overlay = 'open' === ledger.reads?.[ 0 ]?.state;
	cells.push( ...stateCells( s, ledger, widths.filter( ( w ) => baseWidths.includes( w ) ) ) );
	// A state the surface's own list (surfaces.json `states`, the state map of FR-48-13) names and no read of this sweep reaches.
	try {
		// Only the conditions on the surface's own elements are its own (the census holds every page's, and a draft with one component holds them all):
		// an sc-if is the surface's when it is a drawn element or an ancestor of one. Without the facts, the components the surface draws.
		const whole = stateMap( { surfaces: manifest, surface: s, intake, vocab } );
		const mine = new Set( [ ...info[ s ].drawn ] );
		for ( const dk of info[ s ].drawn ) {
			for ( let key = facts?.elements?.[ dk ]?.template?.parent ?? null, n = 0; key && n < 60 && ! mine.has( key ); n++ ) {
				mine.add( key );
				key = facts?.elements?.[ key ]?.template?.parent ?? null;
			}
		}
		const own = ( r ) => ( facts ? mine.has( `${ r.component }/${ String( r.id ).split( ':' ).pop() }` ) : info[ s ].dcs.includes( r.component ) );
		const map = { ...whole, scIf: whole.scIf.filter( own ), gaps: whole.gaps.filter( own ) };
		const missing = diffReasons( map, reasons, client ).missing;
		// A condition the state map cannot force is reached all the same when the surface's own first read shows the elements under it on the draft (a mega panel's
		// branch of the menu, shown while the panel is open): that read is the state.
		let reached = 0;
		missing.forEach( ( g ) => {
			const shown = conditionShown( { id: g.id, rootComponent: info[ s ].rootComponent, inventory: info[ s ].inventory, ledger } );
			shown && reached++;
			cells.push( shown
				? { surface: s, axis: 'state-map', key: g.id, status: 'read', diffs: 0, compared: `reached by the surface's own ${ shown.state } read: ${ shown.shown } of the ${ shown.under } elements under it are paired and shown on the draft at ${ shown.width }px` }
				: { surface: s, axis: 'state-map', key: g.id, status: 'missing', reason: `the state map has no way to reach this draft condition and states no reason: ${ g.reason }` } );
		} );
		cells.push( { surface: s, axis: 'state-map', key: 'draft conditions', status: 'read', diffs: 0, compared: `${ map.scIf.length } sc-if conditions of the draft: ${ Object.entries( map.scIf.reduce( ( o, r ) => ( { ...o, [ r.reach ]: ( o[ r.reach ] || 0 ) + 1 } ), {} ) ).map( ( [ k, n ] ) => `${ k } ${ n }` ).join( ', ' ) }; ${ map.gaps.length - missing.length } gaps carry a stated reason, ${ reached } are reached by the surface's own read` } );
	} catch ( e ) {
		cells.push( { surface: s, axis: 'state-map', key: 'draft conditions', status: 'not-applicable', reason: String( e.message ).slice( 0, 140 ) } );
	}
	cells.push( ...flipCells( s, info[ s ].flips, [ flipLedger, ledger ].filter( Boolean ) ) );
	const text = info[ s ].dcs.map( ( d ) => path.join( records, '..', '..', '..', manifest[ s ].draftDir ?? '', `${ d }.dc.html` ) ).concat( path.join( records, '..', '..', '..', manifest[ s ].draftDir ?? '', manifest[ s ].draftIndex ?? '' ) ).filter( ( x ) => fs.existsSync( x ) && fs.statSync( x ).isFile() ).map( ( x ) => fs.readFileSync( x, 'utf8' ) ).join( '\n' );
	const own = cells.filter( ( c ) => c.surface === s && [ 'element-state', 'state' ].includes( c.axis ) );
	const v = vocabularyRows( { surface: s, text, overlay, readNames: ledger.reads.map( ( r ) => r.state ), cells: own, vocab, status: statusEvidence( info[ s ].inventory.elements ) } );
	cells.push( ...v );
	vocabulary[ s ] = { applicable: v.filter( ( x ) => 'not-applicable' !== x.status ).length, read: v.filter( ( x ) => 'read' === x.status ).length, notApplicable: v.filter( ( x ) => 'not-applicable' === x.status ).map( ( x ) => x.key ), of: VOCABULARY_FAMILIES.length };
	const records_ = intake?.inventory?.animations?.records ?? [];
	cells.push( ...motionCells( s, { records: records_, drawn: info[ s ].drawn, ledger, rootComponent: info[ s ].rootComponent } ) );
	cells.push( ...propertyCells( s, ledger ) );
	for ( const rd of ledger.reads ) {
		stateSummary.push( { surface: s, state: rd.state, widths: rd.widths, diffs: rd.widths.map( ( w ) => ( { width: w, diffs: cells.find( ( c ) => c.surface === s && 'state' === c.axis && c.key === rd.state && c.width === w )?.diffs ?? 0 } ) ) } );
	}
}

// Surfaces the draft opens from the group's controls (a basket panel, a menu a header trigger opens) that no group surface draws.
const union = new Set( surfaces.flatMap( ( s ) => [ ...info[ s ].drawn ] ) );
const dcsAll = new Set( surfaces.flatMap( ( s ) => info[ s ].dcs ) );
for ( const r of intake?.inventory?.surfaces?.records ?? [] ) {
	if ( ! [ 'drawer', 'menu', 'modal', 'accordion', 'panel' ].includes( r.kind ) || ! dcsAll.has( r.dc ) || ! r.parent || ! r.id ) {
		continue;
	}
	const keys = [ r.template_tpl_id ].flat().filter( ( x ) => null != x ).map( ( id ) => `${ r.dc }/${ id }` );
	const opener = [ ...String( r.opened_by ?? '' ).matchAll( /on ([^:()]+):(\d+)/g ) ].map( ( m ) => `${ m[ 1 ].trim() }/${ m[ 2 ] }` );
	const named = /basket|\bbag\b|cart/i.test( r.name );
	// A surface draws a record when it draws the record's element or an element inside it (a drawer's record is the sc-if round the panel the surface starts at).
	const inside = ( dk, k ) => {
		for ( let key = dk, n = 0; key && n < 60; n++ ) {
			if ( key === k ) {
				return true;
			}
			key = facts?.elements?.[ key ]?.template?.parent ?? null;
		}
		return false;
	};
	const drawnBy = surfaces.filter( ( s ) => keys.some( ( k ) => [ ...info[ s ].drawn ].some( ( dk ) => inside( dk, k ) ) ) );
	if ( ! drawnBy.length && ! opener.some( ( k ) => union.has( k ) ) && ! named ) {
		continue;
	}
	// A basket panel is the clone cart block's own panel, opened from the header's basket control: the `cart-open` read of the surface that holds the control reads it.
	const panelOf = named && ! drawnBy.length ? surfaces.filter( ( s ) => cells.some( ( c ) => c.surface === s && 'state' === c.axis && 'cart-open' === c.key ) ) : [];
	const panelRead = panelOf.find( ( s ) => cells.some( ( c ) => c.surface === s && 'state' === c.axis && 'cart-open' === c.key && 'read' === c.status ) );
	const panelNa = panelOf.length && ! panelRead ? cells.find( ( c ) => panelOf.includes( c.surface ) && 'state' === c.axis && 'cart-open' === c.key && 'not-applicable' === c.status ) : null;
	const how = drawnBy.length ? `drawn by ${ drawnBy.join( ', ' ) }` : panelRead ? `the basket panel of ${ panelRead }'s cart block, opened from its basket control and read in the cart-open state` : panelNa ? `the basket panel of ${ panelNa.surface }'s cart block: ${ panelNa.reason }` : 'no surface of the group draws it';
	const status = drawnBy.length || panelRead ? 'read' : panelNa ? 'not-applicable' : 'missing';
	surfaceRows.push( { surface: `${ r.id } ${ r.name }`, kind: r.kind, from: `draft surface record (${ r.dc } ${ keys.join( ', ' ) })`, status, reason: how } );
	panelRead && cells.push( { surface: `${ r.id }`, axis: 'surface', key: `${ r.name } (${ r.kind })`, status: 'read', diffs: cells.filter( ( c ) => c.surface === panelRead && 'state' === c.axis && 'cart-open' === c.key && 'read' === c.status ).reduce( ( n, c ) => n + ( c.diffs ?? 0 ), 0 ), compared: how } );
	panelNa && cells.push( { surface: `${ r.id }`, axis: 'surface', key: `${ r.name } (${ r.kind })`, status: 'not-applicable', reason: how } );
	'missing' === status && cells.push( { surface: `${ r.id }`, axis: 'surface', key: `${ r.name } (${ r.kind })`, status: 'missing', reason: 'a draft surface the group\'s controls open, drawn by no surface of the group: it has no clone surface to read' } );
}
// A mega panel's copy inside a drawer of the group: read through the drawer's expander states (its level names).
for ( const m of surfaces.filter( ( s ) => ! held[ s ] && ( 'mega_menu' === kindOf( s ) || 'mega-menu' === kindOf( s ) ) ) ) {
	for ( const d of drawers ) {
		const seen = Object.values( maybe( path.join( mainDir, d, 'ledger.json' ) )?.expanders?.names ?? {} );
		const [ draftNames, liveNames ] = [ 'draft', 'live' ].map( ( side ) => [ ...new Set( seen.flatMap( ( x ) => x[ side ] || [] ) ) ] );
		const word = m.replace( /^mega-(?:menu-)?/, '' ).replace( /-/g, ' ' ).toLowerCase();
		const has = ( list ) => list.some( ( n ) => n.toLowerCase().includes( word ) );
		// The copy exists only where the DRAFT's drawer holds a level named like the panel: read through that drawer level's expander state. A draft drawer with no such level (flat links, or only
		// other controls such as a size guide) holds no copy to open, and a level only the clone draws is the clone-only expanders cell's.
		const level = has( draftNames );
		const status = level ? 'read' : 'not-applicable';
		const reason = level ? `the drawer has a level named like "${ word }" (state expand-N)`
			: ! draftNames.length && ! liveNames.length ? `${ d } has no expander on either side at any width read: its links are flat, read with the drawer's own rows, and there is no panel copy to open`
				: `the draft's ${ d } holds no level named like "${ word }" (its expanders: ${ draftNames.join( ', ' ) || 'none' }), so the draft has no copy of this panel to open${ has( liveNames ) ? '; the clone draws one, reported with the clone-only expanders' : '' }`;
		const row = { surface: `${ m } in ${ d }`, kind: 'copy in another context', from: `${ d } expander levels`, status, reason };
		surfaceRows.push( row );
		cells.push( { surface: row.surface, axis: 'surface', key: 'copy in the drawer', status, ...( 'read' === status ? {} : { reason } ) } );
	}
}

for ( const l of staleLines ) {
	const surface = l.slice( 0, l.indexOf( ':' ) );
	argv.includes( '--allow-stale' )
		? surfaceCell( surface, 'built after the current code', 'not-applicable', `read anyway (--allow-stale): ${ l }` )
		: surfaceCell( surface, 'built after the current code', 'missing', l );
}
for ( const s of notBuilt ) {
	surfaceCell( s, 'built', 'missing', 'the surface has no skeleton inventory on this copy: the route has not built it, so nothing of it was read' );
}
// The press, scroll, paint and line rows (tools/act-check.mjs).
if ( acts ) {
	const act = maybe( path.join( actDir, 'act.json' ) );
	if ( ! act || ! act.complete ) {
		surfaceCell( 'header', 'press, scroll, paint and lines', 'missing', `tools/act-check.mjs left no complete result at ${ path.join( actDir, 'act.json' ) }` );
	} else {
		reading.motion.push( ...act.rows );
		act.unread.forEach( ( u ) => surfaceCell( 'header', `${ u.part } @ ${ u.width }`, 'missing', u.reason ) );
		surfaceCell( 'header', 'press, scroll, paint and lines', 'read' );
	}
}
const judged = splitAccepted( reading, divergences );
const result = verdict( judged, missingCells( cells ).length );
const matrix = { complete: true, client, group: group ?? named.join( ' ' ), surfaces, notBuilt, site, widths, baseWidths, flipWidths, generated: new Date().toISOString(), breakpoints, surfaceRows, stateSummary, vocabulary, reading: judged, verdict: result, cells };
fs.mkdirSync( out, { recursive: true } );
fs.writeFileSync( path.join( out, 'matrix.json' ), JSON.stringify( matrix, null, 1 ) );
fs.writeFileSync( path.join( out, 'MATRIX.md' ), matrixMarkdown( matrix ) );
console.log( `${ client } ${ matrix.group }: ${ cells.length } cells, ${ result.missing } missing, ${ result.open } differences; ${ path.join( out, 'MATRIX.md' ) }` );
console.log( result.line );
process.exit( argv.includes( '--check' ) && ! result.passed ? 1 : 0 );
