<?php
/**
 * Tests: the columns-style group-heading preset (the "eyebrow" sgs/mega-panel paints on every sgs/heading directly in a
 * mega group) is a default a heading's own settings override, whatever order the two rules print in.
 *
 * The heading's own scoped rule is `.sgs-hdg-{md5}.wp-block-sgs-heading` (specificity 0,2,0). The panel renders after the
 * blocks inside it, so its rules print after theirs in the collected stylesheet: a preset at 0,2,0 ties the heading's rule
 * and wins by coming later, so a heading's font, size, spacing or colour setting never painted. The preset must sit above
 * the heading's unset baseline (`.wp-block-sgs-heading`, 0,1,0) and the theme's element rules (0,0,1) and below the heading's
 * own rule (0,2,0), so it wins over the first two and loses to the third by specificity alone.
 *
 * Runs sgs_mega_panel_eyebrow_css() (includes/mega-panel-eyebrow-css.php) in a child process.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class MegaPanelEyebrowPresetTest extends TestCase {

	private const SCOPE = '.sgs-mega-panel-x.wp-block-sgs-mega-panel[data-mega-style="columns"]:not(.sgs-mega-panel--headings-off) .sgs-mega-group';

	/** The preset's CSS for a scope. */
	private function css( string $scope ): string {
		$root   = dirname( __DIR__, 2 );
		$script = tempnam( sys_get_temp_dir(), 'sgsey' );
		$code   = '<?php define( "ABSPATH", "/" ); error_reporting( E_ERROR | E_PARSE );'
			. ' require_once ' . var_export( $root . '/includes/mega-panel-eyebrow-css.php', true ) . ';'
			. ' echo sgs_mega_panel_eyebrow_css( ' . var_export( $scope, true ) . ' );';
		file_put_contents( $script, $code );
		try {
			return (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
	}

	/**
	 * Specificity [ ids, classes+attributes+pseudo-classes, types ] of one selector with no commas outside a function.
	 * :where() adds nothing, :is() and :not() add their most specific argument.
	 *
	 * @return int[]
	 */
	private function specificity( string $selector ): array {
		$sel = preg_replace( '/:where\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/', '', $selector );
		$sel = preg_replace_callback(
			'/:(?:is|not)\(((?:[^()]|\([^()]*\))*)\)/',
			static function ( array $m ): string {
				$best = '';
				foreach ( explode( ',', $m[1] ) as $arg ) {
					$best = strlen( trim( $arg ) ) > strlen( $best ) && str_contains( $arg, '.' ) ? trim( $arg ) : $best;
				}
				return ' ' . ( '' !== $best ? $best : trim( explode( ',', $m[1] )[0] ) );
			},
			(string) $sel
		);
		$classes = preg_match_all( '/\.[A-Za-z_-][\w-]*|\[[^\]]*\]|:(?!:)[A-Za-z-]+/', (string) $sel );
		$types   = preg_match_all( '/(?:^|[\s>+~])[a-z][a-z0-9]*/', (string) $sel );
		return array( 0, (int) $classes, (int) $types );
	}

	/** Each comma-separated branch of the preset's selector list. @return string[] */
	private function branches( string $css ): array {
		$head = substr( $css, 0, (int) strpos( $css, '{' ) );
		return array_map( 'trim', preg_split( '/,(?![^()]*\))/', $head ) );
	}

	private function above( array $a, array $b ): bool {
		return $a > $b;
	}

	public function test_the_preset_paints_the_eyebrow_declarations(): void {
		$css = $this->css( self::SCOPE );
		foreach ( array( 'font-family:ui-monospace', 'font-size:11px', 'font-weight:500', 'letter-spacing:.14em', 'text-transform:uppercase', 'color:var(--sgs-mm-muted)', 'margin:0 0 16px', 'line-height:1.2' ) as $decl ) {
			$this->assertStringContainsString( $decl, $css );
		}
	}

	public function test_a_headings_own_scoped_rule_outranks_the_preset_by_specificity(): void {
		$own = array( 0, 2, 0 ); // .sgs-hdg-{md5}.wp-block-sgs-heading
		foreach ( $this->branches( $this->css( self::SCOPE ) ) as $branch ) {
			$this->assertTrue( $this->above( $own, $this->specificity( $branch ) ), 'a heading setting must beat the preset whichever prints later: ' . $branch . ' is ' . implode( ',', $this->specificity( $branch ) ) );
		}
	}

	public function test_the_preset_still_outranks_the_headings_unset_baseline_and_the_theme(): void {
		$baseline = array( 0, 1, 0 ); // .wp-block-sgs-heading (the block's stylesheet and its unset look)
		foreach ( $this->branches( $this->css( self::SCOPE ) ) as $branch ) {
			$this->assertTrue( $this->above( $this->specificity( $branch ), $baseline ), 'the preset is the default look: ' . $branch . ' is ' . implode( ',', $this->specificity( $branch ) ) );
		}
	}

	public function test_it_reaches_every_heading_tag_the_block_renders(): void {
		$css = $this->css( self::SCOPE );
		foreach ( array( 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'div' ) as $tag ) {
			$this->assertMatchesRegularExpression( '/[(,]' . $tag . '[,)]/', $css, "a subheading renders <p> or <div>, a heading <$tag>: the preset reaches it" );
		}
	}

	public function test_negative_control_the_scope_is_kept_to_the_groups_direct_headings(): void {
		$css = $this->css( self::SCOPE );
		$this->assertStringContainsString( ':where(' . self::SCOPE . ') > ', $css );
		$this->assertStringNotContainsString( self::SCOPE . ' .', $css, 'a heading nested deeper (inside a container) is not the group heading' );
	}

	public function test_the_specificity_reader_tells_the_two_apart(): void {
		$this->assertSame( array( 0, 2, 0 ), $this->specificity( ':where(.a .b) > .wp-block-sgs-heading.wp-block-sgs-heading' ) );
		$this->assertSame( array( 0, 1, 1 ), $this->specificity( ':where(.a .b) > .wp-block-sgs-heading:is(h1,h2,p)' ) );
	}
}
