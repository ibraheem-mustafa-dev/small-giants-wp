<?php
/**
 * Shared harness for render tests of any block.
 *
 * Runs the REAL src/blocks/<slug>/render.php through the QA harness
 * (scripts/qa/lib/render-css-harness.php) in a child PHP process, so the
 * render file's top-level state stays out of the PHPUnit process. The harness
 * applies no block.json defaults, so each test passes exactly the attributes
 * (and ancestor block context) it means to.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

trait BlockHarnessRenderTrait {

	/**
	 * Render a real block in a child process.
	 *
	 * @param string               $slug    Block slug, e.g. 'sgs/accordion-item'.
	 * @param array<string, mixed> $attrs   Block attributes.
	 * @param array<string, mixed> $context Ancestor block context.
	 * @param array<string, mixed> $global_settings Tree wp_get_global_settings() returns (e.g. a derived dark palette).
	 * @param string               $content Rendered InnerBlocks HTML the block receives as $content ('' passes none).
	 * @param bool                 $registered Run with the block type registered from its block.json (the harness's --motion-targets mode), so a render that reads supports.sgs.* sees them.
	 * @param array<string, mixed> $files   More harness inputs written to temp files, keyed by flag without its dashes (e.g. 'post-file' => the post, 'queried-file' => array( 'id' => 5, 'post_type' => 'post' )); true passes the bare flag (e.g. 'wp-fidelity' => true).
	 * @return array{html: string, css: string} Rendered HTML and the concatenated <style> CSS.
	 */
	private function render_block( string $slug, array $attrs, array $context = array(), array $global_settings = array(), string $content = '', bool $registered = false, array $files = array() ): array {
		$harness  = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$attrs_f  = tempnam( sys_get_temp_dir(), 'sgsat' );
		$context_f = tempnam( sys_get_temp_dir(), 'sgsct' );
		$settings_f = tempnam( sys_get_temp_dir(), 'sgsgs' );
		file_put_contents( $attrs_f, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
		file_put_contents( $context_f, json_encode( (object) $context, JSON_THROW_ON_ERROR ) );
		file_put_contents( $settings_f, json_encode( (object) $global_settings, JSON_THROW_ON_ERROR ) );
		$extra_f = array();
		$extra_args = '';
		foreach ( $files as $flag => $data ) {
			if ( true === $data ) {
				$extra_args .= ' --' . $flag;
				continue;
			}
			$extra_f[ $flag ] = tempnam( sys_get_temp_dir(), 'sgsx' );
			// content-file is read as markup; every other input as JSON.
			file_put_contents( $extra_f[ $flag ], 'content-file' === $flag ? $data : json_encode( $data, JSON_THROW_ON_ERROR ) );
		}
		foreach ( $extra_f as $flag => $file ) {
			$extra_args .= ' --' . $flag . ' ' . escapeshellarg( $file );
		}

		try {
			$cmd = escapeshellarg( PHP_BINARY )
				. ' ' . escapeshellarg( $harness )
				. ' --slug ' . escapeshellarg( $slug )
				. ' --attrs-file ' . escapeshellarg( $attrs_f )
				. ' --context-file ' . escapeshellarg( $context_f )
				. ' --global-settings-file ' . escapeshellarg( $settings_f )
				. ( $registered ? ' --motion-targets' : '' )
				. $extra_args
				. ( '' !== $content ? ' --content ' . escapeshellarg( $content ) : '' ) . ' 2>&1';
			$out = (string) sgs_shell_exec( $cmd );
		} finally {
			@unlink( $attrs_f ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			@unlink( $context_f ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			@unlink( $settings_f ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			foreach ( $extra_f as $file ) {
				@unlink( $file ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			}
		}

		$decoded = json_decode( $out, true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . ( $decoded['error'] ?? $out ) );

		return array(
			'html' => (string) $decoded['html'],
			'css'  => (string) $decoded['css'],
		);
	}
}
