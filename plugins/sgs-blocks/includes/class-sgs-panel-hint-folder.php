<?php
/**
 * Moves a saved `sgs/timeline` `panelHint` string onto the tier object the setting now is: `"Scroll to explore"` becomes
 * `{ "desktop": "Scroll to explore" }`.
 *
 * `panelHint` is `{ desktop, tablet, mobile }` words (Spec 02, sgs/timeline), and the block's render carries no fallback for the
 * string it used to be (FP-14), so a site that saved a string hint prints none until this runs. Only the attribute JSON of
 * the changed `sgs/timeline` delimiters is replaced in the stored text, so every other byte of the post is untouched. A blank
 * string is the same as no hint: its key is dropped. A value that is neither a string nor an array is left as stored and named
 * in `skipped`. Running it again changes nothing.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/**
 * Pure rewrite of one post's content. Used by `wp sgs panel-hint-migrate`.
 */
final class Sgs_Panel_Hint_Folder {

	const ATTRIBUTE = 'panelHint';

	/**
	 * A delimiter's attribute JSON, from `{` to the `}` the delimiter's end (`-->`) follows. It never runs past a `-->`, so a malformed
	 * delimiter cannot swallow the next block's attributes, and it holds on settings of any length without exhausting PCRE's JIT stack
	 * (the same pattern as `scripts/lib/sweep-preg.php`, which a deployed plugin does not carry, so it is stated here).
	 */
	const ATTRS_PATTERN = '\{(?:[^}-]++|-(?!->)|\}(?!\s*/?-->))*+\}';

	/**
	 * Rewrite every `sgs/timeline` delimiter whose `panelHint` is a plain string.
	 *
	 * @param string $content Stored post content.
	 * @return array{content:string,changed:bool,changes:array<int,array<string,mixed>>,skipped:string[]}
	 */
	public function migrate_content( string $content ): array {
		$out = array(
			'content' => $content,
			'changed' => false,
			'changes' => array(),
			'skipped' => array(),
		);
		if ( false === strpos( $content, 'wp:sgs/timeline' ) || false === strpos( $content, '"' . self::ATTRIBUTE . '"' ) ) {
			return $out;
		}
		$seq     = 0;
		$changes = array();
		$skipped = array();
		$pattern = '#<!--(\s+)wp:sgs/timeline(\s+)(' . self::ATTRS_PATTERN . ')(\s+)(/?)-->#s';
		$result  = preg_replace_callback(
			$pattern,
			static function ( array $m ) use ( &$seq, &$changes, &$skipped ): string {
				++$seq;
				$attrs = json_decode( $m[3], true );
				if ( ! is_array( $attrs ) ) {
					$skipped[] = sprintf( 'timeline %d: its attributes are not valid JSON, left as stored', $seq );
					return $m[0];
				}
				if ( ! array_key_exists( self::ATTRIBUTE, $attrs ) || is_array( $attrs[ self::ATTRIBUTE ] ) ) {
					return $m[0];
				}
				$hint = $attrs[ self::ATTRIBUTE ];
				if ( ! is_string( $hint ) ) {
					$skipped[] = sprintf( 'timeline %d: panelHint holds %s, left as stored', $seq, gettype( $hint ) );
					return $m[0];
				}
				$blank = '' === trim( $hint );
				if ( $blank ) {
					unset( $attrs[ self::ATTRIBUTE ] );
				} else {
					$attrs[ self::ATTRIBUTE ] = array( 'desktop' => $hint );
				}
				$changes[] = array(
					'block' => $seq,
					'from'  => $hint,
					'to'    => $blank ? null : $attrs[ self::ATTRIBUTE ],
				);
				$json = array() === $attrs ? '' : serialize_block_attributes( $attrs );
				return '<!--' . $m[1] . 'wp:sgs/timeline' . ( '' === $json ? '' : $m[2] . $json ) . $m[4] . $m[5] . '-->';
			},
			$content
		);
		if ( null === $result ) {
			throw new \RuntimeException( 'panel-hint sweep: the block delimiter pattern failed (' . preg_last_error_msg() . '); nothing was changed' ); // phpcs:ignore WordPress.Security.EscapeOutput.ExceptionNotEscaped -- a WP-CLI message, never HTML.
		}
		$out['skipped'] = $skipped;
		if ( array() === $changes ) {
			return $out;
		}
		$out['content'] = $result;
		$out['changed'] = $out['content'] !== $content;
		$out['changes'] = $changes;
		return $out;
	}
}
