<?php
/**
 * Live WP test for the form answer rule (includes/conditional-field.php::inject_form_answer_condition) through
 * render_block on WordPress, every render_block filter included.
 *
 * Checks: an sgs/heading, which prints its scoped `<style>` before its root, carries the data-conditional-* attributes
 * on its `<h2>` after the CSS lift (sgs_lift_block_css, p99) has taken the `<style>` out, and the style is not
 * carried in the markup; an sgs/text (no leading style) carries them on its `<p>`; a heading with no rule carries none.
 * Negative control: run on a site without the change, the heading check fails (the attributes were set on the
 * `<style>` and left with it).
 *
 *   wp eval-file wp-eval-form-answer-condition.php
 *
 * @package SGS\Blocks\Tests
 */

// phpcs:disable WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedVariableFound
// phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped

$render = static function ( string $markup ): string {
	return render_block( parse_blocks( $markup )[0] );
};
$fails  = 0;
$check  = static function ( string $label, bool $ok ) use ( &$fails ): void {
	echo ( $ok ? 'PASS ' : 'FAIL ' ), $label, "\n";
	$fails += $ok ? 0 : 1;
};

$heading = $render( '<!-- wp:sgs/heading {"sgsConditionFormField":"sameDelivery","sgsConditionFormOperator":"is_empty","content":"Delivery address","fontSize":{"desktop":18}} /-->' );
$check( 'MUST FAIL: the heading root carries the condition', 1 === preg_match( '/<h2\b[^>]*data-conditional-field="samedelivery"[^>]*data-conditional-operator="is_empty"/', $heading ) );
$check( 'the condition is on no style tag', false === strpos( $heading, '<style data-conditional' ) );
$text = $render( '<!-- wp:sgs/text {"sgsConditionFormField":"payment","sgsConditionFormValue":"Credit","text":"Hi"} /-->' );
$check( 'a block with no leading style carries it on its root', 1 === preg_match( '/<p\b[^>]*data-conditional-field="payment"[^>]*data-conditional-value="Credit"/', $text ) );
$plain = $render( '<!-- wp:sgs/heading {"content":"Plain","fontSize":{"desktop":18}} /-->' );
$check( 'NEGATIVE: a heading with no rule carries none', false === strpos( $plain, 'data-conditional' ) );

echo 0 === $fails ? "ALL PASS\n" : "{$fails} FAILED\n";
