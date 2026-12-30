// Whether both sides show the same thing after a press. A press that leads the two to other pages, or that leaves other things on show, makes
// every row that follows a consequence of that one: the view then counts as not compared, and only the looks of what both show are told.
const PRESSED = /after pressing|searching for/;
const wordsOf = ( side ) => ( side?.items ?? [] ).filter( ( i ) => 'words' === i.kind && ! i.hidden && 'all' !== i.cut );
const plain = ( name ) => name.toLowerCase().replace( /[\d£$€.,\s]+/g, '' );
const setOf = ( side ) => new Map( wordsOf( side ).map( ( i ) => [ plain( i.name ), i.name ] ).filter( ( [ k ] ) => k.length > 2 ) );
const titleOf = ( side ) => wordsOf( side ).filter( ( i ) => plain( i.name ).length > 3 ).reduce( ( m, i ) => ( parseFloat( i.size ) > parseFloat( m?.size ?? 0 ) ? i : m ), null )?.name ?? '';

// How alike the words of the two sides are: 1 is the same words, 0 none in common.
export function alike( view ) {
	const [ d, c ] = [ setOf( view.draft ), setOf( view.clone ) ];
	const most = Math.max( d.size, c.size );
	return most ? [ ...d.keys() ].filter( ( k ) => c.has( k ) ).length / most : 1;
}
// Under this many words no two pages can be told apart; and this many of them must differ.
const LEAST = 6;
const APART = 5;
// The state a pressed view started from: the page at rest, or the signed-in page.
export const startOf = ( v ) => ( PRESSED.test( v.state ) ? `${ v.surface }|${ v.width }|${ /^signed in/.test( v.state ) ? 'signed in' : 'rest' }` : null );

// Null where the view can be compared; else { why } for two pages that are not the same one, or { why, row } for the same page showing other
// things. `start`: how alike the two were before the press (`{ alike, title }`), or null where that was not read.
export function ledApart( view, start ) {
	if ( ! PRESSED.test( view.state ) || view.base ) {
		return null;
	}
	const [ d, c ] = [ setOf( view.draft ), setOf( view.clone ) ];
	const now = alike( view );
	const was = start?.alike ?? 1;
	if ( Math.min( d.size, c.size ) < LEAST || now >= was * 0.88 || Math.max( d.size, c.size ) * ( 1 - now ) < APART ) {
		return null;
	}
	const [ x, y ] = [ titleOf( view.draft ), titleOf( view.clone ) ];
	if ( ( now < was * 0.6 && plain( x ) !== plain( y ) ) || ( false !== start?.title && plain( x ) !== plain( y ) ) ) {
		return { why: `the press led to another page or part on each side: "${ x.slice( 0, 60 ) }" on the draft, "${ y.slice( 0, 60 ) }" on the clone` };
	}
	const only = ( a, b ) => [ ...a ].filter( ( [ k ] ) => ! b.has( k ) ).map( ( [ , w ] ) => w.slice( 0, 40 ) );
	const said = ( list, n ) => ( list.length ? `${ n } texts, only here: ${ list.slice( 0, 4 ).join( ' / ' ) }${ list.length > 4 ? ` (${ list.length })` : '' }` : `${ n } texts, none only here` );
	const name = /"([^"]*)"[^"]*$/.exec( view.state )?.[ 1 ] ?? view.state;
	return { why: `NOT COMPARED: too much of what is shown after the press differs (${ said( only( d, c ), d.size ) } on the draft; ${ said( only( c, d ), c.size ) } on the clone); only the looks of what both show were`, row: { kind: 'control', region: 'page', name: name.slice( 0, 90 ), what: 'what is shown after it', draft: said( only( d, c ), d.size ), clone: said( only( c, d ), c.size ), at: 0, ref: '', block: '', part: '' } };
}
export const startIn = ( view ) => ( { alike: alike( view ), title: plain( titleOf( view.draft ) ) === plain( titleOf( view.clone ) ) } );
// The answers of `startIn` for every page read at rest or signed in: `startOf` names the one a pressed view started from.
export const startsOf = ( index, load ) => new Map( index.filter( ( v ) => /^(rest|signed in)$/.test( v.state ) ).map( ( v ) => [ `${ v.surface }|${ v.width }|${ v.state }`, startIn( load( v ) ) ] ) );

// How a thing itself looks, whatever stands around it: the kinds of difference still told in a view whose two sides show too much else. A thing
// with neither words nor a part of its own is known only by its neighbours, so nothing is said of it there.
const LOOKS = new Set( [ 'border', 'caps', 'colour', 'corners', 'drawing', 'font', 'ground', 'line height', 'opacity', 'picture', 'shadow', 'size', 'spacing', 'weight' ] );
export const isLook = ( row ) => LOOKS.has( row.what ) && !! ( row.name || row.part );
