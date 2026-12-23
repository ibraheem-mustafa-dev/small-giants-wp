<?php
/**
 * Gate: build/blocks-manifest.php (block.json decoded once, at build) holds every block and matches its block.json.
 *
 * `SGS_Blocks::register_blocks()` hands the manifest to core, which then takes a block's settings from it instead of
 * reading block.json, so a stale manifest changes what a block is. Fails when the manifest is missing, a source or built
 * block has no entry, an entry differs from the built block.json, or an entry names no built block.
 *
 * Run by `npm run postbuild`, from the plugin folder:
 *   php scripts/check-blocks-manifest.php
 *   php scripts/check-blocks-manifest.php --self-test
 *
 * @package SGS\Blocks
 */

// phpcs:disable WordPress.WP.AlternativeFunctions, WordPress.Security.EscapeOutput.OutputNotEscaped -- a command-line build check, no WordPress.

/**
 * A decoded value in one comparable form: keys sorted, and a whole float as the integer the build writes it as.
 *
 * @param mixed $value Value.
 * @return mixed
 */
function sgs_manifest_comparable( $value ) {
	if ( is_array( $value ) ) {
		ksort( $value );
		return array_map( 'sgs_manifest_comparable', $value );
	}
	return is_float( $value ) && floor( $value ) === $value ? (int) $value : $value;
}

/**
 * What is wrong with a plugin folder's manifest.
 *
 * @param string $plugin Plugin folder.
 * @return string[] One line per fault; empty when the manifest is right.
 */
function sgs_manifest_faults( string $plugin ): array {
	$file = $plugin . '/build/blocks-manifest.php';
	if ( ! is_file( $file ) ) {
		return array( 'build/blocks-manifest.php is missing' );
	}
	$manifest = require $file;
	if ( ! is_array( $manifest ) || array() === $manifest ) {
		return array( 'build/blocks-manifest.php returns no blocks' );
	}
	$faults = array();
	foreach ( glob( $plugin . '/src/blocks/*/block.json' ) as $source ) {
		$block = basename( dirname( $source ) );
		if ( ! isset( $manifest[ $block ] ) || ! is_file( "$plugin/build/blocks/$block/block.json" ) ) {
			$faults[] = "$block: a source block the build or its manifest leaves out";
		}
	}
	$built = array();
	foreach ( glob( $plugin . '/build/blocks/*/block.json' ) as $json ) {
		$block   = basename( dirname( $json ) );
		$built[] = $block;
		if ( ! isset( $manifest[ $block ] ) ) {
			$faults[] = "$block: built, with no manifest entry";
		} elseif ( sgs_manifest_comparable( $manifest[ $block ] ) !== sgs_manifest_comparable( json_decode( (string) file_get_contents( $json ), true ) ) ) {
			$faults[] = "$block: the manifest entry differs from its block.json";
		}
	}
	foreach ( array_diff( array_keys( $manifest ), $built ) as $extra ) {
		$faults[] = "$extra: a manifest entry with no built block";
	}
	return $faults;
}

/**
 * Plants each fault in a throwaway plugin folder and checks the gate sees it.
 *
 * @return int Exit code.
 */
function sgs_manifest_self_test(): int {
	$root = sys_get_temp_dir() . '/sgs-manifest-' . getmypid() . '-' . uniqid();
	$json = '{"name":"sgs/a","attributes":{"size":{"type":"number","default":1.0}}}';
	$good = array( 'a' => array( 'name' => 'sgs/a', 'attributes' => array( 'size' => array( 'type' => 'number', 'default' => 1 ) ) ) );
	// A new folder per case: PHP caches a required file by its path.
	$case = 0;
	$run  = static function ( ?array $manifest, array $files ) use ( &$case, $root ): array {
		$dir = $root . '/' . ++$case;
		foreach ( $files as $path => $text ) {
			is_dir( dirname( "$dir/$path" ) ) || mkdir( dirname( "$dir/$path" ), 0777, true );
			file_put_contents( "$dir/$path", $text );
		}
		if ( null !== $manifest ) {
			is_dir( "$dir/build" ) || mkdir( "$dir/build", 0777, true );
			file_put_contents( "$dir/build/blocks-manifest.php", '<?php return ' . var_export( $manifest, true ) . ';' );
		}
		return sgs_manifest_faults( $dir );
	};
	$both  = array(
		'src/blocks/a/block.json'   => $json,
		'build/blocks/a/block.json' => $json,
	);
	$cases = array(
		'a manifest matching its blocks passes' => array( $run( $good, $both ), 0 ),
		'a missing manifest fails'              => array( $run( null, $both ), 1 ),
		'a stale entry fails'                   => array( $run( array( 'a' => array( 'name' => 'sgs/a' ) ), $both ), 1 ),
		'a block left out fails'                => array( $run( $good, $both + array( 'src/blocks/b/block.json' => $json ) ), 1 ),
		'an entry for a removed block fails'    => array( $run( $good + array( 'gone' => array( 'name' => 'sgs/gone' ) ), $both ), 1 ),
	);
	$failed = 0;
	foreach ( $cases as $label => list( $faults, $want ) ) {
		$ok      = $want === min( 1, count( $faults ) );
		$failed += $ok ? 0 : 1;
		echo ( $ok ? 'ok   ' : 'FAIL ' ) . $label . "\n";
	}
	foreach ( new RecursiveIteratorIterator( new RecursiveDirectoryIterator( $root, FilesystemIterator::SKIP_DOTS ), RecursiveIteratorIterator::CHILD_FIRST ) as $entry ) {
		$entry->isDir() ? rmdir( $entry->getPathname() ) : unlink( $entry->getPathname() );
	}
	rmdir( $root );
	return $failed ? 1 : 0;
}

if ( in_array( '--self-test', $argv, true ) ) {
	exit( sgs_manifest_self_test() );
}
$sgs_faults = sgs_manifest_faults( dirname( __DIR__ ) );
foreach ( $sgs_faults as $sgs_fault ) {
	echo "[blocks-manifest] $sgs_fault\n";
}
echo $sgs_faults ? "[blocks-manifest] FAIL\n" : "[blocks-manifest] ok\n";
exit( $sgs_faults ? 1 : 0 );
