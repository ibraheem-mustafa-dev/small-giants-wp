// Compares two readings of a page (lib/visitor-read.mjs): pairs what is the same thing on both sides, and returns every
// difference between the pairs plus everything only one side draws. Nothing is dropped for being small beyond DRAWN_PX, the
// rounding a browser itself adds, and nothing is dropped for being many.
export const DRAWN_PX = 0.75;

const PLACE = new Set( [ 'x', 'w', 'h', 'inX', 'inY', 'run' ] );
const SKIP = new Set( [ 'kind', 'name', 'region', 'y', 'around', 'roughly', 'moving' ] );
const same = ( s ) => String( s ).toLowerCase();

// Longest run of words both sides draw in the same order.
export function pairWords( a, b ) {
	const n = a.length;
	const m = b.length;
	const L = Array.from( { length: n + 1 }, () => new Uint16Array( m + 1 ) );
	for ( let i = n - 1; i >= 0; i-- ) {
		for ( let j = m - 1; j >= 0; j-- ) {
			L[ i ][ j ] = same( a[ i ].name ) === same( b[ j ].name ) ? L[ i + 1 ][ j + 1 ] + 1 : Math.max( L[ i + 1 ][ j ], L[ i ][ j + 1 ] );
		}
	}
	const pairs = [];
	const left = [];
	const right = [];
	let i = 0;
	let j = 0;
	while ( i < n && j < m ) {
		if ( same( a[ i ].name ) === same( b[ j ].name ) ) {
			pairs.push( [ a[ i++ ], b[ j++ ] ] );
		} else if ( L[ i + 1 ][ j ] >= L[ i ][ j + 1 ] ) {
			left.push( a[ i++ ] );
		} else {
			right.push( b[ j++ ] );
		}
	}
	// Words the order kept apart (a card moved, a part drawn earlier) still pair by what they say.
	left.push( ...a.slice( i ) );
	right.push( ...b.slice( j ) );
	const rest = left.filter( ( d ) => {
		const at = right.findIndex( ( c ) => same( c.name ) === same( d.name ) && c.region === d.region );
		if ( at < 0 ) {
			return true;
		}
		pairs.push( [ d, right.splice( at, 1 )[ 0 ] ] );
		return false;
	} );
	return { pairs, left: rest, right };
}

// How far down the clone sits from the draft at a height, from the nearest paired words.
export function driftAt( pairs ) {
	const marks = pairs.map( ( [ d, c ] ) => ( { x: d.x + d.w / 2, y: d.y + d.h / 2, by: c.y - d.y } ) );
	return ( item ) => {
		const cx = item.x + item.w / 2;
		const cy = item.y + item.h / 2;
		let best = null;
		for ( const k of marks ) {
			const far = Math.abs( k.y - cy ) + Math.abs( k.x - cx ) * 0.3;
			if ( ! best || far < best.far ) {
				best = { far, by: k.by };
			}
		}
		return best ? best.by : 0;
	};
}

// Pairs drawn things of one kind by where they stand once the drift is taken out: the most overlap, then the nearest. `more` adds to the
// score of two that could be one, for what else the caller knows of them.
export function pairPlaces( a, b, drift, more = null ) {
	const scored = [];
	a.forEach( ( d, i ) => {
		const y = d.y + drift( d );
		b.forEach( ( c, j ) => {
			const ow = Math.min( d.x + d.w, c.x + c.w ) - Math.max( d.x, c.x );
			const oh = Math.min( y + d.h, c.y + c.h ) - Math.max( y, c.y );
			const shared = Math.max( 0, ow ) * Math.max( 0, oh );
			const score = shared / ( d.w * d.h + c.w * c.h - shared );
			const near = Math.hypot( d.x + d.w / 2 - c.x - c.w / 2, y + d.h / 2 - c.y - c.h / 2 );
			const alike = Math.min( d.w, c.w ) / Math.max( d.w, c.w ) * Math.min( d.h, c.h ) / Math.max( d.h, c.h );
			if ( score > 0.3 || ( near < 24 && alike > 0.4 ) ) {
				scored.push( [ score + ( same( d.name ) === same( c.name ) ? 0.2 : 0 ) + ( more?.( d, c ) ?? 0 ) - near / 1e4, i, j ] );
			}
		} );
	} );
	scored.sort( ( p, q ) => q[ 0 ] - p[ 0 ] );
	const usedA = new Set();
	const usedB = new Set();
	const pairs = [];
	for ( const [ , i, j ] of scored ) {
		if ( ! usedA.has( i ) && ! usedB.has( j ) ) {
			usedA.add( i );
			usedB.add( j );
			pairs.push( [ a[ i ], b[ j ] ] );
		}
	}
	return { pairs, left: a.filter( ( _, i ) => ! usedA.has( i ) ), right: b.filter( ( _, j ) => ! usedB.has( j ) ) };
}

const numbers = ( v ) => String( v ).match( /-?\d+(\.\d+)?/g )?.map( Number ) ?? [];
const shape = ( v ) => String( v ).replace( /-?\d+(\.\d+)?/g, '#' );
// Two values that read the same to an eye: the same words around numbers no further apart than the rounding.
export function reads( prop, d, c ) {
	if ( d === c ) {
		return true;
	}
	if ( 'number' === typeof d && 'number' === typeof c ) {
		return Math.abs( d - c ) <= DRAWN_PX;
	}
	if ( shape( d ) !== shape( c ) || /colour|ground|picture|weight/.test( prop ) ) {
		return false;
	}
	const [ p, q ] = [ numbers( d ), numbers( c ) ];
	const slack = 'opacity' === prop ? 0.011 : /size|spacing/.test( prop ) ? 0.1 : 'cut' === prop || 'corners' === prop || 'pads' === prop ? DRAWN_PX : 0.1;
	return p.length === q.length && p.every( ( n, i ) => Math.abs( n - q[ i ] ) <= slack );
}

const tidy = ( v ) => ( 'number' === typeof v ? +v.toFixed( 1 ) : v );

// Every row for one page at one width in one state.
export function diffReadings( draft, clone ) {
	const rows = [];
	const of = ( r, kind ) => r.items.filter( ( i ) => kind === i.kind );
	const words = pairWords( of( draft, 'words' ), of( clone, 'words' ) );
	const drift = driftAt( words.pairs );
	const add = ( kind, d, c, what, from, to ) => rows.push( { kind, region: ( d ?? c ).region, name: ( d ?? c ).name, at: Math.round( ( d ?? c ).y ), what, draft: tidy( from ), clone: tidy( to ) } );
	const compare = ( kind, pairs ) => pairs.forEach( ( [ d, c ] ) => {
		for ( const prop of new Set( [ ...Object.keys( d ), ...Object.keys( c ) ] ) ) {
			// A place inside a box is compared where both sides stand in the same box: two different boxes are rows of their own.
			if ( /^in[XY]$/.test( prop ) && ! ( d.around && c.around && d.around.every( ( v, i ) => Math.abs( v - c.around[ i ] ) < 0.25 * v + 2 ) ) ) {
				continue;
			}
			// What is still moving when it is read (a strip, a pulse) has no one place or size to compare.
			if ( ( d.moving || c.moving ) && ( PLACE.has( prop ) || [ 'cut', 'corners', 'shadow', 'opacity' ].includes( prop ) ) ) {
				continue;
			}
			// A mark drawn without an element of its own has a worked-out place, and nothing says how it is cut.
			if ( ( d.roughly || c.roughly ) && ( 'x' === prop || 'cut' === prop ) ) {
				continue;
			}
			if ( SKIP.has( prop ) || ( PLACE.has( prop ) && ( undefined === d[ prop ] || undefined === c[ prop ] ) ) || reads( prop, d[ prop ], c[ prop ] ) ) {
				continue;
			}
			add( kind, d, c, prop, d[ prop ] ?? '', c[ prop ] ?? '' );
		}
	} );
	compare( 'words', words.pairs );
	// Space above: where the clone's place against the draft's changes from one pair to the next, down the page.
	const down = [ ...words.pairs ].sort( ( p, q ) => p[ 0 ].y - q[ 0 ].y || p[ 0 ].x - q[ 0 ].x );
	down.forEach( ( [ d, c ], i ) => {
		const above = down.slice( 0, i ).reverse().find( ( [ e ] ) => e.region === d.region && e.y + e.h <= d.y + 1 && e.x < d.x + d.w && d.x < e.x + e.w ) ?? ( i ? down[ i - 1 ] : null );
		const was = above ? above[ 1 ].y - above[ 0 ].y : 0;
		if ( Math.abs( c.y - d.y - was ) > DRAWN_PX && ! d.moving && ! c.moving ) {
			add( 'words', d, c, 'space above', above ? d.y - above[ 0 ].y : d.y, above ? c.y - above[ 1 ].y : c.y );
		}
	} );
	// What a side holds only for a screen reader or parks out of sight is not a difference to an eye.
	const shows = ( i ) => 'all' !== i.cut;
	words.left.filter( shows ).forEach( ( d ) => add( 'words', d, null, 'only in the draft', d.name, '' ) );
	words.right.filter( shows ).forEach( ( c ) => add( 'words', null, c, 'only on the clone', '', c.name ) );
	for ( const kind of [ 'field', 'picture', 'icon', 'box', 'sliding row' ] ) {
		const p = pairPlaces( of( draft, kind ), of( clone, kind ), drift );
		compare( kind, p.pairs );
		p.pairs.forEach( ( [ d, c ] ) => {
			const off = c.y - d.y - drift( d );
			if ( Math.abs( off ) > DRAWN_PX && ! d.roughly && ! c.roughly && ! d.moving && ! c.moving ) {
				add( kind, d, c, 'height against its words', 0, off );
			}
		} );
		const say = ( i ) => `${ i.w.toFixed( 0 ) }x${ i.h.toFixed( 0 ) } at ${ i.x.toFixed( 0 ) } ${ [ i.ground, i.border ].filter( ( v ) => v && 'none' !== v && '0 / 0 / 0 / 0' !== v ).join( ' ' ) }`;
		p.left.filter( shows ).forEach( ( d ) => add( kind, d, null, 'only in the draft', say( d ), '' ) );
		p.right.filter( shows ).forEach( ( c ) => add( kind, null, c, 'only on the clone', '', say( c ) ) );
	}
	if ( Math.abs( draft.sideways - clone.sideways ) > DRAWN_PX ) {
		rows.push( { kind: 'page', region: 'page', name: 'page', at: 0, what: 'sideways scroll', draft: draft.sideways, clone: clone.sideways } );
	}
	return { rows, paired: words.pairs.length };
}

// The rows that say the same thing, together: one line for a difference, with every place it shows.
export function groupRows( rows ) {
	const groups = new Map();
	for ( const r of rows ) {
		const key = [ r.kind, r.what, /^only/.test( r.what ) ? r.name || r.draft || r.clone : `${ r.draft } > ${ r.clone }` ].join( ' | ' );
		groups.set( key, [ ...( groups.get( key ) ?? [] ), r ] );
	}
	return [ ...groups ].map( ( [ key, of ] ) => ( { key, count: of.length, of } ) );
}
