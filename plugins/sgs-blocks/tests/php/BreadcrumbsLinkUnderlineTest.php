<?php
/**
 * sgs/breadcrumbs: linkUnderline reaches the trail's links through sgs_link_underline_css. Off by default, so a trail that
 * sets none renders as before; an explicit choice outranks style.css's plain `.sgs-breadcrumbs__item a` rules.
 *
 * Run with: vendor/bin/phpunit --filter BreadcrumbsLinkUnderlineTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class BreadcrumbsLinkUnderlineTest extends TestCase {

	use BlockHarnessRenderTrait;

	/** The trail's own scope class, doubled the way the helper prints it. */
	private const ROOT = '/(\.sgs-bcr-[0-9a-f]{8})\1 a\{';

	public function test_always_underlines_the_trails_links_in_the_set_colour_thickness_and_gap(): void {
		$out = $this->render_block(
			'sgs/breadcrumbs',
			array(
				'linkUnderline'          => 'always',
				'linkUnderlineThickness' => '2px',
				'linkUnderlineColour'    => '#112233',
				'linkUnderlineOffset'    => '3px',
			)
		);

		$this->assertMatchesRegularExpression( self::ROOT . 'text-decoration-line:underline;text-decoration-thickness:2px;text-decoration-color:#112233;text-underline-offset:3px;\}/', $out['css'] );
	}

	public function test_hover_shows_the_line_on_hover_and_keyboard_focus_only(): void {
		$out = $this->render_block( 'sgs/breadcrumbs', array( 'linkUnderline' => 'hover' ) );

		$this->assertMatchesRegularExpression( self::ROOT . 'text-decoration-line:none;\}/', $out['css'], 'rest: no line' );
		$this->assertMatchesRegularExpression( '/(\.sgs-bcr-[0-9a-f]{8})\1 a:(hover|focus-visible)[^{]*\{text-decoration-line:underline/', $out['css'], 'hover: the line' );
	}

	public function test_none_keeps_the_links_plain_and_a_plain_trail_prints_no_underline_rule(): void {
		$none = $this->render_block( 'sgs/breadcrumbs', array( 'linkUnderline' => 'none' ) );
		$this->assertMatchesRegularExpression( self::ROOT . 'text-decoration:none;\}/', $none['css'] );

		$unset = $this->render_block( 'sgs/breadcrumbs', array() );
		$this->assertStringNotContainsString( 'text-decoration-line', $unset['css'], 'negative control: unset prints nothing' );
		$this->assertStringNotContainsString( 'text-underline-offset', $unset['css'] );
	}

	public function test_the_current_crumb_is_never_underlined_by_the_link_setting(): void {
		$out = $this->render_block( 'sgs/breadcrumbs', array( 'linkUnderline' => 'always' ) );

		$this->assertDoesNotMatchRegularExpression( '/sgs-breadcrumbs__item--current[^{]*\{[^}]*text-decoration-line/', $out['css'] );
	}
}
