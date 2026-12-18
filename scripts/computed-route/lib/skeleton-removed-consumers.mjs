// The elements the intake review removed as "absorbed into its parent block" (a client decision) that the block they sit in
// or beside draws as a setting of its own (rules.removedConsumers in data/skeleton-decisions.json). A removed element has no
// node, so nothing wrote the setting that draws it: the pull quote's mark never reached the quote block's mark text, and the
// blog's row of filter buttons never turned the post grid's filter bar on.
//
// This pass gives each such element its consumer: the setting is written on the block's node and the element's row is
// re-recorded as absorbed (the same re-record lib/skeleton-current-slide.mjs::absorbDecidedRemovals makes for a slider's
// controls), so paint conservation reads it as a part of its host and the part pairing reads its looks at the block's parts
// where the block's record holds them. A look the record has no part for stays a named gap on the host's row.
//   marks: [ { block, text } ]   a childless glyph (no letter or digit) inside the block is its mark; its characters become the
//                                text setting
//   chips: [ { block, settings } ]  two or more words-only buttons in one removed row, just before the block under the same
//                                parent, are its filter chips; the settings turn them on
import { glyphy } from './skeleton-part-pairing.mjs';

const decided = ( row ) => 'remove' === row?.action && 'client decision' === row.source;

// Re-record a removed element, and every element inside it a removal took with it, as absorbed by the block that draws it.
function absorb( { e, rowOf, kids, into, why } ) {
	const done = [];
	const visit = ( x, by ) => {
		const r = rowOf[ x.key ];
		if ( r && 'remove' === r.action && ( x.key === by || r.reason === `inside a removed element (${ by })` ) ) {
			Object.assign( r, { action: 'absorbed', into, reason: why( x ) } );
			done.push( x.key );
		}
		kids( x ).forEach( ( k ) => visit( k, by ) );
	};
	visit( e, e.key );
	return done;
}

// nodes: Map( element key -> skeleton node ); m: the element model (byKey, kids, isPart, words); rowOf: proposal rows by key;
// has( block, setting ): whether the block has the setting. Returns { absorbed: [ key ], notes: [ { key, note } ] } and writes
// the settings on the nodes and their rows.
export function removedConsumers( { cfg, nodes, m, rowOf, has = () => true } ) {
	const out = { absorbed: [], notes: [] };
	if ( ! cfg ) {
		return out;
	}
	const kids = ( x ) => m.kids( x ).filter( ( k ) => ! m.isPart( k ) );
	const within = ( x ) => [ x, ...kids( x ).flatMap( within ) ];
	const write = ( key, node, attrs ) => {
		node.attributes = { ...node.attributes, ...attrs };
		rowOf[ key ] && ( rowOf[ key ].attributes = { ...rowOf[ key ].attributes, ...attrs } );
	};
	for ( const mark of cfg.marks || [] ) {
		for ( const [ key, node ] of nodes ) {
			const host = node.name === mark.block ? m.byKey[ key ] : null;
			const glyph = host ? kids( host ).flatMap( within ).find( ( x ) => decided( rowOf[ x.key ] ) && ! m.kids( x ).length && glyphy( m.words( x ) ) && ! /[\p{L}\p{N}]/u.test( String( m.words( x ) ) ) ) : null;
			if ( ! glyph ) {
				continue;
			}
			if ( ! has( mark.block, mark.text ) ) {
				out.notes.push( { key, note: `${ glyph.key } is a glyph inside ${ mark.block }, which has no ${ mark.text } setting to print it` } );
				continue;
			}
			write( key, node, { [ mark.text ]: String( m.words( glyph ) ).trim() } );
			out.absorbed.push( ...absorb( { e: glyph, rowOf, kids: () => [], into: key, why: () => `drawn by ${ mark.block }: its ${ mark.text } setting prints this glyph (the client decision removed it as absorbed into its parent block)` } ) );
		}
	}
	for ( const chip of cfg.chips || [] ) {
		for ( const [ key, node ] of nodes ) {
			const host = node.name === chip.block ? m.byKey[ key ] : null;
			const parent = host ? m.byKey[ host.parentKey ] : null;
			const siblings = parent ? kids( parent ) : [];
			const row = siblings.slice( 0, Math.max( 0, siblings.indexOf( host ) ) ).reverse().find( ( s ) => {
				const buttons = kids( s );
				return decided( rowOf[ s.key ] ) && buttons.length >= 2 && buttons.every( ( b ) => 'button' === b.tag && ! m.kids( b ).length && String( m.words( b ) ?? '' ).trim() );
			} );
			if ( ! row ) {
				continue;
			}
			const missing = Object.keys( chip.settings || {} ).filter( ( s ) => ! has( chip.block, s ) );
			if ( missing.length ) {
				out.notes.push( { key, note: `${ row.key } is a row of filter buttons before ${ chip.block }, which has no ${ missing.join( ' / ' ) } setting to draw them` } );
				continue;
			}
			write( key, node, chip.settings );
			out.absorbed.push( ...absorb( { e: row, rowOf, kids, into: key, why: ( x ) => `drawn by ${ chip.block }: its filter bar is these buttons (${ x.key === row.key ? 'the client decision removed the row as absorbed into its parent block' : 'inside the removed row' })` } ) );
		}
	}
	return out;
}
