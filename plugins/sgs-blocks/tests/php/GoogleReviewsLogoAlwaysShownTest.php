<?php
/**
 * Tests: sgs/google-reviews meets the Google Places API attribution policy.
 *
 * The Google wordmark (16-19px high) prints on every render of every variant, whatever the aggregate
 * settings; each review shows its author's avatar, name and profile link and links to Google Maps; the
 * place links to Google Maps. A cache that lacks a link field renders no broken anchor and logs once.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class GoogleReviewsLogoAlwaysShownTest extends TestCase {

	private const BLOCK = __DIR__ . '/../../src/blocks/google-reviews';

	/** @var string What error_log() received during the last render_full() call. */
	private string $error_log = '';

	/**
	 * Render the real block in a child process.
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 * @param string               $mode  live | error | empty | unrated | nolinks: what the Google fetch returns.
	 * @return string The block's rendered HTML.
	 */
	private function render( array $attrs, string $mode = 'live' ): string {
		return $this->render_full( $attrs, $mode )['html'];
	}

	/**
	 * Render the real block and return both the markup and the generated CSS.
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 * @param string               $mode  What the Google fetch returns.
	 * @return array{html: string, css: string}
	 */
	private function render_full( array $attrs, string $mode = 'live' ): array {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$prepend = __DIR__ . '/stubs/google-reviews-render-prepend.php';
		$attrs  += array( 'placeId' => 'ChIJtestplace' );
		$file    = tempnam( sys_get_temp_dir(), 'sgsga' );
		$logfile = tempnam( sys_get_temp_dir(), 'sgsgl' );
		file_put_contents( $file, json_encode( $attrs, JSON_THROW_ON_ERROR ) );

		putenv( 'SGS_GR_TEST_MODE=' . $mode );
		putenv( 'SGS_GR_TEST_SETTINGS_PLACE=' );
		try {
			$cmd = escapeshellarg( PHP_BINARY )
				. ' -d auto_prepend_file=' . escapeshellarg( $prepend )
				. ' -d log_errors=1 -d error_log=' . escapeshellarg( $logfile )
				. ' ' . escapeshellarg( $harness )
				. ' --slug sgs/google-reviews --attrs-file ' . escapeshellarg( $file ) . ' 2>&1';
			$out = (string) sgs_shell_exec( $cmd );
		} finally {
			putenv( 'SGS_GR_TEST_MODE' );
			putenv( 'SGS_GR_TEST_SETTINGS_PLACE' );
			unlink( $file );
			$this->error_log = (string) file_get_contents( $logfile );
			unlink( $logfile );
		}

		$decoded = json_decode( $out, true );
		$this->assertIsArray( $decoded, 'the harness must print one JSON object, got: ' . substr( $out, 0, 400 ) );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php must not fatal: ' . ( $decoded['error'] ?? $out ) );
		return array(
			'html' => (string) $decoded['html'],
			'css'  => (string) ( $decoded['css'] ?? '' ),
		);
	}

	/** @return array<string, array{0: array<string, mixed>}> */
	public static function variants(): array {
		$base = array(
			'dataSource' => 'inline',
			'reviews'    => array( array( 'author' => 'A', 'text' => 'Body.', 'rating' => 5 ) ),
		);
		return array(
			'default header'       => array( $base ),
			'retired false'        => array( $base + array( 'showGoogleLogo' => false ) ),
		);
	}

	/**
	 * @dataProvider variants
	 * @param array<string, mixed> $attrs Block attributes.
	 */
	public function test_logo_always_rendered( array $attrs ): void {
		$html = $this->render( $attrs );
		$this->assertMatchesRegularExpression( '#<img[^>]*src="[^"]*assets/google-wordmark-(?:colour|light)\.svg"[^>]*alt="Google"#', $html );
		// Negative control: the "Maps" logo is gone everywhere, and the old "G" never stands in for the attribution.
		$this->assertStringNotContainsString( 'google-maps-logo', $html );
		$this->assertDoesNotMatchRegularExpression( '#<img[^>]*src="[^"]*assets/google-logo\.svg"[^>]*alt="Google"#', $html );
	}

	public function test_block_json_has_no_logo_toggle(): void {
		$json = json_decode( (string) file_get_contents( self::BLOCK . '/block.json' ), true );
		$this->assertArrayNotHasKey( 'showGoogleLogo', $json['attributes'] );
	}

	/** @return array<string, array{0: string}> Every variant in block.json. */
	public static function every_variant(): array {
		$json = json_decode( (string) file_get_contents( self::BLOCK . '/block.json' ), true );
		$out  = array();
		foreach ( $json['attributes']['variant']['enum'] as $variant ) {
			$out[ $variant ] = array( $variant );
		}
		return $out;
	}

	/**
	 * Attribution renders once for every variant, with the aggregate switched off and the data inline.
	 *
	 * @dataProvider every_variant
	 */
	public function test_attribution_renders_for_every_variant_without_aggregate( string $variant ): void {
		$html = $this->render(
			array(
				'dataSource'    => 'inline',
				'variant'       => $variant,
				'showAggregate' => false,
				'reviews'       => array( array( 'author' => 'A', 'text' => 'Body.' ) ),
			)
		);
		$this->assertSame( 1, substr_count( $html, 'class="sgs-google-reviews__attribution' ), "one attribution element for {$variant}" );
		$this->assertMatchesRegularExpression( '#sgs-google-reviews__attribution.*?google-wordmark-#s', $html );
	}

	/** @dataProvider every_variant */
	public function test_attribution_renders_once_with_the_aggregate_on( string $variant ): void {
		$html = $this->render( array( 'variant' => $variant ), 'live' );
		$this->assertSame( 1, substr_count( $html, 'class="sgs-google-reviews__attribution' ), "one attribution element for {$variant}" );
	}

	public function test_attribution_survives_a_rating_less_block(): void {
		$html = $this->render( array( 'variant' => 'grid' ), 'unrated' );
		$this->assertSame( 1, substr_count( $html, 'class="sgs-google-reviews__attribution' ) );
	}

	public function test_logo_height_is_fixed_inside_the_policy_range(): void {
		$json = json_decode( (string) file_get_contents( self::BLOCK . '/block.json' ), true );
		$this->assertArrayNotHasKey( 'logoSize', $json['attributes'] );
		$this->assertArrayNotHasKey( 'logoOpacity', $json['attributes'] );
		$this->assertArrayNotHasKey( 'google-logo', $json['supports']['sgs']['elements'] );

		// Stored values from the removed settings must paint nothing.
		$out = $this->render_full(
			array(
				'variant'     => 'grid',
				'logoSize'    => array( 'desktop' => '60px' ),
				'logoOpacity' => 0.3,
			),
			'live'
		);
		$this->assertStringNotContainsString( '60px', $out['css'] );
		$this->assertStringNotContainsString( 'opacity:0.3', $out['css'] );

		preg_match_all( '#<img[^>]*google-wordmark-[^>]*>#', $out['html'], $imgs );
		$this->assertNotEmpty( $imgs[0] );
		foreach ( $imgs[0] as $img ) {
			$this->assertSame( 1, preg_match( '#\sheight="(\d+)"#', $img, $m ), 'every wordmark declares its height' );
			$this->assertGreaterThanOrEqual( 16, (int) $m[1] );
			$this->assertLessThanOrEqual( 19, (int) $m[1] );
		}

		// The stylesheet sizes the logo to the same fixed height, with the policy's clear space.
		$css = (string) file_get_contents( self::BLOCK . '/style.css' );
		$this->assertMatchesRegularExpression( '#__google-logo[^{]*\{[^}]*height:\s*18px#', $css );
		preg_match_all( '#__google-logo[^{]*\{[^}]*\bheight:\s*(\d+)px#', $css, $heights );
		foreach ( $heights[1] as $h ) {
			$this->assertGreaterThanOrEqual( 16, (int) $h );
			$this->assertLessThanOrEqual( 19, (int) $h );
		}
		$this->assertMatchesRegularExpression( '#__attribution[^{]*\{[^}]*padding:\s*10px 10px 5px 10px#', $css, 'clear space: 10px sides and top, 5px bottom' );
	}

	public function test_avatar_has_no_toggle_and_always_renders(): void {
		$json = json_decode( (string) file_get_contents( self::BLOCK . '/block.json' ), true );
		$this->assertArrayNotHasKey( 'showAvatar', $json['attributes'] );
		$this->assertStringNotContainsString( 'showAvatar', (string) file_get_contents( self::BLOCK . '/render.php' ) );

		$html = $this->render( array( 'showAvatar' => false, 'variant' => 'grid' ), 'live' );
		// Reviewer Two has a photo, Reviewer One falls back to the initial.
		$this->assertSame( 2, substr_count( $html, 'class="sgs-google-reviews__avatar"' ) );
		$this->assertStringContainsString( 'lh3.googleusercontent.com/a/two', $html );
		$this->assertMatchesRegularExpression( '#sgs-google-reviews__avatar-initials">\s*L\s*<#', $html );
	}

	public function test_author_links_to_profile_in_a_new_tab(): void {
		$html = $this->render( array( 'variant' => 'grid' ), 'live' );
		$this->assertMatchesRegularExpression(
			'#<a href="https://www\.google\.com/maps/contrib/1"[^>]*class="sgs-google-reviews__author"[^>]*target="_blank"[^>]*rel="noopener noreferrer"[^>]*>Live Reviewer One<span class="sgs-sr-only">[^<]*opens in a new tab[^<]*</span></a>#',
			$html
		);
	}

	public function test_each_review_and_the_place_link_to_google_maps(): void {
		$html = $this->render( array( 'variant' => 'grid' ), 'live' );
		$this->assertSame( 2, preg_match_all( '#<a href="https://www\.google\.com/maps/reviews/data=\d"[^>]*class="sgs-google-reviews__maps-link"[^>]*rel="noopener noreferrer"#', $html ) );
		$this->assertMatchesRegularExpression( '#<a href="https://maps\.google\.com/\?cid=111"[^>]*class="sgs-google-reviews__maps-link sgs-google-reviews__maps-link--place"[^>]*rel="noopener noreferrer"[^>]*>View on Google Maps#', $html );
		$this->assertSame( 3, substr_count( $html, 'View on Google Maps' ), 'one place link and one per review' );
		$this->assertStringContainsString( 'opens in a new tab', $html );
	}

	/** Live (synced) data carries the policy's text form, the "View on Google Maps" place link; inline data has no place to link to. */
	public function test_the_place_text_link_prints_for_synced_data_only(): void {
		$synced = $this->render( array( 'variant' => 'grid' ), 'live' );
		$this->assertSame( 1, substr_count( $synced, 'sgs-google-reviews__maps-link--place' ) );
		$this->assertMatchesRegularExpression( '#sgs-google-reviews__attribution.*?sgs-google-reviews__maps-link--place[^>]*>View on Google Maps#s', $synced );

		$inline = $this->render(
			array(
				'dataSource' => 'inline',
				'variant'    => 'grid',
				'reviews'    => array( array( 'author' => 'A', 'text' => 'Body.' ) ),
			)
		);
		$this->assertStringNotContainsString( 'sgs-google-reviews__maps-link', $inline );
		$this->assertStringNotContainsString( 'View on Google Maps', $inline );
		$this->assertStringContainsString( 'google-wordmark-', $inline, 'the wordmark still prints for inline data' );
	}

	public function test_a_cache_without_the_link_fields_renders_no_broken_anchor_and_logs_once(): void {
		$html = $this->render( array( 'variant' => 'grid' ), 'nolinks' );
		$this->assertStringNotContainsString( 'View on Google Maps', $html );
		$this->assertDoesNotMatchRegularExpression( '#<a[^>]*href=""#', $html );
		$this->assertDoesNotMatchRegularExpression( '#<a[^>]*class="sgs-google-reviews__author"#', $html );
		$this->assertStringContainsString( 'Old Cache Reviewer', $html );
		$this->assertMatchesRegularExpression( '#sgs-google-reviews__attribution.*?google-wordmark-#s', $html );
		$this->assertSame( 1, substr_count( $this->error_log, 'sgs/google-reviews' ), 'logged once per request, got: ' . $this->error_log );
	}

	public function test_complete_data_logs_nothing(): void {
		$this->render( array( 'variant' => 'grid' ), 'live' );
		$this->assertSame( '', trim( $this->error_log ) );
	}

	public function test_inline_reviews_log_nothing_and_have_no_google_links(): void {
		$html = $this->render(
			array(
				'dataSource' => 'inline',
				'reviews'    => array( array( 'author' => 'A', 'text' => 'Body.' ) ),
			)
		);
		$this->assertSame( '', trim( $this->error_log ) );
		$this->assertStringNotContainsString( 'View on Google Maps', $html );
	}

	/** Place Details (New) is a GET with googleMapsUri in the mask, and a cache written under the old mask is never served. */
	public function test_the_places_fetch_is_a_get_with_the_new_mask_and_a_mask_versioned_cache(): void {
		$src = (string) file_get_contents( __DIR__ . '/../../includes/google-reviews-settings.php' );
		$this->assertStringContainsString( 'wp_remote_get(', $src );
		$this->assertStringNotContainsString( 'wp_remote_post(', $src );
		$this->assertMatchesRegularExpression( "#const FIELD_MASK = '[^']*googleMapsUri[^']*';#", $src );
		$this->assertStringContainsString( "'X-Goog-FieldMask'  => self::FIELD_MASK", $src );
		$this->assertMatchesRegularExpression( '#\$cache_key = self::CACHE_KEY_PREFIX \. md5\( [^;]*FIELD_MASK#', $src );
	}

	/**
	 * The wordmark is a fixed 53x18 box that cannot shrink: at 375px a shrinking flex row squeezed it to 3px high
	 * (found on the live page), so the rule must pin width, height and flex.
	 */
	public function test_the_google_wordmark_is_a_fixed_box_that_no_flex_row_can_squeeze(): void {
		$css = (string) file_get_contents( __DIR__ . '/../../src/blocks/google-reviews/style.css' );
		$this->assertSame( 1, preg_match( '#\.sgs-google-reviews__google-logo \{([^}]*)\}#', $css, $m ) );
		$this->assertMatchesRegularExpression( '#flex:\s*none#', $m[1] );
		$this->assertMatchesRegularExpression( '#width:\s*53px#', $m[1] );
		$this->assertMatchesRegularExpression( '#height:\s*18px#', $m[1] );
		$this->assertMatchesRegularExpression( '#min-height:\s*18px#', $m[1] );
		$this->assertSame( 1, preg_match( '#\.sgs-google-reviews__attribution \{([^}]*)\}#', $css, $a ) );
		$this->assertMatchesRegularExpression( '#flex:\s*none#', $a[1] );
	}

	/**
	 * The block's defaults are Google's own colours, not the site theme's presets: a theme that defines `accent`,
	 * `text` or `primary` must not recolour the stars, text, borders or buttons of a Google review.
	 */
	public function test_default_colours_are_googles_not_the_themes(): void {
		$css = (string) file_get_contents( __DIR__ . '/../../src/blocks/google-reviews/style.css' );
		$this->assertSame( 1, preg_match( '~
\.sgs-google-reviews \{\s*--sgs-gr-star: #fbbc04;([^}]*)\}~i', $css, $m ) );
		$this->assertStringContainsString( '--sgs-gr-ink: #202124;', $m[1] );
		$this->assertStringContainsString( '--sgs-gr-blue: #1a73e8;', $m[1] );
		$this->assertStringContainsString( '--sgs-gr-line: #dadce0;', $m[1] );
		preg_match_all( '#--wp--preset--color--([a-z-]+)#', $css, $presets );
		$this->assertEqualsCanonicalizing(
			array( 'primary', 'success' ),
			array_values( array_unique( $presets[1] ) ),
			'Only the opt-in primary and success star variants may read the theme palette.'
		);
		$this->assertMatchesRegularExpression( '#\.sgs-google-reviews__star--full \{[^}]*fill: var\( --sgs-gr-star \)#', $css );
		// Buttons are Google's white and blue on any ground: "Write a review" fills white, not transparent.
		$this->assertSame( 1, preg_match( '#:where\( \.sgs-google-reviews__write-review \) \{([^}]*)\}#', $css, $w ) );
		$this->assertStringContainsString( 'background-color: var( --sgs-gr-surface );', $w[1] );
		$this->assertStringContainsString( 'color: var( --sgs-gr-blue );', $w[1] );
		// Resting state: See all is white text on Google blue; Write a review is blue text on white (overridden above the shared pill rule).
		$this->assertSame( 1, preg_match( '#:where\( \.sgs-google-reviews__write-review, \.sgs-google-reviews__see-all \) \{([^}]*)\}#', $css, $pill ) );
		$this->assertStringContainsString( 'background-color: var( --sgs-gr-blue );', $pill[1] );
		$this->assertStringContainsString( 'color: var( --sgs-gr-on-blue );', $pill[1] );
		// The pills' text colours sit at two classes so the theme's global link colour (zero specificity, later in the page) cannot override them.
		$this->assertMatchesRegularExpression( '#\n\.sgs-google-reviews \.sgs-google-reviews__see-all \{\s*color: var\( --sgs-gr-on-blue \);#', $css );
		$this->assertMatchesRegularExpression( '#\n\.sgs-google-reviews \.sgs-google-reviews__write-review \{\s*color: var\( --sgs-gr-blue \);#', $css );
		$this->assertMatchesRegularExpression( '#\n\.sgs-google-reviews \.sgs-google-reviews__review-link \{\s*color: var\( --sgs-gr-blue \);#', $css );
		// With no colour set, the stylesheet carries Google's hover defaults (render.php emits nothing then).
		// The focus member carries the focus system's rest exclusion (`:where(:not(.sgs-focus-rests, …))`).
		$this->assertSame( 1, preg_match( '#:where\( \.sgs-google-reviews__arrow:hover, \.sgs-google-reviews__arrow:focus-visible(?::where\(:not\([^)]*\)\))? \) \{([^}]*)\}#', $css, $h ) );
		$this->assertStringContainsString( 'border-color: var( --sgs-gr-blue );', $h[1] );
		$this->assertStringNotContainsString( 'background-color', $h[1] );
		$this->assertSame( 1, preg_match( '#:where\( \.sgs-google-reviews__write-review:hover, \.sgs-google-reviews__write-review:focus-visible(?::where\(:not\([^)]*\)\))? \) \{([^}]*)\}#', $css, $wh ) );
		$this->assertStringContainsString( 'border-color: var( --sgs-gr-blue );', $wh[1] );
		$this->assertSame( 1, preg_match( '#:where\( \.sgs-google-reviews__see-all:hover, \.sgs-google-reviews__see-all:focus-visible(?::where\(:not\([^)]*\)\))? \) \{([^}]*)\}#', $css, $sh ) );
		$this->assertStringContainsString( 'var( --sgs-gr-blue-dark )', $sh[1] );
		// Sizes follow Google's UI (40px pills and arrows), not the project's 44px target; the keyboard ring is the focus system's, not a Google-blue one.
		$this->assertMatchesRegularExpression( '#min-height: 40px;\s*padding: 0 22px#', $css );
		$this->assertStringContainsString( 'var( --sgs-slider-nav-arrow-size, 40px )', $css );
		$this->assertDoesNotMatchRegularExpression( '#:focus-visible[^{]*\{[^}]*outline#', $css );
		// The pressed state stays in the stylesheet.
		$this->assertSame( 1, preg_match( '#:where\( \.sgs-google-reviews__arrow:active \) \{([^}]*)\}#', $css, $act ) );
		$this->assertStringContainsString( 'var( --sgs-gr-blue-tint-strong )', $act[1] );
	}

	/** Pulls the declarations of every emitted rule whose selector ends in the given text. */
	private function rule_decls( string $css, string $selector_tail ): string {
		preg_match_all( '#([^{}]*' . preg_quote( $selector_tail, '#' ) . ')\{([^}]*)\}#', $css, $m );
		return implode( '', $m[2] );
	}

	/**
	 * A draft carries resting colours and no hover colours. The block supplies Google's hover colours through the
	 * same emitter an author's value uses, so they paint on the `::after` layer above that resting fill.
	 */
	public function test_hover_colours_default_to_googles_even_with_resting_colours_from_a_draft(): void {
		$r = $this->render_full(
			array(
				'dataSource'                => 'inline',
				'variant'                   => 'slider',
				'reviews'                   => array( array( 'author' => 'A', 'text' => 'Fine', 'rating' => 5 ) ),
				'seeAllUrl'                 => 'https://example.test/all',
				'reviewRequestUrl'          => 'https://example.test/write',
				'arrowColourBackground'     => '#fff',
				'arrowColourBorder'         => '#DADCE0',
				'arrowColourText'           => '#1A73E8',
				'writeReviewColourBackground' => '#fff',
				'seeAllColourBackground'    => '#1A73E8',
			)
		);
		$css = $r['css'];
		// Outlined buttons: the border turns blue and nothing else changes (no fill, no text colour).
		$arrow_hover = $this->rule_decls( $css, '.sgs-google-reviews__arrow:hover::after' ) . $this->rule_decls( $css, '.sgs-google-reviews__arrow:hover' );
		$this->assertStringContainsString( 'border-color:var(--sgs-gr-blue)', $arrow_hover );
		$this->assertStringNotContainsString( 'blue-tint', $arrow_hover );
		$write_hover = $this->rule_decls( $css, '.sgs-google-reviews__write-review:hover::after' ) . $this->rule_decls( $css, '.sgs-google-reviews__write-review:hover' );
		$this->assertStringContainsString( 'border-color:var(--sgs-gr-blue)', $write_hover );
		$this->assertStringNotContainsString( 'blue-tint', $write_hover );
		$this->assertStringNotContainsString( 'color:var(--sgs-gr-blue-dark)', $write_hover );
		$this->assertStringContainsString( 'var(--sgs-gr-blue-dark)', $this->rule_decls( $css, '.sgs-google-reviews__see-all:hover::after' ) );
	}

	/** A hover colour set in the inspector replaces the default for that property only. */
	public function test_an_author_hover_colour_replaces_the_default(): void {
		$r = $this->render_full(
			array(
				'dataSource'              => 'inline',
				'variant'                 => 'slider',
				'reviews'                 => array( array( 'author' => 'A', 'text' => 'Fine', 'rating' => 5 ) ),
				'arrowColourBackground'   => '#fff',
				'arrowColourBackgroundHover' => '#ffeecc',
			)
		);
		$hover = $this->rule_decls( $r['css'], '.sgs-google-reviews__arrow:hover::after' );
		$this->assertStringContainsString( '#ffeecc', $hover );
		// The border default still applies: the author set only the background hover.
		$this->assertStringContainsString( 'border-color:var(--sgs-gr-blue)', $this->rule_decls( $r['css'], '.sgs-google-reviews__arrow:hover' ) );
	}

	/**
	 * The star colour default is empty: a theme `accent` preset must not reach the breakdown bars or the active dot
	 * through `--sgs-gr-star-colour` (it did, painting them taupe on a site whose accent is taupe).
	 */
	public function test_the_default_star_colour_writes_no_theme_accent(): void {
		$attrs = array(
			'dataSource' => 'inline',
			'variant'    => 'slider',
			'reviews'    => array( array( 'author' => 'A', 'text' => 'Fine', 'rating' => 5 ) ),
		);
		$default = $this->render_full( $attrs );
		$this->assertStringNotContainsString( '--sgs-gr-star-colour', $default['html'] . $default['css'] );
		$this->assertStringNotContainsString( 'preset--color--accent', $default['html'] . $default['css'] );
		$block = json_decode( (string) file_get_contents( __DIR__ . '/../../src/blocks/google-reviews/block.json' ), true );
		$this->assertSame( '', $block['attributes']['starColour']['default'] );
		// A colour the author picks is still written.
		$set = $this->render_full( $attrs + array( 'starColour' => '#FBBC04' ) );
		$this->assertStringContainsString( '--sgs-gr-star-colour:#FBBC04', $set['html'] . $set['css'] );
	}
}
