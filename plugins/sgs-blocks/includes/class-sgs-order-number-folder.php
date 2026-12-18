<?php
/**
 * Moves a saved `sgs/account` `ordersNumberPrefix` out of the block and into the site-wide order number prefix.
 *
 * The prefix is now one setting of the whole site (`Order_Number::OPTION`), so the thank-you page, the account, the emails and the
 * admin print the same number. The block's render carries no fallback for the old attribute (FP-14), so a site that saved a prefix on
 * a block prints the plain number until this runs and the prefix is in the site setting. Only the attribute JSON of the changed
 * `sgs/account` delimiters is rewritten in the stored text, so every other byte of the post is untouched: the key is dropped and the
 * words it held are returned in `prefixes`. A blank prefix is the same as none: its key is dropped and it adds no prefix. A value
 * that is not a string is left as stored and named in `skipped`. Running it again changes nothing.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Pure rewrite of one post's content. Used by `wp sgs order-number-migrate`.
 */
final class Sgs_Order_Number_Folder {

	const ATTRIBUTE = 'ordersNumberPrefix';

	/**
	 * A delimiter's attribute JSON, from `{` to the `}` the delimiter's end (`-->`) follows (the same pattern as
	 * Sgs_Panel_Hint_Folder::ATTRS_PATTERN, stated here so this class stands alone).
	 */
	const ATTRS_PATTERN = '\{(?:[^}-]++|-(?!->)|\}(?!\s*/?-->))*+\}';

	/**
	 * Drop `ordersNumberPrefix` from every `sgs/account` delimiter that carries it.
	 *
	 * @param string $content Stored post content.
	 * @return array{content:string,changed:bool,changes:array<int,array<string,mixed>>,prefixes:string[],skipped:string[]}
	 */
	public function migrate_content( string $content ): array {
		$out = array(
			'content'  => $content,
			'changed'  => false,
			'changes'  => array(),
			'prefixes' => array(),
			'skipped'  => array(),
		);
		if ( false === strpos( $content, 'wp:sgs/account' ) || false === strpos( $content, '"' . self::ATTRIBUTE . '"' ) ) {
			return $out;
		}
		$seq      = 0;
		$changes  = array();
		$prefixes = array();
		$skipped  = array();
		$pattern  = '#<!--(\s+)wp:sgs/account(\s+)(' . self::ATTRS_PATTERN . ')(\s+)(/?)-->#s';
		$result   = preg_replace_callback(
			$pattern,
			static function ( array $m ) use ( &$seq, &$changes, &$prefixes, &$skipped ): string {
				++$seq;
				$attrs = json_decode( $m[3], true );
				if ( ! is_array( $attrs ) ) {
					$skipped[] = sprintf( 'account %d: its attributes are not valid JSON, left as stored', $seq );
					return $m[0];
				}
				if ( ! array_key_exists( self::ATTRIBUTE, $attrs ) ) {
					return $m[0];
				}
				$prefix = $attrs[ self::ATTRIBUTE ];
				if ( ! is_string( $prefix ) ) {
					$skipped[] = sprintf( 'account %d: ordersNumberPrefix holds %s, left as stored', $seq, gettype( $prefix ) );
					return $m[0];
				}
				unset( $attrs[ self::ATTRIBUTE ] );
				$prefix = trim( $prefix );
				if ( '' !== $prefix ) {
					$prefixes[] = $prefix;
				}
				$changes[] = array(
					'block' => $seq,
					'from'  => $prefix,
				);
				$json = array() === $attrs ? '' : serialize_block_attributes( $attrs );
				return '<!--' . $m[1] . 'wp:sgs/account' . ( '' === $json ? '' : $m[2] . $json ) . $m[4] . $m[5] . '-->';
			},
			$content
		);
		if ( null === $result ) {
			throw new \RuntimeException( 'order-number sweep: the block delimiter pattern failed (' . preg_last_error_msg() . '); nothing was changed' ); // phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- a WP-CLI message, never HTML.
		}
		$out['skipped'] = $skipped;
		if ( array() === $changes ) {
			return $out;
		}
		$out['content']  = $result;
		$out['changed']  = $out['content'] !== $content;
		$out['changes']  = $changes;
		$out['prefixes'] = array_values( array_unique( $prefixes ) );
		return $out;
	}
}
