<?php
/**
 * Standalone runner for Sgs_Mega_Panel_Drawer_Type_Folder (includes/class-sgs-mega-panel-drawer-type-folder.php), the rewrite
 * behind `wp sgs mega-panel-drawer-type-migrate`. Exits 1 on any failure.
 *
 * Run with:
 *   php plugins/sgs-blocks/tests/php/run-mega-panel-drawer-type-fold-standalone.php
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

require_once dirname( __DIR__, 2 ) . '/includes/class-sgs-mega-panel-drawer-type-folder.php';

use SGS\Blocks\Sgs_Mega_Panel_Drawer_Type_Folder as F;

$fail = 0;
function same( $expected, $actual, string $label ): void {
	global $fail;
	if ( $expected === $actual ) {
		echo "ok    $label\n";
		return;
	}
	++$fail;
	echo "FAIL  $label\n  expected: " . json_encode( $expected ) . "\n  actual:   " . json_encode( $actual ) . "\n"; // phpcs:ignore WordPress.WP.AlternativeFunctions.json_encode_json_encode -- CLI stub.
}

$fold = static function ( array $attrs ): ?array {
	return F::fold( 'sgs/mega-panel', $attrs );
};

// Every sized part: a length string becomes a number and its unit, in the place the old key held.
$out = $fold( array( 'style' => 'cards', 'drawerLinkNumSize' => '12px', 'drawerLinkLabelSize' => '1.1rem', 'drawerLinkDescSize' => '13', 'drawerCardTagSize' => '11px', 'drawerCardTitleSize' => '18px', 'drawerCardLinkSize' => '.9em' ) );
same(
	array( 'style' => 'cards', 'drawerLinkNumFontSize' => 12, 'drawerLinkNumFontSizeUnit' => 'px', 'drawerLinkLabelFontSize' => 1.1, 'drawerLinkLabelFontSizeUnit' => 'rem', 'drawerLinkDescFontSize' => 13, 'drawerLinkDescFontSizeUnit' => 'px', 'drawerCardTagFontSize' => 11, 'drawerCardTagFontSizeUnit' => 'px', 'drawerCardTitleFontSize' => 18, 'drawerCardTitleFontSizeUnit' => 'px', 'drawerCardLinkFontSize' => 0.9, 'drawerCardLinkFontSizeUnit' => 'em' ),
	$out['attrs'] ?? null,
	'the six sizes become number plus unit (a bare number is px)'
);

// The weight moves as it is; the two retyped keys keep their name and gain a unit.
$out = $fold( array( 'drawerLinkNumWeight' => '600', 'drawerCardTagLetterSpacing' => '-0.02em', 'drawerCardTitleLineHeight' => '22.5px' ) );
same(
	array( 'drawerLinkNumFontWeight' => '600', 'drawerCardTagLetterSpacing' => -0.02, 'drawerCardTagLetterSpacingUnit' => 'em', 'drawerCardTitleLineHeight' => 22.5, 'drawerCardTitleLineHeightUnit' => 'px' ),
	$out['attrs'] ?? null,
	'the weight moves; letter spacing and line height become a number plus a unit'
);

// A value that is not a number with a unit is left and reported.
$out = $fold( array( 'drawerLinkLabelSize' => 'clamp(12px,1vw,14px)', 'drawerCardTagLetterSpacing' => 'normal' ) );
same( array( 'drawerLinkLabelSize' => 'clamp(12px,1vw,14px)', 'drawerCardTagLetterSpacing' => 'normal' ), $out['attrs'] ?? null, 'a function value or a keyword is left as stored' );
same( 2, count( $out['refused'] ?? array() ), 'and each is reported as refused' );

// An empty old value stored nothing, so its key leaves with it.
$out = $fold( array( 'drawerLinkNumSize' => '', 'style' => 'cards' ) );
same( array( 'style' => 'cards' ), $out['attrs'] ?? null, 'an empty old value is removed' );

// The new name already set wins; the old value is dropped and reported.
$out = $fold( array( 'drawerLinkNumSize' => '12px', 'drawerLinkNumFontSize' => 20, 'drawerLinkNumWeight' => '700', 'drawerLinkNumFontWeight' => '500' ) );
same( array( 'drawerLinkNumFontSize' => 20, 'drawerLinkNumFontWeight' => '500' ), $out['attrs'] ?? null, 'the new name wins over the old one' );
same( 2, count( $out['both'] ?? array() ), 'and each clash is reported' );

// Idempotent: the converted attributes fold to nothing.
$done = $fold( array( 'drawerLinkNumSize' => '12px', 'drawerCardTagLetterSpacing' => '-0.02em', 'drawerCardTitleLineHeight' => '1.4' ) );
same( null, $fold( $done['attrs'] ), 'a second fold changes nothing' );
same( null, $fold( array( 'style' => 'cards', 'drawerCardTagLetterSpacing' => 0, 'drawerCardTitleLineHeight' => 1.5 ) ), 'a number under a retyped key is the new shape already' );

// Other blocks and other settings are never touched.
same( null, F::fold( 'sgs/container', array( 'drawerLinkNumSize' => '12px' ) ), 'another block is untouched' );
same( null, $fold( array( 'drawerLinkNumColour' => 'primary', 'drawerLinkNumFontFamily' => 'mono' ) ), 'the colour and family keys keep their names' );

// Whole post: only the changed comment is rewritten, every other byte stays.
$content = "<!-- wp:paragraph -->\n<p>Hi</p>\n<!-- /wp:paragraph -->\n\n<!-- wp:sgs/mega-panel {\"style\":\"cards\",\"drawerLinkNumSize\":\"12px\",\"drawerCardTagLetterSpacing\":\"-0.02em\"} /-->\n\n<!-- wp:sgs/mega-panel {\"style\":\"columns\"} /-->\n";
$res     = ( new F() )->migrate_content( $content );
same( true, $res['changed'], 'a post holding an old key is changed' );
same( "<!-- wp:paragraph -->\n<p>Hi</p>\n<!-- /wp:paragraph -->\n\n<!-- wp:sgs/mega-panel {\"style\":\"cards\",\"drawerLinkNumFontSize\":12,\"drawerLinkNumFontSizeUnit\":\"px\",\"drawerCardTagLetterSpacing\":-0.02,\"drawerCardTagLetterSpacingUnit\":\"em\"} /-->\n\n<!-- wp:sgs/mega-panel {\"style\":\"columns\"} /-->\n", $res['content'], 'only that comment changes' );
$again = ( new F() )->migrate_content( $res['content'] );
same( false, $again['changed'], 'a second run over the result changes nothing' );
same( false, ( new F() )->migrate_content( '<!-- wp:sgs/mega-panel {"style":"cards"} /-->' )['changed'], 'a panel without old keys is left alone' );
same( false, ( new F() )->migrate_content( '<!-- wp:paragraph --><p>x</p><!-- /wp:paragraph -->' )['changed'], 'a post with no mega panel is left alone' );

// One table: the Python migration reads the same JSON, so a row added to one is in the other.
$map = F::map();
same( 9, count( $map['renames'] ), 'the shared table holds the nine retired settings' );
$python = trim( (string) shell_exec( 'python -c "import json,sys; print(1)" 2>&1' ) );
if ( '1' === $python ) {
	$attrs = array( 'drawerLinkNumSize' => '12px', 'drawerLinkNumWeight' => '600', 'drawerLinkLabelSize' => '13', 'drawerCardTagLetterSpacing' => '-0.02em', 'drawerCardTitleLineHeight' => '1.4', 'drawerLinkDescSize' => 'calc(1px + 2px)', 'drawerCardLinkSize' => '', 'style' => 'cards' );
	$file  = tempnam( sys_get_temp_dir(), 'sgsmp' );
	file_put_contents( $file, json_encode( $attrs ) ); // phpcs:ignore WordPress.WP.AlternativeFunctions.json_encode_json_encode -- CLI stub.
	$script = dirname( __DIR__, 2 ) . '/scripts/migrate-mega-panel-drawer-type.py';
	$runner = tempnam( sys_get_temp_dir(), 'sgsmr' );
	file_put_contents( $runner, "import importlib.util, json, sys\nspec = importlib.util.spec_from_file_location('mig', sys.argv[1])\nmod = importlib.util.module_from_spec(spec)\nspec.loader.exec_module(mod)\nprint(json.dumps(mod.convert(json.load(open(sys.argv[2])))[0]))\n" );
	$py = json_decode( (string) shell_exec( 'python ' . escapeshellarg( $runner ) . ' ' . escapeshellarg( $script ) . ' ' . escapeshellarg( $file ) ), true );
	@unlink( $runner ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
	@unlink( $file ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
	$php = $fold( $attrs );
	same( $py, $php['attrs'] ?? null, 'the Python migration and the saved-content fold give the same attributes' );
} else {
	echo "skip  the Python cross-check (no python on the path)\n";
}

echo $fail ? "\n$fail failure(s)\n" : "\nall passed\n";
exit( $fail ? 1 : 0 );
