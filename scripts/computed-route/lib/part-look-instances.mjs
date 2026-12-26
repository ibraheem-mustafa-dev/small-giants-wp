// Which block of a post takes each shop look setting when the post holds more than one block of the surface's type (a header
// that draws one basket button per device, each an sgs/cart). The draft draws one look for the surface, so a setting read from a
// part every block draws (the one drawer both buttons open) goes to every block. A setting read from a part only some blocks draw
// (the pill button's padding) goes to the blocks that draw it: the locator group's `owners` names, per draft anchor, the setting
// value a block holds when it draws that anchor (`trigger`: triggerStyle pill). Pure: part-look.mjs reads and writes the post.

import { TIER_OF } from './fill-held.mjs';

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
	};
}

// The read widths a setting's value says something at. A value per device speaks at the width of its widest device and every narrower one
// (a device it does not name inherits the wider one); any other value speaks at every width.
export function widthsSaid( value ) {
	const widthOf = Object.fromEntries( Object.entries( TIER_OF ).map( ( [ w, tier ] ) => [ tier, Number( w ) ] ) );
	const all = Object.values( widthOf );
	const named = value && 'object' === typeof value && ! Array.isArray( value ) ? Object.keys( value ) : [];
	return named.length && named.every( ( t ) => t in widthOf ) ? all.filter( ( w ) => named.some( ( t ) => widthOf[ t ] >= w ) ) : all;
}

// Whether a value belongs to another block than block i: it speaks only at widths where the draft does not draw block i (a header's
// desktop basket and the basket position the draft gives its phone and tablet one), and another block that takes the setting is drawn at
// one of them. `drawn[ i ]`: the read widths the draft draws block i at, or null when they were not read. A value no block is drawn for
// stays block i's, so it is still answered for.
export function saidElsewhere( { value, drawn, i, takes = () => true } ) {
	const said = widthsSaid( value );
	const at = ( j ) => !! drawn[ j ] && said.some( ( w ) => drawn[ j ].includes( w ) );
	return !! drawn[ i ]?.length && ! at( i ) && drawn.some( ( _, j ) => j !== i && takes( j ) && at( j ) );
}

// Product types a shopper chooses from before buying (the card's own needs_choices rule, includes/product-card-per-product.php).
const CHOICE_TYPES = [ 'variable', 'grouped', 'variable-subscription' ];

// A part that names another with `choiceOf` is that part's look on the cards of products that need a choice first: a card is
// the `card` part's element around it, and its product is the catalogue's of the same name as the card's `title`. Where the
// draft draws both kinds of card, the named part is read from the other cards and this one from the choice cards; where it
// draws one kind, the named part keeps every card and this one is not read. Returns new reads; `reads` is left as it was.
export function choiceCardReads( { reads, parts, products, card = 'wrapper', title = 'title' } ) {
	const split = Object.entries( parts ).filter( ( [ name, p ] ) => p.choiceOf && reads[ name ] );
	if ( ! split.length ) {
		return reads;
	}
	const words = ( text ) => String( text ?? '' ).replace( /\s+/g, ' ' ).trim().toLowerCase();
	const choice = new Set( ( products ?? [] ).filter( ( p ) => CHOICE_TYPES.includes( p.type ) ).map( ( p ) => words( p.name ) ) );
	const within = ( outer, inner ) => inner.key.startsWith( `${ outer.key }>` );
	const needs = ( width, instance ) => ( reads[ card ]?.[ width ] ?? [] ).some( ( c ) => within( c, instance )
		&& ( reads[ title ]?.[ width ] ?? [] ).some( ( t ) => within( c, t ) && choice.has( words( t.text ) ) ) );
	const out = { ...reads };
	for ( const [ name, { choiceOf } ] of split ) {
		const base = { ...out[ choiceOf ] };
		const second = {};
		for ( const [ width, instances ] of Object.entries( base ) ) {
			const chosen = ( reads[ name ][ width ] ?? [] ).filter( ( i ) => needs( width, i ) );
			const rest = instances.filter( ( i ) => ! needs( width, i ) );
			if ( chosen.length && rest.length ) {
				second[ width ] = chosen;
				base[ width ] = rest;
			}
		}
		out[ choiceOf ] = base;
		if ( Object.keys( second ).length ) {
			out[ name ] = second;
		} else {
			delete out[ name ];
		}
	}
	return out;
}
