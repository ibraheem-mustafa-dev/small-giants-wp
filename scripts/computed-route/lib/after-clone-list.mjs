// The list a person works through: one row for each thing that looks wrong, holding every value of it that differs. `faults` stays the
// full record, one row per value; nothing is dropped here, only gathered, and each row says how many faults it holds and where.
const SAME_CAUSE = new Set( [ 'focus ring', 'fit' ] );
const SHOWN = 'what is shown after it';
const GONE = new Set( [ 'missing on the clone', 'not in the draft' ] );
// A part whose name only says "what is inside a box" names no one thing.
const GENERIC = /(^|__)(inner|content|wrap(per)?|body|col)$/;
// This many things that differ in one pressed view, and in no other, are one change of that view.
const ONE_VIEW = 5;
const words = ( name ) => String( name ).toLowerCase().replace( /\s+/g, ' ' ).trim();

// What a fault is gathered under, one key each, so that one shared page or box never chains unlike things together: a change made the same
// way everywhere, else the part of the block, else the thing itself.
function keyOf( f ) {
	const [ d, c ] = [ parseFloat( f.draft ), parseFloat( f.clone ) ];
	if ( SAME_CAUSE.has( f.what ) ) {
		return `same ${ f.what }|${ f.draft }|${ f.clone }`;
	}
	if ( 'line height' === f.what && d ) {
		return `lines ${ f.places[ 0 ].surface }|${ ( c / d ).toFixed( 1 ) }`;
	}
	// The choices of one filter that only one side offers, however many, are one difference: another list of choices.
	if ( GONE.has( f.what ) && f.group ) {
		return `choices ${ f.places[ 0 ].surface }|${ words( f.group ) }`;
	}
	// Presses after which a part shows too much else to compare (each choice of a filter, where the two shops hold other things) are one difference of it.
	if ( SHOWN === f.what ) {
		return `shown ${ f.places[ 0 ].surface }`;
	}
	if ( f.block && f.part && ! GENERIC.test( f.part ) ) {
		return `part ${ f.region }|${ f.block }|${ f.part }`;
	}
	if ( GONE.has( f.what ) && words( f.name ) ) {
		// The same thing with another amount or choice in it, as after each press of a picker.
		return `gone ${ f.places[ 0 ].surface }|${ f.what }|${ f.kind }|${ words( f.name ).replace( /[\d£$€.,]+/g, '' ).trim().split( ' ' ).slice( 0, 3 ).join( ' ' ) }`;
	}
	return f.ref ? `ref ${ f.ref }` : `name ${ f.region }|${ words( f.name ) || [ f.kind, f.block, f.part, f.what ].join( '|' ) }`;
}

// The one pressed state a fault was seen in, or null for one seen at rest or in several.
function onlyState( f ) {
	const all = new Set( f.places.flatMap( ( p ) => p.states.map( ( s ) => `${ p.surface }|${ s }` ) ) );
	const [ one ] = all;
	return 1 === all.size && /after pressing/.test( one ) ? one : null;
}

// The other things one fault stands for (the same change on the same part of a block), each with its own values: a thing that is folded in is still named.
const others = ( f ) => [ ...new Map( f.places.filter( ( p ) => p.name && p.name !== f.name ).map( ( p ) => [ `${ p.name }|${ p.draft }|${ p.clone }`, { name: p.name, draft: p.draft, clone: p.clone } ] ) ).values() ];

export function listOf( faults ) {
	const key = faults.map( keyOf );
	// A choice that is one of a filter's in one view is one of them in the others too, where the reading shows too little of the list to say so.
	const choice = ( f ) => `${ f.places[ 0 ].surface }|${ f.what }|${ words( f.name ).replace( /[\s\d()]+$/, '' ) }`;
	const chosen = new Map( faults.map( ( f, i ) => [ f, key[ i ] ] ).filter( ( [ f ] ) => GONE.has( f.what ) && f.group && words( f.name ) ).map( ( [ f, k ] ) => [ choice( f ), k ] ) );
	faults.forEach( ( f, i ) => GONE.has( f.what ) && ! f.group && ! f.part && chosen.has( choice( f ) ) && ( key[ i ] = chosen.get( choice( f ) ) ) );
	// Words that went, or came, with the box they stand in are said by the smallest such box.
	const gone = faults.map( ( f, i ) => ( { f, i, w: words( f.name ) } ) ).filter( ( x ) => GONE.has( x.f.what ) && x.w.length > 1 );
	const holds = ( b, a ) => b.f.what === a.f.what && b.w.length > a.w.length && b.w.includes( a.w ) && b.f.places.some( ( p ) => a.f.places.some( ( q ) => q.surface === p.surface && q.width === p.width ) );
	const inBox = gone.map( ( a ) => [ a.i, gone.filter( ( b ) => holds( b, a ) ).sort( ( x, y ) => x.w.length - y.w.length )[ 0 ]?.i ] ).filter( ( [ , b ] ) => undefined !== b );
	const boxOf = new Map( inBox );
	const outer = ( i ) => ( boxOf.has( i ) ? outer( boxOf.get( i ) ) : i );
	inBox.map( ( [ i ] ) => [ i, key[ outer( i ) ] ] ).forEach( ( [ i, k ] ) => ( key[ i ] = k ) );
	const groups = () => {
		const by = new Map();
		faults.forEach( ( f, i ) => ( by.get( key[ i ] ) ?? by.set( key[ i ], [] ).get( key[ i ] ) ).push( i ) );
		return [ ...by.values() ];
	};
	const views = new Map();
	for ( const g of groups() ) {
		const states = new Set( g.map( ( i ) => onlyState( faults[ i ] ) ) );
		const [ one ] = states;
		1 === states.size && one && ( views.get( one ) ?? views.set( one, [] ).get( one ) ).push( g );
	}
	const oneView = new Map();
	for ( const [ state, list ] of views ) {
		list.length >= ONE_VIEW && list.flat().forEach( ( i ) => ( ( key[ i ] = `view ${ state }` ), oneView.set( i, state ) ) );
	}
	return groups().map( ( g ) => {
		const all = g.map( ( i ) => faults[ i ] );
		const places = all.flatMap( ( f ) => f.places );
		const first = all.find( ( f ) => f.rest ) ?? all[ 0 ];
		const view = oneView.get( g[ 0 ] );
		const set = ( list ) => [ ...new Set( list ) ];
		return {
			name: view ? view.split( '|' ).slice( 1 ).join( '|' ) : all.every( ( f ) => f.group || chosen.has( choice( f ) ) ) && all.some( ( f ) => f.group ) ? `the choices under "${ all.find( ( f ) => f.group ).group }"` : all.length > 1 && all.every( ( f ) => SHOWN === f.what ) ? `what ${ all.length } presses show, each with its own values` : first.name, ...( view || first.name ? {} : { near: first.near ?? '' } ), kind: view ? 'view' : first.kind, region: first.region, block: first.block, part: first.part, ref: first.ref, rest: all.some( ( f ) => f.rest ),
			surfaces: set( places.map( ( p ) => p.surface ) ), widths: set( places.map( ( p ) => p.width ) ).sort( ( a, b ) => a - b ), state: places.some( ( p ) => p.states.includes( 'rest' ) ) ? 'rest' : places[ 0 ]?.states[ 0 ],
			faults: all.length, things: set( all.flatMap( ( f ) => [ f.name, ...others( f ).map( ( o ) => o.name ) ] ) ), values: all.map( ( f ) => ( { name: f.name, what: f.what, draft: f.draft, clone: f.clone, ...( others( f ).length ? { also: others( f ) } : {} ) } ) ),
		};
	} ).sort( ( a, b ) => b.rest - a.rest || b.surfaces.length - a.surfaces.length || b.widths.length - a.widths.length );
}
