// What the rules of the check leave out of the views they judge, gathered page by page, so that a person is told of every thing by its name, page
// and width: a long space with other things in it, a place that is only estimated, a box whose room could not be measured, what a ruling takes out,
// and the look of a part whose presence alone is agreed. `noteGaps` takes one view; `gapLines` gives the lines, a page and kind each, for the hand list (toCheck).
import { parseColour, toHex } from './normalise.mjs';
import { contrast } from './intake-palette-usage.mjs';

const cut = ( text, n = 60 ) => String( text ?? '' ).slice( 0, n );
const at = ( widths ) => [ ...widths ].sort( ( a, b ) => a - b ).join( ', ' );

// Things by page, each with what is said of it, its values where it has any, and the widths it was met at.
const into = ( map, surface, thing, width, value = '' ) => {
	const page = map.get( surface ) ?? map.set( surface, new Map() ).get( surface );
	const values = page.get( thing ) ?? page.set( thing, new Map() ).get( thing );
	( values.get( value ) ?? values.set( value, new Set() ).get( value ) ).add( width );
};
// { widths, text }: every thing by name; the widths are said beside a thing only where it was not met at all of the page's.
export const placesOf = ( page ) => {
	const widths = [ ...new Set( [ ...page.values() ].flatMap( ( v ) => [ ...v.values() ].flatMap( ( w ) => [ ...w ] ) ) ) ].sort( ( a, b ) => a - b );
	return { widths, text: [ ...page ].map( ( [ thing, values ] ) => `${ thing }${ [ ...values ].map( ( [ v, on ] ) => `${ v ? ` ${ v }` : '' }${ on.size === widths.length ? '' : ` at ${ at( on ) }` }` ).join( ',' ) }` ).join( '; ' ) };
};

// The plain name of a drawn part: "testimonial slider dot" of sgs-testimonial-slider__dot, or what the draft writes there.
const partOf = ( { id = {}, kind, name } ) => ( id.part || id.block || '' ).replace( /^(wp-block-)?sgs-/, '' ).replace( /__|-/g, ' ' ).trim() || `${ kind }${ name ? ` "${ cut( name, 30 ) }"` : '' }`;
const DRAWN = { '::before': ', the mark drawn in front of it', '::after': ', the mark drawn behind it' };

// The look of a part that stands on the clone alone, as a person checks it: its letters, its ground, its edge.
// How well its letters stand out, said only where they do not (WCAG 2.2, 4.5 to 1). A ground that lets another through is not judged.
const hexOf = ( v ) => {
	const c = parseColour( v ?? '' );
	return 1 === c?.a ? toHex( c ) : null;
};
const readable = ( i ) => {
	const [ ink, ground ] = [ hexOf( i.colour ), hexOf( i.ground ) ];
	const ratio = 'words' === i.kind && ink && ground ? contrast( ink, ground ) : 21;
	return ratio < 4.5 && `HARD TO READ, contrast ${ ratio.toFixed( 2 ) } to 1`;
};
const lookOf = ( i ) => [
	`${ Math.round( i.w ) } x ${ Math.round( i.h ) }`,
	i.size && `letters ${ i.size }${ i.weight ? ` ${ i.weight }` : '' }${ i.colour ? ` ${ i.colour }` : '' }`, i.ground && ! /^(none|transparent|)$/.test( i.ground ) && `ground ${ i.ground }`,
	i.border && ! /^(none|0|)\b/.test( String( i.border ) ) && `edge ${ i.border }`, readable( i ),
].filter( Boolean ).join( ', ' );

export const gaps = () => ( { far: new Map(), room: new Map(), rough: new Map(), look: new Map() } );
// `f`: the answer of viewFaults for the view. What answers the mouse or the keyboard is compared with the page at rest, so it leaves nothing out itself.
export function noteGaps( g, { surface, width }, view, f ) {
	( f.far ?? [] ).forEach( ( s ) => into( g.far, surface, `"${ cut( s.name, 40 ) }" (${ s.what }${ s.to ? ` from "${ cut( s.to, 40 ) }"` : '' })`, width, `${ s.draft } > ${ s.clone }` ) );
	( f.left ?? [] ).filter( ( l ) => l.e.look && l.i && ( l.i.name || l.i.ground || l.i.border ) ).forEach( ( l ) => into( g.look, surface, `${ l.i.kind } "${ cut( l.i.name || partOf( l.i ) ) }"`, width, lookOf( l.i ) ) );
	( f.unmeasured ?? [] ).forEach( ( u ) => into( g.room, surface, `"${ cut( u.name || partOf( u.i ), 40 ) }" at its ${ u.end } (${ u.why })`, width, `height ${ u.heights.join( ' > ' ) }` ) );
	if ( view.base || view.held ) {
		return;
	}
	// A mark both sides have is named as the clone names it; one of the draft's alone as the draft does.
	const met = new Set( ( f.pairs ?? [] ).filter( ( [ d ] ) => d.roughly ).map( ( [ d ] ) => d ) );
	for ( const side of [ 'draft', 'clone' ] ) {
		( view[ side ]?.items ?? [] ).filter( ( i ) => i.roughly && 'all' !== i.cut && ! ( 'draft' === side && met.has( i ) ) ).forEach( ( i ) => into( g.rough, surface, `${ partOf( i ) }${ DRAWN[ i.id?.pseudo ] ?? '' }`, width ) );
	}
}
const SAID = {
	far: [ 'long spaces', 'a long space with other things in it changed and was left out of the list, so a person measures it' ],
	room: [ 'the room in a box', 'the empty room at the foot or the top of a box could not be measured on both sides, so a person sets the two beside each other' ],
	rough: [ 'estimated places', 'the place of a mark is only estimated, so where it stands, its corners and its shadow were not compared' ],
	look: [ 'the look of an agreed part', 'a part the draft does not draw: that it is there is agreed and its look is not, so a person sets it beside the draft\'s own parts' ],
};
export const gapLines = ( g ) => Object.entries( SAID ).flatMap( ( [ kind, [ state, why ] ] ) => [ ...g[ kind ] ].map( ( [ surface, page ] ) => {
	const { widths, text } = placesOf( page );
	return { surface, state, width: null, widths, why: `${ why }: ${ text }` };
} ) );

// How many boxes were given their room by something else (`stretched`), each counted once a page.
export const stretchedSaid = ( stretched ) => `${ new Set( stretched.map( ( s ) => JSON.stringify( [ s.surface, s.name, s.end, s.by ] ) ) ).size } boxes have other room in them only because something beside or in them is taller or shorter, so they are no faults of their own (stretched)`;

// What one agreed entry took out, by page: things with the kinds of difference and the widths.
export function noteAgreed( pages, r ) {
	into( pages, r.surface, `"${ cut( r.name || r.part || r.kind || 'a thing with no words', 40 ) }" (${ r.what })`, r.width );
}
