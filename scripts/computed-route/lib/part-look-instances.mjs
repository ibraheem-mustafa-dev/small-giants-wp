// Which block of a post takes each shop look setting when the post holds more than one block of the surface's type (a header
// that draws one basket button per device, each an sgs/cart). The draft draws one look for the surface, so a setting read from a
// part every block draws (the one drawer both buttons open) goes to every block. A setting read from a part only some blocks draw
// (the pill button's padding) goes to the blocks that draw it: the locator group's `owners` names, per draft anchor, the setting
// value a block holds when it draws that anchor (`trigger`: triggerStyle pill). Pure: part-look.mjs reads and writes the post.

// The anchors a part is read from at its root (an anchor read straight from the page), through sameAs, any and from. A part read
// from the page itself (the scrim) has none.
export function rootAnchorsOf( spec, part ) {
	const out = new Set();
	const seen = new Set();
	const visit = ( loc, self ) => {
		if ( ! loc ) {
			return;
		}
		if ( loc.sameAs ) {
			spec.anchors?.[ loc.sameAs ] ? anchor( loc.sameAs ) : partOf( loc.sameAs );
			return;
		}
		if ( loc.any ) {
			loc.any.forEach( ( alt ) => visit( alt, self ) );
			return;
		}
		if ( loc.from && 'page' !== loc.from ) {
			anchor( loc.from );
		} else if ( self ) {
			out.add( self );
		}
	};
	const anchor = ( name ) => ! seen.has( `a:${ name }` ) && ( seen.add( `a:${ name }` ), visit( spec.anchors?.[ name ], name ) );
	const partOf = ( name ) => ! seen.has( `p:${ name }` ) && ( seen.add( `p:${ name }` ), visit( spec.parts?.[ name ], null ) );
	partOf( part );
	return [ ...out ];
}

// The owner anchors a part belongs to: every root anchor of the part when each is an owner, else none (the part is every block's).
export function ownersOfPart( spec, owners, part ) {
	const roots = part ? rootAnchorsOf( spec, part ) : [];
	return roots.length && roots.every( ( r ) => owners?.[ r ] ) ? roots : [];
}

// Whether a block draws an owner anchor: one of its settings, at any device (`<name>`, `<name>Tablet`, `<name>Mobile`), holds the
// owner's value; a desktop setting the block does not save holds its default.
export function blockDraws( attrs, want, defaults = {} ) {
	return Object.entries( want ).every( ( [ name, value ] ) => [ attrs[ name ] ?? defaults[ name ], attrs[ `${ name }Tablet` ], attrs[ `${ name }Mobile` ] ].includes( value ) );
}

// For each setting, the indices of the blocks that take it. `partOf(attr)` names the part a setting was read from.
export function takersOf( { attrs, blocks, spec, owners, partOf, defaults = {} } ) {
	const all = blocks.map( ( _, i ) => i );
	const out = new Map();
	for ( const attr of attrs ) {
		const own = blocks.length > 1 ? ownersOfPart( spec, owners, partOf( attr ) ) : [];
		out.set( attr, own.length ? all.filter( ( i ) => own.some( ( o ) => blockDraws( blocks[ i ], owners[ o ], defaults ) ) ) : all );
	}
	return out;
}

// The saved value each setting has on the blocks that take it; a setting those blocks hold differently is left out and listed.
export function savedView( blocks, takers ) {
	const attrs = {};
	const disagree = new Set();
	const names = new Set( blocks.flatMap( ( b ) => Object.keys( b ) ) );
	for ( const name of names ) {
		const on = takers.get( name ) ?? blocks.map( ( _, i ) => i );
		const values = [ ...new Set( on.map( ( i ) => JSON.stringify( blocks[ i ]?.[ name ] ) ) ) ];
		if ( 1 === values.length && undefined !== values[ 0 ] ) {
			attrs[ name ] = JSON.parse( values[ 0 ] );
		} else if ( values.length > 1 ) {
			disagree.add( name );
		}
	}
	return { attrs: blocks.length ? attrs : {}, disagree };
}

// A className token only this block of the type holds: the address patch-block-attrs.php writes one block of several by.
export function ownTokenOf( blocks, i ) {
	const tokens = ( b ) => String( b?.className ?? '' ).split( /\s+/ ).filter( Boolean );
	return tokens( blocks[ i ] ).find( ( t ) => blocks.every( ( b, j ) => j === i || ! tokens( b ).includes( t ) ) ) ?? null;
}

// The patch operations for a post: `perBlock[i]` is { set, unset } for block i. One block keeps the single-match operation by type;
// of several, a setting every block takes with one value is one `all` operation and the rest are each block's own, addressed by
// its own className token.
export function patchOpsFor( { block, blocks, perBlock } ) {
	const op = ( match, set, unset, all ) => ( { match, block, ...( all ? { all: true } : {} ), ...( Object.keys( set ).length ? { set } : {} ), ...( unset.length ? { unset } : {} ) } );
	if ( blocks.length <= 1 ) {
		const { set = {}, unset = [] } = perBlock[ 0 ] || {};
		return Object.keys( set ).length || unset.length ? [ op( '*', set, unset, false ) ] : [];
	}
	const key = ( v ) => JSON.stringify( v );
	const shared = { set: {}, unset: [] };
	const names = new Set( perBlock.flatMap( ( p ) => Object.keys( p.set || {} ) ) );
	for ( const name of names ) {
		const vals = perBlock.map( ( p ) => ( name in ( p.set || {} ) ? key( p.set[ name ] ) : null ) );
		if ( vals.every( ( v ) => null !== v && v === vals[ 0 ] ) ) {
			shared.set[ name ] = perBlock[ 0 ].set[ name ];
		}
	}
	for ( const name of new Set( perBlock.flatMap( ( p ) => p.unset || [] ) ) ) {
		perBlock.every( ( p ) => ( p.unset || [] ).includes( name ) ) && shared.unset.push( name );
	}
	const ops = Object.keys( shared.set ).length || shared.unset.length ? [ op( '*', shared.set, shared.unset, true ) ] : [];
	perBlock.forEach( ( p, i ) => {
		const set = Object.fromEntries( Object.entries( p.set || {} ).filter( ( [ n ] ) => ! ( n in shared.set ) ) );
		const unset = ( p.unset || [] ).filter( ( n ) => ! shared.unset.includes( n ) );
		if ( ! Object.keys( set ).length && ! unset.length ) {
			return;
		}
		const token = ownTokenOf( blocks, i );
		if ( ! token ) {
			throw new Error( `block ${ i + 1 } of the ${ blocks.length } ${ block } blocks takes settings the others do not and has no className token of its own to address it by` );
		}
		ops.push( op( token, set, unset, false ) );
	} );
	return ops;
}

const jsonOr = ( s ) => {
	try {
		return JSON.parse( s );
	} catch {
		return s;
	}
};

// The plan for one surface's post: `blocks` each block's saved settings, `writes` the build's writes (each with its part), `rows`
// the block's framework database rows (a setting's part when no write names it, and its default). Returns:
//   view      the saved settings verify and compare read (each setting as the blocks that take it hold it)
//   takes     ( attr, i ) whether block i takes the setting
//   unplaced  the settings no block takes (their part's owner is drawn by none of the blocks)
//   split     ( set, unset ) -> perBlock for patchOpsFor; a setting the blocks held differently is put back as each held it
export function instancePlan( { blocks, spec, owners = {}, writes = [], rows = [] } ) {
	const parts = new Map();
	for ( const w of writes ) {
		parts.set( w.attr, w.part ?? null );
		w.attr.includes( '.' ) && ! parts.has( w.attr.split( '.' )[ 0 ] ) && parts.set( w.attr.split( '.' )[ 0 ], w.part ?? null );
	}
	rows.forEach( ( r ) => ! parts.has( r.attr_name ) && parts.set( r.attr_name, r.css_element || null ) );
	const named = [ ...parts.keys() ];
	const partOf = ( attr ) => ( parts.has( attr ) ? parts.get( attr ) : parts.get( named.filter( ( a ) => attr.startsWith( a ) ).sort( ( a, b ) => b.length - a.length )[ 0 ] ) ?? null );
	const defaults = Object.fromEntries( rows.filter( ( r ) => null !== r.default_value && undefined !== r.default_value ).map( ( r ) => [ r.attr_name, jsonOr( r.default_value ) ] ) );
	const list = blocks.length ? blocks : [ {} ];
	const takers = takersOf( { attrs: [ ...new Set( [ ...list.flatMap( ( b ) => Object.keys( b ) ), ...named ] ) ], blocks: list, spec, owners, partOf, defaults } );
	const on = ( attr ) => takers.get( attr ) ?? takersOf( { attrs: [ attr ], blocks: list, spec, owners, partOf, defaults } ).get( attr );
	const view = savedView( list, takers );
	return {
		view,
		takes: ( attr, i ) => on( attr ).includes( i ),
		unplaced: ( attrs ) => attrs.filter( ( a ) => ! on( a ).length ),
		split: ( set = {}, unset = [] ) => list.map( ( b, i ) => {
			const mine = { set: Object.fromEntries( Object.entries( set ).filter( ( [ a ] ) => on( a ).includes( i ) ) ), unset: [] };
			for ( const a of unset.filter( ( n ) => on( n ).includes( i ) ) ) {
				view.disagree.has( a ) && undefined !== b[ a ] ? ( mine.set[ a ] = b[ a ] ) : mine.unset.push( a );
			}
			return mine;
		} ),
	};
}
