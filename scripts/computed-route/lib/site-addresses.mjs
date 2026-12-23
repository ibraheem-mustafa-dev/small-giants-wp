// The address the built site gives each page, shop and post row of the page map, recorded in the row (`address`) so a link
// writer takes the site's own permalink (lib/fill-route.mjs::permalinkOf) instead of one worked out from the map: a
// published page keeps the parent it has on the site (lib/site-build-plan.mjs), which the map need not name, and a link to
// the flat address redirects. The site build records them after it writes, and site-run before its stages.
import { hasPost, readIdsSite, readPageMap, rowKey, rowsForSite, writeAddresses } from './site-build-map.mjs';

const ADDRESSED = [ 'page', 'shop', 'post' ];

// Prints { <id>: the root-relative permalink of that post, or '' where it is not published or permalinks are plain }.
export function addressesPhp( ids ) {
	return `
$out = array();
foreach ( json_decode( base64_decode( '${ Buffer.from( JSON.stringify( ids ) ).toString( 'base64' ) }' ), true ) as $id ) {
	$p = get_post( (int) $id );
	$link = $p && 'publish' === $p->post_status ? wp_make_link_relative( get_permalink( $p ) ) : '';
	$out[ (string) $id ] = false === strpos( $link, '?' ) ? $link : '';
}
echo wp_json_encode( (object) $out );
`;
}

// Reads the addresses of the rows that hold an id on `site` and writes them into the page map at `mapFile`. `runPhp` runs
// PHP on the site (lib/calibration-refs.mjs::wpEvalRunner); `targets` is calibration-targets.json. A page map whose ids are
// another site's is left as it is. Returns the row keys whose address changed.
export function recordAddresses( { mapFile, site, targets = {}, runPhp } ) {
	const rows = rowsForSite( readPageMap( mapFile ), readIdsSite( mapFile ), site, targets )
		.filter( ( r ) => hasPost( r ) && ADDRESSED.includes( r.postType ) && Number.isInteger( r.id ) );
	if ( ! rows.length ) {
		return [];
	}
	const text = String( runPhp( addressesPhp( rows.map( ( r ) => r.id ) ) ) );
	const start = text.indexOf( '{' );
	if ( start < 0 ) {
		throw new Error( `the page address read printed no JSON: ${ text.slice( 0, 300 ) }` );
	}
	const links = JSON.parse( text.slice( start ) );
	return writeAddresses( mapFile, Object.fromEntries( rows.map( ( r ) => [ rowKey( r ), links[ r.id ] || null ] ) ) );
}
