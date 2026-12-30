// A carousel that draws its own sliding track (Spec 48 FR-48-1 declared forms): a block whose settings tie the room round its
// `track` part to padding and the space between the items of its `list` part to gap, per device (sgs/testimonial-slider's
// `slideBleed` and `slideGap`). Where the draft draws the whole slider as ONE box that scrolls its row of items sideways, that
// box is paired with the block's root and no draft element stands for the track or the list, so what belongs to them is read
// off the root's box.
//
// carouselTrack( st, rec, ref )   Fill's pass for one node, after its looks are written. The draft's root is a sideways row at
//   a width when its overflow-x is auto or scroll and it lays its items out as a column-flowing grid or a non-wrapping flex
//   row. There: its column gap is the space between the items, so the list's setting takes it and the wrapper gap the root was
//   given for it is taken back (that setting would space the block's own rows instead); its side padding is where an item can
//   still paint before the box clips it, so the track's room setting takes it (the block prints it with an equal negative
//   margin, and the root keeps its own padding); and the box's scrolling and snapping are what the block's track already does,
//   so they are settled, never Custom CSS. At a width where the same slider lays its items out as a grid, the gap between them
//   is still the list's: that width's column gap is written too (the room is the sideways row's alone).
//   A row that snaps, has side padding and states no scroll-padding rests with its first item short of that padding, by the
//   distance it scrolls to snap. The block's track holds the item where its padding puts it, so there the root's side padding
//   moves by that resting offset (left less it, right plus it) and the room takes the larger side, so the track still reaches
//   both screen edges. Returns the settings written.
import { setAttr } from './tree.mjs';
import { blockSchema } from './resolve.mjs';
import { settled } from './fill-resolve-element.mjs';
import { TIERS, cascade } from './fill-scroll-row.mjs';

const SCROLLS = /^(?:auto|scroll)$/;
const LENGTH = /^\d*\.?\d+(?:px|rem|em|vw|%)$/;
// What a box that scrolls sideways declares to do so: the block's track does these itself.
const SCROLLING = /^(?:overflow(?:-x|-y)?|overscroll-behavior(?:-x)?|scroll-behavior|scroll-padding(?:-[a-z-]+)?|scroll-snap-type|scrollbar-width)$/;

// The block's per-device settings for the track's room and the list's gap, or null when it has not both.
export function trackSettings( db, block ) {
	const find = ( element, property ) => db.prepare( "SELECT attr_name FROM block_attributes WHERE block_slug = ? AND css_element = ? AND css_property = ? AND css_state IS NULL AND tier_shape = 'tier_object'" ).get( block, element, property )?.attr_name;
	const room = find( 'track', 'padding' );
	const gap = find( 'list', 'gap' );
	return room && gap ? { room, gap } : null;
}

export function isSidewaysRow( styles ) {
	if ( ! SCROLLS.test( styles?.[ 'overflow-x' ] ?? '' ) ) {
		return false;
	}
	const display = styles.display ?? '';
	if ( /^(?:inline-)?grid$/.test( display ) ) {
		return /^column\b/.test( styles[ 'grid-auto-flow' ] ?? '' );
	}
	return /^(?:inline-)?flex$/.test( display ) && /^row/.test( styles[ 'flex-direction' ] ?? 'row' ) && 'nowrap' === ( styles[ 'flex-wrap' ] ?? 'nowrap' );
}

const isItemGrid = ( styles ) => /^(?:inline-)?grid$/.test( styles?.display ?? '' ) && ! /^column\b/.test( styles[ 'grid-auto-flow' ] ?? '' );

// How far short of the row's left padding its first item rests, in whole px; 0 where the row does not snap, states a
// scroll-padding (the block's track keeps to that itself) or has no side padding. The item's resting left is where layout
// puts it with its tilt left out: the centre of its drawn box less half its layout width.
export function restingOffset( row, item ) {
	const s = row?.styles;
	const pad = parseFloat( s?.[ 'padding-left' ] );
	if ( ! ( pad > 0 ) || 'auto' !== s[ 'scroll-padding-left' ] || ! /^(?:x|inline|both)\b/.test( s[ 'scroll-snap-type' ] ?? '' ) || ! row.rect || ! item?.rect || ! item.layoutRect ) {
		return 0;
	}
	const rests = item.rect.x + ( item.rect.w - item.layoutRect.w ) / 2 - row.rect.x;
	return Math.min( pad, Math.max( 0, Math.round( pad - rests ) ) );
}

// The root's side padding per tier where a sideways row rests off its padding, and the track's room for those tiers. A tier
// narrower than a moved one is written with its own padding, so it does not take the moved values over.
function restingSides( st, rec, rows, read ) {
	const items = ( rec.children ?? [] ).map( ( i ) => st.nodes[ i ]?.targets.find( ( t ) => '' === t.slot ) ).filter( Boolean );
	const sides = {};
	const rooms = {};
	let moved = false;
	for ( const [ tier, w ] of TIERS ) {
		const row = read( w );
		if ( ! row || row.missing ) {
			continue;
		}
		const sideways = rows.some( ( [ t ] ) => t === tier );
		const item = items.map( ( t ) => st.reads.widths[ w ][ t.id ] ).find( ( x ) => x && ! x.missing && x.rect );
		const by = sideways ? restingOffset( row, item ) : 0;
		const left = parseFloat( row.styles?.[ 'padding-left' ] );
		const right = parseFloat( row.styles?.[ 'padding-right' ] );
		if ( ( by || moved ) && Number.isFinite( left ) && Number.isFinite( right ) ) {
			sides[ tier ] = { left: `${ left - by }px`, right: `${ right + by }px`, by, w };
			by && ( rooms[ tier ] = `${ Math.max( left - by, right + by ) }px` );
		}
		moved = moved || by > 0;
	}
	return { sides, rooms };
}

// Writes the moved side padding over the tiers it belongs to; the root's other sides stay as they are.
function moveSidePadding( st, rec, ref, node, sides ) {
	const tiers = Object.entries( sides );
	if ( ! tiers.length || ! blockSchema( rec.name )?.padding ) {
		return false;
	}
	const value = structuredClone( node.attributes.padding ?? {} );
	for ( const [ tier, { left, right } ] of tiers ) {
		value[ tier ] = { ...value[ tier ], left, right };
	}
	const { before, after } = setAttr( node, { attr: 'padding', value, merge: 'replace' } );
	st.out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: 'padding-left', attr: 'padding', before, after, widths: tiers.map( ( [ , s ] ) => s.w ).sort( ( a, b ) => a - b ), how: 'carousel-track', standIn: 'padding-left', note: `side padding moved by where the draft's row rests: ${ tiers.map( ( [ , s ] ) => `${ s.w } ${ s.by }px` ).join( ', ' ) } (lib/fill-carousel-track.mjs)` } );
	return true;
}

export function carouselTrack( st, rec, ref ) {
	const root = rec.targets.find( ( t ) => '' === t.slot );
	const attrs = root && st.db ? trackSettings( st.db, rec.name ) : null;
	if ( ! attrs ) {
		return [];
	}
	const read = ( w ) => st.reads.widths?.[ w ]?.[ root.id ];
	const rows = TIERS.filter( ( [ , w ] ) => ! read( w )?.missing && isSidewaysRow( read( w )?.styles ) );
	if ( ! rows.length ) {
		return [];
	}
	const node = st.flat[ rec.index ];
	const spaced = TIERS.filter( ( [ , w ] ) => rows.some( ( [ , row ] ) => row === w ) || isItemGrid( read( w )?.styles ) );
	const by = ( tiers, value ) => Object.fromEntries( tiers.map( ( [ tier, w ] ) => [ tier, value( read( w ).styles ) ] ).filter( ( [ , v ] ) => LENGTH.test( v ?? '' ) ) );
	// The narrower side, so the room never carries the track past the draft's own box.
	const side = ( s ) => [ s[ 'padding-left' ], s[ 'padding-right' ] ].sort( ( a, b ) => parseFloat( a ) - parseFloat( b ) )[ 0 ];
	const written = [];
	const resting = restingSides( st, rec, rows, read );
	const moved = moveSidePadding( st, rec, ref, node, resting.sides );
	moved && written.push( 'padding' );
	for ( const [ attr, tiers, value, prop, note ] of [ [ attrs.gap, spaced, ( s ) => s[ 'column-gap' ], 'column-gap', 'space between slides' ], [ attrs.room, rows, side, 'padding-left', 'room round the track' ] ] ) {
		const values = { ...by( tiers, value ), ...( moved && attr === attrs.room ? resting.rooms : {} ) };
		const widths = tiers.map( ( [ , w ] ) => w ).sort( ( a, b ) => a - b );
		if ( ! Object.values( values ).some( ( v ) => parseFloat( v ) > 0 ) ) {
			continue;
		}
		const { before, after } = setAttr( node, { attr, value: cascade( values, undefined ), merge: 'replace' } );
		st.out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop, attr, before, after, widths, how: 'carousel-track', standIn: prop, note: `${ note }: ${ tiers.map( ( [ tier, w ] ) => `${ w } ${ values[ tier ] }` ).join( ', ' ) } (lib/fill-carousel-track.mjs)` } );
		written.push( attr );
	}
	if ( written.includes( attrs.gap ) ) {
		takeBackRootGap( st, rec, node );
	}
	const scrolled = rows.map( ( [ , w ] ) => w ).sort( ( a, b ) => a - b );
	for ( let k = st.out.unmapped.length - 1; k >= 0; k-- ) {
		const u = st.out.unmapped[ k ];
		if ( u.node === ref && ! u.slot && ! u.state && SCROLLING.test( u.property ) ) {
			st.out.unmapped.splice( k, 1 );
			settled( st, rec, ref, { property: u.property, value: u.value, widths: scrolled, reason: 'held-by-block', detail: `the draft's box scrolls its items sideways, which the block's own track does (lib/fill-carousel-track.mjs)` } );
		}
	}
	return written;
}

// The wrapper gap written from the row's item gap is undone: the setting returns to what the tree held before it.
function takeBackRootGap( st, rec, node ) {
	for ( let k = st.out.writes.length - 1; k >= 0; k-- ) {
		const w = st.out.writes[ k ];
		if ( w.index === rec.index && ! w.slot && 'gap' === w.attr && /gap$/.test( w.prop ?? '' ) ) {
			null === w.before ? delete node.attributes.gap : ( node.attributes.gap = w.before );
			st.out.writes.splice( k, 1 );
		}
	}
}
