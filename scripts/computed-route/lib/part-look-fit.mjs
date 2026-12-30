// What a part's look is measured against before it is written: the draft box that holds the part, and the live element a setting's rule reaches.
// Pure: a surface's located parts ({ part: { width: [ { key, tag, styles } ] } }) and database rows in.
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { WIDTHS } from './fill-regap.mjs';

// The properties an element takes from the box holding it where nothing states them on it.
export const INHERITED = new Set( [ 'color', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform', 'cursor' ] );

const CONTROLS = new Set( [ 'a', 'button', 'input', 'select', 'textarea' ] );

// `( look )`: whether a pointer shape is the draft element's own, for the writer to state. One carried from the read box that holds the part is
// written on that box, and the plain arrow is what the browser gives a label and its words. A control has the hand of its own on the live page too (a link by the browser, a button by the site's sheets), as has every
// part of a block that is not ours, whose own sheet draws its pointers and is never read here. Every other look passes.
export function ownPointer( { block, reads } ) {
	return ( { part, property } ) => 'cursor' !== property || ( block.startsWith( 'sgs/' ) && WIDTHS.some( ( w ) => {
		const own = ( reads[ part ]?.[ w ] || [] )[ 0 ];
		const shape = String( own?.styles?.cursor ?? '' );
		if ( [ '', 'default' ].includes( shape ) || CONTROLS.has( own.tag ) ) {
			return false;
		}
		const holder = Object.values( reads ).flatMap( ( byWidth ) => byWidth?.[ w ] || [] ).filter( ( i ) => i.key && String( own.key ?? '' ).startsWith( `${ i.key }>` ) && i.styles?.cursor ).sort( ( a, b ) => b.key.length - a.key.length )[ 0 ];
		return holder?.styles.cursor !== shape;
	} ) );
}

// How a setting's recorded rule (`recorded`, setting_placements.selector) meets the element a part's live selector names, both ending on one class:
//   - 'own': it names that element, or the part is named by its one class alone;
//   - 'over': it is a wider rule that paints the element along with others (the main button's, on the copy a bar holds);
//   - null: it is kept to another place of the block, so it never reaches the element.
// The block's own root classes stand on every selector and tell nothing apart.
export function ruleMeets( { block, selector, recorded } ) {
	const root = `sgs-${ block.split( '/' ).pop() }`;
	const classes = ( s ) => [ ...new Set( [ ...String( s ).matchAll( /\.([\w-]+)/g ) ].map( ( m ) => m[ 1 ] ) ) ].filter( ( c ) => c !== root && ! c.startsWith( `${ root }--` ) && ! c.startsWith( 'wp-block-' ) );
	const [ mine, its ] = [ classes( selector ), classes( recorded ) ];
	if ( mine.length < 2 || ! recorded || mine.every( ( c ) => its.includes( c ) ) ) {
		return 'own';
	}
	return its.every( ( c ) => mine.includes( c ) ) ? 'over' : null;
}

// The copies of a control the draft states a height for (`height` or `min-height` in px, its padding equal above and below) with the
// vertical padding that makes the block's own line box that tall: half of the height less the line box and the borders. The line box is
// the font size times the site's body line height (`lineHeight`), which is what the block's control inherits, else the draft's own.
// A control already padded that tall, one that is not a button or link, or one that holds one piece of content above another
// (`content:stacked`, lib/fill-part-look-page.mjs: more than one line) is as read. `inside( copy, width )` is the line of taller words the control holds (tallerInside).
//
// With `stretched` (a locator's `stretchPadded`), a button that states no height and is drawn taller than its own line, padding and
// borders was stretched by its row: a button keeps its own line height and centres its content, so half the spare height goes above it
// (to the whole px) and the rest below (down to the half px: a font's own line is usually a little taller than 1.2).
export function heightPadded( instances, lineHeight = null, stretched = false, inside = () => 0 ) {
	const padded = ( w ) => ( i ) => {
		const s = i.styles || {};
		const stated = [ 'decl:height', 'decl:min-height' ].map( ( p ) => /^([\d.]+)px$/.exec( String( s[ p ] ?? '' ).trim() )?.[ 1 ] ).find( Boolean );
		const font = parseFloat( s[ 'font-size' ] );
		const line = lineHeight && font ? font * lineHeight : parseFloat( s[ 'line-height' ] ) || font * 1.2;
		const border = ( parseFloat( s[ 'border-top-width' ] ) || 0 ) + ( parseFloat( s[ 'border-bottom-width' ] ) || 0 );
		const space = Math.floor( ( Number( stated ) - Math.max( line, inside( i, w ) ) - border ) / 2 );
		const own = parseFloat( s[ 'line-height' ] ) || font * 1.2;
		if ( stretched && ! stated && 'button' === i.tag && own && 'true' !== s[ 'content:stacked' ] ) {
			const [ above, below ] = [ parseFloat( s[ 'padding-top' ] ) || 0, parseFloat( s[ 'padding-bottom' ] ) || 0 ];
			const spare = ( parseFloat( s.height ) || 0 ) - own - border - above - below;
			if ( spare >= PX_TOL ) {
				const top = Math.round( above + spare / 2 );
				return { ...i, styles: { ...s, 'padding-top': `${ top }px`, 'padding-bottom': `${ Math.floor( ( above + below + spare - top ) * 2 ) / 2 }px` } };
			}
		}
		if ( ! stated || ! line || ! [ 'button', 'a' ].includes( i.tag ) || s[ 'padding-top' ] !== s[ 'padding-bottom' ] || 'true' === s[ 'content:stacked' ] || ! ( space > ( parseFloat( s[ 'padding-top' ] ) || 0 ) ) ) {
			return i;
		}
		return { ...i, styles: { ...s, 'padding-top': `${ space }px`, 'padding-bottom': `${ space }px` } };
	};
	return Object.fromEntries( Object.entries( instances ).map( ( [ w, list ] ) => [ w, list.map( padded( w ) ) ] ) );
}

// `( instance, width )`: the px line of the tallest words a located part draws inside a control, or 0 where none is taller than the control's own
// words. The line is the font size times the site's body line height (`lineHeight`), as the live block's own words are drawn. `held`: the control's
// minimum height is written, which keeps its height whatever it holds, so the line is Infinity and no padding is worked out from the height.
export function tallerInside( { reads, lineHeight, held } ) {
	const line = ( s ) => ( lineHeight && parseFloat( s?.[ 'font-size' ] ) ? parseFloat( s[ 'font-size' ] ) * lineHeight : parseFloat( s?.[ 'line-height' ] ) || 0 );
	return ( own, w ) => {
		const inside = own.key ? Object.values( reads ).flatMap( ( byWidth ) => byWidth?.[ w ] || [] ).filter( ( i ) => String( i.key ?? '' ).startsWith( `${ own.key }>` ) ) : [];
		const tallest = Math.max( 0, ...inside.map( ( i ) => line( i.styles ) ) );
		return tallest - line( own.styles ) < 1 ? 0 : held ? Infinity : tallest;
	};
}

// Whether a rest setting of an inherited property states something by its initial value: the draft gives the part that value inside a box that
// states another (`apart`, lib/part-holder.mjs), so a setting left empty would take the box's. `plain` is the part's reading, null at its initial value.
export const initialApart = ( { row, part, plain, apart } ) => ! row.css_state && INHERITED.has( row.css_property ) && WIDTHS.some( ( w ) => null === plain[ w ] ) && WIDTHS.every( ( w ) => null === ( plain[ w ] ?? null ) ) && apart( part, row.css_property );

// The unit setting that holds the word `normal` for a line height the draft leaves to the font in every copy at every width, or null where the
// row has no such setting or the draft states a number somewhere. `read`: the part's reading, null where a normal line says nothing there.
export function lineWord( { row, instances, read, names } ) {
	const unit = `${ row.attr_name }Unit`;
	const copies = WIDTHS.flatMap( ( w ) => instances[ w ] || [] );
	return 'line-height' === row.css_property && names.has( unit ) && WIDTHS.some( ( w ) => null !== ( read[ w ] ?? null ) ) && copies.every( ( i ) => 'normal' === String( i.styles?.[ 'line-height' ] ?? '' ).trim() ) ? unit : null;
}

// Two parts read from one draft element (a title and the words inside it) wear one look. A setting left empty because its own element shows the
// draft by default takes the value a like setting of the other part was given, where the live page was measured to need it there and both
// parts read the same value in the draft: that value moves the element both stand on. Adds to `build.writes` and marks the setting written.
// `shared( part ).shares`: the parts read from the same draft element.
const sameReading = ( a = {}, b = {} ) => WIDTHS.every( ( w ) => JSON.stringify( a[ w ] ?? null ) === JSON.stringify( b[ w ] ?? null ) );
export function writeTwins( { build, rows, shared } ) {
	const rowOf = new Map( rows.map( ( r ) => [ r.attr_name, r ] ) );
	for ( const [ attr, s ] of Object.entries( build.settings ) ) {
		const row = rowOf.get( attr );
		if ( 'atDefault' !== s.code || ! row || row.css_state ) {
			continue;
		}
		const twin = build.writes.find( ( w ) => {
			const of = rowOf.get( w.attr );
			return ! w.companionOf && ! w.defaultNotRead && sameReading( w.draft, s.draft ) && w.part !== s.part && shared( s.part ).shares.includes( w.part ) && of && ! of.css_state && of.css_property === row.css_property && of.attr_type === row.attr_type && of.tier_shape === row.tier_shape;
		} );
		if ( twin ) {
			build.writes.push( { ...twin, attr, part: s.part } );
			build.settings[ attr ] = { status: 'written', reason: null, part: s.part, code: 'twin' };
		}
	}
}
