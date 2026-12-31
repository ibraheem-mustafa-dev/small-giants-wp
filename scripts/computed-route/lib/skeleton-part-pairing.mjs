// The general pairing of paint conservation (Spec 48 section 3.4): which of a block's measured parts an absorbed draft element
// is, decided by what the part is rather than by where the block's markup puts it. A block that draws its own inner parts (a
// picker's chips, a tiles field's tiles and their marks) swallows the draft elements that are those parts; their looks reach
// the clone only when the skeleton names the draft element at the part's calibrated slot (`draftSlots`). The slot walk
// (lib/skeleton-conserve-slots.mjs::walkSlot) lands only where the draft's markup has the block's shape; this pairing runs
// where it gives up.
//
// Everything block-specific comes from the block's calibration: its default paint (`elements`: each part's selector path with
// `_tag` and `_position` per width), its parts' own words and boxes inside the block where the paint file records them
// (`parts`), its settings (the slot each is calibrated at) and its text fields
// (`text`). Both sides are described by signals each carries:
// - kind: a control, a picture, a glyph, a mark (a box with no words), words, or a box holding other boxes;
// - repetition: a part whose path counts `:nth-of-type` steps repeats once per item, and so does a draft element with loop
//   copies or same-shaped sibling controls; the counts must be equal;
// - out of flow: a draft element absolutely or fixed placed at every width it is drawn at is only an out-of-flow part, and
//   one placed so at some widths only may be either;
// - structure (decided before paint, which only breaks what structure leaves): an element inside a paired element pairs only
//   inside that pair's part, preferring that part's direct children; an element inside a draft element the node already holds at
//   a part's slot (`taken`) pairs inside that part the same way, and an element that holds a slot itself is one of the parts it
//   holds; a wrapper (a box) is the part that holds the most of its contents already placed in one part (the tightest of equals;
//   a choice made in one round only grows outward to a part round it, so the rounds converge); a wrapper of wordless marks only
//   is the part whose shown children are as many marks; the words a control holds itself are drawn by the one plain words part
//   inside its part, so a words element beside them is another words part (an ornament); the host's sole box child of about its
//   width, and that box's own sole box child, are the box the block draws as its root, not a part; a wordless box no part fits
//   inside its enclosing element's part is drawn flat by the block (`flat`: recorded as unpaired, not a problem), while an
//   element with words of its own is never flat, so its gap stays listed;
// - holds: a box that holds only an icon (a glyph or picture inside it, no words) keeps the parts that hold only an icon, and one
//   that holds words and no icon drops them, so a badge round an icon is never confused with a card of text drawn in the same paint;
//   a control showing words drops the control parts that hold no part (an option's hidden input), so a pick
//   chip is the option the block draws, never the field behind it;
// - words: where several parts fit, a worded element keeps the parts printing the same words, else the parts printing the
//   same kind of words (a number, a price, other words);
// - summary row: a draft control that holds words and a caret (a label and a glyph that points down or turns, as a disclosure
//   toggle draws it) is a menu's summary row, so it fits the block's disclosure summary part (a `summary` element) even
//   where that part is out of flow or prints no words of its own; a link with a trailing icon and no caret is not one;
// - place: where several parts still fit, the part whose box centre inside the block lies nearest the element's centre inside
//   its host, both as shares of the block's size, when it is near (PLACE_NEAR) and every other part at least twice as far.
// A part and its sole visible child of the same width are one visible box (a label drawn round a pill). A pairing is used only
// when exactly one part fits; two draft elements in one item claiming the same part are both left unpaired. A loop's other
// items are read at the element in the same place only when it is the same sort of element (words, glyph, control, picture or
// blank). Nothing here names a block, a part or a class.
import { judgedWidth } from './per-width.mjs';
import { copylessKey } from './fact-key.mjs';
import { looksOfEntry, styleOf } from './skeleton-paint-conservation.mjs';
import { paintedProps } from './css-families.mjs';
import { contentParts, partName } from './skeleton-part-content.mjs';
import { kitShown } from '../../../plugins/sgs-blocks/src/components/kitShown.js';

const NTH = /:nth-of-type\((\d+)\)/g;
const PSEUDO = /::(before|after)$/;
const WIDTH = '1440';
// The kinds in the order one visible box takes its kind from its members.
const KINDS = [ 'control', 'picture', 'glyph', 'words', 'mark', 'box' ];
// The kinds of part a draft element of each kind may be: a glyph drawn as a character may be a part drawn as a box (a tick
// mark); a box with no words is never an icon part, which draws nothing until an icon is chosen.
export const FITS = { control: [ 'control' ], picture: [ 'picture' ], glyph: [ 'glyph', 'mark' ], mark: [ 'mark' ], words: [ 'words' ], box: [ 'box' ] };
const CONTROL_TAGS = new Set( [ 'button', 'a', 'label', 'summary', 'select', 'input', 'textarea' ] );
const CONTROL_ROLES = new Set( [ 'button', 'radio', 'checkbox', 'tab', 'option', 'link', 'switch', 'menuitemradio' ] );
const PICTURE_TAGS = new Set( [ 'img', 'picture', 'video' ] );
const GLYPH_TAGS = new Set( [ 'svg', 'path', 'g', 'circle', 'rect', 'polygon', 'use', 'line', 'ellipse' ] );
const NO_PAINT = /^(?:|transparent|rgba\(\s*0,\s*0,\s*0,\s*0\s*\))$/;
const ALNUM = /[\p{L}\p{N}]/u;
// The largest distance, as a share of the block's width and height, at which a part's place decides, and how much nearer it
// must be than the next part.
export const PLACE_NEAR = 0.12;
const LIST_TAGS = new Set( [ 'ul', 'ol', 'menu' ] );
// The properties that set type: a part whose resting settings write any of them prints words in that type.
const TYPE_PROPS = new Set( [ 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform', 'color' ] );
// The type the inventory reads per width (an element's `resolved`): words in two of these are in two types.
const TYPE_READ = [ 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform' ];
const PLACE_MARGIN = 2;
// The properties no element shows by itself: motion, transitions and the keywords that only change how a value animates or is
// hit. A part whose settings paint only these is read for no look.
const NOT_SHOWN = /^(?:transition|animation|interpolate-size|will-change|cursor|pointer-events|touch-action|user-select|scroll-|overscroll-|view-transition|contain|content-visibility)/;
// Whether a setting's entry paints something an element shows: one that names no property is taken to, as it was before.
export const showsAnElement = ( entry ) => ( ( props ) => ! props.length || props.some( ( prop ) => ! NOT_SHOWN.test( prop ) ) )( paintedProps( entry ) );
// The second candidate of an element whose part another element of the same item also claims.
const SHARED = Object.freeze( { head: '(another element of the same item claims this part)', shared: true, inside: new Set() } );

export const templateOf = ( path ) => String( path ?? '' ).replace( NTH, ':nth-of-type(n)' );

// The parts (as templates) a block's resting settings set type on: a setting with no state or the current one whose property,
// or one of its listed properties (css-families.mjs::paintedProps), is a type property.
export function typedSlots( settings ) {
	return new Set( Object.values( settings || {} ).filter( ( st ) => ( ! st?.state || 'current' === st.state ) && paintedProps( st ).some( ( p ) => TYPE_PROPS.has( p ) ) ).flatMap( ( st ) => [ st.slot, ...( st.slots || [] ) ] ).filter( Boolean ).map( templateOf ) );
}
// The slots a setting paints by inheritance: its record's `reaches` (the parts under its first slot that take the inherited
// property and do not paint it themselves), read under each of its slots, as each repeated item draws the same parts.
// elements: the look's paint, whose paths are the parts that exist.
export function reachedSlots( entry, elements = {} ) {
	const from = entry?.slot;
	if ( 'string' !== typeof from || ! entry.reaches?.length ) {
		return [];
	}
	const under = entry.reaches.filter( ( r ) => r !== from && ( '' === from || r.startsWith( `${ from } > ` ) ) ).map( ( r ) => r.slice( from.length ) );
	return [ ...new Set( [ from, ...( entry.slots || [] ) ].flatMap( ( slot ) => under.map( ( tail ) => ( '' === slot ? tail : `${ slot }${ tail }` ) ) ) ) ].filter( ( path ) => path in elements );
}
const levelOf = ( path ) => ( String( path ?? '' ).match( NTH ) || [] ).length;
const px = ( v ) => {
	const n = parseFloat( v );
	return Number.isFinite( n ) ? n : null;
};
const parentOf = ( t ) => ( PSEUDO.test( t ) ? t.replace( PSEUDO, '' ) : t.includes( ' > ' ) ? t.slice( 0, t.lastIndexOf( ' > ' ) ) : '' );
// Whether a part's reading is `display: none` at every width it was read at (a part the block does not draw in its default look).
const neverShown = ( byWidth ) => {
	const reads = Object.values( byWidth || {} ).filter( ( v ) => v && 'object' === typeof v && 'display' in v );
	return reads.length > 0 && reads.every( ( v ) => 'none' === v.display );
};
// Whether a part is a link in a run of words (an `a` drawn inline at every width it was read at), which only such a link fills.
const proseLink = ( tag, byWidth ) => 'a' === tag && ( ( reads ) => reads.length > 0 && reads.every( ( v ) => 'inline' === v.display ) )( Object.values( byWidth || {} ).filter( ( v ) => v && 'object' === typeof v && 'display' in v ) );
const atWidth = ( byWidth ) => byWidth?.[ WIDTH ] ?? Object.values( byWidth || {} ).find( ( v ) => v && v._tag ) ?? Object.values( byWidth || {} )[ 0 ] ?? {};

// A short run of characters with no letter or digit, or one character: drawn as a glyph, never read as words.
export const glyphy = ( s ) => {
	const t = String( s ?? '' ).trim();
	return [ ...t ].length === 1 || ( t.length > 0 && t.length <= 6 && ! ALNUM.test( t ) );
};

// The block's measured parts, one per template (a path with every `:nth-of-type(k)` as `(n)`), merged into visible boxes.
// elements: the calibration's default paint ({ path: { width: values } }); textPaths: the paths the block prints its text
// fields at; recorded: the paint file's `parts` ({ path: { words?, box: { width: [ x, y, w, h ] } } }), where a part's words
// and box come from (a template's first instance). Returns { parts: Map( template -> part ), groups: Map( head -> group ),
// headOf: Map( template -> head ), rootBox }.
export function partModel( elements = {}, textPaths = [], recorded = {} ) {
	const seen = new Map();
	for ( const [ path, r ] of Object.entries( recorded || {} ) ) {
		seen.has( templateOf( path ) ) || seen.set( templateOf( path ), r );
	}
	const parts = new Map();
	for ( const [ path, byWidth ] of Object.entries( elements || {} ) ) {
		const pseudo = PSEUDO.test( path );
		if ( path.includes( '::' ) && ! pseudo ) {
			continue;
		}
		const t = templateOf( path );
		const v = atWidth( byWidth );
		// A repeated part some item draws as a link or button is one, whatever tag its first item has (a menu item with no address).
		if ( parts.has( t ) ) {
			const tag = String( v._tag ?? '' ).toLowerCase();
			CONTROL_TAGS.has( tag ) && ! CONTROL_TAGS.has( parts.get( t ).tag ) && ( parts.get( t ).tag = tag );
			continue;
		}
		const oof = [ 'absolute', 'fixed' ].includes( v._position );
		const width = px( v.width );
		parts.set( t, {
			template: t, tag: String( v._tag ?? '' ).toLowerCase(), pseudo, oof, level: levelOf( path ), parent: '' === t ? null : parentOf( t ), width,
			hidden: oof && null !== width && width <= 1.5, none: neverShown( byWidth ), prose: proseLink( String( v._tag ?? '' ).toLowerCase(), byWidth ),
			words: seen.get( t )?.words ?? null, box: seen.get( t )?.box?.[ judgedWidth( seen.get( t ) ) ] ?? null,
			painted: ! NO_PAINT.test( String( v[ 'background-color' ] ?? '' ).trim() ) || ( px( v[ 'border-top-width' ] ) ?? 0 ) > 0,
		} );
	}
	// A part inside one the block never displays is never displayed either.
	const never = ( p ) => p.none || ( null !== p.parent && !! parts.get( p.parent ) && never( parts.get( p.parent ) ) );
	for ( const p of parts.values() ) {
		p.never = never( p );
	}
	const texts = new Set( ( textPaths || [] ).map( templateOf ) );
	for ( const p of parts.values() ) {
		p.kids = [ ...parts.values() ].filter( ( q ) => q.parent === p.template && q !== p );
		p.shown = p.kids.filter( ( q ) => ! q.hidden && ! q.pseudo );
	}
	for ( const p of parts.values() ) {
		p.kind = p.pseudo ? 'mark'
			: CONTROL_TAGS.has( p.tag ) || p.kids.some( ( q ) => 'input' === q.tag ) ? 'control'
				: PICTURE_TAGS.has( p.tag ) ? 'picture'
					: GLYPH_TAGS.has( p.tag ) ? 'glyph'
						: p.shown.length && ! p.shown.every( ( q ) => q.prose ) ? 'box'
							: p.words && ALNUM.test( p.words ) ? ( glyphy( p.words ) ? 'glyph' : 'words' )
							: ! texts.has( p.template ) && p.painted ? 'mark' : 'words';
	}
	// A part and its sole visible child at the same repetition and width are one visible box.
	const headOf = new Map( [ ...parts.keys() ].map( ( t ) => [ t, t ] ) );
	for ( const t of [ ...parts.keys() ].sort( ( a, b ) => a.length - b.length ) ) {
		const p = parts.get( t );
		const c = 1 === p.shown.length ? p.shown[ 0 ] : null;
		if ( c && c.level === p.level && null !== p.width && null !== c.width && Math.abs( p.width - c.width ) <= Math.max( 2, 0.1 * p.width ) ) {
			headOf.set( c.template, headOf.get( t ) );
		}
	}
	const groups = new Map();
	for ( const [ t, h ] of headOf ) {
		( groups.get( h ) ?? groups.set( h, { head: h, members: [] } ).get( h ) ).members.push( t );
	}
	for ( const g of groups.values() ) {
		const ms = g.members.map( ( t ) => parts.get( t ) );
		const head = parts.get( g.head );
		Object.assign( g, {
			kind: ms.map( ( p ) => p.kind ).sort( ( a, b ) => KINDS.indexOf( a ) - KINDS.indexOf( b ) )[ 0 ],
			level: head.level, painted: ms.some( ( p ) => p.painted ), oof: ms.some( ( p ) => p.oof ), hidden: ms.every( ( p ) => p.hidden ), never: ms.every( ( p ) => p.never ), pseudo: head.pseudo, root: g.members.includes( '' ),
			parentHead: null === head.parent ? null : headOf.get( head.parent ) ?? null,
			words: ms.map( ( p ) => p.words ).find( Boolean ) ?? null, box: head.box,
		} );
	}
	for ( const g of groups.values() ) {
		g.inside = new Set( [ ...parts.keys() ].filter( ( t ) => ! g.members.includes( t ) && g.members.some( ( m ) => ( '' === m ? '' !== t : t.startsWith( `${ m } > ` ) || t.startsWith( `${ m }::` ) ) ) ).map( ( t ) => headOf.get( t ) ) );
	}
	return { parts, groups, headOf, rootBox: parts.get( '' )?.box ?? null };
}

// The repeated items of a look that differ in kind: an item that opens something (below it a disclosure, or a part the look
// never displays that holds parts: a submenu, a mega panel) and a plain one. elements: the look's default paint. Returns
// { copies( path ): { opens: [ k ], plain: [ k ] } for the loop the path's first `:nth-of-type` step counts, or null where its
// items are all of one kind; of( template ): the Set of kinds (true: opens) of the items that draw the part, or null }. A part the
// default paint lacks is drawn where the nearest part round it is.
export function itemKinds( elements = {} ) {
	const FIRST = /^(.*?):nth-of-type\((\d+)\)/;
	const paths = Object.keys( elements );
	const opening = ( item ) => paths.some( ( p ) => p.startsWith( `${ item } > ` ) && ( [ 'details', 'summary' ].includes( String( atWidth( elements[ p ] )._tag ?? '' ).toLowerCase() ) || ( neverShown( elements[ p ] ) && paths.some( ( q ) => q.startsWith( `${ p } > ` ) ) ) ) );
	const loops = new Map();
	for ( const [ item, loop, k ] of paths.map( ( p ) => FIRST.exec( p ) ).filter( Boolean ) ) {
		const c = loops.get( loop ) ?? loops.set( loop, { opens: [], plain: [] } ).get( loop );
		[ ...c.opens, ...c.plain ].includes( Number( k ) ) || c[ opening( item ) ? 'opens' : 'plain' ].push( Number( k ) );
	}
	const copies = ( path ) => ( ( c ) => ( c?.opens.length && c.plain.length ? c : null ) )( loops.get( FIRST.exec( path )?.[ 1 ] ) );
	const drawn = new Map();
	for ( const p of paths.filter( copies ) ) {
		( drawn.get( templateOf( p ) ) ?? drawn.set( templateOf( p ), new Set() ).get( templateOf( p ) ) ).add( copies( p ).opens.includes( Number( FIRST.exec( p )[ 2 ] ) ) );
	}
	const of = ( t ) => drawn.get( t ) ?? ( t ? of( parentOf( t ) ) : null );
	return { copies, of };
}

// What kind of words a text is: a number, a price, other words, or null for none.
export const wordsClass = ( s ) => {
	const t = String( s ?? '' ).replace( /\s+/g, ' ' ).trim();
	if ( '' === t ) {
		return null;
	}
	if ( /^[+-]?\d+$/.test( t ) ) {
		return 'number';
	}
	return /^[^\p{L}\d]{0,3}\d[\d,.]*[^\p{L}\d]{0,3}$/u.test( t ) ? 'price' : 'words';
};
const sameWords = ( a, b ) => String( a ?? '' ).replace( /\s+/g, ' ' ).trim().toLowerCase() === String( b ?? '' ).replace( /\s+/g, ' ' ).trim().toLowerCase();

// The parts among cands that print what draft element e prints: the same words, else the same kind of words where that
// leaves fewer; cands as they are when e prints none or no part prints the like.
export function byWords( cands, e ) {
	const k = wordsClass( e.words );
	if ( ! k ) {
		return cands;
	}
	const same = cands.filter( ( g ) => g.words && sameWords( g.words, e.words ) );
	if ( same.length ) {
		return same;
	}
	const kind = cands.filter( ( g ) => g.words && wordsClass( g.words ) === k );
	return kind.length && kind.length < cands.length ? kind : cands;
}

// The part among cands whose place inside the block decides for draft element e inside host: the nearest by box centre, both
// as shares of the block's size at the widest width, when it lies within PLACE_NEAR and every other part with a box at least
// PLACE_MARGIN times as far; else cands as they are. rootBox: the block root's recorded box.
export function byPlace( cands, e, host, rootBox ) {
	const b = boxOf( e );
	const h = boxOf( host );
	if ( ! rootBox || ! ( rootBox[ 2 ] > 0 && rootBox[ 3 ] > 0 && h.w > 0 && h.h > 0 ) || ! Number.isFinite( b.x ) || ! Number.isFinite( b.w ) ) {
		return cands;
	}
	const at = [ ( b.x - h.x + ( b.w / 2 ) ) / h.w, ( b.y - h.y + ( b.h / 2 ) ) / h.h ];
	const placed = cands.filter( ( g ) => Array.isArray( g.box ) )
		.map( ( g ) => ( { g, d: Math.hypot( ( ( g.box[ 0 ] + ( g.box[ 2 ] / 2 ) ) / rootBox[ 2 ] ) - at[ 0 ], ( ( g.box[ 1 ] + ( g.box[ 3 ] / 2 ) ) / rootBox[ 3 ] ) - at[ 1 ] ) } ) )
		.sort( ( x, y ) => x.d - y.d );
	if ( ! placed.length || placed[ 0 ].d > PLACE_NEAR || ( placed[ 1 ] && placed[ 1 ].d < PLACE_MARGIN * placed[ 0 ].d ) ) {
		return cands;
	}
	return [ placed[ 0 ].g ];
}

const visible = ( e ) => ! e.visible || Object.values( e.visible ).some( Boolean );
const boxOf = ( e ) => e.box?.[ judgedWidth( e ) ] ?? Object.values( e.box || {} )[ 0 ] ?? {};
// Whether a draft element is out of flow at each width it is drawn at: [ true ], [ false ] or both (a count badge the draft
// pins to its button's corner only on the phone).
const OUT_OF_FLOW = [ 'absolute', 'fixed' ];
export const flowsOf = ( e ) => {
	if ( 'string' === typeof e.position ) {
		return [ OUT_OF_FLOW.includes( e.position ) ];
	}
	const at = Object.entries( e.position || {} ).filter( ( [ w, v ] ) => v && ( ! e.visible || e.visible[ w ] ) ).map( ( [ , v ] ) => OUT_OF_FLOW.includes( v ) );
	return at.length ? [ ...new Set( at ) ] : [ false ];
};

// The characters a disclosure caret is typed as (pointing down, up or, for a collapsed row, right); a trailing arrow such as
// a right angle quote is a link's, not a toggle's.
const CARET_CHARS = new Set( [ '\u25BE', '\u25BC', '\u25BF', '\u25BD', '\u2304', '\u2335', '\u02C5', '\u2228', '\u23F7', '\u25B4', '\u25B2', '\u23F6', '\u02C4', '\u2227', '\u2303', '\u25B8' ] );
const SHAPE = /<(polyline|polygon|path|line|circle|rect|ellipse)\b([^>]*)>/gi;
// The numbers in a points list or a path's arguments ("4-4" is 4 and -4).
const numbersOf = ( text ) => ( String( text ?? '' ).match( /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi ) || [] ).map( Number );

// Whether a rendered svg draws a chevron: one shape of three corners that do not lie on a line (a polyline of three points,
// or a path of a move and two lines). An arrow is two shapes, a circle or a plus is more.
export function drawsChevron( markup ) {
	const shapes = [ ...String( markup ?? '' ).matchAll( SHAPE ) ];
	if ( 1 !== shapes.length ) {
		return false;
	}
	const [ , tag, attrs ] = shapes[ 0 ];
	let pts = [];
	if ( 'polyline' === tag.toLowerCase() ) {
		const nums = numbersOf( attrs.match( /\bpoints\s*=\s*["']([^"']*)["']/i )?.[ 1 ] );
		for ( let i = 0; i + 1 < nums.length; i += 2 ) {
			pts.push( [ nums[ i ], nums[ i + 1 ] ] );
		}
	} else if ( 'path' === tag.toLowerCase() ) {
		const d = attrs.match( /\bd\s*=\s*["']([^"']*)["']/i )?.[ 1 ] ?? '';
		if ( /[^MmLlHhVv\d\s,.\-eE]/.test( d ) ) {
			return false;
		}
		let at = [ 0, 0 ];
		for ( const [ , cmd, args ] of d.matchAll( /([MmLlHhVv])([^MmLlHhVv]*)/g ) ) {
			const n = numbersOf( args );
			const rel = cmd === cmd.toLowerCase();
			const c = cmd.toUpperCase();
			const step = 'H' === c || 'V' === c ? 1 : 2;
			for ( let i = 0; i + step <= n.length; i += step ) {
				const x = 'V' === c ? at[ 0 ] : ( rel ? at[ 0 ] : 0 ) + n[ i ];
				const y = 'H' === c ? at[ 1 ] : ( rel ? at[ 1 ] : 0 ) + n[ 'V' === c ? i : i + 1 ];
				at = [ x, y ];
				pts.push( at );
			}
		}
	}
	if ( 3 !== pts.length || pts.flat().some( ( v ) => ! Number.isFinite( v ) ) ) {
		return false;
	}
	const [ a, b, c ] = pts;
	return 0 !== ( ( b[ 0 ] - a[ 0 ] ) * ( c[ 1 ] - a[ 1 ] ) ) - ( ( b[ 1 ] - a[ 1 ] ) * ( c[ 0 ] - a[ 0 ] ) );
}

// Whether a draft element is a caret: a typed down or up pointer; an svg that draws a chevron; or a glyph holder with no words
// that turns when the row opens (a transform of its own with a transition on it).
export function isCaret( e, kids = () => [] ) {
	const words = String( e.words ?? '' ).trim();
	if ( words ) {
		return CARET_CHARS.has( words );
	}
	if ( 'svg' === String( e.tag ?? '' ).toLowerCase() && drawsChevron( e.svg ) ) {
		return true;
	}
	const style = String( e.attrs?.style ?? '' );
	return /transform\s*:[^;]*rotate\(/i.test( style ) && /transition(?:-property)?\s*:[^;]*\btransform\b/i.test( style ) && ! kids( e ).some( ( k ) => ALNUM.test( String( k.words ?? '' ) ) );
}

// Whether a block's calibrated parts include a disclosure summary part (a control part that is a `summary` element).
export function drawsSummaryPart( calibration ) {
	const model = partModel( calibration?.elements || {}, Object.values( calibration?.text || {} ).map( ( x ) => x?.path ).filter( Boolean ), calibration?.parts );
	return [ ...model.groups.values() ].some( ( g ) => ! g.root && ! g.hidden && 'control' === g.kind && 'summary' === model.parts.get( g.head )?.tag );
}

// Whether a draft control is a menu's summary row: it holds words (its own or a descendant's, not a lone glyph) and a caret
// somewhere below it. kids( element ): its children in order.
export function isSummaryRow( e, kids ) {
	const tag = String( e.tag ?? '' ).toLowerCase();
	if ( ! CONTROL_TAGS.has( tag ) && ! CONTROL_ROLES.has( String( e.attrs?.role ?? '' ).toLowerCase() ) ) {
		return false;
	}
	let words = false;
	let caret = false;
	const walk = ( x ) => kids( x ).filter( visible ).forEach( ( k ) => {
		const w = String( k.words ?? '' ).trim();
		words = words || ( ALNUM.test( w ) && ! glyphy( w ) );
		caret = caret || isCaret( k, kids );
		walk( k );
	} );
	walk( e );
	return words && caret;
}

// What a draft element is, from its tag, role, words and visible children. kids( element ) gives its children.
export function draftKind( e, kids ) {
	const tag = String( e.tag ?? '' ).toLowerCase();
	const role = String( e.attrs?.role ?? '' ).toLowerCase();
	const shown = kids( e ).filter( visible );
	const words = String( e.words ?? '' ).trim();
	if ( CONTROL_TAGS.has( tag ) || CONTROL_ROLES.has( role ) ) {
		return 'control';
	}
	if ( PICTURE_TAGS.has( tag ) || ( ! shown.length && /url\(/.test( String( e.attrs?.style ?? '' ) ) ) ) {
		return 'picture';
	}
	if ( 'svg' === tag ) {
		return 'glyph';
	}
	if ( shown.length ) {
		return 'box';
	}
	return '' === words ? 'mark' : glyphy( words ) ? 'glyph' : 'words';
}

// The elements of `elements` that lie outside the host's subtree and do not hold it (kids( element ): children in order; the host's own
// element is never beside itself): the draft draws them next to the host, and the block that absorbed them draws them inside itself.
// An element round the host (a product tile round the card its block reads) is the host's wrapper, never a part beside it.
export function besideHost( host, elements, kids ) {
	const within = ( x ) => {
		const seen = new Set();
		const mark = ( y ) => kids( y ).forEach( ( k ) => ! seen.has( k ) && ( seen.add( k ), mark( k ) ) );
		mark( x );
		return seen;
	};
	if ( ! host ) {
		return [];
	}
	const inside = within( host );
	return elements.filter( ( e ) => e !== host && ! inside.has( e ) && ! within( e ).has( host ) );
}

// A length stated in px, or null for anything else (auto, a percentage, nothing).
const setPx = ( v ) => ( /^\d+(\.\d+)?px$/.test( String( v ?? '' ).trim() ) ? String( v ).trim() : null );

// Whether the block draws the part at `path` at a fixed size of its own and the draft element states one too: one element of the
// block, holding no words, whose default look has the same px width and height at every width; and a draft element that holds no
// words and states its width and height in px. Such an element is read at the part's slot even where no setting paints its looks,
// so Fill compares its size, and a different one is written to the block's Custom CSS.
function drawsOwnSize( { e, path, elements, words } ) {
	const sizes = Object.values( elements[ path ] || {} ).map( ( v ) => ( setPx( v?.width ) && setPx( v?.height ) ? `${ v.width } ${ v.height }` : '' ) );
	const stated = styleOf( e.attrs?.style );
	return ! words && '' === String( e.allText ?? '' ).trim() && !! setPx( stated.width ) && !! setPx( stated.height ) && 1 === new Set( sizes ).size && '' !== sizes[ 0 ];
}

// The slots and readings of a host's absorbed elements the slot walk left. host: the block's draft element; absorbed:
// [ { element, looks } ] (`looks: null` is an element whose paint is not in question: it pairs with the part it is whatever
// the part's settings paint, and is read at every slot the part's settings are calibrated at); beside: the absorbed elements the draft draws
// beside the host, not inside it (`besideHost`), taken as the host's children; kids( element ): its children in order; isNode( element ): true for an element another skeleton node
// reads (its subtree is that block's); summaryRows: pair each toggle (a control holding words and a caret, or a copy of a loop
// that has one) with the block's disclosure summary part, to be called after the ordinary pairing, whose link part a toggle
// also fills (the settings of the two parts are calibrated apart); calibration: { elements, settings, text }; finder( element ); taken: the slots the node
// already holds. Returns { slots: { slot: finder }, paired: [ { key, part, slots } ], ambiguous: [ { key, candidates } ],
// unpainted: [ { key, part, looks } ], pseudo: [ { key, part } ], flat: [ { key, candidates, why } ], switches: [ { key, part, switch,
// value, slots } ] }. switches: the block's part switches (data/part-switches.json, lib/skeleton-part-switch.mjs::switchesFor): a
// switch that draws one element's look on another part, so an element paired with the target part whose own settings paint none
// of its looks is read at the look element's calibrated slots when those settings paint them, and the switch is returned for the
// node to hold.
function pairCore( { host, absorbed = [], beside = [], kids, isNode = () => false, calibration = {}, finder, taken = {}, summaryRows = false, switches = [], fieldOf = () => null, attributes = {}, drawn = calibration?.elements, onePerLoop = false } ) {
	const out = { slots: {}, paired: [], ambiguous: [], unpainted: [], pseudo: [], flat: [], switches: [], siblings: [], unmatched: [] };
	const elements = calibration?.elements || {};
	if ( ! host || ! absorbed.length || ! Object.keys( elements ).length ) {
		return out;
	}
	// An element absorbed into the block that the draft draws beside its host, not inside it (a counter's label next to its number, which
	// is the host's own element): the block draws it inside itself, so for the pairing it is one more child of the host, with its own subtree.
	if ( beside.length ) {
		const inside = kids;
		kids = ( x ) => ( x === host ? [ ...inside( x ), ...beside.filter( ( b ) => ! inside( x ).includes( b ) ) ] : inside( x ) );
	}
	const model = partModel( elements, Object.values( calibration.text || {} ).map( ( x ) => x?.path ).filter( Boolean ), calibration.parts );
	const groups = [ ...model.groups.values() ].filter( ( g ) => ! g.root && ! g.hidden );
	// The parts a calibrated setting paints (its slot or any of its slots): a part the block hides by default is still a candidate
	// when one does, as a setting can show it.
	const slotted = new Set( Object.values( calibration.settings || {} ).flatMap( ( s ) => [ s?.slot, ...( s?.slots || [] ) ] ).filter( Boolean ).map( templateOf ) );
	const calibrated = ( g ) => g.members.some( ( t ) => slotted.has( t ) );
	// The block's disclosure summary parts: a control part that is a `summary` element, drawn out of flow or not.
	const summaries = groups.filter( ( g ) => 'control' === g.kind && 'summary' === model.parts.get( g.head )?.tag );
	// The host's subtree in document order, stopping at the elements other nodes read.
	const parent = new Map();
	const order = [];
	const walk = ( e ) => kids( e ).forEach( ( k ) => {
		if ( isNode( k ) ) {
			return;
		}
		parent.set( k, e );
		order.push( k );
		walk( k );
	} );
	walk( host );
	const kindOf = new Map( order.map( ( e ) => [ e, draftKind( e, kids ) ] ) );
	// A menu's rows are one repeated element whose copies differ in what they hold (a row with no submenu has no caret), so a
	// copy that is a summary row makes every copy of its loop a toggle: the summary slots are read at the copy of their position.
	const rowLoops = new Set( summaries.length ? order.filter( ( e ) => 'control' === kindOf.get( e ) && isSummaryRow( e, ( x ) => kids( x ).filter( ( k ) => ! isNode( k ) ) ) ).map( ( e ) => copylessKey( e.key ) ) : [] );
	const toggles = new Set( ! summaryRows ? [] : order.filter( ( e ) => 'control' === kindOf.get( e ) && rowLoops.has( copylessKey( e.key ) ) ) );
	// The items of one list are one repeated element though the draft writes each out.
	const sameRepeat = ( a, b ) => a === b || copylessKey( a.key ) === copylessKey( b.key ) || ( 'li' === a.tag && 'li' === b.tag ) || ( 'control' === kindOf.get( a ) && 'control' === kindOf.get( b ) && a.tag === b.tag && ( a.attrs?.class ?? '' ) === ( b.attrs?.class ?? '' ) && ( Math.abs( ( boxOf( a ).w ?? -9 ) - ( boxOf( b ).w ?? 9 ) ) <= 2 || Math.abs( ( boxOf( a ).h ?? -9 ) - ( boxOf( b ).h ?? 9 ) ) <= 2 ) );
	const repGroup = ( e, within = parent.get( e ) ) => kids( within ).filter( ( k ) => visible( k ) && ( kindOf.has( k ) || ! isNode( k ) ) && sameRepeat( e, k ) );
	const chainOf = ( e ) => {
		const out2 = [];
		for ( let x = e; x && x !== host; x = parent.get( x ) ) {
			repGroup( x ).length > 1 && out2.unshift( x );
		}
		return out2;
	};
	const chain = new Map( order.map( ( e ) => [ e, chainOf( e ) ] ) );
	const isAbove = ( a, e ) => {
		for ( let x = parent.get( e ); x; x = parent.get( x ) ) {
			if ( x === a ) {
				return true;
			}
		}
		return false;
	};
	// A look whose items differ in kind (itemKinds) pairs them by kind, never by place: a draft item opens something when it holds a
	// toggle, a disclosure, a list or an element hidden at every width that holds elements; its elements are the parts such an item draws.
	const kindsAt = itemKinds( drawn || {} );
	const ownKids = ( x ) => kids( x ).filter( ( k ) => ! isNode( k ) );
	const opensAt = new Map();
	const opens = ( y ) => opensAt.get( y ) ?? opensAt.set( y, [ y, ...order.filter( ( d ) => isAbove( y, d ) ) ].some( ( d ) => isSummaryRow( d, ownKids ) || 'details' === d.tag || ( d !== y && ( LIST_TAGS.has( d.tag ) || ( ! visible( d ) && visible( y ) && ownKids( d ).length > 0 ) ) ) ) ).get( y );
	// What an item opens: the parts inside a disclosure beside its summary, and those the look never displays. An element the draft hides at
	// every width in such an item is one of them, never the row's own link or label.
	const inPanel = ( g ) => g.never || ( [ ...model.parts.values() ].some( ( p ) => 'details' === p.tag && g.head.startsWith( `${ p.template } > ` ) ) && ! summaries.some( ( sm ) => sm === g || sm.inside.has( g.head ) ) );
	// A part the block strikes out (`<s>`: an old price) is an amount no longer asked: words that do not end in a figure ("per box", "£1.19 a cookie"), which the draft does not strike out either, are never it.
	const STRUCK = [ 's', 'del', 'strike' ];
	const struckOut = ( e, g ) => STRUCK.includes( model.parts.get( g.head )?.tag ) && ! STRUCK.includes( e.tag ) && ! /\d[^\p{L}\d]*$/u.test( String( e.words ?? '' ) );
	const suits = ( e, g ) => ! struckOut( e, g ) && ( ( kinds, y ) => ! kinds || ! y || ( kinds.has( opens( y ) ) && ( visible( e ) || ! visible( y ) || inPanel( g ) ) ) )( kindsAt.of( g.head ), chain.get( e )[ 0 ] );
	// The numbers of a slot's repeated steps as the draft counts its items: the block's k-th item of a kind is the draft's k-th of
	// that kind (0, which no item has, where the draft has fewer).
	const countsOf = ( e, slot ) => {
		const ks = [ ...slot.matchAll( NTH ) ].map( ( x ) => Number( x[ 1 ] ) );
		const c = kindsAt.copies( slot );
		const y = chain.get( e )[ 0 ];
		if ( ! c || ! y ) {
			return ks;
		}
		const kind = c.opens.includes( ks[ 0 ] );
		const nth = repGroup( y ).filter( ( x ) => opens( x ) === kind )[ c[ kind ? 'opens' : 'plain' ].indexOf( ks[ 0 ] ) ];
		return [ nth && kindsAt.of( templateOf( slot ) )?.has( kind ) ? repGroup( y ).indexOf( nth ) + 1 : 0, ...ks.slice( 1 ) ];
	};
	// One element stands for its copies of one kind (`onePerLoop`: a menu's links, a list's items): the representative's slots are
	// the loop's, and a copy a slot already names leaves the copies of its kind read.
	const kindKey = ( e ) => `${ copylessKey( e.key ) ?? e.key }|${ chain.get( e )?.[ 0 ] ? opens( chain.get( e )[ 0 ] ) : '' }`;
	if ( onePerLoop ) {
		const named = new Set( Object.values( taken || {} ).map( ( f ) => JSON.stringify( f ) ) );
		const read = new Set( absorbed.filter( ( a ) => named.has( JSON.stringify( finder( a.element ) ) ) ).map( ( a ) => kindKey( a.element ) ) );
		absorbed = absorbed.filter( ( a ) => ! read.has( kindKey( a.element ) ) && read.add( kindKey( a.element ) ) );
	}
	// The caret of a toggle and the wordless box round it: the summary part draws them, wherever the draft's button holds them. The same
	// element in a plain item is the icon that item's link draws.
	const caretBox = ( e ) => {
		let c = parent.get( e );
		while ( c && c !== host && 'control' !== kindOf.get( c ) ) {
			c = parent.get( c );
		}
		const held = [ e, ...order.filter( ( d ) => isAbove( e, d ) ) ];
		return !! c && c !== host && isSummaryRow( c, ownKids ) && held.some( ( d ) => isCaret( d, ownKids ) ) && ! held.some( ( d ) => ALNUM.test( String( d.words ?? '' ) ) );
	};
	const carets = new Set( summaries.length ? order.filter( caretBox ).map( ( e ) => copylessKey( e.key ) ?? e.key ) : [] );
	// What a box holds, by structure: the icon (a glyph or picture inside it) and words, as a draft element's subtree and a measured
	// part's inside tell. A box that holds only the icon is the part that holds only the block's icon (the badge a glyph sits in), and
	// a box that holds words and no icon is never that part, however alike their paint.
	const holdsOf = ( kinds ) => ( { icon: kinds.some( ( k ) => [ 'glyph', 'picture' ].includes( k ) ), words: kinds.includes( 'words' ) } );
	// The kinds of a box's own children in no order; null where they are all of one kind, which says nothing of which box it is.
	const shapeOf = ( list ) => ( new Set( list ).size > 1 ? [ ...list ].sort().join( ' ' ) : null );
	const draftHolds = ( e ) => holdsOf( order.filter( ( d ) => isAbove( e, d ) ).map( ( d ) => kindOf.get( d ) ) );
	const iconOnly = ( g ) => ( ( h ) => h.icon && ! h.words )( holdsOf( [ ...g.inside ].map( ( h ) => model.groups.get( h )?.kind ) ) );
	// The part a draft element already holds a slot of (the trigger the slot walk gave the host itself): what lies inside
	// that element pairs inside that part, as inside a part this pairing chose.
	const takenAt = new Map();
	for ( const [ slot, f ] of Object.entries( taken || {} ) ) {
		const g = model.groups.get( model.headOf.get( templateOf( slot ) ) );
		const id = JSON.stringify( f );
		g && ! g.root && ! slot.includes( '::' ) && ! takenAt.has( id ) && takenAt.set( id, g );
	}
	// The parts the slot walk gave a draft element itself: it is one of them.
	const takenAll = new Map();
	for ( const [ slot, f ] of Object.entries( taken || {} ) ) {
		const g = model.groups.get( model.headOf.get( templateOf( slot ) ) );
		g && ! g.root && ! slot.includes( '::' ) && ( takenAll.get( JSON.stringify( f ) ) ?? takenAll.set( JSON.stringify( f ), new Set() ).get( JSON.stringify( f ) ) ).add( g );
	}
	const heldPart = ( e ) => {
		for ( let x = parent.get( e ); x; x = x === host ? null : parent.get( x ) ) {
			const g = takenAt.get( JSON.stringify( finder( x ) ) );
			if ( g ) {
				return g;
			}
		}
		return null;
	};
	// Structure first. What each element can be at all: the parts at its repetition level, of a kind that fits it, out of flow only
	// where it is. The draft's structure then narrows each round
	// against what the last round paired: an element is inside its enclosing element's part, and a wrapper (a box) holds its
	// contents' parts, so it keeps the parts that hold the most of the contents that belong to one part (every part such a content
	// can be lies inside it). An element with parts that fit by kind and none inside its enclosing element's part is one the block
	// draws flat (a wrapper round parts the block lays out itself). Paint (words, place) only breaks what is left.
	// The host's own box: its sole visible child of about its width that holds children, and that child's, and so on, as the block's root and its sole
	// visible child of the same width are one visible box (a wrapper round a card the block draws as its root is not a part of it).
	const rootChain = new Set();
	for ( let x = host; x; ) {
		const shown = kids( x ).filter( visible );
		const c = 1 === shown.length && ! isNode( shown[ 0 ] ) && 'box' === draftKind( shown[ 0 ], kids ) ? shown[ 0 ] : null;
		const w = boxOf( x ).w;
		const cw = c && boxOf( c ).w;
		x = c && w > 0 && cw > 0 && Math.abs( w - cw ) <= Math.max( 2, 0.1 * w ) ? c : null;
		x && rootChain.add( x );
	}
	// An element that draws its own filled or bordered box (a pill of words): the parts the block paints with no words of their
	// own recorded (a badge) can be it, and it prefers them to the plain words parts.
	const looksOf = new Map( absorbed.map( ( a ) => [ a.element, a.looks ] ) );
	const filledPart = ( g ) => g.painted && ! g.pseudo;
	const fills = ( e ) => ( looksOf.get( e ) || [] ).some( ( l ) => [ 'background', 'border' ].includes( l ) );
	// A wrapper with no words of its own round words in two types (a card body holding the title and the description) owns no one
	// typography: the type read at it is whichever of those words comes first. It is never a part whose settings carry typography,
	// whose type would then be read from another part's words (a description set in the title's type). Its words are the topmost
	// elements with words below it (a link inside a paragraph is a run of the paragraph), compared by the type the inventory read
	// at each width; a wrapper round words in one type (two paragraphs of a description, a rating's number and text in one size),
	// or whose words' type was not read, keeps the part.
	const typeParts = typedSlots( calibration.settings );
	const typed = ( g ) => g.members.some( ( t ) => typeParts.has( t ) );
	const wordsOf = ( e ) => ALNUM.test( String( e.words ?? '' ) );
	// A link in a run of words: a link with words, in an element with words of its own or as its only child.
	const inProse = ( e ) => 'a' === e.tag && wordsOf( e ) && ( wordsOf( parent.get( e ) ) || 1 === kids( parent.get( e ) ).length );
	const typeAt = ( d, w ) => TYPE_READ.map( ( p ) => d.resolved?.[ w ]?.[ p ] ?? '' ).join( '|' );
	const wrapsWords = ( e ) => {
		if ( 'box' !== kindOf.get( e ) || wordsOf( e ) ) {
			return false;
		}
		const held = order.filter( ( d ) => isAbove( e, d ) && wordsOf( d ) );
		const tops = held.filter( ( d ) => ! held.some( ( o ) => o !== d && isAbove( o, d ) ) );
		const widths = [ ...new Set( tops.flatMap( ( d ) => Object.keys( d.resolved || {} ) ) ) ];
		return tops.length > 1 && widths.some( ( w ) => tops.every( ( d ) => d.resolved?.[ w ] ) && new Set( tops.map( ( d ) => typeAt( d, w ) ) ).size > 1 );
	};
	// A row of typed symbols (a rating's five stars) is a glyph, or a words part that prints them.
	const typedRow = ( e ) => 'glyph' === kindOf.get( e ) && [ ...String( e.words ?? '' ).trim() ].length > 1;
	// A pill of words the draft fills is the block's painted mark part (a card's label), and it may be pinned out of flow where the block draws
	// the part in flow by default (in the card's body, or as the badge over its picture), so it is held to the parts the block draws out of flow
	// only where one fits it.
	const fitsPart = ( e, g, pinned ) => g.level === chain.get( e ).length && suits( e, g ) && ! ( g.pseudo && wordsOf( e ) ) && ( FITS[ kindOf.get( e ) ].includes( g.kind ) || ( 'words' === g.kind && typedRow( e ) ) || ( 'words' === kindOf.get( e ) && filledPart( g ) && 'mark' === g.kind && fills( e ) ) ) && ( ! pinned || ! flowsOf( e ).every( Boolean ) || g.oof ) && ! ( typed( g ) && wrapsWords( e ) ) && ! ( model.parts.get( g.head ).prose && ! inProse( e ) );
	// A picture the draft lays out of flow over its tile (a span that fills the tile and paints the image as its background) where the
	// block draws its picture in flow, in a frame: no part drawn out of flow is a picture, so the element is the frame, the painted box
	// that holds the block's picture part (a card's image wrap, which its ratio and height settings size). A painted box that holds no
	// picture part (a text card, a link wrapper, an svg wrapper) is not that frame.
	const frames = ( e ) => groups.filter( ( g ) => 'box' === g.kind && filledPart( g ) && g.level === chain.get( e ).length && suits( e, g ) && [ ...g.inside ].some( ( h ) => 'picture' === model.groups.get( h )?.kind ) );
	const baseSets = new Map( order.map( ( e ) => {
		const held = rootChain.has( e ) ? [] : groups.filter( ( g ) => fitsPart( e, g, true ) );
		return [ e, held.length || rootChain.has( e ) ? held : 'picture' === kindOf.get( e ) ? frames( e ) : 'words' !== kindOf.get( e ) || ! fills( e ) ? held : groups.filter( ( g ) => fitsPart( e, g, false ) && filledPart( g ) && 'mark' === g.kind ) ];
	} ) );
	// What each element prints decides first (lib/skeleton-part-content.mjs): the parts that can show a piece of content are the words
	// parts and the boxes that hold nothing but a link or a run of their own words (a quote and the link inside it), at the element's repetition
	// level; an element that prints a part's content is that part, no other element is, and an element printing content the block has no
	// part for is no words part at all. A button is the control, whatever its words say, and the only words
	// of a link or button are the words its part draws, whatever the block names them (a menu row's `link-text` and `label`). A loop's
	// copies print the same fields, so one template element stands for them.
	const textAt = new Map( Object.entries( calibration.text || {} ).filter( ( [ , x ] ) => x?.path ).map( ( [ name, x ] ) => [ templateOf( x.path ), name ] ) );
	const linkRun = ( h ) => 'a' === model.parts.get( h )?.tag || model.groups.get( h )?.pseudo;
	// The one span with no name and no setting of its own inside a named part (a price's amount): the named part's own words.
	const ownRun = ( g ) => ( ( [ h, ...more ] ) => !! h && ! more.length && !! partName( g.head ) && 'span' === model.parts.get( h )?.tag && 'words' === model.groups.get( h )?.kind && model.groups.get( h ).members.every( ( t ) => ! partName( t ) && ! textAt.has( t ) ) )( [ ...g.inside ].filter( ( h ) => ! model.groups.get( h )?.pseudo ) );
	const showsWords = ( g ) => ! g.pseudo && ( [ 'words', 'mark' ].includes( g.kind ) || ( 'box' === g.kind && g.inside.size > 0 && ( [ ...g.inside ].every( linkRun ) || ownRun( g ) ) ) );
	const inControl = ( e ) => {
		let c = parent.get( e );
		while ( c && c !== host && 'control' !== kindOf.get( c ) ) {
			c = parent.get( c );
		}
		return c && c !== host ? c : null;
	};
	// A filled or bordered pill in a link that holds a picture, or paints one as its own ground, lies over that picture: it is a mark of its own, never the link's words.
	const pictured = ( x ) => 'picture' === kindOf.get( x ) || /url\(/.test( String( x.attrs?.style ?? '' ) );
	const overPicture = ( c, e ) => fills( e ) && ( pictured( c ) || order.some( ( d ) => pictured( d ) && isAbove( c, d ) ) );
	const soleWords = ( e ) => {
		const c = inControl( e );
		return !! c && ! overPicture( c, e ) && wordsOf( e ) && [ c, ...order.filter( ( d ) => isAbove( c, d ) ) ].every( ( d ) => d === e || ! wordsOf( d ) || 'number' === wordsClass( d.words ) ) && 'number' !== wordsClass( e.words );
	};
	// A row's number typed beside its label ("01 Home") is the part that counts the rows: a words part with nothing in it but a
	// `::before` layer, which prints the count. The label beside such a number is never that part.
	const counters = new Set( groups.filter( ( g ) => 'words' === g.kind && ! g.words && ! textAt.has( g.head ) && g.inside.size > 0 && [ ...g.inside ].every( ( h ) => h.endsWith( '::before' ) ) ) );
	const rowNumber = ( e ) => 'number' === wordsClass( e.words ) && !! inControl( e ) && [ ...counters ].some( ( g ) => g.level === chain.get( e ).length ) && order.some( ( d ) => isAbove( inControl( e ), d ) && soleWords( d ) );
	const besideTree = new Set();
	const takeBeside = ( x ) => ! besideTree.has( x ) && ( besideTree.add( x ), kids( x ).forEach( takeBeside ) );
	beside.forEach( takeBeside );
	const printing = new Map();
	const unheld = new Set();
	for ( const level of new Set( order.map( ( e ) => chain.get( e ).length ) ) ) {
		const at = groups.filter( ( g ) => g.level === level && showsWords( g ) );
		const firsts = new Map();
		order.filter( ( e ) => chain.get( e ).length === level && ! rootChain.has( e ) ).forEach( ( e ) => firsts.has( copylessKey( e.key ) ?? e.key ) || firsts.set( copylessKey( e.key ) ?? e.key, e ) );
		const said = contentParts( {
			parts: at.flatMap( ( g ) => g.members.map( ( t ) => ( { id: g.head, name: partName( t ), setting: textAt.get( t ) } ) ) ),
			els: [ ...firsts ].filter( ( [ , e ] ) => 'button' !== e.tag && ! soleWords( e ) && ! rowNumber( e ) ).map( ( [ id, e ] ) => ( { id, field: fieldOf( e ), words: e.words } ) ), attributes,
		} );
		said.parts.forEach( ( heads, id ) => printing.set( id, at.filter( ( g ) => heads.has( g.head ) ) ) );
		said.reserved.forEach( ( id ) => unheld.add( id ) );
	}
	const idOf = ( e ) => copylessKey( e.key ) ?? e.key;
	// A part taken by what it prints takes the unnamed run of its own words with it: no element beside it is that run.
	const shown = new Set( [ ...printing.values() ].flat().flatMap( ( g ) => ( 'box' === g.kind && ownRun( g ) ? [ g, ...groups.filter( ( x ) => g.inside.has( x.head ) ) ] : [ g ] ) ) );
	for ( const e of order ) {
		const numbered = rowNumber( e );
		( numbered || ( soleWords( e ) && order.some( ( d ) => isAbove( inControl( e ), d ) && rowNumber( d ) ) ) ) && baseSets.set( e, numbered ? groups.filter( ( g ) => counters.has( g ) && g.level === chain.get( e ).length && suits( e, g ) ) : baseSets.get( e ).filter( ( g ) => ! counters.has( g ) ) );
		// A pill pinned in the draft whose content a part drawn in flow prints is that part (the block places it): only words with no box of their own are held to the parts drawn out of flow.
		const named = printing.get( idOf( e ) );
		const placed = named?.filter( ( g ) => ! flowsOf( e ).every( Boolean ) || g.oof );
		const own = placed?.length || ! fills( e ) || ! wordsOf( e ) ? placed : named?.filter( filledPart );
		// What the draft draws beside the host says nothing by its place or shape (a filter bar before a grid is not the grid's inner box):
		// it is a part of the block only by what it prints, the words of one of the block's text settings.
		baseSets.set( e, own?.length ? own : ( unheld.has( idOf( e ) ) && 'control' !== kindOf.get( e ) ) || besideTree.has( e ) ? [] : baseSets.get( e ).filter( ( g ) => ! shown.has( g ) ) );
	}
	// Whether a stands in every repeated item e stands in (the chain of one begins with the other's).
	const sameItem = ( a, e ) => chain.get( e ).every( ( x, i ) => ! chain.get( a )[ i ] || chain.get( a )[ i ] === x );
	const below = new Map( order.map( ( e ) => [ e, order.filter( ( d ) => isAbove( e, d ) ) ] ) );
	let flatNow = new Map();
	let prev = baseSets;
	const banned = new Map();
	const wrapKept = new Map();
	let result;
	for ( let round = 0; round < 6; round++ ) {
		result = new Map();
		flatNow = new Map();
		// What a button holds is drawn by that button's part: a button no part fits leaves its contents none, and a
		// button several fit leaves its icon none (a card's wishlist heart, a slider's arrow).
		const inLostButton = ( e ) => {
			let x = parent.get( e );
			while ( x && x !== host && 'button' !== x.tag ) {
				x = parent.get( x );
			}
			return !! x && x !== host && ! takenAt.has( JSON.stringify( finder( x ) ) ) && ( 'glyph' === kindOf.get( e ) ? 1 !== result.get( x )?.length : ! result.get( x )?.length );
		};
		for ( const e of order ) {
			const kind = kindOf.get( e );
			const flows = flowsOf( e );
			// An element lies inside the part of the element holding it: the nearest holder paired with one part, and, as a button's
			// part draws what the button holds, inside one of the parts a nearer button may still be (a chip's colour dot lies inside the
			// option or the focus ring its button may be, never in a part outside both). A wrapper that is no button bounds nothing until
			// it is settled: its contents are what settle it.
			let up = null;
			let within = null;
			for ( let x = parent.get( e ); x && x !== host; x = parent.get( x ) ) {
				const held = result.get( x );
				if ( 1 === held?.length ) {
					up = held[ 0 ];
					break;
				}
				within = within ?? ( 'button' === x.tag && held?.length > 1 ? held : null );
			}
			const fromHeld = ! up && !! heldPart( e );
			up = up ?? heldPart( e );
			let cands = inLostButton( e ) ? [] : baseSets.get( e ).filter( ( g ) => ( ! up || up.inside.has( g.head ) ) && ( ! within || within.some( ( w ) => w.inside.has( g.head ) ) ) );
			if ( carets.has( idOf( e ) ) ) {
				cands = caretBox( e ) ? baseSets.get( e ).filter( ( g ) => summaries.some( ( sm ) => sm.inside.has( g.head ) ) && ( ! up || up.inside.has( g.head ) || ! summaries.some( ( sm ) => sm.inside.has( up.head ) ) ) ) : cands.filter( iconOnly );
				// The wordless ring the draft draws round a plain row's arrow (the loop's copy that opens nothing) is a painted mark whose
				// own look is the ring; the block's part for that arrow is the box that holds only its icon, so the ring is read there (a box that holds a picture is the row's photo, never this ring's).
				! cands.length && 'mark' === kind && ( cands = groups.filter( ( g ) => 'box' === g.kind && ! g.pseudo && iconOnly( g ) && ! [ ...g.inside ].some( ( h ) => 'picture' === model.groups.get( h )?.kind ) && g.level === chain.get( e ).length && suits( e, g ) && ( ! up || up.inside.has( g.head ) ) ) );
			}
			// The part an element prints the content of is its part wherever the draft's boxes put it.
			! cands.length && printing.has( idOf( e ) ) && ( cands = baseSets.get( e ) );
			const own = takenAll.get( JSON.stringify( finder( e ) ) );
			const ownKept = own ? cands.filter( ( g ) => own.has( g ) ) : [];
			ownKept.length && ( cands = ownKept );
			baseSets.get( e ).length && ! cands.length && 'box' === kind && ! ALNUM.test( String( e.words ?? '' ) ) && flatNow.set( e, 'no part of the block lies inside the part its enclosing element was paired with: the block draws it flat' );
			// A wrapper of wordless marks and nothing else (a track and its fill) is a part whose shown children are marks, as many.
			if ( 'box' === kind && cands.length > 1 ) {
				const held = kids( e ).filter( ( k ) => visible( k ) && ! isNode( k ) ).map( ( k ) => kindOf.get( k ) );
				const kept = held.length && held.every( ( k ) => 'mark' === k ) ? cands.filter( ( g ) => ( ( shown ) => shown.length === held.length && shown.every( ( q ) => 'mark' === q.kind ) )( model.parts.get( g.head )?.shown ?? [] ) ) : [];
				kept.length && ( cands = kept );
			}
			// A wrapper whose placed contents all lie outside a part is not that part (a box inside it that also fits the part says nothing).
			if ( 'box' === kind ) {
				const inner = below.get( e ).filter( ( d ) => 1 === prev.get( d ).length ).map( ( d ) => prev.get( d )[ 0 ].head );
				const kept = inner.length ? cands.filter( ( g ) => inner.some( ( h ) => h === g.head || g.inside.has( h ) ) ) : cands;
				cands.length && ! kept.length && ! wordsOf( e ) && flatNow.set( e, 'what it holds is drawn by parts of the block that no part fitting it holds: the block draws it flat' );
				cands = kept;
				// A box round a picture and no words is no part that draws only words.
				const held = new Set( below.get( e ).map( ( d ) => kindOf.get( d ) ) );
				held.has( 'picture' ) && ! held.has( 'words' ) && ( cands = cands.filter( ( g ) => ! g.inside.size || [ ...g.inside ].some( ( h ) => ! [ 'words', 'mark' ].includes( model.groups.get( h )?.kind ) ) ) );
			}
			// A wrapper holds the parts its contents belong to.
			if ( 'box' === kind && cands.length > 1 && ! fromHeld ) {
				// The contents already placed in a part (one part only) decide: the wrapper is the part holding most of them, and of the parts
				// holding as many, the tightest. A content with several possible parts places nothing yet.
				const placed = ( g ) => below.get( e ).filter( ( d ) => 1 === prev.get( d ).length && g.inside.has( prev.get( d )[ 0 ].head ) ).length;
				const before = cands.length;
				const most = Math.max( ...cands.map( placed ) );
				if ( most > 0 ) {
					cands = cands.filter( ( g ) => placed( g ) === most );
					// A wrapper that holds more than the box round all its placed contents is a part round that box's part.
					const shownKids = kids( e ).filter( ( k ) => visible( k ) && ! isNode( k ) );
					// Contents a part still in question holds. A stray match outside all of them says nothing about which box is round them.
					const inPlay = below.get( e ).filter( ( d ) => 1 === prev.get( d ).length && cands.some( ( g ) => g.inside.has( prev.get( d )[ 0 ].head ) ) );
					const holder = shownKids.find( ( k ) => 'box' === kindOf.get( k ) && inPlay.every( ( d ) => isAbove( k, d ) || k === d ) );
					const round = holder && shownKids.length > 1 ? cands.filter( ( g ) => cands.some( ( x ) => g.inside.has( x.head ) ) ) : [];
					round.length && ( cands = round );
					cands.length > 1 && ( ( tight ) => ( cands = cands.filter( ( g ) => g.inside.size === tight ) ) )( Math.min( ...cands.map( ( g ) => g.inside.size ) ) );
				}
				// Nothing inside it placed: a wrapper that is one of the host's own boxes is one of the block's own boxes (a part of its root).
				if ( 0 === most && ( host === parent.get( e ) || rootChain.has( parent.get( e ) ) ) ) {
					const own = cands.filter( ( g ) => model.groups.get( g.parentHead )?.root );
					own.length && ( cands = own );
				}
				// What a round settled stays settled, except that it may grow outward to a part round it (its contents' parts move as they are
				// paired, and a wrapper must not flip back and forth).
				const prior = wrapKept.get( e );
				const grows = prior && cands.length && cands.every( ( g ) => prior.some( ( p ) => g.inside.has( p.head ) ) );
				const settled = ( prior ?? cands ).filter( ( g ) => cands.includes( g ) );
				settled.length && ! grows && ( cands = settled );
				cands.length < before && wrapKept.set( e, cands );
			}
			// A wrapper is no part that holds the part of an element standing outside it.
			if ( 'box' === kind && cands.length > 1 && ! below.get( e ).some( ( d ) => 1 === prev.get( d ).length && cands.some( ( g ) => g.inside.has( prev.get( d )[ 0 ].head ) ) ) ) {
				const outside = order.filter( ( d ) => d !== e && ! isAbove( e, d ) && ! isAbove( d, e ) && 1 === prev.get( d ).length && sameItem( d, e ) ).map( ( d ) => prev.get( d )[ 0 ].head );
				const kept = cands.filter( ( g ) => ! outside.some( ( h ) => g.inside.has( h ) ) );
				kept.length && ( cands = kept );
			}
			const row = toggles.has( e ) ? cands.filter( ( g ) => summaries.includes( g ) ) : [];
			if ( row.length ) {
				cands = row;
			} else {
				// A part the block never displays is not one the draft's elements are.
				const shownParts = cands.filter( ( g ) => ! g.never || calibrated( g ) );
				shownParts.length && ( cands = shownParts );
				// A disclosure summary part is a menu row that opens a submenu: a control with no caret and no words beside one
				// (a plain link, even with a trailing arrow) is never it, whether or not the summary is drawn out of flow.
				if ( 'control' === kind && summaries.length && ! isSummaryRow( e, ( x ) => kids( x ).filter( ( k ) => ! isNode( k ) ) ) ) {
					const kept = cands.filter( ( g ) => ! summaries.includes( g ) );
					kept.length && ( cands = kept );
				}
				// The words a control holds itself are drawn by the one words part inside its part that holds nothing of its own, so a
				// words element beside them is another words part of that control (an ornament).
				if ( 'words' === kind && cands.length > 1 ) {
					for ( let x = parent.get( e ); x && x !== host; x = parent.get( x ) ) {
						const own = String( x.words ?? '' ).trim();
						const px = 1 === result.get( x )?.length ? result.get( x )[ 0 ] : null;
						if ( px && ALNUM.test( own ) && ! glyphy( own ) ) {
							const texts = [ ...px.inside ].map( ( h ) => model.groups.get( h ) ).filter( ( g ) => g && 'words' === g.kind && ! g.hidden && ! g.pseudo );
							const plain = texts.filter( ( g ) => ! g.inside.size );
							const kept = texts.length > 1 && 1 === plain.length ? cands.filter( ( g ) => g !== plain[ 0 ] ) : [];
							kept.length && ( cands = kept );
							break;
						}
					}
				}
				// A pill of words the draft fills ranks the parts the block paints (a badge), whichever kind they print as, before the
				// rest; a part that prints the very words the pill holds is the pill even when the block does not paint it by default
				// (a setting fills it), so the words decide before the paint does and the tiers below are for the rest.
				const pill = 'words' === kind && fills( e ) && cands.some( filledPart );
				const printed = pill ? cands.filter( ( g ) => g.words && sameWords( g.words, e.words ) ) : [];
				pill && ( cands = printed.length ? printed : cands.filter( filledPart ) );
				for ( const tier of pill ? [] : [ ( g ) => g.kind === kind, ( g ) => ! up || g.parentHead === up.head, ( g ) => flows.includes( g.oof ) ] ) {
					const kept = cands.filter( tier );
					kept.length && ( cands = kept );
				}
				// A control showing words is a part that holds something: a control part holding no part (the bare input a block hides
				// behind the option it draws round it) is never it.
				if ( 'control' === kind && cands.length > 1 && ( wordsOf( e ) || below.get( e ).some( wordsOf ) ) ) {
					const kept = cands.filter( ( g ) => g.inside.size );
					kept.length && ( cands = kept );
				}
				if ( 'box' === kind && cands.length > 1 ) {
					const holds = draftHolds( e );
					const kept = holds.icon && ! holds.words ? cands.filter( iconOnly ) : holds.words && ! holds.icon ? cands.filter( ( g ) => ! iconOnly( g ) ) : [];
					kept.length && ( cands = kept );
				}
				cands.length > 1 && ( cands = byWords( cands, e ) );
				cands.length > 1 && ( cands = byPlace( cands, e, host, model.rootBox ) );
				// A part the block hides by default but a setting calibrates (a count badge at zero) is the lowest tier: it stays a
				// candidate for the words and the place to choose, and loses only to a displayed part when they cannot.
				const displayed = cands.length > 1 ? cands.filter( ( g ) => ! g.never ) : [];
				displayed.length && ( cands = displayed );
				// A part that is a bare tag no setting paints is sample content the look was drawn with, not a part of the block's own.
				const drawn = cands.length > 1 ? cands.filter( ( g ) => calibrated( g ) || g.head.split( ' > ' ).pop().includes( '.' ) ) : [];
				drawn.length && ( cands = drawn );
				// Of several boxes, the one whose own children are the kinds the wrapper's are (a label above a row) is it.
				if ( 'box' === kind && cands.length > 1 ) {
					const shape = shapeOf( [ ...new Map( kids( e ).filter( ( k ) => visible( k ) && ! isNode( k ) ).map( ( k ) => [ idOf( k ), kindOf.get( k ) ] ) ).values() ] );
					const alike = shape ? cands.filter( ( g ) => shape === shapeOf( model.parts.get( g.head ).shown.map( ( q ) => q.kind ) ) ) : [];
					alike.length && ( cands = alike );
				}
			}
			result.set( e, banned.has( e ) ? [ banned.get( e ), SHARED ] : cands );
		}
		// Elements of one item that the same parts fit, as many as the parts, none a copy of another or inside it, are those parts in the order both
		// sides are drawn in, where one box of the block holds the parts side by side (a look lists a block's parts in markup order). Inside a
		// link or button the order says nothing: an ornament or a badge leads its label on one side and trails it on the other.
		const ties = new Map();
		for ( const e of order ) {
			const c = result.get( e );
			c.length > 1 && ! c.includes( SHARED ) && ! inControl( e ) && ( ( id ) => ( ties.get( id ) ?? ties.set( id, [] ).get( id ) ).push( e ) )( [ ...c.map( ( g ) => g.head ), ...chain.get( e ).filter( ( x ) => x !== e ).map( ( x ) => x.key ) ].join( '|' ) );
		}
		for ( const list of ties.values() ) {
			const parts = [ ...result.get( list[ 0 ] ) ].sort( ( a, b ) => groups.indexOf( a ) - groups.indexOf( b ) );
			if ( parts.length === list.length && list.length === new Set( list.map( idOf ) ).size && ! list.some( ( a ) => list.some( ( b ) => isAbove( a, b ) ) ) && 1 === new Set( parts.map( ( g ) => g.parentHead ) ).size ) {
				list.forEach( ( e, i ) => result.set( e, [ parts[ i ] ] ) );
			}
		}
		// A loop's copies are one element: a later copy is the part the first copy of its kind is, where that part fits it too, whatever its
		// own words or place say.
		const firstOf = new Map();
		for ( const e of order ) {
			const f = firstOf.get( kindKey( e ) ) ?? firstOf.set( kindKey( e ), e ).get( kindKey( e ) );
			const c = result.get( f );
			f !== e && 1 === c.length && baseSets.get( e ).includes( c[ 0 ] ) && result.set( e, c );
		}
		let changed = false;
		// One part in one item is one draft element: two elements of one item claiming it are both left unpaired (an element inside
		// the one that holds it is already drawn flat, by the enclosing element's part).
		const claims = new Map();
		for ( const e of order ) {
			const c = result.get( e );
			if ( 1 === c.length ) {
				const id = [ c[ 0 ].head, ...chain.get( e ).map( ( x ) => x.key ) ].join( '|' );
				( claims.get( id ) ?? claims.set( id, [] ).get( id ) ).push( e );
			}
		}
		// Of several boxes claiming one part, the one that holds an element paired inside that part is it, and the others are not.
		const proves = ( e ) => below.get( e ).some( ( d ) => 1 === result.get( d ).length && result.get( e )[ 0 ].inside.has( result.get( d )[ 0 ].head ) );
		for ( const list of claims.values() ) {
			const proved = list.length > 1 && list.every( ( e ) => 'box' === kindOf.get( e ) && ! banned.has( e ) ) ? list.filter( proves ) : [];
			if ( 1 === proved.length ) {
				list.filter( ( e ) => e !== proved[ 0 ] ).forEach( ( e ) => ( baseSets.set( e, baseSets.get( e ).filter( ( g ) => g !== result.get( e )[ 0 ] ) ), changed = true ) );
				continue;
			}
			list.length > 1 && list.forEach( ( e ) => banned.has( e ) || ( banned.set( e, result.get( e )[ 0 ] ), changed = true ) );
		}
		changed = changed || [ ...result ].some( ( [ e, c ] ) => c.length !== prev.get( e ).length || c.some( ( g, i ) => g !== prev.get( e )[ i ] ) );
		prev = result;
		if ( ! changed ) {
			break;
		}
	}
	const wanted = new Set( absorbed.map( ( x ) => x.element ) );
	for ( const e of rootChain ) {
		wanted.has( e ) && out.flat.push( { key: e.key, candidates: [ '(the block\'s own root box)' ], why: 'it is the box the block draws as its own root (the host\'s sole visible child of its width)' } );
	}
	for ( const [ e, why ] of flatNow ) {
		wanted.has( e ) && out.flat.push( { key: e.key, candidates: baseSets.get( e ).map( ( g ) => g.head ), why } );
	}
	// What a loop copy is for the read of its slots: words (an element's own words, whatever it also holds), a glyph (a typed
	// symbol or a drawing), a control, a picture, or blank (a box or a mark with no words of its own).
	const sortOf = ( x ) => {
		const k = kindOf.get( x ) ?? draftKind( x, kids );
		const own = String( x.words ?? '' ).trim();
		return 'control' === k || 'picture' === k ? k : ALNUM.test( own ) && ! glyphy( own ) ? 'words' : own || 'glyph' === k ? 'glyph' : 'blank';
	};
	const sameSort = ( a, b ) => sortOf( a ) === sortOf( b );
	const settings = Object.entries( calibration.settings || {} );
	const held = new Set( Object.keys( taken || {} ) );
	const placedAt = new Map();
	// Each slot reads the draft item at its own position. The element is read where a slot holds it or a loop copy of it
	// (a loop is filled from its representative), whichever item's pairing placed the slot. Returns the slots that read it.
	const placeSlots = ( e, slotKeys ) => {
		const placed = [];
		const mine = ( x ) => x === e || copylessKey( x.key ) === copylessKey( e.key );
		for ( const slot of slotKeys ) {
			const at = instanceOf( e, countsOf( e, slot ), { chain: chain.get( e ), parent, kids, host, repGroup } );
			// A loop's other items are read at the element in the same place only when it is the same sort of element (a badge's copy
			// is another badge, not the arrow beside another row's label; a row's words are its words whether or not a caret follows).
			if ( at && ( at === e || sameSort( at, e ) ) && ! held.has( slot ) ) {
				out.slots[ slot ] = finder( at );
				held.add( slot );
				placedAt.set( slot, at );
			}
			placedAt.has( slot ) && mine( placedAt.get( slot ) ) && placed.push( slot );
		}
		return placed;
	};
	// The part switch that makes the part group g draw the looks of another element: the switch whose target selector is a step
	// of the path of one of the group's members (the target is the part or the element round it) and whose look element's calibrated settings paint one of the looks. Returns { switch, slots } (the look
	// element's calibrated slots, at the repetition level of the target) or null.
	const stepsOf = ( path ) => String( path ?? '' ).split( ' > ' ).map( ( x ) => x.replace( NTH, '' ) );
	const lastStep = ( path ) => stepsOf( path ).pop();
	// The calibrated slots of the part a switch's target selector names (the wrapper round the trailing icon: its size and colour), at
	// the first copy of the repeated item: the settings of that wrapper (a state or a pseudo-element is no look of the element itself).
	const ownSlotsOf = ( via ) => [ ...new Set( settings.filter( ( [ , x ] ) => ! x.state || 'current' === x.state ).flatMap( ( [ , x ] ) => [ x?.slot, ...( x?.slots || [] ) ] ).filter( ( sl ) => 'string' === typeof sl && ! sl.includes( '::' ) && lastStep( sl ) === via.switch.targetSelector ) ) ].sort();
	const switchPaint = ( g, looks ) => {
		for ( const sw of switches ) {
			if ( ! g.members.some( ( t ) => stepsOf( t ).includes( sw.targetSelector ) ) ) {
				continue;
			}
			const at = new Map();
			const named = new Map();
			for ( const [ name, s ] of settings ) {
				for ( const slot of [ ...new Set( [ s?.slot, ...( s?.slots || [] ) ] ) ] ) {
					if ( 'string' === typeof slot && ! slot.includes( '::' ) && lastStep( slot ) === sw.lookSelector ) {
						const set = at.get( slot ) ?? at.set( slot, new Set() ).get( slot );
						( ! s.state || 'current' === s.state ) && looksOfEntry( s, model.parts.get( templateOf( slot ) )?.tag ?? '' ).forEach( ( look ) => set.add( look ) && looks.includes( look ) && ! ( named.get( slot ) ?? [] ).includes( name ) && ( named.get( slot ) ?? named.set( slot, [] ).get( slot ) ).push( name ) );
					}
				}
			}
			const paints = new Set( [ ...at.values() ].flatMap( ( x ) => [ ...x ] ) );
			if ( looks.some( ( l ) => paints.has( l ) ) ) {
				return { switch: sw, slots: [ ...at.keys() ].sort(), named, looks: looks.filter( ( l ) => paints.has( l ) ) };
			}
		}
		return null;
	};
	for ( const { element: e, looks = [] } of absorbed ) {
		const c = result.get( e );
		if ( ! c || ! c.length ) {
			flatNow.has( e ) || rootChain.has( e ) || out.unmatched.push( { key: e.key } );
			continue;
		}
		if ( c.length > 1 ) {
			out.ambiguous.push( { key: e.key, candidates: c.map( ( g ) => g.head ) } );
			continue;
		}
		const g = c[ 0 ];
		if ( g.pseudo ) {
			out.pseudo.push( { key: e.key, part: g.head } );
			continue;
		}
		// Every calibrated slot of the box's members, with the looks its settings paint; a member drawn as vector art (the svg
		// inside an icon box) is read only at a draft svg.
		const slotLooks = new Map();
		const svg = 'svg' === String( e.tag ).toLowerCase();
		const members = g.members.filter( ( t ) => svg || ! GLYPH_TAGS.has( model.parts.get( t )?.tag ) );
		// The calibrated slots a setting that paints something an element shows sits at (a part only a motion setting reaches, as the
		// disclosure box's `interpolate-size`, shows nothing a draft element could state).
		const shown = new Set();
		for ( const [ , s ] of settings ) {
			for ( const slot of [ ...new Set( [ s?.slot, ...( s?.slots || [] ) ] ) ] ) {
				if ( 'string' === typeof slot && ! slot.includes( '::' ) && members.includes( templateOf( slot ) ) ) {
					const set = slotLooks.get( slot ) ?? slotLooks.set( slot, new Set() ).get( slot );
					( ! s.state || 'current' === s.state ) && looksOfEntry( s, model.parts.get( templateOf( slot ) )?.tag ?? '' ).forEach( ( look ) => set.add( look ) );
					showsAnElement( s ) && shown.add( slot );
				}
			}
		}
		const painted = new Set( [ ...slotLooks.values() ].flatMap( ( x ) => [ ...x ] ) );
		const unreached = () => ( null === looks ? ! shown.size : ! looks.some( ( l ) => painted.has( l ) ) );
		// Words take their colour and type from the parts round them, so a words part none of whose own settings paints the element
		// (a menu row's name, typed by the row's link) is painted by the settings that reach it by inheritance, and is read at its slot.
		const inherit = () => {
			if ( 'words' !== g.kind ) {
				return false;
			}
			for ( const [ , s ] of settings.filter( ( [ , x ] ) => ! x.state || 'current' === x.state ) ) {
				for ( const slot of reachedSlots( s, elements ).filter( ( sl ) => ! sl.includes( '::' ) && members.includes( templateOf( sl ) ) ) ) {
					const set = slotLooks.get( slot ) ?? slotLooks.set( slot, new Set() ).get( slot );
					looksOfEntry( s, model.parts.get( templateOf( slot ) )?.tag ?? '' ).forEach( ( look ) => ( set.add( look ), painted.add( look ) ) );
					showsAnElement( s ) && shown.add( slot );
				}
			}
			return ! unreached();
		};
		if ( unreached() ) {
			// A part switch of the block draws the look of another element on this part (a circle round each trailing icon is the
			// caret's own box): the element is that look element's, read at its calibrated slots for this item.
			const via = null === looks ? null : switchPaint( g, looks );
			const placedVia = via ? placeSlots( e, via.slots ) : [];
			// The look element's calibrated slots may lie in another kind of item than the target's (the box round an arrow is calibrated
			// in the row that opens a submenu, the arrow in a plain row): no slot lands at this element's position, so the element is
			// read at the first look slot nothing holds, as the free slots of an ordinary part are (below).
			// A look slot that does lie at this element's position and that another finder holds is no such case: the element stays
			// unpaired, as an ordinary part's does (below).
			const landsVia = !! via && via.slots.some( ( sl ) => instanceOf( e, countsOf( e, sl ), { chain: chain.get( e ), parent, kids, host, repGroup } ) === e );
			const freeVia = via && ! placedVia.length && ! landsVia ? via.slots.filter( ( sl ) => ! held.has( sl ) ) : [];
			if ( freeVia.length ) {
				out.slots[ freeVia[ 0 ] ] = finder( e );
				held.add( freeVia[ 0 ] );
				placedAt.set( freeVia[ 0 ], e );
				placedVia.push( freeVia[ 0 ] );
			}
			if ( placedVia.length ) {
				// The element is the target part's own too: the settings of the part the switch names (its size and colour) read it as well.
				placeSlots( e, ownSlotsOf( via ) ).forEach( ( sl ) => placedVia.includes( sl ) || placedVia.push( sl ) );
				out.paired.push( { key: e.key, part: g.head, slots: placedVia } );
				out.switches.push( { key: e.key, part: g.head, switch: via.switch.switch, value: via.switch.value, slots: placedVia } );
				continue;
			}
			// A draft element that paints exactly what an element of the same sort already read at the look element's slot paints (the
			// same declared style): the block draws one look for every such element, so that read stands for it.
			const twin = via && via.slots.map( ( slot ) => [ slot, placedAt.get( slot ) ] ).find( ( [ , r ] ) => r && r !== e && sameSort( r, e ) && r.tag === e.tag && '' !== String( e.attrs?.style ?? '' ).trim() && r.attrs?.style === e.attrs?.style );
			if ( twin ) {
				out.paired.push( { key: e.key, part: g.head, slots: [ twin[ 0 ] ] } );
				out.switches.push( { key: e.key, part: g.head, switch: via.switch.switch, value: via.switch.value, slots: [ twin[ 0 ] ] } );
				out.siblings.push( { key: e.key, part: g.head, slot: twin[ 0 ], settings: [ ...new Set( via.named.get( twin[ 0 ] ) || [] ) ], looks, readBy: twin[ 1 ].key } );
				continue;
			}
			if ( ! inherit() ) {
				if ( ! held.has( g.head ) && drawsOwnSize( { e, path: g.head, elements, words: g.words } ) ) {
					out.slots[ g.head ] = finder( e );
					held.add( g.head );
					placedAt.set( g.head, e );
					out.paired.push( { key: e.key, part: g.head, slots: [ g.head ] } );
				} else {
					out.unpainted.push( { key: e.key, part: g.head, looks } );
				}
				continue;
			}
		}
		const placed = placeSlots( e, [ ...slotLooks.keys() ].sort() );
		if ( placed.length ) {
			out.paired.push( { key: e.key, part: g.head, slots: placed } );
			continue;
		}
		// No slot of the part lies at this element's position (the block draws that position as another kind of row): when an
		// element of its own repetition group, of the same sort and tag, is read at one of the part's slots, the block draws one
		// look for the group and that read stands for this element. A slot that does lie at its position and that another finder
		// holds is no such case: the element stays unpaired, and says so.
		const group = repGroup( e ).filter( ( x ) => x !== e );
		const lands = [ ...slotLooks.keys() ].some( ( sl ) => instanceOf( e, countsOf( e, sl ), { chain: chain.get( e ), parent, kids, host, repGroup } ) === e );
		const readSlot = lands ? undefined : [ ...slotLooks.keys() ].sort().find( ( sl ) => ( ( r ) => r && group.includes( r ) && sameSort( r, e ) && r.tag === e.tag )( placedAt.get( sl ) ) );
		const freeSlots = lands || readSlot ? [] : [ ...slotLooks.keys() ].sort().filter( ( sl ) => ! held.has( sl ) );
		if ( readSlot ) {
			out.paired.push( { key: e.key, part: g.head, slots: [] } );
			const named = settings.filter( ( [ , s ] ) => ( ! s.state || 'current' === s.state ) && [ s?.slot, ...( s?.slots || [] ) ].includes( readSlot ) && ( null === looks || looksOfEntry( s, model.parts.get( templateOf( readSlot ) )?.tag ?? '' ).some( ( l ) => looks.includes( l ) ) ) ).map( ( [ name ] ) => name );
			out.siblings.push( { key: e.key, part: g.head, slot: readSlot, settings: [ ...new Set( named ) ], looks: looks ?? [], readBy: placedAt.get( readSlot ).key } );
		} else if ( freeSlots.length ) {
			// The block draws this part at other positions than the draft does (a badge on the second and fourth rows, where the
			// draft's pills sit on the third and fifth): the element is read at the part's first free slot, as the block draws one
			// look for the part.
			out.slots[ freeSlots[ 0 ] ] = finder( e );
			held.add( freeSlots[ 0 ] );
			placedAt.set( freeSlots[ 0 ], e );
			out.paired.push( { key: e.key, part: g.head, slots: [ freeSlots[ 0 ] ] } );
		} else {
			out.ambiguous.push( { key: e.key, candidates: [ g.head ], why: 'the draft has no element at any of the part\'s calibrated positions, or another finder holds them' } );
		}
	}
	return out;
}

// The conditional parts of a block's look as a reading of elements, one tag at the widest width (lib/setting-record.mjs::
// readRecord `conditionalParts`: the paths pages that set a setting draw and the default look lacks).
const conditionalElements = ( cond ) => Object.fromEntries( Object.entries( cond || {} ).map( ( [ p, c ] ) => [ p, { [ WIDTH ]: { _tag: c?.tag ?? '' } } ] ) );

// The block's parts as this node draws them: a mode setting the node holds (a look `presence` entry keyed `<setting>=<value>`,
// such as a buy box's `buyboxLayout=configurator`) takes out the default parts that value hides (and everything inside them)
// and makes the conditional parts it shows default parts, so a Pick a set buy box is paired with its pick groups' options,
// never with the main layout's variation picker it no longer draws. A presence entry without `=` (a show/hide switch) is
// left to the second chance.
export function drawnAs( calibration, attributes = {} ) {
	const modes = Object.entries( calibration?.presence || {} ).filter( ( [ key ] ) => key.includes( '=' ) && String( attributes?.[ key.slice( 0, key.indexOf( '=' ) ) ] ?? '' ) === key.slice( key.indexOf( '=' ) + 1 ) );
	if ( ! modes.length ) {
		return calibration;
	}
	const hides = modes.flatMap( ( [ , e ] ) => e.hides || [] );
	const shows = new Set( modes.flatMap( ( [ , e ] ) => e.shows || [] ) );
	const hidden = ( path ) => hides.some( ( h ) => path === h || path.startsWith( `${ h } > ` ) || path.startsWith( `${ h }::` ) );
	const cond = calibration.conditionalParts || {};
	const elements = Object.fromEntries( Object.entries( calibration.elements || {} ).filter( ( [ path ] ) => ! hidden( path ) ) );
	Object.entries( conditionalElements( cond ) ).forEach( ( [ path, v ] ) => shows.has( path ) && ! ( path in elements ) && ( elements[ path ] = v ) );
	const conditionalParts = Object.fromEntries( Object.entries( cond ).filter( ( [ path ] ) => ! shows.has( path ) && ! hidden( path ) ) );
	return { ...calibration, elements, conditionalParts };
}

// Whether a built-in control (lib/fill-builtin-button.mjs::declaredControls) can be what a draft element is, on a node as
// the skeleton holds it. A control the block leaves off until a switch is on (a row's arrows) is one only where a rule has
// switched it on from what the draft's code does: a draft button on its own says nothing of what it does. Any other control
// is one where the block's mode prints it (a carousel's arrows in a carousel); a text the control needs (`notEmpty`) is
// what the element itself gives.
function controlPrints( { showWhen }, attributes ) {
	const optIn = showWhen.find( ( l ) => 'on' === l.op && false === l.default );
	if ( optIn ) {
		return !! attributes?.[ optIn.attr ];
	}
	const holds = ( l ) => ( l.any ? l.any.some( holds ) : l.all ? l.all.every( holds ) : 'notEmpty' === l.op || kitShown( { showWhen: [ l ] }, attributes ) );
	return showWhen.every( holds );
}

// The block's parts without the built-in controls it cannot print on this node, each with what it holds.
export function withoutUnprintedControls( calibration, attributes = {} ) {
	const off = ( calibration?.controls || [] ).filter( ( c ) => ! controlPrints( c, attributes ) );
	if ( ! off.length ) {
		return calibration;
	}
	const step = new RegExp( `\\.(?:${ off.map( ( c ) => c.className ).join( '|' ) })(?![\\w-])` );
	const paths = Object.keys( { ...calibration.elements, ...calibration.conditionalParts } );
	const gone = new Set( paths.filter( ( p ) => step.test( p ) ) );
	// A holder of nothing but those controls (the arrows' and dots' wrapper) is not printed either.
	const holds = ( p ) => paths.filter( ( under ) => under.startsWith( `${ p } ` ) );
	for ( let size = -1; size !== gone.size; ) {
		size = gone.size;
		paths.filter( ( p ) => holds( p ).length && holds( p ).every( ( under ) => gone.has( under ) ) ).forEach( ( p ) => gone.add( p ) );
	}
	const kept = ( record ) => Object.fromEntries( Object.entries( record || {} ).filter( ( [ path ] ) => ! gone.has( path ) ) );
	return { ...calibration, elements: kept( calibration.elements ), conditionalParts: kept( calibration.conditionalParts ) };
}

// pairCore with a second chance: a draft element no part of the block's default look fits (no candidate at all, not an
// ambiguous or a flat one) is offered the parts pages that switch a setting on draw (`calibration.conditionalParts`), added to
// the default parts for that run only, so what the default parts already resolve is never touched. A slot the first run took
// is kept by it.
export function pairAbsorbed( given ) {
	const args = { ...given, calibration: withoutUnprintedControls( drawnAs( given.calibration, given.attributes ), given.attributes ) };
	const first = pairCore( args );
	const cond = conditionalElements( args.calibration?.conditionalParts );
	const retry = new Set( first.unmatched.map( ( u ) => u.key ) );
	if ( ! retry.size || ! Object.keys( cond ).length ) {
		return first;
	}
	const merged = { ...args.calibration.elements };
	Object.keys( cond ).forEach( ( k ) => k in merged || ( merged[ k ] = cond[ k ] ) );
	const second = pairCore( { ...args, absorbed: args.absorbed.filter( ( a ) => retry.has( a.element.key ) ), calibration: { ...args.calibration, elements: merged }, drawn: args.calibration.elements } );
	const free = ( x ) => ! x.slots || x.slots.every( ( sl ) => ! ( sl in first.slots ) );
	const out = { ...first };
	const got = new Set();
	for ( const k of [ 'paired', 'ambiguous', 'unpainted', 'pseudo', 'flat', 'switches', 'siblings' ] ) {
		const add = second[ k ].filter( ( x ) => retry.has( x.key ) && free( x ) );
		add.forEach( ( x ) => got.add( x.key ) );
		out[ k ] = [ ...first[ k ], ...add ];
	}
	out.unmatched = first.unmatched.filter( ( u ) => ! got.has( u.key ) );
	out.slots = { ...second.slots, ...first.slots };
	return out;
}

// What a pairing says on the proposal: { paired: Set( key ), notes: Map( key -> host row note ), problems: [ text ] }. An
// element several parts fit is a problem (one per draft template, its loop copies are one), never a guess; one paired with a
// part no setting of which paints its looks, or with a pseudo-element part, is a note: the row stays failing.
export function pairingNotes( pairing, block ) {
	const out = { paired: new Set( ( pairing?.paired || [] ).map( ( p ) => p.key ) ), notes: new Map(), problems: [] };
	const listed = new Set();
	for ( const a of pairing?.ambiguous || [] ) {
		const text = `${ a.key } fits ${ a.candidates.length > 1 ? 'several measured parts' : 'one measured part' } of ${ block } (${ a.candidates.join( ' | ' ) })${ a.why ? `, and ${ a.why }` : '' }: not paired, so its looks are not read`;
		out.notes.set( a.key, text );
		const id = copylessKey( a.key );
		listed.has( id ) || ( listed.add( id ), out.problems.push( `paint pairing: ${ text }` ) );
	}
	for ( const u of pairing?.unpainted || [] ) {
		out.notes.set( u.key, `${ u.key } is ${ block }'s part ${ u.part }, and no setting of that part paints ${ u.looks.join( '/' ) }: a setting the block lacks` );
	}
	for ( const f of pairing?.flat || [] ) {
		out.paired.add( f.key );
	}
	for ( const p of pairing?.pseudo || [] ) {
		out.notes.set( p.key, `${ p.key } is ${ block }'s pseudo-element part ${ p.part }, which no slot reads from a draft element` );
	}
	return out;
}

// The record each refused element carries on its proposal row (lib/skeleton-paint-conservation.mjs RECORD_KINDS unpaired):
// Map( key -> { kind: 'unpaired', block, candidates, why? } ), one per element several parts fit or no part position holds.
export function unpairedRecords( pairing, block ) {
	return new Map( [ ...( pairing?.ambiguous || [] ), ...( pairing?.flat || [] ) ].map( ( a ) => [ a.key, { kind: 'unpaired', block, candidates: a.candidates, ...( a.why ? { why: a.why } : {} ) } ] ) );
}

// The draft element at a repeated part's position: the k-th item at each repetition level, reached by the same child steps
// the element takes from its own items. ks: the slot's `:nth-of-type(k)` numbers, outermost first. Null where the draft has
// no such item, a step lands on another tag, or the slot repeats at another depth than the element.
export function instanceOf( e, ks, { chain, parent, kids, host, repGroup } ) {
	if ( ks.length !== chain.length ) {
		return null;
	}
	const path = [];
	for ( let x = e; x && x !== host; x = parent.get( x ) ) {
		path.unshift( x );
	}
	let cur = host;
	let level = 0;
	for ( const x of path ) {
		let next;
		if ( chain.includes( x ) ) {
			next = repGroup( x, cur )[ ks[ level++ ] - 1 ];
		} else {
			const at = kids( parent.get( x ) ).indexOf( x );
			next = kids( cur )[ at ];
		}
		if ( ! next || next.tag !== x.tag ) {
			return null;
		}
		cur = next;
	}
	return cur === host ? null : cur;
}
