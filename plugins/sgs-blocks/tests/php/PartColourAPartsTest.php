<?php
/**
 * Colour settings on parts only the stylesheet painted: a set value prints at the part's own selector (hover following the
 * row or zone the part sits in); an unset one prints no rule.
 *
 * Every case renders the real render.php through the QA harness in a child process.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter PartColourAPartsTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class PartColourAPartsTest extends TestCase {

	use BlockHarnessRenderTrait;

	public static function parts(): array {
		$form = '.sgs-form-d6bb59be ';
		$zone = '.sgs-form-field__file-zone:not(.sgs-form-field__file-zone--native):hover .sgs-form-field__file-button';
		$card  = '.sgs-pricing-table__grid .sgs-pricing-table__plan';
		$plans = array( 'plans' => array( array( 'name' => 'A', 'price' => '1', 'period' => 'monthly', 'ribbonText' => 'R', 'savingsBadgeText' => 'S', 'features' => array( 'f' ) ) ) );
		return array(
			// slug, base attributes, settings, fragments the printed CSS must hold.
			'form column heading' => array(
				'sgs/form',
				array( 'formId' => 'contact' ),
				array( 'gridColHeadingColour' => '#010101', 'gridColHeadingColourHover' => '#020202' ),
				array( '.sgs-form-field__column-heading{color:#010101}', '.sgs-form-field__column-heading:hover{color:#020202}' ),
			),
			'form saved notice'   => array(
				'sgs/form',
				array( 'formId' => 'contact' ),
				array( 'savedNoticeColour' => '#010101', 'savedNoticeColourHover' => '#020202' ),
				array( '.sgs-form__saved-notice{color:#010101}', '.sgs-form__saved-notice:hover{color:#020202}' ),
			),
			'form uploading text' => array(
				'sgs/form',
				array( 'formId' => 'contact' ),
				array( 'fileProgressColour' => '#010101', 'fileProgressColourHover' => '#020202' ),
				array( '.sgs-form-file__progress{color:#010101}', '.sgs-form-file__progress:hover{color:#020202}' ),
			),
			'form choose file'    => array(
				'sgs/form',
				array( 'formId' => 'contact' ),
				array( 'fileButtonColour' => '#010101', 'fileButtonColourHover' => '#020202', 'fileButtonBorderColour' => '#030303', 'fileButtonBorderColourHover' => '#040404' ),
				array( '.sgs-form-field__file-button{color:#010101;}', '.sgs-form-field__file-button{border-color:#030303;}', $zone . '{color:#020202;border-color:#040404;}' ),
			),
			'pricing plan card'   => array(
				'sgs/pricing-table',
				$plans,
				array( 'planCardBackgroundColour' => '#010101', 'planCardBackgroundColourHover' => '#020202', 'planCardBorderColour' => '#030303', 'planCardBorderColourHover' => '#040404' ),
				array( $card . '{background-color:#010101;border-color:#030303;}', $card . ':hover{background-color:#020202;border-color:#040404;}' ),
			),
			'pricing card parts'  => array(
				'sgs/pricing-table',
				$plans,
				array( 'periodColour' => '#010101', 'ribbonTextColourHover' => '#020202', 'savingsBadgeColour' => '#030303', 'savingsBadgeBackgroundColour' => '#040404', 'featureIconColour' => '#050505' ),
				array( $card . ' .sgs-pricing-table__period{color:#010101;}', $card . ':hover .sgs-pricing-table__ribbon{color:#020202;}', $card . ' .sgs-pricing-table__savings-badge{color:#030303;background-color:#040404;}', $card . ' .sgs-pricing-table__feature-icon{color:#050505;}' ),
			),
			'pricing toggle'      => array(
				'sgs/pricing-table',
				$plans,
				array( 'toggleLabelColour' => '#010101', 'toggleLabelColourActive' => '#020202', 'toggleActiveBackgroundColour' => '#030303', 'toggleBorderColour' => '#040404', 'toggleBorderColourHover' => '#050505' ),
				array( '.sgs-pricing-table__toggle-input:not(:checked) + .sgs-pricing-table__toggle-label{color:#010101;}', '.sgs-pricing-table__toggle-input:checked + .sgs-pricing-table__toggle-label{color:#020202;}', '.sgs-pricing-table__toggle-label{background-color:#030303;}', '{border-color:#040404;}', '.sgs-pricing-table__billing-toggle:hover .sgs-pricing-table__toggle-track{border-color:#050505;}' ),
			),
			'post grid paging' => array(
				'sgs/post-grid',
				array( 'pagination' => 'standard' ),
				array( 'pageButtonColour' => '#010101', 'pageButtonBackgroundColourHover' => '#020202', 'pageButtonBorderColour' => '#030303', 'pageButtonColourCurrent' => '#040404', 'loadMoreColour' => '#050505', 'loadMoreBackgroundColourHover' => '#060606' ),
				array( '.sgs-post-grid__page-btn:not([aria-current="page"]){color:#010101;border-color:#030303}', '.sgs-post-grid__page-btn:not([aria-current="page"]):hover{background-color:#020202}', '.sgs-post-grid__page-btn[aria-current="page"]{color:#040404;}', '.sgs-post-grid__load-more{color:#050505}', '.sgs-post-grid__load-more:hover{background-color:#060606}' ),
			),
			'card grid paging' => array(
				'sgs/card-grid',
				array( 'source' => 'cpt-collection' ),
				array( 'pageButtonColour' => '#010101', 'pageButtonBackgroundColourHover' => '#020202', 'pageButtonBorderColour' => '#030303', 'pageButtonColourCurrent' => '#040404' ),
				array( '.sgs-card-grid__page-btn:not([aria-current="page"]){color:#010101;border-color:#030303}', '.sgs-card-grid__page-btn:not([aria-current="page"]):hover{background-color:#020202}', '.sgs-card-grid__page-btn[aria-current="page"]{color:#040404;}' ),
			),
			'gallery lightbox'    => array(
				'sgs/gallery',
				array(
					'mediaItems' => array(
						array(
							'id'      => 1,
							'url'     => 'https://example.test/a.jpg',
							'type'    => 'image',
							'caption' => 'One',
						),
					),
				),
				array(
					'lightboxButtonColour'                => '#010101',
					'lightboxButtonBackgroundColourHover' => '#020202',
					'lightboxCaptionColour'               => '#030303',
					'lightboxCounterColourHover'          => '#040404',
				),
				array( '.sgs-gallery__lightbox-close{color:#010101}', '.sgs-gallery__lightbox-next:hover{background-color:#020202}', '.sgs-gallery__lightbox-caption{color:#030303}', '.sgs-gallery__lightbox-counter:hover{color:#040404}' ),
			),
			'testimonial verified' => array(
				'sgs/testimonial',
				array(
					'variant'  => 'rating-led',
					'verified' => true,
					'quote'    => 'Q',
				),
				array(
					'verifiedColour'      => '#010101',
					'verifiedColourHover' => '#020202',
				),
				array( '.sgs-testimonial__verified{color:#010101;}', ':hover .sgs-testimonial__verified{color:#020202}' ),
			),
			'team member parts'    => array(
				'sgs/team-member',
				array(
					'name'         => 'N',
					'overlayHover' => true,
					'bio'          => 'B',
				),
				array(
					'socialLinkColour'            => '#010101',
					'socialLinkBorderColourHover' => '#020202',
					'overlayBioColour'            => '#030303',
				),
				array( '.sgs-team-member__social-link{color:#010101}', '.sgs-team-member__social-link:hover{border-color:#020202}', '.sgs-team-member__overlay-bio{color:#030303;}' ),
			),
		);
	}

	/** @dataProvider parts */
	public function test_set_values_print_and_unset_values_print_nothing( string $slug, array $base, array $set, array $fragments ): void {
		$unset = $this->render_block( $slug, $base );
		$out   = $this->render_block( $slug, $base + $set );
		foreach ( $set as $value ) {
			if ( is_string( $value ) && str_starts_with( $value, '#' ) ) {
				$this->assertStringNotContainsString( $value, $unset['css'] . $unset['html'] );
			}
		}
		foreach ( $fragments as $fragment ) {
			$this->assertStringNotContainsString( $fragment, $unset['css'] . $unset['html'] );
			$this->assertStringContainsString( $fragment, $out['css'] . $out['html'] );
		}
	}
}
