// The status of each register item in a ledger run (tools/register-status.mjs). The register map (sites/<client>/build/qa/register-map.json)
// says which ledger rows are each item's fault; an item is `fixed` when every one of its rows is gone from the run, `still` when any
// row remains, `not-in-ledger` when the ledger cannot see it (the map says why), and `unreadable` when the run holds none of the
// surfaces or widths its rows are read at. Pure functions.
import { entriesOf, rowKey } from './ledger-compare.mjs';

export const STATUSES = [ 'fixed', 'still', 'not-in-ledger', 'unreadable' ];

// The identities of the rows one map row stands for: one per width it names (every width the run read when it names none).
export function mapRowKeys( mapRow, ledgerWidths ) {
	const widths = Array.isArray( mapRow.widths ) && mapRow.widths.length ? mapRow.widths : ledgerWidths;
	return widths.map( ( w ) => ( { width: w, key: rowKey( mapRow.surface, { draftKey: mapRow.draftKey ?? null, ref: mapRow.ref ?? null, part: mapRow.part ?? '', property: mapRow.property, pseudo: mapRow.pseudo ?? '', state: mapRow.state ?? 'rest' }, w ) } ) );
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
				} else {
					gone.push( `${ r.surface } ${ r.property }@${ width }` );
				}
			}
		}
		const status = present.length ? 'still' : ( unread.length ? 'unreadable' : 'fixed' );
		items[ id ] = { status, rows: item.rows.length, present, gone, ...( unread.length ? { why: [ ...new Set( unread ) ].join( '; ' ) } : {} ) };
	}
	const counts = Object.fromEntries( STATUSES.map( ( s ) => [ s, Object.values( items ).filter( ( i ) => i.status === s ).length ] ) );
	return { items, counts };
}

// The change per item between two status results (before is the older run): newly fixed, regression (fixed or not-in-ledger
// before and still now is `regression` only when it was fixed), still, unreadable and unchanged.
export function statusChange( before, after ) {
	const out = { newlyFixed: [], regression: [], stillStill: [], unreadable: [], unchanged: [] };
	for ( const [ id, now ] of Object.entries( after.items ) ) {
		const was = before.items[ id ]?.status ?? null;
		if ( 'unreadable' === now.status ) {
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

const mdRow = ( id, i ) => `| ${ id } | ${ i.status } | ${ i.rows } | ${ i.present.length } | ${ i.gone.length } | ${ ( i.why ?? '' ).replace( /\|/g, '/' ).slice( 0, 90 ) } |`;

export function statusMarkdown( result, change = null ) {
	const c = result.counts;
	const out = [ '# Register status', '', `fixed ${ c.fixed }, still ${ c.still }, not-in-ledger ${ c[ 'not-in-ledger' ] }, unreadable ${ c.unreadable }.`, '' ];
	if ( change ) {
		out.push( `Since the baseline: newly fixed ${ change.newlyFixed.length } (${ change.newlyFixed.join( ', ' ) || '-' }); regression ${ change.regression.length } (${ change.regression.join( ', ' ) || '-' }); still ${ change.stillStill.length }; unreadable ${ change.unreadable.length }.`, '' );
	}
	out.push( '| Item | Status | Rows | Rows present | Rows gone | Note |', '|---|---|---|---|---|---|', ...Object.entries( result.items ).map( ( [ id, i ] ) => mdRow( id, i ) ) );
	return `${ out.join( '\n' ) }\n`;
}
