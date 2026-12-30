// What a site run's result says (Spec 48 FR-48-122): a stage that did not do its work fails the run, and what a page's Fill left over is counted beside
// the stages. A value with no setting is a finding about the clone; a walk that wrote nothing, or a check that could not read what it decides from, is
// a stage that did not do its work.
import fs from 'fs';
import { walkChecked } from './site-check-openers.mjs';

// The stages that change or read a built page: after one of them the page can be read for what it already paints.
const ON_PAGE = [ 'build', 'solve', 'apply', 'walk' ];

// Which pages the completeness check takes, and whether it reads them: { runs, built }. `pages` is every page of the run with its newest Fill (`out`),
// filled in this run or not. A run that neither Fills nor touches a page (an inventory or a proposal) has nothing new to judge.
export function completenessOf( { stages, pages } ) {
	const built = ON_PAGE.some( ( s ) => stages.includes( s ) );
	return { runs: built || stages.includes( 'fill' ) ? pages : [], built };
}

// One walk, judged by the report it writes. The page's earlier report is deleted before `walk()` starts, so a report found afterwards is this walk's
// own. The walker exits 1 for open differences, so an exit with a report is a walk that ran; no report is a walk that walked nothing new.
export async function freshWalk( { reportFile, walk, checked = walkChecked } ) {
	fs.rmSync( reportFile, { force: true } );
	let said;
	let error = null;
	try {
		said = await walk();
	} catch ( e ) {
		error = e;
		said = `report written (${ String( e.message ).slice( 0, 200 ) })`;
	}
	if ( ! fs.existsSync( reportFile ) ) {
		throw error ?? new Error( `walked nothing new: the walk ended well and wrote no report (${ said })` );
	}
	return checked( reportFile, said );
}

// What a run's pages have left over, from its status object: { pages, total, lines }. A stage records its count as `left`; a run compares with the one
// before it by these numbers.
export function leftOver( status ) {
	const rows = Object.entries( status ).flatMap( ( [ key, stages ] ) => Object.entries( stages ).filter( ( [ , r ] ) => r.left > 0 ).map( ( [ stage, r ] ) => ( { key, stage, left: r.left, detail: r.detail } ) ) );
	return { pages: rows.length, total: rows.reduce( ( n, r ) => n + r.left, 0 ), lines: rows.map( ( r ) => `${ r.key } ${ r.stage }: ${ r.detail ?? r.left }` ) };
}
