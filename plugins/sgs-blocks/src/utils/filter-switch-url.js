/**
 * The address a shop filter switch navigates to.
 *
 * WooCommerce holds the chosen terms of one attribute (`filter_<attribute>`) or of the tag filter (`tags`) in one query
 * parameter as a comma list, so a switch adds or removes only its own term and leaves any other chosen term in place.
 * Every filter change starts the list again at page 1: the page number (`paged`, and a `/page/N/` path segment) is dropped,
 * because a narrower list may have no page N.
 *
 * @package SGS\Blocks
 */

/**
 * The address for a switch turned on or off.
 *
 * @param {string}  href  The current address.
 * @param {string}  param The query parameter the switch controls.
 * @param {string}  term  The term the switch adds or removes.
 * @param {boolean} on    True to add the term, false to remove it.
 * @return {string} The new address.
 */
export function switchedUrl( href, param, term, on ) {
	const url = new URL( href );
	const terms = ( url.searchParams.get( param ) || '' )
		.split( ',' )
		.map( ( item ) => item.trim() )
		.filter( ( item ) => '' !== item && item !== term );
	if ( on ) {
		terms.push( term );
	}
	if ( terms.length ) {
		url.searchParams.set( param, terms.join( ',' ) );
	} else {
		url.searchParams.delete( param );
	}
	url.searchParams.delete( 'paged' );
	url.pathname = url.pathname.replace( /\/page\/\d+\/?$/, '/' );
	return url.toString();
}
