<?php
/**
 * Test scaffolding: prints what the theme's own one-switch filter markup
 * (theme/sgs-theme/inc/shop-filters-first-paint.php::shop_filters_boolean_markup) prints for the theme mods in
 * SGS_T_MODS, so a test can compare it with sgs/filter-switch. Preloaded with filter-switch-stubs.php. Nothing here is shipped.
 *
 * @package SGS\Blocks\Tests
 */

// phpcs:disable

define( 'ABSPATH', __DIR__ . '/' );
require_once dirname( __DIR__, 3 ) . '/scripts/qa/lib/wp-stubs.php';

$theme_inc = dirname( __DIR__, 5 ) . '/theme/sgs-theme/inc';
require_once $theme_inc . '/shop-filters-settings.php';
require_once $theme_inc . '/shop-filters-first-paint.php';

echo \SGS\Theme\shop_filters_boolean_markup();
