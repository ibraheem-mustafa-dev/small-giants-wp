<?php
/**
 * Standalone runner for Sgs_Close_Standard_Folder (includes/class-sgs-close-standard-folder.php), the rename behind
 * `wp sgs close-standard-migrate`. WordPress's `parse_blocks()` and `serialize_block_attributes()` are stubbed with the smallest
 * equivalents the fixtures need, so the renames and the comment patcher run without WordPress. Exits 1 on any failure.
 *
 * Run with:
 *   php plugins/sgs-blocks/tests/php/run-close-standard-fold-standalone.php
 *
 * @package SGS\Blocks\Tests
 */

declare(strict_types=1);

// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedFunctionFound
// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedVariableFound
// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped
// phpcs:disable Squiz.Commenting.FunctionComment.Missing

if ( ! defined( 'ABSPATH' ) ) {
	define( 'ABSPATH', dirname( __DIR__, 2 ) . '/' );
}

function parse_blocks( $content ) {
	preg_match_all( '/<!--\s+wp:([a-z][a-z0-9_-]*(?:\/[a-z][a-z0-9_-]*)?)(\s+\{.*?\})?(\s*\/)?\s*-->/s', $content, $m, PREG_SET_ORDER );
	$out = array();
	foreach ( $m as $one ) {
		$out[] = array(
			'blockName'   => $one[1],
			'attrs'       => isset( $one[2] ) && '' !== $one[2] ? json_decode( trim( $one[2] ), true ) : array(),
			'innerBlocks' => array(),
		);
	}
	return $out;
}

function serialize_block_attributes( $attrs ) {
	return json_encode( $attrs, JSON_UNESCAPED_SLASHES ); // phpcs:ignore WordPress.WP.AlternativeFunctions.json_encode_json_encode -- CLI stub.
}

function wp_json_encode( $value ) {
	return json_encode( $value ); // phpcs:ignore WordPress.WP.AlternativeFunctions.json_encode_json_encode -- CLI stub.
}

require_once dirname( __DIR__, 2 ) . '/includes/class-sgs-close-standard-folder.php';

use SGS\Blocks\Sgs_Close_Standard_Folder as F;

$fail = 0;
function same( $expected, $actual, string $label ): void {
	global $fail;
	$ok = $expected === $actual;
	$fail += $ok ? 0 : 1;
	echo ( $ok ? 'PASS  ' : 'FAIL  ' ) . $label . ( $ok ? '' : ' - expected ' . json_encode( $expected ) . ' got ' . json_encode( $actual ) ) . "\n"; // phpcs:ignore WordPress.WP.AlternativeFunctions.json_encode_json_encode -- CLI.
}

// Cart: the size and the stroke move as stored; the key order is kept.
$out = F::fold( 'sgs/cart', array( 'a' => 1, 'panelCloseSize' => array( 'desktop' => '20px' ), 'panelCloseStrokeWidth' => '1.5px', 'z' => 2 ) );
same( array( 'a' => 1, 'closeIconSize' => array( 'desktop' => '20px' ), 'closeIconStrokeWidth' => '1.5px', 'z' => 2 ), $out['attrs'], 'cart: size and stroke renamed in place' );

// Cart: the tap area becomes one length.
same( '48px', F::fold( 'sgs/cart', array( 'panelCloseTapSize' => array( 'desktop' => '48px' ) ) )['attrs']['closeSize'], 'cart: one device -> that length' );
same( '48px', F::fold( 'sgs/cart', array( 'panelCloseTapSize' => array( 'desktop' => '48px', 'tablet' => '48px', 'mobile' => '48px' ) ) )['attrs']['closeSize'], 'cart: equal devices -> that length' );
$out = F::fold( 'sgs/cart', array( 'panelCloseTapSize' => array( 'desktop' => '48px', 'mobile' => '40px' ) ) );
same( '48px', $out['attrs']['closeSize'], 'cart: differing devices keep desktop' );
same( array( 'panelCloseTapSize.mobile' => '40px' ), $out['dropped'], 'cart: the dropped device is reported' );
same( '40px', F::fold( 'sgs/cart', array( 'panelCloseTapSize' => array( 'mobile' => '40px' ) ) )['attrs']['closeSize'], 'cart: only mobile set keeps mobile' );
same( array(), F::fold( 'sgs/cart', array( 'panelCloseTapSize' => array() ) )['attrs'], 'cart: an empty tap area is dropped' );

// Colour and offset are not renamed.
same( null, F::fold( 'sgs/cart', array( 'panelCloseColour' => 'mm-cocoa', 'panelCloseOffset' => array( 'desktop' => '4px' ) ) ), 'cart: colour and offset stay (nothing to do)' );

// Negative control: another block with the same key is not touched.
same( null, F::fold( 'sgs/nav-drawer', array( 'panelCloseSize' => array( 'desktop' => '20px' ) ) ), 'another block keeps its keys' );

// Both names held: the new value wins and the old key goes.
$out = F::fold( 'sgs/cart', array( 'panelCloseSize' => array( 'desktop' => '20px' ), 'closeIconSize' => array( 'desktop' => '30px' ) ) );
same( array( 'closeIconSize' => array( 'desktop' => '30px' ) ), $out['attrs'], 'both set: the new value is kept' );
same( array( 'panelCloseSize -> closeIconSize' ), $out['both'], 'both set: reported' );

// Filter stroke: a number becomes a length; a length is kept; junk is left and reported.
same( '3px', F::fold( 'woocommerce/product-filters', array( 'sgsShopCloseIconStroke' => '3' ) )['attrs']['sgsShopCloseIconStrokeWidth'], 'filters: "3" -> 3px' );
same( '1.5px', F::fold( 'woocommerce/product-filters', array( 'sgsShopCloseIconStroke' => 1.5 ) )['attrs']['sgsShopCloseIconStrokeWidth'], 'filters: 1.5 -> 1.5px' );
same( '2px', F::fold( 'woocommerce/product-filters', array( 'sgsShopCloseIconStroke' => '2px' ) )['attrs']['sgsShopCloseIconStrokeWidth'], 'filters: 2px kept' );
$out = F::fold( 'woocommerce/product-filters', array( 'sgsShopCloseIconStroke' => 'thick' ) );
same( array( 'sgsShopCloseIconStroke' => 'thick' ), $out['attrs'], 'filters: junk stays under the old name' );
same( array( 'sgsShopCloseIconStroke = "thick"' ), $out['refused'], 'filters: junk is reported' );

// Whole content: only the old block comments change; every other byte stays; idempotent.
$content = "<!-- wp:paragraph -->\n<p>x</p>\n<!-- /wp:paragraph -->\n<!-- wp:sgs/cart {\"panelCloseColour\":\"mm-cocoa\",\"panelCloseSize\":{\"desktop\":\"20px\"}} /-->\n<!-- wp:woocommerce/product-filters {\"sgsShopCloseIconStroke\":\"3\"} -->\n<div></div>\n<!-- /wp:woocommerce/product-filters -->";
$run     = ( new F() )->migrate_content( $content );
same( true, $run['changed'], 'content: changed' );
same( "<!-- wp:paragraph -->\n<p>x</p>\n<!-- /wp:paragraph -->\n<!-- wp:sgs/cart {\"panelCloseColour\":\"mm-cocoa\",\"closeIconSize\":{\"desktop\":\"20px\"}} /-->\n<!-- wp:woocommerce/product-filters {\"sgsShopCloseIconStrokeWidth\":\"3px\"} -->\n<div></div>\n<!-- /wp:woocommerce/product-filters -->", $run['content'], 'content: only the two comments change' );
$again = ( new F() )->migrate_content( $run['content'] );
same( false, $again['changed'], 'content: a second run changes nothing' );
same( false, ( new F() )->migrate_content( '<!-- wp:sgs/cart {"panelCloseColour":"x"} /-->' )['changed'], 'content: a cart that holds only its colour is untouched' );

echo $fail ? "\n$fail FAILED\n" : "\nall passed\n";
exit( $fail ? 1 : 0 );
