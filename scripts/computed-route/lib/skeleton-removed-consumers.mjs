// The elements the intake review removed as "absorbed into its parent block" (a client decision) that the block they sit in
// or beside draws as a setting of its own (rules.removedConsumers in data/skeleton-decisions.json). A removed element has no
// node, so nothing wrote the setting that draws it: the pull quote's mark never reached the quote block's mark text, and the
// blog's row of filter buttons never turned the post grid's filter bar on.
//
// This pass gives each such element its consumer: the setting is written on the block's node and the element's row is
// re-recorded as absorbed (the same re-record lib/skeleton-current-slide.mjs::absorbDecidedRemovals makes for a slider's
// controls), so paint conservation reads it as a part of its host and the part pairing reads its looks at the block's parts
// where the block's record holds them. A look the record has no part for stays a named gap on the host's row.
//   marks: [ { block, slot, text } ]  a childless glyph (no letter or digit) inside the block is its mark; its characters become
//                                the text setting, and it is read at the slot of the `slot` setting (one the record calibrates on
//                                the mark, as rules.slider.cardMark names it), so the mark's colour, size, weight and font are read
//   chips: [ { block, settings, look } ]  two or more words-only buttons in one removed row, just before the block under the
//                                same parent, are its filter chips; the settings turn them on. `look` names the settings the
//                                chips' own paint goes to: `rest` ({ setting: css property }) from the chip most of the row
//                                looks like, `active` from the one that differs, `padding` the resting chip's box,
//                                `height` ({ setting, floor }) its height where that is under the block's minimum. `hover`
//                                and `hold` ({ hover setting: css property }) take the value the chips' own hover states for
//                                that property; `hold` names the hovers the block draws by itself, saved at the resting
//                                value where the chips state none
import { judgedWidth } from './per-width.mjs';
import { glyphy } from './skeleton-part-pairing.mjs';
import { hoverDeclarations } from './apply-hover-span.mjs';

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

// An element's resting value of a css property at the widest width it is shown: the computed value the inventory recorded, else its inline style's.
export const resting = ( e, property ) => e.resolved?.[ judgedWidth( e ) ]?.[ property ] ?? new RegExp( `(?:^|;)\\s*${ property }\\s*:\\s*([^;]+)`, 'i' ).exec( e.attrs?.style ?? '' )?.[ 1 ]?.trim() ?? null;
const SIDES = [ 'top', 'right', 'bottom', 'left' ];

// The value a hover declaration gives a computed property, through the shorthand that sets it: '' where it states one
// that is no literal (a var() or a bound value), null where it states none.
function statedHover( decl, property ) {
	const shorthand = property.startsWith( 'border-' ) ? property.replace( /-(?:top|right|bottom|left)-/, '-' ) : property.replace( /-color$/, '' );
	const name = [ property, shorthand ].find( ( n ) => undefined !== decl[ n ] );
	if ( ! name ) {
		return null;
	}
	const value = /^(?:[a-z-]+\((?:[^()]|\([^()]*\))*\)|[^\s!]+)/i.exec( decl[ name ] )?.[ 0 ] ?? '';
	// A `background` holding more than its colour is an image or a position, which no colour setting takes.
	return /var\(|\{\{/.test( value ) || ( 'background' === name && value !== decl[ name ] ) ? '' : value;
}

// The settings the row's chips state through `look`. A value the chips do not record is left out.
function chipLook( look, buttons, has ) {
	const out = {};
	if ( ! look ) {
		return out;
	}
	const set = ( setting, value ) => null != value && '' !== value && has( setting ) && ( out[ setting ] = value );
	const signature = ( b ) => [ ...new Set( Object.values( look.rest || {} ) ) ].map( ( p ) => resting( b, p ) ).join( '|' );
	const count = ( b ) => buttons.filter( ( x ) => signature( x ) === signature( b ) ).length;
	const rest = buttons.reduce( ( best, b ) => ( count( b ) >= count( best ) ? b : best ) );
	const others = buttons.filter( ( b ) => signature( b ) !== signature( rest ) );
	Object.entries( look.rest || {} ).forEach( ( [ setting, property ] ) => set( setting, resting( rest, property ) ) );
	1 === others.length && Object.entries( look.active || {} ).forEach( ( [ setting, property ] ) => set( setting, resting( others[ 0 ], property ) ) );
	// Nothing is held where the element's start tag is cut off (the inventory keeps its first characters only).
	const whole = /^\s*<(?:"[^"]*"|[^">])*>/.test( rest.snippet ?? '' );
	const decl = hoverDeclarations( { source: { code: rest.snippet } } );
	whole && Object.entries( { ...look.hover, ...look.hold } ).forEach( ( [ setting, property ] ) => set( setting, statedHover( decl, property ) ?? ( look.hold?.[ setting ] ? resting( rest, property ) : null ) ) );
	const sides = SIDES.map( ( side ) => [ side, resting( rest, `padding-${ side }` ) ] );
	look.padding && sides.every( ( [ , v ] ) => null != v ) && set( look.padding, { desktop: Object.fromEntries( sides ) } );
	// A chip the draft draws shorter than the block's floor keeps the draft's height at every width.
	const heights = Object.entries( rest.box || {} ).filter( ( [ w ] ) => rest.visible?.[ w ] ).map( ( [ , b ] ) => b?.h ).filter( ( h ) => h > 0 );
	const short = heights.length ? Math.min( ...heights ) : null;
	look.height && null !== short && short < look.height.floor && set( look.height.setting, `${ Math.round( short * 100 ) / 100 }px` );
	return out;
}

// nodes: Map( element key -> skeleton node ); m: the element model (byKey, kids, isPart, words); rowOf: proposal rows by key;
// has( block, setting ): whether the block has the setting; settings( block, node ): the block record's settings, each with the
// slot it paints; finder( element ): the element's draft reference. Returns { absorbed: [ key ], notes: [ { key, note } ] } and
// writes the settings and draft slots on the nodes and their rows.
export function removedConsumers( { cfg, nodes, m, rowOf, has = () => true, settings = () => ( {} ), finder = null } ) {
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
			const slot = mark.slot ? settings( mark.block, node )[ mark.slot ]?.slot : null;
			if ( mark.slot && ( 'string' !== typeof slot || '' === slot || slot.includes( '::' ) ) ) {
				out.notes.push( { key, note: `the calibration has no element slot for ${ mark.slot }, so the look of the glyph ${ glyph.key } is not read` } );
			} else if ( slot && finder ) {
				const slots = { [ slot ]: finder( glyph ) };
				node.draftSlots = { ...node.draftSlots, ...slots };
				rowOf[ key ] && ( rowOf[ key ].slots = { ...rowOf[ key ].slots, ...slots } );
			}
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
			// The chips' own paint travels in the node's decided, which Fill writes (lint.mjs::lintSkeleton refuses it as an attribute).
			const look = chipLook( chip.look, kids( row ), ( s ) => has( chip.block, s ) );
			Object.keys( look ).length && ( node.decided = { ...node.decided, ...look } );
			out.absorbed.push( ...absorb( { e: row, rowOf, kids, into: key, why: ( x ) => `drawn by ${ chip.block }: its filter bar is these buttons (${ x.key === row.key ? 'the client decision removed the row as absorbed into its parent block' : 'inside the removed row' })` } ) );
		}
	}
	return out;
}
