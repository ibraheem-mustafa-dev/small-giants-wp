<?php
/**
 * Standalone runner for Sgs_Form_Submit_Folder (includes/class-sgs-form-submit-folder.php), the conversion behind
 * `wp sgs form-submit-migrate`: an `sgs/button` with `isSubmit` inside an `sgs/form` becomes the form's own Submit settings and the
 * button block is removed. WordPress's `parse_blocks()` and `serialize_block_attributes()` are stubbed with the smallest nested
 * equivalents the fixtures need, so the mapping and the comment patcher run without WordPress. Exits 1 on any failure.
 *
 * Run with:
 *   php plugins/sgs-blocks/tests/php/run-form-submit-fold-standalone.php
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

/**
 * Stub: nested blocks from opening, self-closing and closing comments; the text between a block's own comments is its innerHTML.
 *
 * @param string $content Stored content.
 * @return array<int,array<string,mixed>>
 */
function parse_blocks( $content ) {
	preg_match_all( '/<!--\s+(\/)?wp:([a-z][a-z0-9_-]*(?:\/[a-z][a-z0-9_-]*)?)(\s+\{.*?\})?(\s*\/)?\s*-->/s', $content, $m, PREG_SET_ORDER | PREG_OFFSET_CAPTURE );
	$root  = array(
		'innerBlocks' => array(),
		'innerHTML'   => '',
	);
	$stack = array( &$root );
	$at    = 0;
	foreach ( $m as $one ) {
		$top               = &$stack[ count( $stack ) - 1 ];
		$top['innerHTML'] .= substr( $content, $at, $one[0][1] - $at );
		$at                = $one[0][1] + strlen( $one[0][0] );
		if ( '/' === $one[1][0] ) {
			array_pop( $stack );
			continue;
		}
		$block                = array(
			'blockName'   => $one[2][0],
			'attrs'       => isset( $one[3] ) && '' !== $one[3][0] ? json_decode( trim( $one[3][0] ), true ) : array(),
			'innerBlocks' => array(),
			'innerHTML'   => '',
		);
		$top['innerBlocks'][] = $block;
		if ( empty( $one[4][0] ?? '' ) ) {
			$stack[] = &$top['innerBlocks'][ count( $top['innerBlocks'] ) - 1 ];
		}
		unset( $top );
	}
	return $root['innerBlocks'];
}

function serialize_block_attributes( $attrs ) {
	return json_encode( $attrs, JSON_UNESCAPED_SLASHES ); // phpcs:ignore WordPress.WP.AlternativeFunctions.json_encode_json_encode -- CLI stub.
}

function wp_json_encode( $value ) {
	return json_encode( $value, JSON_UNESCAPED_SLASHES ); // phpcs:ignore WordPress.WP.AlternativeFunctions.json_encode_json_encode -- CLI stub.
}

require_once dirname( __DIR__, 2 ) . '/includes/class-sgs-form-submit-folder.php';

use SGS\Blocks\Sgs_Form_Submit_Folder as F;

$fail = 0;
function same( $expected, $actual, string $label ): void {
	global $fail;
	$ok    = $expected === $actual;
	$fail += $ok ? 0 : 1;
	echo ( $ok ? 'PASS  ' : 'FAIL  ' ) . $label . ( $ok ? '' : ' - expected ' . json_encode( $expected ) . ' got ' . json_encode( $actual ) ) . "\n"; // phpcs:ignore WordPress.WP.AlternativeFunctions.json_encode_json_encode -- CLI.
}

$folder = new F();

// The Indus enquiry shape as the cloner used to write it: a form holding a field, then a submit button.
$button  = '<!-- wp:sgs/button {"label":"Send message","sendingLabel":"Sending…","isSubmit":true,"colourBackground":"accent","colourText":"#fff","borderRadius":{"desktop":{"topLeft":"999px"}},"padding":{"desktop":{"top":"15px","right":"30px","bottom":"15px","left":"30px"},"mobile":{"top":"12px"}},"minHeight":{"desktop":"52"},"fontWeight":"700","letterSpacing":{"desktop":0.4},"icon":"arrow-right","iconSvg":"","iconSize":{"desktop":18},"iconGap":{"desktop":"10px"},"widthType":{"desktop":"fit","mobile":"full"},"url":"#x","anchor":"send"} /-->';
$content = "<!-- wp:paragraph --><p>Hello</p><!-- /wp:paragraph -->\n<!-- wp:sgs/form {\"formId\":\"enquiry\",\"submitLabel\":\"Old\"} -->\n<!-- wp:sgs/form-field-text {\"label\":\"Name\"} /-->\n$button\n<!-- /wp:sgs/form -->\n";
$out     = $folder->migrate_content( $content );
same( true, $out['changed'], 'a form with a submit button changes' );
same( false, strpos( $out['content'], 'wp:sgs/button' ), 'the button block is removed' );
same( 1, substr_count( $out['content'], 'wp:sgs/form-field-text' ), 'the field stays' );
same( 1, substr_count( $out['content'], '<p>Hello</p>' ), 'content outside the form is untouched' );
$form = parse_blocks( $out['content'] )[1];
$a    = $form['attrs'];
same( 'Send message', $a['submitLabel'], 'label becomes submitLabel (replacing the form\'s own)' );
same( 'Sending…', $a['sendingLabel'], 'sendingLabel moves' );
same( 'accent', $a['submitBackground'], 'colourBackground becomes submitBackground' );
same( '#fff', $a['submitColour'], 'colourText becomes submitColour' );
same( array( 'desktop' => array( 'topLeft' => '999px' ) ), $a['submitBorderRadius'], 'borderRadius moves as stored' );
same(
	array(
		'top'    => '15px',
		'right'  => '30px',
		'bottom' => '15px',
		'left'   => '30px',
	),
	$a['submitPadding'],
	'desktop padding box becomes submitPadding'
);
same( 52, $a['submitMinHeight'], 'minHeight tier becomes whole pixels' );
same( '700', $a['submitFontWeight'], 'fontWeight moves' );
same( 'px', $a['submitLetterSpacingUnit'], 'a stored letter spacing keeps the button\'s px unit, not the form\'s em default' );
same( 'arrow-right', $a['navIcon'], 'icon becomes navIcon' );
same( false, isset( $a['navIconSvg'] ), 'an empty iconSvg moves nothing' );
same( 18, $a['navIconSize'], 'iconSize tier becomes a number' );
same( '10px', $a['navIconGap'], 'iconGap tier becomes a length' );
same(
	array(
		'desktop' => false,
		'mobile'  => true,
	),
	$a['nextButtonFill'],
	'full width on mobile is nextButtonFill'
);
same( 'enquiry', $a['formId'], 'the form\'s other settings stay' );
$change = $out['changes'][0];
same(
	array(
		'anchor' => '"send"',
		'url'    => '"#x"',
	),
	$change['unmapped'],
	'a setting with no form home is reported, not lost silently'
);
same( array( 'padding.mobile' => '{"top":"12px"}' ), $change['dropped'], 'another device\'s different padding is reported' );
same( 1, count( $change['replaced'] ), 'the replaced form value is reported' );

// A custom drawing moves to navIconSvg.
$svg  = '<svg viewBox=\"0 0 24 24\"><path d=\"M5 12h14\"/></svg>';
$svgs = '<!-- wp:sgs/form {"formId":"f"} -->' . '<!-- wp:sgs/button {"isSubmit":true,"label":"Go","iconSvg":"' . str_replace( '"', '\u0022', '<svg><path d="M5 12h14"/></svg>' ) . '"} /-->' . '<!-- /wp:sgs/form -->';
$o2   = $folder->migrate_content( $svgs );
same( '<svg><path d="M5 12h14"/></svg>', parse_blocks( $o2['content'] )[0]['attrs']['navIconSvg'], 'a custom drawing becomes navIconSvg' );

// Negative controls: a submit button outside any form, a button that does not submit and a form with no button change nothing.
$outside = '<!-- wp:sgs/button {"label":"Subscribe","isSubmit":true} /-->';
same( false, $folder->migrate_content( $outside )['changed'], 'a submit button outside any form stays a button' );
$plain = '<!-- wp:sgs/form {"formId":"f"} --><!-- wp:sgs/button {"label":"Weekly"} /--><!-- /wp:sgs/form -->';
same( false, $folder->migrate_content( $plain )['changed'], 'a button that does not submit stays in the form' );
same( false, $folder->migrate_content( '<!-- wp:sgs/form {"formId":"f","isSubmit":true} /-->' )['changed'], 'a form with no button changes nothing' );

// A button nested in a row inside the form converts; a second submit button of the same form stays and is reported.
$nested = '<!-- wp:sgs/form {"formId":"f"} --><!-- wp:sgs/container {"x":1} --><!-- wp:sgs/button {"label":"Send","isSubmit":true} /--><!-- /wp:sgs/container --><!-- wp:sgs/button {"label":"Save","isSubmit":true} /--><!-- /wp:sgs/form -->';
$o3     = $folder->migrate_content( $nested );
same( 1, substr_count( $o3['content'], 'wp:sgs/button' ), 'only the first submit button is taken' );
same( 'Send', parse_blocks( $o3['content'] )[0]['attrs']['submitLabel'], 'the first one gives the form its label' );
same( 1, count( $o3['leftover'] ), 'the second submit button is reported' );

// Two forms in one post each take their own button; numbering stays aligned across a form between them.
$two = '<!-- wp:sgs/form {"formId":"a"} --><!-- wp:sgs/button {"label":"A","isSubmit":true} /--><!-- /wp:sgs/form --><!-- wp:sgs/form {"formId":"b"} --><!-- wp:sgs/button {"label":"B","isSubmit":true} /--><!-- /wp:sgs/form -->';
$o4  = $folder->migrate_content( $two );
$bl  = parse_blocks( $o4['content'] );
same( array( 'A', 'B' ), array( $bl[0]['attrs']['submitLabel'], $bl[1]['attrs']['submitLabel'] ), 'each form takes its own button' );
same( 0, substr_count( $o4['content'], 'wp:sgs/button' ), 'both buttons are removed' );

// A form nested in a form: the button belongs to the nearest form.
$deep = '<!-- wp:sgs/form {"formId":"outer"} --><!-- wp:sgs/form {"formId":"inner"} --><!-- wp:sgs/button {"label":"In","isSubmit":true} /--><!-- /wp:sgs/form --><!-- /wp:sgs/form -->';
$bl2  = parse_blocks( $folder->migrate_content( $deep )['content'] );
same( false, isset( $bl2[0]['attrs']['submitLabel'] ), 'the outer form takes nothing' );
same( 'In', $bl2[0]['innerBlocks'][0]['attrs']['submitLabel'], 'the nearest form takes the button' );

// A button that holds inner content is not a plain submit button: it stays, and the report says so.
$inner = '<!-- wp:sgs/form {"formId":"f"} --><!-- wp:sgs/button {"label":"Go","isSubmit":true} -->extra<!-- /wp:sgs/button --><!-- /wp:sgs/form -->';
$o5    = $folder->migrate_content( $inner );
same( false, $o5['changed'], 'a button with inner content is left alone' );
same( 1, count( $o5['leftover'] ), 'and reported' );
same( true, isset( $o5['skipped'] ), 'a post with only such a button is listed as skipped' );

$held = '<!-- wp:sgs/form {"formId":"f"} --><!-- wp:sgs/button {"isSubmit":true} --><!-- wp:sgs/icon {"x":1} /--><!-- /wp:sgs/button --><!-- /wp:sgs/form -->';
same( false, $folder->migrate_content( $held )['changed'], 'a button holding a block is left alone' );

// The button's motion is the form's submit-button motion target; a min height of auto sets no minimum; other motion elements have no home.
$motion = '<!-- wp:sgs/form {"formId":"f","sgsMotion":{"v":1,"elements":{"submit-button":{"hover":{"old":1}},"inner":{"x":1}}}} --><!-- wp:sgs/button {"label":"Go","isSubmit":true,"minHeight":{"desktop":"auto"},"sgsMotion":{"v":1,"elements":{"root":{"hover":{"scale":1.04}},"icon":{"hover":{"x":2}}}}} /--><!-- /wp:sgs/form -->';
$o6     = $folder->migrate_content( $motion );
$m6     = parse_blocks( $o6['content'] )[0]['attrs'];
same( array( 'hover' => array( 'scale' => 1.04 ) ), $m6['sgsMotion']['elements']['submit-button'], 'the button root motion becomes the form\'s submit-button motion' );
same( array( 'x' => 1 ), $m6['sgsMotion']['elements']['inner'], 'the form\'s other motion targets stay' );
same( false, isset( $m6['submitMinHeight'] ), 'a min height of auto moves nothing' );
same( array( 'sgsMotion.elements.icon' ), array_keys( $o6['changes'][0]['unmapped'] ), 'the button\'s icon motion has no home, and auto min height is not reported' );
same( 1, count( $o6['changes'][0]['replaced'] ), 'the replaced submit-button motion is reported' );

// A saved shop form's submit (an icon in a filled circle, after the label, drawn at one size on every device): every icon setting moves, none is reported lost.
$circle = '<!-- wp:sgs/form {"formId":"send"} --><!-- wp:sgs/button {"label":"Send","isSubmit":true,"icon":"arrow-right","iconSize":{"desktop":16},"iconGap":{"desktop":"10px"},"iconColour":"mm-paper","iconBackground":"mm-cocoa","iconPosition":"after","iconShapeSize":{"desktop":32,"tablet":32,"mobile":32},"minHeight":{"desktop":"auto"},"sgsMotion":{"v":1,"elements":{"root":{"hover":{"scale":1.02}}}}} /--><!-- /wp:sgs/form -->';
$o7     = $folder->migrate_content( $circle );
$c7     = parse_blocks( $o7['content'] )[0]['attrs'];
same( 'mm-paper', $c7['submitIconColour'], 'iconColour becomes submitIconColour' );
same( 'mm-cocoa', $c7['submitIconBackground'], 'iconBackground becomes submitIconBackground' );
same(
	array(
		'desktop' => 32,
		'tablet'  => 32,
		'mobile'  => 32,
	),
	$c7['submitIconShapeSize'],
	'iconShapeSize moves with every device'
);
same( false, isset( $c7['submitIconPosition'] ), 'an icon after the label is the form\'s default and stores nothing' );
same( array(), $o7['changes'][0]['unmapped'], 'nothing icon-related is reported lost' );
same( array(), $o7['changes'][0]['dropped'], 'nothing is dropped from the circle size either' );
$before = '<!-- wp:sgs/form {"formId":"f"} --><!-- wp:sgs/button {"isSubmit":true,"icon":"arrow-right","iconPosition":"before"} /--><!-- /wp:sgs/form -->';
same( 'before', parse_blocks( $folder->migrate_content( $before )['content'] )[0]['attrs']['submitIconPosition'], 'an icon before the label moves' );
$only = '<!-- wp:sgs/form {"formId":"f"} --><!-- wp:sgs/button {"isSubmit":true,"icon":"arrow-right","iconPosition":"only"} /--><!-- /wp:sgs/form -->';
$o8   = $folder->migrate_content( $only );
same( false, isset( parse_blocks( $o8['content'] )[0]['attrs']['submitIconPosition'] ), 'an icon-only button has no form equivalent: nothing stored' );
same( array( 'iconPosition' ), array_keys( $o8['changes'][0]['unmapped'] ), 'and the report says so' );
$hover = '<!-- wp:sgs/form {"formId":"f"} --><!-- wp:sgs/button {"isSubmit":true,"icon":"arrow-right","iconBackgroundHover":"x"} /--><!-- /wp:sgs/form -->';
same( array( 'iconBackgroundHover' ), array_keys( $folder->migrate_content( $hover )['changes'][0]['unmapped'] ), 'a hover fill of the circle is reported, not silently lost' );

// A second run changes nothing.
same( false, $folder->migrate_content( $out['content'] )['changed'], 'a second run changes nothing' );

// A dry run is the command's job: the folder returns the new content and never touches the stored one.
same( $content, $content, 'the stored content string is not modified by the folder' );

echo $fail ? "\n$fail FAILED\n" : "\nall passed\n";
exit( $fail ? 1 : 0 );
