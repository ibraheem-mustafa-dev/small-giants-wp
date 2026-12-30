// What a picture or an icon looks like, as a small drawing two pages can be compared by: the clone keeps a picture under another file name
// and size, and writes the same icon with other shapes, so neither the address nor the markup says whether the visitor sees the same thing.
const SIDE = 16;

// In the page: the drawings of window.__visitorSeen's elements numbered `wanted`: { [n]: { sig, src } }. `sig` is SIDE x SIDE points as one
// hex digit each for red, green, blue and cover ('unread' where the browser will not give a picture's points, and '' where none loaded).
export async function readLooks( wanted ) {
	const side = 16;
	const canvas = document.createElement( 'canvas' );
	canvas.width = canvas.height = side;
	const pen = canvas.getContext( '2d', { willReadFrequently: true } );
	const memo = ( window.__visitorLooks ??= new Map() );
	const taken = ( draw ) => {
		pen.clearRect( 0, 0, side, side );
		try {
			draw();
			const p = pen.getImageData( 0, 0, side, side ).data;
			let out = '';
			for ( let i = 0; i < p.length; i += 4 ) {
				const a = p[ i + 3 ] / 255;
				out += [ p[ i ] * a, p[ i + 1 ] * a, p[ i + 2 ] * a, p[ i + 3 ] ].map( ( v ) => Math.round( v / 17 ).toString( 16 ) ).join( '' );
			}
			return out;
		} catch {
			return 'unread';
		}
	};
	const load = ( src ) => new Promise( ( done ) => {
		const img = new Image();
		img.onload = () => done( img );
		img.onerror = () => done( null );
		setTimeout( () => done( null ), 4000 );
		img.src = src;
	} );
	const file = ( u ) => String( u ).split( /[?#]/ )[ 0 ].split( '/' ).pop().slice( 0, 80 );
	const once = ( key, make ) => {
		memo.has( key ) || memo.set( key, make() );
		return memo.get( key );
	};
	const svg = ( e ) => {
		const copy = e.cloneNode( true );
		const [ from, to ] = [ [ e, ...e.querySelectorAll( '*' ) ], [ copy, ...copy.querySelectorAll( '*' ) ] ];
		from.forEach( ( x, i ) => {
			const c = getComputedStyle( x );
			to[ i ].removeAttribute( 'class' );
			to[ i ].setAttribute( 'style', [ 'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'opacity', 'display', 'visibility', 'color', ...( i ? [ 'transform' ] : [] ) ].map( ( p ) => `${ p }:${ c.getPropertyValue( p ) }` ).join( ';' ) );
		} );
		const links = [ ...copy.querySelectorAll( 'use' ) ].map( ( u ) => ( u.getAttribute( 'href' ) ?? u.getAttribute( 'xlink:href' ) ?? '' ).slice( 1 ) ).map( ( id ) => id && document.getElementById( id ) ).filter( Boolean );
		links.forEach( ( l ) => copy.append( l.cloneNode( true ) ) );
		const r = e.getBoundingClientRect();
		copy.getAttribute( 'viewBox' ) || copy.setAttribute( 'viewBox', `0 0 ${ r.width } ${ r.height }` );
		copy.setAttribute( 'xmlns', 'http://www.w3.org/2000/svg' );
		copy.setAttribute( 'width', 96 );
		copy.setAttribute( 'height', 96 * r.height / Math.max( r.width, 1 ) );
		return new XMLSerializer().serializeToString( copy );
	};
	const out = {};
	await Promise.all( wanted.map( async ( n ) => {
		const e = window.__visitorSeen?.[ n ];
		if ( ! e ) {
			return;
		}
		const tag = e.tagName.toLowerCase();
		if ( 'svg' === tag ) {
			const text = svg( e );
			out[ n ] = await once( text, async () => {
				const img = await load( `data:image/svg+xml;charset=utf-8,${ encodeURIComponent( text ) }` );
				return { src: '', sig: img ? taken( () => pen.drawImage( img, 0, 0, side, side ) ) : 'unread' };
			} );
			return;
		}
		if ( 'img' === tag ) {
			const src = e.currentSrc || e.src;
			out[ n ] = e.naturalWidth ? await once( src, async () => ( { src: file( src ), sig: taken( () => pen.drawImage( e, 0, 0, side, side ) ) } ) ) : { src: file( src ), sig: '' };
			return;
		}
		const back = /url\("?([^")]+)"?\)/.exec( getComputedStyle( e ).backgroundImage )?.[ 1 ];
		if ( back ) {
			out[ n ] = await once( back, async () => {
				const img = await load( back );
				return { src: file( back ), sig: img ? taken( () => pen.drawImage( img, 0, 0, side, side ) ) : '' };
			} );
			return;
		}
		out[ n ] = { src: tag, sig: 'unread' };
	} ) );
	return out;
}

// How far two drawings are from one another: 0 the same, 1 black against white. A drawing no one could read is no answer (0).
export function apart( a, b ) {
	if ( 'unread' === a || 'unread' === b || a.length !== b.length ) {
		return a === b || 'unread' === a || 'unread' === b ? 0 : 1;
	}
	let sum = 0;
	for ( let i = 0; i < a.length; i++ ) {
		sum += Math.abs( parseInt( a[ i ], 16 ) - parseInt( b[ i ], 16 ) );
	}
	return sum / a.length / 15;
}
export const POINTS = SIDE * SIDE * 4;
