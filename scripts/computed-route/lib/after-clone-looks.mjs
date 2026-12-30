// What a picture or an icon looks like, as a small drawing two pages can be compared by: the clone keeps a picture under another file name
// and size, and writes the same icon with other shapes, so neither the address nor the markup says whether the visitor sees the same thing.
const SIDE = 16;

// A sign written as a letter (+, ×, an arrow): one page writes it, the other draws it, and a visitor sees the same mark.
export const isMark = ( i ) => 'words' === i.kind && [ ...i.name ].length === 1 && ! /[\p{L}\p{N}\p{Sc}]/u.test( i.name );

// In the page: the drawings of window.__visitorSeen's elements, `wanted` a list of { n, turn, mark }: { [n]: { sig, src, ink } }. `ink` is the
// drawn mark itself, { w, h, sig }, without the empty room round it. `sig` is SIDE x SIDE points as one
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
	// The part of a drawing that has ink, turned as the page turns it: its size in page pixels, and its shape in 8 x 8 points of cover.
	const inkOf = ( paint, w, h, turn ) => {
		const big = document.createElement( 'canvas' );
		const s = Math.min( 6, 160 / Math.max( w, h, 1 ) );
		big.width = big.height = Math.ceil( Math.max( w, h ) * s * 1.5 );
		const g = big.getContext( '2d', { willReadFrequently: true } );
		g.translate( big.width / 2, big.height / 2 );
		g.rotate( turn * Math.PI / 180 );
		g.scale( s, s );
		try {
			paint( g );
			const p = g.getImageData( 0, 0, big.width, big.height ).data;
			let [ l, t, R, b ] = [ 1e9, 1e9, -1, -1 ];
			for ( let i = 3, k = 0; i < p.length; i += 4, k++ ) {
				if ( p[ i ] > 80 ) {
					const [ x, y ] = [ k % big.width, Math.floor( k / big.width ) ];
					[ l, t, R, b ] = [ Math.min( l, x ), Math.min( t, y ), Math.max( R, x ), Math.max( b, y ) ];
				}
			}
			if ( R < 0 ) {
				return null;
			}
			const small = document.createElement( 'canvas' );
			small.width = small.height = 8;
			const q = small.getContext( '2d', { willReadFrequently: true } );
			q.imageSmoothingQuality = 'high';
			q.drawImage( big, l, t, R - l + 1, b - t + 1, 0, 0, 8, 8 );
			return { w: +( ( R - l + 1 ) / s ).toFixed( 1 ), h: +( ( b - t + 1 ) / s ).toFixed( 1 ), sig: [ ...q.getImageData( 0, 0, 8, 8 ).data ].filter( ( _, i ) => 3 === i % 4 ).map( ( v ) => Math.round( v / 17 ).toString( 16 ) ).join( '' ) };
		} catch {
			return null;
		}
	};
	// Where the picture itself lies in an element it does not fill: its size, and how far its middle is from the element's. Null where it fills it,
	// to the whole pixel a browser rounds a picture's own size down to.
	const lies = ( e, natural, back ) => {
		const c = getComputedStyle( e );
		const v = ( p ) => parseFloat( c[ p ] ) || 0;
		const edge = ( s, inside ) => v( `border${ s }Width` ) + ( inside ? v( `padding${ s }` ) : 0 );
		const [ l, t, r, b ] = [ 'Left', 'Top', 'Right', 'Bottom' ].map( ( s ) => edge( s, ! back ) );
		const [ W, H ] = [ e.offsetWidth - l - r, e.offsetHeight - t - b ];
		const [ nw, nh ] = natural;
		if ( ! ( W > 1 && H > 1 && nw && nh ) ) {
			return null;
		}
		const how = back ? c.backgroundSize.split( ',' )[ 0 ] : c.objectFit;
		const by = ( k ) => [ nw * k, nh * k ];
		const inside = Math.min( W / nw, H / nh );
		let size = null;
		if ( 'contain' === how ) {
			size = by( inside );
		} else if ( 'none' === how ) {
			size = by( 1 );
		} else if ( 'scale-down' === how ) {
			size = by( Math.min( 1, inside ) );
		} else if ( back && 'cover' !== how ) {
			const [ a, z = 'auto' ] = how.split( ' ' );
			const long = ( x, room ) => ( 'auto' === x ? null : x.endsWith( '%' ) ? parseFloat( x ) * room / 100 : parseFloat( x ) );
			const [ w, h ] = [ long( a, W ), long( z, H ) ];
			size = null === w && null === h ? by( 1 ) : [ w ?? h * nw / nh, h ?? w * nh / nw ];
		}
		if ( ! size || size.some( ( x ) => ! ( x > 1 ) ) || ( size[ 0 ] > W - 1.01 && size[ 1 ] > H - 1.01 ) || ( back && ( size[ 0 ] < W - 1 && /^repeat(-x)?$/.test( c.backgroundRepeat ) || size[ 1 ] < H - 1 && /^repeat(-y)?$/.test( c.backgroundRepeat ) ) ) ) {
			return null;
		}
		const at = ( back ? c.backgroundPosition.split( ',' )[ 0 ] : c.objectPosition ).split( ' ' );
		const [ x, y ] = [ [ at[ 0 ], W - size[ 0 ] ], [ at[ 1 ] ?? '50%', H - size[ 1 ] ] ].map( ( [ p, spare ] ) => ( String( p ).endsWith( '%' ) ? parseFloat( p ) * spare / 100 : parseFloat( p ) || 0 ) );
		const seen = ( from, long, room ) => [ Math.max( 0, from ), Math.min( room, from + long ) ];
		const [ [ x0, x1 ], [ y0, y1 ] ] = [ seen( x, size[ 0 ], W ), seen( y, size[ 1 ], H ) ];
		return { w: x1 - x0, h: y1 - y0, dx: l + ( x0 + x1 ) / 2 - e.offsetWidth / 2, dy: t + ( y0 + y1 ) / 2 - e.offsetHeight / 2 };
	};
	const out = {};
	await Promise.all( wanted.map( async ( { n, turn, mark } ) => {
		const e = window.__visitorSeen?.[ n ];
		if ( ! e ) {
			return;
		}
		const tag = e.tagName.toLowerCase();
		// An element of the draft's own making draws the picture it holds inside itself.
		const held = 'img' === tag ? e : [ ...e.shadowRoot?.querySelectorAll( 'img' ) ?? [] ].find( ( i ) => i.naturalWidth && i.checkVisibility( { opacityProperty: true, visibilityProperty: true } ) );
		if ( mark ) {
			const c = getComputedStyle( e );
			const size = parseFloat( c.fontSize );
			out[ n ] = { ink: inkOf( ( g ) => {
				g.font = `${ c.fontStyle } ${ c.fontWeight } ${ c.fontSize } ${ c.fontFamily }`;
				g.textAlign = 'center';
				g.textBaseline = 'middle';
				g.fillText( mark, 0, 0 );
			}, size * 1.3, size * 1.3, turn ) };
			return;
		}
		if ( 'svg' === tag ) {
			const text = svg( e );
			const { width, height } = getComputedStyle( e );
			const [ w, h ] = [ parseFloat( width ) || 1, parseFloat( height ) || 1 ];
			out[ n ] = await once( `${ text }${ turn }`, async () => {
				const img = await load( `data:image/svg+xml;charset=utf-8,${ encodeURIComponent( text ) }` );
				return { src: '', sig: img ? taken( () => pen.drawImage( img, 0, 0, side, side ) ) : 'unread', ink: img ? inkOf( ( g ) => g.drawImage( img, -w / 2, -h / 2, w, h ), w, h, turn ) : null };
			} );
			return;
		}
		if ( held ) {
			const src = held.currentSrc || held.src;
			out[ n ] = held.naturalWidth ? await once( src, async () => ( { src: file( src ), sig: taken( () => pen.drawImage( held, 0, 0, side, side ) ) } ) ) : { src: file( src ), sig: '' };
			out[ n ] = { ...out[ n ], lies: lies( held, [ held.naturalWidth, held.naturalHeight ], false ) };
			return;
		}
		const back = /url\("?([^")]+)"?\)/.exec( getComputedStyle( e ).backgroundImage )?.[ 1 ];
		if ( back ) {
			const { natural, ...drawn } = await once( `behind ${ back }`, async () => {
				const img = await load( back );
				return { src: file( back ), sig: img ? taken( () => pen.drawImage( img, 0, 0, side, side ) ) : '', natural: [ img?.naturalWidth, img?.naturalHeight ] };
			} );
			out[ n ] = { ...drawn, ...( natural[ 1 ] ? { ratio: +( natural[ 0 ] / natural[ 1 ] ).toFixed( 3 ) } : {} ), lies: lies( e, natural, true ) };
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
