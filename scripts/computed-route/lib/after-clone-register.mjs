// Says, for every item of the open register and every fault of the approved cause lists that names this site, whether the clone just read
// still shows it. An item is answered only through a tie: what on the page it is about, and which kinds of difference would show it still
// stands. Ties are read from the records (after-clone-ties.mjs), or written once by a person in
// sites/<client>/build/qa/register-ties.json: { "<id>": [ { surface, what, name?, part?, ref?, state?, list?, was? } ] }, where `was` is
// [ [ draft value, clone value when it still stood ] ] as measured, so a difference by other values is handed to a person, `what`, `name` and
// `state` are patterns and `list` is part of the name of the list it is on (one id can stand on two); an item tied by hand is answered from that tie alone, on every later clone. An item with no tie is "could not be
// checked", with what the reading says of the words it quotes, for a person to finish.
import fs from 'node:fs';
import path from 'node:path';
import { measuresOf } from './after-clone-own.mjs';
import { foundTies, mapTies, plain } from './after-clone-ties.mjs';

const readJson = ( file ) => ( fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : null );
const fold = ( s ) => String( s ?? '' ).toLowerCase().replace( /[’‘]/g, '\'' ).replace( /\s+/g, ' ' ).trim();
const bare = plain;

// What a still reading cannot answer, and why.
const NOT_READ = [
	[ /animat\w+|entrance|slides? in|fades? in|draws? itself|draws? (?:for|from)|autoplay|auto-?advance|pauses?\b|\btimed|speed|seconds?\b|marquee (?:speed|stops)|drift|pulse|smooth/, 'it is about movement over time, and every page is read at rest' ],
	[ /real (?:test )?order|order (?:was )?placed|thank(?:s| ?you) page|order received|pay(?:ment)? (?:fails|goes)|e-?mails? (?:is|are|gets|the)|admin|editor\b|wp-admin/, 'it needs an order, a sent email or the editor, which this check never makes or opens' ],
	[ /screen reader|\baria\b|keyboard|\btab order|accessib/, 'it is about what assistive technology is told, which is not read' ],
	[ /\b(?:load\w* (?:time|slow)|performance|kb\b|speed score)/, 'it is about loading, which is not measured' ],
];

const PAGE_WORDS = { cart: 'cart|basket|bag', faq: 'faq|questions', help: 'help|faq', product: 'product', checkout: 'checkout', footer: 'footer|every page|all pages', header: 'header|nav\\w*|menu|every page|all pages', drawer: 'drawer|phone menu|mobile menu|menu', home: 'home(?!\\s*postcode)', shop: 'shop', account: 'account|sign.?in|orders?', signin: 'sign.?in', contact: 'contact|enquiry', blog: 'blog|articles?|news', article: 'articles?|blog', gifts: 'gifts?', lens: 'lens\\w*', quote: 'quote|trade' };
const COMMON = /^(template|form|flow|page|pages|menu|the|and|our|my|to|of|a|an|choice|add|loop|single|archive)$/;
function pagesOf( text, keys ) {
	const hit = keys.filter( ( k ) => k.split( /[-_]/ ).filter( ( t ) => t.length > 2 && ! COMMON.test( t ) ).some( ( t ) => new RegExp( `\\b(?:${ PAGE_WORDS[ t ] ?? t.replace( /s$/, 's?' ) })\\b` ).test( text ) ) );
	return hit;
}
const statesSaid = ( text ) => ( /hover|pointed at|pointing/.test( text ) ? /^pointing/ : /\bfocus|typing in/.test( text ) ? /^typing/ : /empty (?:basket|bag|cart)|(?:basket|bag|cart) (?:is )?empty|nothing in the (?:basket|bag)/.test( text ) ? /empty/ : /signed.?in|order history|my orders|view order/.test( text ) ? /^signed in/
	: /\bstep [2-9]|second step|last step|review step/.test( text ) ? /form step|after pressing/ : /\b(?:open(?:ed|s)?|pressed|clicked|picked|chosen|ticked|selected)\b/.test( text ) ? /after pressing|open|form/ : null );

const quoted = ( raw ) => [ ...String( raw ).matchAll( /(?:^|[\s(,:;])['‘"“]([^'’"”][^"”]*?)['’"”](?=$|[\s).,:;])/g ) ].map( ( m ) => bare( m[ 1 ] ) ).filter( ( w ) => w.length > 2 && w.length < 90 );

// The register items and list faults that name this site. A site is named by the first word of its folder, or by its own map of register ids.
// `root`: the checkout the lists are kept in, which need not be the one that ran the clone.
export function itemsFor( { root, client, build = path.join( root, 'sites', client, 'build' ), surfaces = [] } ) {
	const dir = path.join( root, '.claude' );
	const qa = path.join( root, 'sites', client, 'build', 'qa' );
	const map = readJson( path.join( qa, 'register-map.json' ) );
	const mine = new Set( Object.keys( map?.items ?? {} ) );
	const recorded = mapTies( { map, build } );
	const ties = readJson( path.join( qa, 'register-ties.json' ) ) ?? {};
	const first = client.split( '-' )[ 0 ];
	const names = ( s ) => fold( s ).replace( /'/g, '' ).includes( first );
	const out = [];
	for ( const [ id, r ] of Object.entries( readJson( path.join( dir, 'reports', 'open-register.json' ) ) ?? {} ) ) {
		if ( mine.has( id ) || names( `${ r.page } ${ r.measured29December } ${ r.reported }` ) ) {
			out.push( { id, list: 'register', raw: [ r.words, r.reported, r.note ].filter( Boolean ).join( ' ' ), page: `${ r.page ?? '' } ${ r.surface ?? '' }`, state: r.state ?? '', expected: r.measured29December ?? '' } );
		}
	}
	const causes = path.join( dir, 'causes' );
	for ( const file of fs.existsSync( causes ) ? fs.readdirSync( causes ).filter( ( f ) => f.endsWith( '.json' ) ) : [] ) {
		const record = readJson( path.join( causes, file ) );
		const found = foundTies( { record, surfaces, names } );
		for ( const f of record.faults ?? [] ) {
			const said = fold( f.after?.onPage );
			if ( ! names( `${ f.seen } ${ said } ${ JSON.stringify( f.reach ?? '' ) }` ) ) {
				continue;
			}
			out.push( { id: f.id, list: file.replace( /\.json$/, '' ), raw: `${ f.seen } ${ f.measured?.draft ?? '' } ${ f.measured?.clone ?? '' }`, page: f.seen, state: '', expected: said.split( '|' ).find( names ) ?? '', found: found[ f.id ] ?? null } );
		}
	}
	return out.map( ( { found, ...i } ) => {
		const hand = ( ties[ i.id ] ?? [] ).filter( ( t ) => ! t.list || i.list.includes( t.list ) );
		const tie = hand.length ? hand : ( 'register' === i.list ? recorded[ i.id ] : found );
		return tie?.length ? { ...i, ties: tie, loose: ! hand.length && 'register' !== i.list, by: hand.length ? 'a tie a person wrote' : 'register' === i.list ? 'the draft element its record names' : 'the rows its cause record answered' } : i;
	} );
}

// The things that carry a phrase the item quotes, word for word: the one tie that is no guess.
function tiedTo( item, things ) {
	const phrases = quoted( item.raw );
	const same = ( t, p ) => t.said === p || ( p.length > 14 && t.said.startsWith( p ) ) || ( t.said.length > 14 && p.startsWith( t.said ) );
	const list = things.filter( ( t ) => t.said && phrases.some( ( p ) => same( t, p ) ) );
	return list.length ? { by: `the words "${ list[ 0 ].name.slice( 0, 50 ) }"`, things: list } : null;
}

// The values a text holds: its colours, and its numbers of more than one digit (a lone digit is a count, a list number or a width of a line).
const hex = ( h ) => ( 3 === h.length ? [ ...h ].map( ( x ) => x + x ) : h.match( /../g ) ).map( ( x ) => parseInt( x, 16 ) ).join( ',' );
function valuesOf( text ) {
	const t = String( text ?? '' );
	const colours = [ ...t.matchAll( /rgba?\((\d+), ?(\d+), ?(\d+)/g ) ].map( ( m ) => m.slice( 1, 4 ).join( ',' ) ).concat( [ ...t.matchAll( /#([0-9a-f]{6}|[0-9a-f]{3})\b/gi ) ].map( ( m ) => hex( m[ 1 ].toLowerCase() ) ) );
	const rest = t.replace( /rgba?\([^)]*\)|#[0-9a-f]{3,6}\b/gi, ' ' );
	return { colours, numbers: ( rest.match( /\d+(?:\.\d+)?/g ) ?? [] ).filter( ( n ) => n.length > 1 && ! /^(375|768|1440|1920)$/.test( n ) ).map( Number ) };
}

// Whether a difference still open is the one an item was reported with: the same draft value, and the clone's as far off ('same'), nearer
// ('less'), within a pixel of the draft where it was well out ('gone': what is left has its own row in the list), or neither ('other').
function against( was, d, c ) {
	const num = ( v ) => valuesOf( v ).numbers.concat( ( String( v ).match( /(?<![\d.])\d(?![\d.])/g ) ?? [] ).map( Number ) );
	const alike = ( a, b ) => ( valuesOf( a ).colours.length ? valuesOf( a ).colours.some( ( x ) => valuesOf( b ).colours.includes( x ) ) : num( a ).length ? num( a ).some( ( x ) => num( b ).some( ( y ) => Math.abs( x - y ) <= 1.01 ) ) : bare( a ) === bare( b ) );
	const off = ( x, y ) => Math.min( ...num( x ).flatMap( ( a ) => num( y ).map( ( b ) => Math.abs( a - b ) ) ) );
	// A distance read from another edge than the reported one is still the reported fault when it is out by the same amount.
	const byAsMuch = ( draft, clone ) => undefined !== clone && num( draft ).length && num( clone ).length && num( d ).length && num( c ).length && Math.abs( num( draft )[ 0 ] - num( clone )[ 0 ] ) > 1 && Math.abs( ( num( d )[ 0 ] - num( c )[ 0 ] ) - ( num( draft )[ 0 ] - num( clone )[ 0 ] ) ) <= 1.1;
	if ( was.some( ( [ draft, clone ] ) => byAsMuch( draft, clone ) ) ) {
		return 'same';
	}
	const mine = was.filter( ( [ draft ] ) => alike( draft, d ) );
	if ( ! mine.length ) {
		return 'other';
	}
	if ( off( d, c ) <= 1 && mine.every( ( [ draft, clone ] ) => undefined !== clone && off( draft, clone ) >= 4 ) ) {
		return 'gone';
	}
	return mine.some( ( [ , clone ] ) => undefined === clone ) || mine.some( ( [ draft, clone ] ) => alike( clone, c ) || off( d, c ) >= off( draft, clone ) - 1 ) ? 'same' : 'less';
}

// Words show their own look and place; a size, an edge or a ground is seen on the box, field or picture that has it.
const shows = ( kind, t ) => 'words' !== kind || ! ( t.kinds ? t.kinds.every( ( k ) => /^(height|width|size|border|corners|shadow|space inside)$/.test( k ) ) : /height|width|size|border|corners|shadow/.test( t.what ?? '' ) && ! /line|weight|words|space (above|before)|space$|colour|missing/.test( t.what ) );

// The other names a kind of difference goes by in ties written from the walk or by hand.
const ALSO = { spacing: 'letter spacing', fit: 'fills its frame', pads: 'space inside' };
// Whether a tie asks for a kind of difference.
const asks = ( t, kind ) => [ kind, ALSO[ kind ] ].some( ( k ) => k && ( t.kinds ? t.kinds.includes( k ) : ! t.what || new RegExp( t.what, 'i' ).test( k ) ) );
// Kinds that are read by doing something, not off the thing as it stands: whether that was done is asked of the state.
const BY_DOING = [ 'what pressing it changes', 'what pressing it opens', 'what is shown after it', 'moves when pointed at', 'focus ring', 'scrolls sideways' ];
const SPACES = [ 'space above', 'space before', 'space below' ];

// Adds what one view measured of a thing: by state, the kinds that were measured, and by state and kind the first values that were not alike.
export function note( t, state, { alike, apart } ) {
	const kinds = t.measured.get( state ) ?? t.measured.set( state, new Set() ).get( state );
	alike.forEach( ( k ) => kinds.add( k ) );
	for ( const [ k, [ d, c, width ] ] of Object.entries( apart ) ) {
		kinds.add( k );
		t.off.has( `${ state }|${ k }` ) || t.off.set( `${ state }|${ k }`, { state, kind: k, width, d, c } );
	}
}
// What the things a tie met measure, in the states it speaks of: { kinds, off }, the kinds it asks for that were measured on one of them, and
// what of those is not alike. A thing whose height, ground or space still differs is not cured, even where the difference is put down to something else.
function measuredOn( t, met ) {
	const here = ( state ) => ! t.state || new RegExp( t.state, 'i' ).test( state );
	const kinds = new Set( met.flatMap( ( x ) => [ ...x.measured ].filter( ( [ state ] ) => here( state ) ).flatMap( ( [ , all ] ) => [ ...all ].filter( ( k ) => asks( t, k ) ) ) ) );
	const off = met.flatMap( ( x ) => [ ...x.off.values() ].filter( ( o ) => here( o.state ) && asks( t, o.kind ) ).map( ( o ) => `${ o.kind } of "${ x.name.slice( 0, 30 ) }" at ${ o.width }, ${ o.state }: draft ${ o.d }, clone ${ o.c }` ) );
	return { kinds, off };
}
// Why nothing can be said of what a tie asks for, or null: none of it, or no space where it asks for one, was measured on what it met.
function unmeasured( t, kinds ) {
	const wants = SPACES.some( ( k ) => asks( t, k ) );
	const what = t.what ?? t.kinds.join( ', ' );
	return BY_DOING.some( ( k ) => asks( t, k ) ) ? null : ! kinds.size ? `the thing was met, but what the item is about (${ what }) was not measured on it` : wants && ! SPACES.some( ( k ) => kinds.has( k ) ) ? 'the thing was met, but the space round it was not measured: it moves by itself, or lies where nobody sees it' : null;
}

// The first view an item was recorded in that has no answer, or null. An item is recorded in every state its tie names; without one, in the page
// at rest, and at a width whose resting page does not show the thing, in whatever opening does. A view that shows the thing with the very kind of
// difference it asks for counts in any state. `unanswered`: the views not read or not compared, { surface, state, width, why, holds, rows }:
// what stood in each on either side and what differed there, or null where nothing was read.
const RESTING = /^(rest|form\b.*|signed in)$/;
function unansweredIn( t, met, holds, unanswered ) {
	const like = ( s ) => ! t.state || new RegExp( t.state, 'i' ).test( s );
	const lost = new Set( unanswered.map( ( u ) => `${ u.surface }|${ u.state }|${ u.width }` ) );
	const shown = new Set( holds.flatMap( ( x ) => [ ...( x.at ?? [] ) ].filter( ( at ) => ! lost.has( `${ x.surface }|${ at }` ) && RESTING.test( at.split( '|' )[ 0 ] ) ).map( ( at ) => `${ x.surface }|${ at.split( '|' ).at( -1 ) }` ) ) );
	return unanswered.find( ( u ) => {
		if ( t.surface && u.surface !== t.surface || ! like( u.state ) ) {
			return false;
		}
		if ( ! u.holds ) {
			return !! t.state || RESTING.test( u.state );
		}
		const there = u.holds.some( ( x ) => met( t, x ) );
		return there && ( !! t.state || RESTING.test( u.state ) || ! shown.has( `${ u.surface }|${ u.width }` ) || u.rows.some( ( r ) => asks( t, r.what ) && met( t, r ) ) );
	} ) ?? null;
}

// `things`: every pair read, { surface, name, kind, ref, block, part, seen: [ { width, state, d: facts, c: facts } ],
// measured, off (`note`), at: "state|width" of every view that showed it }. `dropped`: the differences a ruling took out of the list.
// `states`: surface to its read states. `unanswered`: see `unansweredIn`.
function byTie( item, { things, faults, states, dropped = [], unanswered = [] } ) {
	const like = ( pattern, v ) => ! pattern || new RegExp( pattern, 'i' ).test( v ?? '' );
	const says = ( name, words ) => {
		const n = bare( name );
		return n === words || ( words.length > 14 && n.startsWith( words.slice( 0, 60 ) ) ) || ( n.length > 14 && words.startsWith( n.slice( 0, 60 ) ) );
	};
	const met = ( t, p ) => ( ! t.surface || ! states[ t.surface ] || p.surface === t.surface ) && like( t.name, p.name ) && ( ! t.words || says( p.name, t.words ) ) && ( ! t.part || String( p.part ).includes( t.part ) ) && ( ! t.ref || t.ref === String( p.ref ).replace( /^cr-ref-/, '' ) );
	const base = { id: item.id, list: item.list, tiedBy: item.by };
	const parts = item.ties.map( ( t ) => {
		const here = states[ t.surface ] ?? Object.values( states ).flat();
		const read = here.some( ( s ) => like( t.state, s ) && ( ! t.words || ! /^pointing/.test( s ) || '^pointing' !== t.state || says( s.slice( 13, -1 ), t.words ) ) );
		// What a press does is answered by a press: the control being on both pages says nothing of it.
		const pressed = ! /^what pressing[^|]*$/.test( t.what ?? '' ) || here.some( ( s ) => [ ...s.matchAll( /after pressing "([^"]*)"/g ) ].some( ( m ) => like( t.name, m[ 1 ] ) ) );
		const kind = ( f ) => asks( t, f.what );
		const at = ( f ) => f.places.filter( ( p ) => met( t, { part: f.part, ...p, name: p.name || f.name } ) && ( ! t.state || p.states.some( ( s ) => like( t.state, s ) ) ) );
		const judged = faults.filter( kind ).map( ( f ) => ( { f, how: at( f ).map( ( p ) => ( t.was?.length && ! /^(missing on|not in)/.test( f.what ) ? against( t.was, p.draft, p.clone ) : 'same' ) ) } ) ).filter( ( x ) => x.how.length );
		const gone = judged.filter( ( x ) => x.how.every( ( h ) => 'gone' === h ) ).map( ( x ) => x.f );
		const open = judged.filter( ( x ) => ! gone.includes( x.f ) );
		const how = open.flatMap( ( x ) => x.how );
		const holds = things.filter( ( x ) => met( t, x ) && ( ! t.state || [ ...( x.states ?? [] ) ].some( ( s ) => like( t.state, s ) ) ) );
		const showing = holds.filter( ( x ) => shows( x.kind, t ) );
		// Reported with a colour the draft has: what was met must have that colour in the draft, or it is another thing of the same name.
		const reported = ( t.was ?? [] ).flatMap( ( [ d ] ) => valuesOf( d ).colours );
		const stranger = reported.length > 0 && showing.length > 0 && ! showing.some( ( x ) => x.seen.some( ( s ) => reported.some( ( v ) => valuesOf( Object.values( s.d ).join( ' ' ) ).colours.includes( v ) ) ) );
		return { t, read, pressed, holds, open: open.map( ( x ) => x.f ), how: how.includes( 'same' ) ? 'same' : how.includes( 'less' ) ? 'less' : how.length ? 'other' : null, seen: holds.length > 0, exact: showing.length > 0, stranger, at, gone };
	} );
	const values = [ ...new Set( parts.flatMap( ( p ) => p.open ) ) ].slice( 0, 6 ).map( ( f ) => `${ f.what } of "${ f.name.slice( 0, 30 ) }": draft ${ f.draft || 'none' }, clone ${ f.clone || 'none' }` );
	const wrong = parts.filter( ( p ) => 'same' === p.how || 'less' === p.how );
	const blind = parts.find( ( p ) => ! p.how && ( ! p.read || ! p.seen || ! p.pressed ) );
	if ( wrong.length && item.loose ) {
		return { ...base, verdict: 'could not be checked', why: 'things its cause record answered for still differ, which may be this fault or another: a person should look', values };
	}
	// A tie that names no thing, or meets several with no value to tell them apart, says where to look and not what is wrong.
	const vague = ( { t, open } ) => ! ( t.name || t.words || t.part || t.ref ) || ( ! t.was?.length && new Set( open.map( ( f ) => `${ f.name }|${ f.part }` ) ).size > 2 );
	if ( wrong.length && wrong.every( vague ) ) {
		return { ...base, verdict: 'could not be checked', why: 'things still differ in the place it is about, which may be this item or another: a person should look', values };
	}
	if ( wrong.length ) {
		return { ...base, verdict: wrong.some( ( p ) => 'less' === p.how ) || parts.some( ( p ) => ! p.how && p !== blind ) ? 'partly' : 'not cured', values };
	}
	if ( parts.some( ( p ) => 'other' === p.how ) ) {
		return { ...base, verdict: 'could not be checked', why: 'the thing it names differs, but not by the values it was reported with: a person should look', values };
	}
	if ( ! blind ) {
		// "Cured" is said only of the thing, the page and the kind of difference the item names.
		const loose = parts.find( ( { t } ) => ! t.surface || ! ( t.name || t.words || t.part || t.ref ) || ! ( t.kinds?.length || t.what ) );
		const other = parts.find( ( p ) => ! p.exact );
		const why = loose ? 'what ties it to the page names no single thing, page and kind of difference, so no difference there proves nothing' : other ? `only words were met where it is about the box they stand in ("${ other.t.name ?? other.t.words ?? other.t.part ?? other.t.ref }")` : null;
		if ( why ) {
			return { ...base, verdict: 'could not be checked', why };
		}
		// An item that speaks of a state is answered in that state only: the thing at rest says nothing of it.
		const spokenIn = statesSaid( fold( `${ item.raw } ${ item.state }` ) );
		if ( spokenIn && ! parts.some( ( p ) => p.t.state || p.holds.some( ( x ) => [ ...( x.states ?? [] ) ].some( ( s ) => spokenIn.test( s ) ) ) ) ) {
			return { ...base, verdict: 'could not be checked', why: 'its words speak of a state in which the thing was not met: it was read only in others' };
		}
		const strange = parts.find( ( p ) => p.stranger );
		if ( strange ) {
			return { ...base, verdict: 'could not be checked', why: `nothing met by "${ strange.t.name ?? strange.t.words ?? strange.t.part ?? strange.t.ref }" has the draft's value it was reported with (${ strange.t.was.map( ( w ) => w[ 0 ] ).join( ', ' ) }), so it is another thing` };
		}
		// Both sides must have been measured in the very thing it asks about, and a difference a ruling took out is not one that is gone.
		const ruled = parts.flatMap( ( { t } ) => dropped.filter( ( r ) => asks( t, r.what ) && met( t, r ) && like( t.state, r.state ) ) );
		if ( ruled.length ) {
			return { ...base, verdict: 'could not be checked', why: `a difference of that kind on it was left out of the list by a ruling (${ [ ...new Set( ruled.map( ( r ) => r.by ) ) ].join( ', ' ) }), so nothing says it is gone`, values: ruled.slice( 0, 6 ).map( ( r ) => `${ r.what } of "${ r.name.slice( 0, 30 ) }" at ${ r.width }: draft ${ r.draft || 'none' }, clone ${ r.clone || 'none' }` ) };
		}
		const read = parts.map( ( { t, holds } ) => ( { t, ...measuredOn( t, holds ) } ) );
		const not = read.map( ( { t, kinds } ) => unmeasured( t, kinds ) ).find( Boolean );
		if ( not ) {
			return { ...base, verdict: 'could not be checked', why: not };
		}
		const off = read.flatMap( ( x ) => x.off );
		if ( off.length ) {
			return { ...base, verdict: 'could not be checked', why: 'no fault of that kind is listed on the thing, but it does not measure the same: a person should look', values: off.slice( 0, 6 ) };
		}
		const still = [ ...new Set( parts.flatMap( ( p ) => faults.filter( ( f ) => ! p.gone.includes( f ) && p.at( f ).length ) ) ) ];
		if ( still.length ) {
			return { ...base, verdict: 'could not be checked', why: 'what it was tied to is gone, but the same thing still differs in another way: a person should look', values: still.slice( 0, 6 ).map( ( f ) => `${ f.what } of "${ f.name.slice( 0, 30 ) }": draft ${ f.draft || 'none' }, clone ${ f.clone || 'none' }` ) };
		}
		const lost = parts.map( ( { t, holds } ) => unansweredIn( t, met, holds, unanswered ) ).find( Boolean );
		if ( lost ) {
			return { ...base, verdict: 'could not be checked', why: `no difference was found where it was compared, but a view it was recorded in has no answer: ${ lost.surface } at ${ lost.width }, ${ lost.state } (${ String( lost.why ).slice( 0, 160 ) })` };
		}
	}
	return blind ? { ...base, verdict: 'could not be checked', why: `${ blind.t.surface ?? 'every page' }: ${ blind.read && blind.seen && ! blind.pressed ? 'the control it is about was seen but not pressed' : blind.read ? 'the thing it is about was not met on both sides' : `the state "${ blind.t.state ?? 'rest' }" was not read for it` }` }
		: { ...base, verdict: 'cured', values: [ ...new Set( parts.map( ( p ) => `${ p.t.surface ?? 'every page' }: no difference in ${ p.t.what ?? p.t.kinds.join( ', ' ) } on "${ p.t.name ?? p.t.words ?? p.t.part ?? p.t.ref }"` ) ) ].slice( 0, 6 ) };
}

export function judgeItems( items, { things, faults, states, surfaces, dropped = [], unanswered = [] } ) {
	things.forEach( ( t ) => ( t.said = bare( t.name ) ) );
	const lost = faults.filter( ( f ) => /^(missing on|not in)/.test( f.what ) ).flatMap( ( f ) => f.places.map( ( p ) => ( { surface: p.surface, name: p.name || f.name, said: bare( p.name || f.name ) } ) ) );
	return items.map( ( item ) => {
		if ( item.ties ) {
			return byTie( item, { things, faults, states, dropped, unanswered } );
		}
		const text = fold( `${ item.raw } ${ item.state }` );
		const cannot = ( why, more = {} ) => ( { id: item.id, list: item.list, verdict: 'could not be checked', why, ...more } );
		const still = NOT_READ.find( ( [ re ] ) => re.test( text ) );
		if ( still ) {
			return cannot( still[ 1 ] );
		}
		const pages = pagesOf( fold( item.page ), surfaces );
		const on = pages.length ? pages : pagesOf( text, surfaces );
		if ( ! on.length ) {
			return cannot( 'it names no page this check reads' );
		}
		const said = statesSaid( text );
		const read = said ? on.filter( ( s ) => ( states[ s ] ?? [] ).some( ( x ) => said.test( x ) ) ) : on;
		if ( ! read.length ) {
			return cannot( `the state it describes was not reached on ${ on.join( ', ' ) }` );
		}
		const quotes = tiedTo( item, [ ...things, ...lost ].filter( ( t ) => read.includes( t.surface ) ) );
		if ( ! quotes ) {
			return cannot( 'nothing on record says which element it means' );
		}
		const names = new Set( quotes.things.map( ( t ) => t.name ) );
		const open = faults.filter( ( f ) => f.places.some( ( p ) => read.includes( p.surface ) && names.has( p.name || f.name ) ) );
		return cannot( `nothing on record says which element it means; ${ quotes.by }, which it quotes, ${ open.length ? 'still differ' : 'do not differ' } on ${ read.slice( 0, 4 ).join( ', ' ) }`, { values: open.slice( 0, 4 ).map( ( f ) => `${ f.what } of "${ f.name.slice( 0, 30 ) }": draft ${ f.draft || 'none' }, clone ${ f.clone || 'none' }` ) } );
	} );
}

const FACTS = { size: 'size', weight: 'weight', colour: 'colour', ground: 'ground', border: 'border', corners: 'corners', pads: 'space inside', shadow: 'shadow', hint: 'hint' };
const near = ( i ) => ( { width: Math.round( i.w ), height: Math.round( i.h ), ...Object.fromEntries( Object.entries( FACTS ).filter( ( [ k ] ) => i[ k ] ).map( ( [ k, v ] ) => [ v, i[ k ] ] ) ) } );
// What stood in a view that was not compared, for `unansweredIn`: the things on either side, and what differed on them.
export const leftOpen = ( { surface, state, width }, why, view, rows ) => {
	const thing = ( i ) => ( { surface, name: i.name ?? '', ref: i.id?.ref ?? '', part: i.id?.part ?? '' } );
	return { surface, state, width, why, holds: view ? [ ...( view.draft?.items ?? [] ), ...( view.clone?.items ?? [] ) ].map( thing ) : null, rows: ( rows ?? [] ).map( ( r ) => ( { ...r, surface } ) ) };
};

// Adds one view's pairs to the things a register item can be tied to. `spaced`: the spaces round each, as ownFaults measured them.
export function gather( things, view, pairs, spaced = new Map() ) {
	for ( const [ d, c ] of pairs ) {
		const name = d.name || c.name || '';
		if ( ! name && ! c.id?.part ) {
			continue;
		}
		const key = [ view.surface, d.kind, name, c.id?.ref, c.id?.part ].join( '|' );
		const t = things.get( key ) ?? things.set( key, { surface: view.surface, name, kind: d.kind, ref: c.id?.ref ?? '', block: c.id?.block ?? '', part: c.id?.part ?? '', states: new Set(), at: new Set(), seen: [], measured: new Map(), off: new Map() } ).get( key );
		t.states.add( view.state );
		t.at.add( `${ view.state }|${ view.width }` );
		const { alike, apart } = measuresOf( [ d, c ], spaced.get( d ) );
		note( t, view.state, { alike, apart: Object.fromEntries( Object.entries( apart ).map( ( [ k, v ] ) => [ k, [ ...v, view.width ] ] ) ) } );
		t.seen.length < 6 && ! t.seen.some( ( s ) => s.width === view.width ) && t.seen.push( { width: view.width, state: view.state, d: near( d ), c: near( c ) } );
	}
}

// A check that did not work answers for no item: what it happened to read is no ground for "cured".
export const unanswered = ( items, broken ) => ( broken ? items.map( ( { values, ...i } ) => ( 'cured' === i.verdict ? { ...i, verdict: 'could not be checked', why: `the check did not work: ${ broken }` } : { ...i, ...( values ? { values } : {} ) } ) ) : items );
