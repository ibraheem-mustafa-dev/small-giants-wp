<?php
/**
 * sgs/counter: the figure's type is one group (size per device with a unit or a CSS length, weight, style, family, line height, letter
 * spacing, case and decoration), printed on `.sgs-counter__number` through the shared sgs_typography_css_rule. The block has no native
 * size or line height; a counter saved with one prints it through the group once `wp sgs counter-number-type-migrate` has moved it.
 * Every attribute is empty by default, so a counter that sets none prints nothing for its number.
 *
 * Run with: vendor/bin/phpunit --filter CounterNumberTypographyTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';
require_once dirname( __DIR__, 2 ) . '/includes/class-sgs-counter-number-type-folder.php';

final class CounterNumberTypographyTest extends TestCase {

	use BlockHarnessRenderTrait;

	/** The figure's rules carry the counter's own scope class. */
	private const NUMBER = '\.sgs-cnt-[0-9a-f]{8} \.sgs-counter__number';

	private function number_rules( string $css ): string {
		preg_match_all( '/' . self::NUMBER . '\{[^}]*\}/', $css, $m );
		return implode( '', $m[0] );
	}

	public function test_the_indus_figure_prints_its_size_weight_line_height_and_letter_spacing_on_the_number(): void {
		$out = $this->render_block(
			'sgs/counter',
			array(
				'number'              => 1962,
				'numberFontSize'      => array( 'desktop' => 'clamp(38px, 4.6vw, 62px)' ),
				'numberFontWeight'    => '800',
				'numberLineHeight'    => array( 'desktop' => 1 ),
				'numberLetterSpacing' => array( 'desktop' => -0.015 ),
			),
			array(),
			array(),
			'',
			true
		);
		$rules = $this->number_rules( $out['css'] );

		$this->assertStringContainsString( 'font-size:clamp(38px, 4.6vw, 62px)', $rules );
		$this->assertStringContainsString( 'font-weight:800', $rules );
		$this->assertStringContainsString( 'line-height:1', $rules );
		$this->assertStringContainsString( 'letter-spacing:-0.015em', $rules );
		$this->assertStringNotContainsString( 'sgs-counter__label{', $rules );
	}

	public function test_a_per_device_size_prints_inside_its_media_query(): void {
		$out = $this->render_block(
			'sgs/counter',
			array(
				'numberFontSize'     => array( 'desktop' => 62, 'tablet' => 48, 'mobile' => 38 ),
				'numberFontSizeUnit' => 'px',
			),
			array(),
			array(),
			'',
			true
		);

		$this->assertMatchesRegularExpression( '/' . self::NUMBER . '\{[^}]*font-size:62px/', $out['css'] );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^{}]*' . self::NUMBER . '\{[^}]*font-size:48px/', $out['css'], 'tablet' );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^{}]*' . self::NUMBER . '\{[^}]*font-size:38px/', $out['css'], 'mobile' );
	}

	public function test_the_block_has_no_native_size_or_line_height_so_a_saved_one_prints_nothing(): void {
		$out = $this->render_block(
			'sgs/counter',
			array(
				'style' => array( 'typography' => array( 'fontSize' => '20px', 'lineHeight' => '2' ) ),
			),
			array(),
			array(),
			'',
			true
		);
		$rules = $this->number_rules( $out['css'] );
		$this->assertStringNotContainsString( 'font-size', $rules, 'a native size is read nowhere: wp sgs counter-number-type-migrate moves it onto the group' );
		$this->assertStringNotContainsString( 'line-height', $rules );
	}

	public function test_the_figure_style_case_and_decoration_print_through_the_helper(): void {
		$out   = $this->render_block(
			'sgs/counter',
			array(
				'numberFontStyle'      => 'italic',
				'numberTextTransform'  => 'uppercase',
				'numberTextDecoration' => 'underline',
			),
			array(),
			array(),
			'',
			true
		);
		$rules = $this->number_rules( $out['css'] );
		$this->assertStringContainsString( 'font-style:italic', $rules );
		$this->assertStringContainsString( 'text-transform:uppercase', $rules );
		$this->assertStringContainsString( 'text-decoration:underline', $rules );

		$label = $this->render_block( 'sgs/counter', array( 'labelTextTransform' => 'lowercase' ), array(), array(), '', true );
		$this->assertStringNotContainsString( 'text-transform', $this->number_rules( $label['css'] ), 'negative control: the label case never reaches the figure' );
	}

	public function test_an_unset_style_case_and_decoration_print_nothing(): void {
		$out   = $this->render_block( 'sgs/counter', array( 'number' => 5, 'numberFontWeight' => '700' ), array(), array(), '', true );
		$rules = $this->number_rules( $out['css'] );
		$this->assertStringContainsString( 'font-weight:700', $rules, 'the rule exists' );
		$this->assertStringNotContainsString( 'font-style', $rules, 'negative control: nothing set, nothing printed' );
		$this->assertStringNotContainsString( 'text-transform', $rules );
		$this->assertStringNotContainsString( 'text-decoration', $rules );
	}

	public function test_the_block_declares_one_set_of_number_type_settings(): void {
		$block = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/counter/block.json' ), true, 512, JSON_THROW_ON_ERROR );
		$this->assertArrayNotHasKey( 'fontSize', $block['supports']['typography'], 'no native size control' );
		$this->assertArrayNotHasKey( 'lineHeight', $block['supports']['typography'], 'no native line height control' );
		$this->assertArrayNotHasKey( 'typography', $block['selectors'], 'nothing paints through selectors.typography any more' );
		foreach ( array( 'numberFontStyle', 'numberTextTransform', 'numberTextDecoration' ) as $key ) {
			$this->assertArrayHasKey( $key, $block['attributes'], "$key is declared" );
		}
		$this->assertSame( $block['attributes']['labelTextTransform']['enum'], $block['attributes']['numberTextTransform']['enum'], 'declared like the label' );
		$this->assertSame( $block['attributes']['labelTextDecoration']['enum'], $block['attributes']['numberTextDecoration']['enum'], 'declared like the label' );
	}

	public function test_the_editor_offers_one_type_panel_with_a_number_and_a_label_target(): void {
		$edit = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/counter/edit.js' );
		$this->assertSame( 1, substr_count( $edit, '<TypographyControls' ), 'one Text Styling panel holds every type control' );
		$this->assertSame( 1, preg_match( "/key: 'number',(.*?)\\},\\s*\\{\\s*key: 'label'/s", $edit, $m ), 'the Number target comes first, then the Label target' );
		foreach ( array( 'showFontFamily', 'showDecoration', 'showTransform', 'showLetterSpacing', 'showLineHeight' ) as $flag ) {
			$this->assertStringContainsString( $flag . ': true', $m[1], "the Number target turns on $flag" );
		}
		$this->assertStringNotContainsString( 'showStyle: false', $m[1], 'the Number target offers the font style' );
		$this->assertStringNotContainsString( 'fontSize', (string) preg_replace( '/fontSizePresets|numberFontSize|labelFontSize/', '', $edit ), 'no native font size control is wired in the editor' );
	}

	public function test_a_migrated_counter_prints_the_css_the_native_size_and_line_height_printed(): void {
		// Golden: what render.php printed on .sgs-counter__number for the saved native values before they moved (captured from the
		// render at f4f839d95, the commit before the native supports were removed). The preset case prints the theme's custom
		// property, which core's style engine writes for a `var:preset|font-size|large` reference.
		$cases = array(
			'Indus clamp'   => array( array( 'fontSize' => 'clamp(38px, 4.6vw, 62px)', 'lineHeight' => '1' ), 'font-size:clamp(38px, 4.6vw, 62px);line-height:1;' ),
			'px and number' => array( array( 'fontSize' => '62px', 'lineHeight' => 1.1 ), 'font-size:62px;line-height:1.1;' ),
			'rem and px'    => array( array( 'fontSize' => '1.5rem', 'lineHeight' => '22px' ), 'font-size:1.5rem;line-height:22px;' ),
			'preset and em' => array( array( 'fontSize' => 'var:preset|font-size|large', 'lineHeight' => '1.2em' ), 'font-size:var(--wp--preset--font-size--large);line-height:1.2em;' ),
		);
		foreach ( $cases as $name => list( $native, $old ) ) {
			$saved    = array( 'number' => 1962, 'label' => 'Since', 'style' => array( 'typography' => $native ) );
			$folded   = \SGS\Blocks\Sgs_Counter_Number_Type_Folder::fold( 'sgs/counter', $saved );
			$this->assertNotNull( $folded, $name );
			$out      = $this->render_block( 'sgs/counter', $folded['attrs'], array(), array(), '', true );
			$printed  = '';
			if ( preg_match( '/' . self::NUMBER . '\{([^}]*)\}/', $out['css'], $m ) ) {
				$printed = $m[1];
			}
			$this->assertSame( rtrim( $old, ';' ), rtrim( $printed, ';' ), $name . ': the migrated counter prints what the native values printed' );

			// MUST FAIL on the unmigrated content: with the native supports gone, the same saved values print nothing.
			$stale = $this->render_block( 'sgs/counter', $saved, array(), array(), '', true );
			$this->assertStringNotContainsString( 'font-size', $this->number_rules( $stale['css'] ), $name . ': unmigrated content prints no size (the migration is what keeps it)' );
		}
	}

	public function test_a_counter_that_sets_no_number_typography_prints_none(): void {
		$out = $this->render_block( 'sgs/counter', array( 'number' => 1962, 'label' => 'Since' ), array(), array(), '', true );

		$rules = $this->number_rules( $out['css'] );
		$this->assertStringNotContainsString( 'font-size', $rules, 'negative control: nothing set, nothing printed' );
		$this->assertStringNotContainsString( 'font-weight', $rules );
		$this->assertStringNotContainsString( 'letter-spacing', $rules );
		$this->assertStringNotContainsString( 'line-height', $rules );
		$this->assertStringNotContainsString( 'font-family', $rules );
	}

	public function test_the_label_keeps_its_own_group(): void {
		$out = $this->render_block(
			'sgs/counter',
			array(
				'label'           => 'Since',
				'labelFontSize'   => array( 'desktop' => 14.5 ),
				'labelFontWeight' => '500',
			),
			array(),
			array(),
			'',
			true
		);

		$this->assertMatchesRegularExpression( '/\.sgs-cnt-[0-9a-f]{8} \.sgs-counter__label\{[^}]*font-size:14.5px/', $out['css'] );
		$this->assertStringNotContainsString( 'font-weight:500', $this->number_rules( $out['css'] ), 'the label weight never reaches the figure' );
	}
}
