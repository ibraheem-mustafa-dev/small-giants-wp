// The order confirmation's live address. It shows only at a real order's address, and a site run makes one test order and deletes it when
// it ends (lib/site-build-apply.mjs::testOrderPhp), while the walker config Fill writes keeps the address of the order that run made. A
// later run without Fill, and the clone ledger, therefore point the surface at an order of their own: a page read at a deleted order
// shows none of the template, and every element reads as missing.
import fs from 'node:fs';

export const ORDER_TEMPLATE = 'order-confirmation';

// Whether a surfaces.json entry is the order confirmation, read at an order's address.
export const isOrderSurface = ( entry ) => ORDER_TEMPLATE === entry?.target?.template && 'fill' === entry?.copy?.from;

// A walker config's text with its live url moved to `address` (the path and query of an order's page), the origin kept. Throws when the
// config names no live url, so a run never goes on with the old one.
export function withOrderAddress( text, address ) {
	const at = /(live: \{ url: )("(?:[^"\\]|\\.)*")/;
	const m = at.exec( text );
	if ( ! m ) {
		throw new Error( 'the walker config names no live url, so the order confirmation cannot be pointed at this run\'s order' );
	}
	return text.replace( at, ( all, head, url ) => head + JSON.stringify( new URL( address, JSON.parse( url ) ).href ) );
}

// Points each existing config file at the order's page. Returns the files written.
export function pointAtOrder( files, address ) {
	return files.filter( ( f ) => fs.existsSync( f ) ).map( ( f ) => {
		fs.writeFileSync( f, withOrderAddress( fs.readFileSync( f, 'utf8' ), address ) );
		return f;
	} );
}
