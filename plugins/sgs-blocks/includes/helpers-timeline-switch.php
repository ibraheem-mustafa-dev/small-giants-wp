<?php
/**
 * The timeline's switch width (`collapsePoint`): the viewport width at which sgs/timeline changes between its wide form (the
 * pinned or horizontal row, the two-column card) and its narrow form (the stacked column, the swipe row).
 *
 * Unset keeps 768, and a timeline that does not set it takes the stylesheet's own rules (style.scss) unchanged. A timeline that
 * sets another width gets `.sgs-timeline--switch` on its root, which takes it out of those rules, and the same rules at its
 * own width in its scoped CSS: `build/sheet-templates/timeline-switch/style-index.css` is the stylesheet's width-gated rules compiled
 * from the same source (`src/blocks/timeline/_switch-groups.scss`) with sentinel widths and a sentinel scope class, and
 * `sgs_timeline_switch_css()` fills the sentinels in. The view script and the pin read the same value from the root's
 * `data-sgs-tl-switch` (`src/blocks/timeline/switch-query.js`, `data-sgs-fx-horizontal-panel-pin-from`).
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! defined( 'SGS_TIMELINE_SWITCH_DEFAULT' ) ) {
	/** The width the stylesheet switches at when `collapsePoint` is unset. */
	define( 'SGS_TIMELINE_SWITCH_DEFAULT', 768 );
}
if ( ! defined( 'SGS_TIMELINE_SWITCH_MAX' ) ) {
	/** The widest switch width accepted. */
	define( 'SGS_TIMELINE_SWITCH_MAX', 4000 );
}
if ( ! defined( 'SGS_TIMELINE_SWITCH_SENTINEL_MIN' ) ) {
	/** The wide edge's width in the template (`$min` in `src/sheet-templates/timeline-switch/style.scss`). */
	define( 'SGS_TIMELINE_SWITCH_SENTINEL_MIN', 99999 );
}
if ( ! defined( 'SGS_TIMELINE_SWITCH_SCOPE_SENTINEL' ) ) {
	/** The scope class in the template (`$scope` in `src/sheet-templates/timeline-switch/style.scss`). */
	define( 'SGS_TIMELINE_SWITCH_SCOPE_SENTINEL', 'sgs-tl-switch-scope' );
}

/**
 * The switch width a timeline sets: a whole number of pixels, or 0 when it keeps the stylesheet's 768.
 *
 * @param array $attributes Block attributes.
 * @return int Width in px, 0 for the default.
 */
function sgs_timeline_switch_width( $attributes ) {
	$raw = is_array( $attributes ) ? ( $attributes['collapsePoint'] ?? null ) : null;
	if ( ! is_numeric( $raw ) ) {
		return 0;
	}
	$width = (int) round( (float) $raw );
	if ( $width < 1 || $width > SGS_TIMELINE_SWITCH_MAX || SGS_TIMELINE_SWITCH_DEFAULT === $width ) {
		return 0;
	}
	return $width;
}

/**
 * The compiled template, read once per request; '' when the build has not produced it.
 *
 * @param string|null $path File to read; null reads the plugin's own build.
 * @return string The template CSS.
 */
function sgs_timeline_switch_template( $path = null ) {
	static $cache = array();
	$path         = null === $path ? dirname( __DIR__ ) . '/build/sheet-templates/timeline-switch/style-index.css' : $path;
	if ( ! isset( $cache[ $path ] ) ) {
		$css            = is_readable( $path ) ? file_get_contents( $path ) : ''; // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local build file, as Css_Delivery reads its stylesheets.
		$cache[ $path ] = is_string( $css ) ? $css : '';
	}
	return $cache[ $path ];
}

/**
 * The template filled in for one instance: the wide form from `$width`, the narrow form below it, scoped to the instance.
 *
 * @param string      $scope_class The instance's scope class (the root's unique class, no dot).
 * @param int         $width       The switch width in px (sgs_timeline_switch_width() gives a valid one).
 * @param string|null $template    The template CSS; null reads the build.
 * @return string The rules, or '' when there is no template or the arguments are not valid.
 */
function sgs_timeline_switch_css( $scope_class, $width, $template = null ) {
	$template = null === $template ? sgs_timeline_switch_template() : $template;
	$width    = (int) $width;
	if ( '' === $template || $width < 1 || $width > SGS_TIMELINE_SWITCH_MAX || ! preg_match( '/^[A-Za-z0-9_-]+$/', (string) $scope_class ) ) {
		return '';
	}
	$wide   = (string) SGS_TIMELINE_SWITCH_SENTINEL_MIN;
	$narrow = ( SGS_TIMELINE_SWITCH_SENTINEL_MIN - 1 ) . SGS_Breakpoints::UPPER_FRACTION;
	return str_replace(
		array( $narrow . 'px', $wide . 'px', SGS_TIMELINE_SWITCH_SCOPE_SENTINEL ),
		array( ( $width - 1 ) . SGS_Breakpoints::UPPER_FRACTION . 'px', $width . 'px', $scope_class ),
		$template
	);
}

/**
 * What the block editor needs to print the same switch rules on its canvas: the compiled template and the sentinels in it
 * (`src/blocks/timeline/switch-css.js` fills them in per instance, as sgs_timeline_switch_css() does). An empty template means the
 * build has not produced it, and the canvas keeps the stylesheet's own 768.
 *
 * @param string|null $template The template CSS; null reads the build.
 * @return array The data published as `window.sgsBlocksData.timelineSwitch`.
 */
function sgs_timeline_switch_editor_data( $template = null ) {
	return array(
		'template'      => null === $template ? sgs_timeline_switch_template() : (string) $template,
		'wideFrom'      => SGS_TIMELINE_SWITCH_SENTINEL_MIN . 'px',
		'narrowFrom'    => ( SGS_TIMELINE_SWITCH_SENTINEL_MIN - 1 ) . SGS_Breakpoints::UPPER_FRACTION . 'px',
		'scopeSentinel' => SGS_TIMELINE_SWITCH_SCOPE_SENTINEL,
		'max'           => SGS_TIMELINE_SWITCH_MAX,
		'defaultWidth'  => SGS_TIMELINE_SWITCH_DEFAULT,
	);
}

/**
 * Publish the switch data to the block editor (`window.sgsBlocksData.timelineSwitch`), on the handle every block script shares.
 */
function sgs_timeline_switch_enqueue_editor_data() {
	wp_add_inline_script(
		'wp-blocks',
		'window.sgsBlocksData = window.sgsBlocksData || {};' .
		'window.sgsBlocksData.timelineSwitch = ' . wp_json_encode( sgs_timeline_switch_editor_data() ) . ';',
		'before'
	);
}
add_action( 'enqueue_block_editor_assets', 'sgs_timeline_switch_enqueue_editor_data', 20 );
