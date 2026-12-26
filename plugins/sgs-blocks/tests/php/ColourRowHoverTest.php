<?php
/**
 * The colour rows the colour-row hover survey listed take a hover colour (settings plan Task 3): the buy box's size-guide link
 * (text and underline), the choice flow's help note as a link card, the review card's ground, and the multi-button's default
 * child button text.
 *
 * Each block prints what it printed before while the hover value is unset; a set value paints on :hover and :focus-visible (the
 * review card: :hover and :focus-within, as its border hover does) under the touch guard.
 *
 * Every case renders the real render.php through the QA harness in a child process.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter ColourRowHoverTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';
require_once __DIR__ . '/BuyboxSnapshotTest.php';

final class ColourRowHoverTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const GUARD = ':where(:root:not(.sgs-touch-input))';

	/** The declarations of the first rule whose selector (before the brace) ends with this text, or null. */
	private function rule_ending( string $css, string $selector_suffix ): ?string {
		return 1 === preg_match( '/[^{}]*' . preg_quote( $selector_suffix, '/' ) . '\{([^}]*)\}/', $css, $m ) ? $m[1] : null;
	}

	// ── Buy box: the size-guide link ──────────────────────────────────────────

	private function buybox_css( array $attrs ): string {
		$term   = static fn( string $slug, string $label ): array => array(
			'id' => 0, 'slug' => $slug, 'label' => $label, 'colour' => '', 'image' => 0, 'badge' => '', 'description' => '',
		);
		$groups = array(
			array(
				'key' => 'pa_size', 'label' => 'Size', 'role' => 'priced', 'flags' => array(),
				'terms' => array( $term( 'small', 'Pack of 8' ), $term( 'large', 'Pack of 20' ) ),
			),
		);
		putenv( 'SGS_QA_GROUPS=' . json_encode( $groups ) );
		try {
			$html = BuyboxSnapshotTest::render_fixture(
				'standard',
				array_merge( array( 'buyboxLayout' => 'configurator', 'pickerStyle' => 'tile', 'pickerLabelLinkAxis' => 'pa_size', 'pickerLabelLinkText' => 'Which size?', 'pickerLabelLinkUrl' => 'https://example.test/sizes' ), $attrs ),
				null,
				array( 'meta' => array( '_sgs_pack_size_axis' => 'pa_size' ) ),
				true
			);
		} finally {
			putenv( 'SGS_QA_GROUPS' );
		}
		preg_match_all( '/<style[^>]*>(.*?)<\/style>/s', $html, $m );
		return (string) preg_replace( '/sgs-bb-[0-9a-f]{8}/', 'BB', implode( "\n", $m[1] ) );
	}

	private const LINK = '.BB.wp-block-sgs-buybox .sgs-buybox__picker-label-link';

	public function test_buybox_link_with_no_hover_value_prints_no_hover_rule(): void {
		$css = $this->buybox_css( array( 'pickerLabelLinkColour' => '#112233', 'pickerLabelLinkUnderlineColour' => '#445566' ) );
		$this->assertStringContainsString( self::LINK . '{color:#112233;}', $css );
		$this->assertStringContainsString( self::LINK . '{border-bottom-color:#445566;}', $css );
		$this->assertStringNotContainsString( 'picker-label-link:hover', $css );
		$this->assertStringNotContainsString( 'picker-label-link:focus-visible', $css );
	}

	public function test_buybox_link_text_and_underline_hover_paint_on_hover_and_focus_inside_the_touch_guard(): void {
		$css  = $this->buybox_css( array( 'pickerLabelLinkColour' => '#112233', 'pickerLabelLinkColourHover' => '#aabbcc', 'pickerLabelLinkUnderlineColourHover' => '#ddeeff' ) );
		$hover = $this->rule_ending( $css, 'picker-label-link:hover' );
		$this->assertNotNull( $hover, 'a hover rule prints' );
		$this->assertStringContainsString( 'color:#aabbcc', $hover );
		$this->assertStringContainsString( 'border-bottom-color:#ddeeff', $hover );
		$this->assertStringContainsString( self::GUARD, $css, 'the hover rule sits inside the touch guard' );
		$this->assertMatchesRegularExpression( '/picker-label-link:focus-visible[^{}]*\{[^}]*color:#aabbcc/', $css );
		$this->assertStringContainsString( self::LINK . '{color:#112233;}', $css, 'the resting colour is still painted' );
	}

	// ── Choice flow: the help note as a link card ─────────────────────────────

	private function choice_flow_css( array $attrs ): string {
		$out = $this->render_block( 'sgs/choice-flow', $attrs );
		return (string) preg_replace( '/sgs-choice-flow-[0-9a-f]{8}/', 'UID', $out['css'] );
	}

	private const NOTE = '.sgs-choice-flow--layout-showcase .sgs-choice-flow__summary-note--link';

	public function test_choice_flow_note_with_no_hover_value_prints_no_link_hover_rule(): void {
		$css = $this->choice_flow_css( array( 'summaryNoteColour' => '#112233' ) );
		$this->assertStringContainsString( 'color:#112233', $css );
		$this->assertStringNotContainsString( 'summary-note--link:hover', $css );
		$this->assertStringNotContainsString( 'summary-note--link:hover .sgs-choice-flow__summary-note-sub', $css );
	}

	public function test_choice_flow_note_hover_colour_paints_the_text_and_the_link_line_on_hover_and_focus(): void {
		$css   = $this->choice_flow_css( array( 'summaryNoteColour' => '#112233', 'summaryNoteColourHover' => '#aabbcc' ) );
		$hover = $this->rule_ending( $css, 'summary-note--link:hover' );
		$this->assertNotNull( $hover );
		$this->assertStringContainsString( 'color:#aabbcc', $hover );
		$this->assertStringContainsString( self::GUARD, $css );
		$this->assertMatchesRegularExpression( '/summary-note--link:focus-visible[^{}]*\{[^}]*color:#aabbcc/', $css );
		$this->assertStringContainsString( 'color:#aabbcc', (string) $this->rule_ending( $css, 'summary-note--link:hover .sgs-choice-flow__summary-note-sub' ), 'the link line follows the note' );
	}

	// ── Review card ground ────────────────────────────────────────────────────

	private function reviews_css( array $attrs ): string {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$prepend = __DIR__ . '/stubs/google-reviews-render-prepend.php';
		$attrs  += array(
			'placeId'    => 'ChIJtestplace',
			'dataSource' => 'inline',
			'reviews'    => array( array( 'author' => 'A', 'text' => 'Body.', 'rating' => 5 ) ),
		);
		$file    = tempnam( sys_get_temp_dir(), 'sgsch' );
		file_put_contents( $file, json_encode( $attrs, JSON_THROW_ON_ERROR ) );
		putenv( 'SGS_GR_TEST_MODE=live' );
		putenv( 'SGS_GR_TEST_SETTINGS_PLACE=' );
		try {
			$cmd = escapeshellarg( PHP_BINARY ) . ' -d auto_prepend_file=' . escapeshellarg( $prepend ) . ' ' . escapeshellarg( $harness )
				. ' --slug sgs/google-reviews --attrs-file ' . escapeshellarg( $file ) . ' 2>&1';
			$out = (string) sgs_shell_exec( $cmd );
		} finally {
			putenv( 'SGS_GR_TEST_MODE' );
			putenv( 'SGS_GR_TEST_SETTINGS_PLACE' );
			unlink( $file );
		}
		$decoded = json_decode( $out, true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		return (string) preg_replace( '/sgs-gr-[0-9a-f]{8}/', 'UID', (string) $decoded['css'] );
	}

	public function test_review_card_with_no_hover_ground_prints_no_hover_rule(): void {
		$css = $this->reviews_css( array( 'cardBackground' => '#112233' ) );
		$this->assertMatchesRegularExpression( '/sgs-google-reviews__review\{background-color:#112233;\}/', $css );
		$this->assertDoesNotMatchRegularExpression( '/sgs-google-reviews__review:hover[^{}]*\{[^}]*background-color/', $css );
	}

	public function test_review_card_hover_ground_paints_on_hover_and_keyboard_focus_inside_the_touch_guard(): void {
		$css   = $this->reviews_css( array( 'cardBackground' => '#112233', 'cardBackgroundHover' => '#aabbcc' ) );
		$hover = $this->rule_ending( $css, 'sgs-google-reviews__review:hover' );
		$this->assertNotNull( $hover );
		$this->assertStringContainsString( 'background-color:#aabbcc', $hover );
		$this->assertStringContainsString( self::GUARD, $css );
		$this->assertMatchesRegularExpression( '/sgs-google-reviews__review:has\(:focus-visible\)[^{}]*\{[^}]*background-color:#aabbcc/', $css, 'keyboard focus inside the card paints it too' );
		$this->assertMatchesRegularExpression( '/sgs-google-reviews__review\{background-color:#112233;\}/', $css, 'the resting ground is still painted' );
	}

	// ── Multi-button: default child button text on hover ──────────────────────

	public function test_multi_button_with_no_hover_text_prints_no_hover_default(): void {
		$out = $this->render_block( 'sgs/multi-button', array( 'childBtnTextColour' => '#112233' ) );
		$this->assertStringContainsString( '--sgs-mb-btn-color-default:#112233', $out['css'] . $out['html'] );
		$this->assertStringNotContainsString( '--sgs-mb-btn-color-hover-default', $out['css'] . $out['html'] );
	}

	public function test_multi_button_hover_text_prints_the_hover_default_and_the_button_stylesheet_reads_it(): void {
		$out = $this->render_block( 'sgs/multi-button', array( 'childBtnTextColour' => '#112233', 'childBtnTextColourHover' => '#aabbcc' ) );
		$all = $out['css'] . $out['html'];
		$this->assertStringContainsString( '--sgs-mb-btn-color-default:#112233', $all );
		$this->assertStringContainsString( '--sgs-mb-btn-color-hover-default:#aabbcc', $all );
		$css = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/button/style.css' );
		$this->assertSame( 2, substr_count( $css, 'color: var(--sgs-btn-color-hover, var(--sgs-btn-color, var(--sgs-mb-btn-color-hover-default, var(--sgs-mb-btn-color-default, var(--wp--preset--color--text)))));' ), 'both hover rules (own hover and the card-driven hover) read the group hover default between the button\'s own colours and the resting default' );
	}

	public function test_choice_flow_note_second_line_has_its_own_colour_over_the_note_colour(): void {
		$css = $this->choice_flow_css(
			array(
				'summaryNoteColour'        => '#141414',
				'summaryNoteColourHover'   => '#222222',
				'summaryNoteSubColour'     => '#5e584f',
				'summaryNoteSubColourHover' => '#333333',
			)
		);
		$sub  = '.sgs-choice-flow--layout-showcase .sgs-choice-flow__summary-note-sub{color:#5e584f}';
		$both = strpos( $css, 'summary-note-sub{color:#141414}' );
		$this->assertNotFalse( $both );
		$this->assertGreaterThan( $both, strpos( $css, $sub ), 'the own colour comes after the shared one, so it wins' );
		$this->assertGreaterThan( strpos( $css, 'color:#222222' ), strrpos( $css, 'color:#333333' ) );

		$shared = $this->choice_flow_css( array( 'summaryNoteColour' => '#141414' ) );
		$this->assertStringNotContainsString( '#5e584f', $shared );
		$this->assertStringContainsString( 'summary-note-sub{color:#141414}', $shared );
	}
}
