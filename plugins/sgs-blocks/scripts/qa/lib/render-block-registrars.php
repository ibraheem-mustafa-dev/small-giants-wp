<?php
/**
 * Which plugin files register a render_block filter, for render-css-harness.php's --render-block-filters.
 *
 * @package SGS\Blocks\QA
 */

declare( strict_types=1 );

/**
 * Every PHP file under includes/ and src/ (tests and vendor aside) whose source registers one of those filters. Finding
 * them reads each file, so a warm render server (php-service/keeper.php) names a memo file in SGS_QA_SCAN_MEMO and the
 * answer is read once for that server's life, which is one test process or gate run: nothing edits the plugin during it.
 *
 * @param string $blocks_dir plugins/sgs-blocks absolute path.
 * @return string[] Paths under $blocks_dir, with forward slashes.
 */
function sgs_qa_render_block_registrars( string $blocks_dir ): array {
	$memo = (string) getenv( 'SGS_QA_SCAN_MEMO' );
	$held = '' !== $memo && is_file( $memo ) ? (array) json_decode( (string) file_get_contents( $memo ), true ) : array();
	if ( isset( $held[ $blocks_dir ] ) ) {
		return $held[ $blocks_dir ];
	}
	$found = array();
	foreach ( array( 'includes', 'src' ) as $root ) {
		if ( ! is_dir( $blocks_dir . '/' . $root ) ) {
			continue;
		}
		$walk = new RecursiveIteratorIterator( new RecursiveDirectoryIterator( $blocks_dir . '/' . $root, FilesystemIterator::SKIP_DOTS ) );
		foreach ( $walk as $file ) {
			if ( 'php' !== $file->getExtension() ) {
				continue;
			}
			$rel = str_replace( '\\', '/', substr( $file->getPathname(), strlen( $blocks_dir ) + 1 ) );
			if ( false !== strpos( $rel, '/tests/' ) || false !== strpos( $rel, '/vendor/' ) ) {
				continue;
			}
			if ( preg_match( '/\badd_filter\(\s*[\'"]render_block(?:_data|_[A-Za-z0-9_\/-]+)?[\'"]/', (string) file_get_contents( $file->getPathname() ) ) ) {
				$found[] = $rel;
			}
		}
	}
	if ( '' !== $memo ) {
		$held[ $blocks_dir ] = $found;
		file_put_contents( $memo, json_encode( $held ) ); // phpcs:ignore WordPress.WP.AlternativeFunctions
	}
	return $found;
}
