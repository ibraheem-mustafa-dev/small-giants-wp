// Whether a saved view can be judged at all. A side that read nothing, or far fewer things than the other side or than the same view of the
// last run, was not read in the state its name says (a page still empty, a menu that closed, a page that failed): comparing it would call
// every fault in it cured, or every thing in it missing. Such a view is handed to a person and counts as not read.
//
// Two floors hold for each kind of thing by itself (words, boxes, pictures, icons, fields), since a reader blind to one kind is as blind on both
// sides and no difference shows it: what the page itself counted (after-clone-count.mjs), and what the same view held in the run it is compared with.
import { blindTo, shortBy } from './after-clone-count.mjs';

const LEAST = 0.4;
const APART = 8;
const few = ( n, of ) => 0 === n || ( n < of * LEAST && of - n >= APART );

const countsOf = ( side ) => side?.items?.length ?? 0;
export const sizesOf = ( view ) => [ countsOf( view.draft ), countsOf( view.clone ) ];
const NAMES = { words: 'words', box: 'boxes', picture: 'pictures', icon: 'icons', field: 'fields' };
// How many things of each kind each side held: { all: [ draft, clone ], draft: { words, boxes, … }, clone: { … } }.
export function kindsOf( view ) {
	const by = ( side ) => ( side?.items ?? [] ).reduce( ( m, i ) => ( { ...m, [ NAMES[ i.kind ] ]: ( m[ NAMES[ i.kind ] ] ?? 0 ) + 1 } ), {} );
	return { all: sizesOf( view ), draft: by( view.draft ), clone: by( view.clone ) };
}

// Why this view cannot be judged, or null. `was`: what the same view held in the run it is compared with (`kindsOf`), where that view could be
// judged. The draft is the same page in both runs, so the draft's own count may not fall; the clone's may, for a thing it really lost, where the page's own count vouches for the reading.
export function unfit( view, was = null ) {
	for ( const [ when, v ] of [ [ '', view ], [ ' before it was acted on', view.base ] ] ) {
		if ( ! v ) {
			continue;
		}
		const [ draft, clone ] = sizesOf( v );
		if ( ! draft && ! clone ) {
			return `nothing could be read on either side${ when }`;
		}
		if ( ! draft || ! clone ) {
			return `nothing could be read on the ${ draft ? 'clone' : 'draft' }${ when }, and ${ draft || clone } things on the ${ draft ? 'draft' : 'clone' }`;
		}
		// What stands round a thing that is pointed at is measured on each side by itself: as many more before as after is how the pages are built.
		const [ far, near ] = view.base ? [ sizesOf( view.base ), sizesOf( view ) ] : [];
		const alike = !! far && [ 0, 1 ].some( ( i ) => few( far[ i ], far[ 1 - i ] ) && few( near[ i ], near[ 1 - i ] ) );
		if ( ! alike && ( few( draft, clone ) || few( clone, draft ) ) ) {
			return `the two sides show too different an amount to be the same thing${ when }: ${ draft } things read on the draft, ${ clone } on the clone`;
		}
		const state = apart( { ...v, state: view.state } );
		if ( state ) {
			return `${ state }${ when }`;
		}
	}
	const blind = [ 'draft', 'clone' ].map( ( side ) => [ side, shortBy( view[ side ] ) ] ).filter( ( [ , why ] ) => why );
	if ( blind.length ) {
		return `the reader did not see the whole of it: ${ blind.map( ( [ side, why ] ) => `${ why } on the ${ side }` ).join( '; ' ) }`;
	}
	const now = kindsOf( view );
	const lost = was ? [ 0, 1 ].filter( ( i ) => few( now.all[ i ], was.all[ i ] ) ) : [];
	if ( lost.length ) {
		return `far less was read than last time: ${ lost.map( ( i ) => `${ now.all[ i ] } things on the ${ i ? 'clone' : 'draft' }, ${ was.all[ i ] } then` ).join( '; ' ) }`;
	}
	// Another reader sees another number of boxes on the same page, so only its own earlier count can say that it has gone blind.
	const gone = was?.sameReader ? Object.keys( was.draft ).filter( ( k ) => blindTo( k, now.draft[ k ] ?? 0, was.draft[ k ] ) ) : [];
	return gone.length ? `less was read of the draft, which has not changed, than last time: ${ gone.map( ( k ) => `${ now.draft[ k ] ?? 0 } ${ k }, ${ was.draft[ k ] } then` ).join( '; ' ) }` : null;
}

// What state a side's page is in, as its own words say it: what the basket comes to, how many lines it has, and whether someone is signed in.
const seenWords = ( side ) => ( side?.items ?? [] ).filter( ( i ) => 'words' === i.kind && ! i.hidden && 'all' !== i.cut );
const pence = ( s ) => ( /^\D{0,3}\s?\d[\d,]*(\.\d\d)?$/.test( s ) && /[^\d\s,.]|\.\d\d$/.test( s ) ? Math.round( 100 * Number( s.replace( /[^\d.]/g, '' ) ) ) : null );
// A basket line is told by its quantity control: a plus with a number close on its left. A plus on its own opens a section.
const QUANTITY_GAP = 64;
const quantities = ( side, words ) => {
	const counts = ( side?.items ?? [] ).filter( ( i ) => ! i.hidden && 'all' !== i.cut && /^\d{1,3}$/.test( String( 'field' === i.kind ? i.value ?? i.name : 'words' === i.kind ? i.name : '' ).trim() ) );
	const beside = ( plus, n ) => n.x < plus.x && plus.x - n.x - n.w < QUANTITY_GAP && Math.abs( n.y + ( n.h / 2 ) - plus.y - ( plus.h / 2 ) ) < Math.max( n.h, plus.h ) / 2;
	return words.filter( ( w ) => '+' === w.name && counts.some( ( n ) => beside( w, n ) ) ).length;
};
function stateOf( side ) {
	const words = seenWords( side );
	const amounts = {};
	for ( const w of words ) {
		const [ , label, inline ] = w.name.match( /^(sub-?total|(?:order |basket |estimated )?total)\b[\s:]*(.*)$/i ) ?? [];
		if ( label ) {
			const row = words.filter( ( o ) => o !== w && o.x > w.x && Math.abs( o.y + ( o.h / 2 ) - w.y - ( w.h / 2 ) ) < Math.max( o.h, w.h ) / 2 ).sort( ( a, b ) => a.x - b.x );
			const said = pence( inline ) ?? pence( row.map( ( o ) => o.name ).join( '' ) ) ?? row.map( ( o ) => pence( o.name ) ).find( ( n ) => null !== n );
			null === ( said ?? null ) || ( amounts[ /^sub/i.test( label ) ? 'subtotal' : 'total' ] ??= said );
		}
	}
	const some = ( re ) => words.some( ( w ) => re.test( w.name ) );
	const signedIn = some( /^(sign|log) ?out\b/i ) ? true : some( /^password\b/i ) || some( /^(sign|log) ?in to (see|view)\b/i ) ? false : null;
	const every = ( side?.items ?? [] ).filter( ( i ) => 'words' === i.kind );
	const all = every.map( ( w, n ) => pence( w.name ) ?? pence( `${ w.name }${ every[ n + 1 ]?.name ?? '' }` ) ).filter( ( n ) => null !== n );
	return { amounts, all, lines: quantities( side, words ), signedIn };
}

// Why the two sides are not the same page in the same state, or null: another sum in the basket, a filled basket beside an empty one, or a
// customer signed in on one side only. A sum both sides agree on settles it, so one amount wrong on the clone is still found as a fault.
// A view of one spot (something pointed at, typed in or reached) holds too little to say, so it goes by its page at rest (`restApart`).
const SPOT = /(^|, )(pointing at|typing in|reaching) /;
export function apart( view ) {
	if ( SPOT.test( view.state ) ) {
		return null;
	}
	const [ d, c ] = [ stateOf( view.draft ), stateOf( view.clone ) ];
	if ( null !== d.signedIn && null !== c.signedIn && d.signedIn !== c.signedIn ) {
		return `a customer is signed in on the ${ d.signedIn ? 'draft' : 'clone' } and nobody is on the ${ d.signedIn ? 'clone' : 'draft' }`;
	}
	// A form that was refused beside one that was sent: what each page then shows is not the same step.
	const refused = ( side ) => seenWords( side ).some( ( w ) => /please (choose|select|pick|enter|tick|fill)|is required\b/i.test( w.name ) );
	const asks = ( side ) => ( side?.items ?? [] ).some( ( i ) => 'field' === i.kind && 'all' !== i.cut );
	const held = [ view.draft, view.clone ].map( ( s ) => refused( s ) && asks( s ) );
	if ( 'form sent' === view.state && held[ 0 ] !== held[ 1 ] ) {
		return `the form was refused on the ${ held[ 0 ] ? 'draft' : 'clone' } and went through on the ${ held[ 0 ] ? 'clone' : 'draft' }`;
	}
	// A list with nothing in it beside one that counts what it holds.
	const none = ( side ) => seenWords( side ).some( ( w ) => /^(nothing|no \w+) (saved|here|found|yet)\b|\b(is|are) empty\b/i.test( w.name ) );
	const some1 = ( side ) => seenWords( side ).some( ( w ) => /^[1-9]\d* \p{L}+$/u.test( w.name ) );
	const bare = [ view.draft, view.clone ].map( none );
	if ( bare[ 0 ] !== bare[ 1 ] && some1( bare[ 0 ] ? view.clone : view.draft ) && ! some1( bare[ 0 ] ? view.draft : view.clone ) ) {
		return `the list is empty on the ${ bare[ 0 ] ? 'draft' : 'clone' } and has something in it on the ${ bare[ 0 ] ? 'clone' : 'draft' }`;
	}
	const sum = ( n ) => ( n / 100 ).toFixed( 2 );
	const both = [ 'subtotal', 'total' ].filter( ( k ) => k in d.amounts && k in c.amounts );
	// Two customers' orders come to different sums on pages built alike: their amounts are told apart as each customer's own words.
	if ( /^signed in/.test( view.state ) ) {
		return null;
	}
	if ( both.length ) {
		return both.some( ( k ) => d.amounts[ k ] === c.amounts[ k ] ) ? null : `the baskets are not the same: ${ both.map( ( k ) => `${ k } ${ sum( d.amounts[ k ] ) } on the draft, ${ sum( c.amounts[ k ] ) } on the clone` ).join( '; ' ) }`;
	}
	const [ has, not, side ] = Object.keys( d.amounts ).length ? [ d, c, 'clone' ] : [ c, d, 'draft' ];
	const want = Object.values( has.amounts ).filter( Boolean );
	if ( want.length && ! want.some( ( n ) => not.all.includes( n ) ) && ! ( has.lines && has.lines === not.lines ) ) {
		return `the baskets are not the same: ${ sum( want[ 0 ] ) } in all on the ${ 'clone' === side ? 'draft' : 'clone' }, and no such sum on the ${ side }`;
	}
	return d.lines && c.lines && d.lines !== c.lines ? `the baskets are not the same: ${ d.lines } lines on the draft, ${ c.lines } on the clone` : null;
}

const spotOf = ( v ) => ( /^(pointing at|typing in|reaching) /.test( v.state ) ? `${ v.surface }|${ v.width }` : null );
// The pages whose two sides stand in different states at rest, or that were not read whole: the answer for a view is why, or null. What is pointed at on such a page is not judged either.
export function restApart( index, load ) {
	const spots = new Set( index.map( spotOf ) );
	const said = ( view ) => {
		const blind = [ 'draft', 'clone' ].map( ( side ) => shortBy( view[ side ] ) ).find( Boolean );
		return blind ? `the reader did not see the whole of the page it is on: ${ blind }` : apart( view );
	};
	const why = new Map( index.filter( ( v ) => 'rest' === v.state && spots.has( `${ v.surface }|${ v.width }` ) ).map( ( v ) => [ `${ v.surface }|${ v.width }`, said( load( v ) ) ] ).filter( ( [ , w ] ) => w ) );
	return ( v ) => why.get( spotOf( v ) ) ?? null;
}

// The views one side of which was drawn in a stand-in font, because its own had not come: many words that look alike have another width there, and
// hardly any do at the page's other widths. `rows`: the rows met. A font that is wrong at every width is a difference of the site, so it stays.
export function standInFonts( rows, index ) {
	const wide = new Map();
	for ( const r of rows ) {
		'width of its words' === r.what && wide.set( viewKey( r ), ( wide.get( viewKey( r ) ) ?? 0 ) + 1 );
	}
	return new Set( index.filter( ( v ) => {
		const n = wide.get( viewKey( v ) ) ?? 0;
		const others = index.filter( ( o ) => o.surface === v.surface && 'rest' === o.state && o.width !== v.width ).map( ( o ) => wide.get( viewKey( o ) ) ?? 0 ).sort( ( a, b ) => a - b );
		return n >= 8 && others.length > 1 && others[ Math.floor( others.length / 2 ) ] < n / 4;
	} ).map( viewKey ) );
}

export const viewKey = ( v ) => `${ v.surface }|${ v.width }|${ v.state }`;

// A card, picture or icon as a person would look for it: by its words, or by its size and place where it has none.
const KINDS = { box: 'a box', picture: 'a picture', icon: 'an icon' };
export const thingOf = ( i ) => `${ KINDS[ i.kind ] ?? i.kind } ${ i.name ? `"${ i.name.slice( 0, 60 ) }"` : `with no words, ${ Math.round( i.w ) } x ${ Math.round( i.h ) }, in the ${ i.region }` }`;

// What of a page stayed out of sight on one side or both, so it was compared in no view of it: a row only its arrows move, a
// panel that never opened. A card, picture or icon is named where no words out of sight say it already. `outOfSight` gathers them view by view; `neverSeen` says what is left, a line a page.
export function outOfSight( far, v, f ) {
	const g = far.get( `${ v.surface }|${ v.width }` ) ?? far.set( `${ v.surface }|${ v.width }`, { surface: v.surface, width: v.width, out: new Set(), met: new Set() } ).get( `${ v.surface }|${ v.width }` );
	( f.out ?? [] ).forEach( ( w ) => g.out.add( w ) );
	( f.pairs ?? [] ).filter( ( [ d, c ] ) => 'all' !== d.cut && 'all' !== c.cut ).forEach( ( [ d, c ] ) => ( 'words' === d.kind ? g.met.add( d.name ) : [ d, c ].forEach( ( i ) => g.met.add( thingOf( i ) ) ) ) );
}
export function neverSeen( far ) {
	const pages = new Map();
	for ( const g of far.values() ) {
		const p = pages.get( g.surface ) ?? pages.set( g.surface, { widths: [], things: new Map() } ).get( g.surface );
		p.widths.push( g.width );
		for ( const w of [ ...g.out ].filter( ( x ) => ! g.met.has( x ) ) ) {
			// A thing with no words is one thing at every width, whatever its size there.
			const k = w.replace( / with no words, \d+ x \d+/, '' );
			const t = p.things.get( k ) ?? p.things.set( k, { text: w, widths: [] } ).get( k );
			t.widths.includes( g.width ) || t.widths.push( g.width );
		}
	}
	return [ ...pages ].filter( ( [ , p ] ) => p.things.size ).map( ( [ surface, p ] ) => {
		const things = [ ...p.things.values() ].sort( ( a, b ) => ( a.text < b.text ? -1 : 1 ) );
		const widths = p.widths.filter( ( w ) => things.some( ( t ) => t.widths.includes( w ) ) );
		const said = things.map( ( t ) => `${ t.text.slice( 0, 80 ) }${ t.widths.length < widths.length ? ` (at ${ t.widths.join( ', ' ) })` : '' }` );
		return { surface, state: 'out of sight', widths, texts: things.map( ( t ) => t.text ), why: `${ 1 === things.length ? 'this stays' : 'these stay' } out of sight, in a row or panel no scrolling brings into view, so not compared: ${ said.join( ' / ' ) }` };
	} );
}
