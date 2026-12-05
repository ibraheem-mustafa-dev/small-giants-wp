<?php
/**
 * Child-process runner for BorderNavFamilyMoveTest's mega-panel drawer aside card.
 *
 * Builds the card's CSS (stacked, compact and plain layouts) for each scenario in fixtures/mega-panel-drawer-card.json and
 * prints it as JSON. Run in a plain child process because the radius path needs the real style-engine stub.
 *
 * Usage: php tests/php/run-border-nav-drawer-card.php
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

define( 'ABSPATH', __DIR__ . '/' ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedConstantFound -- WordPress's own constant, outside WordPress.

require_once __DIR__ . '/stubs/wp-functions.php';
require_once __DIR__ . '/stubs/style-engine-border-radius.php';

$sgs_dir = dirname( __DIR__, 2 ) . '/includes/';
foreach ( array( 'helpers-responsive.php', 'helpers-border-style.php', 'helpers-hover-state.php', 'helpers-motion-easing.php', 'helpers-css-safety.php', 'helpers-tokens.php', 'helpers-box.php', 'helpers-colour-variants.php', 'helpers-svg-gradient.php', 'helpers-item-effects.php', 'mega-panel-drawer-extras-css.php' ) as $sgs_file ) {
	if ( is_file( $sgs_dir . $sgs_file ) ) {
		require_once $sgs_dir . $sgs_file;
	}
}

$sgs_cases   = json_decode( (string) file_get_contents( __DIR__ . '/fixtures/mega-panel-drawer-card.json' ), true );
$sgs_results = array();
foreach ( $sgs_cases as $sgs_name => $sgs_case ) {
	$sgs_attrs                = $sgs_case['attrs'];
	$sgs_results[ $sgs_name ] = array(
		'stacked' => sgs_mega_panel_drawer_stacked_css( $sgs_attrs, '.aside', 'background-color:#eee;' ),
		'compact' => sgs_mega_panel_drawer_compact_card_css( $sgs_attrs, '.aside', 'background-color:#eee;' ),
		'plain'   => sgs_mega_panel_drawer_plain_card_css( $sgs_attrs, '.aside', 'background-color:#eee;' ),
	);
}
// New with the move: the card's hover colour (it printed nothing before).
$sgs_hover = array(
	'drawerCardBorderColour'      => '#111111',
	'drawerCardBorderColourHover' => '#22cc22',
);
$sgs_results['__hover'] = array(
	'stacked' => sgs_mega_panel_drawer_stacked_css( $sgs_hover, '.aside', '' ),
	'compact' => sgs_mega_panel_drawer_compact_card_css( $sgs_hover, '.aside', '' ),
	'plain'   => sgs_mega_panel_drawer_plain_card_css( $sgs_hover, '.aside', '' ),
);
$sgs_tiles = json_decode( (string) file_get_contents( __DIR__ . '/fixtures/mega-panel-drawer-tile.json' ), true );
foreach ( $sgs_tiles as $sgs_name => $sgs_case ) {
	$sgs_results[ 'tile:' . $sgs_name ] = array( 'css' => sgs_mega_panel_drawer_tile_css( $sgs_case['attrs'], '.u' ) );
}
echo json_encode( $sgs_results, JSON_THROW_ON_ERROR ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped, WordPress.WP.AlternativeFunctions.json_encode_json_encode -- JSON to a test process, outside WordPress.
