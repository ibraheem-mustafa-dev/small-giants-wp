// What a site holds that the site build compares with the page map (Spec 48 FR-48-55), read in one `wp eval-file`:
// the posts the rows' ids name (a mega panel's with its section page), every post carrying a row key, the posts already holding an unbuilt row's type and
// slug, the classic menus with each one's site-build mark and each item's stored title, the theme's menu locations and
// page templates per post type, the front-page, posts-page, permalink and WooCommerce coming-soon options, and the three
// active-layout pointers (read only; they are written through `wp sgs <area> set-active`).
import { hasPost, rowKey, wpType } from './site-build-map.mjs';
import { COMING_SOON_OPTION } from './site-build-store-visible.mjs';

export const ROW_META = '_sgs_site_build_row';
export const TREE_META = '_sgs_site_build_tree';
// The hash of the post_content the site build's own save produced: a later difference is a person's edit, which a rebuild never overwrites.
export const CONTENT_META = '_sgs_site_build_content';
// The title, slug and parent the site build last set on a post (JSON): a later difference from it is a person's change,
// which the site build reports and leaves; a post without it (built before the record existed) keeps all three, reported
// and left, until `wp post meta update <id> _sgs_site_build_fields '{}'` lets the page map win (FR-48-55, on a rerun).
export const FIELDS_META = '_sgs_site_build_fields';
// A mega panel's Section page (Sgs_Mega_Menu_CPT::META_SECTION_PAGE): the page id every item opening it links to.
export const SECTION_META = '_sgs_mega_section_page';
// The term meta a menu the site build made carries (its page-map menu name); a same-slug menu without it is not reused.
export const MENU_META = '_sgs_site_build_menu';
// The option holding the hash of the tree each site-owned template copy was built from (template slug -> hash): the
// next run rebuilds a copy only when its tree changed, and a saved copy not recorded here is another author's.
export const TEMPLATE_OPTION = 'sgs_site_build_templates';
// The same for a template copy's saved content (template slug -> hash of its content).
export const TEMPLATE_CONTENT_OPTION = 'sgs_site_build_template_content';
// The WooCommerce page options part 6 sets, and the page-map role each one takes.
export const WOO_OPTIONS = [ 'woocommerce_shop_page_id', 'woocommerce_cart_page_id', 'woocommerce_checkout_page_id', 'woocommerce_myaccount_page_id' ];

// The WooCommerce role (a statePhp `wooDefaults` key) each page option names.
export const WOO_ROLE = { woocommerce_shop_page_id: 'shop', woocommerce_cart_page_id: 'cart', woocommerce_checkout_page_id: 'checkout', woocommerce_myaccount_page_id: 'myaccount' };

// Whether a post's content is still what WooCommerce wrote into its own page for one role: empty, a
// `[woocommerce_*]` shortcode (alone or in a shortcode block), or exactly that role's default content the installed
// WooCommerce generates (`roleDefault`, read on the site by statePhp: its cart and checkout blocks carry core blocks of
// WooCommerce's own inside them), compared with whitespace runs collapsed. Only when the role has no known default
// does WooCommerce's block markup holding no block of anyone else's count as its own. Unknown content (null) is never
// the default.
const squash = ( s ) => String( s ).replace( /\s+/g, ' ' ).trim();
export function isWooDefaultContent( content, roleDefault = null ) {
	if ( 'string' !== typeof content ) {
		return false;
	}
	const known = 'string' === typeof roleDefault && '' !== roleDefault.trim();
	if ( known && squash( roleDefault ) === squash( content ) ) {
		return true;
	}
	// A shortcode block around WooCommerce's shortcode is how its installer writes the My account page.
	const text = content.replace( /<!--\s+\/?wp:shortcode\s*-->/g, '' ).trim();
	if ( '' === text || /^\[woocommerce_[a-z_]+[^\]]*\]$/.test( text ) ) {
		return true;
	}
	if ( known ) {
		return false;
	}
	const blocks = [ ...text.matchAll( /<!--\s+\/?wp:([a-z0-9-]+\/[a-z0-9-]+)/g ) ].map( ( m ) => m[ 1 ] );
	const stripped = text.replace( /<!--[\s\S]*?-->/g, '' ).replace( /<[^>]*>/g, '' ).trim();
	return blocks.length > 0 && blocks.every( ( b ) => b.startsWith( 'woocommerce/' ) ) && '' === stripped;
}

// The PHP that appends the site's classic menus to $out['menus'] (the one read of them: statePhp below, and lib/skeleton-live-menus.mjs
// with `items: false`, which needs only each menu's id and slug and so leaves out the item lookups). Each entry is
// { id, slug, name, owner: the site build's mark on it, items }.
export function menusPhp( { items = true } = {} ) {
	return `foreach ( wp_get_nav_menus() as $m ) {
	$items = array();${ items ? `
	foreach ( (array) wp_get_nav_menu_items( $m->term_id, array( 'post_status' => 'any' ) ) as $it ) {
		$items[] = array(
			'id' => (int) $it->ID, 'title' => (string) get_post_field( 'post_title', $it->ID ), 'shown' => (string) $it->title, 'object' => (string) $it->object,
			'objectId' => (int) $it->object_id, 'type' => (string) $it->type, 'parent' => (int) $it->menu_item_parent,
			'order' => (int) $it->menu_order, 'description' => (string) $it->description, 'url' => (string) get_post_meta( $it->ID, '_menu_item_url', true ), 'invalid' => ! empty( $it->_invalid ),
		);
	}` : '' }
	$out['menus'][] = array( 'id' => (int) $m->term_id, 'slug' => $m->slug, 'name' => $m->name, 'owner' => (string) get_term_meta( $m->term_id, '${ MENU_META }', true ), 'items' => $items );
}`;
}

// The rows' facts go in as base64 JSON, so no slug or title can break out of the PHP string.
export function statePhp( rows ) {
	const input = {
		ids: rows.filter( hasPost ).map( ( r ) => r.id ).filter( ( id ) => Number.isInteger( id ) ),
		types: [ ...new Set( rows.filter( hasPost ).map( wpType ) ) ],
		keys: rows.filter( hasPost ).map( rowKey ),
		unbuilt: rows.filter( ( r ) => hasPost( r ) && ! Number.isInteger( r.id ) ).map( ( r ) => ( { key: rowKey( r ), type: wpType( r ), slug: r.slug } ) ),
	};
	return `
$in = json_decode( base64_decode( '${ Buffer.from( JSON.stringify( input ) ).toString( 'base64' ) }' ), true );
$ids = $in['ids'];
$types = $in['types'];
$keys = $in['keys'];
$post = function ( $id ) {
	$p = get_post( (int) $id );
	if ( ! $p ) {
		return null;
	}
	return array(
		'id' => (int) $p->ID, 'type' => $p->post_type, 'slug' => $p->post_name, 'title' => $p->post_title,
		'status' => $p->post_status, 'parent' => (int) $p->post_parent, 'template' => (string) get_page_template_slug( $p ),
		'rowKey' => (string) get_post_meta( $p->ID, '${ ROW_META }', true ), 'treeHash' => (string) get_post_meta( $p->ID, '${ TREE_META }', true ),
			'contentHash' => hash( 'sha256', $p->post_content ), 'builtContentHash' => (string) get_post_meta( $p->ID, '${ CONTENT_META }', true ),
			'builtFields' => json_decode( (string) get_post_meta( $p->ID, '${ FIELDS_META }', true ), true ),
			'content' => '' === (string) get_post_meta( $p->ID, '${ ROW_META }', true ) ? $p->post_content : null,
		'sectionPage' => (int) get_post_meta( $p->ID, '${ SECTION_META }', true ),
	);
};
$out = array( 'posts' => array(), 'marked' => array(), 'menus' => array() );
$marked = get_posts( array( 'post_type' => $types, 'post_status' => array( 'publish', 'draft', 'pending', 'private', 'future' ), 'numberposts' => -1, 'meta_key' => '${ ROW_META }', 'fields' => 'ids' ) );
$held_ids = array();
foreach ( $in['unbuilt'] as $u ) {
	$held_ids = array_merge( $held_ids, get_posts( array( 'post_type' => $u['type'], 'name' => $u['slug'], 'post_status' => array( 'publish', 'draft', 'pending', 'private', 'future' ), 'numberposts' => -1, 'fields' => 'ids' ) ) );
}
foreach ( array_unique( array_merge( $ids, $marked, $held_ids ) ) as $id ) {
	$out['posts'][ (string) $id ] = $post( $id );
}
foreach ( $marked as $id ) {
	$k = (string) get_post_meta( $id, '${ ROW_META }', true );
	if ( in_array( $k, $keys, true ) ) {
		$out['marked'][ $k ][] = (int) $id;
	}
}
$out['holders'] = array();
foreach ( $in['unbuilt'] as $u ) {
	$held = get_posts( array( 'post_type' => $u['type'], 'name' => $u['slug'], 'post_status' => array( 'publish', 'draft', 'pending', 'private', 'future' ), 'numberposts' => -1, 'fields' => 'ids' ) );
	if ( $held ) {
		$out['holders'][ $u['key'] ] = array_map( 'intval', $held );
	}
}
${ menusPhp() }
$out['locations'] = (object) get_nav_menu_locations();
$out['registeredLocations'] = array_keys( get_registered_nav_menus() );
$out['templates'] = array();
foreach ( $types as $t ) {
	$out['templates'][ $t ] = array_values( array_unique( array_merge( array_keys( wp_get_theme()->get_page_templates( null, $t ) ), wp_list_pluck( get_block_templates( array( 'post_type' => $t ), 'wp_template' ), 'slug' ) ) ) );
}
$out['options'] = array();
foreach ( array( 'show_on_front', 'page_on_front', 'page_for_posts', 'permalink_structure', '${ COMING_SOON_OPTION }', ${ WOO_OPTIONS.map( ( o ) => `'${ o }'` ).join( ', ' ) } ) as $o ) {
	$out['options'][ $o ] = (string) get_option( $o );
}
// The page contents the installed WooCommerce's page creation writes, by role, after its woocommerce_create_pages
// filter (which plugins use: sgs-blocks' Account_Pages::add_pages gives My account its sgs/account block): the cart and
// checkout block contents (protected on WC_Install, so read by reflection) and the account shortcode, each with the
// name and title WooCommerce's own array carries, run through that filter as WC_Install::create_pages does.
// isWooDefaultContent compares a held page against its own role's content only.
$out['wooDefaults'] = array();
$pages = array();
if ( class_exists( 'WC_Install' ) ) {
	$made = function ( $m ) {
		if ( ! method_exists( 'WC_Install', $m ) ) {
			return '';
		}
		$r = new ReflectionMethod( 'WC_Install', $m );
		$r->setAccessible( true );
		return (string) $r->invoke( null );
	};
	$pages = apply_filters( 'woocommerce_create_pages', array(
		'shop'      => array( 'name' => _x( 'shop', 'Page slug', 'woocommerce' ), 'title' => _x( 'Shop', 'Page title', 'woocommerce' ), 'content' => '' ),
		'cart'      => array( 'name' => _x( 'cart', 'Page slug', 'woocommerce' ), 'title' => _x( 'Cart', 'Page title', 'woocommerce' ), 'content' => $made( 'get_cart_block_content' ) ),
		'checkout'  => array( 'name' => _x( 'checkout', 'Page slug', 'woocommerce' ), 'title' => _x( 'Checkout', 'Page title', 'woocommerce' ), 'content' => $made( 'get_checkout_block_content' ) ),
		'myaccount' => array( 'name' => _x( 'my-account', 'Page slug', 'woocommerce' ), 'title' => _x( 'My account', 'Page title', 'woocommerce' ), 'content' => '<!-- wp:shortcode -->[woocommerce_my_account]<!-- /wp:shortcode -->' ),
	) );
	foreach ( array( 'cart', 'checkout', 'myaccount' ) as $role ) {
		$p = is_array( $pages ) && isset( $pages[ $role ] ) && is_array( $pages[ $role ] ) ? $pages[ $role ] : array();
		if ( isset( $p['content'] ) && '' !== (string) $p['content'] ) {
			$out['wooDefaults'][ $role ] = (string) $p['content'];
		}
	}
}
$out['wooDefaults'] = (object) $out['wooDefaults'];
// The titles that same creation gives the pages, by role: a page still holding one was titled by the install, not by a person.
$out['wooTitles'] = array();
foreach ( array( 'shop', 'cart', 'checkout', 'myaccount' ) as $role ) {
	$t = isset( $pages[ $role ]['title'] ) ? (string) $pages[ $role ]['title'] : '';
	if ( '' !== $t ) {
		$out['wooTitles'][ $role ] = $t;
	}
}
$out['wooTitles'] = (object) $out['wooTitles'];
$out['templateHashes'] = (object) (array) get_option( '${ TEMPLATE_OPTION }', array() );
$out['templateSaved'] = (object) (array) get_option( '${ TEMPLATE_CONTENT_OPTION }', array() );
$out['customTemplates'] = array();
$out['templateContent'] = array();
$out['templateIds'] = array();
foreach ( get_block_templates( array(), 'wp_template' ) as $t ) {
	if ( 'custom' === $t->source ) {
		$out['customTemplates'][] = $t->slug;
		$out['templateIds'][ $t->slug ] = (int) $t->wp_id;
		$out['templateContent'][ $t->slug ] = hash( 'sha256', (string) $t->content );
	}
}
$out['templateContent'] = (object) $out['templateContent'];
$out['templateIds'] = (object) $out['templateIds'];
$out['pointers'] = array();
$out['pointerKeys'] = array();
foreach ( array( 'header', 'footer', 'drawer' ) as $a ) {
	$out['pointers'][ $a ] = (int) get_option( 'sgs_active_' . $a . '_cpt_id', 0 );
	$out['pointerKeys'][ $a ] = $out['pointers'][ $a ] ? (string) get_post_meta( $out['pointers'][ $a ], '${ ROW_META }', true ) : '';
}
echo wp_json_encode( $out );
`;
}

// The state, from a runner that executes PHP on the site (lib/calibration-refs.mjs::wpEvalRunner).
export function readState( runPhp, rows ) {
	const text = String( runPhp( statePhp( rows ) ) );
	const start = text.indexOf( '{' );
	if ( start < 0 ) {
		throw new Error( `the site state read printed no JSON: ${ text.slice( 0, 300 ) }` );
	}
	return JSON.parse( text.slice( start ) );
}
