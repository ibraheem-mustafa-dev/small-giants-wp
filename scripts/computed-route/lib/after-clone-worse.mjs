// What got worse since another result of the check after a clone, over every page, width and state both of them read. Both are judged by
// the same rules first (after-clone.mjs::judged), so a changed rule is never taken for a changed page. What only one of them read is
// said, never dropped: a page or state of the last result that this one lacks is "not compared this time", with the reason.
import { oneEach } from './after-clone-judge.mjs';

const TOL = 0.75;
const keyOf = ( v ) => [ v.surface, v.width, v.state ].join( '|' );
const numbers = ( v ) => ( String( v ).match( /-?\d*\.?\d+/g ) ?? [] ).map( Number );
const LIST = /^(missing on the clone|not in the draft)$/;

// How far a clone value is from the draft's: the sum over their numbers, or null where the two cannot be measured against each other.
export function distance( draft, clone ) {
	const [ d, c ] = [ numbers( draft ), numbers( clone ) ];
	const words = ( v ) => String( v ).replace( /-?\d*\.?\d+/g, '#' );
	return d.length && d.length === c.length && words( draft ) === words( clone ) ? d.reduce( ( t, v, i ) => t + Math.abs( v - c[ i ] ), 0 ) : null;
}
// How many things a row about missing or added things stands for.
const things = ( v ) => Number( /\((\d+) things\)/.exec( String( v ) )?.[ 1 ] ?? 1 );

// 'worse', 'other' (still wrong, in another way) or null, for one fault met in both results.
export function worsened( was, now ) {
	if ( LIST.test( now.what ) ) {
		const side = 'not in the draft' === now.what ? 'clone' : 'draft';
		return things( now[ side ] ) > things( was[ side ] ) ? 'worse' : null;
	}
	if ( String( was.clone ) === String( now.clone ) && String( was.draft ) === String( now.draft ) ) {
		return null;
	}
	const [ a, b ] = [ distance( was.draft, was.clone ), distance( now.draft, now.clone ) ];
	if ( null === a || null === b ) {
		return String( was.clone ) === String( now.clone ) ? null : 'other';
	}
	if ( b > a + TOL ) {
		return 'worse';
	}
	// As far off on the other side of the draft's value is another fault, not the same one.
	const side = ( r ) => Math.sign( numbers( r.clone ).reduce( ( t, v ) => t + v, 0 ) - numbers( r.draft ).reduce( ( t, v ) => t + v, 0 ) );
	return Math.abs( b - a ) <= TOL && side( was ) && side( now ) && side( was ) !== side( now ) ? 'other' : null;
}

// Every fault of a result, once per page, width and state it was seen in.
export const atoms = ( faults ) => faults.flatMap( ( f ) => f.places.flatMap( ( p ) => p.states.map( ( state ) => ( { surface: p.surface, width: p.width, state, what: f.what, kind: f.kind, region: f.region, name: p.name ?? f.name, ref: p.ref ?? f.ref, block: f.block, part: f.part, draft: p.draft, clone: p.clone, at: p.y } ) ) ) );

// The fault of the last result each fault of this one is, in one view. Each is used once: one thing's old fault never answers for another's.
const RULES = [
	( a, b ) => a.name && a.name === b.name && a.ref === b.ref && a.part === b.part,
	( a, b ) => a.name && a.name === b.name,
	( a, b ) => a.ref && a.ref === b.ref && a.part === b.part && String( a.draft ) === String( b.draft ),
	( a, b ) => a.block && a.block === b.block && a.part === b.part && String( a.draft ) === String( b.draft ),
];
function matched( was, now ) {
	const left = new Set( was );
	const found = new Map();
	for ( const rule of RULES ) {
		for ( const n of now.filter( ( x ) => ! found.has( x ) ) ) {
			const near = [ ...left ].filter( ( w ) => w.what === n.what && w.kind === n.kind && rule( w, n ) ).sort( ( x, y ) => Math.abs( x.at - n.at ) - Math.abs( y.at - n.at ) )[ 0 ];
			near && found.set( n, near ) && left.delete( near );
		}
	}
	return { found, gone: [ ...left ] };
}

const byView = ( list ) => {
	const m = new Map();
	list.forEach( ( a ) => ( m.get( keyOf( a ) ) ?? m.set( keyOf( a ), [] ).get( keyOf( a ) ) ).push( a ) );
	return m;
};

// Whether a page was read showing something else than last time: the draft's own words say so, or most of the clone's first words do.
export function otherState( was, now ) {
	const differ = ( a, b ) => ! a || ! b ? 0 : a.first.filter( ( w ) => ! b.first.includes( w ) ).length / Math.max( 1, a.first.length );
	const count = ( a, b ) => ( a && b ? Math.abs( a.words - b.words ) / Math.max( 1, a.words, b.words ) : 0 );
	if ( ! was || ! now ) {
		return null;
	}
	const said = ( s ) => `${ s.words } words, first "${ s.first.slice( 0, 3 ).join( ' / ' ) }"`;
	if ( differ( was.draft, now.draft ) > 0.2 || count( was.draft, now.draft ) > 0.1 ) {
		return `the draft showed something else: ${ said( was.draft ) } last time, ${ said( now.draft ) } now`;
	}
	return differ( was.clone, now.clone ) > 0.5 && count( was.clone, now.clone ) > 0.15 ? `the clone showed something else: ${ said( was.clone ) } last time, ${ said( now.clone ) } now` : null;
}

// The views the last result read and this one did not, a line per page, width and kind of state.
function notCompared( was, now ) {
	const have = new Set( now.index.map( keyOf ) );
	const lost = was.index.filter( ( v ) => ! have.has( keyOf( v ) ) );
	const groups = new Map();
	for ( const v of lost ) {
		const whole = ! now.surfaces.includes( v.surface );
		const k = whole ? v.surface : `${ v.surface }|${ v.width }|${ v.kind }`;
		const g = groups.get( k ) ?? groups.set( k, { surface: v.surface, width: whole ? null : v.width, states: [], whole } ).get( k );
		g.states.includes( v.state ) || g.states.push( v.state );
	}
	const why = ( g ) => {
		const said = now.notChecked.filter( ( m ) => m.surface === g.surface && ( g.whole || ! m.width || m.width === g.width ) && ( g.whole || 'every state' === m.state || g.states.includes( m.state ) || ( /^after pressing/.test( g.states[ 0 ] ) && 'pressing' === m.state ) || ( /^pointing/.test( g.states[ 0 ] ) && 'pointing' === m.state ) ) );
		return said.map( ( m ) => m.why )[ 0 ] ?? ( g.whole ? 'this page is not in the new result at all' : /^(after|pointing)/.test( g.states[ 0 ] ) ? 'the thing pressed or pointed at last time was not found on both sides this time' : 'this state was not opened this time' );
	};
	return [ ...groups.values() ].map( ( g ) => ( { surface: g.surface, width: g.width, states: g.whole ? [ 'every state' ] : g.states, why: why( g ) } ) );
}

// Whether the clone itself changed at a fault: one of `changes` (the faults of the clone last time beside the clone now, in one view) is about
// the same thing and the same kind of value. Without one, the page is as it was and only how it is read, or what the draft showed, changed.
const LAYOUT = /^(space |height$|width$|size$|columns$|lines|moves when)/;
const kindOf = ( what ) => ( LAYOUT.test( what ) ? 'layout' : LIST.test( what ) || 'words' === what ? 'list' : what );
export function cloneChanged( changes, fault ) {
	return changes.some( ( c ) => ( kindOf( c.what ) === kindOf( fault.what ) || LIST.test( c.what ) ) && ( ( fault.name && c.name === fault.name ) || ( c.kind === fault.kind && Math.abs( c.at - fault.at ) < 60 ) ) );
}
// What a press led to is judged while it is read, so it can be judged again only by reading again.
const PRESSED = /^what pressing it /;

// `was` and `now`: results of after-clone.mjs::judged ({ faults, index, surfaces, notChecked, agreed }). Returns
// { rows: [ { …fault, change: 'new' | 'worse' | 'other', was } ], cured, notCompared, otherState, firstTime, agreedRise, against }.
// `changesIn( key )`: the faults of the clone last time beside the clone now in one view, or null where they cannot be read; `sameRules`: whether
// both runs were read by the same press rules. What changed with the clone unchanged goes in `notTheSite`, not in `rows`.
export function gotWorse( was, now, { changesIn = () => null, sameRules = true } = {} ) {
	const signs = new Map( was.index.map( ( v ) => [ keyOf( v ), v.sign ] ) );
	const shared = new Set( now.index.map( keyOf ).filter( ( k ) => signs.has( k ) ) );
	const other = now.index.filter( ( v ) => shared.has( keyOf( v ) ) ).map( ( v ) => ( { surface: v.surface, width: v.width, state: v.state, why: otherState( signs.get( keyOf( v ) ), v.sign ) } ) ).filter( ( v ) => v.why );
	const unlike = new Set( other.map( keyOf ) );
	const [ a, b ] = [ byView( atoms( was.faults ) ), byView( atoms( now.faults ) ) ];
	const changed = [];
	const unmoved = [];
	let cured = 0;
	for ( const k of shared ) {
		const { found, gone } = matched( a.get( k ) ?? [], b.get( k ) ?? [] );
		let changes;
		const site = ( f ) => {
			if ( PRESSED.test( f.what ) ) {
				return sameRules;
			}
			changes = undefined === changes ? changesIn( k ) : changes;
			return null === changes || cloneChanged( changes, f );
		};
		cured += gone.filter( site ).length;
		for ( const n of b.get( k ) ?? [] ) {
			const w = found.get( n );
			const change = w ? worsened( w, n ) : 'new';
			change && ( site( n ) ? changed : unmoved ).push( { ...n, change, was: w ? `${ w.draft } -> ${ w.clone }` : null, unlike: unlike.has( k ) } );
		}
	}
	const rows = [];
	for ( const change of [ 'new', 'worse', 'other' ] ) {
		for ( const unlikeState of [ false, true ] ) {
			const some = changed.filter( ( r ) => r.change === change && r.unlike === unlikeState );
			rows.push( ...oneEach( some ).map( ( { unlike: _u, ...r } ) => ( { ...r, inAnotherState: unlikeState } ) ) );
		}
	}
	const counted = ( list ) => new Map( ( list ?? [] ).map( ( e ) => [ e.id, Object.entries( e.views ?? {} ).filter( ( [ k ] ) => shared.has( k ) ).reduce( ( t, [ , n ] ) => t + n, 0 ) ] ) );
	const before = counted( was.agreed );
	const agreedRise = [ ...counted( now.agreed ) ].filter( ( [ id, n ] ) => n > ( before.get( id ) ?? 0 ) ).map( ( [ id, n ] ) => ( { id, was: before.get( id ) ?? 0, now: n, pages: now.agreed.find( ( e ) => e.id === id ).pages, examples: now.agreed.find( ( e ) => e.id === id ).examples } ) );
	return { against: { when: was.when, site: was.site, from: was.from }, viewsCompared: shared.size, rows, notTheSite: oneEach( unmoved ).map( ( { unlike: _u, ...r } ) => r ), readingsCured: cured, notCompared: notCompared( was, now ), otherState: other, firstTime: now.index.length - shared.size, agreedRise };
}
