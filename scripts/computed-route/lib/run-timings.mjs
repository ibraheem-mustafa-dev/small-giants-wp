// What each stage of a site run cost and what else the machine was doing at the time (tools/run-timings.mjs reads the files and prints).
// Input: a run's status.json (site-run.mjs::stageRecord: `seconds` is the stage's whole elapsed time, `waitedSeconds` the part spent queuing
// for the run's own lock, `startedAt` when it began), its run.json (client, site, startedAt, endedAt, jobs, commit) and the load samples
// tools/run-timings.mjs `sample` writes. A record without startedAt or waitedSeconds still counts in the totals; what cannot be known
// from it is null, never 0. Pure: no file, clock or process.

export const STAGE_ORDER = [ 'inventory', 'propose', 'fill', 'build', 'solve', 'apply', 'walk', 'verify', 'gate-chain', 'framework-backlog', 'custom-css-log', 'check', 'site-check' ];

const time = ( iso ) => ( iso ? Date.parse( iso ) : NaN );
const sum = ( list ) => list.reduce( ( a, b ) => a + b, 0 );
const mean = ( list ) => ( list.length ? sum( list ) / list.length : null );

export function median( list ) {
	const s = [ ...list ].sort( ( a, b ) => a - b );
	const mid = Math.floor( s.length / 2 );
	return s.length ? ( s.length % 2 ? s[ mid ] : ( s[ mid - 1 ] + s[ mid ] ) / 2 ) : null;
}

// Every stage that ran, as { surface, stage, ok, seconds, waited, work, from, to }; `waited` and the times are null where the record has none.
export function stageRows( status ) {
	return Object.entries( status ).flatMap( ( [ surface, stages ] ) => Object.entries( stages ).filter( ( [ , r ] ) => r && ! r.skipped ).map( ( [ stage, r ] ) => {
		const from = time( r.startedAt );
		const waited = Number.isFinite( r.waitedSeconds ) ? r.waitedSeconds : null;
		return { surface, stage, ok: r.ok, seconds: r.seconds ?? 0, waited, work: ( r.seconds ?? 0 ) - ( waited ?? 0 ), from: Number.isNaN( from ) ? null : from, to: Number.isNaN( from ) ? null : from + ( r.seconds ?? 0 ) * 1000 };
	} ) );
}

// The length in milliseconds that any of the windows [ from, to ] cover, overlaps counted once.
export function covered( windows ) {
	let total = 0;
	let end = -Infinity;
	for ( const [ from, to ] of [ ...windows ].sort( ( a, b ) => a[ 0 ] - b[ 0 ] ) ) {
		total += Math.max( 0, to - Math.max( from, end ) );
		end = Math.max( end, to );
	}
	return total;
}

// The machine's load while any of the windows was open: { cpuBusy (mean, 0 to 1), cpuPeak, freeMemGb (lowest), samples }, or null with no sample inside.
export function loadDuring( samples, windows ) {
	const hit = ( samples || [] ).filter( ( s ) => windows.some( ( [ from, to ] ) => s.at >= from && s.at <= to ) );
	return hit.length ? { cpuBusy: mean( hit.map( ( s ) => s.cpuBusy ) ), cpuPeak: Math.max( ...hit.map( ( s ) => s.cpuBusy ) ), freeMemGb: Math.min( ...hit.map( ( s ) => s.freeMemGb ) ), samples: hit.length } : null;
}

// How many other runs were going, on average, over the windows (`others`: each other run's own [ from, to ]).
export function othersDuring( windows, others ) {
	const own = sum( windows.map( ( [ a, b ] ) => b - a ) );
	const shared = sum( windows.flatMap( ( [ a, b ] ) => others.map( ( [ c, d ] ) => Math.max( 0, Math.min( b, d ) - Math.max( a, c ) ) ) ) );
	return own > 0 ? shared / own : null;
}

// One run: { label, client, site, jobs, commit, wall (seconds, null when the run has no end), stages: [ { stage, surfaces, failed, work, waited, elapsed,
// median, slowest: { surface, work }, load, others } ] } in STAGE_ORDER. `work` is summed over the surfaces, so with several jobs it exceeds
// `elapsed`, the clock time during which any surface was in that stage.
export function summarise( { label, status, run = null, samples = [], others = [] } ) {
	const rows = stageRows( status );
	const names = [ ...new Set( rows.map( ( r ) => r.stage ) ) ].sort( ( a, b ) => ( STAGE_ORDER.indexOf( a ) + 1 || 99 ) - ( STAGE_ORDER.indexOf( b ) + 1 || 99 ) );
	const stages = names.map( ( stage ) => {
		const mine = rows.filter( ( r ) => r.stage === stage );
		const timed = mine.every( ( r ) => null !== r.from );
		const windows = timed ? mine.map( ( r ) => [ r.from, r.to ] ) : [];
		const top = mine.reduce( ( a, b ) => ( b.work > a.work ? b : a ) );
		return {
			stage, surfaces: mine.length, failed: mine.filter( ( r ) => ! r.ok ).length, work: sum( mine.map( ( r ) => r.work ) ),
			waited: mine.every( ( r ) => null !== r.waited ) ? sum( mine.map( ( r ) => r.waited ) ) : null,
			elapsed: timed ? covered( windows ) / 1000 : null, median: median( mine.map( ( r ) => r.work ) ), slowest: { surface: top.surface, work: top.work },
			load: loadDuring( samples, windows ), others: timed ? othersDuring( windows, others ) : null,
		};
	} );
	const wall = ( time( run?.endedAt ) - time( run?.startedAt ) ) / 1000;
	return { label, client: run?.client ?? null, site: run?.site ?? null, jobs: run?.jobs ?? null, commit: run?.commit ?? null, wall: Number.isNaN( wall ) ? null : wall, stages };
}

// The same surface and stage in two runs, so a different set of pages never reads as a speed change: one row per stage
// { stage, pairs, a, b (work seconds over the shared surfaces), ratio (b over a) }. A stage that failed on either side is left out.
export function compareShared( statusA, statusB ) {
	const b = new Map( stageRows( statusB ).filter( ( r ) => r.ok ).map( ( r ) => [ `${ r.surface }|${ r.stage }`, r ] ) );
	const pairs = stageRows( statusA ).filter( ( r ) => r.ok && b.has( `${ r.surface }|${ r.stage }` ) ).map( ( r ) => [ r, b.get( `${ r.surface }|${ r.stage }` ) ] );
	return STAGE_ORDER.map( ( stage ) => {
		const mine = pairs.filter( ( [ r ] ) => r.stage === stage );
		const a = sum( mine.map( ( [ r ] ) => r.work ) );
		const bb = sum( mine.map( ( [ , r ] ) => r.work ) );
		return { stage, pairs: mine.length, a, b: bb, ratio: a > 0 ? bb / a : null };
	} ).filter( ( r ) => r.pairs );
}

// Seconds as "45s", "12m 05s" or "2h 07m"; a dash for a value nothing recorded.
export function clock( seconds ) {
	if ( null === seconds || undefined === seconds ) {
		return '-';
	}
	const s = Math.round( seconds );
	const pad = ( n ) => String( n ).padStart( 2, '0' );
	return s < 60 ? `${ s }s` : s < 3600 ? `${ Math.floor( s / 60 ) }m ${ pad( s % 60 ) }s` : `${ Math.floor( s / 3600 ) }h ${ pad( Math.floor( ( s % 3600 ) / 60 ) ) }m`;
}

const percent = ( n ) => ( null === n || undefined === n ? '-' : `${ Math.round( n * 100 ) }%` );
const table = ( head, rows ) => [ `| ${ head.join( ' | ' ) } |`, `|${ head.map( () => '---' ).join( '|' ) }|`, ...rows.map( ( r ) => `| ${ r.join( ' | ' ) } |` ) ].join( '\n' );

// The report's Markdown: one table per run, then one per comparison ({ a, b: labels, rows: compareShared's }).
export function timingsMarkdown( { runs, comparisons = [] } ) {
	const parts = runs.map( ( r ) => [
		`## ${ r.label }`,
		`Start to finish: ${ clock( r.wall ) }. Surfaces at once: ${ r.jobs ?? '-' }. Site: ${ r.site ?? '-' }. Commit: ${ r.commit ?? '-' }.`,
		table( [ 'Stage', 'Surfaces', 'Failed', 'Clock time', 'Work, all surfaces', 'Queuing', 'Typical surface', 'Slowest surface', 'CPU mean / peak', 'Least free memory', 'Other runs going' ], r.stages.map( ( s ) => [
			s.stage, s.surfaces, s.failed, clock( s.elapsed ), clock( s.work ), clock( s.waited ), clock( s.median ), `${ s.slowest.surface } ${ clock( s.slowest.work ) }`,
			s.load ? `${ percent( s.load.cpuBusy ) } / ${ percent( s.load.cpuPeak ) }` : '-', s.load ? `${ s.load.freeMemGb.toFixed( 1 ) } GB` : '-', null === s.others ? '-' : s.others.toFixed( 1 ),
		] ) ),
	].join( '\n\n' ) );
	const compared = comparisons.map( ( c ) => [
		`## ${ c.a } against ${ c.b }`,
		'The same surfaces in both runs, work only (queuing left out where it was recorded).',
		table( [ 'Stage', 'Shared surfaces', c.a, c.b, 'Second takes' ], c.rows.map( ( r ) => [ r.stage, r.pairs, clock( r.a ), clock( r.b ), null === r.ratio ? '-' : `${ r.ratio.toFixed( 2 ) } times as long` ] ) ),
	].join( '\n\n' ) );
	return `${ [ ...parts, ...compared ].join( '\n\n' ) }\n`;
}
