<?php
/**
 * A visitor request decides whether the starter library is due from the registered pattern names alone (no pattern file
 * runs), and still seeds once when a plugin update or a new look changes them.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\Attributes\PreserveGlobalState;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use PHPUnit\Framework\TestCase;
use SGS\Blocks\Sgs_Starter_Library_Migration as Migration;

#[RunTestsInSeparateProcesses]
#[PreserveGlobalState( false )]
final class StarterLibraryRequestTest extends TestCase {

	protected function setUp(): void {
		require_once __DIR__ . '/support/starter-library-request.php';
		require_once dirname( __DIR__, 2 ) . '/includes/class-sgs-starter-library-seeder.php';
		require_once dirname( __DIR__, 2 ) . '/includes/class-sgs-starter-library-migration.php';
		$registry = \WP_Block_Patterns_Registry::get_instance();
		$registry->register( 'sgs/framework-drawer-default', array( 'sgs_drawer' ) );
		$registry->register( 'sgs/drawer-centred', array( 'sgs_drawer' ) );
		$registry->register( 'sgs/hero', array() );
	}

	public function test_a_site_already_seeded_renders_no_pattern(): void {
		$GLOBALS['sgs_test_options'][ Migration::OPTION_SEEDED_SIGNATURE ] = Migration::signature(
			SGS_BLOCKS_VERSION,
			array(
				array( 'name' => 'sgs/framework-drawer-default', 'postTypes' => array( 'sgs_drawer' ) ),
				array( 'name' => 'sgs/drawer-centred', 'postTypes' => array( 'sgs_drawer' ) ),
			),
			array( 'sgs_drawer' )
		);

		Migration::maybe_run();

		$this->assertSame( 0, $GLOBALS['sgs_test_renders'], 'a visitor request rendered every pattern' );
		$this->assertSame( 0, $GLOBALS['sgs_test_seeded'] );
	}

	public function test_the_first_visitor_request_after_an_update_seeds_once(): void {
		$GLOBALS['sgs_test_options'][ Migration::OPTION_SEEDED_SIGNATURE ] = 'stored by the last version';

		Migration::maybe_run();
		Migration::maybe_run();

		$this->assertSame( 1, $GLOBALS['sgs_test_seeded'] );
		$this->assertSame( 0, $GLOBALS['sgs_test_renders'] );
	}

	public function test_a_look_added_later_seeds_again(): void {
		Migration::maybe_run();
		\WP_Block_Patterns_Registry::get_instance()->register( 'sgs/drawer-new', array( 'sgs_drawer' ) );
		Migration::maybe_run();

		$this->assertSame( 2, $GLOBALS['sgs_test_seeded'] );
	}

	public function test_a_pattern_for_no_library_area_seeds_nothing_again(): void {
		Migration::maybe_run();
		\WP_Block_Patterns_Registry::get_instance()->register( 'sgs/another-hero', array() );
		Migration::maybe_run();

		$this->assertSame( 1, $GLOBALS['sgs_test_seeded'] );
	}
}
