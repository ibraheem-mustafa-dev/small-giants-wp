// What the check did not read, said in full: what was left unpressed and why, what is read at one width only, and the states the walker can
// set in the draft alone, each looked for among the views read on both sides.
import { viewKey } from './after-clone-fit.mjs';

// Names in the order met, each once, with how many there were. None is left off.
export const counted = ( names ) => {
	const n = new Map();
	names.map( ( x ) => x || 'a thing with no words' ).forEach( ( x ) => n.set( x, ( n.get( x ) ?? 0 ) + 1 ) );
	return [ ...n ].map( ( [ x, k ] ) => ( k > 1 ? `${ x } (${ k } of them)` : x ) ).join( '; ' );
};

// Why a control both sides have is never pressed here, or null. A link to another page on both sides is no gap: that page is read as its own.
export const whyNotPressed = ( v, never ) => {
	const { d, c } = v;
	return never.test( d.words ) || never.test( c.words ) ? 'it would order, pay, remove something, sign out or go on to the checkout'
		: d.leaves !== c.leaves ? `it is a link to another page on the ${ d.leaves ? 'draft' : 'clone' } only, so pressing it gives nothing to set side by side`
			: ! d.leaves && d.off !== c.off ? `it cannot be pressed on the ${ d.off ? 'draft' : 'clone' }`
				: ! d.leaves && d.off ? 'it cannot be pressed on either side as the page stands'
					: ! d.field && ! d.leaves ? null : 'SELECT' === d.tag ? 'the list it opens is drawn by the browser and cannot be read' : null;
};

// What no page is read for, whatever the site.
export const LIMITS = [
	{ state: 'pointing', why: 'pointing at things is read at 1440px only: phones and tablets have no mouse, so a look on hover that is wrong at a narrower window is not seen' },
	{ state: 'by keyboard', why: 'the ring round what the keyboard reaches is read at 1440px only, on one thing of each kind' },
	{ state: 'opened lists', why: 'the list a drop-down field opens, a date picker and the browser\'s own error bubbles are drawn by the browser and cannot be read' },
	{ state: 'small differences', why: 'a place, space or size that differs by less than 0.75px is not listed: no eye sees it, and a browser rounds that much by itself' },
	{ state: 'two choices together', why: 'each control is pressed by itself, on the page as it opens: two filters at once, or a search and a filter that leave nothing to show, are not read' },
	{ state: 'other settings of the device', why: 'reduced motion, dark mode, print, a phone on its side and other window heights are not read' },
	{ state: 'other browsers', why: 'the pages are read in Chromium only, not in Safari or Firefox' },
	{ state: 'a space with something in it', why: 'where one side alone draws something between two things, the tool says the space there is wrong only when it changed the other way, or by more than twice what that thing takes up' },
	{ state: 'a box without words under a see-through picture', why: 'the tool does not check a colour under a gradient or a picture that lets it through (a glow, a brand plate, the track of a slider)' },
	{ state: 'a missing label', why: 'the tool does not check it: a label that is not drawn is not said to be missing where the field beside it goes by the same word' },
	{ state: 'movement', why: 'of a movement, how far it slides, grows, turns and fades while the page is scrolled is compared (`movement`): its speed, its path, and what starts by itself after a while (a slide turned by a timer) are not, nor is movement on hover or in a part that lies over the page' },
].map( ( l ) => ( { surface: 'every page', width: null, ...l } ) );

const words = ( side ) => new Set( side.items.filter( ( i ) => ! i.hidden && 'all' !== i.cut ).map( ( i ) => [ i.kind, i.name.toLowerCase(), i.colour ?? '', i.ground ?? '', i.size ?? '' ].join( '|' ) ) );
// The kind of a reason: what is left once the thing it names in front and the particulars behind are taken off.
const kindOf = ( why ) => why.replace( /^"[^"]*"(?: \(\d+ of them\))?: /, '' ).split( /: | \(/ )[ 0 ];

// The other page a press led both sides to, or null: that page is read and compared as its own, so its faults are not this page's as well.
// `reading( view )` gives a view's words on each side.
export function landedOn( v, index, reading ) {
	if ( ! /^after pressing "[^"]*"$/.test( v.state ) ) {
		return null;
	}
	const [ d, c ] = reading( v );
	const at = index.find( ( o ) => {
		if ( 'rest' !== o.state || o.surface === v.surface || o.width !== v.width ) {
			return false;
		}
		const [ x, y ] = reading( o );
		return x.size > 7 && y.size > 7 && shared( d, x ) >= 0.95 && shared( c, y ) >= 0.95;
	} );
	return at ? viewKey( at ) : null;
}
export const showing = ( reading ) => [ ...words( reading ) ];
const shared = ( a, b ) => ( 2 * [ ...a ].filter( ( x ) => b.has( x ) ).length ) / ( a.size + b.size || 1 );

// A state set in the draft alone (`alone`: { surface, width, state, shows }) that a view read on both sides shows: the view's key, or null. The
// view must show nearly all of it, and of what sets the state apart from the page at rest nearly all too, so a state that changes one line
// is not taken for the page at rest.
export function readAs( alone, index, load ) {
	const a = new Set( alone.shows );
	const here = index.filter( ( v ) => v.surface === alone.surface && ! /^(pointing at|typing in|reaching) /.test( v.state ) );
	const rest = here.find( ( v ) => 'rest' === v.state && v.width === alone.width );
	const r = rest ? words( load( rest ).draft ) : new Set();
	const own = [ ...a ].filter( ( x ) => ! r.has( x ) );
	const gone = [ ...r ].filter( ( x ) => ! a.has( x ) );
	const best = here.map( ( v ) => {
		const b = words( load( v ).draft );
		const kept = own.filter( ( x ) => b.has( x ) ).length + gone.filter( ( x ) => ! b.has( x ) ).length;
		return { v, like: shared( a, b ), apart: own.length + gone.length ? kept / ( own.length + gone.length ) : 1 };
	} ).filter( ( x ) => x.like >= 0.9 && x.apart >= 0.8 ).sort( ( x, y ) => ( y.like + y.apart ) - ( x.like + x.apart ) )[ 0 ];
	return best ? viewKey( best.v ) : null;
}

// Whether an entry of the reader's list says that a view, or a whole opening, was not compared, whatever the reason: every entry does that names a
// width, but the ones that only add what was left undone in a view that was.
const BESIDE = /^(not pressed|not opened|past the most|on the pages of a signed-in customer|the panel the header's basket button opens was read once|the shop's own checkout)/;
export const notCompared = ( m ) => !! m.width && ! BESIDE.test( m.why );

// The views the reading was asked for and does not hold: an opening that gave none and says no reason, a view an opening read that the index does
// not name, a view the index names that is not on the disk (`there`: whether its file is), and a page of the reading's own list that was never
// opened (`expected`: whether it should have been; no ruling leaves it out). `got`: read.json.
export function absentViews( got, there = () => true, expected = () => true ) {
	const nameOf = ( o ) => o.state ?? { rest: 'rest', press: 'pressing', point: 'pointing', bag: 'with goods in the basket', member: 'signed in', parts: 'parts of the page' }[ o.kind ] ?? o.kind;
	const keyOf = ( o ) => [ o.surface, o.kind, o.width ].join( '|' );
	const out = ( got.index ?? [] ).filter( ( v ) => ! there( v ) ).map( ( v ) => ( { surface: v.surface, state: v.state, width: v.width } ) );
	const took = new Map();
	( got.times ?? [] ).forEach( ( t ) => ( took.get( keyOf( t ) ) ?? took.set( keyOf( t ), [] ).get( keyOf( t ) ) ).push( t ) );
	const same = ( a, b ) => keyOf( a ) === keyOf( b ) && ( a.state ?? '' ) === ( b.state ?? '' ) && ( a.part ?? 0 ) === ( b.part ?? 0 );
	( got.openings ?? [] ).filter( ( o ) => ! ( took.get( keyOf( o ) ) ?? [] ).some( ( t ) => same( t, o ) ) ).forEach( ( o ) => out.push( { surface: o.surface, state: nameOf( o ), kind: o.kind, width: o.width, whole: true } ) );
	const opened = new Set( ( got.openings ?? [] ).map( ( o ) => o.surface ) );
	( got.openings ? got.surfaces ?? [] : [] ).filter( ( x ) => ! opened.has( x ) && expected( x ) ).forEach( ( surface ) => out.push( { surface, state: 'the whole page', width: null, unopened: true } ) );
	const held = new Map();
	( got.index ?? [] ).forEach( ( v ) => ( held.get( keyOf( v ) ) ?? held.set( keyOf( v ), [] ).get( keyOf( v ) ) ).push( v.state ) );
	for ( const [ key, all ] of took ) {
		const left = [ ...held.get( key ) ?? [] ];
		const asked = all.flatMap( ( t ) => t.read ?? Array( t.views ?? 0 ).fill( null ) );
		const gone = asked.filter( ( s ) => null !== s ).filter( ( s ) => {
			const i = left.indexOf( s );
			i < 0 || left.splice( i, 1 );
			return i < 0;
		} );
		// A reading that kept only how many views an opening gave says how many are gone, not which.
		const unnamed = Math.max( 0, asked.filter( ( s ) => null === s ).length - left.length );
		const [ surface, kind, width ] = key.split( '|' );
		out.push( ...[ ...gone, ...Array.from( { length: unnamed }, ( _, i ) => `${ nameOf( { kind } ) }, view ${ i + 1 } of ${ unnamed } gone` ) ].map( ( state ) => ( { surface, state, width: Number( width ) } ) ) );
	}
	return out;
}

// The list for a person to work through: one row a page and reason, with every state and width it covers.
export function toCheck( missing ) {
	const out = new Map();
	for ( const m of missing ) {
		const kind = kindOf( m.why );
		const row = out.get( kind ) ?? out.set( kind, { why: kind, places: new Map() } ).get( kind );
		const k = `${ m.surface }|${ m.why }`;
		const g = row.places.get( k ) ?? row.places.set( k, { surface: m.surface, states: [], widths: [], say: m.why } ).get( k );
		g.states.includes( m.state ) || g.states.push( m.state );
		for ( const w of m.widths ?? [ m.width ] ) {
			null === ( w ?? null ) || g.widths.includes( w ) || g.widths.push( w );
		}
	}
	return [ ...out.values() ].map( ( { why, places } ) => {
		const list = [ ...places.values() ].map( ( { say, ...g } ) => ( { ...g, widths: g.widths.sort( ( a, b ) => a - b ), ...( say === why ? {} : { say } ) } ) );
		return { why: 1 === places.size ? list[ 0 ].say ?? why : why, places: 1 === places.size ? list.map( ( { say, ...g } ) => g ) : list };
	} );
}
const UNCOUNTED = { surface: 'every page', state: 'every state', width: null, why: 'this reading carries no second count of what the page shows, so a kind of thing the reader is blind to on both sides would not be told: read the pages again' };
// What no reading can say, with a line of its own for a folder read without the page's own count (after-clone-count.mjs).
export const limitsOf = ( counted ) => ( counted ? LIMITS : [ UNCOUNTED, ...LIMITS ] );
const many = ( n, one, more = `${ one }s` ) => `${ n } ${ 1 === n ? one : more }`;
// What the result itself leaves to a person, folded with the rest: the pages whose basket is filled anew at each opening, the register's items
// with no answer, the stages that crashed or never ran, what each agreed ruling took out, and the values that differ where nothing is seen to.
export const leftBy = ( { baskets = [], items = [], stages = null, agreed = [], unseen = [] } ) => [
	...baskets.map( ( surface ) => ( { surface, state: 'the filled basket', width: null, why: 'the basket is filled anew each time a page is opened, so what it holds, and its order number, can differ from one opening and one run to the next' } ) ),
	...items.filter( ( i ) => 'could not be checked' === i.verdict ).map( ( i ) => ( { surface: [ i.surfaces ?? i.surface ?? 'every page' ].flat().join( ', ' ) || 'every page', state: i.id, width: null, why: `an item of the registers that could not be checked: ${ i.why ?? i.note ?? '' }` } ) ),
	...( stages?.rows ?? [] ).filter( ( r ) => 'no such stage' !== r.kind ).map( ( r ) => ( { surface: r.surface, state: r.stage, width: null, why: `a stage of the run that crashed, refused or never ran: ${ r.kind }${ r.why ? `, ${ r.why }` : '' }` } ) ),
	...agreed.flatMap( ( a ) => a.taken.map( ( { surface, widths, text } ) => ( { surface, state: a.id, width: null, widths, why: `taken out as agreed, so nobody looked at it: ${ a.reason }: ${ text }` } ) ) ),
	...( unseen.length ? [ { surface: 'every page', state: 'values nobody sees', width: null, why: `${ many( unseen.length, 'computed value' ) } differ where nothing was seen to, ${ unseen.filter( ( u ) => 'dropped' === u.change ).length } of them dropped (the result's own list, unseen): each is a value of the draft's no rule explains` } ] : [] ),
];
