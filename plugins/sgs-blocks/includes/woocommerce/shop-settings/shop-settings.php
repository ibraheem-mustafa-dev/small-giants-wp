<?php
/**
 * Shop settings on WooCommerce's shop blocks: the one entry point.
 *
 * css.php paints the settings an owner block can paint itself (render_block, scoped CSS through the shared collector);
 * read.php answers the ones the theme must read before or outside the block's render. settings.json defines both.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/css.php';
require_once __DIR__ . '/read.php';
