// The looks of a part no setting reaches in full (data/part-live-selectors.json `beyondSettings`), for lib/fill-part-css.mjs. An entry is the part's
// live selector, or:
//   selector   where the part is on the live page
//   like       the part whose settings also paint this one (a current menu tab beside the menu links): only what the draft draws differently is
//              written, and what it takes off is written as nothing
//   whole      the live element wears another part's or the theme's look (a button that is a link): every look is written, and one the draft does
//              not draw is written as nothing
//   sized      the sizes the draft states for it that its content does not give it: width, height, min-height, transform
//   split      { property: selector }: a look that belongs to one state of the part's copies (a reached step's ground)
//   odd        the selector of the one copy the draft draws apart from the others (the current step's shadow)
//   fills      the part whose width it shares when it fills its box: it is then drawn right across, its words in the middle
//   glyphs     { of, selector }: the sign each copy of `of` holds (a tick in each step's disc), drawn on the copy in the same place
// Pure: the located instances in, rows in lib/fill-part-look.mjs::cssLooksOf's shape out (`direct`: written whatever the block's stylesheet states).
import { WIDTHS } from './fill-regap.mjs';

const TOL = 2;
// The widest width the route reads: a value given there alone holds at every width.
const WIDEST = 1440;
// What takes a look off.
const NOTHING = { 'background-color': 'transparent', 'border-width': 0, 'border-radius': 0, 'box-shadow': 'none', padding: 0, 'text-decoration': 'none', 'text-transform': 'none', 'letter-spacing': 0, 'font-style': 'normal' };
const clean = ( v ) => String( v ?? '' ).trim();
const same = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );

// The index of the one copy whose look of a property differs from all the others', or -1 (fewer than three copies say nothing of which is odd).
export function oddOne( values ) {
	const keys = values.map( ( v ) => JSON.stringify( v ) );
	const alone = keys.map( ( k, i ) => i ).filter( ( i ) => 1 === keys.filter( ( k ) => k === keys[ i ] ).length );
	return keys.length > 2 && 1 === alone.length && 2 === new Set( keys ).size ? alone[ 0 ] : -1;
}

// The stated sizes of a part per width, as CSS text.
function sizesOf( { sized, instances } ) {
	return sized.map( ( property ) => {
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
		return drawn ? { property, draft } : null;
	} ).filter( Boolean );
}

// `read( part, instances )` gives a part's looks ({ property, draft: { width: value }, conflicts }) as no setting held any of them.
export function beyondLooks( { part, entry, reads, read } ) {
	const { selector, like = null, whole = false, sized = [], split = {}, odd = null, fills = null, glyphs = null } = 'string' === typeof entry ? { selector: entry } : entry;
	const instances = reads[ part ] || {};
	const out = [];
	const put = ( look, more = {} ) => out.push( { part, property: look.property, draft: look.draft, ...( look.conflicts ? { conflicts: look.conflicts } : {} ), state: 'rest', selector, beyond: true, ...( like ? { like: true } : {} ), ...more } );
	if ( glyphs ) {
		( reads[ glyphs.of ]?.[ WIDEST ] || [] ).forEach( ( i, n ) => {
			const sign = clean( i.text );
			[ ...sign ].length && [ ...sign ].length <= 2 && ! /[\p{L}\p{N}]/u.test( sign ) && out.push( { part, property: GLYPH, draft: { [ WIDEST ]: sign }, state: 'rest', selector: glyphs.selector.replace( '{n}', String( n + 1 ) ), beyond: true, direct: true } );
		} );
	}
	if ( ! Object.values( instances ).some( ( l ) => l.length ) ) {
		return out;
	}
	// The copy drawn apart, told at the widest width: its own looks go to its own selector and the others' to the part's.
	const copies = instances[ WIDEST ] || [];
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
	for ( const look of looks ) {
		if ( ! like || ! same( look.draft, base.find( ( b ) => b.property === look.property )?.draft ) ) {
			put( look, { ...( split[ look.property ] ? { selector: split[ look.property ] } : {} ), ...( like || whole ? { direct: true } : {} ) } );
		}
	}
	Object.entries( NOTHING ).filter( ( [ property ] ) => ( whole || base?.some( ( b ) => b.property === property ) ) && ! looks.some( ( l ) => l.property === property ) ).forEach( ( [ property, value ] ) => put( { property, draft: { [ WIDEST ]: value } }, { direct: true } ) );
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

// The rule that draws a sign in the middle of an element the live block prints empty, or null where its selector is not safe CSS.
export const glyphRule = ( selector, sign ) => `& ${ selector }::before { content: "${ [ ...sign ].map( ( c ) => `\\${ c.codePointAt( 0 ).toString( 16 ) } ` ).join( '' ).trimEnd() }"; } & ${ selector } { display: inline-flex; align-items: center; justify-content: center; }`;
