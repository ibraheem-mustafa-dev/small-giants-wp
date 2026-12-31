<?php
/**
 * Renders the buy box through scripts/qa/lib/render-css-harness.php with WooCommerce's parts drawn as a stand-in form, so the
 * root round a product the buy box does not draw can be read. SGS_FALLBACK_BODY empty stands for parts that print nothing.
 *
 * @package SGS\Blocks\Tests
 */

// phpcs:disable

function do_blocks( string $content ): string {
	$body = getenv( 'SGS_FALLBACK_BODY' );
	return '' === $body ? '' : '<form class="type-form"></form>';
}

require __DIR__ . '/flow-render-wrapper.php';
