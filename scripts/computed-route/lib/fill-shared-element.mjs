// A block that reads the draft element its parent block reads (the same draftRef and the same root finder: a positioned layer
// and the text inside it, a strip and the words in it, a wrapper and the block it stands for) holds that element's text and
// content settings; the element's box look is drawn once, by the parent. Both blocks reading one element wrote its background,
// border, padding, clip-path and shadow twice, so the clone drew two nested boxes (a tag drawn double, its padding doubled).
//   - parentDrawsBox: the node's root element is the one its parent's root reads, and the parent is a node Fill reads.
//   - BOX_LOOK: the properties that make the box look (background, border and its radii, padding, clip-path, box-shadow).
//   - ancestorPartHolds: a block above the node already wrote the element's padding on one of its parts read at the node's own
//     root element (an accordion's answer padding round the answer's text), so the node's root leaves that padding alone.
//   - rootTwinProps: a part of the block paired to the node's own draft element reads only what the part's settings paint;
//     rootDefersTo: the root leaves that part the properties only the part's settings paint.
// Never a block name, a slot name or a pixel value.
import { snapsOf } from './fill-resolve-state.mjs';
import { LOOSE } from './resolve.mjs';
import { paintedProps, longhandsOf } from './css-families.mjs';
import { refOf } from './tree.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';

export const BOX_LOOK = /^(?:background(?:-(?:color|image|clip|origin|position|repeat|size))?|border(?:-(?:top|right|bottom|left)(?:-(?:left|right))?)?(?:-(?:width|style|color|radius))?|padding(?:-(?:top|right|bottom|left))?|clip-path|box-shadow)$/;

const json = ( v ) => JSON.stringify( v );

// The properties that lay out a container's items: its tracks, flow, gaps, flex direction and wrap, and the alignment of its items.
// An item's own placement (`align-self`, `justify-self`, `flex-grow`, `order`) is the item's and is no part of this family.
export const ITEM_LAYOUT = /^(?:grid-template(?:-.+)?|grid-auto-(?:flow|columns|rows)|(?:row-|column-)?gap|flex-(?:direction|wrap|flow)|justify-(?:content|items)|align-(?:content|items)|place-(?:content|items))$/;

// A set of property names that also holds every container-layout property no setting of the root paints (`extra`): the names can
// be listed (iteration, spread) only for the set's explicit members, and asked (`has`) for the whole family.
class PropSet extends Set {
	constructor( names, extra ) {
		super( names );
		this.extra = extra;
	}

	has( p ) {
		return super.has( p ) || this.extra( p );
	}
}

// The properties the settings of the root's own element paint (a setting whose slot is the root, with its longhands).
function rootPaints( cal ) {
	const own = new Set();
	for ( const s of Object.values( cal?.settings || {} ) ) {
		if ( s && ! s.state && ( s.slots || [ s.slot ] ).some( ( p ) => '' === LOOSE( p ?? '' ) ) ) {
			paintedProps( s ).forEach( ( p ) => [ p, ...longhandsOf( p ) ].forEach( ( q ) => own.add( q ) ) );
		}
	}
	return own;
}

// Whether `target` (a root target of `rec`) is the draft element the root of rec's parent also reads, and that parent was read.
// st: Fill's state; calFor( block, rec ) is the calibration the parent is judged against.
export function parentDrawsBox( st, rec, target ) {
	if ( '' !== target.slot || null === rec.parent || undefined === rec.parent ) {
		return false;
	}
	const parent = st.nodes[ rec.parent ];
	const up = parent.targets.find( ( t ) => '' === t.slot );
	if ( ! up || ! target.finder || json( up.finder ) !== json( target.finder ) ) {
		return false;
	}
	return !! st.calFor( parent.name, parent ) && Object.keys( snapsOf( st, up.id ) ).length > 0;
}

// The padding sides that add up when two nested boxes both paint them.
const SUMS = /^padding(?:-(?:top|right|bottom|left))?$/;

// The padding a block above the node already wrote on one of its parts that reads the node's own root element (the same
// finder): the part is a box round the node, so the node writing the same padding on its root would put the text twice as
// far in. Ancestors are filled before the blocks inside them, so their writes are there to ask. Returns Map( property ->
// { block, ref, slot, attr } ), empty for a part of the node or where no block above holds the element's padding.
// A part a child block draws (`.sgs-<child>__...`) is drawn once in every child (an accordion's content part in each item),
// so the part read at one copy of a repeated draft element holds every other copy's padding too.
const oneCopy = ( finder ) => json( finder?.tpl ? { ...finder, tpl: finder.tpl.replace( /#\d+$/, '' ) } : finder );
const inEveryChild = ( slot, child ) => String( slot ).split( /\s*>\s*|\s+/ ).pop().startsWith( `.sgs-${ String( child.name ).replace( /^sgs\//, '' ) }__` );
const readsSame = ( part, root, child ) => json( part.finder ) === json( root.finder ) || ( inEveryChild( part.slot, child ) && oneCopy( part.finder ) === oneCopy( root.finder ) );

export function ancestorPartHolds( st, rec, target ) {
	const out = new Map();
	if ( '' !== target?.slot || ! target.finder ) {
		return out;
	}
	for ( let child = rec, i = rec.parent; null !== i && undefined !== i; child = st.nodes[ i ], i = st.nodes[ i ].parent ) {
		const up = st.nodes[ i ];
		const ref = refOf( st.flat[ i ] );
		for ( const t of up.targets.filter( ( x ) => '' !== x.slot && readsSame( x, target, child ) ) ) {
			for ( const w of st.out.writes.filter( ( x ) => x.node === ref && ( x.readSlot ?? x.slot ) === t.slot && SUMS.test( String( x.prop ?? '' ) ) ) ) {
				out.has( w.prop ) || out.set( w.prop, { block: up.name, ref, slot: t.slot, attr: w.attr } );
			}
		}
	}
	return out;
}

// A part of a block the skeleton paired to the node's own draft element that holds the block's other read parts: the draft
// lays the block's items out on its root, so that element is the block's root and the items' container at once (a gallery's
// image grid, lib/skeleton-part-slots.mjs::itemSlots `container`). The part's target reads only the properties the block's settings paint at the part (each resting setting
// whose slot is the part, with its longhands, and each property calibration discovered a setting changing there); the
// element's box, its placement in its parent and its text are the root's, read once on the root target, so a margin or a
// padding is never written twice. Returns that set of properties, or null for a target that is not such a part. A target
// that carries `only` (lib/part-derive.mjs, a glyph drawn as a character) reads just those properties.
export function rootTwinProps( cal, rec, target ) {
	if ( ! target?.slot || ! target.finder ) {
		return null;
	}
	const root = ( rec.targets || [] ).find( ( t ) => '' === t.slot );
	const at = LOOSE( target.slot );
	// Only a part that holds other parts the draft is read at (the items' container) is the root's layout box; a leaf part read
	// at the root's element (a form field's input, whose look its host block holds) keeps every property.
	const holds = ( rec.targets || [] ).some( ( t ) => t !== target && LOOSE( t.slot ?? '' ).startsWith( `${ at } > ` ) );
	if ( ! root || json( root.finder ) !== json( target.finder ) ) {
		return null;
	}
	// A part that names the properties it reads (`only`: a glyph drawn as a character, read for its font-size) reads those and
	// no others, whether or not it holds other parts.
	if ( target.only?.length ) {
		return new Set( target.only );
	}
	if ( ! holds ) {
		return null;
	}
	// The container's own layout (its tracks, flow, gaps and alignment) is the part's too, where no setting of the root paints it: the
	// draft's one element lays the items out, and the root of the block lays nothing out, so a rule or setting written on the root
	// would paint an element that holds no items (a timeline's columns land on `.sgs-timeline__list`, not on the block's root).
	const rootOwn = rootPaints( cal );
	const out = new PropSet( [], ( p ) => ITEM_LAYOUT.test( p ) && ! rootOwn.has( p ) );
	for ( const s of Object.values( cal?.settings || {} ) ) {
		if ( s && ! s.state && ( s.slots || [ s.slot ] ).some( ( p ) => 'string' === typeof p && LOOSE( p ) === at ) ) {
			paintedProps( s ).forEach( ( p ) => [ p, ...longhandsOf( p ) ].forEach( ( q ) => out.add( q ) ) );
		}
	}
	// A part whose setting paints the least height or width holds a height or width the draft declares (lib/fill-dimensions.mjs
	// writes it as that minimum), unless the root has a setting for either: the basket button's 48px is its trigger's, and
	// on the root it would size a wrapper round a button that stays at its own minimum.
	for ( const p of [ 'height', 'width' ] ) {
		out.has( `min-${ p }` ) && ! rootOwn.has( p ) && ! rootOwn.has( `min-${ p }` ) && out.add( p );
	}
	// A layout mode's own box mechanics at the part (a swipe row's shadow-bleed padding and its cancelling margin) are no
	// reading of the draft's box: the draft's padding and margin stay the root's.
	for ( const props of Object.values( cal?.discovered || {} ) ) {
		for ( const [ p, e ] of Object.entries( props || {} ) ) {
			e && ! e.state && ! BOX_LOOK.test( p ) && ! /^margin(?:-|$)/.test( p ) && ( e.slots || [] ).some( ( q ) => LOOSE( q ) === at ) && out.add( p );
		}
	}
	return out;
}

// The root's half of the same pairing: on the root target of a node whose draft element is also one of its item containers
// (rootTwinProps), the properties that container reads and no setting at the root paints (its tracks, its flow, its overflow)
// are the container's, read there once; the root writes no rule of its own for them, which would land on an element that lays
// nothing out. Returns { slot, props } for the container, or null.
export function rootDefersTo( cal, rec, target ) {
	if ( '' !== target?.slot ) {
		return null;
	}
	const part = ( rec.targets || [] ).map( ( t ) => ( { t, props: rootTwinProps( cal, rec, t ) } ) ).find( ( x ) => x.props );
	if ( ! part ) {
		return null;
	}
	const own = rootPaints( cal );
	return { slot: part.t.slot, props: new PropSet( [ ...part.props ].filter( ( p ) => ! own.has( p ) ), ( p ) => part.props.has( p ) && ! own.has( p ) ) };
}

// The draft's one border-box holds both a width cap and side padding, and a block above holds that padding on its part round this
// element: the block's own cap is the draft's less the padding held outside it, so its words wrap at the draft's width. draft: the
// max-width per width; snaps: the element's reads per width. Returns { draft, cut: { width: px } }, or null where nothing is cut.
export function capInsideHeld( st, rec, target, snaps, draft ) {
	if ( '' !== target?.slot || ! target.finder ) {
		return null;
	}
	const sides = new Set();
	for ( let child = rec, i = rec.parent; null !== i && undefined !== i; child = st.nodes[ i ], i = st.nodes[ i ].parent ) {
		const ref = refOf( st.flat[ i ] );
		for ( const t of st.nodes[ i ].targets.filter( ( x ) => '' !== x.slot && readsSame( x, target, child ) ) ) {
			// A side the part already shows with no write (its default look) is held by it too.
			const held = [ ...st.out.writes.filter( ( x ) => x.node === ref && ( x.readSlot ?? x.slot ) === t.slot ), ...( st.out.settled || [] ).filter( ( x ) => x.node === ref && x.slot === t.slot && [ 'equal', 'already-set' ].includes( x.reason ) ).map( ( x ) => ( { prop: x.property } ) ) ];
			held.forEach( ( x ) => [ 'padding', 'padding-left', 'padding-right' ].includes( x.prop ) && ( 'padding' === x.prop ? [ 'padding-left', 'padding-right' ] : [ x.prop ] ).forEach( ( p ) => sides.add( p ) ) );
		}
	}
	const out = { ...draft };
	const cut = {};
	for ( const [ w, value ] of Object.entries( draft ) ) {
		const styles = snaps[ w ]?.styles || {};
		// The used width is the layout box's only where the box is sized by its border box (a content box's is narrower).
		const borderBox = Math.abs( ( snaps[ w ]?.layoutRect?.w ?? NaN ) - parseFloat( styles.width ) ) < PX_TOL;
		const px = borderBox && /^[\d.]+px$/.test( String( value ) ) ? [ ...sides ].reduce( ( sum, p ) => sum + ( parseFloat( styles[ p ] ) || 0 ), 0 ) : 0;
		if ( px > 0 && parseFloat( value ) > px ) {
			cut[ w ] = px;
			out[ w ] = `${ Math.round( ( parseFloat( value ) - px ) * 1000 ) / 1000 }px`;
		}
	}
	return Object.keys( cut ).length ? { draft: out, cut } : null;
}
