// The header item each page and product marks as its own (Spec 02 FR-2-60, R104): the post meta `sgs_nav_current_item` the menu blocks
// read when `markPageOwnItem` is on. The draft's marked label (sites/<client>/build/nav-current.json, written by `intake.mjs --nav-current`)
// is turned into the identifier of the item the site's header menu holds for it (menu-map.json `sites.<site>.items.header`, recorded by
// the site build's menu step), so the step runs after the menus are recorded: a whole build runs it right after it writes menu-map.json,
// and `site-build.mjs --nav-current [--apply]` runs it alone. A page is found by its row's recorded post id, a product by the
// `_sgs_draft_product` meta the catalogue step wrote. A meta that already holds the value is left; a label the menu holds no item for, a row
// with no post yet and a product not made yet are noted, never guessed. Written and read back with `apply`.
import { hasPost, rowKey } from './site-build-map.mjs';
import { NAV_CURRENT_META, headerItems, navCurrentValues, readNavCurrentFile } from './nav-current-item.mjs';

// The posts to look at: [ { kind, key, id | draftId, value } ].
export function navCurrentWork( { rows, values } ) {
	const idOf = Object.fromEntries( ( rows || [] ).filter( hasPost ).filter( ( r ) => Number.isInteger( r.id ) ).map( ( r ) => [ rowKey( r ), r.id ] ) );
	const pages = Object.entries( values.pages ).map( ( [ key, value ] ) => ( { kind: 'page', key, id: idOf[ key ] ?? null, value } ) );
	const products = Object.entries( values.products ).map( ( [ draftId, value ] ) => ( { kind: 'product', key: draftId, draftId, value } ) );
	return [ ...pages, ...products ];
}

// The PHP the step runs on the site (`wp eval`): reads each post's meta, writes it only with `apply`, reads it back.
export const navCurrentPhp = ( work, apply ) => `
$in = json_decode( base64_decode( '${ Buffer.from( JSON.stringify( { work, apply } ) ).toString( 'base64' ) }' ), true );
$out = array();
foreach ( $in['work'] as $w ) {
	$id = (int) ( $w['id'] ?? 0 );
	if ( 'product' === $w['kind'] ) {
		$found = get_posts( array( 'post_type' => 'product', 'post_status' => 'any', 'numberposts' => 1, 'fields' => 'ids', 'meta_key' => '_sgs_draft_product', 'meta_value' => $w['draftId'], 'suppress_filters' => true ) );
		$id = $found ? (int) $found[0] : 0;
	}
	if ( ! $id || ! get_post( $id ) ) {
		$out[] = array( 'kind' => $w['kind'], 'key' => $w['key'], 'state' => 'no-post', 'id' => 0 );
		continue;
	}
	$had = (string) get_post_meta( $id, '${ NAV_CURRENT_META }', true );
	$want = sanitize_text_field( (string) $w['value'] );
	$state = $had === $want ? 'same' : 'write';
	if ( 'write' === $state && $in['apply'] ) {
		update_post_meta( $id, '${ NAV_CURRENT_META }', $want );
		$state = (string) get_post_meta( $id, '${ NAV_CURRENT_META }', true ) === $want ? 'written' : 'stuck';
	}
	$out[] = array( 'kind' => $w['kind'], 'key' => $w['key'], 'state' => $state, 'id' => $id, 'had' => $had );
}
echo wp_json_encode( $out );`;

const run = ( runPhp, work, apply ) => {
	const text = String( runPhp( navCurrentPhp( work, apply ) ) );
	const start = text.indexOf( '[' );
	if ( start < 0 ) {
		throw new Error( `the nav-current step printed no JSON: ${ text.slice( 0, 300 ) }` );
	}
	return JSON.parse( text.slice( start ) );
};

// Runs the step; returns the exit code (0 done or nothing to do, 1 a write that did not stick).
export function runNavCurrent( { repo, client, site, rows, runPhp, apply, log = console.log, error = console.error } ) {
	const file = readNavCurrentFile( repo, client );
	if ( ! Object.keys( file.pages ).length && ! Object.keys( file.products ).length ) {
		log( 'nav current: the draft marks no header item as a page\'s own' );
		return 0;
	}
	const { missing, ...values } = navCurrentValues( { file, items: headerItems( { repo, client, site } ) } );
	missing.forEach( ( m ) => log( `note: ${ m }` ) );
	const work = navCurrentWork( { rows, values } );
	work.filter( ( w ) => 'page' === w.kind && ! w.id ).forEach( ( w ) => log( `note: page ${ w.key } has no post on this site yet, so its own menu item waits for the build that makes it` ) );
	const asked = work.filter( ( w ) => 'product' === w.kind || w.id );
	if ( ! asked.length ) {
		log( 'nav current: nothing to write' );
		return 0;
	}
	const before = run( runPhp, asked, false );
	before.filter( ( r ) => 'no-post' === r.state ).forEach( ( r ) => log( `note: ${ r.kind } ${ r.key } has no post on this site yet, so its own menu item waits for the step that makes it` ) );
	const todo = before.filter( ( r ) => 'write' === r.state );
	todo.forEach( ( r ) => log( `nav current: ${ r.kind } ${ r.key } (post ${ r.id }): "${ r.had }" -> ${ asked.find( ( w ) => w.kind === r.kind && w.key === r.key ).value }` ) );
	if ( ! todo.length ) {
		log( `nav current: ${ before.filter( ( r ) => 'same' === r.state ).length } post(s) already hold their own menu item` );
		return 0;
	}
	if ( ! apply ) {
		log( `nav current: ${ todo.length } post(s) to write (dry run: re-run with --apply)` );
		return 0;
	}
	const after = run( runPhp, asked, true );
	const stuck = after.filter( ( r ) => 'stuck' === r.state );
	if ( stuck.length ) {
		error( `FAILED: ${ stuck.map( ( r ) => `${ r.kind } ${ r.key }` ).join( ', ' ) } still lack the meta after the write` );
		return 1;
	}
	log( `nav current: ${ after.filter( ( r ) => 'written' === r.state ).length } post(s) now hold their own menu item` );
	return 0;
}
