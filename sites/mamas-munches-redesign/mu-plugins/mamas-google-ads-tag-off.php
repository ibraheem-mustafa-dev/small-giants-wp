<?php
/**
 * Plugin Name: Mama's Google Ads tag off
 * Description: Stops Google for WooCommerce printing its Google Ads tag (AW-18613223667, about 154 KB on every page) while the Google Ads account it reports to cannot run ads (billing and the account invitation are unfinished). Product syncing to Google Merchant Center is not affected. Delete this file to turn the tag back on once Zainab's Ads account is live, so purchases from her first ads are counted.
 *
 * @package MamasMunches
 */

defined( 'ABSPATH' ) || exit;

// Read once by the plugin on plugins_loaded, so it must be added from a must-use plugin (loaded before that).
add_filter( 'woocommerce_gla_disable_gtag_tracking', '__return_true' );
