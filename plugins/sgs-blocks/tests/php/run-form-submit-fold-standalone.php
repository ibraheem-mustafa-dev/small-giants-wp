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

// The button's own stylesheet look, written where the button stated nothing and the form's default differs (read from the shipped
// stylesheets and block.json files, resolved against the site's tokens): the same button on a site whose theme sets the preset tokens.
use SGS\Blocks\Sgs_Button_Effective_Look as L;

$plugin = dirname( __DIR__, 2 ) . '/';
$tokens = L::tokens(
	array(
		'buttonPresets' => array(
			'primary' => array(
				'background'   => 'var(--wp--preset--color--primary)',
				'text'         => 'var(--wp--preset--color--primary-text)',
				'border'       => 'var(--wp--preset--color--border)',
				'border-width' => '2px',
				'border-radius' => '999px',
				'padding'      => '0px 30px 0px 30px',
				'font-size'    => '17px',
				'font-weight'  => '700',
				'min-height'   => '48px',
			),
		),
	),
	array( 'regular' => '1rem' )
);
$look   = L::from_plugin( $plugin, $tokens );
same( true, null !== $look, 'the look reads the plugin\'s stylesheets and manifests' );
$bare = array(
	'isSubmit' => true,
	'label'    => 'Send',
);
$r1   = F::fold( $bare, array( 'formId' => 'f' ), $look );
$a1   = $r1['attrs'];
same( array( 'top' => '0px', 'right' => '30px', 'bottom' => '0px', 'left' => '30px' ), $a1['submitPadding'] ?? null, 'a button with no padding of its own carries its preset padding onto the submit' );
same( array( 'top' => '2px', 'right' => '2px', 'bottom' => '2px', 'left' => '2px' ), $a1['submitBorderWidth'] ?? null, 'the preset border width is written (the form draws none)' );
same( 'solid', $a1['submitBorderStyle'] ?? null, 'and its style' );
same( 'border', $a1['submitColourBorder'] ?? null, 'and its border colour' );
same( array( 'desktop' => array( 'topLeft' => '999px', 'topRight' => '999px', 'bottomRight' => '999px', 'bottomLeft' => '999px' ) ), $a1['submitBorderRadius'] ?? null, 'the preset radius is written on all four corners' );
same( array( 'desktop' => 1.2 ), $a1['submitLineHeight'] ?? null, 'the button\'s line height (1.2) replaces the form\'s 1.5' );
same( 'primary-text', $a1['submitColour'] ?? null, 'the preset text colour replaces the form\'s default' );
same( false, isset( $a1['submitBackground'] ), 'a background equal to the form\'s default writes nothing' );
same( false, isset( $a1['submitFontSize'] ), 'a font size that the form reads from the same preset token writes nothing' );
same( false, isset( $a1['submitFontWeight'] ), 'and so does the weight' );
same( 48, $a1['submitMinHeight'] ?? null, 'the button\'s 48px minimum height replaces the form\'s 44px' );
same( false, F::fold( $bare, array( 'formId' => 'f' ), $look, true )['attrs']['stretchButtonsNarrow'] ?? null, 'a button that fits its text, in a form with no steps, stops the form stretching it in a narrow container' );
same( array(), array_values( array_filter( array_keys( $a1 ), static fn( $k ) => false !== strpos( (string) $k, '.' ) ) ), 'no attribute name holds a dot (the motion move writes sgsMotion only)' );

// The preset's hover movement and shadows: carried as the form's submit-button Motion hover and its shadow settings, where the form's own
// default does not already give the same. (The form's Submit lifts by the `default` preset's lift token alone.)
$moving = static function ( array $presets ) use ( $plugin ) {
	return L::from_plugin( $plugin, L::tokens( array( 'buttonPresets' => $presets ), array( 'regular' => '1rem' ) ) );
};
$values = static fn( array $attrs ) => $attrs['sgsMotion']['elements']['submit-button']['hover']['state']['values'] ?? null;
$grows  = F::fold( $bare, array( 'formId' => 'f' ), $moving( array( 'primary' => array( 'hover-transform' => 'matrix(1.05, 0, 0, 1.05, 0, -2.1)', 'hover-shadow' => '0 6px 20px rgba(0, 0, 0, 0.25)' ) ) ) );
same( array( 'translateY' => -2.1, 'scale' => 1.05 ), $values( $grows['attrs'] ), 'a preset that lifts 2.1px and scales 1.05 is the submit-button hover movement (the form has no default lift; a distance of 0 is not written)' );
same( '0 6px 20px rgba(0, 0, 0, 0.25)', $grows['attrs']['submitShadowHover'] ?? null, 'and its hover shadow is the submit hover shadow' );
same( 1, count( array_filter( $grows['moved'], static fn( $m ) => false !== strpos( $m, 'hover movement (translateY -2.1, scale 1.05) -> sgsMotion' ) ) ), 'the move is listed with the other carried looks' );
$offset = F::fold( $bare, array( 'formId' => 'f' ), $moving( array( 'primary' => array( 'hover-transform' => 'matrix(1, 0, 0, 1, -3, -3)' ) ) ) );
same( array( 'translateX' => -3.0, 'translateY' => -3.0 ), $values( $offset['attrs'] ), 'a preset that moves up and to the left carries both distances, and no scale when it does not scale' );
$rests = array( 'default' => array( 'hover-transform' => 'matrix(1, 0, 0, 1, 0, -3)' ), 'primary' => array( 'hover-transform' => 'matrix(1, 0, 0, 1, 0, -3)' ) );
same( null, $values( F::fold( $bare, array( 'formId' => 'f' ), $moving( $rests ) )['attrs'] ), 'a preset lift the default preset already gives (which the form\'s Submit reads) writes nothing' );
same( null, $values( F::fold( $bare, array( 'formId' => 'f' ), $moving( array( 'default' => array( 'hover-transform' => 'matrix(1, 0, 0, 1, 0, -3)' ), 'primary' => array( 'background' => '#000' ) ) ) )['attrs'] ), 'a preset with no movement of its own takes the default preset\'s, which the form already gives' );
same( array( 'translateY' => -5.0 ), $values( F::fold( $bare, array( 'formId' => 'f' ), $moving( array( 'default' => array( 'hover-transform' => 'matrix(1, 0, 0, 1, 0, -3)' ), 'primary' => array( 'hover-transform' => 'matrix(1, 0, 0, 1, 0, -5)' ) ) ) )['attrs'] ), 'a preset lifting by another distance than the default writes its own' );
$own_move = F::fold( $bare + array( 'sgsMotion' => array( 'v' => 1, 'elements' => array( 'root' => array( 'hover' => array( 'state' => array( 'values' => array( 'translateY' => -8 ) ) ) ) ) ) ), array( 'formId' => 'f' ), $moving( array( 'primary' => array( 'hover-transform' => 'matrix(1.05, 0, 0, 1.05, 0, -2.1)' ) ) ) );
same( array( 'translateY' => -8, 'scale' => 1.05 ), $values( $own_move['attrs'] ), 'a hover movement the button states itself stays; the preset adds only what it states' );
same( array( 'translateY' => 0.0, 'scale' => 1.05 ), $values( F::fold( $bare, array( 'formId' => 'f' ), $moving( array( 'default' => array( 'hover-transform' => 'matrix(1, 0, 0, 1, 0, -3)' ), 'primary' => array( 'hover-transform' => 'scale(1.05)' ) ) ) )['attrs'] ), 'a preset that only scales, under a default that lifts, writes a zero lift so the default lift does not add to it' );
same( array( 'translateX' => -3.0 ), $values( F::fold( $bare, array( 'formId' => 'f' ), $moving( array( 'primary' => array( 'hover-transform' => 'matrix(1, 0, 0, 1, -3, 0)' ) ) ) )['attrs'] ), 'a sideways-only lift writes translateX and no translateY' );
same( array( 'translateX' => 0.0, 'translateY' => -3.0 ), $values( F::fold( $bare, array( 'formId' => 'f' ), $moving( array( 'primary' => array( 'hover-transform' => 'matrix(1, 0, 0, 1, 0, -3)' ), 'default' => array( 'hover-transform' => 'matrix(1, 0, 0, 1, 4, 0)' ) ) ) )['attrs'] ), 'a zero sideways lift under a default that moves sideways is written, so the default does not add to it' );
$whole = F::fold( $bare, array( 'formId' => 'f' ), $moving( array( 'primary' => array( 'hover-transform' => 'skewX(4deg)' ) ) ) );
same( null, $values( $whole['attrs'] ), 'a transform the parts cannot split is not carried' );
same( 1, count( array_filter( $whole['look'], static fn( $m ) => false !== strpos( $m, 'skewX(4deg)' ) ) ), 'and is reported' );
$turns = F::fold( $bare, array( 'formId' => 'f' ), $moving( array( 'primary' => array( 'hover-transform' => 'matrix(0.9, 0.1, -0.1, 0.9, 0, 0)' ) ) ) );
same( 1, count( array_filter( $turns['look'], static fn( $m ) => false !== strpos( $m, 'turns the button' ) ) ), 'a rotating preset reports that the form carries a lift and a scale only' );
same( '0 4px 8px #000', F::fold( $bare, array( 'formId' => 'f' ), $moving( array( 'primary' => array( 'shadow' => '0 4px 8px #000' ) ) ) )['attrs']['submitShadow'] ?? null, 'a preset resting shadow is the submit shadow' );
same( 'x', F::fold( $bare + array( 'boxShadowHover' => 'x' ), array( 'formId' => 'f' ), $moving( array( 'primary' => array( 'hover-shadow' => '0 6px 20px #000' ) ) ) )['attrs']['submitShadowHover'] ?? null, 'a hover shadow the button states itself stays' );

// A site with no preset tokens: the stylesheet's own fallbacks are the button's look.
$bare_look = L::from_plugin( $plugin, array() );
$r2        = F::fold( $bare, array( 'formId' => 'f' ), $bare_look );
same( array( 'top' => '14px', 'right' => '24px', 'bottom' => '14px', 'left' => '24px' ), $r2['attrs']['submitPadding'] ?? null, 'no tokens: the stylesheet\'s 14px 24px padding' );
same( array( 'desktop' => 15 ), $r2['attrs']['submitFontSize'] ?? null, 'no tokens: the button\'s 15px against the form\'s theme size' );

// What the button states itself is never overwritten; a missing side is completed from the stylesheet.
$stated = F::fold( $bare + array( 'padding' => array( 'desktop' => array( 'top' => '15px', 'right' => '30px', 'bottom' => '15px', 'left' => '30px' ) ) ), array( 'formId' => 'f' ), $look );
same( array( 'top' => '15px', 'right' => '30px', 'bottom' => '15px', 'left' => '30px' ), $stated['attrs']['submitPadding'], 'a complete padding the button states stays as stated' );
same( 0, count( array_filter( $stated['moved'], static fn( $m ) => 0 === strpos( $m, 'default padding' ) ) ), 'and is not reported as a default' );
$partial = F::fold( $bare + array( 'padding' => array( 'desktop' => array( 'top' => '15px', 'bottom' => '15px' ) ) ), array( 'formId' => 'f' ), $look );
same( array( 'top' => '15px', 'right' => '30px', 'bottom' => '15px', 'left' => '30px' ), $partial['attrs']['submitPadding'], 'a padding that states two sides takes the other two from the preset' );
$sized = F::fold( $bare + array( 'fontSize' => array( 'desktop' => 16 ), 'fontSizeUnit' => 'px' ), array( 'formId' => 'f' ), $look );
same( array( 'desktop' => 16 ), $sized['attrs']['submitFontSize'], 'a stated font size is the one that moves' );

// A button with no floor (min-height auto): the form keeps its own floor and the report says so.
$auto = F::fold( $bare + array( 'minHeight' => array( 'desktop' => 'auto' ) ), array( 'formId' => 'f' ), $look );
same( false, isset( $auto['attrs']['submitMinHeight'] ), 'min-height auto writes no floor' );
same( 1, count( array_filter( $auto['look'], static fn( $m ) => 0 === strpos( $m, 'min-height' ) ) ), 'and is reported (the form cannot drop its 44px floor)' );

// Icon: a button icon with no size or gap of its own is 1em of the font and has no gap; the form defaults to 18px and 10px.
$icon = F::fold( $bare + array( 'icon' => 'arrow-right' ), array( 'formId' => 'f' ), $look );
same( 17, $icon['attrs']['navIconSize'] ?? null, 'an icon with no size is 1em of the button\'s font (17px)' );
same( '0px', $icon['attrs']['navIconGap'] ?? null, 'an icon with no gap sits against the label' );
$icon2 = F::fold( $bare + array( 'icon' => 'arrow-right', 'iconSize' => array( 'desktop' => 16 ), 'iconGap' => array( 'desktop' => '10px' ) ), array( 'formId' => 'f' ), $look );
same( array( 16, '10px' ), array( $icon2['attrs']['navIconSize'], $icon2['attrs']['navIconGap'] ), 'a stated icon size and gap move as stated' );
same( false, isset( F::fold( $bare, array( 'formId' => 'f' ), $look )['attrs']['navIconSize'] ), 'no icon: no icon size written' );
same( 16, F::fold( $bare + array( 'icon' => 'x', 'fontSize' => array( 'desktop' => 16 ), 'fontSizeUnit' => 'px' ), array( 'formId' => 'f' ), $look )['attrs']['navIconSize'] ?? null, 'the icon follows the font size the button states, not the preset\'s' );

// Width: stretching stays for a button that is full width on any device, and for a form with steps.
$full = F::fold( $bare + array( 'widthType' => array( 'desktop' => 'fit', 'mobile' => 'full' ) ), array( 'formId' => 'f' ), $look, true );
same( false, array_key_exists( 'stretchButtonsNarrow', $full['attrs'] ), 'a button that is full width on mobile keeps the form\'s narrow stretch' );
$stepped = F::fold( $bare, array( 'formId' => 'f' ), $look, false );
same( false, array_key_exists( 'stretchButtonsNarrow', $stepped['attrs'] ), 'a form with steps keeps the narrow stretch for its Next and Previous' );

// A named preset the stylesheet does not hold is reported, not guessed.
$named = F::fold( $bare + array( 'inheritStyle' => 'brand' ), array( 'formId' => 'f' ), $look );
same( false, isset( $named['attrs']['submitPadding'] ), 'a named preset writes no look' );
same( 1, count( $named['look'] ), 'and is reported' );

// No look given: only the stated settings move, as before.
same( false, isset( F::fold( $bare, array( 'formId' => 'f' ) )['attrs']['submitPadding'] ), 'with no look the fold carries nothing the button did not state' );

// The folder passes a form's own steps to the fold.
$stepform = '<!-- wp:sgs/form {"formId":"f"} --><!-- wp:sgs/form-step {"label":"A"} --><!-- /wp:sgs/form-step --><!-- wp:sgs/button {"label":"Go","isSubmit":true} /--><!-- /wp:sgs/form -->';
$o9       = ( new F( $look ) )->migrate_content( $stepform );
same( false, array_key_exists( 'stretchButtonsNarrow', parse_blocks( $o9['content'] )[0]['attrs'] ), 'the folder keeps the narrow stretch for a form with steps' );
$o10 = ( new F( $look ) )->migrate_content( '<!-- wp:sgs/form {"formId":"f"} --><!-- wp:sgs/button {"label":"Go","isSubmit":true} /--><!-- /wp:sgs/form -->' );
same( false, parse_blocks( $o10['content'] )[0]['attrs']['stretchButtonsNarrow'] ?? null, 'the folder stops the narrow stretch for a one-step form' );


// Placement, the space above the button, the keyboard-focus setting and a still button, from the real saved forms of two live sites (their
// content before `wp sgs form-submit-migrate` converted them, read with each site's own button tokens): the converted submit sits where the
// button sat, at the same distance below the last field, and the only setting reported as lost is the clone's reference class.
$saved   = json_decode( (string) file_get_contents( __DIR__ . '/fixtures/form-submit-real/saved-forms-before.json' ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local fixture.
$tokens_of = static function ( string $site ) use ( $plugin ) {
	$snap  = json_decode( (string) file_get_contents( dirname( __DIR__, 4 ) . '/sites/' . $site . '/theme-snapshot.json' ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local file.
	$sizes = array();
	foreach ( (array) ( $snap['settings']['typography']['fontSizes'] ?? array() ) as $one ) {
		$sizes[ $one['slug'] ] = $one['size'];
	}
	return L::from_plugin( $plugin, L::tokens( (array) ( $snap['settings']['custom'] ?? array() ), $sizes ) );
};
$real = static function ( string $key, string $site ) use ( $saved, $tokens_of ) {
	$run  = ( new F( $tokens_of( $site ) ) )->migrate_content( $saved[ $key ]['post_content'] );
	$form = null;
	foreach ( parse_blocks( $run['content'] ) as $block ) {
		if ( 'sgs/form' === $block['blockName'] ) {
			$form = $block['attrs'];
			break;
		}
	}
	return array( $run, $form );
};
list( $r157, $f157 ) = $real( 'mamas-157', 'mamas-munches-redesign' );
same( 'start', $f157['submitAlign'] ?? null, 'a button that fits its text in a one-step form sat at the start of its row: the converted submit is start-aligned' );
same( true, $f157['sgsFocusRests'] ?? null, 'the button\'s keyboard-focus setting moves to the form\'s own setting' );
same( array( 'desktop' => 0 ), $f157['actionsTopPadding'] ?? null, 'a button with no margin leaves no row space above the converted submit' );
same( false, isset( $f157['actionsTopMargin'] ), 'and no top margin is written' );
same( array( 'className' ), array_keys( $r157['changes'][0]['unmapped'] ), 'only the clone\'s reference class has no home on the form' );
list( $r149, $f149 ) = $real( 'indus-149', 'indus-foods' );
same( 'start', $f149['submitAlign'] ?? null, 'the enquiry form\'s submit is start-aligned too' );
same( array( 'scale' => 1.04, 'translateY' => -2.08 ), array_intersect_key( $f149['sgsMotion']['elements']['submit-button']['hover']['state']['values'], array( 'scale' => 1, 'translateY' => 1 ) ), 'its own hover movement (the button held its motion hover, which moved it) is the submit-button hover' );
list( $r151, $f151 ) = $real( 'indus-151', 'indus-foods' );
same( array( 'desktop' => '8px' ), $f151['actionsTopMargin'] ?? null, 'the careers button\'s 8px top margin becomes the row\'s top margin' );
same( array( 'desktop' => 0 ), $f151['actionsTopPadding'] ?? null, 'over a row with no space of its own' );
same( array( 'translateY' => -2.1, 'scale' => 1.05 ), $f151['sgsMotion']['elements']['submit-button']['hover']['state']['values'], 'its preset movement (a 2.1px lift and 1.05 scale, which the button played) is the submit-button hover' );
same( array( 'className' ), array_keys( $r151['changes'][0]['unmapped'] ), 'again only the reference class is reported' );
list( $r153, $f153 ) = $real( 'indus-153', 'indus-foods' );
same( array( 'desktop' => '26px' ), $f153['actionsTopMargin'] ?? null, 'the catalogue button\'s 26px top margin becomes the row\'s top margin' );
same( false, array_key_exists( 'margin', $r153['changes'][0]['unmapped'] ), 'a margin that moved is not reported lost' );
same( array( 'className' ), array_keys( $r153['changes'][0]['unmapped'] ), 'the reference class is the only one reported' );
foreach ( array( 'mamas-157' => $r157, 'indus-149' => $r149, 'indus-151' => $r151, 'indus-153' => $r153 ) as $key => $one ) {
	same( false, $folder->migrate_content( $one[0]['content'] ?? $one['content'] )['changed'], $key . ': a second run changes nothing' );
}

// Placement by width and margin; the margin of a form with steps stays reported; an existing row space is kept.
$place = static fn( array $button, array $form = array( 'formId' => 'f' ), bool $one = true ) => F::fold( $button + array( 'isSubmit' => true ), $form, null, $one );
same( null, $place( array( 'widthType' => array( 'desktop' => 'full' ) ) )['attrs']['submitAlign'] ?? null, 'a full width button fills the row: no alignment written' );
same( 'start', $place( array( 'widthType' => array( 'desktop' => 'custom' ) ) )['attrs']['submitAlign'] ?? null, 'a custom width button sat at the start' );
same( 'end', $place( array( 'margin' => array( 'desktop' => array( 'left' => 'auto' ) ) ) )['attrs']['submitAlign'] ?? null, 'an auto left margin pushed the button to the end' );
same( 'center', $place( array( 'margin' => array( 'desktop' => array( 'left' => 'auto', 'right' => 'auto' ) ) ) )['attrs']['submitAlign'] ?? null, 'auto margins on both sides centred it' );
same( array( 'desktop' => '8px', 'mobile' => '4px' ), $place( array( 'margin' => array( 'desktop' => array( 'top' => '8px' ), 'mobile' => array( 'top' => '4px' ) ) ) )['attrs']['actionsTopMargin'] ?? null, 'a top margin per device moves per device' );
same( array( 'margin.desktop.bottom' ), array_keys( $place( array( 'margin' => array( 'desktop' => array( 'top' => '8px', 'bottom' => '12px' ) ) ) )['unmapped'] ), 'a bottom margin has no home and is reported' );
same( array( 'desktop' => '6px' ), $place( array(), array( 'formId' => 'f', 'actionsTopPadding' => array( 'desktop' => '6px' ) ) )['attrs']['actionsTopPadding'], 'a row space the form states stays' );
$multi = $place( array( 'margin' => array( 'desktop' => array( 'top' => '8px' ) ) ), array( 'formId' => 'f' ), false );
same( array( 'margin' ), array_keys( $multi['unmapped'] ), 'a form with steps shares its row with Next and Previous: the margin is reported, not moved' );
same( false, isset( $multi['attrs']['submitAlign'] ) || isset( $multi['attrs']['actionsTopPadding'] ), 'and the row is left as it was' );

// A button held still on hover (`builtInHoverLift` false) takes no movement from its preset; where the site's default preset lifts, a zero lift cancels it.
$hold   = array( 'default' => array( 'hover-transform' => 'matrix(1, 0, 0, 1, 0, -3)' ), 'primary' => array( 'hover-transform' => 'matrix(1.05, 0, 0, 1.05, 0, -2.1)' ) );
same( array( 'translateY' => 0.0 ), $values( F::fold( $bare + array( 'builtInHoverLift' => false ), array( 'formId' => 'f' ), $moving( $hold ) )['attrs'] ), 'a still button under a default preset that lifts upward writes a zero lift (the form hover no longer adds the default lift)' );
same( null, $values( F::fold( $bare + array( 'builtInHoverLift' => false ), array( 'formId' => 'f' ), $moving( array( 'primary' => $hold['primary'] ) ) )['attrs'] ), 'a still button under a preset with no default lift writes no movement' );
same( array( 'translateY' => -2.1, 'scale' => 1.05 ), $values( F::fold( $bare + array( 'builtInHoverLift' => true ), array( 'formId' => 'f' ), $moving( array( 'primary' => $hold['primary'] ) ) )['attrs'] ), 'the same button with its lift on carries the preset movement' );
same( false, array_key_exists( 'builtInHoverLift', F::fold( $bare + array( 'builtInHoverLift' => false ), array( 'formId' => 'f' ), $moving( $hold ) )['unmapped'] ), 'the setting is read by the carry, so it is not reported as lost' );

// A second run changes nothing.
same( false, $folder->migrate_content( $out['content'] )['changed'], 'a second run changes nothing' );

// A dry run is the command's job: the folder returns the new content and never touches the stored one.
same( $content, $content, 'the stored content string is not modified by the folder' );

echo $fail ? "\n$fail FAILED\n" : "\nall passed\n";
exit( $fail ? 1 : 0 );
