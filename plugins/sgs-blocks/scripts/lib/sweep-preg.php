<?php
/**
 * What the saved-content sweeps share for matching a block delimiter's attributes: one pattern and one result check.
 *
 * `SGS_SWEEP_ATTRS_PATTERN` matches a delimiter's attribute JSON from `{` to the `}` that the delimiter's end (`-->`, after
 * optional space and `/`) follows. It never runs past a `-->`, so a malformed delimiter cannot swallow the next block's
 * attributes, and it repeats once per `-` or `}` (runs of other characters possessively, in one step), so it holds on settings
 * of any length without exhausting PCRE's JIT stack. Callers write it between their `(\s+)` groups:
 * `'#<!--(\s+)wp:sgs/cart(\s+)(' . SGS_SWEEP_ATTRS_PATTERN . ')(\s+)(/?)-->#s'`.
 *
 * sgs_sweep_preg_result() turns a preg error (null or false) into an exception naming the error, so a sweep stops instead of
 * reporting no change.
 *
 * It defines one constant and one function and needs no WordPress, like scripts/lib/cart-trigger-sweep.php.
 *
 * @package SGS\Blocks
 */

if ( ! defined( 'SGS_SWEEP_ATTRS_PATTERN' ) ) {
	define( 'SGS_SWEEP_ATTRS_PATTERN', '\{(?:[^}-]++|-(?!->)|\}(?!\s*/?-->))*+\}' );
}

if ( ! function_exists( 'sgs_sweep_preg_result' ) ) {

	/**
	 * A preg_* result, or an exception when the call failed.
	 *
	 * @param mixed  $result What preg_replace, preg_replace_callback or preg_match returned.
	 * @param string $what   The sweep step, named in the exception.
	 * @return mixed The result as given.
	 * @throws RuntimeException When the call returned null or false (a pattern error).
	 */
	function sgs_sweep_preg_result( $result, string $what ) {
		if ( null === $result || false === $result ) {
			throw new RuntimeException( $what . ': the block delimiter pattern failed (' . preg_last_error_msg() . '); nothing was changed' ); // phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- a WP-CLI message, never HTML.
		}
		return $result;
	}
}
