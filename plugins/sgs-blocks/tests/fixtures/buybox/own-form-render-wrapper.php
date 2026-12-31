<?php
/**
 * Renders the buy box through flow-render-wrapper.php with WooCommerce's parts drawn as stand-ins: a `form.type-form` naming
 * the product the block context pinned for Add to Cart, and a `div.core-head` where the bare fallback prints the gallery and
 * price. SGS_TYPE_FORM=empty stands for a product type whose form prints nothing, `priced` for one stating its chosen price.
 *
 * @package SGS\Blocks\Tests
 */

// phpcs:disable

function add_filter( string $tag, $function_to_add, int $priority = 10, int $accepted_args = 1 ): bool {
	$GLOBALS['sgs_test_filters'][ $tag ][ $priority ] = $function_to_add;
	if ( isset( $GLOBALS['sgs_qa_hook_table'] ) ) {
		$GLOBALS['sgs_qa_hook_table'][ $tag ][ $priority ][] = array( $function_to_add, $accepted_args );
	}
	return true;
}

function remove_filter( string $tag, $function_to_remove, int $priority = 10 ): bool {
	unset( $GLOBALS['sgs_test_filters'][ $tag ][ $priority ] );
	return true;
}

function do_blocks( string $content ): string {
	if ( false === strpos( $content, 'wp:woocommerce/' ) ) {
		return (string) preg_replace( '/<!--\s*\/?wp:[^>]*-->\s*/', '', $content );
	}
	$head    = false === strpos( $content, 'wp:woocommerce/product-price' ) ? '' : '<div class="core-head"></div>';
	$context = array( 'postId' => 0 );
	foreach ( $GLOBALS['sgs_test_filters']['render_block_context'] ?? array() as $filter ) {
		$context = $filter( $context );
	}
	$priced = 'priced' === getenv( 'SGS_TYPE_FORM' ) ? ' data-sgs-price="&pound;15.00"' : '';
	$form   = 'empty' === getenv( 'SGS_TYPE_FORM' ) ? '' : '<form class="type-form"' . $priced . ' data-post="' . (int) $context['postId'] . '"></form>';
	return $head . $form;
}

require __DIR__ . '/flow-render-wrapper.php';
