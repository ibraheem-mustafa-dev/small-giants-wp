// The looks of a part no setting reaches in full (data/part-live-selectors.json `beyondSettings`), for lib/fill-part-css.mjs. An entry is the part's
// live selector, or:
//   selector   where the part is on the live page
//   like       the part whose settings also paint this one (a current menu tab beside the menu links): only what the draft draws differently is
//              written, and what it takes off is written as nothing
//   leave      the looks `like` does not compare: the live element holds words the draft's does not, and keeps that part's room for them
//   only       the only looks written from the draft's (none: an empty list); the live element's others are the theme's to decide
//   bottomEdge the live element stands on the screen's bottom edge: the padding under it also keeps the device's safe area
//   whole      the live element wears another part's or the theme's look (a button that is a link): every look is written, and one the draft does
//              not draw is written as nothing
//   sized      the sizes the draft states for it that its content does not give it: width, height, min-height, transform
//   yields     { property: pattern }: the look is left to the block where it saves a setting whose name matches, which paints that place
//   split      { property: selector }: a look that belongs to one state of the part's copies (a reached step's ground)
//   first      the selector of the first copy: a look it alone draws (the default address card's shadow) is written there. An entry with only
//              `first`, `cap` or `hover` leaves the part's other looks to its settings
//   hover      where the part's hover is written when its resting look is its settings' (lib/part-look-hover-css.mjs)
//   cap        where the block keeps the part to a length of line of its own: the widest the draft states for it is written there, or none. Like `first`,
//              it leaves the part's other looks to its settings
//   odd        the selector of the one copy the draft draws apart from the others (the current step's shadow)
//   reached    { of, selector }: the state the part's first copy is always in (an order's first step is reached). A look every copy of `of` shares is
//              the part's; one they do not is written for that state from the first copy, and for the part from the copies that differ. `of` is
//              the part itself where every copy of it is read
//   fills      the part whose width it shares when it fills its box: it is then drawn right across, its words in the middle
//   glyphs     { of, selector }: the sign each copy of `of` holds (a tick in each step's disc), drawn on the copy in the same place
//   itemColour { selector, variable }: the copies' paint differs only by each copy's own colour, which the live copy carries in `variable`:
//              one paint is written there with the variable in that place (itemPaint). The part's other looks are left to its settings
// Pure: the located instances in, rows in lib/fill-part-look.mjs::cssLooksOf's shape out (`direct`: written whatever the block's stylesheet states).
import { judgedCopies } from './per-width.mjs';
import { WIDTHS } from './fill-regap.mjs';

const TOL = 2;
// The widest width the route reads: a value given there alone holds at every width.
const WIDEST = 1440;
// What takes a look off.
export const NOTHING = { 'background-color': 'transparent', 'border-width': 0, 'border-radius': 0, 'box-shadow': 'none', padding: 0, 'text-decoration': 'none', 'text-transform': 'none', 'letter-spacing': 0, 'font-style': 'normal' };
const clean = ( v ) => String( v ?? '' ).trim();
const same = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );

// The index of the one copy whose look of a property differs from all the others', or -1 (fewer than three copies say nothing of which is odd).
export function oddOne( values ) {
	const keys = values.map( ( v ) => JSON.stringify( v ) );
	const alone = keys.map( ( k, i ) => i ).filter( ( i ) => 1 === keys.filter( ( k ) => k === keys[ i ] ).length );
	return keys.length > 2 && 1 === alone.length && 2 === new Set( keys ).size ? alone[ 0 ] : -1;
}

const COLOUR = /(?:rgba?|hsla?|oklab|oklch|lab|lch|color)\([^()]*\)|#[0-9a-f]{3,8}\b/gi;

// The one paint of copies whose gradients differ only in a colour of each copy's own (tiles shaded from the item's colour to one ground):
// `value` is the gradient with `variable` in that place. `differs` where the copies differ in anything else, null where no two gradients differ.
export function itemPaint( paints, variable ) {
	const drawn = paints.map( clean ).filter( ( p ) => p.includes( 'gradient(' ) && ! p.includes( 'url(' ) );
	if ( new Set( drawn ).size < 2 ) {
		return null;
	}
	const colours = drawn.map( ( p ) => p.match( COLOUR ) || [] );
	const own = ( colours[ 0 ] || [] ).map( ( c, n ) => n ).filter( ( n ) => colours.some( ( list ) => list[ n ] !== colours[ 0 ][ n ] ) );
	const sameShape = 1 === new Set( drawn.map( ( p ) => p.replace( COLOUR, '' ) ) ).size;
	if ( ! sameShape || ! own.length || ! colours.every( ( list ) => own.every( ( n ) => list[ n ] === list[ own[ 0 ] ] ) ) ) {
		return { differs: true };
	}
	let n = -1;
	return { value: drawn[ 0 ].replace( COLOUR, ( colour ) => ( own.includes( ++n ) ? `var(${ variable })` : colour ) ) };
}

// The stated sizes of a part per width, as CSS text. A width the draft states as a minimum is written as one, so the part still grows with its words.
// A part of a stated width and height that holds words keeps them where the draft's layout centres them.
function sizesOf( { sized, instances } ) {
	const first = judgedCopies( instances )[ 0 ];
	const floor = first && ! clean( first.styles?.[ 'decl:width' ] ) && clean( first.styles?.[ 'decl:min-width' ] );
	const centred = first?.text && [ 'width', 'height' ].every( ( p ) => sized.includes( p ) ) && /flex|grid/.test( clean( first.styles?.display ) ) && 'center' === clean( first.styles?.[ 'align-items' ] ) && 'center' === clean( first.styles?.[ 'justify-content' ] );
	const layout = centred ? [ [ 'display', 'flex' ], [ 'align-items', 'center' ], [ 'justify-content', 'center' ] ].map( ( [ property, value ] ) => ( { property, draft: { [ WIDEST ]: value } } ) ) : [];
	return [ ...layout, ...sized.map( ( property ) => {
		const draft = Object.fromEntries( WIDTHS.map( ( w ) => {
			const i = ( instances[ w ] || [] )[ 0 ];
			if ( ! i ) {
				return [ w, null ];
			}
			if ( 'transform' === property ) {
				return [ w, clean( i.styles?.transform ) || 'none' ];
			}
			const side = 'width' === property ? 'width' : 'height';
			return [ w, clean( i.styles?.[ `decl:${ side }` ] ) || clean( i.styles?.[ `decl:min-${ side }` ] ) ? ( 'width' === side ? i.box.w : i.box.h ) : null ];
		} ) );
		const drawn = Object.values( draft ).some( ( v ) => null !== v && 'none' !== v );
		// A control the draft gives no least height has none: the live one wears the theme's.
		if ( 'min-height' === property && first && ! drawn ) {
			return { property, draft: { [ WIDEST ]: 0 } };
		}
		return drawn ? { property: 'width' === property && floor ? 'min-width' : property, draft } : null;
	} ).filter( Boolean ) ];
}

// The padding under a box, with the device's safe area added: from its four sides as the reader gives them, or from a `padding` shorthand.
const safeBottom = ( padding ) => {
	let under = padding?.bottom;
	if ( 'object' !== typeof padding ) {
		const sides = clean( padding ).split( /\s+(?![^(]*\))/ );
		under = sides[ 2 ] ?? sides[ 0 ];
	}
	return under || 0 === under ? `calc(${ 'number' === typeof under ? `${ under }px` : under } + env(safe-area-inset-bottom, 0px))` : null;
};

// `read( part, instances )` gives a part's looks ({ property, draft: { width: value }, conflicts }) as no setting held any of them.
export function beyondLooks( { part, entry, reads, read } ) {
	const { selector, like = null, leave = [], whole = false, sized = [], split = {}, odd = null, first = null, cap = null, fills = null, glyphs = null, reached = null, yields = {}, itemColour = null, only: kept = null, bottomEdge = false } = 'string' === typeof entry ? { selector: entry } : entry;
	const instances = reads[ part ] || {};
	const out = [];
	const put = ( look, more = {} ) => out.push( { part, property: look.property, draft: look.draft, ...( look.conflicts ? { conflicts: look.conflicts } : {} ), ...( look.normal ? { normal: look.normal } : {} ), state: 'rest', selector, beyond: true, ...( like ? { like: true } : {} ), ...( yields[ look.property ] ? { yields: yields[ look.property ] } : {} ), ...more } );
	if ( glyphs ) {
		judgedCopies( reads[ glyphs.of ] ).forEach( ( i, n ) => {
			const sign = clean( i.text );
			[ ...sign ].length && [ ...sign ].length <= 2 && ! /[\p{L}\p{N}]/u.test( sign ) && out.push( { part, property: GLYPH, draft: { [ WIDEST ]: sign }, state: 'rest', selector: glyphs.selector.replace( '{n}', String( n + 1 ) ), beyond: true, direct: true } );
		} );
	}
	if ( ! Object.values( instances ).some( ( l ) => l.length ) ) {
		return out;
	}
	const copies = judgedCopies( instances );
	if ( itemColour ) {
		const paints = WIDTHS.map( ( w ) => [ w, itemPaint( ( instances[ w ] || [] ).map( ( i ) => i.styles?.[ 'background-image' ] ), itemColour.variable ) ] );
		const differs = paints.filter( ( [ , p ] ) => p?.differs ).map( ( [ width ] ) => ( { width, copies: true } ) );
		paints.some( ( [ , p ] ) => p ) && put( { property: 'background-image', draft: Object.fromEntries( paints.map( ( [ w, p ] ) => [ w, p?.value ?? null ] ) ), ...( differs.length ? { conflicts: differs } : {} ) }, { selector: itemColour.selector, direct: true, itemPaint: true } );
	}
	if ( first && copies.length > 1 ) {
		const drawn = copies.map( ( c ) => new Map( read( part, { [ WIDEST ]: [ c ] } ).map( ( l ) => [ l.property, l.draft[ WIDEST ] ?? null ] ) ) );
		for ( const property of new Set( drawn.flatMap( ( m ) => [ ...m.keys() ] ) ) ) {
			const [ own, ...others ] = drawn.map( ( m ) => m.get( property ) ?? NOTHING[ property ] ?? null );
			null !== own && ! same( own, others[ 0 ] ) && others.every( ( v ) => same( v, others[ 0 ] ) ) && put( { property, draft: { [ WIDEST ]: own } }, { selector: first, direct: true } );
		}
	}
	cap && put( { property: 'max-width', draft: { [ WIDEST ]: clean( copies[ 0 ]?.styles?.[ 'decl:max-width' ] ) || 'none' } }, { selector: cap, direct: true, sized: true } );
	if ( ! selector ) {
		return out;
	}
	// The copy drawn apart, told at the widest width: its own looks go to its own selector and the others' to the part's.
	const oddAt = odd ? copies.map( ( c ) => read( part, { [ WIDEST ]: [ c ] } ) ) : [];
	const odds = new Map();
	for ( const property of new Set( oddAt.flat().map( ( l ) => l.property ) ) ) {
		const at = oddOne( oddAt.map( ( looks ) => looks.find( ( l ) => property === l.property )?.draft?.[ WIDEST ] ?? null ) );
		at >= 0 && odds.set( property, at );
	}
	const only = ( keep ) => Object.fromEntries( Object.entries( instances ).map( ( [ w, l ] ) => [ w, l.filter( keep ) ] ) );
	const looks = read( part, instances );
	odds.forEach( ( at, property ) => {
		const of = ( keep ) => read( part, only( keep ) ).find( ( l ) => property === l.property );
		const rest = of( ( i, n ) => n !== at );
		const its = of( ( i, n ) => n === at ) ?? { property, draft: { [ WIDEST ]: NOTHING[ property ] } };
		const i = looks.findIndex( ( l ) => property === l.property );
		i >= 0 && looks.splice( i, 1 );
		rest && looks.push( rest );
		undefined !== its.draft[ WIDEST ] && put( its, { selector: odd, direct: true } );
	} );
	const base = like ? read( like, reads[ like ] || {} ) : null;
	// The copies of a part in a state of its own and not: what they share is the part's, what they do not is the state's and the others'.
	const states = reached ? reads[ reached.of ] || {} : {};
	const shownBy = ( property, l ) => read( part, l ).find( ( x ) => property === x.property );
	const valueOf = ( property, copy ) => shownBy( property, { [ WIDEST ]: [ copy ] } )?.draft?.[ WIDEST ] ?? null;
	const apart = ( property ) => judgedCopies( states ).flatMap( ( c, n, all ) => ( same( valueOf( property, c ), valueOf( property, all[ 0 ] ) ) ? [] : [ n ] ) );
	const asLike = ( look ) => same( look.draft, base.find( ( b ) => b.property === look.property )?.draft );
	// A line on other sides than the `like` part's has the same style and colour by name, and none of its own on the sides that part leaves bare.
	const ownLine = !! like && looks.some( ( l ) => 'border-width' === l.property && ! asLike( l ) );
	for ( const look of looks.filter( ( l ) => ! leave.includes( l.property ) && ( ! kept || kept.includes( l.property ) ) ) ) {
		const others = reached ? apart( look.property ) : [];
		if ( others.length ) {
			// The two rules weigh the same, so the one written later wins: the others' look first, then the reached one over it.
			put( shownBy( look.property, Object.fromEntries( Object.entries( states ).map( ( [ w, l ] ) => [ w, l.filter( ( c, n ) => others.includes( n ) ) ] ) ) ) ?? { property: look.property, draft: { [ WIDEST ]: NOTHING[ look.property ] ?? null } } );
			put( ( reached.of === part && shownBy( look.property, Object.fromEntries( Object.entries( instances ).map( ( [ w, l ] ) => [ w, l.slice( 0, 1 ) ] ) ) ) ) || look, { selector: reached.selector, direct: true } );
			continue;
		}
		if ( ! like || ! asLike( look ) || ( /^border-(style|color)$/.test( look.property ) && ownLine ) ) {
			put( look, { ...( split[ look.property ] ? { selector: split[ look.property ] } : {} ), ...( like || whole ? { direct: true } : {} ) } );
		}
	}
	Object.entries( NOTHING ).filter( ( [ property ] ) => ! leave.includes( property ) && ( whole || base?.some( ( b ) => b.property === property ) ) && ! looks.some( ( l ) => l.property === property ) ).forEach( ( [ property, value ] ) => put( { property, draft: { [ WIDEST ]: value } }, { direct: true } ) );
	const padding = bottomEdge && looks.find( ( l ) => 'padding' === l.property );
	padding && put( { property: 'padding-bottom', draft: Object.fromEntries( Object.entries( padding.draft ).map( ( [ w, v ] ) => [ w, safeBottom( v ) ] ) ) }, { direct: true, bottomEdge: true } );
	sizesOf( { sized, instances } ).forEach( ( look ) => put( look, { direct: true, sized: true } ) );
	if ( fills ) {
		const draft = Object.fromEntries( WIDTHS.map( ( w ) => {
			const [ own, room ] = [ instances[ w ]?.[ 0 ]?.box.w, reads[ fills ]?.[ w ]?.[ 0 ]?.box.w ];
			return [ w, undefined === own ? null : ( undefined !== room && own >= room - TOL ? 'flex' : 'inline-flex' ) ];
		} ) );
		put( { property: 'display', draft }, { direct: true, sized: true } );
		[ 'justify-content', 'align-items' ].forEach( ( property ) => put( { property, draft: { [ WIDEST ]: 'center' } }, { direct: true, sized: true } ) );
	}
	return out;
}

// The look name of a sign a copy of a part holds.
export const GLYPH = '(glyph)';
// The look name of a whole rule a reader composed itself (`draft[1440]`, on the block's own root): no one setting or element holds it.
export const OWN_RULE = '(own-rule)';

// The rules that draw a sign in the middle of an element the live block prints empty: the sign on its own copy, then the centring every copy shares.
export const glyphRules = ( selector, sign ) => [ `& ${ selector }::before { content: "${ [ ...sign ].map( ( c ) => `\\${ c.codePointAt( 0 ).toString( 16 ) } ` ).join( '' ).trimEnd() }"; }`, `& ${ selector.replace( /:nth-child\(\d+\)/, '' ) } { display: inline-flex; align-items: center; justify-content: center; }` ];
