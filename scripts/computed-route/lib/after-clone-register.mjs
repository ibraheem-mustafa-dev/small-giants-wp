// Says, for every item of the open register and every fault of the approved cause lists that names this site, whether the clone just read
// still shows it. An item is answered only from a thing it can be tied to: words it quotes, found on a page it names,
// in a state that was read. Anything else is "could not be checked", with the reason. A verdict carries what it was tied by and the values.
// A person can say once which thing an item means, in sites/<client>/build/qa/register-ties.json: { "<id>": [ { surface, what, name?, part?,
// ref?, state? } ] } (`what`, `name` and `state` are patterns). Such an item is answered from that thing alone, on every later clone.
import fs from 'node:fs';
import path from 'node:path';

const readJson = ( file ) => ( fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : null );
const fold = ( s ) => String( s ?? '' ).toLowerCase().replace( /[’‘]/g, '\'' ).replace( /\s+/g, ' ' ).trim();
const bare = ( s ) => fold( s ).replace( /[^a-z0-9£%]+/g, ' ' ).trim();

// What an item's words say is wrong, and the kinds of row that would show it still is.
const SAYS = [
	[ /missing|not there|absent|lacks|no \w+ (?:is|shown)|does not (?:show|print|draw)|prints? no|shows? no|is not (?:shown|drawn)|gone\b|empty\b/, /^missing on/ ],
	[ /the draft (?:does not|doesn't) have|not in the draft|extra|adds?\b|added|leftover|twice|repeated/, /^not in the draft/ ],
	[ /\b(?:words?|text (?:is|says|reads)|reads?|says?|wording|label says|copy)\b/, /^(words|hinted|hint|value)/ ],
	[ /colou?r|\b(?:red|pink|yellow|blue|green|grey|gray|gold|brown|white|black|cream|orange|purple|dark|light|pale|faint|contrast|solid)\b|rgb|#[0-9a-f]{3,6}\b|background|gradient|\bfill/, /^(colour|ground|picture|border|opacity|filter)/ ],
	[ /\bbold|weight|\bfont|serif|typeface|italic|capital|upper ?case|letter/, /^(font|weight|size|slant|caps|spacing|width of its words)/ ],
	[ /border|outline|\bring\b|\bline\b|divider|underlin/, /^(border|line|shadow|space|not in|missing)/ ], [ /shadow|glow|lift/, /^(shadow|moves)/ ], [ /corner|round|radius|\bpill|circle|oval|square/, /^(corners|height|width)/ ],
	[ /\b(?:gaps?|spac\w+|margin|padding|higher|lower|closer?|apart|push\w*|touch\w*|align\w*|centred|left|right|under|above|below|beside|order|position|room)\b/, /^(space|height|width|columns|line height|lines)/ ],
	[ /\b(?:size\w*|big\w*|small\w*|wid\w+|narrow\w*|tall\w*|short\w*|high|height|larger?|thin\w*|thick\w*|stretch\w*|squash\w*|overflow\w*|cut off|cropp\w*|\d+(?:\.\d+)?px)\b/, /^(height|width|size|lines|line height|columns|fit|space|covered)/ ],
	[ /icon|arrow|chevron|sparkle|star|tick|photo|picture|image|logo|drawing|\bmark/, /^(drawing|picture|turn|fit|size|height|width|missing|not in)/ ], [ /column|per row|side by side|stack|wrap|in a row|rows? of/, /^(columns|lines|width|space|height)/ ],
	[ /press|click|open|clos|drop ?down|popup|dialog|error|notice/, /^(what pressing|missing|not in)/ ], [ /cursor|pointer|mouse/, /^mouse shape/ ],
];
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
export function itemsFor( { root, client } ) {
	const dir = path.join( root, '.claude' );
	const qa = path.join( root, 'sites', client, 'build', 'qa' );
	const mine = new Set( Object.keys( readJson( path.join( qa, 'register-map.json' ) )?.items ?? {} ) );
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
		for ( const f of readJson( path.join( causes, file ) ).faults ?? [] ) {
			const said = fold( f.after?.onPage );
			if ( ! names( `${ f.seen } ${ said } ${ JSON.stringify( f.reach ?? '' ) }` ) ) {
				continue;
			}
			out.push( { id: f.id, list: file.replace( /\.json$/, '' ), raw: `${ f.seen } ${ f.measured?.draft ?? '' } ${ f.measured?.clone ?? '' }`, page: f.seen, state: '', expected: said.split( '|' ).find( names ) ?? '' } );
		}
	}
	return out.map( ( i ) => ( ties[ i.id ] && ( ! ties[ i.id ][ 0 ]?.list || i.list.includes( ties[ i.id ][ 0 ].list ) ) ? { ...i, ties: ties[ i.id ] } : i ) );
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
const holdsValue = ( all, v ) => {
	const own = valuesOf( v );
	return own.colours.some( ( c ) => all.colours.includes( c ) ) || own.numbers.some( ( n ) => all.numbers.some( ( x ) => Math.abs( x - n ) <= 0.6 ) );
};

// `things`: every pair read, { surface, name, kind, ref, block, part, seen: [ { width, state, d: facts, c: facts } ] }. `states`: surface to its read states.
function byTie( item, { things, faults, states } ) {
	const like = ( pattern, v ) => ! pattern || new RegExp( pattern, 'i' ).test( v ?? '' );
	const met = ( t, p ) => t.surface === p.surface && like( t.name, p.name ) && ( ! t.part || String( p.part ).includes( t.part ) ) && ( ! t.ref || t.ref === String( p.ref ).replace( /^cr-ref-/, '' ) );
	const base = { id: item.id, list: item.list, tiedBy: 'the tie a person wrote for it' };
	const parts = item.ties.map( ( t ) => {
		const read = ( states[ t.surface ] ?? [] ).some( ( s ) => like( t.state, s ) );
		const open = faults.filter( ( f ) => like( t.what, f.what ) && f.places.some( ( p ) => met( t, { part: f.part, ...p, name: p.name || f.name } ) && ( ! t.state || p.states.some( ( s ) => like( t.state, s ) ) ) ) );
		return { t, read, open, seen: things.some( ( x ) => met( t, x ) ) };
	} );
	const values = parts.flatMap( ( p ) => p.open ).slice( 0, 6 ).map( ( f ) => `${ f.what } of "${ f.name.slice( 0, 30 ) }": draft ${ f.draft || 'none' }, clone ${ f.clone || 'none' }` );
	const wrong = parts.filter( ( p ) => p.open.length ).length;
	if ( wrong ) {
		return { ...base, verdict: wrong === parts.length ? 'not cured' : 'partly', values };
	}
	const blind = parts.find( ( p ) => ! p.read || ! p.seen );
	return blind ? { ...base, verdict: 'could not be checked', why: `${ blind.t.surface }: ${ blind.read ? 'the thing it is tied to was not met on both sides' : `the state "${ blind.t.state ?? 'rest' }" was not read` }` } : { ...base, verdict: 'cured', values: parts.map( ( p ) => `${ p.t.surface }: nothing like "${ p.t.what }" differs on "${ p.t.name ?? p.t.part ?? p.t.ref }"` ) };
}

export function judgeItems( items, { things, faults, agreed = [], states, surfaces } ) {
	things.forEach( ( t ) => ( t.said = bare( t.name ) ) );
	const lost = faults.filter( ( f ) => /^(missing on|not in)/.test( f.what ) ).flatMap( ( f ) => f.places.map( ( p ) => ( { surface: p.surface, name: p.name || f.name, ref: p.ref, part: f.part, seen: [], fault: f, said: bare( p.name || f.name ) } ) ) );
	return items.map( ( item ) => {
		if ( item.ties ) {
			return byTie( item, { things, faults, states } );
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
		const tie = tiedTo( item, [ ...things, ...lost ].filter( ( t ) => read.includes( t.surface ) ) );
		if ( ! tie ) {
			return cannot( 'it quotes no words that stand on those pages, so nothing says which element it means' );
		}
		const kinds = SAYS.filter( ( [ re ] ) => re.test( text ) ).map( ( [ , k ] ) => k );
		const told = valuesOf( item.raw );
		const about = ( f ) => tie.things.some( ( t ) => t.fault === f || f.places.some( ( p ) => p.surface === t.surface && ( p.name || f.name ) === t.name ) );
		const open = faults.filter( ( f ) => about( f ) && ( ! said || f.places.some( ( p ) => p.states.some( ( s ) => said.test( s ) ) ) ) && kinds.some( ( k ) => k.test( f.what ) ) );
		const values = open.slice( 0, 4 ).map( ( f ) => `${ f.what } of "${ f.name.slice( 0, 30 ) }": draft ${ f.draft || 'none' }, clone ${ f.clone || 'none' } (${ [ ...new Set( f.places.map( ( p ) => p.width ) ) ].join( '/' ) })` );
		const base = { id: item.id, list: item.list, tiedBy: tie.by, page: read.join( ', ' ) };
		const gone = ( f ) => /^(missing|not in)/.test( f.what );
		const same = open.filter( ( f ) => ( gone( f ) ? tie.things.some( ( t ) => t.fault === f ) : holdsValue( told, f.draft ) && holdsValue( told, f.clone ) ) );
		if ( same.length ) {
			return { ...base, verdict: 'not cured', values };
		}
		if ( open.some( ( f ) => ! gone( f ) && holdsValue( told, f.draft ) ) ) {
			return { ...base, verdict: 'partly', values };
		}
		if ( open.length ) {
			return cannot( 'the thing it names still differs there, but not by a value the item records: a person should look', { tiedBy: tie.by, values } );
		}
		// Cured only where the very value the item records for the draft was read on both sides.
		const met = tie.things.flatMap( ( t ) => t.seen.flatMap( ( s ) => Object.keys( s.d ).filter( ( k ) => kinds.some( ( re ) => re.test( k ) ) && String( s.d[ k ] ) === String( s.c[ k ] ) && holdsValue( told, s.d[ k ] ) ).map( ( k ) => `${ t.surface } ${ s.width }: ${ k } ${ s.d[ k ] } on both` ) ) );
		if ( met.length ) {
			const ruled = agreed.filter( ( a ) => a.examples.some( ( e ) => tie.things.some( ( t ) => t.name && e.startsWith( t.name.slice( 0, 40 ) ) ) ) );
			return { ...base, verdict: 'cured', values: [ ...new Set( met ) ].slice( 0, 4 ), ...( ruled.length ? { agreed: ruled.map( ( a ) => a.id ) } : {} ) };
		}
		return cannot( 'the thing it names does not differ, but the value the item is about was not among those read: a person should confirm', { tiedBy: tie.by } );
	} );
}

const FACTS = { size: 'size', weight: 'weight', colour: 'colour', ground: 'ground', border: 'border', corners: 'corners', pads: 'space inside', shadow: 'shadow', hint: 'hint' };
const near = ( i ) => ( { width: Math.round( i.w ), height: Math.round( i.h ), ...Object.fromEntries( Object.entries( FACTS ).filter( ( [ k ] ) => i[ k ] ).map( ( [ k, v ] ) => [ v, i[ k ] ] ) ) } );
// Adds one view's pairs to the things a register item can be tied to.
export function gather( things, view, pairs ) {
	for ( const [ d, c ] of pairs ) {
		const name = d.name || c.name || '';
		if ( ! name ) {
			continue;
		}
		const key = [ view.surface, d.kind, name, c.id?.ref, c.id?.part ].join( '|' );
		const t = things.get( key ) ?? things.set( key, { surface: view.surface, name, kind: d.kind, ref: c.id?.ref ?? '', block: c.id?.block ?? '', part: c.id?.part ?? '', seen: [] } ).get( key );
		t.seen.length < 6 && ! t.seen.some( ( s ) => s.width === view.width ) && t.seen.push( { width: view.width, state: view.state, d: near( d ), c: near( c ) } );
	}
}
