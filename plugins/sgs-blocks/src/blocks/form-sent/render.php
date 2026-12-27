<?php
/**
 * Server-side render for sgs/form-sent: the blocks a form shows only once it is sent. The markers let
 * sgs/form take this output out of the form's fields and print it with the sent message.
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Rendered InnerBlocks.
 * @var \WP_Block $block     Block instance.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( '' !== trim( (string) $content ) ) {
	echo '<!--sgs-form-sent--><div class="sgs-form-sent sgs-form__sent-blocks">' . $content . '</div><!--/sgs-form-sent-->'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- InnerBlocks output, pre-rendered and escaped by WordPress.
}
