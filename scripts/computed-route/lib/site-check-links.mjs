// The internal-link check of a site check (site-check.mjs): every link a checked page carries to its own site answers 200 at the
// address it names. A redirect fails, although following it would load the page: the menu blocks compare a panel link's path
// with the current path (sgs/nav-bar-menu view.js), so a link to a redirecting address never marks its parent menu item
// current. The addresses a link writer takes are the site's own (lib/site-addresses.mjs).
import { pathKey } from './site-check-nav.mjs';

// Addresses that act when they are requested (basket, sign-out, nonce links) or are never a page: not requested.
const ACTS = /[?&](add-to-cart|remove_item|undo_item|_wpnonce|action=logout)\b|\/wp-admin(\/|$)|\/wp-login\.php|\/customer-logout(\/|\?|$)/;

// In-page: every link's resolved address and written href. Links in closed menus, panels and drawers are in the document too.
export function readLinksInPage() {
	return [ ...document.querySelectorAll( 'a[href]' ) ].map( ( a ) => ( { href: a.href, raw: a.getAttribute( 'href' ) } ) );
}

// The addresses to request, once each: [ { url, pages: [ page keys ] } ] from `pages` [ { key, links } ]. Kept: http(s) links
// to the site's own origin, without their fragment. Left out: a bare fragment, another origin, and an address that acts.
export function linkTargets( pages, base ) {
	const origin = new URL( base ).origin;
	const out = new Map();
	for ( const p of pages ) {
		for ( const l of p.links || [] ) {
			if ( ! l.raw || l.raw.startsWith( '#' ) || ! /^https?:/i.test( l.href ) ) {
				continue;
			}
			const u = new URL( l.href );
			u.hash = '';
			if ( u.origin !== origin || ACTS.test( u.href ) ) {
				continue;
			}
			const hit = out.get( u.href ) || { url: u.href, pages: [] };
			! hit.pages.includes( p.key ) && hit.pages.push( p.key );
			out.set( u.href, hit );
		}
	}
	return [ ...out.values() ];
}

// The check's items from the answers [ { url, pages, status, location, error } ], each requested without following redirects.
// `cart` and `checkout` are those pages' addresses: WooCommerce sends a checkout with an empty basket to the basket.
export function linkItems( answers, { base, cart = null, checkout = null } ) {
	return answers.map( ( a ) => {
		const subject = `link ${ a.url.slice( new URL( base ).origin.length ) || '/' }`;
		const on = `on ${ a.pages.slice( 0, 6 ).join( ', ' ) }${ a.pages.length > 6 ? ` and ${ a.pages.length - 6 } more` : '' }`;
		const redirect = a.status >= 300 && a.status < 400;
		const to = redirect && a.location ? new URL( a.location, a.url ).href : null;
		if ( to && checkout && cart && pathKey( a.url, base ) === pathKey( checkout, base ) && pathKey( to, base ) === pathKey( cart, base ) ) {
			return { status: 'n-a', subject, url: a.url, detail: `an empty basket sends the checkout to the basket; ${ on }` };
		}
		if ( 200 === a.status ) {
			return { status: 'pass', subject, url: a.url, detail: on };
		}
		const error = redirect ? `redirects (${ a.status }) to ${ to ?? 'an unnamed address' }: link the page's own address` : a.error || `HTTP ${ a.status }`;
		return { status: 'fail', subject, url: a.url, error, detail: on };
	} );
}
