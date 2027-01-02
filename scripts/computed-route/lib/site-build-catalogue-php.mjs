// The PHP the catalogue step of the site build runs through `wp eval-file -` (lib/site-build-catalogue.mjs, Spec 48
// FR-48-92): one read of what the site holds for each catalogue product, and one write that creates or completes them.
// Every value reaches the PHP as base64 JSON, so no shell quoting touches it. The WooCommerce calls follow the client
// seed that preceded this step (find a product by SKU, find-or-create a global attribute and register its taxonomy in
// this process, find-or-create terms by name, variations keyed by their attribute values, sync the parent, publish last
// so the product preflight gate sees the variations and image). A product the route made (its SKU is the catalogue's own,
// `sgs-draft-*`) is brought into line with its record: its choices and their terms, its prices and the variations it lacks,
// each variation the record does not have trashed, or set private when an order holds it (lib/site-build-catalogue-axes.mjs). A product left with no image gets the photo-to-come
// image (the catalogue image keyed PHOTO_TO_COME) and `_sgs_photo_to_come`, which goes once it shows another image.
import { VARIATION_TEXT_APPLY_PHP, VARIATION_TEXT_STATE_PHP } from './site-build-catalogue-variation-texts.mjs';
import { SKU_PREFIX } from './catalogue-read.mjs';
import { categoryApplyPhp, categoryStatePhp, facetApplyPhp, facetStatePhp } from './site-build-catalogue-facets.mjs';
import { brandApplyPhp, brandStatePhp } from './site-build-catalogue-brands.mjs';
import { leftoverApplyPhp, leftoverStatePhp } from './site-build-catalogue-leftovers.mjs';
import { PICTURE_PHP } from './catalogue-picture.mjs';

// Each attribute's `variesBy` goes on its terms as `_sgs_variesby_value` when they have none; a held product (no
// variesBy axis, the step's `hold`) is never published.
// The photo-to-come image's key among the catalogue images (lib/site-build-catalogue.mjs::catalogueImages).
export const PHOTO_TO_COME = 'photo-to-come';

const b64 = ( v ) => Buffer.from( JSON.stringify( v ) ).toString( 'base64' );

// The PHP helpers both runs share.
const HELPERS = `
${ PICTURE_PHP }// A product category's term id as WordPress finds the term when a product is given it by name (term_exists: the slug, then the
// name, case-insensitively), 0 when there is none; and the catalogue categories a product lacks, compared by that id.
$sgs_cat_id = function ( $name ) {
	$f = term_exists( (string) $name, 'product_cat' );
	return $f ? (int) ( is_array( $f ) ? $f['term_id'] : $f ) : 0;
};
// A product's category names, the site's default category left out unless the catalogue record names it (a default renamed to one
// of the draft's categories is the product's own).
$sgs_cat_names = function ( $id, $names ) use ( &$sgs_cat_id ) {
	$default = (int) get_option( 'default_product_cat' );
	$named = in_array( $default, array_map( $sgs_cat_id, (array) $names ), true );
	$got = wp_get_object_terms( $id, 'product_cat', array( 'fields' => 'names', 'exclude' => $named ? array() : array( $default ) ) );
	return is_wp_error( $got ) ? array() : $got;
};
$sgs_cat_lack = function ( $id, $names ) use ( $sgs_cat_id ) {
	$have = wp_get_object_terms( $id, 'product_cat', array( 'fields' => 'ids' ) );
	$have = is_wp_error( $have ) ? array() : array_map( 'intval', $have );
	return array_values( array_filter( (array) $names, fn( $n ) => ! in_array( $sgs_cat_id( $n ), $have, true ) ) );
};
$sgs_is_fixture = function ( $id ) {
	return '' !== (string) get_post_meta( $id, '_sgs_cr_fixture', true ) || '' !== (string) get_post_meta( $id, '_sgs_fixture', true ) || 0 === strpos( (string) get_post_meta( $id, '_sku', true ), 'sgs-fixture-' );
};
$sgs_find = function ( $p ) {
	$id = (int) wc_get_product_id_by_sku( $p['sku'] );
	if ( $id ) { return array( $id, 'sku' ); }
	$by_meta = get_posts( array( 'post_type' => 'product', 'post_status' => 'any', 'numberposts' => 1, 'fields' => 'ids', 'meta_key' => '_sgs_draft_product', 'meta_value' => $p['draftId'], 'suppress_filters' => true ) );
	if ( $by_meta ) { return array( (int) $by_meta[0], 'draft id' ); }
	$by_slug = get_page_by_path( $p['slug'], OBJECT, 'product' );
	return $by_slug ? array( (int) $by_slug->ID, 'slug' ) : array( 0, '' );
};
// Whether an attachment has its file on disk: a row copied from another site (a mirror) can lack it, and a product pointing at
// it shows a broken image. An attachment with no file is never matched, so the image is made again; the ids skipped for that
// are kept in $sgs_nofile for the caller to report.
$sgs_file_exists = function ( $id ) {
	$file = $id ? get_attached_file( (int) $id ) : '';
	return $file && file_exists( $file );
};
$sgs_nofile = array();
$sgs_attachment = function ( $img ) use ( $sgs_file_exists, &$sgs_nofile ) {
	global $wpdb;
	if ( ! empty( $img['url'] ) ) {
		$ids = (array) $wpdb->get_col( $wpdb->prepare( "SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key = '_sgs_draft_image_source' AND meta_value = %s ORDER BY post_id ASC", $img['url'] ) );
		if ( ! empty( $img['stem'] ) ) {
			$stem = $wpdb->esc_like( $img['stem'] ) . '.%';
			$ids = array_merge( $ids, (array) $wpdb->get_col( $wpdb->prepare( "SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key = '_wp_attached_file' AND ( meta_value LIKE %s OR meta_value LIKE %s ) ORDER BY post_id ASC", $stem, '%/' . $stem ) ) );
		}
	} else {
		$ids = (array) $wpdb->get_col( $wpdb->prepare( "SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key = '_sgs_draft_asset' AND meta_value = %s ORDER BY post_id ASC", $img['sha'] ) );
		$like = '%/' . $wpdb->esc_like( $img['name'] );
		$ids = array_merge( $ids, (array) $wpdb->get_col( $wpdb->prepare( "SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key = '_wp_attached_file' AND ( meta_value = %s OR meta_value LIKE %s ) ORDER BY post_id ASC", $img['name'], $like ) ) );
	}
	foreach ( array_unique( array_map( 'intval', $ids ) ) as $id ) {
		if ( $sgs_file_exists( $id ) ) { return $id; }
		$sgs_nofile[] = $id;
	}
	return 0;
};
// Whether an order holds a variation: an order line records it as _variation_id item meta (the order items tables are the
// same under HPOS and legacy storage), which is what WooCommerce reads a line's variation from.
$sgs_ordered = function ( $vid ) {
	global $wpdb;
	return (bool) $wpdb->get_var( $wpdb->prepare( "SELECT order_item_id FROM {$wpdb->prefix}woocommerce_order_itemmeta WHERE meta_key = '_variation_id' AND meta_value = %d LIMIT 1", $vid ) );
};
$sgs_variesby = function ( $value ) {
	return class_exists( '\\SGS\\Blocks\\Configurator_Meta' ) ? \\SGS\\Blocks\\Configurator_Meta::sanitize_variesby( $value ) : (string) $value;
};
`;

// PHP: `$sgs_adds( $product )` is true where one press of sgs/button's add-to-basket setting adds the product with its default
// choices (sgs-blocks includes/helpers-cart-panel-extras.php::sgs_cart_empty_product).
export const ONE_PRESS_PHP = `if ( ! function_exists( 'sgs_cart_empty_product' ) && defined( 'SGS_BLOCKS_PATH' ) ) { require_once SGS_BLOCKS_PATH . 'includes/helpers-cart-panel-extras.php'; }
$sgs_adds = static function ( $product ) { return $product && function_exists( 'sgs_cart_empty_product' ) && sgs_cart_empty_product( $product )['add_id'] > 0; };`;

// The read: per product { draftId, id, how, fixture, type, status, sku, price, image, gallery, categories (the default category
// left out), categoryLack (the catalogue categories `$in` gives it that it does not hold, by term id), brand, rrp, code (`_sgs_code`), texts (the product page's per-product meta keys the catalogue holds a text for, each with the meta's value), shortDescription (the product's short description, empty for none),
// draftMeta, photoToCome (the `_sgs_photo_to_come` marker), menuOrder, card (the four `_sgs_card_*` metas: badge, note, label, action), attributes (pa_ slugs), variesBy (per attribute taxonomy,
// the `_sgs_variesby_value` of each of the product's terms, '' for none, as the preflight reads it), variations (SKUs),
// permalink, facets (per facet slug, its term names), variationAttributes (the attribute taxonomies that are a choice),
// attributeTerms (per attribute taxonomy, the product's term names) and, for a product with the route's SKU prefix,
// variationRows (each variation: id, sku, status, options per attribute taxonomy as a term slug, price: its regular price, ordered: an order holds it) }, every image's attachment id, whether the product card shows the
// photo-to-come attachment as a photo (includes/product-card-no-photo.php::sgs_product_card_has_real_image; null when the
// site lacks it or the attachment), every facet's attribute (lib/site-build-catalogue-facets.mjs) and the site's
// WooCommerce facts (active, product base, the brand taxonomy, active plugins), the draft's brand terms the site holds
// (lib/site-build-catalogue-brands.mjs) and the retired calibration's records (lib/site-build-catalogue-leftovers.mjs).
// `catalogue` gives the facets and brands.
export function catalogueStatePhp( products, images, catalogue = {} ) {
	return `$in = json_decode( base64_decode( '${ b64( products ) }' ), true );
$imgs = json_decode( base64_decode( '${ b64( images ) }' ), true );
if ( ! class_exists( 'WooCommerce' ) ) { echo wp_json_encode( array( 'woocommerce' => false ) ); return; }
${ HELPERS }
${ ONE_PRESS_PHP }
${ facetStatePhp( catalogue ) }
${ categoryStatePhp( catalogue ) }
${ brandStatePhp( catalogue ) }
${ leftoverStatePhp() }
$out = array();
foreach ( $in as $p ) {
	list( $id, $how ) = $sgs_find( $p );
	$row = array( 'draftId' => $p['draftId'], 'id' => $id, 'how' => $how );
	if ( $id ) {
		$wc = wc_get_product( $id );
		$attrs = array();
		$vb = array();
		$vattrs = array();
		$aterms = array();
		foreach ( $wc ? $wc->get_attributes() : array() as $tax => $a ) {
			$attrs[] = (string) $tax;
			if ( $a->get_variation() ) { $vattrs[] = (string) $tax; }
			if ( taxonomy_exists( $tax ) ) {
				$aterms[ $tax ] = array_values( wc_get_product_terms( $id, $tax, array( 'fields' => 'names' ) ) );
				$vb[ $tax ] = array();
				foreach ( wc_get_product_terms( $id, $tax, array( 'fields' => 'ids' ) ) as $tid ) { $vb[ $tax ][] = $sgs_variesby( get_term_meta( $tid, '_sgs_variesby_value', true ) ); }
			}
		}
		$vars = array();
		foreach ( $wc ? $wc->get_children() : array() as $vid ) { $vars[] = (string) get_post_meta( $vid, '_sku', true ); }
		$rows = array();
		if ( $wc && $wc->is_type( 'variable' ) && 0 === strpos( (string) get_post_meta( $id, '_sku', true ), '${ SKU_PREFIX }' ) ) {
			foreach ( $wc->get_children() as $vid ) {
				$va = wc_get_product( $vid );
				if ( ! $va ) { continue; }
				$opts = array();
				foreach ( $va->get_attributes() as $k => $val ) { $opts[ (string) $k ] = (string) $val; }
				$rows[] = array( 'id' => (int) $vid, 'sku' => (string) $va->get_sku(), 'status' => (string) get_post_status( $vid ), 'options' => (object) $opts, 'price' => (string) $va->get_regular_price(), 'ordered' => $sgs_ordered( $vid ) );
			}
		}
		// The default category (default_product_cat, whatever it is named) is no category of the product's own unless the catalogue names it.
		$cats = $sgs_cat_names( $id, $p['categories'] ?? array() );
		$brand = taxonomy_exists( 'product_brand' ) ? wp_get_object_terms( $id, 'product_brand', array( 'fields' => 'names' ) ) : array();
		$row += array( 'fixture' => $sgs_is_fixture( $id ), 'type' => $wc ? $wc->get_type() : get_post_type( $id ), 'status' => get_post_status( $id ), 'sku' => (string) get_post_meta( $id, '_sku', true ),
			'price' => $wc ? (string) $wc->get_regular_price() : '', 'image' => $sgs_file_exists( get_post_thumbnail_id( $id ) ) ? (int) get_post_thumbnail_id( $id ) : 0, 'imageNoFile' => get_post_thumbnail_id( $id ) && ! $sgs_file_exists( get_post_thumbnail_id( $id ) ) ? (int) get_post_thumbnail_id( $id ) : 0, 'gallery' => $wc ? count( array_filter( $wc->get_gallery_image_ids(), $sgs_file_exists ) ) : 0,
			'categories' => is_wp_error( $cats ) ? array() : $cats, 'categoryLack' => $sgs_cat_lack( $id, $p['categories'] ?? array() ), 'brand' => is_wp_error( $brand ) ? array() : $brand, 'rrp' => (string) get_post_meta( $id, '_sgs_rrp', true ), 'code' => (string) get_post_meta( $id, '_sgs_code', true ), 'shortDescription' => $wc ? (string) $wc->get_short_description() : '',
			'draftMeta' => (string) get_post_meta( $id, '_sgs_draft_product', true ), 'photoToCome' => '' !== (string) get_post_meta( $id, '_sgs_photo_to_come', true ), 'attributes' => $attrs, 'variesBy' => (object) $vb, 'variations' => $vars, 'permalink' => (string) get_permalink( $id ), 'adds' => $sgs_adds( $wc ),
			'variationAttributes' => $vattrs, 'attributeTerms' => (object) $aterms, 'variationRows' => $rows );
		$row['facets'] = $sgs_product_facets( $id );
		// Whether the thumbnail, or a gallery picture, is still the plain copy of a picture the draft composes for this product.
		$sgs_plain = static function ( $att ) use ( $p, $sgs_is_plain ) { foreach ( (array) ( $p['plain'] ?? array() ) as $src ) { if ( $sgs_is_plain( (int) $att, $src ) ) { return true; } } return false; };
		$row['plain'] = array( 'image' => $sgs_plain( get_post_thumbnail_id( $id ) ), 'gallery' => $wc && (bool) array_filter( $wc->get_gallery_image_ids(), $sgs_plain ) );
		$row['menuOrder'] = (int) get_post_field( 'menu_order', $id );
		// The product's pick-group flags as the plugin reads them (Spec 27 FR-27-PS1); null when the site's plugin has no Pick a set rules.
		$row['pickFlags'] = class_exists( 'SGS\\Blocks\\Configurator_Groups' ) ? (object) \\SGS\\Blocks\\Configurator_Groups::flags_for_product( $id ) : null;
		// The pack tiles' words (Spec 27 FR-27-PS1): each term of the product's pack axis by name, with its badge and each-line.
		$sgs_pax = (string) get_post_meta( $id, '_sgs_pack_size_axis', true );
		$sgs_tiles = array();
		foreach ( '' !== $sgs_pax && taxonomy_exists( $sgs_pax ) ? wc_get_product_terms( $id, $sgs_pax, array( 'fields' => 'ids' ) ) : array() as $tid ) {
			$sgs_tiles[ (string) get_term( $tid, $sgs_pax )->name ] = array( 'badge' => (string) get_term_meta( $tid, '_sgs_term_badge', true ), 'description' => (string) get_term_meta( $tid, '_sgs_term_description', true ) );
		}
		$row['packTerms'] = (object) $sgs_tiles;
		$texts = array();
		foreach ( (array) ( $p['texts'] ?? array() ) as $k ) { if ( preg_match( '/^_sgs_(pt|opt)_[a-z0-9_]+$/', (string) $k ) ) { $texts[ (string) $k ] = (string) get_post_meta( $id, (string) $k, true ); } }
		$row['texts'] = (object) $texts;
		$wrote = (array) json_decode( (string) get_post_meta( $id, '_sgs_draft_texts', true ), true );
		$row['textsRecorded'] = array_keys( $wrote );
		$row['textsChanged'] = array_values( array_filter( array_keys( $texts ), static function ( $k ) use ( $wrote, $texts ) { return isset( $wrote[ $k ] ) && hash( 'sha256', $texts[ $k ] ) !== $wrote[ $k ]; } ) );
		${ VARIATION_TEXT_STATE_PHP }
		$row['card'] = (object) array( 'badge' => (string) get_post_meta( $id, '_sgs_card_badge', true ), 'note' => (string) get_post_meta( $id, '_sgs_card_price_note', true ), 'label' => (string) get_post_meta( $id, '_sgs_card_cta_label', true ), 'action' => (string) get_post_meta( $id, '_sgs_card_cta_action', true ) );
	}
	$out[] = $row;
}
$found = array();
$nofile = array();
foreach ( $imgs as $key => $img ) {
	$sgs_nofile = array();
	$found[ $key ] = $sgs_attachment( $img );
	if ( $sgs_nofile ) { $nofile[ $key ] = array_values( array_unique( $sgs_nofile ) ); }
}
$ptc = (int) ( $found['${ PHOTO_TO_COME }'] ?? 0 );
$shows = $ptc && function_exists( 'sgs_product_card_has_real_image' ) ? sgs_product_card_has_real_image( (string) wp_get_attachment_url( $ptc ) ) : null;
$permalinks = (array) get_option( 'woocommerce_permalinks', array() );
echo wp_json_encode( array( 'woocommerce' => true, 'products' => $out, 'images' => $found, 'imagesNoFile' => (object) $nofile, 'facets' => (object) $facets, 'categories' => (object) $categories, 'brands' => (object) $brands, 'leftovers' => $leftovers, 'productBase' => trim( (string) ( $permalinks['product_base'] ?? '' ), '/' ), 'brandTaxonomy' => taxonomy_exists( 'product_brand' ), 'photoToComeShows' => $shows, 'plugins' => array_values( (array) get_option( 'active_plugins', array() ) ) ) );`;
}

// The write: `steps` is the plan's actions with each product's catalogue record; `categories` the plan's category actions
// (lib/site-build-catalogue-facets.mjs::planCategories); `uploads` maps an image key to
// { name, sha, data (base64) } for a draft asset to upload, or { url } to fetch; `catalogue` gives the facets, made
// before the products and given to each; `carriesPlaceholder` says a product of the site already carries the photo-to-come
// image (the site's WooCommerce placeholder image is set to it then, whether or not a step ran). Prints { done: [ … ], issues: [ … ] }.
export function catalogueApplyPhp( steps, images, uploads, productBase, catalogue = {}, categories = [], carriesPlaceholder = false, brands = [] ) {
	return `$steps = json_decode( base64_decode( '${ b64( steps ) }' ), true );
$imgs = json_decode( base64_decode( '${ b64( images ) }' ), true );
$uploads = json_decode( base64_decode( '${ b64( uploads ) }' ), true );
$base = json_decode( base64_decode( '${ b64( productBase ) }' ), true );
require_once ABSPATH . 'wp-admin/includes/file.php';
require_once ABSPATH . 'wp-admin/includes/media.php';
require_once ABSPATH . 'wp-admin/includes/image.php';
${ HELPERS }
$done = array();
$issues = array();
if ( $base ) {
	$perm = (array) get_option( 'woocommerce_permalinks', array() );
	if ( trim( (string) ( $perm['product_base'] ?? '' ), '/' ) !== $base ) {
		$perm['product_base'] = '/' . $base;
		// Saved only: the product post type registered at init with the old base, so a flush in this request would
		// rebuild the old rules. The step flushes in a fresh request (productBaseFlushPhp) and verifies a product's address.
		update_option( 'woocommerce_permalinks', $perm );
		$done[] = 'product base /' . $base;
	}
}
$image_id = function ( $key ) use ( $imgs, $uploads, $sgs_compose, $sgs_attachment, &$sgs_nofile, &$done, &$issues ) {
	if ( ! isset( $imgs[ $key ] ) ) { return 0; }
	$sgs_nofile = array();
	$have = $sgs_attachment( $imgs[ $key ] );
	if ( $sgs_nofile ) { $done[] = 'image ' . $key . ': attachment ' . implode( ', ', array_unique( $sgs_nofile ) ) . ' has no file, skipped'; }
	if ( $have ) { return $have; }
	$u = $uploads[ $key ] ?? null;
	if ( ! $u ) { return 0; }
	if ( ! empty( $u['compose'] ) ) {
		if ( ! empty( $u['url'] ) ) {
			$tmp = download_url( $u['url'] );
			if ( is_wp_error( $tmp ) ) { $issues[] = 'image ' . $u['url'] . ': ' . $tmp->get_error_message(); return 0; }
			$u['data'] = base64_encode( (string) file_get_contents( $tmp ) );
			wp_delete_file( $tmp );
			unset( $u['url'] );
		}
		$composed = $sgs_compose( base64_decode( $u['data'] ), $u['compose'], $u['name'] );
		if ( '' === $composed ) { $issues[] = 'image ' . $key . ': the picture cannot be composed here (its format, or no GD library)'; return 0; }
		$u['data'] = base64_encode( $composed );
	}
	if ( ! empty( $u['url'] ) ) {
		// media_sideload_image() refuses an address without an image file extension (a stock photo's), so the file is
		// downloaded, its type read from its bytes, and named from its stock name or address with that type's extension.
		$tmp = download_url( $u['url'] );
		if ( is_wp_error( $tmp ) ) { $issues[] = 'image ' . $u['url'] . ': ' . $tmp->get_error_message(); return 0; }
		$mime = wp_get_image_mime( $tmp );
		$ext = $mime ? wp_get_default_extension_for_mime_type( $mime ) : '';
		if ( ! $ext ) { wp_delete_file( $tmp ); $issues[] = 'image ' . $u['url'] . ': not an image file'; return 0; }
		$stem = ! empty( $u['stem'] ) ? $u['stem'] : pathinfo( (string) wp_parse_url( $u['url'], PHP_URL_PATH ), PATHINFO_FILENAME );
		$id = media_handle_sideload( array( 'name' => sanitize_file_name( ( '' !== $stem ? $stem : 'draft-image' ) . '.' . $ext ), 'tmp_name' => $tmp ), 0 );
		if ( is_wp_error( $id ) ) { wp_delete_file( $tmp ); $issues[] = 'image ' . $u['url'] . ': ' . $id->get_error_message(); return 0; }
		update_post_meta( $id, '_sgs_draft_image_source', $u['url'] );
		$done[] = 'image fetched ' . $u['url'];
		return (int) $id;
	}
	$bits = wp_upload_bits( sanitize_file_name( $u['name'] ), null, base64_decode( $u['data'] ) );
	if ( ! empty( $bits['error'] ) ) { $issues[] = 'image ' . $u['name'] . ': ' . $bits['error']; return 0; }
	$type = wp_check_filetype( $bits['file'] );
	$id = wp_insert_attachment( array( 'post_mime_type' => $type['type'], 'post_title' => sanitize_text_field( pathinfo( $u['name'], PATHINFO_FILENAME ) ), 'post_status' => 'inherit' ), $bits['file'] );
	wp_update_attachment_metadata( $id, wp_generate_attachment_metadata( $id, $bits['file'] ) );
	update_post_meta( $id, '_sgs_draft_asset', $u['sha'] );
	$done[] = 'image uploaded ' . $u['name'];
	return (int) $id;
};
$attribute = function ( $label, $slug ) {
	$tax = wc_attribute_taxonomy_name( $slug );
	if ( ! wc_attribute_taxonomy_id_by_name( $tax ) ) {
		$made = wc_create_attribute( array( 'name' => $label, 'slug' => $slug, 'type' => 'select', 'order_by' => 'menu_order', 'has_archives' => false ) );
		if ( is_wp_error( $made ) ) { return ''; }
	}
	delete_transient( 'wc_attribute_taxonomies' );
	if ( ! taxonomy_exists( $tax ) ) {
		register_taxonomy( $tax, array( 'product' ), array( 'labels' => array( 'name' => $label ), 'hierarchical' => false, 'show_ui' => false, 'query_var' => true, 'rewrite' => false ) );
	}
	return $tax;
};
$term = function ( $name, $tax ) {
	$t = get_term_by( 'name', $name, $tax );
	if ( $t ) { return $t; }
	$r = wp_insert_term( $name, $tax );
	return is_wp_error( $r ) ? null : get_term( $r['term_id'], $tax );
};
${ facetApplyPhp( catalogue ) }
${ leftoverApplyPhp() }
${ brandApplyPhp( brands ) }
$sgs_carries = ${ carriesPlaceholder ? 'true' : 'false' };
foreach ( $steps as $s ) {
	$p = $s['product'];
	list( $id ) = $sgs_find( $p );
	if ( $id && $sgs_is_fixture( $id ) ) { $issues[] = $p['draftId'] . ': matches fixture product ' . $id . ', left'; continue; }
	$ours = ! $id || (string) get_post_meta( $id, '_sku', true ) === $p['sku'];
	// The route's own product: it exists and carries the catalogue's own SKU, which has the route's prefix.
	$route = $id && $ours && 0 === strpos( $p['sku'], '${ SKU_PREFIX }' );
	$sgs_new = ! $id;
	$wc = $id ? wc_get_product( $id ) : ( 'variable' === $p['type'] ? new WC_Product_Variable() : new WC_Product_Simple() );
	if ( ! $id ) {
		$wc->set_name( $p['name'] );
		$wc->set_slug( $p['slug'] );
		$wc->set_status( 'draft' );
		$wc->set_catalog_visibility( 'visible' );
		$wc->set_sku( $p['sku'] );
		if ( null !== $p['shortDescription'] ) { $wc->set_short_description( $p['shortDescription'] ); }
	}
	if ( 'simple' === $p['type'] && $wc->is_type( 'simple' ) && ( '' === (string) $wc->get_regular_price() || ( $route && (float) $wc->get_regular_price() !== (float) $p['price'] ) ) ) { $wc->set_regular_price( (string) $p['price'] ); }
	$taxes = array();
	if ( ! $wc->get_attributes() && $p['attributes'] && $wc->is_type( $p['type'] ) ) {
		$list = array();
		$defaults = array();
		foreach ( $p['attributes'] as $a ) {
			$tax = $attribute( $a['label'], $a['slug'] );
			if ( ! $tax ) { $issues[] = $p['draftId'] . ': attribute ' . $a['slug'] . ' not created'; continue; }
			$ids = array();
			foreach ( $a['options'] as $o ) {
				$t = $term( $o['term'], $tax );
				if ( ! $t ) { continue; }
				$ids[] = (int) $t->term_id;
				if ( $o['swatch'] ) { update_term_meta( $t->term_id, '_sgs_swatch_color', sanitize_hex_color( $o['swatch'] ) ); }
				if ( $a['default'] === $o['term'] ) { $defaults[ $tax ] = $t->slug; }
			}
			$attr = new WC_Product_Attribute();
			$attr->set_id( wc_attribute_taxonomy_id_by_name( $tax ) );
			$attr->set_name( $tax );
			$attr->set_options( $ids );
			$attr->set_visible( true );
			$attr->set_variation( true );
			$attr->set_position( count( $list ) );
			$list[ $tax ] = $attr;
			$taxes[ $a['slug'] ] = $tax;
		}
		$wc->set_attributes( $list );
		$wc->set_default_attributes( $defaults );
	} elseif ( $route && $p['attributes'] && $wc->is_type( 'variable' ) ) {
		// A product the route made takes the record's choices (a filter-only attribute of the slug becomes the choice) with the record's
		// terms; a choice the record does not have goes, or stays as a filter only; a swatch already set is never replaced.
		$list = $wc->get_attributes();
		$defaults = $wc->get_default_attributes();
		$changed = false;
		foreach ( $p['attributes'] as $a ) {
			$tax = $attribute( $a['label'], $a['slug'] );
			if ( ! $tax ) { $issues[] = $p['draftId'] . ': attribute ' . $a['slug'] . ' not created'; continue; }
			$taxes[ $a['slug'] ] = $tax;
			$cur = isset( $list[ $tax ] ) ? $list[ $tax ] : null;
			$ids = $cur ? array_map( 'intval', $cur->get_options() ) : array();
			$grew = array();
			$keep = array();
			$first = '';
			foreach ( $a['options'] as $o ) {
				$t = $term( $o['term'], $tax );
				if ( ! $t ) { continue; }
				$keep[ (int) $t->term_id ] = $t->slug;
				if ( ! in_array( (int) $t->term_id, $ids, true ) ) { $ids[] = (int) $t->term_id; $grew[] = $o['term']; }
				if ( $o['swatch'] && '' === (string) get_term_meta( $t->term_id, '_sgs_swatch_color', true ) ) { update_term_meta( $t->term_id, '_sgs_swatch_color', sanitize_hex_color( $o['swatch'] ) ); }
				if ( $a['default'] === $o['term'] ) { $first = $t->slug; }
			}
			$cut = array_values( array_diff( $ids, array_keys( $keep ) ) );
			if ( $cur && $cur->get_variation() && ! $grew && ! $cut ) { continue; }
			$ids = array_values( array_diff( $ids, $cut ) );
			if ( ! in_array( (string) ( $defaults[ $tax ] ?? '' ), $keep, true ) ) {
				unset( $defaults[ $tax ] );
				if ( '' !== $first ) { $defaults[ $tax ] = $first; }
			}
			// A copy: WooCommerce writes only an attribute list that differs (!==) from the one it holds, so an attribute edited in
			// place is never saved.
			$attr = $cur ? clone $cur : new WC_Product_Attribute();
			if ( ! $cur ) {
				$attr->set_id( wc_attribute_taxonomy_id_by_name( $tax ) );
				$attr->set_name( $tax );
				$attr->set_position( count( $list ) );
			}
			$attr->set_options( $ids );
			if ( ! $attr->get_variation() ) {
				$attr->set_visible( true );
				$attr->set_variation( true );
				$done[] = $p['draftId'] . ': choice ' . $tax . ' added';
			} elseif ( $grew ) {
				$done[] = $p['draftId'] . ': term(s) ' . implode( ', ', $grew ) . ' added to choice ' . $tax;
			}
			if ( $cut ) { $done[] = $p['draftId'] . ': ' . count( $cut ) . ' term(s) the record does not have taken off choice ' . $tax; }
			$list[ $tax ] = $attr;
			$changed = true;
		}
		$record = array_map( fn( $a ) => wc_attribute_taxonomy_name( $a['slug'] ), $p['attributes'] );
		foreach ( $list as $tax => $cur ) {
			if ( ! $cur->get_variation() || in_array( (string) $tax, $record, true ) ) { continue; }
			unset( $list[ $tax ], $defaults[ $tax ] );
			if ( in_array( (string) $tax, $s['filters'] ?? array(), true ) ) {
				$list[ $tax ] = clone $cur;
				$list[ $tax ]->set_variation( false );
			}
			if ( (string) $tax === (string) get_post_meta( $id, '_sgs_pack_size_axis', true ) ) { delete_post_meta( $id, '_sgs_pack_size_axis' ); }
			$done[] = $p['draftId'] . ': choice ' . $tax . ( isset( $list[ $tax ] ) ? ' is a filter only' : ' taken off' );
			$changed = true;
		}
		// The record's choices stand first, in the record's order (the order the draft's product page shows its pickers), then the
		// product's other attributes as they were; a position that differs is written, so a product made before the record carried
		// that order takes it.
		$sgs_order = array_values( array_filter( $record, fn( $t ) => isset( $list[ $t ] ) && $list[ $t ]->get_variation() ) );
		$sgs_order = array_merge( $sgs_order, array_values( array_diff( array_keys( $list ), $sgs_order ) ) );
		$sgs_placed = array();
		foreach ( $sgs_order as $i => $t ) {
			$sgs_at = $list[ $t ];
			if ( (int) $sgs_at->get_position() !== $i ) {
				$sgs_at = clone $sgs_at;
				$sgs_at->set_position( $i );
				$changed = true;
				if ( $sgs_at->get_variation() ) { $done[] = $p['draftId'] . ': choice ' . $t . ' placed at position ' . ( $i + 1 ); }
			}
			$sgs_placed[ $t ] = $sgs_at;
		}
		$list = $sgs_placed;
		if ( $changed ) {
			$wc->set_attributes( $list );
			$wc->set_default_attributes( $defaults );
		}
	}
	// The shop's own order is the draft's (its place in the record lists), on a product the route made.
	if ( $ours && isset( $p['menuOrder'] ) && (int) $wc->get_menu_order() !== (int) $p['menuOrder'] ) { $wc->set_menu_order( (int) $p['menuOrder'] ); }
	$id = $wc->save();
	// The product card's per-product words (includes/product-card-per-product.php), each only where the product has none, on a product the route made.
	$sgs_card_keys = array( 'badge' => '_sgs_card_badge', 'note' => '_sgs_card_price_note', 'label' => '_sgs_card_cta_label', 'action' => '_sgs_card_cta_action' );
	foreach ( $ours ? (array) ( $p['card'] ?? array() ) : array() as $k => $v ) {
		if ( isset( $sgs_card_keys[ $k ] ) && '' !== (string) $v && '' === (string) get_post_meta( $id, $sgs_card_keys[ $k ], true ) ) { update_post_meta( $id, $sgs_card_keys[ $k ], sanitize_text_field( (string) $v ) ); }
	}
	// The product page's per-product texts (the page binds each meta key), on a product the route made, written where they differ and the
	// product still holds what this step last wrote (_sgs_draft_texts, a hash per key); a text a person changed is left.
	$sgs_wrote = (array) json_decode( (string) get_post_meta( $id, '_sgs_draft_texts', true ), true );
	foreach ( $ours ? (array) ( $p['texts'] ?? array() ) : array() as $k => $v ) {
		if ( ! preg_match( '/^_sgs_(pt|opt)_[a-z0-9_]+$/', (string) $k ) ) { continue; }
		$have = (string) get_post_meta( $id, $k, true );
		if ( (string) $v !== $have ) {
			if ( isset( $sgs_wrote[ $k ] ) && hash( 'sha256', $have ) !== $sgs_wrote[ $k ] ) { continue; }
			update_post_meta( $id, $k, sanitize_text_field( (string) $v ) );
		}
		$sgs_wrote[ $k ] = hash( 'sha256', (string) get_post_meta( $id, $k, true ) );
	}
	if ( $sgs_wrote ) { update_post_meta( $id, '_sgs_draft_texts', wp_json_encode( $sgs_wrote ) ); }
	if ( ! $ours ) {
		$done[] = $p['draftId'] . ': adopted product ' . $id . ' (its name, price and choices left as they are)';
	}
	update_post_meta( $id, '_sgs_draft_product', $p['draftId'] );
	if ( null !== $p['rrp'] && '' === (string) get_post_meta( $id, '_sgs_rrp', true ) ) { update_post_meta( $id, '_sgs_rrp', $p['rrp'] ); }
	// The product's code (the product page binds meta._sgs_code), only where the product has none, on a product the route made.
	if ( $ours && '' !== (string) ( $p['code'] ?? '' ) && '' === (string) get_post_meta( $id, '_sgs_code', true ) ) { update_post_meta( $id, '_sgs_code', sanitize_text_field( (string) $p['code'] ) ); }
	// The product's short description (the product page binds it), only where the product has none, on a product the route made.
	if ( $ours && '' !== trim( (string) ( $p['shortDescription'] ?? '' ) ) && '' === trim( (string) $wc->get_short_description() ) ) { $wc->set_short_description( sanitize_text_field( (string) $p['shortDescription'] ) ); $wc->save(); }
	// The catalogue's categories: a product with none takes them all; a product the route made also gains each it lacks (a
	// category it has is never taken away), so a category the catalogue added later reaches it.
	if ( $p['categories'] ) {
		$sgs_cats = $sgs_cat_names( $id, $p['categories'] );
		$sgs_lack = $sgs_cat_lack( $id, $p['categories'] );
		if ( ! $sgs_cats ) { wp_set_object_terms( $id, $p['categories'], 'product_cat' ); }
		elseif ( $ours && $sgs_lack ) { wp_set_object_terms( $id, $sgs_lack, 'product_cat', true ); $done[] = $p['draftId'] . ': categories ' . implode( ', ', $sgs_lack ) . ' added'; }
	}
	if ( $p['brand'] && taxonomy_exists( 'product_brand' ) && ! wp_get_object_terms( $id, 'product_brand', array( 'fields' => 'ids' ) ) ) { wp_set_object_terms( $id, array( $p['brand'] ), 'product_brand' ); }
	foreach ( $p['attributes'] as $a ) {
		if ( $a['packSize'] && isset( $taxes[ $a['slug'] ] ) ) { update_post_meta( $id, '_sgs_pack_size_axis', $taxes[ $a['slug'] ] ); }
	}
	// The pack tiles' words (Spec 27 FR-27-PS1), wherever this step wrote the product's choices: each term of its pack axis takes the
	// record's badge (_sgs_term_badge) and line under the price (_sgs_term_description), each only where the term has none (a term
	// is shared by every product of the axis). The record carries both on pack options only (lib/catalogue-read.mjs). A tile's
	// pieces are the term's name, which the plugin reads when _sgs_pack_units is empty.
	foreach ( $p['attributes'] as $a ) {
		if ( ! isset( $taxes[ $a['slug'] ] ) ) { continue; }
		foreach ( $a['options'] as $o ) {
			$t = get_term_by( 'name', $o['term'], $taxes[ $a['slug'] ] );
			$sgs_words = array( '_sgs_term_badge' => (string) ( $o['badge'] ?? '' ), '_sgs_term_description' => (string) ( $o['note'] ?? '' ) );
			foreach ( $t ? $sgs_words : array() as $k => $v ) {
				if ( '' !== $v && '' === (string) get_term_meta( $t->term_id, $k, true ) ) {
					update_term_meta( $t->term_id, $k, sanitize_text_field( $v ) );
					$done[] = $p['draftId'] . ': ' . $k . ' ' . $v . ' on pack term ' . $o['term'];
				}
			}
		}
	}
	// Each attribute's Google variesBy axis on its terms that have none (a value already set is never replaced), so the
	// product preflight's no_variesby check passes when the product publishes.
	foreach ( $p['attributes'] as $a ) {
		$tax = wc_attribute_taxonomy_name( $a['slug'] );
		if ( empty( $a['variesBy'] ) || ! taxonomy_exists( $tax ) ) { continue; }
		foreach ( wc_get_product_terms( $id, $tax, array( 'fields' => 'ids' ) ) as $tid ) {
			if ( '' === $sgs_variesby( get_term_meta( $tid, '_sgs_variesby_value', true ) ) ) {
				update_term_meta( $tid, '_sgs_variesby_value', $sgs_variesby( $a['variesBy'] ) );
				$done[] = $p['draftId'] . ': variesBy ' . $a['variesBy'] . ' on ' . $tax . ' term ' . $tid;
			}
		}
	}
	// The product's pick groups (Spec 27 FR-27-PS1), on a product the route made or makes now: each an attribute that creates no
	// variations, holding the record's terms (a swatch and the draft's order only where a term has none), and its flags written
	// through the plugin's own sanitiser under Configurator_Groups::FLAGS_META; a group the record does not name keeps its flags.
	if ( ( $route || $sgs_new ) && ! empty( $p['picks'] ) ) {
		$sgs_pw = wc_get_product( $id );
		$sgs_list = $sgs_pw->get_attributes();
		$sgs_want = array();
		$sgs_grew = false;
		foreach ( $p['picks'] as $g ) {
			$tax = $attribute( $g['label'], $g['slug'] );
			if ( ! $tax ) { $issues[] = $p['draftId'] . ': pick group ' . $g['slug'] . ' not created'; continue; }
			$ids = array();
			$start = '';
			foreach ( $g['options'] as $i => $o ) {
				$t = $term( $o['term'], $tax );
				if ( ! $t ) { continue; }
				$ids[] = (int) $t->term_id;
				if ( $o['swatch'] && '' === (string) get_term_meta( $t->term_id, '_sgs_swatch_color', true ) ) { update_term_meta( $t->term_id, '_sgs_swatch_color', sanitize_hex_color( $o['swatch'] ) ); }
				if ( '' === (string) get_term_meta( $t->term_id, 'order', true ) ) { update_term_meta( $t->term_id, 'order', (int) $i ); }
				if ( $g['startWith'] === $o['term'] ) { $start = $t->slug; }
			}
			$cur = isset( $sgs_list[ $tax ] ) ? $sgs_list[ $tax ] : null;
			$have = $cur ? array_map( 'intval', $cur->get_options() ) : array();
			if ( ! $cur || $cur->get_variation() || array_diff( $ids, $have ) ) {
				// A copy: WooCommerce writes only an attribute list that differs from the one it holds.
				$pick = $cur ? clone $cur : new WC_Product_Attribute();
				if ( ! $cur ) {
					$pick->set_id( wc_attribute_taxonomy_id_by_name( $tax ) );
					$pick->set_name( $tax );
					$pick->set_position( count( $sgs_list ) );
				}
				$pick->set_options( array_values( array_unique( array_merge( $have, $ids ) ) ) );
				$pick->set_visible( true );
				$pick->set_variation( false );
				$sgs_list[ $tax ] = $pick;
				$sgs_grew = true;
				$done[] = $p['draftId'] . ': pick group ' . $tax . ( $cur ? ' takes the record\\'s terms' : ' added' );
			}
			$sgs_want[ $tax ] = array( 'multi' => true, 'least' => (int) $g['least'], 'most' => (int) $g['most'], 'overflow' => $g['overflow'], 'startWith' => $start, 'share' => $g['share'] );
		}
		if ( $sgs_grew ) {
			$sgs_pw->set_attributes( $sgs_list );
			$sgs_pw->save();
		}
		if ( $sgs_want && function_exists( 'SGS\\Blocks\\sgs_picks_sanitise_flags' ) && class_exists( 'SGS\\Blocks\\Configurator_Groups' ) ) {
			$sgs_key = \\SGS\\Blocks\\Configurator_Groups::FLAGS_META;
			$sgs_had = \\SGS\\Blocks\\sgs_picks_sanitise_flags( get_post_meta( $id, $sgs_key, true ) );
			$sgs_flags = \\SGS\\Blocks\\sgs_picks_sanitise_flags( array_merge( $sgs_had, $sgs_want ) );
			if ( $sgs_flags !== $sgs_had ) {
				update_post_meta( $id, $sgs_key, $sgs_flags );
				$done[] = $p['draftId'] . ': Pick a set flags of ' . implode( ', ', array_keys( $sgs_want ) );
			}
		} elseif ( $sgs_want ) {
			$issues[] = $p['draftId'] . ': the site\\'s sgs-blocks has no Pick a set rules, so the flags of ' . implode( ', ', array_keys( $sgs_want ) ) . ' are not written';
		}
	}
	// An image the product has (one whose file exists) stays, unless it is the photo-to-come image and the draft gives one; a
	// product that would be left with none gets the photo-to-come image. A thumbnail whose attachment has no file counts as none.
	$ptc = function () use ( $imgs, $sgs_attachment ) { return isset( $imgs['${ PHOTO_TO_COME }'] ) ? $sgs_attachment( $imgs['${ PHOTO_TO_COME }'] ) : 0; };
	$thumb = (int) get_post_thumbnail_id( $id );
	if ( $thumb && ! $sgs_file_exists( $thumb ) ) {
		$done[] = $p['draftId'] . ': image attachment ' . $thumb . ' has no file, replaced';
		$thumb = 0;
	}
	if ( ! $thumb || ! empty( $s['replace']['image'] ) || ( '${ PHOTO_TO_COME }' !== $s['image'] && $thumb === $ptc() ) ) {
		$att = $s['image'] ? $image_id( $s['image'] ) : 0;
		if ( ! $att && ! $thumb ) { $att = $image_id( '${ PHOTO_TO_COME }' ); }
		$att && set_post_thumbnail( $id, $att );
	}
	$thumb = (int) get_post_thumbnail_id( $id );
	if ( $thumb && $thumb === $ptc() ) {
		update_post_meta( $id, '_sgs_photo_to_come', '1' );
		$sgs_carries = true;
	} else {
		delete_post_meta( $id, '_sgs_photo_to_come' );
	}
	$wc = wc_get_product( $id );
	if ( $s['gallery'] && ( ! empty( $s['replace']['gallery'] ) || ! array_filter( $wc->get_gallery_image_ids(), $sgs_file_exists ) ) ) {
		$ids = array_values( array_filter( array_map( $image_id, $s['gallery'] ) ) );
		if ( $ids ) { $wc->set_gallery_image_ids( $ids ); $wc->save(); }
	}
	// Whether a variation is one of the record's: its SKU, with a value for every choice (null for a product that is not the route's).
	$covers = null;
	if ( $route ) {
		$axes = array();
		foreach ( $p['attributes'] as $a ) { $axes[] = wc_attribute_taxonomy_name( $a['slug'] ); }
		$skus = array_column( $p['variations'], 'sku' );
		$covers = function ( $vid ) use ( $axes, $skus ) {
			$va = wc_get_product( $vid );
			if ( $va && ! in_array( (string) $va->get_sku(), $skus, true ) ) { return false; }
			$set = $va ? $va->get_attributes() : array();
			foreach ( $axes as $tax ) { if ( '' === (string) ( $set[ $tax ] ?? '' ) ) { return false; } }
			return (bool) $va;
		};
	}
	if ( $route && 'variable' === $p['type'] && $wc->is_type( 'variable' ) && $p['variations'] ) {
		// An old variation, one the record does not have, is trashed; one an order holds is set private
		// (the order keeps its line) and reported; one already private stays.
		$swept = false;
		foreach ( $wc->get_children() as $vid ) {
			$old = wc_get_product( $vid );
			if ( ! $old || 'private' === get_post_status( $vid ) || $covers( $vid ) ) { continue; }
			if ( $sgs_ordered( $vid ) ) {
				$old->set_status( 'private' );
				$old->save();
				$done[] = $p['draftId'] . ': variation ' . $vid . ' (' . $old->get_sku() . ') set private, an order holds it';
			} else {
				$old->delete( false );
				$done[] = $p['draftId'] . ': old variation ' . $vid . ' (' . $old->get_sku() . ') trashed, the record does not have it';
			}
			$swept = true;
		}
		if ( $swept ) {
			wc_delete_product_transients( $id );
			$wc = wc_get_product( $id );
		}
	}
	if ( ( $ours || ! $wc->get_children() ) && 'variable' === $p['type'] && $wc->is_type( 'variable' ) ) {
		$have = array();
		// An old variation of the route's product does not hold its SKU's place.
		foreach ( $wc->get_children() as $vid ) {
			if ( $covers && ! $covers( $vid ) ) { continue; }
			$have[ (string) get_post_meta( $vid, '_sku', true ) ] = $vid;
		}
		foreach ( $p['variations'] as $v ) {
			if ( isset( $have[ $v['sku'] ] ) ) {
				$va = $route && 'private' !== get_post_status( $have[ $v['sku'] ] ) ? wc_get_product( $have[ $v['sku'] ] ) : null;
				if ( $va && ( '' === (string) $va->get_regular_price() || (float) $va->get_regular_price() !== (float) $v['price'] ) ) {
					$va->set_regular_price( (string) $v['price'] );
					$va->save();
					$done[] = $p['draftId'] . ': variation ' . $v['sku'] . ' price ' . $v['price'];
				}
				continue;
			}
			try {
				$va = new WC_Product_Variation();
				$va->set_parent_id( $id );
				$va->set_sku( $v['sku'] );
				$va->set_regular_price( (string) $v['price'] );
				$set = array();
				foreach ( $v['options'] as $slug => $name ) {
					$tax = wc_attribute_taxonomy_name( $slug );
					$t = get_term_by( 'name', $name, $tax );
					if ( $t ) { $set[ $tax ] = $t->slug; }
				}
				$va->set_attributes( $set );
				$va->set_status( 'publish' );
				$vid = $va->save();
			} catch ( Exception $e ) {
				$issues[] = $p['draftId'] . ': variation ' . $v['sku'] . ' not made: ' . $e->getMessage();
				continue;
			}
			foreach ( $p['attributes'] as $a ) {
				if ( ! $a['packSize'] || ! isset( $v['options'][ $a['slug'] ] ) ) { continue; }
				foreach ( $a['options'] as $o ) {
					if ( $o['term'] !== $v['options'][ $a['slug'] ] ) { continue; }
					update_post_meta( $vid, '_sgs_unit_divisor', (int) $o['value'] );
					if ( $o['badge'] ) { update_post_meta( $vid, '_sgs_discount_label', $o['badge'] ); }
				}
			}
		}
		WC_Product_Variable::sync( $id );
	}
	${ VARIATION_TEXT_APPLY_PHP }
	$sgs_assign_facets( $id, $p, $ours );
	if ( ! empty( $s['hold'] ) ) {
		$done[] = $p['draftId'] . ': product ' . $id . ' kept a draft (no choice is a Google variesBy axis)';
		continue;
	}
	if ( 'publish' !== get_post_status( $id ) ) {
		wp_update_post( array( 'ID' => $id, 'post_status' => 'publish' ) );
	}
	if ( 'publish' !== get_post_status( $id ) ) {
		$issues[] = $p['draftId'] . ': not published (product preflight) ' . wp_json_encode( get_post_meta( $id, '_sgs_preflight_issues', true ) );
	}
	$done[] = $p['draftId'] . ': product ' . $id;
}
// The site's WooCommerce placeholder image is the photo-to-come image while a product carries it, so the product card reads that
// image as no photo and shows its own no-photo box (live text from the draft's words), where the picture's baked-in words are about
// 5px high on a phone (includes/product-card-no-photo.php::sgs_product_card_has_real_image compares only with this option).
$sgs_ptc_id = $sgs_carries && isset( $imgs['${ PHOTO_TO_COME }'] ) ? (int) $sgs_attachment( $imgs['${ PHOTO_TO_COME }'] ) : 0;
if ( $sgs_ptc_id && (int) get_option( 'woocommerce_placeholder_image', 0 ) !== $sgs_ptc_id ) {
	update_option( 'woocommerce_placeholder_image', $sgs_ptc_id );
	$done[] = 'WooCommerce placeholder image set to the photo-to-come attachment ' . $sgs_ptc_id . ' (the product card shows its no-photo box for the products that carry it)';
}
${ categoryApplyPhp( categories ) }
echo wp_json_encode( array( 'done' => $done, 'issues' => $issues ) );`;
}

// The flush and its proof, run in a request of its own after the write saved `woocommerce_permalinks` (the product post
// type then registers with the new base). `draftIds` are the catalogue's draft ids; the first published product found by
// `_sgs_draft_product` is the probe. Prints { base, rules (stored rewrite rules starting with the base), permalink, http
// (the status of a GET to it, null when the site cannot call itself), error }.
export function productBaseFlushPhp( base, draftIds ) {
	return `$base = json_decode( base64_decode( '${ b64( base ) }' ), true );
$draft_ids = json_decode( base64_decode( '${ b64( draftIds ) }' ), true );
flush_rewrite_rules( false );
$rules = 0;
foreach ( array_keys( (array) get_option( 'rewrite_rules', array() ) ) as $re ) {
	if ( 0 === strpos( (string) $re, $base . '/' ) ) { $rules++; }
}
$permalink = '';
foreach ( $draft_ids as $draft_id ) {
	$ids = get_posts( array( 'post_type' => 'product', 'post_status' => 'publish', 'numberposts' => 1, 'fields' => 'ids', 'meta_key' => '_sgs_draft_product', 'meta_value' => $draft_id, 'suppress_filters' => true ) );
	if ( $ids ) { $permalink = (string) get_permalink( (int) $ids[0] ); break; }
}
$http = null;
$error = '';
if ( '' !== $permalink ) {
	$reply = wp_remote_get( $permalink, array( 'timeout' => 30, 'sslverify' => false, 'redirection' => 5 ) );
	if ( is_wp_error( $reply ) ) { $error = $reply->get_error_message(); } else { $http = (int) wp_remote_retrieve_response_code( $reply ); }
}
echo wp_json_encode( array( 'base' => $base, 'rules' => $rules, 'permalink' => $permalink, 'http' => $http, 'error' => $error ) );`;
}
