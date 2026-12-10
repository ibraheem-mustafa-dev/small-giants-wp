// The status of each register item in a ledger run (tools/register-status.mjs). The register map (sites/<client>/build/qa/register-map.json)
// says which ledger rows are each item's fault; an item is `fixed` when every one of its rows is gone from the run, `still` when any
// row remains, `not-in-ledger` when the ledger cannot see it (the map says why), and `unreadable` when the run holds none of the
// surfaces or widths its rows are read at. Pure functions.
import { entriesOf, rowKey } from './ledger-compare.mjs';
import { hoverRelabelKey, GRID_TRACKS } from './ledger-noise.mjs';

export const STATUSES = [ 'fixed', 'still', 'noisy', 'not-in-ledger', 'unreadable' ];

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

// Status of every item: ledgers is { surface: ledger }. Returns { items: { id: { status, rows, present, gone, why? } }, counts }.
export function statusOf( map, ledgers, opts = {} ) {
	const entries = Object.fromEntries( Object.entries( ledgers ).map( ( [ s, l ] ) => [ s, entriesOf( s, l, opts ) ] ) );
	const items = {};
	for ( const [ id, item ] of Object.entries( map.items ?? {} ) ) {
		if ( ! item.rows?.length ) {
			items[ id ] = { status: 'not-in-ledger', rows: 0, present: [], gone: [], why: item.notInLedger ?? 'the map names no ledger row' };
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
	const counts = Object.fromEntries( STATUSES.map( ( s ) => [ s, Object.values( items ).filter( ( i ) => i.status === s ).length ] ) );
	return { items, counts };
}

// The change per item between two status results (before is the older run): newly fixed, regression (fixed or not-in-ledger
// before and still now is `regression` only when it was fixed), still, unreadable and unchanged.
export function statusChange( before, after ) {
	const out = { newlyFixed: [], regression: [], stillStill: [], unreadable: [], noisy: [], unchanged: [] };
	for ( const [ id, now ] of Object.entries( after.items ) ) {
		const was = before.items[ id ]?.status ?? null;
		if ( 'noisy' === now.status ) {
			out.noisy.push( id );
		} else if ( 'unreadable' === now.status ) {
			out.unreadable.push( id );
		} else if ( 'fixed' === now.status && 'fixed' !== was ) {
			out.newlyFixed.push( id );
		} else if ( 'still' === now.status && 'fixed' === was ) {
			out.regression.push( id );
		} else if ( 'still' === now.status && 'still' === was ) {
			out.stillStill.push( id );
		} else {
			out.unchanged.push( id );
		}
	}
	return out;
}

const mdRow = ( id, i ) => `| ${ id } | ${ i.status } | ${ i.rows } | ${ i.present.length } | ${ i.gone.length } | ${ ( i.why ?? ( i.noisy?.length ? `noisy: ${ i.noisy.join( ', ' ) } is a known noisy row (lib/ledger-noise.mjs)` : '' ) ).replace( /\|/g, '/' ).slice( 0, 90 ) } |`;

export function statusMarkdown( result, change = null ) {
	const c = result.counts;
	const out = [ '# Register status', '', `fixed ${ c.fixed }, still ${ c.still }, noisy ${ c.noisy }, not-in-ledger ${ c[ 'not-in-ledger' ] }, unreadable ${ c.unreadable }.`, '' ];
	if ( change ) {
		out.push( `Since the baseline: newly fixed ${ change.newlyFixed.length } (${ change.newlyFixed.join( ', ' ) || '-' }); regression ${ change.regression.length } (${ change.regression.join( ', ' ) || '-' }); still ${ change.stillStill.length }; unreadable ${ change.unreadable.length }.`, '' );
	}
	out.push( '| Item | Status | Rows | Rows present | Rows gone | Note |', '|---|---|---|---|---|---|', ...Object.entries( result.items ).map( ( [ id, i ] ) => mdRow( id, i ) ) );
	return `${ out.join( '\n' ) }\n`;
}
