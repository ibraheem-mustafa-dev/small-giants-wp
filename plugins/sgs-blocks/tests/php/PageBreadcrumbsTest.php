<?php
/**
 * SGS > Breadcrumbs (SGS\Blocks\Page_Breadcrumbs): where the site's trail shows, whose choices win, and that a section
 * without a trail prints what it always did.
 *
 * Run with: vendor/bin/phpunit --filter PageBreadcrumbsTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class PageBreadcrumbsTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const AUTO  = array( 'mode' => 'automatic' );
	private const TRAIL = '<trail ';

	protected function tearDown(): void {
		putenv( 'SGS_QA_OPTIONS' );
		putenv( 'SGS_QA_TITLES' );
		putenv( 'SGS_QA_TEMPLATE_PARTS' );
	}

	/**
	 * Render a page (fixtures/page-breadcrumbs-child.php).
	 *
	 * @param array<string,mixed> $case The case.
	 * @return array<string,mixed>
	 */
	private function page( array $case ): array {
		$pipes = array();
		$proc  = proc_open( array( PHP_BINARY, __DIR__ . '/fixtures/page-breadcrumbs-child.php' ), array( array( 'pipe', 'r' ), array( 'pipe', 'w' ), array( 'pipe', 'w' ) ), $pipes );
		fwrite( $pipes[0], json_encode( $case, JSON_THROW_ON_ERROR ) );
		fclose( $pipes[0] );
		$out = (string) stream_get_contents( $pipes[1] );
		$err = (string) stream_get_contents( $pipes[2] );
		proc_close( $proc );
		$decoded = json_decode( $out, true );
		$this->assertIsArray( $decoded, $out . $err );
		return $decoded;
	}

	/**
	 * A page of these blocks in automatic mode.
	 *
	 * @param array<int,array<string,mixed>> $content Blocks.
	 * @param array<string,mixed>            $case    More of the case.
	 * @return string Its markup.
	 */
	private function html( array $content, array $case = array() ): string {
		return $this->page( $case + array( 'option' => self::AUTO, 'content' => $content ) )['html'];
	}

	/**
	 * A block of a case.
	 *
	 * @param string                         $name  Block name.
	 * @param array<int,array<string,mixed>> $inner Child blocks.
	 * @param array<string,mixed>            $attrs Attributes.
	 * @return array<string,mixed>
	 */
	private static function b( string $name, array $inner = array(), array $attrs = array() ): array {
		return array( 'n' => $name, 'a' => $attrs, 'b' => $inner );
	}

	public function test_a_site_that_never_saved_the_setting_adds_no_trail(): void {
		$page = $this->page( array( 'content' => array( self::b( 'sgs/hero' ) ) ) );
		$this->assertSame( 'placed', $page['site']['mode'] );
		$this->assertStringNotContainsString( self::TRAIL, $page['html'] );
	}

	public function test_a_setting_saved_with_only_its_mode_keeps_the_default_pages_and_none_stays_none(): void {
		$this->assertContains( 'page', $this->page( array( 'option' => self::AUTO ) )['site']['types'] );
		$this->assertSame( array(), $this->page( array( 'option' => array( 'mode' => 'automatic', 'types' => array( '' ) ) ) )['site']['types'] );
	}

	public function test_automatic_puts_one_trail_inside_the_first_section(): void {
		$html = $this->html( array( self::b( 'sgs/hero', array( self::b( 'sgs/heading' ) ) ), self::b( 'sgs/container' ) ) );
		$this->assertStringContainsString( '<hero><trail ', $html );
		$this->assertSame( 1, substr_count( $html, self::TRAIL ) );
		$this->assertStringContainsString( '"currentColour":"currentColor"', $html, 'a colour the look leaves unset is the section text colour' );
	}

	public function test_the_first_section_is_found_inside_a_full_width_stack_only(): void {
		$stack = self::b( 'sgs/container', array( self::b( 'sgs/hero' ) ), array( 'contentWidth' => 'full' ) );
		$this->assertStringContainsString( '<hero><trail ', $this->html( array( $stack ) ) );
		$row = self::b( 'sgs/container', array( self::b( 'sgs/container' ) ), array( 'contentWidth' => 'full', 'layout' => 'grid' ) );
		$this->assertStringContainsString( '<container><trail ', $this->html( array( $row ) ), 'negative control: a grid is itself the section' );
		$this->assertStringNotContainsString( '<container><container><trail ', $this->html( array( $row ) ) );
	}

	public function test_a_first_block_that_is_no_section_gets_the_trail_above_it(): void {
		$html = $this->html( array( self::b( 'core/paragraph' ), self::b( 'sgs/hero' ) ) );
		$this->assertMatchesRegularExpression( '#<div class="sgs-page-trail sgs-page-trail--above"><trail [^>]*></div><paragraph>#', $html );
		$this->assertSame( 1, substr_count( $html, self::TRAIL ) );
	}

	public function test_what_is_written_on_the_first_block_lands_on_the_block_not_the_trail(): void {
		// The listener runs at PHP_INT_MAX on `render_block`, after every priority the plugin or theme can give one.
		$html = $this->html( array( self::b( 'core/paragraph' ) ), array( 'stamp' => true ) );
		$this->assertStringContainsString( '<div class="sgs-page-trail sgs-page-trail--above"><trail ', $html );
		$this->assertStringContainsString( '</div><paragraph stamped>', $html );
	}

	/**
	 * The trail joins on `render_block_<name>` at PHP_INT_MAX. Only a listener on that kind of hook at the same priority
	 * could run after it, so none may be added. The two named here are added as their files load, before any page
	 * renders, so they run first.
	 */
	public function test_no_listener_can_be_added_after_the_trail(): void {
		$loaded_first = array( 'includes/forms/field-name-scope.php', 'includes/section-anchored-layers.php' );
		$root         = dirname( __DIR__, 4 );
		$late         = array();
		$seen         = 0;
		foreach ( array( 'plugins/sgs-blocks/includes', 'plugins/sgs-blocks/src', 'plugins/sgs-blocks/sgs-blocks.php', 'theme/sgs-theme' ) as $top ) {
			$files = is_file( "$root/$top" ) ? array( new SplFileInfo( "$root/$top" ) ) : new RecursiveIteratorIterator( new RecursiveDirectoryIterator( "$root/$top", FilesystemIterator::SKIP_DOTS ) );
			foreach ( $files as $file ) {
				if ( 'php' !== $file->getExtension() || false !== strpos( $file->getPathname(), 'node_modules' ) ) {
					continue;
				}
				$code = php_strip_whitespace( $file->getPathname() );
				preg_match_all( '/add_filter\s*\(\s*([\'"])render_block_(?!data\b|context\b)[^;]*;/', $code, $calls );
				foreach ( $calls[0] as $call ) {
					++$seen;
					$rel = str_replace( '\\', '/', substr( $file->getPathname(), strlen( $root ) + 1 ) );
					if ( false === strpos( $call, 'PHP_INT_MAX' ) || false !== strpos( $call, "'above_block'" ) ) {
						continue;
					}
					if ( ! in_array( str_replace( 'plugins/sgs-blocks/', '', $rel ), $loaded_first, true ) ) {
						$late[] = $rel;
					}
				}
			}
		}
		$this->assertGreaterThan( 10, $seen, 'the scan reads the listeners' );
		$this->assertSame( array(), $late );
	}

	public function test_a_section_some_visitors_never_see_is_passed_over_with_its_children(): void {
		$hidden = self::b( 'sgs/container', array( self::b( 'sgs/hero' ) ), array( 'sgsHideOnMobile' => true ) );
		$html   = $this->html( array( $hidden, self::b( 'sgs/container', array( self::b( 'sgs/text' ) ) ) ) );
		$this->assertStringContainsString( '</container><container><trail ', $html );
		$this->assertSame( 1, substr_count( $html, self::TRAIL ) );
	}

	public function test_blocks_outside_main_never_take_the_trail(): void {
		$template = array(
			self::b( 'sgs/container', array( self::b( 'sgs/hero' ) ) ),
			self::b( 'core/group', array( self::b( 'core/post-content' ) ), array( 'tagName' => 'main' ) ),
		);
		$html = $this->html( array( self::b( 'sgs/hero' ) ), array( 'template' => $template ) );
		$this->assertStringStartsWith( '<container><hero></hero></container><group>', $html );
		$this->assertSame( 1, substr_count( $html, self::TRAIL ) );
	}

	/** @return array<string,array{0:array<string,mixed>}> */
	public static function pages_without_the_automatic_trail(): array {
		return array(
			'front page'            => array( array( 'view' => 'front' ) ),
			'not found'             => array( array( 'view' => '404' ) ),
			'admin'                 => array( array( 'view' => 'admin' ) ),
			'feed'                  => array( array( 'view' => 'feed' ) ),
			'kind not chosen'       => array( array( 'option' => array( 'mode' => 'automatic', 'types' => array( 'post' ) ) ) ),
			'kind unknown'          => array( array( 'postType' => 'client_type' ) ),
			'page hides it'         => array( array( 'meta' => array( 'hide' => true ) ) ),
			'off everywhere'        => array( array( 'option' => array( 'mode' => 'off' ) ) ),
			'trail in the template' => array( array( 'template' => array( self::b( 'core/group', array( self::b( 'sgs/breadcrumbs' ), self::b( 'core/post-content' ) ), array( 'tagName' => 'main' ) ) ) ) ),
			'trail in a part'       => array(
				array(
					'template' => array( self::b( 'core/group', array( self::b( 'core/template-part', array(), array( 'slug' => 'toolbar' ) ), self::b( 'core/post-content' ) ), array( 'tagName' => 'main' ) ) ),
					'parts'    => array( 'toolbar' => '<!-- wp:woocommerce/breadcrumbs /-->' ),
				),
			),
		);
	}

	/**
	 * @dataProvider pages_without_the_automatic_trail
	 * @param array<string,mixed> $case The case.
	 */
	public function test_no_automatic_trail( array $case ): void {
		$this->assertStringNotContainsString( self::TRAIL, $this->html( array( self::b( 'sgs/hero' ) ), $case ) );
	}

	public function test_a_trail_placed_in_the_content_is_the_only_one_and_takes_the_look_when_bare(): void {
		$parts = array( 'parts' => array( 'breadcrumbs' => '<!-- wp:sgs/breadcrumbs {"separator":">","currentCrumbLabel":"X"} /-->' ) );
		$bare  = $this->html( array( self::b( 'sgs/hero', array( self::b( 'sgs/breadcrumbs' ) ) ) ), $parts );
		$this->assertStringNotContainsString( self::TRAIL, $bare );
		$this->assertStringContainsString( '<breadcrumbs>{"separator":">"}', $bare, 'one page\'s name is no part of the look' );
		$own = $this->html( array( self::b( 'sgs/hero', array( self::b( 'sgs/breadcrumbs', array(), array( 'separator' => '-' ) ) ) ) ), $parts );
		$this->assertStringContainsString( '<breadcrumbs>{"separator":"-"}', $own, 'negative control: its own settings stay' );
	}

	public function test_another_plugins_trail_goes_where_trails_are_hidden(): void {
		$content = array( self::b( 'woocommerce/breadcrumbs' ), self::b( 'sgs/hero' ) );
		$this->assertStringNotContainsString( '<breadcrumbs>', $this->html( $content, array( 'option' => array( 'mode' => 'off' ) ) ) );
		$this->assertStringContainsString( '<breadcrumbs>', $this->html( $content, array( 'option' => array( 'mode' => 'placed' ) ) ), 'negative control' );
	}

	public function test_the_page_names_its_section_and_itself_and_layers_go(): void {
		$attrs = array( 'middleCrumbLabel' => 'Shop', 'separator' => '/' );
		$named = $this->page( array( 'settle' => $attrs, 'meta' => array( 'sectionLabel' => 'About', 'sectionUrl' => 'javascript:alert(1)', 'label' => 'Careers', 'colour' => 'surface' ) ) )['settled'];
		$this->assertSame( array( 'About', '', 'Careers', 'surface' ), array( $named['middleCrumbLabel'], $named['middleCrumbUrl'], $named['currentCrumbLabel'], $named['linkColour'] ) );
		$cut = $this->page( array( 'settle' => $attrs, 'option' => array( 'hideLayers' => array( 'home', 'bogus' ) ), 'meta' => array( 'hideLayers' => array( 'section', 'current' ) ) ) )['settled'];
		$this->assertSame( array( false, '', true, false ), array( $cut['showHome'], $cut['middleCrumbLabel'], $cut['hideParentCrumbs'], $cut['showCurrentCrumb'] ) );
		$this->assertNull( $this->page( array( 'settle' => $attrs, 'option' => array( 'mode' => 'off' ) ) )['settled'] );
		$this->assertSame( $attrs, $this->page( array( 'settle' => $attrs ) )['settled'], 'negative control: nothing chosen, nothing changed' );
		$this->assertSame( $attrs, $this->page( array( 'settle' => $attrs, 'view' => 'admin', 'option' => array( 'mode' => 'off' ) ) )['settled'], 'the editor shows the block as set' );
	}

	public function test_the_block_leaves_out_the_layers_a_site_hides(): void {
		putenv( 'SGS_QA_TITLES=' . json_encode( array( 51 => 'Careers' ) ) );
		$files = array( 'post-file' => array( 'ID' => 51, 'post_type' => 'page', 'post_title' => 'Careers' ), 'queried-file' => array( 'id' => 51, 'post_type' => 'page' ), 'wp-fidelity' => true );
		$attrs = array( 'middleCrumbLabel' => 'About' );
		$all   = $this->render_block( 'sgs/breadcrumbs', $attrs, array(), array(), '', false, $files )['html'];
		putenv( 'SGS_QA_OPTIONS=' . json_encode( array( 'sgs_breadcrumbs' => array( 'hideLayers' => array( 'section' ) ) ) ) );
		$cut = $this->render_block( 'sgs/breadcrumbs', $attrs, array(), array(), '', false, $files )['html'];
		$this->assertStringContainsString( 'About', $all );
		$this->assertStringNotContainsString( 'About', $cut );
		$this->assertStringContainsString( 'aria-current="page">Careers<', $cut );
	}

	/** The markup and CSS of a section with and without the page's trail. @param array<string,mixed> $attrs Attributes. @return array{0:array<string,string>,1:array<string,string>} */
	private function with_and_without( string $slug, array $attrs ): array {
		$plain = array( 'render-children' => true );
		return array(
			$this->render_block( $slug, $attrs, array(), array(), '<p>Hi</p>', true, $plain + array( 'page-trail' => true ) ),
			$this->render_block( $slug, $attrs, array(), array(), '<p>Hi</p>', true, $plain ),
		);
	}

	public function test_a_split_hero_moves_its_columns_below_the_trail(): void {
		list( $with, $without ) = $this->with_and_without( 'sgs/hero', array( 'variant' => 'split', 'gridTemplateColumns' => array( 'desktop' => '2fr 1fr' ), 'gap' => array( 'desktop' => '72px' ) ) );
		$this->assertMatchesRegularExpression( '#<div class="sgs-page-trail">.*<nav .*</nav></div><div class="sgs-hero__columns">#s', $with['html'] );
		$this->assertMatchesRegularExpression( '#\.sgs-hero-[0-9a-f]+>\.sgs-hero__columns\{grid-template-columns:2fr 1fr\}#', $with['css'] );
		$this->assertMatchesRegularExpression( '#\.sgs-hero-[0-9a-f]+>\.sgs-hero__columns\{gap:72px\}#', $with['css'] );
		$this->assertDoesNotMatchRegularExpression( '#\.sgs-hero-[0-9a-f]+\{[^}]*gap:72px#', $with['css'], 'the gap must not part the trail from the columns' );
		$this->assertStringNotContainsString( 'sgs-hero__columns', $without['html'] . $without['css'] );
		$this->assertMatchesRegularExpression( '#\.sgs-hero-[0-9a-f]+\{grid-template-columns:2fr 1fr\}#', $without['css'] );
	}

	public function test_a_container_prints_the_trail_before_its_band_and_lays_out_the_band(): void {
		list( $with, $without ) = $this->with_and_without( 'sgs/container', array( 'layout' => 'grid', 'gridTemplateColumns' => array( 'desktop' => '1fr 1fr' ) ) );
		$this->assertMatchesRegularExpression( '#<div class="sgs-container__inner sgs-page-trail">.*</nav></div><div class="sgs-container__inner[^"]*">#s', $with['html'] );
		$this->assertStringContainsString( 'sgs-has-page-trail', $with['html'] );
		$this->assertStringNotContainsString( 'sgs-page-trail', $without['html'] . $without['css'] );
		$this->assertStringNotContainsString( 'sgs-has-page-trail', $without['html'] );
	}
}
