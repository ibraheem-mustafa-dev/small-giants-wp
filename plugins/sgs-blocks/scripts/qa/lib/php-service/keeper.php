<?php
/**
 * Starts the render server, prints its port, and stops it when the caller's pipe closes: the server cannot outlive the
 * process that started it, however that process ended.
 *
 * @package SGS\Blocks\QA
 */

declare( strict_types=1 );

// phpcs:disable WordPress.PHP.DevelopmentFunctions, WordPress.WP.AlternativeFunctions, WordPress.PHP.NoSilencedErrors, Generic.PHP.NoSilencedErrors -- offline test server, not shipped code.

$null = 'Windows' === PHP_OS_FAMILY ? 'NUL' : '/dev/null';
// Every file's date is checked on every render (revalidate_freq=0), and a file written in the last two seconds is never
// kept compiled (opcache.file_update_protection), so a render always runs the source as it is on disk.
$ini = array(
	'opcache.enable=1',
	'opcache.enable_cli=1',
	'opcache.validate_timestamps=1',
	'opcache.revalidate_freq=0',
	'html_errors=0',
	'output_buffering=0',
	'max_execution_time=0',
	'register_argc_argv=1',
);

// Named afresh for each server, so no server ever reads what an earlier one found.
$memo = sys_get_temp_dir() . '/sgsph-' . uniqid( getmypid() . '-', true ) . '.scan';
putenv( 'SGS_QA_SCAN_MEMO=' . $memo );

$server = null;
$port   = 0;
for ( $attempt = 0; $attempt < 5 && ! $port; $attempt++ ) {
	$probe = stream_socket_server( 'tcp://127.0.0.1:0' );
	$free  = (int) substr( (string) strrchr( (string) stream_socket_get_name( $probe, false ), ':' ), 1 );
	fclose( $probe );

	$command = array( PHP_BINARY );
	foreach ( $ini as $setting ) {
		array_push( $command, '-d', $setting );
	}
	array_push( $command, '-S', '127.0.0.1:' . $free, __DIR__ . '/router.php' );
	$pipes  = array();
	$server = proc_open(
		$command,
		array(
			0 => array( 'file', $null, 'r' ),
			1 => array( 'file', $null, 'w' ),
			2 => array( 'file', $null, 'w' ),
		),
		$pipes
	);
	for ( $wait = 0; $wait < 500; $wait++ ) {
		$open = @fsockopen( '127.0.0.1', $free, $code, $message, 0.2 );
		if ( $open ) {
			fclose( $open );
			$port = $free;
			break;
		}
		if ( ! proc_get_status( $server )['running'] ) {
			break;
		}
		usleep( 10000 );
	}
	if ( ! $port ) {
		proc_terminate( $server );
		proc_close( $server );
	}
}

echo $port, "\n";
fflush( STDOUT );
while ( $port && ! feof( STDIN ) ) {
	if ( false === fread( STDIN, 1024 ) ) {
		break;
	}
}
if ( $port ) {
	$log = sys_get_temp_dir() . '/sgsph-' . proc_get_status( $server )['pid'] . '.log';
	proc_terminate( $server );
	proc_close( $server );
	@unlink( $log ); // router.php's warning log.
	@unlink( $memo );
}
