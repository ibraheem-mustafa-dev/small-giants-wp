<?php
/**
 * Shop settings on WooCommerce's shop blocks: the one entry point.
 *
 * css.php paints the settings an owner block can paint itself (render_block, scoped CSS through the shared collector);
 * read.php answers the ones the theme must read before or outside the block's render; heading.php names a shop heading
 * after what the shopper picked (sgs/heading's own render calls it). settings.json defines them all.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/css.php';
require_once __DIR__ . '/read.php';
require_once __DIR__ . '/heading.php';

add_action( 'wp_head', __NAMESPACE__ . '\sgs_shop_heading_canonical', 5 );
