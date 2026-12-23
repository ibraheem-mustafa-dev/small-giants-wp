<?php
/**
 * A harness render answered by the warm PHP process (scripts/qa/lib/php-service/) is the render the command line gives.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

/**
 * Old way against new, on the things a render can read: its arguments, its files, its environment and its warnings.
 */
final class PhpRenderServiceTest extends TestCase {

	/**
	 * The harness command for a block, with `2>&1`.
	 *
	 * @param string $slug  Block slug.
	 * @param string $extra More arguments.
	 */
	private static function command( string $slug, string $extra = '' ): string {
		return escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php' )
			. ' --slug ' . $slug . $extra . ' 2>&1';
	}

	/**
	 * Both ways give the same bytes (line endings aside: a Windows pipe writes its own).
	 *
	 * @param string $command Command line.
	 */
	private function assert_same_both_ways( string $command ): string {
		$old = str_replace( "\r\n", "\n", (string) shell_exec( $command ) ); // raw on purpose
		$new = str_replace( "\r\n", "\n", (string) sgs_shell_exec( $command ) );
		$this->assertSame( $old, $new );
		return $new;
	}

	public function test_the_warm_process_is_reachable(): void {
		$this->assertGreaterThan( 0, sgs_php_service_port() );
		$reply = sgs_php_render( dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php', array( '--slug', 'sgs/button' ) );
		$this->assertNotNull( $reply );
		$this->assertStringContainsString( '{"ok":true', $reply['out'] );
	}

	public function test_a_render_with_an_attribute_file_is_the_same_twice_over(): void {
		$file = (string) tempnam( sys_get_temp_dir(), 'sgsps' );
		file_put_contents( $file, '{"label":"First & \"second\" 100%","url":"#a"}' );
		$command = self::command( 'sgs/button', ' --attrs-file ' . escapeshellarg( $file ) );
		$first   = $this->assert_same_both_ways( $command );
		// The same file, rewritten: nothing of the last request is remembered.
		file_put_contents( $file, '{"label":"Changed","url":"#b"}' );
		$this->assertNotSame( $first, $this->assert_same_both_ways( $command ) );
		unlink( $file );
	}

	public function test_warnings_come_ahead_of_the_result_as_on_the_command_line(): void {
		$out = $this->assert_same_both_ways( self::command( 'sgs/nav-drawer' ) );
		$this->assertStringContainsString( 'PHP Warning:', $out );
		$this->assertStringContainsString( '{"ok":true', $out );
	}

	public function test_an_environment_variable_reaches_the_render_and_leaves_with_it(): void {
		$command = self::command( 'sgs/cart', ' --wc-attributes' );
		putenv( 'SGS_QA_IS_HOME=1' );
		$this->assert_same_both_ways( $command );
		putenv( 'SGS_QA_IS_HOME' );
		$this->assert_same_both_ways( $command );
	}

	public function test_a_source_file_changed_between_two_renders_is_read_again_at_once(): void {
		$script = sys_get_temp_dir() . '/sgs-recompile-' . uniqid() . '.php';
		file_put_contents( $script, '<?php echo "old";' );
		touch( $script, time() - 60 ); // Old enough for its compiled copy to be kept.
		$this->assertSame( 'old', sgs_php_render( $script, array() )['out'] );
		$this->assertSame( 'old', sgs_php_render( $script, array() )['out'] );
		file_put_contents( $script, '<?php echo "new";' );
		$this->assertSame( 'new', sgs_php_render( $script, array() )['out'] );
		unlink( $script );
	}

	public function test_many_renders_side_by_side_match_one_at_a_time(): void {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$jobs    = array();
		foreach ( array( 'sgs/button', 'sgs/heading', 'sgs/quote', 'sgs/hero', 'sgs/container', 'sgs/audio' ) as $slug ) {
			$jobs[ $slug ] = array(
				'script' => $harness,
				'args'   => array( '--slug', $slug ),
			);
		}
		$many = array();
		$ran  = sgs_php_render_many(
			$jobs,
			static function ( $key, array $reply ) use ( &$many ): void {
				$many[ $key ] = $reply['out'];
			},
			3
		);
		$this->assertCount( 6, $ran );
		foreach ( $jobs as $slug => $job ) {
			$this->assertSame( sgs_php_render( $harness, $job['args'] )['out'], $many[ $slug ], $slug );
		}
	}

	public function test_a_command_that_is_not_a_plain_render_runs_as_written(): void {
		$this->assertNull( sgs_command_words( 'php a.php | more' ) );
		$this->assertNull( sgs_command_words( 'php a.php > out.txt' ) );
		$command = escapeshellarg( PHP_BINARY ) . ' -r ' . escapeshellarg( 'echo getmypid() > 0 ? 7 : 0;' );
		$this->assertSame( '7', trim( (string) sgs_shell_exec( $command ) ) );
	}

	public function test_a_server_reads_the_render_block_registrars_once_and_a_new_memo_reads_them_again(): void {
		require_once dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-block-registrars.php';
		$dir = sys_get_temp_dir() . '/sgs-registrars-' . uniqid();
		mkdir( $dir . '/includes', 0777, true );
		file_put_contents( $dir . '/includes/one.php', "<?php add_filter( 'render_block', 'f' );" );
		file_put_contents( $dir . '/includes/other.php', "<?php add_filter( 'the_content', 'f' );" );
		$was = getenv( 'SGS_QA_SCAN_MEMO' );
		putenv( 'SGS_QA_SCAN_MEMO=' . $dir . '/a.scan' );
		$this->assertSame( array( 'includes/one.php' ), sgs_qa_render_block_registrars( $dir ) );
		file_put_contents( $dir . '/includes/two.php', "<?php add_filter( 'render_block_sgs/x', 'f' );" );
		$this->assertSame( array( 'includes/one.php' ), sgs_qa_render_block_registrars( $dir ), 'the same memo' );
		putenv( 'SGS_QA_SCAN_MEMO=' . $dir . '/b.scan' );
		$this->assertContains( 'includes/two.php', sgs_qa_render_block_registrars( $dir ), 'a new memo' );
		putenv( 'SGS_QA_SCAN_MEMO' );
		file_put_contents( $dir . '/includes/three.php', "<?php add_filter( 'render_block_data', 'f' );" );
		$this->assertCount( 3, sgs_qa_render_block_registrars( $dir ), 'no memo: always read' );
		putenv( false === $was ? 'SGS_QA_SCAN_MEMO' : 'SGS_QA_SCAN_MEMO=' . $was );
		array_map( 'unlink', array_merge( glob( $dir . '/includes/*' ), glob( $dir . '/*.scan' ) ) );
		rmdir( $dir . '/includes' );
		rmdir( $dir );
	}

	public function test_each_render_server_names_its_own_memo(): void {
		$script = sys_get_temp_dir() . '/sgs-memo-' . uniqid() . '.php';
		file_put_contents( $script, "<?php echo getenv( 'SGS_QA_SCAN_MEMO' );" );
		$reply = sgs_php_render( $script, array() );
		unlink( $script );
		$this->assertNotNull( $reply, 'the render server answered' );
		$this->assertMatchesRegularExpression( '/sgsph-.+\.scan$/', $reply['out'] );
	}

	public function test_the_python_client_reuses_a_server_across_thread_pools(): void {
		$script = sys_get_temp_dir() . '/sgs-pool-' . uniqid() . '.py';
		file_put_contents(
			$script,
			"import sys\nfrom concurrent.futures import ThreadPoolExecutor\nsys.path.insert(0, sys.argv[1])\nimport php_render_service as s\n"
			. "for batch in range(3):\n    with ThreadPoolExecutor(1) as pool:\n        assert pool.submit(s.render, sys.argv[2], []).result() is not None\n"
			. "print(len(s._keepers))\n"
		);
		$echo = sys_get_temp_dir() . '/sgs-pool-' . uniqid() . '.php';
		file_put_contents( $echo, '<?php echo 1;' );
		$lib = dirname( __DIR__, 2 ) . '/scripts/qa/lib';
		$got = sgs_shell_exec( 'python ' . escapeshellarg( $script ) . ' ' . escapeshellarg( $lib ) . ' ' . escapeshellarg( $echo ) );
		unlink( $script );
		unlink( $echo );
		$this->assertSame( '1', trim( (string) $got ) );
	}
}
