<?php
/**
 * Standalone runner for the header scroll trigger (Wave 3C U-13 M-03).
 *
 * Exercises includes/sgs-header-scroll-trigger.php directly, with plain PHP,
 * no PHPUnit. Every case pairs a positive assertion with a negative control
 * that proves the assertion can actually fail — see each block's own comment
 * for what the control demonstrates. Exits non-zero on any failure.
 *
 * Run with:
 *   php plugins/sgs-blocks/tests/php/run-header-scroll-trigger-standalone.php
 *
 * @package SGS\Blocks\Tests
 */

declare(strict_types=1);

// CLI test harness (not shipped code): global accumulators and direct echo are
// the established run-*-standalone.php idiom.
// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedFunctionFound
// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedVariableFound
// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped
// phpcs:disable Squiz.Commenting.FunctionComment.Missing

if ( ! defined( 'ABSPATH' ) ) {
	define( 'ABSPATH', dirname( __DIR__, 2 ) . '/' );
}
if ( ! function_exists( 'esc_attr' ) ) {
	function esc_attr( $text ) {
		return htmlspecialchars( (string) $text, ENT_QUOTES, 'UTF-8' );
	}
}
if ( ! function_exists( 'absint' ) ) {
	function absint( $value ) {
		return abs( (int) $value );
	}
}

// The REAL functions from helpers-tokens.php/class-sgs-breakpoints.php, same
// house convention as run-header-ink-standalone.php.
require_once dirname( __DIR__, 2 ) . '/includes/helpers-tokens.php';
require_once dirname( __DIR__, 2 ) . '/includes/class-sgs-breakpoints.php';
require_once dirname( __DIR__, 2 ) . '/includes/sgs-header-scroll-trigger.php';

$pass = 0;
$fail = 0;

function ok( bool $cond, string $label ): void {
	global $pass, $fail;
	if ( $cond ) {
		++$pass;
		echo "PASS  $label\n";
	} else {
		++$fail;
		echo "FAIL  $label\n";
	}
}

$root_sel = '.sgs-sh-abc123.sgs-site-header';
$all_on   = array(
	'desktop' => 'on',
	'tablet'  => 'on',
	'mobile'  => 'on',
);
$all_off  = array(
	'desktop' => 'off',
	'tablet'  => 'off',
	'mobile'  => 'off',
);

// ─────────────────────────────────────────────────────────────────────────
// 1. scrolledTrigger enum allow-list — an off-enum value coerces to the
// default rather than reaching the DOM raw.
// ─────────────────────────────────────────────────────────────────────────
ok( 'position' === sgs_header_scrolled_trigger_value( array() ), 'unset scrolledTrigger resolves to position' );
ok( 'direction' === sgs_header_scrolled_trigger_value( array( 'scrolledTrigger' => 'direction' ) ), 'a valid enum value passes through' );
ok(
	'position' === sgs_header_scrolled_trigger_value( array( 'scrolledTrigger' => 'DROP TABLE;' ) ),
	'an off-enum value coerces to position, never reaches the DOM raw'
);
// NEGATIVE CONTROL: a DIFFERENT off-enum string also coerces — proves the
// allow-list genuinely checks membership, not just inequality with one string.
ok(
	'position' === sgs_header_scrolled_trigger_value( array( 'scrolledTrigger' => 'scroll' ) ),
	'NEGATIVE CONTROL: a second, different off-enum value also coerces to position'
);

// ─────────────────────────────────────────────────────────────────────────
// 2. scrolledOffset sanitisation — absint, clamped 0-2000, default 50.
// ─────────────────────────────────────────────────────────────────────────
ok( 50 === sgs_header_scrolled_offset_value( array() ), 'unset scrolledOffset resolves to 50' );
ok( 100 === sgs_header_scrolled_offset_value( array( 'scrolledOffset' => 100 ) ), 'a valid offset passes through' );
ok( 2000 === sgs_header_scrolled_offset_value( array( 'scrolledOffset' => 50000 ) ), 'an over-range offset clamps to 2000' );
// absint() strips the sign rather than zeroing it (WordPress's own contract:
// abs((int) $number)), so -50 resolves to 50, not 0 — the guarantee this
// sanitisation gives is "never negative", not "negative becomes zero".
ok( 50 === sgs_header_scrolled_offset_value( array( 'scrolledOffset' => -50 ) ), 'a negative offset is never emitted negative (absint strips the sign)' );
ok( 50 === sgs_header_scrolled_offset_value( array( 'scrolledOffset' => 'DROP TABLE;' ) ), 'a non-numeric offset resolves to the default, never NaN' );
// NEGATIVE CONTROL: a DIFFERENT in-range value passes through unchanged —
// proves clamping is a genuine range check, not a function that always
// returns the same constant.
ok( 1999 === sgs_header_scrolled_offset_value( array( 'scrolledOffset' => 1999 ) ), 'NEGATIVE CONTROL: a different in-range value passes through, proving the clamp is a real range' );

// ─────────────────────────────────────────────────────────────────────────
// 3. Fade CSS — only fires for direction + solid-first + a genuine resting
// fill + Transparent on at that tier. Every OTHER combination is a no-op,
// proving the gating is real rather than always-on.
// ─────────────────────────────────────────────────────────────────────────

// position mode: no fade CSS at all, toggle map passed through unchanged.
$fade_position = sgs_header_scroll_fade_css( $root_sel, 'position', true, $all_on, '#fff', '' );
ok( '' === $fade_position['css'], 'position mode emits no fade CSS' );
ok( false === $fade_position['any_fade'], 'position mode: any_fade is false' );
ok( $fade_position['toggle_effective'] === $all_on, 'position mode: the toggle map is passed through unmodified' );

// transparent-first (not solid-first): out of scope for the fade (§4.6's
// documented scope), so still a no-op even in direction mode.
$fade_transparent_first = sgs_header_scroll_fade_css( $root_sel, 'direction', false, $all_on, '#fff', '' );
ok( '' === $fade_transparent_first['css'], 'transparent-first + direction still emits no fade CSS (out of scope, documented)' );

// No resting fill at all: nothing to duplicate onto ::after, so no-op.
$fade_no_fill = sgs_header_scroll_fade_css( $root_sel, 'direction', true, $all_on, '', '' );
ok( '' === $fade_no_fill['css'], 'direction + solid-first with NO resting fill emits no fade CSS' );

// The real exit cell: direction + solid-first + a resting fill + Transparent
// on at every tier.
$fade_real = sgs_header_scroll_fade_css( $root_sel, 'direction', true, $all_on, '#fff', 'linear-gradient(90deg,#fff,#000)' );
ok( true === $fade_real['any_fade'], 'the fantasy exit cell combination activates the fade' );
ok(
	false !== strpos( $fade_real['css'], $root_sel . '{background:transparent !important;}' ),
	'the fade forces the header\'s own background fully transparent'
);
ok(
	false !== strpos( $fade_real['css'], $root_sel . '::after{content:"";position:absolute;inset:0;z-index:-1;' ),
	'the fade paints the duplicated fill on ::after, not on the root selector'
);
ok(
	false !== strpos( $fade_real['css'], 'background-image:linear-gradient(90deg,#fff,#000);opacity:1;' ),
	'the resting gradient is duplicated onto ::after at opacity 1'
);
ok(
	false !== strpos( $fade_real['css'], $root_sel . '.is-header-scrolled::after{opacity:0;}' ),
	'.is-header-scrolled fades ::after to opacity 0'
);
ok(
	array(
		'desktop' => 'off',
		'tablet'  => 'off',
		'mobile'  => 'off',
	) === $fade_real['toggle_effective'],
	'every fade-active tier is removed from the old instant-toggle map'
);
// NEGATIVE CONTROL: a tier where Transparent is genuinely OFF is not claimed
// by the fade even though direction+solid-first+fill are all satisfied —
// proves the per-tier gate reads $transparent_effective, not just the global
// flags.
$mixed_tiers = array(
	'desktop' => 'on',
	'tablet'  => 'off',
	'mobile'  => 'on',
);
$fade_mixed  = sgs_header_scroll_fade_css( $root_sel, 'direction', true, $mixed_tiers, '#fff', '' );
ok(
	'off' === $fade_mixed['toggle_effective']['tablet'],
	'NEGATIVE CONTROL (unchanged from input): the tablet tier, where Transparent was already off, stays off'
);
ok(
	false === strpos( $fade_mixed['css'], '@media(min-width:768px) and (max-width:1023.98px)' ),
	'NEGATIVE CONTROL: the tablet media block, where Transparent is off, gets no fade rule at all'
);

// ─────────────────────────────────────────────────────────────────────────
// 5. Scrolled colours (register row CR2): backgroundColourScrolled,
// backgroundColourScrolledGradient and textColourScrolled must paint on a tier
// where Transparent is OFF, and switch the scroll script on; the surface
// fallback stays a Transparent-on-only behaviour.
// ─────────────────────────────────────────────────────────────────────────
$scrolled_sel = $root_sel . '.is-header-scrolled';
$surface_fb   = 'var(--wp--preset--color--surface,#ffffff)';

// Transparent ON + scrolled background set: unchanged from before the fix.
$on_bg = sgs_header_scrolled_colour_css( $root_sel, array( 'backgroundColourScrolled' => '#112233' ), $all_on );
ok( $scrolled_sel . '{background:#112233 !important;}' === $on_bg['css'], 'Transparent on + scrolled bg: one rule, the set colour, !important' );
ok( true === $on_bg['explicit'], 'Transparent on + scrolled bg: explicit flag raised' );

// Transparent ON + nothing set: the surface fallback is kept, exactly as before.
$on_none = sgs_header_scrolled_colour_css( $root_sel, array(), $all_on );
ok( $scrolled_sel . '{background:' . $surface_fb . ' !important;}' === $on_none['css'], 'Transparent on + nothing set: the surface fallback rule, as before' );
ok( false === $on_none['explicit'], 'Transparent on + nothing set: explicit flag stays down (the transparent switch already covers it)' );

// Transparent OFF + bg and text set: the rule now exists, with ONLY those two.
$off_set = sgs_header_scrolled_colour_css(
	$root_sel,
	array(
		'backgroundColourScrolled' => '#112233',
		'textColourScrolled'       => '#ffffff',
	),
	$all_off
);
ok( $scrolled_sel . '{background:#112233 !important;color:#ffffff !important;}' === $off_set['css'], 'Transparent off + scrolled bg and text: rule carries exactly those two declarations' );
ok( true === $off_set['explicit'], 'Transparent off + scrolled colours: explicit flag raised (scroll script switches on)' );

// Transparent OFF + gradient only: background-image alone, no surface fallback.
$off_grad = sgs_header_scrolled_colour_css( $root_sel, array( 'backgroundColourScrolledGradient' => 'linear-gradient(90deg,#000,#fff)' ), $all_off );
ok( false !== strpos( $off_grad['css'], 'background-image:linear-gradient(' ) && false === strpos( $off_grad['css'], 'surface' ), 'Transparent off + gradient only: gradient emitted, no surface fallback' );

// Transparent OFF + nothing set: byte-identical to before (no CSS, no flag).
$off_none = sgs_header_scrolled_colour_css( $root_sel, array(), $all_off );
ok( '' === $off_none['css'], 'NEGATIVE CONTROL: Transparent off + nothing set emits no CSS' );
ok( false === $off_none['explicit'], 'NEGATIVE CONTROL: nothing set leaves the scroll script off' );

// Mixed tiers: the tablet tier (Transparent off) gets the explicit-only rule in
// its own media block while desktop/mobile keep the full set, each rule inside
// its own non-overlapping range.
$desk_media   = '@media(min-width:' . ( SGS_Breakpoints::TABLET_MAX + 1 ) . 'px)';
$tab_media    = '@media(min-width:' . ( SGS_Breakpoints::MOBILE_MAX + 1 ) . 'px) and (max-width:' . SGS_Breakpoints::TABLET_MAX . SGS_Breakpoints::UPPER_FRACTION . 'px)';
$mob_media    = '@media(max-width:' . SGS_Breakpoints::MOBILE_MAX . SGS_Breakpoints::UPPER_FRACTION . 'px)';
$full_decls   = 'background:' . $surface_fb . ' !important;color:#ffffff !important;';
$mixed_set    = sgs_header_scrolled_colour_css( $root_sel, array( 'textColourScrolled' => '#ffffff' ), $mixed_tiers );
ok( false !== strpos( $mixed_set['css'], $desk_media . '{' . $scrolled_sel . '{' . $full_decls . '}}' ), 'mixed tiers: the Transparent-on desktop rule keeps the surface fallback, inside the desktop range' );
ok( false !== strpos( $mixed_set['css'], $tab_media . '{' . $scrolled_sel . '{color:#ffffff !important;}}' ), 'mixed tiers: the Transparent-off tablet rule has the text colour and no surface fallback' );
ok( false !== strpos( $mixed_set['css'], $mob_media . '{' . $scrolled_sel . '{' . $full_decls . '}}' ), 'mixed tiers: the Transparent-on mobile rule keeps the surface fallback, inside the mobile range' );

// CR26 (a): Transparent on at desktop only, off at tablet + mobile, only the
// scrolled text colour set: the surface background applies at desktop only.
$desk_only = array(
	'desktop' => 'on',
	'tablet'  => 'off',
	'mobile'  => 'off',
);
/**
 * True when a `background:` declaration for the scrolled selector sits outside
 * every desktop-range media block (i.e. it can apply at tablet or mobile).
 */
function bg_applies_outside_desktop( string $css, string $scrolled_sel, string $desk_media ): bool {
	// Drop the desktop-range blocks, then look for any remaining background decl.
	$rest = str_replace( $desk_media, '@@DESK@@', $css );
	$rest = preg_replace( '/@@DESK@@\{' . preg_quote( $scrolled_sel, '/' ) . '\{[^}]*\}\}/', '', $rest );
	return 1 === preg_match( '/' . preg_quote( $scrolled_sel, '/' ) . '\{[^}]*background:/', (string) $rest );
}
$cr26 = sgs_header_scrolled_colour_css( $root_sel, array( 'textColourScrolled' => '#ffffff' ), $desk_only );
ok( false === bg_applies_outside_desktop( $cr26['css'], $scrolled_sel, $desk_media ), 'CR26: desktop-on / narrower-off emits no scrolled background outside the desktop range' );
ok( false !== strpos( $cr26['css'], $desk_media . '{' . $scrolled_sel . '{' . $full_decls . '}}' ), 'CR26: the desktop range still carries the surface fallback' );
ok( false !== strpos( $cr26['css'], $tab_media . '{' . $scrolled_sel . '{color:#ffffff !important;}}' ), 'CR26: the tablet range carries the text colour only' );
ok( false !== strpos( $cr26['css'], $mob_media . '{' . $scrolled_sel . '{color:#ffffff !important;}}' ), 'CR26: the mobile range carries the text colour only' );

// CR26 (b): Transparent on at every tier keeps the fallback on every tier
// (one unwrapped rule, applying everywhere).
$cr26_all = sgs_header_scrolled_colour_css( $root_sel, array( 'textColourScrolled' => '#ffffff' ), $all_on );
ok( $scrolled_sel . '{' . $full_decls . '}' === $cr26_all['css'], 'CR26: Transparent on at all tiers still emits the surface fallback on every tier (single unwrapped rule)' );

// CR26 (c): NEGATIVE CONTROL — the pre-fix output (desktop rule unwrapped, the
// tablet override in a max-width block) must trip assertion (a).
$old_output = $scrolled_sel . '{' . $full_decls . '}'
	. '@media(max-width:' . SGS_Breakpoints::TABLET_MAX . SGS_Breakpoints::UPPER_FRACTION . 'px){' . $scrolled_sel . '{color:#ffffff !important;}}';
ok( true === bg_applies_outside_desktop( $old_output, $scrolled_sel, $desk_media ), 'NEGATIVE CONTROL: the old unwrapped output is caught by the CR26 assertion' );

echo "\n" . $pass . '/' . ( $pass + $fail ) . " passed\n";
if ( $fail > 0 ) {
	echo $fail . " FAILED\n";
	exit( 1 );
}
