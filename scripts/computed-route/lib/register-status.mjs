// The status of each register item in a ledger run (tools/register-status.mjs). The register map (sites/<client>/build/qa/register-map.json)
// says which ledger rows are each item's fault; an item is `fixed` when every one of its rows is gone from the run, `still` when any
// row remains, `not-in-ledger` when the ledger cannot see it (the map says why), `fixed-live` when the map has no row for it because
// a live check found it fixed (its reason starts `fixed-live:` and names the check), and `unreadable` when the run holds none of the
// surfaces or widths its rows are read at. Given the register's outcomes (opts.register, { id: { outcome } }), an item the register
// settled (closed, merged, ruled not a fault or moved) is `closed` and keeps what the run measured in `measured`, `closedStill` lists the
// settled items the run still measures, and the register's unsettled items of this client that the map lacks are listed in
// `unmapped`. `staleness` says whether the map was judged on an older run than the one read, and which
// not-in-ledger items now have rows holding their measured draft and clone values. Pure functions.
import { entriesOf, rowKey } from './ledger-compare.mjs';
import { hoverRelabelKey, GRID_TRACKS } from './ledger-noise.mjs';
import { candidatesFor, valueNamed } from './register-candidates.mjs';

export const STATUSES = [ 'fixed', 'fixed-live', 'still', 'noisy', 'not-in-ledger', 'unreadable', 'closed' ];
const FIXED = [ 'fixed', 'fixed-live' ];

// The identities of the rows one map row stands for: one per width it names (every width the run read when it names none).
export function mapRowKeys( mapRow, ledgerWidths ) {
	const widths = Array.isArray( mapRow.widths ) && mapRow.widths.length ? mapRow.widths : ledgerWidths;
	return widths.map( ( w ) => ( { width: w, key: rowKey( mapRow.surface, { draftKey: mapRow.draftKey ?? null, ref: mapRow.ref ?? null, part: mapRow.part ?? '', property: mapRow.property, pseudo: mapRow.pseudo ?? '', state: mapRow.state ?? 'rest' }, w ) } ) );
}

// Whether the row a map row names is a known noisy row that is not in the run: a hover row the run holds under another hover label
// (`hover` for `gucci hover`: the map row's element, part, property, pseudo layer and width, any state label), or a computed track list
// (grid-template-columns or -rows), whose fractional px come and go between reads.
function relabelled( surfaceEntries, mapRow, width ) {
	if ( GRID_TRACKS.test( String( mapRow.property ?? '' ) ) ) {
		return true;
	}
	const want = hoverRelabelKey( { ...mapRow, surface: mapRow.surface }, width );
	return !! want && [ ...surfaceEntries.values() ].some( ( e ) => hoverRelabelKey( e ) === want );
}

// Whether the register (reviewed.json: { id: { outcome } }) has settled an item: closed, merged, ruled not a fault or moved into
// another item. An open item, or one waiting on a check, is not settled.
const SETTLED = [ 'closed', 'merged', 'closed-not-a-fault', 'moved' ];
const settled = ( register, id ) => SETTLED.includes( register?.[ id ]?.outcome );

// The register's unsettled items (open, or waiting on a check) of the map's clients (the id prefixes of its numbered items, MM- for MM-001) that the map lacks.
function unmappedOf( map, register ) {
	const prefixes = new Set( Object.keys( map.items ?? {} ).map( ( id ) => id.match( /^([A-Z]+)-\d/ )?.[ 1 ] ).filter( Boolean ) );
	return Object.entries( register ?? {} ).filter( ( [ id, r ] ) => ! settled( register, id ) && ! map.items?.[ id ] && prefixes.has( id.split( '-' )[ 0 ] ) ).map( ( [ id ] ) => id ).sort();
}

// The items the register closed as fixed that no ledger row watches: the map gives them no rows, or the map lacks them and they
// are this map's client's. A regression of one shows only on a live re-check or Bean's eye, never on a measure, so they are listed.
// Merged, moved and not-a-fault items are not fixes and are left out.
function closedUnguardedOf( map, register ) {
	const prefixes = new Set( Object.keys( map.items ?? {} ).map( ( id ) => id.match( /^([A-Z]+)-\d/ )?.[ 1 ] ).filter( Boolean ) );
	return Object.entries( register ?? {} ).filter( ( [ id, r ] ) => 'closed' === r?.outcome && ( map.items?.[ id ] ? ! map.items[ id ].rows?.length : prefixes.has( id.split( '-' )[ 0 ] ) ) ).map( ( [ id ] ) => id ).sort();
}

// Status of every item: ledgers is { surface: ledger }. Returns { items: { id: { status, rows, present, gone, why?, measured? } },
// counts, unmapped, closedStill, closedUnguarded }.
export function statusOf( map, ledgers, opts = {} ) {
	const entries = Object.fromEntries( Object.entries( ledgers ).map( ( [ s, l ] ) => [ s, entriesOf( s, l, opts ) ] ) );
	const items = {};
	for ( const [ id, item ] of Object.entries( map.items ?? {} ) ) {
		if ( ! item.rows?.length ) {
			items[ id ] = { status: /^fixed-live:/.test( item.notInLedger ?? '' ) ? 'fixed-live' : 'not-in-ledger', rows: 0, present: [], gone: [], why: item.notInLedger ?? 'the map names no ledger row' };
			continue;
		}
		const present = [];
		const gone = [];
		const unread = [];
		const noisy = [];
		for ( const r of item.rows ) {
			const ledger = ledgers[ r.surface ];
			if ( ! ledger ) {
				unread.push( `no ledger for surface ${ r.surface }` );
				continue;
			}
			const read = ( ledger.widths ?? [] ).map( Number );
			for ( const { width, key } of mapRowKeys( r, read ) ) {
				if ( read.length && ! read.includes( width ) ) {
					unread.push( `${ r.surface } was not read at ${ width }` );
				} else if ( [ ...entries[ r.surface ].keys() ].some( ( k ) => k === key || k.startsWith( `${ key }#` ) ) ) {
					present.push( `${ r.surface } ${ r.property }@${ width }` );
				} else if ( relabelled( entries[ r.surface ], r, width ) ) {
					noisy.push( `${ r.surface } ${ r.property }@${ width }` );
				} else {
					gone.push( `${ r.surface } ${ r.property }@${ width }` );
				}
			}
		}
		const status = present.length ? 'still' : ( noisy.length ? 'noisy' : ( unread.length ? 'unreadable' : 'fixed' ) );
		items[ id ] = { status, rows: item.rows.length, present, gone, ...( noisy.length ? { noisy } : {} ), ...( unread.length ? { why: [ ...new Set( unread ) ].join( '; ' ) } : {} ) };
	}
	for ( const id of Object.keys( items ) ) {
		if ( settled( opts.register, id ) ) {
			items[ id ] = { ...items[ id ], status: 'closed', measured: items[ id ].status, why: `register: ${ opts.register[ id ].outcome }` };
		}
	}
	const counts = Object.fromEntries( STATUSES.map( ( s ) => [ s, Object.values( items ).filter( ( i ) => i.status === s ).length ] ) );
	const closedStill = Object.keys( items ).filter( ( id ) => 'closed' === items[ id ].status && 'still' === items[ id ].measured );
	return { items, counts, unmapped: unmappedOf( map, opts.register ), closedStill, closedUnguarded: closedUnguardedOf( map, opts.register ) };
}

// The change per item between two status results (before is the older run): newly fixed, regression (fixed or not-in-ledger
// before and still now is `regression` only when it was fixed), still, unreadable and unchanged. `fixed-live` counts as fixed.
export function statusChange( before, after ) {
	const out = { newlyFixed: [], regression: [], stillStill: [], unreadable: [], noisy: [], unchanged: [] };
	for ( const [ id, now ] of Object.entries( after.items ) ) {
		const was = before.items[ id ]?.status ?? null;
		if ( 'noisy' === now.status ) {
			out.noisy.push( id );
		} else if ( 'unreadable' === now.status ) {
			out.unreadable.push( id );
		} else if ( FIXED.includes( now.status ) && ! FIXED.includes( was ) ) {
			out.newlyFixed.push( id );
		} else if ( 'still' === now.status && FIXED.includes( was ) ) {
			out.regression.push( id );
		} else if ( 'still' === now.status && 'still' === was ) {
			out.stillStill.push( id );
		} else {
			out.unchanged.push( id );
		}
	}
	return out;
}

// The date (YYYY-MM-DD) of a ledger run: the newest fill run folder or skeleton inventory any of its surfaces was read from.
export function runDateOf( ledgers ) {
	const dates = Object.values( ledgers ).flatMap( ( l ) => [ String( l.fillRun ?? '' ).split( /[\\/]/ ).pop(), l.records?.inventory?.written ] ).map( ( s ) => String( s ?? '' ).match( /^\d{4}-\d{2}-\d{2}/ )?.[ 0 ] ).filter( Boolean );
	return dates.length ? dates.sort().pop() : null;
}

// Whether the map's judgements are older than the run: { mapRun, run, stale, notInLedger, rejudge }. A map is stale when it records
// no run date, or the run is newer than the run it was built on; its not-in-ledger reasons were then judged on code that has since
// changed. recheck ({ id: { verdict, draft, clone, widths } }, the per-item reads tools/register-candidates.mjs takes) lets each
// not-in-ledger item the recheck did not call fixed be searched again: rejudge lists the items a row of this run now holds both
// the item's draft value and its clone value for, with those rows. An item the register settled (register, as statusOf takes it)
// needs no re-judging.
export function staleness( map, ledgers, recheck = null, register = null ) {
	const mapRun = map.ledger?.run ?? null;
	const run = runDateOf( ledgers );
	const notIn = Object.entries( map.items ?? {} ).filter( ( [ id, i ] ) => ! i.rows?.length && ! /^fixed-live:/.test( i.notInLedger ?? '' ) && ! settled( register, id ) ).map( ( [ id ] ) => id );
	const rejudge = {};
	for ( const id of notIn ) {
		const r = recheck?.[ id ];
		if ( ! r?.draft || ! r?.clone || 'fixed' === r.verdict ) {
			continue;
		}
		const rows = candidatesFor( ledgers, r, { top: 20, min: 4 } ).filter( ( c ) => valueNamed( c.entry.draft, String( r.draft ) ) && valueNamed( c.entry.live, String( r.clone ) ) );
		if ( rows.length ) {
			rejudge[ id ] = rows.map( ( c ) => `${ c.entry.surface } ${ c.entry.draftKey ?? c.entry.ref } ${ c.entry.property }@${ c.widths.join( '/' ) }` );
		}
	}
	return { mapRun, run, stale: ! mapRun || ( !! run && run > mapRun ), notInLedger: notIn.length, rejudge };
}

const staleLines = ( s ) => [
	...( s.stale ? [ `The map was built on ${ s.mapRun ?? 'an unrecorded run' }; this run is ${ s.run ?? 'undated' }. Its ${ s.notInLedger } not-in-ledger reasons were judged on an older run: re-judge them (tools/register-candidates.mjs) before trusting the not-in-ledger count.`, '' ] : [] ),
	...( Object.keys( s.rejudge ).length ? [ `Not-in-ledger items a row of this run now holds the draft and clone values of (re-judge): ${ Object.entries( s.rejudge ).map( ( [ id, rows ] ) => `${ id } (${ rows.slice( 0, 3 ).join( '; ' ) }${ rows.length > 3 ? `; ${ rows.length - 3 } more` : '' })` ).join( ', ' ) }.`, '' ] : [] ),
];

const mdRow = ( id, i ) => `| ${ id } | ${ i.status } | ${ i.rows } | ${ i.present.length } | ${ i.gone.length } | ${ ( i.why ?? ( i.noisy?.length ? `noisy: ${ i.noisy.join( ', ' ) } is a known noisy row (lib/ledger-noise.mjs)` : '' ) ).replace( /\|/g, '/' ).slice( 0, 90 ) } |`;

export function statusMarkdown( result, change = null ) {
	const c = result.counts;
	const unmapped = result.unmapped ?? [];
	const closedStill = result.closedStill ?? [];
	const closedUnguarded = result.closedUnguarded ?? [];
	const out = [ '# Register status', '', `fixed ${ c.fixed }, fixed live ${ c[ 'fixed-live' ] }, still ${ c.still }, noisy ${ c.noisy }, not-in-ledger ${ c[ 'not-in-ledger' ] }, unreadable ${ c.unreadable }; closed in the register ${ c.closed ?? 0 }.`, '', ...( unmapped.length ? [ `Open in the register and not in the map (${ unmapped.length }): ${ unmapped.join( ', ' ) }. Add each to the map.`, '' ] : [] ), ...( closedStill.length ? [ `Closed in the register but still measured (${ closedStill.length }): ${ closedStill.join( ', ' ) }. A regression, or a row that is another element's: check each.`, '' ] : [] ), ...( closedUnguarded.length ? [ `Closed in the register with no ledger row to watch it (${ closedUnguarded.length }): ${ closedUnguarded.join( ', ' ) }. A regression of these shows on no measure: give each a row (tools/register-candidates.mjs) or re-check it live.`, '' ] : [] ), ...( result.staleness ? staleLines( result.staleness ) : [] ) ];
	if ( change ) {
		out.push( `Since the baseline: newly fixed ${ change.newlyFixed.length } (${ change.newlyFixed.join( ', ' ) || '-' }); regression ${ change.regression.length } (${ change.regression.join( ', ' ) || '-' }); still ${ change.stillStill.length }; unreadable ${ change.unreadable.length }.`, '' );
	}
	out.push( '| Item | Status | Rows | Rows present | Rows gone | Note |', '|---|---|---|---|---|---|', ...Object.entries( result.items ).map( ( [ id, i ] ) => mdRow( id, i ) ) );
	return `${ out.join( '\n' ) }\n`;
}
