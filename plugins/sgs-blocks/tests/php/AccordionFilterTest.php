<?php
/**
 * sgs/accordion filter (B4): the bar prints only with `filterEnabled`, and an accordion with the filter off renders
 * byte-identical HTML to what it rendered before the filter existed. Its FAQ questions no longer print inline: they go to
 * the page's one FAQPage collector, so the golden carries no JSON-LD and the FAQPage is read from the footer.
 *
 * Fixtures are real accordions exported from a local mirror's pages (tests/fixtures/accordion-filter/); the goldens
 * are what the accordion and item render.php files printed for them before the filter existed, less the inline FAQ
 * JSON-LD the accordion printed until it fed the page collector (the rest is byte-identical). To regenerate the goldens
 * from an older checkout: SGS_ACCORDION_GOLDEN_FROM=<that checkout's plugins/sgs-blocks> vendor/bin/phpunit --filter AccordionFilterTest.
 *
 * Run with: vendor/bin/phpunit --filter AccordionFilterTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class AccordionFilterTest extends TestCase {

	private const FIXTURES = array( 'indus', 'eye-care' );

	/**
	 * Render a block through the QA harness of a plugin checkout, with the registered block type (block.json defaults applied).
	 *
	 * @param string $root    The plugins/sgs-blocks directory to render from.
	 * @param string $slug    Block slug.
	 * @param array  $attrs   Attributes.
	 * @param array  $context Block context.
	 * @param string $content Rendered inner blocks.
	 * @param array  $rows    Inner block rows for $block->inner_blocks.
	 * @param bool   $footer  Also fire wp_footer, as a page does after its blocks (the FAQPage prints there).
	 * @return string Rendered HTML.
	 */
	private function render( string $root, string $slug, array $attrs, array $context = array(), string $content = '', array $rows = array(), bool $footer = false ): string {
		$files = array();
		foreach ( array(
			'attrs'   => (object) $attrs,
			'context' => (object) $context,
			'inner'   => $rows,
		) as $key => $value ) {
			$files[ $key ] = tempnam( sys_get_temp_dir(), 'sgsaf' );
			file_put_contents( $files[ $key ], json_encode( $value, JSON_THROW_ON_ERROR ) );
		}
		$files['content'] = tempnam( sys_get_temp_dir(), 'sgsaf' );
		file_put_contents( $files['content'], $content );
		try {
			$cmd = escapeshellarg( PHP_BINARY )
				. ' ' . escapeshellarg( $root . '/scripts/qa/lib/render-css-harness.php' )
				. ' --slug ' . escapeshellarg( $slug )
				. ' --motion-targets' . ( $footer ? ' --print-footer' : '' )
				. ' --attrs-file ' . escapeshellarg( $files['attrs'] )
				. ' --context-file ' . escapeshellarg( $files['context'] )
				. ' --inner-blocks-file ' . escapeshellarg( $files['inner'] )
				. ' --content-file ' . escapeshellarg( $files['content'] ) . ' 2>&1';
			$out = (string) sgs_shell_exec( $cmd );
		} finally {
			foreach ( $files as $file ) {
				@unlink( $file ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			}
		}
		$decoded = json_decode( $out, true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		return (string) $decoded['html'];
	}

	/**
	 * The context an item receives from its accordion: every providesContext key read from the accordion's attributes.
	 *
	 * @param string $root  Plugin root.
	 * @param array  $attrs Accordion attributes (block.json defaults applied by the caller's harness run are not visible here, so unset keys are omitted).
	 * @return array Context.
	 */
	private function item_context( string $root, array $attrs ): array {
		$block = json_decode( (string) file_get_contents( $root . '/src/blocks/accordion/block.json' ), true );
		$out   = array();
		foreach ( $block['providesContext'] as $key => $attr ) {
			if ( array_key_exists( $attr, $attrs ) ) {
				$out[ $key ] = $attrs[ $attr ];
			}
		}
		return $out;
	}

	/**
	 * Render a fixture accordion the way a page would: each item through its render.php, then the accordion.
	 *
	 * @param string $root    Plugin root.
	 * @param string $name    Fixture name.
	 * @param array  $overlay Attributes layered over the fixture's (and over `faqSchema` true).
	 * @param array  $item_overlay Attributes layered over every item's.
	 * @param bool   $footer  Also fire wp_footer, so the page's FAQPage is part of the HTML.
	 * @return string Accordion HTML (with the footer's FAQPage when $footer).
	 */
	private function render_fixture( string $root, string $name, array $overlay = array(), array $item_overlay = array(), bool $footer = false ): string {
		$fixture = json_decode( (string) file_get_contents( __DIR__ . '/../fixtures/accordion-filter/' . $name . '.json' ), true );
		$attrs   = array_merge( $fixture['attributes'], array( 'faqSchema' => true ), $overlay );
		$context = $this->item_context( $root, $attrs );
		$content = '';
		$rows    = array();
		foreach ( $fixture['innerBlocks'] as $item ) {
			$answers      = '';
			$answer_rows  = array();
			foreach ( $item['innerBlocks'] ?? array() as $answer ) {
				$html          = '<p>' . ( $answer['attributes']['text'] ?? '' ) . '</p>';
				$answers      .= $html;
				$answer_rows[] = array( 'name' => $answer['name'], 'attributes' => $answer['attributes'], 'html' => $html );
			}
			$item_attrs = array_merge( $item['attributes'], $item_overlay );
			$content   .= $this->render( $root, 'sgs/accordion-item', $item_attrs, $context, $answers );
			$rows[]     = array( 'name' => 'sgs/accordion-item', 'attributes' => $item_attrs, 'innerBlocks' => $answer_rows );
		}
		return $this->render( $root, 'sgs/accordion', $attrs, array(), $content, $rows, $footer );
	}

	/**
	 * @return array<string, array{0: string}>
	 */
	public static function fixtures(): array {
		return array_combine( self::FIXTURES, array_map( static fn ( $n ) => array( $n ), self::FIXTURES ) );
	}

	private function golden_path( string $name ): string {
		return __DIR__ . '/../fixtures/accordion-filter/golden-' . $name . '.html';
	}

	/**
	 * The scoped class every block derives from md5( its attributes with block.json defaults applied ), as `<prefix>-UID`.
	 *
	 * A new block.json default (child sizing, layout alignment) changes that hash and nothing else in the markup, so the
	 * golden compares the markup with the hash masked, the way BorderElementParityTest masks it.
	 *
	 * @param string $html Rendered HTML.
	 * @return string HTML with each `sgs-<words>-<hex 8>` id replaced by `sgs-<words>-UID`.
	 */
	private static function mask_uid( string $html ): string {
		return (string) preg_replace( '/\bsgs-([a-z]+(?:-[a-z]+)*)-[0-9a-f]{8}\b/', 'sgs-$1-UID', $html );
	}

	/**
	 * @dataProvider fixtures
	 */
	public function test_filter_off_is_byte_identical_to_before_the_filter_existed( string $name ): void {
		$root = dirname( __DIR__, 2 );
		$from = getenv( 'SGS_ACCORDION_GOLDEN_FROM' );
		if ( false !== $from && '' !== $from ) {
			file_put_contents( $this->golden_path( $name ), $this->render_fixture( $from, $name ) );
			$this->markTestSkipped( 'golden written from ' . $from );
		}
		$golden = (string) file_get_contents( $this->golden_path( $name ) );
		$this->assertStringNotContainsString( 'application/ld+json', $golden, 'the golden carries no inline FAQ JSON-LD' );
		$want = self::mask_uid( $golden );
		$this->assertSame( $want, self::mask_uid( $this->render_fixture( $root, $name ) ), 'filter unset' );
		// WordPress passes every block.json default: the new filter attributes at their defaults change nothing.
		$this->assertSame(
			$want,
			self::mask_uid( $this->render_fixture( $root, $name, array( 'filterEnabled' => false, 'filterSearch' => true, 'filterChips' => true, 'filterAllLabel' => 'All' ), array( 'category' => '', 'showCategoryEyebrow' => false ) ) ),
			'filter attributes at their defaults'
		);
		// Filter settings left over with the filter off print nothing.
		$this->assertSame(
			$want,
			self::mask_uid( $this->render_fixture( $root, $name, array( 'filterEnabled' => false, 'filterEmptyMessage' => 'Nope', 'filterChipColour' => 'primary' ) ) ),
			'filter settings with the filter off'
		);
	}

	/**
	 * The JSON-LD objects in a rendered page, in print order.
	 *
	 * @param string $html Rendered HTML including the footer.
	 * @return array<int, array> Decoded objects.
	 */
	private static function json_ld( string $html ): array {
		preg_match_all( '#<script type="application/ld\+json">(.*?)</script>#s', $html, $m );
		return array_map( static fn ( string $json ): array => json_decode( $json, true, 512, JSON_THROW_ON_ERROR ), $m[1] );
	}

	/**
	 * @dataProvider fixtures
	 */
	public function test_the_faq_page_is_identical_with_the_filter_on_and_off( string $name ): void {
		$root = dirname( __DIR__, 2 );
		$off  = self::json_ld( $this->render_fixture( $root, $name, array(), array(), true ) );
		$on   = self::json_ld( $this->render_fixture( $root, $name, array( 'filterEnabled' => true ), array( 'category' => 'Topic', 'showCategoryEyebrow' => true ), true ) );
		$this->assertCount( 1, $off );
		$this->assertSame( $off, $on );
	}

	/**
	 * The accordion prints no JSON-LD of its own: its questions (the item `title`, the answer as plain text) reach the one
	 * FAQPage the footer prints, which `faqSchema` off leaves out.
	 *
	 * @dataProvider fixtures
	 */
	public function test_the_accordion_feeds_the_footer_faq_page_and_prints_no_json_ld_itself( string $name ): void {
		$root    = dirname( __DIR__, 2 );
		$fixture = json_decode( (string) file_get_contents( __DIR__ . '/../fixtures/accordion-filter/' . $name . '.json' ), true );
		$this->assertStringNotContainsString( 'application/ld+json', $this->render_fixture( $root, $name ), 'no inline JSON-LD' );
		$pages = self::json_ld( $this->render_fixture( $root, $name, array(), array(), true ) );
		$this->assertCount( 1, $pages );
		$this->assertSame( 'FAQPage', $pages[0]['@type'] );
		$want = array();
		foreach ( $fixture['innerBlocks'] as $item ) {
			$question = trim( strip_tags( (string) ( $item['attributes']['title'] ?? '' ) ) );
			$answer   = '';
			foreach ( $item['innerBlocks'] ?? array() as $block ) {
				$answer .= '<p>' . ( $block['attributes']['text'] ?? '' ) . '</p>';
			}
			if ( '' !== $question && '' !== trim( $answer ) ) {
				$want[ md5( $question ) ] = array( $question, trim( strip_tags( $answer ) ) );
			}
		}
		$got = array_map( static fn ( array $q ): array => array( $q['name'], $q['acceptedAnswer']['text'] ), $pages[0]['mainEntity'] );
		$this->assertSame( array_values( $want ), $got );
		$this->assertNotEmpty( $got );
		$this->assertSame( array(), self::json_ld( $this->render_fixture( $root, $name, array( 'faqSchema' => false ), array(), true ) ), 'faqSchema off feeds nothing' );
	}

	public function test_filter_on_prints_the_bar_the_status_node_and_item_categories(): void {
		$root = dirname( __DIR__, 2 );
		$html = $this->render_fixture( $root, 'indus', array( 'filterEnabled' => true ), array( 'category' => 'Trade' ) );
		$this->assertStringContainsString( 'data-filter="true"', $html );
		$this->assertStringContainsString( 'class="sgs-accordion__filter" data-sgs-accordion-filter hidden', $html );
		$this->assertStringContainsString( 'role="group" aria-label="Filter by topic"', $html );
		$this->assertStringContainsString( 'aria-pressed="true" data-category="">All</button>', $html );
		$this->assertStringContainsString( 'aria-pressed="false" data-category="Trade">Trade</button>', $html );
		$this->assertStringContainsString( 'role="status" aria-live="polite" data-sgs-accordion-live></span>', $html );
		$this->assertStringContainsString( '3 answers', $html );
		$this->assertStringContainsString( 'data-category="Trade"', $html );
		$this->assertStringContainsString( 'type="search"', $html );
		$this->assertStringContainsString( 'Nothing matches that yet.', $html );
	}

	/**
	 * Every look setting of the filter bar is off by default: the bar renders byte-identical with none set, and with each at its block.json default.
	 */
	public function test_the_filter_look_settings_print_nothing_when_unset(): void {
		$root     = dirname( __DIR__, 2 );
		$bare     = $this->render_fixture( $root, 'indus', array( 'filterEnabled' => true ), array( 'category' => 'Trade' ) );
		$defaults = $this->render_fixture(
			$root,
			'indus',
			array(
				'filterEnabled'                  => true,
				'filterChipFontSize'             => array(),
				'filterChipShadow'               => '',
				'filterChipShadowColour'         => '',
				'filterChipSelectedShadow'       => '',
				'filterChipSelectedShadowColour' => '',
				'filterChipSelectedOffsetX'      => '',
				'filterChipSelectedOffsetY'      => '',
				'filterChipsWrap'                => array(),
				'filterChipsJustify'             => array(),
				'filterChipsPadding'             => array(),
				'filterSearchBackground'         => '',
				'filterSearchMaxWidth'           => array(),
				'filterSearchAlign'              => array(),
				'filterSearchHeight'             => array(),
				'filterSearchPadding'            => array(),
				'filterSearchFontSize'           => array(),
				'filterSearchShadow'             => '',
				'filterSearchShadowColour'       => '',
				'filterSearchIcon'               => '',
				'filterSearchIconColour'         => '',
				'filterSearchIconSize'           => '',
				'filterChipFontFamily'           => '',
				'filterSearchFontFamily'         => '',
				'filterSearchIconOffset'         => '',
			),
			array( 'category' => 'Trade' )
		);
		$uid = static fn ( string $html ): string => (string) preg_replace( '#-[0-9a-f]{8}#', '-uid', $html );
		$this->assertSame( $uid( $bare ), $uid( $defaults ) );
		$this->assertStringNotContainsString( 'sgs-accordion__search-icon', $bare );
		$this->assertStringNotContainsString( 'sgs-accordion__search--has-icon', $bare );
	}

	public function test_the_chip_row_chip_text_and_selected_chip_settings_print_real_properties(): void {
		$root = dirname( __DIR__, 2 );
		$html = $this->render_fixture(
			$root,
			'indus',
			array(
				'filterEnabled'                  => true,
				'filterChipsWrap'                => array( 'desktop' => 'nowrap', 'mobile' => 'wrap' ),
				'filterChipsJustify'             => array( 'desktop' => 'center', 'mobile' => 'left' ),
				'filterChipsPadding'             => array( 'desktop' => array( 'top' => '2px', 'right' => '2px', 'bottom' => '6px', 'left' => '2px' ) ),
				'filterChipFontSize'             => array( 'desktop' => '15px' ),
				'filterChipShadow'               => '1px 1px 0 0',
				'filterChipShadowColour'         => '#3A2A22',
				'filterChipSelectedShadow'       => '3px 3px 0 0',
				'filterChipSelectedShadowColour' => '#3A2A22',
				'filterChipSelectedOffsetX'      => '-2px',
				'filterChipSelectedOffsetY'      => '-2px',
			),
			array( 'category' => 'Trade' )
		);
		$this->assertStringContainsString( ' .sgs-accordion__chips{flex-wrap:nowrap;overflow-x:auto;justify-content:center;padding-top:2px;padding-right:2px;padding-bottom:6px;padding-left:2px;}', $html );
		$this->assertStringContainsString( ' .sgs-accordion__chips{flex-wrap:wrap;overflow-x:visible;justify-content:flex-start;}', $html, 'the mobile tier' );
		$this->assertStringContainsString( ' .sgs-accordion__chip{flex:none;white-space:nowrap;font-size:15px;}', $html );
		$this->assertStringContainsString( ' .sgs-accordion__chip{box-shadow:1px 1px 0px 0px #3A2A22;', $html, 'the resting chip shadow' );
		$this->assertMatchesRegularExpression( '#\.sgs-accordion__chip\[aria-pressed="true"\]\{box-shadow:.*?translate:-2px -2px;\}#s', $html );
		// Every printed shadow reaches the focus ring too.
		preg_match_all( '/(?<![-\w])box-shadow:(?!none)([^;{}!]+);/', $html, $shadows );
		$this->assertNotEmpty( $shadows[1] );
		foreach ( $shadows[1] as $shadow ) {
			$this->assertStringContainsString( 'box-shadow:' . $shadow . ';--sgs-focus-under:' . $shadow . ';', $html );
		}
	}

	public function test_a_chip_hover_lift_holds_unselected_chips_and_leaves_a_selected_chip_in_its_pose(): void {
		$root  = dirname( __DIR__, 2 );
		$lifted = array(
			'filterEnabled'               => true,
			'filterChipHoverLiftDistance' => '0px',
		);
		$still  = $this->render_fixture( $root, 'indus', $lifted, array( 'category' => 'Trade' ) );
		$this->assertMatchesRegularExpression( '#\.sgs-accordion__chip:not\(\[aria-pressed="true"\]\):hover[^{}]*\{transform:none;\}#', $still );
		$this->assertMatchesRegularExpression( '#\.sgs-accordion__chip:not\(\[aria-pressed="true"\]\)\.sgs-pressed[^{}]*\{transform:none;\}#', $still, 'the touch half' );
		$this->assertMatchesRegularExpression( '#\.sgs-accordion__chip:not\(\[aria-pressed="true"\]\):where\([^{}]*:hover\{translate:none;\}#', $still, 'a chip has no movement effect, so it stays still' );
		$this->assertMatchesRegularExpression( '#\.sgs-accordion__chip\[aria-pressed="true"\]:hover[^{}]*\{transform:none;?\}#', $still, 'the selected chip keeps its translate offset' );
		$unset = $this->render_fixture( $root, 'indus', array( 'filterEnabled' => true ), array( 'category' => 'Trade' ) );
		$this->assertStringNotContainsString( '[aria-pressed="true"]:hover', $unset );
		$this->assertStringNotContainsString( 'translate:none', $unset );
	}

	public function test_the_search_box_fill_height_padding_shadow_and_icon_settings_print_real_properties(): void {
		$root = dirname( __DIR__, 2 );
		$html = $this->render_fixture(
			$root,
			'indus',
			array(
				'filterEnabled'            => true,
				'filterSearchBackground'   => '#FFFAF0',
				'filterSearchMaxWidth'     => array( 'desktop' => '640px' ),
				'filterSearchAlign'        => array( 'desktop' => 'center', 'mobile' => 'left' ),
				'filterSearchHeight'       => array( 'desktop' => '62px' ),
				'filterSearchPadding'      => array( 'desktop' => array( 'top' => '0', 'right' => '20px', 'bottom' => '0', 'left' => '52px' ) ),
				'filterSearchFontSize'     => array( 'desktop' => '17px' ),
				'filterSearchShadow'       => '4px 4px 0 0',
				'filterSearchShadowColour' => '#3A2A22',
				'filterSearchIcon'         => 'search',
				'filterSearchIconColour'   => '#3A2A22',
				'filterSearchIconSize'     => '20px',
			),
			array( 'category' => 'Trade' )
		);
		$this->assertStringContainsString( 'class="sgs-accordion__search sgs-accordion__search--has-icon"', $html );
		$this->assertMatchesRegularExpression( '#<span class="sgs-accordion__search-icon" aria-hidden="true">.*?<svg#s', $html );
		$this->assertStringContainsString( ' .sgs-accordion__search-input{background-color:#FFFAF0;box-shadow:', $html );
		$this->assertStringContainsString( ' .sgs-accordion__search-input{min-height:62px;padding-top:0px;padding-right:20px;padding-bottom:0px;padding-left:52px;font-size:17px;}', $html );
		$this->assertStringContainsString( ' .sgs-accordion__search{--sgs-accordion-search-icon-size:20px;}', $html );
		$this->assertStringContainsString( ' .sgs-accordion__search{width:100%;max-width:640px;margin-inline:auto;}', $html );
		$this->assertStringContainsString( ' .sgs-accordion__search{margin-inline:0 auto;}', $html, 'the mobile tier' );
		$this->assertStringContainsString( ' .sgs-accordion__search-icon{color:#3A2A22;}', $html );
	}

	/**
	 * The band settings are off by default: with none set, or each at its block.json default, the bar renders byte-identical
	 * and keeps the same scope class (no uid normalising here: an unset band attribute stays out of the hash).
	 */
	public function test_the_band_settings_print_nothing_and_keep_the_scope_class_when_unset(): void {
		$root     = dirname( __DIR__, 2 );
		$bare     = $this->render_fixture( $root, 'indus', array( 'filterEnabled' => true ), array( 'category' => 'Trade' ) );
		$defaults = $this->render_fixture(
			$root,
			'indus',
			array(
				'filterEnabled'           => true,
				'filterBandBackground'    => '',
				'filterBandPadding'       => array(),
				'filterBandBorderWidth'   => array(),
				'filterBandBorderStyle'   => 'solid',
				'filterBandBorderColour'  => '',
				'filterBandFullWidth'     => false,
			),
			array( 'category' => 'Trade' )
		);
		$this->assertSame( $bare, $defaults );
		$this->assertStringNotContainsString( 'sgs-accordion__filter{', $bare );
		$this->assertStringNotContainsString( '100vmax', $bare );
	}

	public function test_the_band_background_padding_and_bottom_border_print_one_scoped_rule_each(): void {
		$root = dirname( __DIR__, 2 );
		$html = $this->render_fixture(
			$root,
			'indus',
			array(
				'filterEnabled'          => true,
				'filterBandBackground'   => '#FFFAF0',
				'filterBandPadding'      => array(
					'desktop' => array( 'top' => '32px', 'right' => '0', 'bottom' => '24px', 'left' => '0' ),
					'mobile'  => array( 'top' => '16px', 'right' => '0', 'bottom' => '12px', 'left' => '0' ),
				),
				'filterBandBorderWidth'  => array( 'top' => '0', 'right' => '0', 'bottom' => '2px', 'left' => '0' ),
				'filterBandBorderStyle'  => 'solid',
				'filterBandBorderColour' => '#3A2A22',
			),
			array( 'category' => 'Trade' )
		);
		$this->assertSame( 1, substr_count( $html, ' .sgs-accordion__filter{background-color:#FFFAF0;border-style:solid;border-width:0px 0px 2px 0px;border-color:#3A2A22;}' ), 'background and bottom border in one scoped rule' );
		$this->assertStringContainsString( ' .sgs-accordion__filter{padding-top:32px;padding-right:0px;padding-bottom:24px;padding-left:0px;}', $html );
		$this->assertStringContainsString( ' .sgs-accordion__filter{padding-top:16px;padding-bottom:12px;}', $html, 'the mobile tier (only the sides that differ)' );
		$this->assertStringNotContainsString( '100vmax', $html, 'full width is a separate switch' );
		$this->assertDoesNotMatchRegularExpression( '#<div class="sgs-accordion__filter"[^>]*style=#', $html, 'no inline style' );
	}

	/**
	 * With no band the count stays inside the bar; with any band setting (fill, padding or border width) it is its own row
	 * after the bar, outside the band, still before the first item and still found by the script through its data hook.
	 */
	public function test_the_count_sits_inside_the_bar_without_a_band_and_after_it_with_one(): void {
		$root = dirname( __DIR__, 2 );
		$none = $this->render_fixture( $root, 'indus', array( 'filterEnabled' => true ), array( 'category' => 'Trade' ) );
		$this->assertMatchesRegularExpression( '#<p class="sgs-accordion__count" data-template="[^"]*" data-singular="[^"]*">.*?</p></div>#s', $none, 'the count closes the bar' );
		$this->assertStringNotContainsString( 'sgs-accordion__count--below', $none );
		$this->assertStringNotContainsString( 'data-sgs-accordion-count', $none );

		foreach (
			array(
				'fill'    => array( 'filterBandBackground' => '#FFE8C0' ),
				'padding' => array( 'filterBandPadding' => array( 'desktop' => array( 'top' => '8px', 'right' => '0', 'bottom' => '8px', 'left' => '0' ) ) ),
				'border'  => array( 'filterBandBorderWidth' => array( 'top' => '0', 'right' => '0', 'bottom' => '2px', 'left' => '0' ) ),
			) as $label => $band
		) {
			$html = $this->render_fixture( $root, 'indus', array( 'filterEnabled' => true ) + $band, array( 'category' => 'Trade' ) );
			$this->assertMatchesRegularExpression( '#</div><p class="sgs-accordion__count sgs-accordion__count--below" data-sgs-accordion-count hidden data-template#', $html, $label . ': the count follows the bar' );
			$this->assertDoesNotMatchRegularExpression( '#data-sgs-accordion-filter hidden>(?:(?!</div></div>).)*sgs-accordion__count#s', $html, $label . ': the bar holds no count' );
			$this->assertSame( 1, substr_count( $html, 'data-sgs-accordion-live' ), $label . ': one status node' );
			$this->assertLessThan( (int) strpos( $html, '<details' ), (int) strpos( $html, 'sgs-accordion__count--below' ), $label . ': before the first item' );
		}
	}

	public function test_the_band_palette_slug_resolves_like_the_blocks_other_colours(): void {
		$root = dirname( __DIR__, 2 );
		$html = $this->render_fixture( $root, 'indus', array( 'filterEnabled' => true, 'filterBandBackground' => 'surface' ), array( 'category' => 'Trade' ) );
		$this->assertStringContainsString( ' .sgs-accordion__filter{background-color:var(--wp--preset--color--surface', $html );
	}

	public function test_the_band_full_width_switch_paints_the_spread_only_when_on_and_never_with_viewport_units_or_negative_margins(): void {
		$root = dirname( __DIR__, 2 );
		$base = array(
			'filterEnabled'          => true,
			'filterBandBackground'   => '#FFFAF0',
			'filterBandBorderWidth'  => array( 'top' => '0', 'right' => '0', 'bottom' => '2px', 'left' => '0' ),
			'filterBandBorderColour' => '#3A2A22',
		);
		$off  = $this->render_fixture( $root, 'indus', $base, array( 'category' => 'Trade' ) );
		$on   = $this->render_fixture( $root, 'indus', $base + array( 'filterBandFullWidth' => true ), array( 'category' => 'Trade' ) );
		$this->assertStringNotContainsString( '::before', $off );
		$this->assertStringNotContainsString( '100vmax', $off );
		$this->assertSame( 1, substr_count( $on, ' .sgs-accordion__filter::before{' ), 'one spread rule' );
		$this->assertStringContainsString( ' .sgs-accordion__filter{position:relative;isolation:isolate;}', $on );
		$this->assertStringContainsString( 'box-shadow:0 0 0 100vmax #FFFAF0;clip-path:inset(0 -100vmax);', $on, 'the background is a shadow spread, which adds no scroll width' );
		$this->assertStringContainsString( 'border-image:linear-gradient(#3A2A22,#3A2A22) 0 0 1 0/0 0 2px 0/0 100vmax;', $on, 'the bottom line rides border-image-outset' );
		$this->assertStringNotContainsString( '100vw', $on );
		$this->assertDoesNotMatchRegularExpression( '#margin-inline:\s*calc|margin-(left|right):\s*-#', $on );
	}

	public function test_the_band_values_are_sanitised(): void {
		$root = dirname( __DIR__, 2 );
		$html = $this->render_fixture(
			$root,
			'indus',
			array(
				'filterEnabled'          => true,
				'filterBandBackground'   => 'red;}body{display:none',
				'filterBandBorderColour' => 'red;}body{display:none',
				'filterBandBorderWidth'  => array( 'top' => '0', 'right' => '0', 'bottom' => '2px;}x{', 'left' => '0' ),
				'filterBandFullWidth'    => true,
			),
			array( 'category' => 'Trade' )
		);
		$this->assertStringNotContainsString( 'body{display:none', $html );
		$this->assertStringNotContainsString( '2px;}x{', $html );
	}

	public function test_the_chip_and_search_font_families_and_the_search_icon_offset_print_real_properties(): void {
		$root = dirname( __DIR__, 2 );
		$html = $this->render_fixture(
			$root,
			'indus',
			array(
				'filterEnabled'          => true,
				'filterChipFontFamily'   => 'Karla, sans-serif',
				'filterSearchFontFamily' => 'Karla, sans-serif',
				'filterSearchIcon'       => 'search',
				'filterSearchIconSize'   => '20px',
				'filterSearchIconOffset' => '1.25rem',
			),
			array( 'category' => 'Trade' )
		);
		$this->assertStringContainsString( ' .sgs-accordion__chip{font-family:Karla, sans-serif;}', $html );
		$this->assertStringContainsString( ' .sgs-accordion__search-input{font-family:Karla, sans-serif;padding-inline-start:calc(1.25rem + var(--sgs-accordion-search-icon-size,1.25rem) + 0.75rem);}', $html );
		$this->assertStringContainsString( ' .sgs-accordion__search-icon{inset-inline-start:1.25rem;}', $html );
		$no_icon = $this->render_fixture( $root, 'indus', array( 'filterEnabled' => true, 'filterSearchIconOffset' => '1.25rem' ), array( 'category' => 'Trade' ) );
		$this->assertStringNotContainsString( 'padding-inline-start', $no_icon, 'no icon, no padding change' );
	}

	public function test_the_empty_link_label_is_escaped_and_the_message_and_url_go_through_the_core_sanitisers(): void {
		$root = dirname( __DIR__, 2 );
		$html = $this->render_fixture( $root, 'eye-care', array( 'filterEnabled' => true, 'filterEmptyLink' => array( 'url' => 'https://example.test/ask', 'label' => 'Ask <b>us</b>' ) ) );
		$this->assertStringContainsString( 'href="https://example.test/ask">Ask &lt;b&gt;us&lt;/b&gt;</a>', $html );
		// The harness stubs wp_kses_post() and esc_url() as pass-throughs, so the sanitising itself is pinned at the source.
		$source = (string) file_get_contents( $root . '/includes/accordion-filter.php' );
		$this->assertStringContainsString( 'wp_kses_post( $message )', $source );
		$this->assertStringContainsString( "esc_url( \$typed )", $source );
	}

	public function test_the_item_eyebrow_needs_the_filter_the_category_and_its_own_setting(): void {
		$root    = dirname( __DIR__, 2 );
		$item    = array( 'title' => 'Q' );
		$context = array( 'sgs/accordionFilterEnabled' => true );
		$on      = $this->render( $root, 'sgs/accordion-item', $item + array( 'category' => 'Delivery', 'showCategoryEyebrow' => true ), $context, '<p>A</p>' );
		$this->assertStringContainsString( '<span class="sgs-accordion-item__heading"><span class="sgs-accordion-item__eyebrow">Delivery</span>', $on );
		foreach ( array(
			array( array( 'category' => 'Delivery', 'showCategoryEyebrow' => false ), $context ),
			array( array( 'category' => '', 'showCategoryEyebrow' => true ), $context ),
			array( array( 'category' => 'Delivery', 'showCategoryEyebrow' => true ), array( 'sgs/accordionFilterEnabled' => false ) ),
		) as $case ) {
			$off = $this->render( $root, 'sgs/accordion-item', $item + $case[0], $case[1], '<p>A</p>' );
			$this->assertStringNotContainsString( 'sgs-accordion-item__eyebrow', $off );
		}
	}

	public function test_the_accordions_always_switch_prints_the_category_line_with_the_filter_off(): void {
		$root   = dirname( __DIR__, 2 );
		$item   = array( 'title' => 'Q', 'category' => 'Delivery', 'showCategoryEyebrow' => true );
		$always = array( 'sgs/accordionFilterEnabled' => false, 'sgs/accordionCategoryEyebrowAlways' => true );
		$on     = $this->render( $root, 'sgs/accordion-item', $item, $always, '<p>A</p>' );
		$this->assertStringContainsString( '<span class="sgs-accordion-item__heading"><span class="sgs-accordion-item__eyebrow">Delivery</span>', $on );
		// The switch prints no filter: no data-category, which only the filter reads.
		$this->assertStringNotContainsString( 'data-category', $on );
		// The item's own setting and its category are still needed.
		foreach ( array( array( 'showCategoryEyebrow' => false ), array( 'category' => '' ) ) as $case ) {
			$this->assertStringNotContainsString( 'sgs-accordion-item__eyebrow', $this->render( $root, 'sgs/accordion-item', array_merge( $item, $case ), $always, '<p>A</p>' ) );
		}
		// Off (the default) keeps today's output byte for byte: the same scope class and no line.
		$before = $this->render( $root, 'sgs/accordion-item', $item, array( 'sgs/accordionFilterEnabled' => false ), '<p>A</p>' );
		$off    = $this->render( $root, 'sgs/accordion-item', $item, array( 'sgs/accordionFilterEnabled' => false, 'sgs/accordionCategoryEyebrowAlways' => false ), '<p>A</p>' );
		$this->assertSame( $before, $off );
		$this->assertStringNotContainsString( 'sgs-accordion-item__eyebrow', $off );
	}

	public function test_the_category_line_and_item_heading_settings_print_scoped_rules_and_nothing_while_unset(): void {
		$root  = dirname( __DIR__, 2 );
		$base  = $this->render( $root, 'sgs/accordion', array(), array(), '' );
		$unset = $this->render(
			$root,
			'sgs/accordion',
			array(
				'categoryEyebrowAlways' => false,
				'categoryEyebrowColour' => '',
				'categoryEyebrowFontSize' => array(),
				'itemTitleFontFamily'   => '',
			),
			array(),
			''
		);
		$this->assertSame( $base, $unset, 'unset category line and heading settings change nothing, the scope class included' );
		$html = $this->render(
			$root,
			'sgs/accordion',
			array(
				'categoryEyebrowAlways'        => true,
				'categoryEyebrowColour'        => '#8e3444',
				'categoryEyebrowFontSize'      => array( 'desktop' => 12 ),
				'categoryEyebrowFontSizeUnit'  => 'px',
				'categoryEyebrowTextTransform' => 'uppercase',
				'itemTitleFontFamily'          => 'Georgia, serif',
				'itemTitleFontSize'            => array( 'desktop' => 19 ),
				'itemTitleFontSizeUnit'        => 'px',
			),
			array(),
			''
		);
		$this->assertMatchesRegularExpression( '/\.wp-block-sgs-accordion \.sgs-accordion-item__eyebrow\{color:#8e3444;?\}/', $html );
		$this->assertMatchesRegularExpression( '/\.wp-block-sgs-accordion \.sgs-accordion-item__eyebrow\{[^}]*font-size:12px/', $html );
		$this->assertMatchesRegularExpression( '/\.wp-block-sgs-accordion \.sgs-accordion-item__eyebrow\{[^}]*text-transform:uppercase/', $html );
		$this->assertMatchesRegularExpression( '/\.wp-block-sgs-accordion \.sgs-accordion-item__title\{[^}]*font-family:Georgia, serif/', $html );
		$this->assertMatchesRegularExpression( '/\.wp-block-sgs-accordion \.sgs-accordion-item__title\{[^}]*font-size:19px/', $html );
		$this->assertStringNotContainsString( ' style="', $html );
	}
}
