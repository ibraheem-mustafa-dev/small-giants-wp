// What part-look decided, put into the streams the main road reports through (Spec 48 FR-48-87): the run ledger
// (lib/run-ledger.mjs, one `run.jsonl` per surface and run) and the sweep (lib/sweep.mjs, FR-47-3). part-look.mjs writes after Solve, so
// neither stream knew its looks: a look with no setting, a part with no locator or no draft element, a part the live check did not compare
// and every value written into a shop post were visible only in part-look's own report. They are rows now, in the shapes the other stages use.
//   gapsOf          the open items of one surface's result: no-setting (one per look), unpaired, no-locator and not-compared (one per part)
//   sweepRowsOf     the gaps as Solve-shaped rows (lib/issue-classes.mjs: kind `style`, no ref), which lib/sweep.mjs files under UNMAPPED
//   ledgerRowsOf    the gaps and the values written as run ledger rows (stage `fill`: part-look is Fill's reader for these blocks)
//   streamPartLook  appends the ledger rows to the owner surface's run file and writes the sweep's input file (`qa/part-look-gaps/...`)
//   latestGapRows   the newest gap file of each part-look surface, read by sweep.mjs; withGapRows adds them to a Solve report's `other` rows
// Reads and writes nothing about a site: it changes no value part-look writes.
import fs from 'node:fs';
import path from 'node:path';
import { WIDTHS } from './fill-part-look.mjs';
import { findRunLedger, openRunLedger, runRow } from './run-ledger.mjs';

// The `property` of a gap that is a whole part, not one look of it (the run ledger's name for "the element": lib/run-ledger-fill.mjs).
export const ELEMENT = 'element';
export const GAPS_FOLDER = path.join( 'qa', 'part-look-gaps' );
export const GAPS_FILE = 'gaps.json';
const KINDS = { 'no-setting': 'a look the draft element carries and no setting of its part holds', unpaired: 'a locator, no draft element', 'no-locator': 'no locator for the part, so the draft was not read for it' };

// The open items of one surface's result ({ surface, block, build, verify? }, part-look.mjs::runPartLook's). After a verify, the looks with no
// setting are the ones the live page still differs on (verify.noSetting); the parts it did not compare lead its list.
export function gapsOf( s ) {
	const b = s.build || {};
	const noSetting = s.verify ? s.verify.noSetting || [] : b.noSetting || [];
	const out = noSetting.map( ( n ) => ( { kind: 'no-setting', part: n.part, selector: n.selector ?? null, property: n.property, draft: n.draft ?? {}, live: s.verify && false !== n.liveRead ? n.live ?? null : null, reason: KINDS[ 'no-setting' ] } ) );
	for ( const [ kind, list ] of [ [ 'unpaired', b.unpaired ], [ 'no-locator', b.noLocator ] ] ) {
		out.push( ...( list || [] ).map( ( u ) => ( { kind, part: u.part, selector: null, property: ELEMENT, draft: {}, live: null, settings: u.settings, reason: `${ KINDS[ kind ] } (${ u.settings } settings)` } ) ) );
	}
	out.push( ...Object.entries( s.verify?.notVerified || {} ).map( ( [ part, why ] ) => ( { kind: 'not-compared', part, selector: null, property: ELEMENT, draft: {}, live: null, reason: why } ) ) );
	return out;
}

const shownWidths = ( draft ) => WIDTHS.filter( ( w ) => undefined !== draft?.[ w ] && null !== draft[ w ] );

// The sweep's rows for the gaps of a surface: what a Solve walker row holds (lib/solve-rows.mjs), with the part standing for the element in
// `pair` (a row with no ref is named by its pair) and the part's live selector for the path. A look is one row per width it shows; a whole part
// is one row at 1440. No Solve class holds them, so lib/sweep.mjs counts them as unmapped (a look nothing holds), like a walker state no setting maps.
export function sweepRowsOf( s, gaps = gapsOf( s ) ) {
	const rows = [];
	for ( const g of gaps ) {
		const base = { ref: null, pair: `part-look:${ s.surface }:${ g.part }`, path: g.selector || g.part, kind: 'style', key: g.property, state: 'rest', block: s.block, reason: g.reason, part: g.part };
		const widths = shownWidths( g.draft );
		for ( const width of widths.length ? widths : [ 1440 ] ) {
			rows.push( { ...base, width, draft: g.draft?.[ width ] ?? null, live: g.live?.[ width ] ?? null } );
		}
	}
	return rows;
}

// The run ledger's rows for a surface: one `dropped` row for each look with no setting, each unpaired part and each part without a locator, one
// `unread` row for a part the live check did not compare, and one `written` row for each value written into the post (`written`: the build's
// writes the run applied). `file`: the report these came from, as the record's file.
export function ledgerRowsOf( s, { gaps = gapsOf( s ), written = [], file = null } = {} ) {
	const draftKey = ( part ) => `part-look|${ s.surface }|${ part }`;
	const record = ( section, match ) => ( { file, section, match } );
	const rows = gaps.map( ( g ) => {
		const widths = shownWidths( g.draft );
		const outcome = 'not-compared' === g.kind ? { kind: 'unread', reason: `part-look --verify: ${ g.reason }` } : { kind: 'dropped', reason: `part-look: ${ g.reason }` };
		return runRow( { draftKey: draftKey( g.part ), part: g.part, property: g.property, widths, draft: widths.length ? g.draft[ widths[ 0 ] ] : null, stage: 'fill', outcome, record: record( `surfaces.${ s.surface }.${ g.kind }`, { part: g.part, property: g.property } ) } );
	} );
	for ( const w of written ) {
		const widths = shownWidths( w.draft );
		rows.push( runRow( { draftKey: draftKey( w.part ?? '' ), part: w.part ?? '', property: w.property || w.attr, widths, draft: widths.length ? w.draft[ widths[ 0 ] ] : null, stage: 'fill', outcome: { kind: 'written', setting: w.attr, value: w.value ?? null, reason: `shop-look: part-look.mjs --write${ w.knownFault ? ' (a setting with a recorded fault, so it may not paint)' : '' }` }, record: record( `surfaces.${ s.surface }.build.writes`, { attr: w.attr } ) } ) );
	}
	return rows;
}

// The values a surface's run put into its post: the build's writes the `--only` list picks, less the ones the verify took back. Nothing
// when the run did not write (`dryRun`, or a read-only run).
export function writtenOf( s, { write = false, dryRun = false, only = null } = {} ) {
	if ( ! write || dryRun ) {
		return [];
	}
	const back = new Set( ( s.verify?.takenBack || [] ).map( ( t ) => t.attr ) );
	return ( s.build?.writes || [] ).filter( ( w ) => ( ! only || only.includes( w.attr ) || only.includes( w.companionOf ) ) && ! back.has( w.attr ) );
}

// One run's streams for every surface it read. results: part-look's surfaces, each with its `owner` (the surfaces.json key it reads and writes).
// The ledger rows go to `runLedger` (an explicit file) or the owner's newest run file under `<buildDir>/qa/ledger/` (none: a note, nothing
// appended); the sweep's file goes to `<buildDir>/qa/part-look-gaps/<surface>/<stamp>/gaps.json`. Returns { ledger: { surface: { file, rows } },
// gaps: { surface: file }, notes }. A surface that was not read at all (it has no `build`) has no rows.
export function streamPartLook( { buildDir, results, stamp, reportFile = null, runLedger = null, write = false, dryRun = false, only = null } ) {
	const out = { ledger: {}, gaps: {}, notes: [] };
	for ( const s of Object.values( results ) ) {
		if ( ! s.build ) {
			continue;
		}
		const owner = s.owner || s.surface;
		const gaps = gapsOf( s );
		const written = writtenOf( s, { write, dryRun, only } );
		const file = runLedger || findRunLedger( buildDir, owner );
		if ( file ) {
			const rows = ledgerRowsOf( s, { gaps, written, file: reportFile } );
			out.ledger[ s.surface ] = { file, rows: openRunLedger( file ).append( rows ) };
		} else {
			out.notes.push( `${ s.surface }: ${ owner } has no run ledger file under qa/ledger, so its ${ gaps.length } gap rows and ${ written.length } written values are in the report only` );
		}
		const gapFile = path.join( buildDir, GAPS_FOLDER, s.surface, stamp, GAPS_FILE );
		fs.mkdirSync( path.dirname( gapFile ), { recursive: true } );
		fs.writeFileSync( gapFile, `${ JSON.stringify( { surface: s.surface, owner, block: s.block, generated: new Date().toISOString(), report: reportFile, counts: Object.fromEntries( Object.keys( KINDS ).concat( 'not-compared' ).map( ( k ) => [ k, gaps.filter( ( g ) => g.kind === k ).length ] ) ), rows: sweepRowsOf( s, gaps ) }, null, '\t' ) }\n` );
		out.gaps[ s.surface ] = gapFile;
	}
	return out;
}

// The newest gap file of each part-look surface under `<buildDir>/qa/part-look-gaps/`: [ { surface, owner, file, mtimeMs, rows } ].
export function latestGapRows( buildDir ) {
	const root = path.join( buildDir, GAPS_FOLDER );
	if ( ! fs.existsSync( root ) ) {
		return [];
	}
	const out = [];
	for ( const surface of fs.readdirSync( root ).sort() ) {
		const runs = fs.readdirSync( path.join( root, surface ) ).filter( ( d ) => fs.existsSync( path.join( root, surface, d, GAPS_FILE ) ) ).sort();
		if ( ! runs.length ) {
			continue;
		}
		const file = path.join( root, surface, runs.at( -1 ), GAPS_FILE );
		const j = JSON.parse( fs.readFileSync( file, 'utf8' ) );
		out.push( { surface, owner: j.owner || surface, file, mtimeMs: fs.statSync( file ).mtimeMs, rows: j.rows || [] } );
	}
	return out;
}

// A Solve report with the gap rows added to the `other` rows it files unmapped and content rows under (the input is not changed).
export const withGapRows = ( report, rows ) => ( rows.length ? { ...report, classes: { ...( report.classes || {} ), other: [ ...( report.classes?.other || [] ), ...rows ] } } : report );
