// The unsaved drawing (Spec 48 route-accuracy R6), the pure parts: what a drawing request carries, how two drawn pages are
// compared, which settings one tree holds that another does not, and which of a set of settings fail together. The page
// parts are lib/solve-drawing.mjs; the request is answered by scripts/local-wp/mu-plugins/sgs-unsaved-drawing.php.
import { gzipSync } from 'zlib';

const CHUNK = 6000;

// The request headers of a drawing: writes are [ { post, ref, attr, value } ], value null removing the setting.
export function drawingHeaders( writes ) {
	const packed = gzipSync( JSON.stringify( { writes } ) ).toString( 'base64' );
	return Object.fromEntries( Array.from( { length: Math.ceil( packed.length / CHUNK ) }, ( _, i ) => [ `x-sgs-drawing-${ i + 1 }`, packed.slice( i * CHUNK, ( i + 1 ) * CHUNK ) ] ) );
}

// Gives the documents of `url`'s own site a drawing's headers, on a page or a whole context. No other request carries them:
// a custom header breaks a third party's CORS check (a web font, a map) and would hand that host the trial settings.
export function carryDrawing( target, url, headers ) {
	const { origin } = new URL( url );
	return target.route( ( u ) => u.origin === origin, ( route ) => {
		const request = route.request();
		return route.fallback( 'document' === request.resourceType() ? { headers: { ...request.headers(), ...headers } } : {} );
	} );
}

// The post a surface builds into, as a drawing names it. target: surfaces.json's target.
export function postOf( target ) {
	if ( target.postId ) {
		return Number( target.postId );
	}
	return target.templatePart ? { type: 'wp_template_part', slug: target.templatePart } : { type: 'wp_template', slug: target.template };
}

// Whether a drawing shows a block's attribute change: only a block its own render.php prints does (a saved-HTML block
// shows nothing until it is saved). hasRender( slug ) answers whether the block has one.
export const drawable = ( block, hasRender ) => String( block ).startsWith( 'sgs/' ) && hasRender( String( block ).slice( 4 ) );

// The writes that turn the saved tree into the next one: every attribute that differs on a node with a ref. null removes.
export function treeWrites( saved, next, post, refOf ) {
	const nodes = ( tree, out = new Map() ) => {
		for ( const n of Array.isArray( tree ) ? tree : [ tree ] ) {
			const ref = n && refOf( n );
			ref && out.set( ref, n.attributes || {} );
			n?.innerBlocks && nodes( n.innerBlocks, out );
		}
		return out;
	};
	const was = nodes( saved );
	const writes = [];
	for ( const [ ref, attrs ] of nodes( next ) ) {
		const old = was.get( ref ) || {};
		for ( const attr of new Set( [ ...Object.keys( old ), ...Object.keys( attrs ) ] ) ) {
			JSON.stringify( old[ attr ] ) !== JSON.stringify( attrs[ attr ] ) && writes.push( { post, ref, attr, value: attrs[ attr ] ?? null } );
		}
	}
	return writes;
}

const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/g;
const UID = /\bsgs-([a-z0-9]+(?:-[a-z0-9]+)*?)-[0-9a-f]{8,12}\b/g;

// One page's HTML with what differs between two requests of one unchanged page taken out: nonces, the collected CSS file's
// name, each block style uid (a hash of the block's attributes) replaced by the order it first appears in among its kind, and
// each random item id (the editor gives a list item without one a new one at every save) by the order it first appears in. As
// lines.
export function drawnLines( html ) {
	const ids = new Map();
	const seen = new Map();
	const count = new Map();
	return String( html )
		.replace( /&#(\d+);/g, ( _, n ) => String.fromCodePoint( Number( n ) ) )
		.replace( /("(?:nonce|_wpnonce|restNonce|[a-zA-Z_]*[Nn]once)"\s*:\s*"|(?:nonce|_wpnonce)(?:=|" value="))[0-9a-f]{10}/g, '$1N' )
		.replace( /sgs-css\/[A-Za-z0-9_.-]+/g, 'sgs-css/H' )
		.replace( UUID, ( id ) => ids.get( id ) || ids.set( id, `uuid-U${ ids.size + 1 }` ).get( id ) )
		.replace( UID, ( uid, name ) => seen.get( uid ) || seen.set( uid, `sgs-${ name }-U${ count.set( name, ( count.get( name ) || 0 ) + 1 ).get( name ) }` ).get( uid ) )
		.replace( /></g, '>\n<' )
		.replace( /\}/g, '}\n' )
		.split( '\n' )
		.map( ( l ) => l.trim() )
		.filter( Boolean );
}

const STYLE = /(<style\b[^>]*>)([\s\S]*?)(<\/style>)/g;
const stylesOf = ( html ) => [ ...html.matchAll( STYLE ) ].map( ( m ) => m[ 2 ].replace( /\r\n?/g, '\n' ) );
const markupOf = ( html ) => html.replace( STYLE, '$1$3' );

// The CSS that turns the page `base` into the page `next`, as [ { from, to } ] whole <style> texts, `next`'s style uids
// written as the ones `base`'s elements carry. Null when more than CSS differs (markup, a class, the number of style
// elements), which only loading the page can show.
export function stylePatch( base, next, noise = new Set() ) {
	if ( linesDiffer( drawnLines( markupOf( base ) ), drawnLines( markupOf( next ) ), noise ).length ) {
		return null;
	}
	const [ a, b ] = [ markupOf( base ), markupOf( next ) ].map( ( h ) => [ ...h.matchAll( UID ) ].map( ( m ) => m[ 0 ] ) );
	const [ was, now ] = [ stylesOf( base ), stylesOf( next ) ];
	if ( a.length !== b.length || was.length !== now.length ) {
		return null;
	}
	const toBase = new Map( b.map( ( uid, i ) => [ uid, a[ i ] ] ) );
	const patch = now.map( ( text, i ) => ( { from: was[ i ], to: text.replace( UID, ( uid ) => toBase.get( uid ) || uid ) } ) ).filter( ( c ) => c.from !== c.to );
	// A uid no element and no rule of the base page knows would paint nothing there.
	const known = new Set( [ ...String( base ).matchAll( UID ) ].map( ( m ) => m[ 0 ] ) );
	return patch.every( ( c ) => ( c.to.match( UID ) || [] ).every( ( uid ) => known.has( uid ) ) ) ? patch : null;
}

const shape = ( line ) => line.replace( /[0-9a-f]*\d[0-9a-f]*/g, '#' );
const onlyIn = ( a, b ) => {
	const left = new Map();
	b.forEach( ( l ) => left.set( l, ( left.get( l ) || 0 ) + 1 ) );
	return a.filter( ( l ) => ! ( left.get( l ) > 0 && left.set( l, left.get( l ) - 1 ) ) );
};

// The line shapes that differ between two requests of one unchanged page (a time, a random value).
export const noiseOf = ( a, b ) => new Set( [ ...onlyIn( a, b ), ...onlyIn( b, a ) ].map( shape ) );

// The lines one drawn page has and the other lacks, noise left out. Empty: the same page (the same lines, in any order).
export const linesDiffer = ( a, b, noise = new Set() ) => [ ...onlyIn( a, b ), ...onlyIn( b, a ) ].filter( ( l ) => ! noise.has( shape( l ) ) );

// The fewest members of a failing set that still fail, for settings that each pass alone: halve the set; a half that fails
// holds the answer, else it takes members of both halves and each is narrowed with the other held. fails( list ) → boolean.
export async function failingTogether( set, fails ) {
	if ( set.length < 3 ) {
		return set;
	}
	const mid = Math.ceil( set.length / 2 );
	const [ a, b ] = [ set.slice( 0, mid ), set.slice( mid ) ];
	for ( const half of [ a, b ] ) {
		if ( half.length > 1 && await fails( half ) ) {
			return failingTogether( half, fails );
		}
	}
	const narrow = async ( part, held ) => {
		let left = part;
		while ( left.length > 1 ) {
			const first = left.slice( 0, Math.ceil( left.length / 2 ) );
			const rest = left.slice( first.length );
			if ( await fails( [ ...first, ...held ] ) ) {
				left = first;
			} else if ( await fails( [ ...rest, ...held ] ) ) {
				left = rest;
			} else {
				return left;
			}
		}
		return left;
	};
	const x = await narrow( a, b );
	const y = await narrow( b, x );
	return [ ...x, ...y ];
}
