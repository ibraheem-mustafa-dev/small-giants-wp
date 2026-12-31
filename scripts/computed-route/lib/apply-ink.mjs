// The last pass compares an icon by what it draws. A draft's icon is often a picture whose drawing fills less than its box, and Fill
// has sized the block's own glyph by that drawing (lib/fill-glyph-ink.mjs), so the two boxes differ where the two icons look alike.
// Where both sides' drawings can be read, a paired icon takes its drawing's size and place; anywhere else its box stands.
import { drawsOwnGround, svgInkExtent } from './fill-icon.mjs';
import { partners } from './apply-partners.mjs';

// A size is saved to the half pixel, so a drawing this near is the draft's.
const INK_TOL = 0.5;

// The drawing with every line that keeps its width at any size (`vector-effect: non-scaling-stroke`, a width in screen pixels) given that
// width in the drawing's own units, as every other line of it is.
const ownUnits = ( markup, size ) => {
	const [ , , w, h ] = ( /\bviewBox="([^"]*)"/.exec( markup )?.[ 1 ] ?? '' ).trim().split( /[\s,]+/ ).map( Number );
	const scale = size ? Math.min( size.w / w, size.h / h ) : NaN;
	return scale > 0 && Number.isFinite( scale ) ? markup.replace( /<[a-z][^>]*\bvector-effect="non-scaling-stroke"[^>]*>/gi, ( tag ) => tag.replace( /\bstroke-width="([\d.]+)(?:px)?"/, ( all, n ) => `stroke-width="${ n / scale }"` ) ) : markup;
};

// The part of a picture's box its drawing fills, and how far the drawing's middle stands from the box's, in shares of the drawn viewBox;
// null where the drawing cannot be read, or is its own tile. `size` is the box it is drawn in ({ w, h }, px).
export function inkOfMarkup( markup, size = null ) {
	const ink = markup && ! drawsOwnGround( markup ) ? svgInkExtent( ownUnits( markup, size ) ) : null;
	if ( ! ink ) {
		return null;
	}
	const [ x, y, w, h ] = ink.box;
	const share = Math.max( ink.w, ink.h ) / Math.max( w, h );
	return share > 0 && share <= 1 ? { share, w, h, dx: ink.x + ink.w / 2 - x - w / 2, dy: ink.y + ink.h / 2 - y - h / 2 } : null;
}

const drawn = ( item, ink ) => {
	const scale = Math.min( item.w / ink.w, item.h / ink.h );
	const [ w, h ] = [ item.w * ink.share, item.h * ink.share ];
	return { ...item, box: { x: item.x, y: item.y, w: item.w, h: item.h }, drawn: ink.share, w, h, x: item.x + ( item.w - w ) / 2 + ink.dx * scale, y: item.y + ( item.h - h ) / 2 + ink.dy * scale,
		look: { ...item.look, width: `${ w }px`, height: `${ h }px` } };
};

// The four sides of a length, as numbers.
const sidesOf = ( v ) => {
	const [ top = 0, right = top, bottom = top, left = right ] = ( String( v ).match( /-?[\d.]+/g ) ?? [] ).map( Number );
	return [ top, right, bottom, left ];
};

// A button whose icon stands against its side space shows a space that runs to the icon's drawing: `padInk` is what the icon's own box
// adds to each side, and the padding read takes it in.
const padded = ( box, icons ) => {
	const [ pad, line ] = [ sidesOf( box.look.padding ), sidesOf( box.look[ 'border-width' ] ) ];
	const held = icons.filter( ( [ was ] ) => was.x >= box.x - 1 && was.x + was.w <= box.x + box.w + 1 && was.y >= box.y - 1 && was.y + was.h <= box.y + box.h + 1 );
	const [ left, right ] = [ box.x + line[ 3 ] + pad[ 3 ], box.x + box.w - line[ 1 ] - pad[ 1 ] ];
	const first = held.find( ( [ was ] ) => Math.abs( was.x - left ) <= 1 );
	const last = held.find( ( [ was ] ) => Math.abs( was.x + was.w - right ) <= 1 );
	if ( ! first && ! last ) {
		return box;
	}
	const padInk = [ 0, last ? right - last[ 1 ].x - last[ 1 ].w : 0, 0, first ? first[ 1 ].x - left : 0 ];
	return { ...box, padInk, look: { ...box.look, padding: pad.map( ( n, i ) => `${ n + padInk[ i ] }px` ).join( ' ' ) } };
};

// The two readings of one block, with every paired icon both sides draw as a readable drawing given that drawing's size and place.
export function asDrawn( draft, clone ) {
	const icons = ( read ) => read.items.map( ( it, i ) => ( { ...it, i, name: `${ it.kind }:${ it.as ?? it.name }`, region: 'page', ink: 'picture' === it.kind && ! it.boxed ? inkOfMarkup( it.markup, it ) : null } ) );
	const [ d, c ] = [ icons( draft ), icons( clone ) ];
	if ( ! d.some( ( i ) => i.ink ) || ! c.some( ( i ) => i.ink ) ) {
		return [ draft, clone ];
	}
	const pairs = partners( d, c, draft.root && clone.root ? [ draft.root, clone.root ] : undefined ).pairs.filter( ( [ p, q ] ) => p.ink && q.ink );
	const swap = ( read, side ) => {
		const inks = new Map( pairs.map( ( p ) => [ p[ side ].i, p[ side ].ink ] ) );
		const items = read.items.map( ( it, i ) => ( inks.has( i ) ? drawn( it, inks.get( i ) ) : it ) );
		const icons = [ ...inks.keys() ].map( ( i ) => [ read.items[ i ], items[ i ] ] );
		return { ...read, items: items.map( ( it ) => ( 'box' === it.kind && it.look.padding ? padded( it, icons ) : it ) ) };
	};
	return [ swap( draft, 0 ), swap( clone, 1 ) ];
}

// Whether two values of one look are one value, and the value to write for the draft's, where the clone's part `c` was read by its icon's
// drawing; null for every other look. A size is written so that a drawing filling its share of the box is drawn at the draft's size.
const half = ( n ) => `${ Math.round( n * 2 ) / 2 }px`;
export function inkFix( c, prop, want, has ) {
	if ( c.drawn && /^(width|height)$/.test( prop ) ) {
		const box = ( v ) => half( parseFloat( v ) / c.drawn );
		return { same: Math.abs( parseFloat( want ) - parseFloat( has ) ) <= INK_TOL, value: box( want ), from: box( has ) };
	}
	if ( c.padInk && 'padding' === prop ) {
		const [ d, l ] = [ want, has ].map( sidesOf );
		const own = ( list ) => list.map( ( n, i ) => half( Math.max( 0, n - c.padInk[ i ] ) ) ).join( ' ' );
		return { same: d.every( ( n, i ) => Math.abs( n - l[ i ] ) <= INK_TOL ), value: own( d ), from: own( l ) };
	}
	return null;
}

// A picture file's drawing is fetched once per address and page; a file that does not answer in three seconds has none.
const files = new WeakMap();
const fetched = ( page, src ) => {
	const known = files.get( page ) ?? files.set( page, new Map() ).get( page );
	known.has( src ) || known.set( src, page.evaluate( async ( s ) => {
		const ctl = new AbortController();
		const cut = setTimeout( () => ctl.abort(), 3000 );
		try {
			const body = await ( await fetch( s, { signal: ctl.signal } ) ).text();
			return /<svg\b/i.test( body ) ? body : null;
		} catch ( e ) {
			return null;
		} finally {
			clearTimeout( cut );
		}
	}, src ) );
	return known.get( src );
};

// Gives every icon read from a picture file its drawing. `reads` is spaceRead's answer, a reading per block.
export async function withDrawings( page, reads ) {
	await Promise.all( Object.values( reads ).flatMap( ( r ) => r.items ).filter( ( i ) => i.file ).map( async ( i ) => {
		i.markup = await fetched( page, i.file );
	} ) );
	return reads;
}
