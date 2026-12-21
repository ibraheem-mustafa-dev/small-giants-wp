<?php
/**
 * Standalone runner for Sgs_Counter_Number_Type_Folder (includes/class-sgs-counter-number-type-folder.php), the rewrite behind
 * `wp sgs counter-number-type-migrate`. Exits 1 on any failure.
 *
 * Run with:
 *   php plugins/sgs-blocks/tests/php/run-counter-number-type-fold-standalone.php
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

require_once dirname( __DIR__, 2 ) . '/includes/class-sgs-counter-number-type-folder.php';

use SGS\Blocks\Sgs_Counter_Number_Type_Folder as F;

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
	return F::fold( 'sgs/counter', $attrs );
};

// The Indus counter: a clamp size and a unitless line height become the group, the style object leaves with them.
$out = $fold( array( 'number' => 1962, 'style' => array( 'typography' => array( 'fontSize' => 'clamp(38px, 4.6vw, 62px)', 'lineHeight' => '1' ) ), 'label' => 'Since' ) );
same(
	array( 'number' => 1962, 'label' => 'Since', 'numberFontSize' => array( 'desktop' => 'clamp(38px, 4.6vw, 62px)' ), 'numberLineHeight' => array( 'desktop' => 1 ) ),
	$out['attrs'] ?? null,
	'a clamp size stays a string under desktop and a unitless line height becomes a number'
);

// A length becomes a number and its unit; a bare number is pixels; a line height keeps a unit the group has.
$out = $fold( array( 'style' => array( 'typography' => array( 'fontSize' => '1.5rem', 'lineHeight' => '22px' ) ) ) );
same( array( 'numberFontSize' => array( 'desktop' => 1.5 ), 'numberFontSizeUnit' => 'rem', 'numberLineHeight' => array( 'desktop' => 22 ), 'numberLineHeightUnit' => 'px' ), $out['attrs'] ?? null, 'a length becomes a number and its unit' );
$out = $fold( array( 'style' => array( 'typography' => array( 'fontSize' => '14', 'lineHeight' => 1.5 ) ) ) );
same( array( 'numberFontSize' => array( 'desktop' => 14 ), 'numberFontSizeUnit' => 'px', 'numberLineHeight' => array( 'desktop' => 1.5 ) ), $out['attrs'] ?? null, 'a bare size is pixels; a numeric line height is unitless' );

// A preset reference and the size slug attribute become the slug; the slug attribute leaves.
$out = $fold( array( 'style' => array( 'typography' => array( 'fontSize' => 'var:preset|font-size|large' ) ) ) );
same( array( 'numberFontSize' => array( 'desktop' => 'large' ) ), $out['attrs'] ?? null, 'a preset reference becomes the slug' );
$out = $fold( array( 'fontSize' => 'small', 'number' => 3 ) );
same( array( 'number' => 3, 'numberFontSize' => array( 'desktop' => 'small' ) ), $out['attrs'] ?? null, 'the size slug attribute moves and is removed' );
$out = $fold( array( 'fontSize' => 'small', 'style' => array( 'typography' => array( 'fontSize' => '20px' ) ) ) );
same( array( 'numberFontSize' => array( 'desktop' => 20 ), 'numberFontSizeUnit' => 'px' ), $out['attrs'] ?? null, 'the style size wins over the slug, and the slug is dropped' );
same( 1, count( $out['both'] ?? array() ), 'and the dropped slug is reported' );

// The other style keys stay; an emptied typography and style are removed.
$out = $fold( array( 'style' => array( 'typography' => array( 'fontSize' => '20px', 'fontWeight' => '600' ), 'spacing' => array( 'padding' => '1px' ) ) ) );
same( array( 'style' => array( 'typography' => array( 'fontWeight' => '600' ), 'spacing' => array( 'padding' => '1px' ) ), 'numberFontSize' => array( 'desktop' => 20 ), 'numberFontSizeUnit' => 'px' ), $out['attrs'] ?? null, 'other style keys stay' );

// A value the group cannot hold is left and reported.
$out = $fold( array( 'style' => array( 'typography' => array( 'fontSize' => 'large', 'lineHeight' => 'normal' ) ) ) );
same( array( 'style' => array( 'typography' => array( 'fontSize' => 'large', 'lineHeight' => 'normal' ) ) ), $out['attrs'] ?? null, 'a keyword size or line height is left as stored' );
same( 2, count( $out['refused'] ?? array() ), 'and each is reported as refused' );

// An empty native value stored nothing, so its key leaves with it.
$out = $fold( array( 'style' => array( 'typography' => array( 'fontSize' => '' ) ), 'number' => 1 ) );
same( array( 'number' => 1 ), $out['attrs'] ?? null, 'an empty native value is removed with its style object' );

// The group wins where it is already set; the native value is dropped and reported.
$out = $fold( array( 'numberFontSize' => array( 'desktop' => 50 ), 'numberLineHeight' => array( 'desktop' => 1.2 ), 'style' => array( 'typography' => array( 'fontSize' => '20px', 'lineHeight' => '2' ) ) ) );
same( array( 'numberFontSize' => array( 'desktop' => 50 ), 'numberLineHeight' => array( 'desktop' => 1.2 ) ), $out['attrs'] ?? null, 'the group wins over the native value' );
same( 2, count( $out['both'] ?? array() ), 'and each clash is reported' );
$out = $fold( array( 'numberFontSize' => array(), 'style' => array( 'typography' => array( 'fontSize' => '20px' ) ) ) );
same( array( 'numberFontSize' => array( 'desktop' => 20 ), 'numberFontSizeUnit' => 'px' ), $out['attrs'] ?? null, 'an empty group size does not count as set' );

// Idempotent: the moved attributes fold to nothing.
$done = $fold( array( 'style' => array( 'typography' => array( 'fontSize' => '62px', 'lineHeight' => '1' ) ) ) );
same( null, $fold( $done['attrs'] ), 'a second fold changes nothing' );

// Other blocks and other settings are never touched.
same( null, F::fold( 'sgs/heading', array( 'style' => array( 'typography' => array( 'fontSize' => '20px' ) ) ) ), 'another block is untouched' );
same( null, $fold( array( 'style' => array( 'typography' => array( 'textAlign' => 'center' ) ), 'number' => 5 ) ), 'a counter with no native size or line height is untouched' );

// Whole post: only the changed comment is rewritten, every other byte stays.
$content = "<!-- wp:paragraph -->\n<p>Hi</p>\n<!-- /wp:paragraph -->\n\n<!-- wp:sgs/counter {\"number\":1962,\"style\":{\"typography\":{\"fontSize\":\"clamp(38px, 4.6vw, 62px)\",\"lineHeight\":\"1\"}}} /-->\n\n<!-- wp:sgs/counter {\"number\":5} /-->\n";
$res     = ( new F() )->migrate_content( $content );
same( true, $res['changed'], 'a post holding a native size is changed' );
same( "<!-- wp:paragraph -->\n<p>Hi</p>\n<!-- /wp:paragraph -->\n\n<!-- wp:sgs/counter {\"number\":1962,\"numberFontSize\":{\"desktop\":\"clamp(38px, 4.6vw, 62px)\"},\"numberLineHeight\":{\"desktop\":1}} /-->\n\n<!-- wp:sgs/counter {\"number\":5} /-->\n", $res['content'], 'only that comment changes' );
$again = ( new F() )->migrate_content( $res['content'] );
same( false, $again['changed'], 'a second run over the result changes nothing' );
same( false, ( new F() )->migrate_content( '<!-- wp:sgs/counter {"number":5} /-->' )['changed'], 'a counter without native settings is left alone' );
same( false, ( new F() )->migrate_content( '<!-- wp:paragraph --><p>x</p><!-- /wp:paragraph -->' )['changed'], 'a post with no counter is left alone' );
$left = ( new F() )->migrate_content( '<!-- wp:sgs/counter {"style":{"typography":{"lineHeight":"normal"}}} /-->' );
same( false, $left['changed'], 'a post whose only value is refused is not rewritten' );
same( 1, count( $left['changes'][0]['refused'] ?? array() ), 'and the refusal is reported' );

// One table: the Python migration reads the same JSON, so the same saved attributes fold to the same result in both.
$python = trim( (string) shell_exec( 'python -c "import json,sys; print(1)" 2>&1' ) );
if ( '1' === $python ) {
	$script = dirname( __DIR__, 2 ) . '/scripts/migrate-counter-number-type.py';
	$runner = tempnam( sys_get_temp_dir(), 'sgscr' );
	file_put_contents( $runner, "import importlib.util, json, sys\nspec = importlib.util.spec_from_file_location('mig', sys.argv[1])\nmod = importlib.util.module_from_spec(spec)\nspec.loader.exec_module(mod)\nprint(json.dumps(mod.convert(json.load(open(sys.argv[2])))[0]))\n" );
	$cases = array(
		array( 'number' => 1, 'style' => array( 'typography' => array( 'fontSize' => 'clamp(38px, 4.6vw, 62px)', 'lineHeight' => '1' ) ) ),
		array( 'style' => array( 'typography' => array( 'fontSize' => '1.5rem', 'lineHeight' => '22px' ), 'spacing' => array( 'padding' => '1px' ) ) ),
		array( 'style' => array( 'typography' => array( 'fontSize' => '14', 'lineHeight' => 1.5 ) ), 'fontSize' => 'small' ),
		array( 'style' => array( 'typography' => array( 'fontSize' => 'var:preset|font-size|large', 'lineHeight' => '120%' ) ) ),
		array( 'style' => array( 'typography' => array( 'fontSize' => 'large', 'lineHeight' => '' ) ), 'numberLineHeightUnit' => 'px' ),
		array( 'fontSize' => 'medium', 'numberFontSize' => array( 'desktop' => 40 ), 'numberLineHeight' => array( 'desktop' => 1 ), 'style' => array( 'typography' => array( 'lineHeight' => '2' ) ) ),
		array( 'style' => array( 'typography' => array( 'fontSize' => '5vw', 'lineHeight' => '1.0' ) ) ),
	);
	$ksort = static function ( $value ) use ( &$ksort ) {
		if ( is_array( $value ) ) {
			ksort( $value );
			return array_map( $ksort, $value );
		}
		return $value;
	};
	foreach ( $cases as $i => $attrs ) {
		$file = tempnam( sys_get_temp_dir(), 'sgscj' );
		file_put_contents( $file, json_encode( $attrs ) ); // phpcs:ignore WordPress.WP.AlternativeFunctions.json_encode_json_encode -- CLI stub.
		$py = json_decode( (string) shell_exec( 'python ' . escapeshellarg( $runner ) . ' ' . escapeshellarg( $script ) . ' ' . escapeshellarg( $file ) ), true );
		@unlink( $file ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		$php = $fold( $attrs );
		same( $ksort( $py ), $ksort( $php['attrs'] ?? $attrs ), 'the Python migration and the saved-content fold agree on case ' . $i );
	}
	@unlink( $runner ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
} else {
	echo "skip  the Python cross-check (no python on the path)\n";
}

echo $fail ? "\n$fail failure(s)\n" : "\nall passed\n";
exit( $fail ? 1 : 0 );
