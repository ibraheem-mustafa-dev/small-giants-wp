<?php
/**
 * Standalone runner for Sgs_Icon_List_Gap_Folder (includes/class-sgs-icon-list-gap-folder.php), the rewrite behind
 * `wp sgs icon-list-gap-migrate`. Exits 1 on any failure.
 *
 * Run with:
 *   php plugins/sgs-blocks/tests/php/run-icon-list-gap-fold-standalone.php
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
	return json_encode( $value, JSON_UNESCAPED_SLASHES ); // phpcs:ignore WordPress.WP.AlternativeFunctions.json_encode_json_encode -- CLI stub.
}

require_once dirname( __DIR__, 2 ) . '/includes/class-sgs-icon-list-gap-folder.php';

use SGS\Blocks\Sgs_Icon_List_Gap_Folder as F;

$fail = 0;
function same( $expected, $actual, string $label ): void {
	global $fail;
	$ok    = $expected === $actual;
	$fail += $ok ? 0 : 1;
	echo ( $ok ? 'PASS  ' : 'FAIL  ' ) . $label . ( $ok ? '' : ' - expected ' . json_encode( $expected ) . ' got ' . json_encode( $actual ) ) . "\n"; // phpcs:ignore WordPress.WP.AlternativeFunctions.json_encode_json_encode -- CLI.
}

$gap = static function ( array $attrs ) {
	$out = F::fold( 'sgs/icon-list', $attrs );
	return null === $out ? null : ( $out['attrs']['gap'] ?? '(absent)' );
};

same( array( 'desktop' => '11px' ), $gap( array( 'gap' => '11px' ) ), 'a gap string becomes the desktop gap' );
same( array( 'desktop' => '2' ), $gap( array( 'gap' => '2' ) ), 'a preset slug is kept as stored' );
same( array( 'desktop' => '30px 11px' ), $gap( array( 'gap' => '11px', 'rowGap' => array( 'desktop' => '30px' ) ) ), 'a row gap becomes the pair row part' );
same(
	array( 'desktop' => '20', 'mobile' => '8px var(--wp--preset--spacing--20)' ),
	$gap( array( 'gap' => '20', 'rowGap' => array( 'mobile' => '8px' ) ) ),
	'a row gap at one device leaves the others as the gap, the preset column written as its var()'
);
same(
	array( 'desktop' => 'var(--wp--preset--spacing--30) var(--wp--preset--spacing--20)' ),
	$gap( array( 'rowGap' => array( 'desktop' => '30' ) ) ),
	'a row gap with no gap string pairs with the default column (spacing 20)'
);
same( array( 'desktop' => '12px' ), $gap( array( 'gap' => '12px', 'rowGap' => array( 'desktop' => '12px' ) ) ), 'a row gap equal to the column leaves the single length' );
same( array( 'desktop' => '9px 12px' ), $gap( array( 'gap' => '4px 12px', 'rowGap' => array( 'desktop' => '9px' ) ) ), 'a stored pair keeps its column and takes the row gap' );
same( '(absent)', $gap( array( 'rowGap' => array() ) ), 'an empty row gap and no gap leaves no gap' );
same( array( 'desktop' => '11px' ), $gap( array( 'gap' => '11px', 'rowGap' => array() ) ), 'an empty row gap is dropped, the gap kept' );

$out = F::fold( 'sgs/icon-list', array( 'a' => 1, 'gap' => '10px', 'z' => 2, 'rowGap' => array( 'desktop' => '4px' ) ) );
same( array( 'a', 'gap', 'z' ), array_keys( $out['attrs'] ), 'the key order is kept and rowGap is gone' );

same( null, F::fold( 'sgs/icon-list', array( 'gap' => array( 'desktop' => '8px' ) ) ), 'the new shape is not rewritten' );
$out = F::fold( 'sgs/icon-list', array( 'gap' => array( 'desktop' => '8px' ), 'rowGap' => array( 'desktop' => '4px' ) ) );
same( array( 'gap' => array( 'desktop' => '8px' ) ), $out['attrs'], 'both: the new gap wins and the row gap goes' );
same( array( 'rowGap -> gap' ), $out['both'], 'both: reported' );
same( null, F::fold( 'sgs/container', array( 'gap' => '11px' ) ), 'negative control: another block is not touched' );
same( null, F::fold( 'sgs/icon-list', array( 'iconSize' => 'small' ) ), 'negative control: no gap, nothing to do' );

$content = "<!-- wp:paragraph -->\n<p>x</p>\n<!-- /wp:paragraph -->\n<!-- wp:sgs/icon-list {\"gap\":\"11px\",\"iconSize\":\"small\"} /-->\n<!-- wp:sgs/container {\"gap\":\"40\"} /-->";
$run     = ( new F() )->migrate_content( $content );
same( "<!-- wp:paragraph -->\n<p>x</p>\n<!-- /wp:paragraph -->\n<!-- wp:sgs/icon-list {\"gap\":{\"desktop\":\"11px\"},\"iconSize\":\"small\"} /-->\n<!-- wp:sgs/container {\"gap\":\"40\"} /-->", $run['content'], 'content: only the icon list comment changes' );
same( false, ( new F() )->migrate_content( $run['content'] )['changed'], 'content: a second run changes nothing' );

echo $fail ? "\n$fail FAILED\n" : "\nall passed\n";
exit( $fail ? 1 : 0 );
