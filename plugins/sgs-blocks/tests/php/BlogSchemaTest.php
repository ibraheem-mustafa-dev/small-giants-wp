<?php
/**
 * Blog structured data (Spec 27 FR-27-E5): BlogPosting and the reviewed WebPage on a post, ProfilePage on an author
 * archive, nothing while an SEO plugin owns schema; and the author's job title field.
 *
 * Run with: vendor/bin/phpunit --filter BlogSchemaTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

namespace {
	if ( ! function_exists( 'sanitize_text_field' ) ) {
		function sanitize_text_field( $value ) { // phpcs:ignore
			return trim( preg_replace( '/[\r\n\t ]+/', ' ', strip_tags( (string) $value ) ) );
		}
	}
}

namespace SGS\Blocks\Tests {

	use PHPUnit\Framework\TestCase;
	use SGS\Blocks\Author_Job_Title;
	use SGS\Blocks\Blog_Schema;

	require_once dirname( __DIR__, 2 ) . '/includes/class-blog-schema.php';
	require_once dirname( __DIR__, 2 ) . '/includes/class-author-job-title.php';

	final class BlogSchemaTest extends TestCase {

		private const HOME = 'https://shop.example.test/';

		/** @return array<string,mixed> */
		private function post( array $override = array() ): array {
			return array_merge(
				array(
					'url'         => 'https://shop.example.test/blog/whats-in-a-cookie/',
					'title'       => 'What is in a cookie?',
					'description' => 'Oats, flaxseed and brewer\'s yeast, and what each one does.',
					'published'   => '2026-11-18T09:00:00+00:00',
					'modified'    => '2026-12-01T09:00:00+00:00',
					'images'      => array( 'https://shop.example.test/wp-content/uploads/cookie.jpg' ),
					'section'     => 'Ingredients',
					'author'      => array(
						'name'      => 'Sam',
						'url'       => 'https://shop.example.test/blog/author/sam/',
						'job_title' => 'Founder and baker',
					),
					'reviewer'    => array( 'name' => '', 'role' => '', 'date' => '' ),
				),
				$override
			);
		}

		/** @return array<string,mixed>|null */
		private function graph( array $ctx ): ?array {
			return Blog_Schema::graph( $ctx + array( 'seo_owns' => false, 'home' => self::HOME, 'language' => 'en-GB', 'org' => array( 'name' => 'Example Bakery', 'logo' => 'https://shop.example.test/logo.png' ) ) );
		}

		public function test_a_post_prints_one_blog_posting_with_the_spec_fields(): void {
			$graph = $this->graph( array( 'kind' => 'post', 'post' => $this->post() ) );

			$this->assertSame( 'https://schema.org', $graph['@context'] );
			$this->assertCount( 2, $graph['@graph'], 'No reviewer: the BlogPosting and the Organization, no WebPage node.' );
			$article = $graph['@graph'][0];
			$this->assertSame( 'BlogPosting', $article['@type'] );
			$this->assertSame( 'https://shop.example.test/blog/whats-in-a-cookie/#article', $article['@id'] );
			$this->assertSame( 'What is in a cookie?', $article['headline'] );
			$this->assertSame( '2026-11-18T09:00:00+00:00', $article['datePublished'] );
			$this->assertSame( '2026-12-01T09:00:00+00:00', $article['dateModified'] );
			$this->assertSame( array( 'https://shop.example.test/wp-content/uploads/cookie.jpg' ), $article['image'] );
			$this->assertSame( 'Ingredients', $article['articleSection'] );
			$this->assertSame( 'en-GB', $article['inLanguage'] );
			$this->assertSame( array( '@id' => 'https://shop.example.test/#organization' ), $article['publisher'] );
			$this->assertSame( array( '@id' => 'https://shop.example.test/blog/whats-in-a-cookie/' ), $article['mainEntityOfPage'] );
			$this->assertSame(
				array(
					'@type'    => 'Person',
					'@id'      => 'https://shop.example.test/blog/author/sam/#person',
					'name'     => 'Sam',
					'url'      => 'https://shop.example.test/blog/author/sam/',
					'jobTitle' => 'Founder and baker',
					'worksFor' => array( '@id' => 'https://shop.example.test/#organization' ),
				),
				$article['author']
			);
		}

		public function test_an_empty_value_prints_no_property(): void {
			$graph   = $this->graph( array( 'kind' => 'post', 'post' => $this->post( array( 'images' => array(), 'section' => '', 'description' => '' ) ) ) );
			$article = $graph['@graph'][0];

			$this->assertArrayNotHasKey( 'image', $article );
			$this->assertArrayNotHasKey( 'articleSection', $article );
			$this->assertArrayNotHasKey( 'description', $article );
		}

		public function test_a_reviewed_post_adds_the_webpage_with_reviewer_and_date(): void {
			$post  = $this->post( array( 'reviewer' => array( 'name' => 'Alex Doe', 'role' => 'IBCLC lactation consultant', 'date' => '2026-12-01' ) ) );
			$graph = $this->graph( array( 'kind' => 'post', 'post' => $post ) );

			$this->assertCount( 3, $graph['@graph'] );
			$page = $graph['@graph'][1];
			$this->assertSame( 'WebPage', $page['@type'] );
			$this->assertSame( 'https://shop.example.test/blog/whats-in-a-cookie/', $page['@id'] );
			$this->assertSame( array( '@type' => 'Person', 'name' => 'Alex Doe', 'jobTitle' => 'IBCLC lactation consultant' ), $page['reviewedBy'] );
			$this->assertSame( '2026-12-01', $page['lastReviewed'] );
		}

		public function test_a_review_without_a_name_or_a_real_date_is_never_claimed(): void {
			foreach ( array(
				array( 'name' => 'Alex Doe', 'role' => 'Midwife', 'date' => '' ),
				array( 'name' => '', 'role' => 'Midwife', 'date' => '2026-12-01' ),
				array( 'name' => 'Alex Doe', 'role' => 'Midwife', 'date' => '2026-02-30' ),
			) as $reviewer ) {
				$graph = $this->graph( array( 'kind' => 'post', 'post' => $this->post( array( 'reviewer' => $reviewer ) ) ) );
				$this->assertCount( 2, $graph['@graph'], (string) json_encode( $reviewer ) );
			}
		}

		public function test_an_author_archive_prints_a_profile_page_whose_person_matches_the_posts(): void {
			$author = array(
				'name'        => 'Sam',
				'url'         => 'https://shop.example.test/blog/author/sam/',
				'job_title'   => 'Founder and baker',
				'description' => 'Sam bakes every cookie to order.',
			);
			$graph  = $this->graph( array( 'kind' => 'author', 'author' => $author ) );

			$this->assertCount( 2, $graph['@graph'] );
			$page = $graph['@graph'][0];
			$this->assertSame( 'ProfilePage', $page['@type'] );
			$this->assertSame( 'https://shop.example.test/blog/author/sam/', $page['url'] );
			$this->assertSame( 'Person', $page['mainEntity']['@type'] );
			$this->assertSame( 'Sam bakes every cookie to order.', $page['mainEntity']['description'] );
			$this->assertSame( array( '@id' => 'https://shop.example.test/#organization' ), $page['mainEntity']['worksFor'] );

			$post_person = $this->graph( array( 'kind' => 'post', 'post' => $this->post() ) )['@graph'][0]['author'];
			$this->assertSame( $post_person['@id'], $page['mainEntity']['@id'], 'The post author and the profile are one Person.' );
		}

		public function test_the_organization_every_reference_names_is_printed_in_the_same_graph(): void {
			foreach ( array( 'post' => array( 'post' => $this->post() ), 'author' => array( 'author' => $this->post()['author'] ) ) as $kind => $data ) {
				$nodes = $this->graph( array( 'kind' => $kind ) + $data )['@graph'];
				$this->assertSame(
					array(
						'@type' => 'Organization',
						'@id'   => 'https://shop.example.test/#organization',
						'name'  => 'Example Bakery',
						'url'   => 'https://shop.example.test/',
						'logo'  => 'https://shop.example.test/logo.png',
					),
					end( $nodes ),
					$kind
				);
			}
		}

		public function test_a_site_with_no_name_prints_no_organization_and_no_reference_to_one(): void {
			$graph   = Blog_Schema::graph( array( 'seo_owns' => false, 'home' => self::HOME, 'language' => 'en-GB', 'org' => array( 'name' => ' ', 'logo' => '' ), 'kind' => 'post', 'post' => $this->post() ) );
			$article = $graph['@graph'][0];
			$this->assertCount( 1, $graph['@graph'] );
			$this->assertArrayNotHasKey( 'publisher', $article );
			$this->assertArrayNotHasKey( 'worksFor', $article['author'] );
		}

		public function test_nothing_prints_while_an_seo_plugin_owns_schema(): void {
			$this->assertNull( Blog_Schema::graph( array( 'seo_owns' => true, 'kind' => 'post', 'post' => $this->post(), 'home' => self::HOME, 'language' => 'en-GB' ) ) );
		}

		public function test_nothing_prints_on_any_other_page(): void {
			$this->assertNull( $this->graph( array( 'kind' => null ) ) );
			$this->assertNull( $this->graph( array( 'kind' => 'post' ) ), 'A post kind with no post data prints nothing.' );
		}

		public function test_the_review_date_keeps_only_real_calendar_dates(): void {
			$this->assertSame( '2026-12-01', Blog_Schema::sanitize_date( ' 2026-12-01 ' ) );
			$this->assertSame( '', Blog_Schema::sanitize_date( '2026-02-30' ) );
			$this->assertSame( '', Blog_Schema::sanitize_date( '01/12/2026' ) );
			$this->assertSame( '', Blog_Schema::sanitize_date( array( '2026-12-01' ) ) );
		}

		public function test_the_job_title_is_plain_text_of_at_most_100_characters(): void {
			$this->assertSame( 'Founder and baker', Author_Job_Title::clean( ' <b>Founder</b> and baker ' ) );
			$this->assertSame( 100, mb_strlen( Author_Job_Title::clean( str_repeat( 'é', 140 ) ) ) );
			$this->assertSame( '', Author_Job_Title::clean( array( 'x' ) ) );
		}
	}

}
