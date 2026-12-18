<?php
/**
 * Standalone test: `wp sgs order-number-migrate`'s rewrite (includes/class-sgs-order-number-folder.php). A saved sgs/account
 * `ordersNumberPrefix` leaves the block and is returned as the site prefix, nothing else in the post changes, and a second run
 * changes nothing.
 *
 * Run: php plugins/sgs-blocks/tests/php/run-order-number-sweep-standalone.php
 */

// phpcs:disable
define( 'ABSPATH', __DIR__ );
function wp_json_encode( $data, $flags = 0, $depth = 512 ) { return json_encode( $data, $flags, $depth ); }
/** Core's own encoding (wp-includes/blocks.php::serialize_block_attributes). */
function serialize_block_attributes( $block_attributes ) {
	$encoded = wp_json_encode( $block_attributes, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE );
	$encoded = preg_replace( '/--/', '\\u002d\\u002d', $encoded );
	$encoded = preg_replace( '/</', '\\u003c', $encoded );
	$encoded = preg_replace( '/>/', '\\u003e', $encoded );
	$encoded = preg_replace( '/&/', '\\u0026', $encoded );
	return preg_replace( '/\\\\"/', '\\u0022', $encoded );
}
require dirname( __DIR__, 2 ) . '/includes/class-sgs-order-number-folder.php';

use SGS\Blocks\Sgs_Order_Number_Folder;

$failures = 0;
function ok( bool $cond, string $label ): void {
	global $failures;
	echo ( $cond ? 'PASS ' : 'FAIL ' ) . $label . "\n";
	if ( ! $cond ) {
		++$failures;
	}
}
$run = static fn( string $c ) => ( new Sgs_Order_Number_Folder() )->migrate_content( $c );

$before = '<!-- wp:paragraph --><p>Intro</p><!-- /wp:paragraph --><!-- wp:sgs/account {"className":"a","ordersNumberPrefix":"MM-","ordersRowList":true} /--><p>Outro</p>';
$out    = $run( $before );
ok( $out['changed'] && '<!-- wp:paragraph --><p>Intro</p><!-- /wp:paragraph --><!-- wp:sgs/account {"className":"a","ordersRowList":true} /--><p>Outro</p>' === $out['content'], 'the key leaves the block and nothing else moves (key order, neighbours, the self-closing form)' );
ok( array( 'MM-' ) === $out['prefixes'], 'the words it held come back as the site prefix' );
$again = $run( $out['content'] );
ok( ! $again['changed'] && $again['content'] === $out['content'] && array() === $again['prefixes'], 'a second run changes nothing' );

$only = '<!-- wp:sgs/account {"ordersNumberPrefix":"EC-"} /-->';
ok( '<!-- wp:sgs/account /-->' === $run( $only )['content'], 'a block left with no settings keeps a valid delimiter' );

$two = $run( '<!-- wp:sgs/account {"ordersNumberPrefix":"A-"} /--><!-- wp:sgs/account {"ordersNumberPrefix":"B-"} /--><!-- wp:sgs/account {"ordersNumberPrefix":"A-"} /-->' );
ok( array( 'A-', 'B-' ) === $two['prefixes'] && 3 === count( $two['changes'] ), 'distinct prefixes are listed once each so the command can refuse a disagreement' );

$blank = $run( '<!-- wp:sgs/account {"ordersNumberPrefix":"  "} /-->' );
ok( $blank['changed'] && array() === $blank['prefixes'], 'a blank prefix is dropped and adds no site prefix' );

$odd = $run( '<!-- wp:sgs/account {"ordersNumberPrefix":{"x":1}} /-->' );
ok( ! $odd['changed'] && 1 === count( $odd['skipped'] ), 'a value that is not a string is left as stored and named' );

$other = '<!-- wp:sgs/button {"ordersNumberPrefix":"X-"} /--><!-- wp:sgs/account {"className":"a"} /-->';
ok( ! $run( $other )['changed'], 'another block\'s attribute of the same name, and an account block without it, are untouched' );

ok( ! $run( '<!-- wp:paragraph --><p>ordersNumberPrefix</p><!-- /wp:paragraph -->' )['changed'], 'text that only mentions the name is untouched' );
echo $failures ? "\n$failures FAILED\n" : "\nALL PASSED\n";
exit( $failures ? 1 : 0 );
