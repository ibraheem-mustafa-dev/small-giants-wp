// The wrappers a split hero lays out itself (Spec 48 section 3.4; lib/skeleton-hero-wrappers.mjs): the draft holds the hero's
// content column and picture in a grid wrapper (columns, gap, alignment) and a media wrapper (the picture's box and padding), and the
// skeleton dissolves both because the hero block draws its own columns. Their look is the hero's own settings, so the skeleton names
// each wrapper on the hero node (`draftHostWrappers`) and Fill reads it as a target of its own (HOST_GRID_SLOT, HOST_MEDIA_SLOT,
// lib/fill-skeleton.mjs). This pass, made on the draft reads before Fill resolves anything (fill.mjs, beside foldSpaceAfter), moves
// each read to the element the hero's settings read:
//   grid    the columns, rows, gaps and item alignment of the grid wrapper become the hero root's own reads at every width the wrapper
//           is drawn at, so the generic resolver writes them to the hero's column, gap and alignment settings, tiered per device.
//   media   the wrapper's padding adds to the media part's own padding side by side (the part sits inside the wrapper), and a box size the
//           wrapper's code declares (width, height, min or max of each) is the media part's where the part declares none.
// A width where the wrapper is not drawn keeps the hero's own read. The wrapper's reads and target are then removed: it paints nothing the
// hero draws. Mutates `reads` and the records' targets; returns one line per node folded, and a line per wrapper that folded nothing.
import { HOST_GRID_SLOT, HOST_MEDIA_SLOT } from './fill-skeleton.mjs';

// What the grid wrapper hands the hero root: its tracks, gaps and the alignment of its items.
export const GRID_PROPS = [ 'grid-template-columns', 'grid-template-rows', 'column-gap', 'row-gap', 'gap', 'align-items', 'justify-items' ];
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const PADDING = SIDES.map( ( s ) => `padding-${ s }` );
const PADDING_SHORTHANDS = [ 'padding', 'padding-inline', 'padding-block' ];
// What a media wrapper hands the media part when the part declares none of it: the wrapper's declared box size.
export const BOX_PROPS = [ 'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height' ];

const px = ( v ) => {
	const n = parseFloat( v );
	return Number.isFinite( n ) ? n : 0;
};
const round2 = ( n ) => Math.round( n * 100 ) / 100;
const drawn = ( s ) => !! s && ! s.missing && !! s.styles;

// Takes the grid wrapper's read of GRID_PROPS onto the root's at one width. Returns the properties moved.
function foldGrid( reads, w, rootId, id ) {
	const own = reads.widths[ w ]?.[ rootId ];
	const wrapper = reads.widths[ w ]?.[ id ];
	if ( ! drawn( own ) || ! drawn( wrapper ) ) {
		return [];
	}
	// A wrapper laid out as a grid makes the hero's own element one where its tracks apply; any other display leaves the hero's own.
	const moved = [ ...GRID_PROPS.filter( ( p ) => undefined !== wrapper.styles[ p ] ), ...( /grid/.test( wrapper.styles.display ?? '' ) ? [ 'display' ] : [] ) ];
	const declared = reads.declared?.[ w ];
	for ( const p of moved ) {
		own.styles[ p ] = wrapper.styles[ p ];
		declared?.[ rootId ] && delete declared[ rootId ][ p ];
		undefined !== declared?.[ id ]?.[ p ] && declared[ rootId ] && ( declared[ rootId ][ p ] = declared[ id ][ p ] );
	}
	// The hero's own element now lays out the wrapper's items, so a gap or a track list on it is judged by the wrapper's layout (its
	// display and the items it lays out), not by the hero's own box as a block with nothing to separate (lib/fill-prop.mjs::gapPaintsNothing).
	if ( moved.includes( 'display' ) ) {
		own.layoutDisplay = wrapper.layoutDisplay ?? wrapper.styles.display;
		undefined !== wrapper.layoutChildren ? ( own.layoutChildren = wrapper.layoutChildren ) : delete own.layoutChildren;
		undefined !== wrapper.layoutItemOf ? ( own.layoutItemOf = wrapper.layoutItemOf ) : delete own.layoutItemOf;
		undefined !== wrapper.layoutLines ? ( own.layoutLines = wrapper.layoutLines ) : delete own.layoutLines;
	}
	return moved;
}

// Adds the media wrapper's padding to the media part's at one width, and hands the part the wrapper's declared box size it declares none of.
function foldMedia( reads, w, partId, id ) {
	const part = reads.widths[ w ]?.[ partId ];
	const wrapper = reads.widths[ w ]?.[ id ];
	if ( ! drawn( part ) || ! drawn( wrapper ) ) {
		return [];
	}
	const declared = reads.declared?.[ w ];
	const moved = [];
	for ( const p of PADDING ) {
		const add = px( wrapper.styles[ p ] );
		if ( add > 0 ) {
			part.styles[ p ] = `${ round2( px( part.styles[ p ] ) + add ) }px`;
			// The sum is no value the code declares.
			declared?.[ partId ] && [ p, ...PADDING_SHORTHANDS ].forEach( ( n ) => delete declared[ partId ][ n ] );
			moved.push( p );
		}
	}
	for ( const p of BOX_PROPS ) {
		const held = declared?.[ id ]?.[ p ];
		if ( undefined !== held && undefined === declared?.[ partId ]?.[ p ] && undefined !== wrapper.styles[ p ] ) {
			part.styles[ p ] = wrapper.styles[ p ];
			declared[ partId ] && ( declared[ partId ][ p ] = held );
			moved.push( p );
		}
	}
	return moved;
}

export function foldHostWrappers( reads, nodes ) {
	const lines = [];
	for ( const rec of nodes ) {
		const holds = rec.targets.filter( ( t ) => [ HOST_GRID_SLOT, HOST_MEDIA_SLOT ].includes( t.slot ) );
		if ( ! holds.length ) {
			continue;
		}
		const rootId = `${ rec.index }:`;
		for ( const t of holds ) {
			const grid = HOST_GRID_SLOT === t.slot;
			const partId = grid ? rootId : `${ rec.index }:${ rec.node.draftHostWrappers?.mediaSlot ?? '' }`;
			const hasPart = grid || ( !! rec.node.draftHostWrappers?.mediaSlot && rec.targets.some( ( x ) => x.id === partId ) );
			const props = new Set();
			const at = [];
			for ( const w of Object.keys( reads?.widths || {} ) ) {
				const moved = hasPart ? ( grid ? foldGrid( reads, w, rootId, t.id ) : foldMedia( reads, w, partId, t.id ) ) : [];
				moved.forEach( ( p ) => props.add( p ) );
				moved.length && at.push( w );
				reads.widths[ w ] && delete reads.widths[ w ][ t.id ];
				reads.declared?.[ w ] && delete reads.declared[ w ][ t.id ];
			}
			// The hero's sweep of a folded property was taken on the hero's own element, which the wrapper replaces: the resolver tiers
			// the three read widths.
			if ( grid && props.size && reads.sweep?.[ rootId ] ) {
				props.forEach( ( p ) => delete reads.sweep[ rootId ][ p ] );
			}
			reads.sweep && delete reads.sweep[ t.id ];
			const name = grid ? 'grid wrapper' : 'media wrapper';
			const finder = grid ? rec.node.draftHostWrappers.grid?.tpl : rec.node.draftHostWrappers.media?.tpl;
			lines.push( props.size ? `node ${ rec.index }: the ${ name } (${ finder }) is read on the hero as ${ [ ...props ].join( ', ' ) } at ${ at.join( ', ' ) }` : `node ${ rec.index }: the ${ name } (${ finder }) folded nothing onto the hero${ hasPart ? '' : ' (the hero reads no media part to fold it onto)' }: its look is an unmapped row` );
		}
		rec.targets = rec.targets.filter( ( t ) => ! [ HOST_GRID_SLOT, HOST_MEDIA_SLOT ].includes( t.slot ) );
	}
	return lines;
}
