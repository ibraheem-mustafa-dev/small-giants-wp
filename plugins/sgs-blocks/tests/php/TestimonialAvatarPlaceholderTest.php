<?php
/**
 * R220: sgs/testimonial's `avatarPlaceholder` draws an empty round badge where the reviewer photo goes when the card has no photo.
 * - Off (the default): the card prints exactly what it printed before (no avatar part, no placeholder rule).
 * - On, no photo: a decorative (aria-hidden) `.sgs-testimonial__avatar-placeholder` inside `.sgs-testimonial__avatar`, its size
 *   and fill scoped, its shape and border the photo's own settings, and no inline style.
 * - On, with a photo: the photo prints as before and no placeholder.
 *
 * Run: php vendor/bin/phpunit --filter TestimonialAvatarPlaceholderTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class TestimonialAvatarPlaceholderTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const BASE = array(
		'quote'        => 'Lovely service.',
		'reviewerName' => 'Ann',
	);

	/**
	 * A card's scope class is a hash of its attributes, so two cards with different settings differ there: compare without it.
	 *
	 * @param string $html Rendered card.
	 * @return string
	 */
	private function without_scope( string $html ): string {
		return (string) preg_replace( '/sgs-testimonial-[0-9a-f]{8}/', 'sgs-testimonial-uid', $html );
	}

	public function test_off_by_default_prints_no_avatar_part_and_no_placeholder_rule(): void {
		$out = $this->render_block( 'sgs/testimonial', self::BASE );
		$this->assertStringNotContainsString( 'sgs-testimonial__avatar', $out['html'], 'the placeholder is opt-in: a card with no photo prints no avatar part' );
		$this->assertStringNotContainsString( 'avatar-placeholder', $out['css'] );
		// The size, fill and outline settings alone never draw a circle: only the switch does.
		$set = $this->render_block(
			'sgs/testimonial',
			self::BASE + array(
				'avatarPlaceholderSize'   => array( 'desktop' => '58px' ),
				'avatarPlaceholderColour' => '#FFFFFF',
				'avatarBorderWidth'       => array( 'desktop' => '2px' ),
			)
		);
		$this->assertSame( $this->without_scope( $out['html'] ), $this->without_scope( $set['html'] ), 'settings without the switch print the same card' );
	}

	public function test_on_without_a_photo_prints_an_aria_hidden_round_badge_in_the_footer(): void {
		$out = $this->render_block( 'sgs/testimonial', self::BASE + array( 'avatarPlaceholder' => true ) );
		$this->assertMatchesRegularExpression( '/<footer class="sgs-testimonial__footer"><div class="sgs-testimonial__avatar" aria-hidden="true"><span class="sgs-testimonial__avatar-placeholder [^"]+"><\/span><\/div>/', $out['html'], 'the badge leads the footer, before the name: ' . $out['html'] );
		$this->assertStringNotContainsString( 'style="', $out['html'], 'no inline style (Spec 32)' );
		$this->assertStringNotContainsString( '<img', $out['html'] );
	}

	public function test_size_fill_and_border_come_from_settings(): void {
		$out = $this->render_block(
			'sgs/testimonial',
			self::BASE + array(
				'avatarPlaceholder'       => true,
				'avatarPlaceholderSize'   => array( 'desktop' => '58px' ),
				'avatarPlaceholderColour' => '#FFFFFF',
				'avatarBorderWidth'       => array( 'desktop' => '2px' ),
				'avatarBorderColour'      => '#FFFFFF',
				'avatarShape'             => array( 'desktop' => 'circle' ),
			)
		);
		$this->assertMatchesRegularExpression( '/\.sgs-testimonial__avatar-placeholder\{[^}]*width:58px/', $out['css'], 'size prints width' );
		$this->assertMatchesRegularExpression( '/\.sgs-testimonial__avatar-placeholder\{[^}]*height:58px/', $out['css'], 'size prints height' );
		$this->assertMatchesRegularExpression( '/\.sgs-testimonial__avatar-placeholder\{[^}]*background-color:#FFFFFF/i', $out['css'], 'the fill prints' );
		$this->assertMatchesRegularExpression( '/border-width:\s*2px|border:\s*2px/', $out['css'], 'the photo\'s border width prints on the badge: ' . $out['css'] );
		$this->assertMatchesRegularExpression( '/border-radius:\s*50%/', $out['css'], 'the photo\'s circle shape prints on the badge' );
	}

	public function test_a_photo_prints_as_before_and_no_placeholder(): void {
		$photo = array(
			'desktop' => array(
				'kind'   => 'image',
				'id'     => 0,
				'url'    => 'https://example.test/ann.jpg',
				'width'  => 96,
				'height' => 96,
			),
		);
		$on    = $this->render_block(
			'sgs/testimonial',
			self::BASE + array(
				'avatarSource'      => $photo,
				'avatarPlaceholder' => true,
			)
		);
		$off   = $this->render_block( 'sgs/testimonial', self::BASE + array( 'avatarSource' => $photo ) );
		$this->assertStringContainsString( '<img', $off['html'], 'control: the photo prints' );
		$this->assertStringNotContainsString( 'avatar-placeholder', $on['html'] . $on['css'], 'a card with a photo draws no placeholder' );
		$this->assertSame( $this->without_scope( $off['html'] ), $this->without_scope( $on['html'] ), 'the switch changes nothing on a card with a photo' );
	}
}
