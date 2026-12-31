// Every value Fill, Solve and Apply saved on a page, compared with what the built page shows (Spec 48 FR-48-36). Each
// writer names what its value should paint: Fill in its report's `confirm` records, Solve in each write's `rows`, Apply in
// a kept op's plain `checks`. The walk after Apply reads that property on that element (scripts/parity/lib/read-saved.mjs) and
// the page's value is compared by the confirm record's rendered rule (lib/confirm-live.mjs::compareRL). The answer is
// The walk's own paired element is read first; where no pair holds the property, the read above.
// <walk folder>/saved-shown.json: the values the page does not show, by stage, block and setting; those that name nothing;
// those not read, with why; and those Apply's own on-page check covered. An image is judged as FR-48-36 judges it.
import fs from 'fs';
import path from 'path';
import { keptOps } from './apply-run-files.mjs';
import { compareRL, fillLive, livePair } from './confirm-live.mjs';
import { sameAlignment } from './css-equivalence/keywords.mjs';
import { samePaint } from './css-equivalence/tolerance.mjs';
import { readMediaMap } from './fill-media.mjs';
import { savedKey } from '../../parity/lib/read-saved.mjs';

// A check that is a plain computed value of the block's own element, which the walk can read again.
const plainCheck = ( c ) => Object.keys( c ).every( ( k ) => [ 'width', 'prop', 'want' ].includes( k ) );

// The values saved on one page: a Map of `ref|attr|state` -> { stage, ref, block, attr, state, records, checked }. A later
// writer's value replaces an earlier one's. It keeps the earlier record where it names none of its own, since what the
// draft shows for a setting does not change with its writer. An unset saves nothing and takes the value off the list.
export function savedValues( { fill, solve = null, ops = [] } ) {
	const values = new Map();
	const put = ( { stage, ref, block, attr, state = null, records = [], checked = false } ) => {
		const key = `${ ref }|${ attr }|${ state ?? '' }`;
		const own = records.length ? records : values.get( key )?.records ?? [];
		values.set( key, { stage, ref, block, attr, state, records: own, checked } );
	};
	const confirms = new Map();
	for ( const r of ( fill?.confirm ?? [] ).filter( ( x ) => null != x.width ) ) {
		const key = `${ r.node }|${ r.attribute }`;
		confirms.set( key, [ ...( confirms.get( key ) ?? [] ), r ] );
	}
	for ( const w of fill?.writes ?? [] ) {
		// A write made through another element's need (lib/fill-equivalents.mjs) is read on that element.
		const records = ( w.state ? [] : confirms.get( `${ w.node }|${ w.attr }` ) ?? [] ).map( ( r ) => ( {
			ref: w.from?.node ?? w.node, slot: String( r.slot ?? '' ), property: r.property, width: r.width, draft: r.renderedDraft, ...( 'image' === r.kind ? { image: r } : {} ),
		} ) );
		put( { stage: 'fill', ref: w.node, block: w.block, attr: w.attr, state: w.state, records } );
	}
	for ( const w of solve?.writes ?? [] ) {
		const byWidth = new Map( ( w.rows ?? [] ).map( ( r ) => [ r.width, r.draft ] ) );
		put( { stage: 'solve', ref: w.ref, block: w.block, attr: w.attr, state: w.state, records: [ ...byWidth ].map( ( [ width, draft ] ) => ( { ref: w.ref, slot: w.path ?? '', property: w.prop, width, draft } ) ) } );
	}
	for ( const op of ops ) {
		const checks = op.checks ?? [];
		const own = checks.filter( plainCheck ).map( ( c ) => ( { ref: op.ref, slot: '', property: c.prop, width: c.width, draft: c.want } ) );
		( op.writes ?? [] ).forEach( ( w, i ) => {
			if ( w.unset ) {
				[ ...values.keys() ].filter( ( k ) => k.startsWith( `${ op.ref }|${ w.attr }|` ) ).forEach( ( k ) => values.delete( k ) );
				return;
			}
			put( { stage: 'apply', ref: op.ref, block: op.block, attr: w.attr, state: op.state, records: i ? [] : own, checked: op.checked ?? checks.length > 0 } );
		} );
	}
	return values;
}

// What the walk is asked to read: each resting record's element and property once.
export function wantedReads( values ) {
	const wanted = new Map();
	for ( const v of values.values() ) {
		for ( const r of v.state ? [] : v.records.filter( ( x ) => ! x.image ) ) {
			wanted.set( savedKey( r ), { ref: r.ref, slot: r.slot, property: r.property, key: savedKey( r ) } );
		}
	}
	return [ ...wanted.values() ];
}

// What a box holds when it paints nothing of a property: the block's inner band may then be the one painting it.
const NOTHING = [ '0px', 'rgba(0, 0, 0, 0)', 'transparent', 'normal', 'none' ];

// Whether the page's value paints what the draft's does: the live confirm's rendered rule, then the equivalence engine's
// (an alignment keyword or a zero spelled two ways in the element's context).
const paints = ( property, draft, page, ctx, fontPx ) => 'agree' === compareRL( property, draft, page, fontPx ).rl
	|| samePaint( property, draft, page, ctx ) || sameAlignment( property, draft, page, ctx );

// The page's value of a record: on the element the walk paired with the draft's (lib/confirm-live.mjs::livePair, which
// follows a box onto the band that paints it), else on the element the writer named. null when neither holds it.
function pageValue( rec, walk ) {
	const pair = livePair( walk, { node: rec.ref, slot: rec.slot, property: rec.property }, rec.width, null ).live;
	const layer = /::(?:before|after)$/.exec( rec.slot )?.[ 0 ];
	const styles = layer ? pair?.pseudo?.[ layer ] : pair?.styles;
	const hit = walk.saved?.[ rec.width ]?.[ savedKey( rec ) ];
	if ( null != styles?.[ rec.property ] ) {
		return { value: styles[ rec.property ], fontSize: pair.styles?.[ 'font-size' ], ctx: styles, inner: hit?.inner };
	}
	return hit ?? null;
}

// One record against the walk: { rl: 'agree' | 'disagree' | 'unreadable', page, why }.
function judge( rec, walk, media ) {
	if ( rec.image ) {
		if ( ! media.map ) {
			return { rl: 'unreadable', why: 'the build has no media map' };
		}
		const [ row ] = fillLive( [ rec.image ], walk, { media } );
		return { rl: row.rl, page: row.renderedLive, why: 'the image could not be read on the page' };
	}
	const hit = pageValue( rec, walk );
	if ( ! hit ) {
		return { rl: 'unreadable', why: walk.saved?.[ rec.width ] ? 'its element is not on the page' : `the walk did not read ${ rec.width }px` };
	}
	const fontPx = parseFloat( hit.fontSize ) || 16;
	if ( 'unreadable' === compareRL( rec.property, rec.draft, hit.value, fontPx ).rl ) {
		return { rl: 'unreadable', why: 'no value to compare' };
	}
	const here = paints( rec.property, rec.draft, hit.value, hit.ctx, fontPx )
		|| ( NOTHING.includes( hit.value ) && ( hit.inner ?? [] ).some( ( v ) => paints( rec.property, rec.draft, v, hit.ctx, fontPx ) ) );
	return { rl: here ? 'agree' : 'disagree', page: hit.value };
}

// The five lists over every saved value. A value counts as not shown when any of its records disagrees.
export function compareSaved( values, walk, { media = {} } = {} ) {
	const out = { notShown: [], noRecord: [], notRead: [], checkedByApply: [], shown: [] };
	for ( const v of values.values() ) {
		const name = { stage: v.stage, block: v.block, setting: v.attr, ref: v.ref, ...( v.state ? { state: v.state } : {} ) };
		if ( v.state ) {
			out.notRead.push( { ...name, why: 'a state value: the page is read at rest' } );
			continue;
		}
		if ( ! v.records.length ) {
			out[ v.checked ? 'checkedByApply' : 'noRecord' ].push( name );
			continue;
		}
		const judged = v.records.map( ( rec ) => ( { rec, ...judge( rec, walk, media ) } ) );
		const off = judged.filter( ( j ) => 'disagree' === j.rl );
		if ( off.length ) {
			out.notShown.push( { ...name, values: off.map( ( { rec, page } ) => ( { property: rec.property, part: rec.slot, width: rec.width, draft: rec.draft, page } ) ) } );
		} else if ( judged.some( ( j ) => 'agree' === j.rl ) ) {
			out.shown.push( name );
		} else {
			out.notRead.push( { ...name, why: judged[ 0 ].why } );
		}
	}
	return out;
}

// The one line the run's status carries.
export const savedLine = ( r ) => `saved values: ${ r.shown.length } shown, ${ r.notShown.length } not shown, ${ r.noRecord.length } name nothing to look for, ${ r.notRead.length } not read, ${ r.checkedByApply.length } left to Apply's check (saved-shown.json)`;

const readJson = ( file, or = null ) => ( fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : or );
// The newest run folder holding `file` and named after `after` (run folders are named by their start time).
const newestRun = ( dir, file, after = '' ) => ( fs.existsSync( dir ) ? fs.readdirSync( dir ).filter( ( s ) => s > after && fs.existsSync( path.join( dir, s, file ) ) ).sort().pop() : undefined );

// The saved values of one page from the build folder's records: Fill's newest run, a Solve run started after it, and the
// writes Apply's re-reads kept after it (lib/apply-run-files.mjs::keepOps). null with no Fill.
export function savedRecords( { build, key } ) {
	const qa = path.join( build, 'qa' );
	const fillDir = path.join( qa, 'fill', key );
	const stamp = newestRun( fillDir, 'fill-report.json' );
	if ( ! stamp ) {
		return null;
	}
	const fillFile = path.join( fillDir, stamp, 'fill-report.json' );
	const solveDir = path.join( qa, 'solve', key );
	const solveStamp = newestRun( solveDir, 'solve-report.json', stamp );
	const ops = keptOps( path.join( qa, 'apply' ), key, fs.statSync( fillFile ).mtimeMs );
	return savedValues( { fill: readJson( fillFile ), solve: solveStamp ? readJson( path.join( solveDir, solveStamp, 'solve-report.json' ) ) : null, ops } );
}

// The walk stage's half (site-run.mjs::walkStage): `args` asks the walk to read the saved values, and `report( reportFile )`
// writes saved-shown.json beside the walk's report and answers the status line.
export function savedShown( { build, key, site } ) {
	const out = path.join( build, 'qa', 'parity', 'out', key );
	const values = savedRecords( { build, key } );
	if ( ! values ) {
		return { args: [], report: () => 'saved values: no Fill of this page to compare' };
	}
	const wanted = path.join( out, 'saved-wanted.json' );
	fs.mkdirSync( out, { recursive: true } );
	fs.writeFileSync( wanted, JSON.stringify( wantedReads( values ) ) );
	return {
		args: [ '--read', wanted ],
		report: ( reportFile = path.join( out, 'report.json' ) ) => {
			const result = compareSaved( values, readJson( reportFile ), { media: { map: readMediaMap( path.join( build, 'media-map.json' ) ), site } } );
			fs.writeFileSync( path.join( out, 'saved-shown.json' ), JSON.stringify( result, null, 1 ) );
			return savedLine( result );
		},
	};
}
