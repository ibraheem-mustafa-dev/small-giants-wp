// Whether the register map's ledger rows are the faults the recheck measured (tools/register-agree.mjs): for each item the map gives rows,
// the ledger's draft and live value at each row against the draft and clone the recheck read for the item; and, for the items the recheck
// called fixed, whether any row still holds both of their old values. Pure functions.
import { entriesOf } from './ledger-compare.mjs';
import { mapRowKeys } from './register-status.mjs';
import { valueNamed, candidatesFor } from './register-candidates.mjs';

// The ledger entry of one map-row identity (lib/ledger-compare.mjs::rowKey; a second row of one identity is keyed `#2` and is the same
// fault read again, so the first stands for it), or null.
const entryOf = ( entries, key ) => entries.get( key ) ?? null;

// The agreement of each recheck-open item the map names rows for. ledgers: { surface: ledger }; recheck: { id: { verdict, draft, clone } }.
// An item is `agree` when a row it names holds the draft value the recheck measured on the draft side and the clone's on the live side,
// `one-side` when a row agrees on one side only, `disagree` when every row it names is present and agrees on neither, `row-gone` when no
// row it names stands in the run (the clone matches the draft there, or the row was never read), and `unreadable` when the run lacks its
// surface or width. Each row carries its two values, so a disagreement shows what the ledger read against what the recheck read.
// `notPossible`: surfaces rebuilt after the recheck measured them; an item whose rows are all on such surfaces is `not-possible`, since the
// recheck's values describe a page that no longer exists.
export function agreeOf( map, ledgers, recheck, { notPossible = [] } = {} ) {
	const entries = Object.fromEntries( Object.entries( ledgers ).map( ( [ s, l ] ) => [ s, entriesOf( s, l, { includeEqual: true } ) ] ) );
	const items = {};
	for ( const [ id, item ] of Object.entries( map.items ?? {} ) ) {
		const rc = recheck[ id ];
		if ( ! item.rows?.length || ! rc || 'fixed' === rc.verdict ) {
			continue;
		}
		if ( item.rows.every( ( r ) => notPossible.includes( r.surface ) ) ) {
			items[ id ] = { status: 'not-possible', recheck: { draft: rc.draft, clone: rc.clone }, rows: [] };
			continue;
		}
		const rows = [];
		let unread = 0;
		for ( const r of item.rows ) {
			const ledger = ledgers[ r.surface ];
			const read = ( ledger?.widths ?? [] ).map( Number );
			for ( const { width, key } of mapRowKeys( r, read ) ) {
				if ( ! ledger || ( read.length && ! read.includes( width ) ) ) {
					unread++;
					continue;
				}
				const e = entryOf( entries[ r.surface ], key );
				rows.push( e ? { surface: r.surface, property: r.property, state: r.state ?? 'rest', width, found: true, stage: e.stage, draft: e.draft, live: e.live, draftAgrees: valueNamed( e.draft, rc.draft ), cloneAgrees: valueNamed( e.live, rc.clone ) } : { surface: r.surface, property: r.property, state: r.state ?? 'rest', width, found: false } );
			}
		}
		const found = rows.filter( ( x ) => x.found );
		const status = found.some( ( x ) => x.draftAgrees && x.cloneAgrees ) ? 'agree'
			: found.some( ( x ) => x.draftAgrees || x.cloneAgrees ) ? 'one-side'
				: found.length ? 'disagree' : ( unread && ! rows.length ? 'unreadable' : 'row-gone' );
		items[ id ] = { status, recheck: { draft: rc.draft, clone: rc.clone }, rows };
	}
	const counts = {};
	Object.values( items ).forEach( ( i ) => ( counts[ i.status ] = ( counts[ i.status ] ?? 0 ) + 1 ) );
	return { items, counts };
}

// The items the recheck called fixed that a ledger row still holds the old values of: rows where both the draft and the live value are
// the ones the item measured (the clone still shows what the recheck found fixed), the strongest first. [ { id, rows } ].
export function fixedLeftRows( ledgers, recheck, { top = 3, notPossible = [] } = {} ) {
	const out = [];
	for ( const [ id, item ] of Object.entries( recheck ) ) {
		if ( 'fixed' !== item.verdict ) {
			continue;
		}
		const rows = candidatesFor( ledgers, { ...item, text: `${ item.cause ?? '' } ${ item.note ?? '' } ${ item.section ?? '' }` }, { top: 50, min: 4 } )
			.filter( ( c ) => ! notPossible.includes( c.entry.surface ) && valueNamed( c.entry.draft, item.draft ) && valueNamed( c.entry.live, item.clone ) );
		rows.length && out.push( { id, rows: rows.slice( 0, top ).map( ( c ) => ( { surface: c.entry.surface, draftKey: c.entry.draftKey, part: c.entry.part, property: c.entry.property, state: c.entry.state, widths: c.widths, draft: c.entry.draft, live: c.entry.live, score: c.score } ) ) } );
	}
	return out;
}

const cell = ( v ) => String( v ?? '' ).replace( /\|/g, '/' ).replace( /\s+/g, ' ' ).slice( 0, 50 );

export function agreeMarkdown( result, fixed = null ) {
	const c = result.counts;
	const out = [ '# Register map agreement', '', `Items with rows: ${ Object.keys( result.items ).length }; ${ Object.entries( c ).map( ( [ k, n ] ) => `${ k } ${ n }` ).join( ', ' ) || 'none' }.`, '' ];
	const bad = Object.entries( result.items ).filter( ( [ , i ] ) => ! [ 'agree' ].includes( i.status ) );
	if ( bad.length ) {
		out.push( '## Not in full agreement', '', '| Item | Status | Row | Ledger draft | Ledger live | Recheck draft | Recheck clone |', '|---|---|---|---|---|---|---|' );
		for ( const [ id, i ] of bad ) {
			const rows = i.rows.length ? i.rows : [ {} ];
			rows.slice( 0, 3 ).forEach( ( r, n ) => out.push( `| ${ n ? '' : id } | ${ n ? '' : i.status } | ${ r.surface ? `${ r.surface } ${ cell( r.property ) }@${ r.width }${ r.found ? '' : ' (gone)' }` : '' } | ${ cell( r.draft ) } | ${ cell( r.live ) } | ${ n ? '' : cell( i.recheck.draft ) } | ${ n ? '' : cell( i.recheck.clone ) } |` ) );
		}
		out.push( '' );
	}
	if ( fixed ) {
		out.push( `## Items the recheck called fixed that a row still holds: ${ fixed.length }`, '', ...fixed.map( ( f ) => `- ${ f.id }: ${ f.rows.map( ( r ) => `${ r.surface } ${ r.draftKey ?? '' } ${ r.property }@${ r.widths.join( '/' ) } (${ cell( r.draft ) } vs ${ cell( r.live ) })` ).join( '; ' ) }` ), '' );
	}
	return `${ out.join( '\n' ) }\n`;
}
