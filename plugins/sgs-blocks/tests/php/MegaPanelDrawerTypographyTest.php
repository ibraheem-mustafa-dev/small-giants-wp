<?php
/**
 * Tests: the mega panel's drawer link and card type is six typography groups printed by sgs_typography_css_rule()
 * (drawerLinkNum, drawerLinkLabel, drawerLinkDesc, drawerCardTag, drawerCardTitle, drawerCardLink), so every group has a
 * family beside its weight and size (R258). Each group paints on its part's selector in the layouts that show the part;
 * the old single-length keys paint nothing. The values a saved panel held (a size as "12px", a letter spacing as
 * "-0.02em") print the same declarations once they are the number and unit the group stores.
 *
 * Runs the real src/blocks/mega-panel/render.php in the drawer's render context, in a child process.
 *
 * Run with: vendor/bin/phpunit --filter MegaPanelDrawerTypographyTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class MegaPanelDrawerTypographyTest extends TestCase {

	/** The panel's CSS in the drawer copy. */
	private function drawer_css( array $attrs ): string {
		$root    = dirname( __DIR__, 2 );
		$harness = $root . '/scripts/qa/lib/render-css-harness.php';
		$wrapper = tempnam( sys_get_temp_dir(), 'sgsmw' );
		$attrs_f = tempnam( sys_get_temp_dir(), 'sgsat' );
		$ctx_f   = tempnam( sys_get_temp_dir(), 'sgsct' );
		file_put_contents(
			$wrapper,
			'<?php $GLOBALS["sgs_mega_render_context_stack"][] = "drawer"; require ' . var_export( $root . '/src/blocks/mega-panel/render.php', true )
			. '; array_pop( $GLOBALS["sgs_mega_render_context_stack"] );'
		);
		file_put_contents( $attrs_f, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
		file_put_contents( $ctx_f, '{}' );
		try {
			$out = (string) sgs_shell_exec(
				escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $harness ) . ' --slug sgs/mega-panel --attrs-file ' . escapeshellarg( $attrs_f )
				. ' --context-file ' . escapeshellarg( $ctx_f ) . ' --render-file ' . escapeshellarg( $wrapper ) . ' 2>&1'
			);
		} finally {
			@unlink( $wrapper ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			@unlink( $attrs_f ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			@unlink( $ctx_f ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$decoded = json_decode( $out, true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		return (string) $decoded['css'];
	}

	/** Every member of one group, set. */
	private static function group( string $prefix ): array {
		return array(
			$prefix . 'FontSize'          => 12,
			$prefix . 'FontSizeUnit'      => 'px',
			$prefix . 'FontWeight'        => '600',
			$prefix . 'FontStyle'         => 'italic',
			$prefix . 'FontFamily'        => 'Open Sans, sans-serif',
			$prefix . 'TextTransform'     => 'uppercase',
			$prefix . 'LineHeight'        => 1.4,
			$prefix . 'LineHeightUnit'    => '',
			$prefix . 'LetterSpacing'     => -0.02,
			$prefix . 'LetterSpacingUnit' => 'em',
		);
	}

	/** @return string[] the declarations the helper prints for self::group(). */
	private static function declarations(): array {
		return array( 'font-size:12px;', 'font-weight:600;', 'font-style:italic;', 'font-family:Open Sans, sans-serif;', 'text-transform:uppercase;', 'line-height:1.4', 'letter-spacing:-0.02em' );
	}

	/** @return array<string,array{0:string,1:array,2:string}> group => [ prefix, layout attributes, selector fragment the rule is printed on ] */
	public static function type_groups(): array {
		$row = '.sgs-mega-group > .wp-block-sgs-container';
		return array(
			'link number'      => array( 'drawerLinkNum', array(), $row . ' > .wp-block-sgs-text' ),
			'link label'       => array( 'drawerLinkLabel', array(), $row . ' .wp-block-sgs-heading' ),
			'link description' => array( 'drawerLinkDesc', array(), $row . ' .wp-block-sgs-container .wp-block-sgs-text' ),
			'tag, plain card'  => array( 'drawerCardTag', array(), '.wp-block-sgs-label' ),
			'tag, compact'     => array( 'drawerCardTag', array( 'drawerCardCompact' => true ), '.wp-block-sgs-label' ),
			'title, compact'   => array( 'drawerCardTitle', array( 'drawerCardCompact' => true ), '.sgs-mega-aside > :nth-child(3):not(.sgs-block-link-overlay)' ),
			'title, stacked'   => array( 'drawerCardTitle', array( 'drawerCardLayout' => 'stacked-overlay' ), '.sgs-mega-aside > :nth-child(3):not(.sgs-block-link-overlay)' ),
			'link, compact'    => array( 'drawerCardLink', array( 'drawerCardCompact' => true ), '.sgs-mega-aside > :nth-child(5):not(.sgs-block-link-overlay) .sgs-button' ),
		);
	}

	/**
	 * @dataProvider type_groups
	 */
	public function test_each_group_paints_every_member_on_its_part( string $prefix, array $layout, string $selector ): void {
		$css = $this->drawer_css( array_merge( array( 'variant' => 'general', 'style' => 'columns' ), $layout, self::group( $prefix ) ) );
		$rule = $this->rule_on( $css, $selector );
		$this->assertNotSame( '', $rule, 'no rule is printed on ' . $selector );
		foreach ( self::declarations() as $declaration ) {
			$this->assertStringContainsString( $declaration, $rule, $declaration . ' is missing from the rule printed on ' . $selector );
		}
	}

	/** The declarations of every rule whose selector list holds $selector, joined. */
	private function rule_on( string $css, string $selector ): string {
		$out = '';
		if ( preg_match_all( '/([^{}]+)\{([^{}]*)\}/', $css, $m, PREG_SET_ORDER ) ) {
			foreach ( $m as $hit ) {
				if ( false !== strpos( $hit[1], $selector ) ) {
					$out .= $hit[2];
				}
			}
		}
		return $out;
	}

	public function test_a_group_that_was_size_only_now_takes_a_family(): void {
		$css = $this->drawer_css( array( 'drawerLinkLabelFontFamily' => 'Open Sans, sans-serif' ) );
		$this->assertStringContainsString( 'font-family:Open Sans, sans-serif;', $this->rule_on( $css, '.sgs-mega-group > .wp-block-sgs-container .wp-block-sgs-heading' ) );
	}

	public function test_the_old_single_length_keys_paint_nothing(): void {
		$old = array(
			'drawerLinkNumSize'   => '21px',
			'drawerLinkNumWeight' => '650',
			'drawerLinkLabelSize' => '22px',
			'drawerLinkDescSize'  => '23px',
			'drawerCardTagSize'   => '24px',
			'drawerCardTitleSize' => '25px',
			'drawerCardLinkSize'  => '26px',
			'drawerCardCompact'   => true,
		);
		$css = $this->drawer_css( $old );
		foreach ( array( 'font-size:21px', 'font-weight:650', 'font-size:22px', 'font-size:23px', 'font-size:24px', 'font-size:25px', 'font-size:26px' ) as $declaration ) {
			$this->assertStringNotContainsString( $declaration, $css, 'an undeclared key painted ' . $declaration );
		}
	}

	public function test_unset_groups_print_no_type(): void {
		$css = $this->drawer_css( array( 'drawerCardCompact' => true ) );
		$this->assertStringNotContainsString( 'font-weight:', $this->rule_on( $css, '.sgs-mega-aside > :nth-child(3):not(.sgs-block-link-overlay)' ) );
		$this->assertStringContainsString( 'letter-spacing:normal;line-height:normal;', $css, 'the compact title keeps its own reset' );
	}

	public function test_the_compact_title_line_height_replaces_the_reset(): void {
		$css = $this->drawer_css( array( 'drawerCardCompact' => true, 'drawerCardTitleLineHeight' => 22.5, 'drawerCardTitleLineHeightUnit' => 'px' ) );
		$this->assertStringContainsString( 'line-height:22.5px', $css );
		$this->assertStringNotContainsString( 'letter-spacing:normal;line-height:normal;', $css, 'the reset line height stays beside a set one' );
	}

	public function test_a_link_and_a_tag_with_a_size_keep_their_line_height_unless_one_is_set(): void {
		$css = $this->drawer_css( array( 'drawerCardCompact' => true, 'drawerCardLinkFontSize' => 14, 'drawerCardLinkFontSizeUnit' => 'px', 'drawerCardTagFontSize' => 11, 'drawerCardTagFontSizeUnit' => 'px' ) );
		$this->assertStringContainsString( ' .sgs-button{line-height:1.5;}', $css );
		$this->assertStringContainsString( '.wp-block-sgs-label{line-height:1.5;}', $css );
		$set = $this->drawer_css( array( 'drawerCardCompact' => true, 'drawerCardLinkFontSize' => 14, 'drawerCardLinkLineHeight' => 2, 'drawerCardLinkLineHeightUnit' => '' ) );
		$this->assertMatchesRegularExpression( '/\.sgs-button\{line-height:1\.5;\}.*\.sgs-button\{[^}]*line-height:2/s', $set, 'the set line height follows the 1.5 fallback, so it wins' );
	}
}
