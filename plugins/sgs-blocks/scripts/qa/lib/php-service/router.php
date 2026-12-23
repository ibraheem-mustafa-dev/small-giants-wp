<?php
/**
 * One render inside the long-lived `php -S` process (client.php, php_render_service.py). Each request is a fresh PHP
 * request (no state is left from the one before; only compiled code is kept), made to look like a `php <script> ...`
 * command: the caller's arguments, working folder and environment, and what the command line would have sent to standard
 * error kept apart from its output.
 *
 * @package SGS\Blocks\QA
 */

declare( strict_types=1 );

// phpcs:disable WordPress.PHP.DevelopmentFunctions, WordPress.WP.AlternativeFunctions, WordPress.Security, WordPress.PHP.IniSet -- offline test server, not shipped code.

$sgs_request = json_decode( (string) file_get_contents( 'php://input' ), true );
if ( ! is_array( $sgs_request ) || empty( $sgs_request['script'] ) ) {
	http_response_code( 400 );
	exit;
}

// One log per server process, written only when a render warns: no file is made for a clean render.
$sgs_log = sys_get_temp_dir() . '/sgsph-' . getmypid() . '.log';
ini_set( 'error_log', $sgs_log );
if ( is_file( $sgs_log ) && filesize( $sgs_log ) > 0 ) {
	file_put_contents( $sgs_log, '' ); // left by an earlier process with this number.
}

// The reply is built after every shutdown function the script itself registered, so their output is in it too.
ob_start();
register_shutdown_function(
	static function () use ( $sgs_log ): void {
		register_shutdown_function(
			static function () use ( $sgs_log ): void {
				while ( ob_get_level() > 1 ) {
					ob_end_flush();
				}
				$out = (string) ob_get_clean();
				// The command line writes each logged line to standard error without the date a log file gets.
				$err = (string) preg_replace( '/^\[\d{2}-[A-Za-z]{3}-\d{4} [\d:]{8} [^\]]+\] /m', '', (string) @file_get_contents( $sgs_log ) );
				if ( '' !== $err ) {
					file_put_contents( $sgs_log, '' ); // emptied, not removed: STDERR may hold it open.
				}
				// An uncaught error's trace ends where the command line's does: at the script itself.
				$err = (string) preg_replace( '/^(#\d+) [^\n]*router\.php\(\d+\): require\([^\n]*\)\r?\n#\d+ \{main\}/m', '$1 {main}', $err );
				$out = (string) preg_replace( '/^(#\d+) [^\n]*router\.php\(\d+\): require\([^\n]*\)\r?\n#\d+ \{main\}/m', '$1 {main}', $out );
				header( 'Content-Type: application/octet-stream' );
				header( 'X-Sgs-Out: ' . strlen( $out ) );
				echo $out, $err;
			}
		);
	}
);

chdir( (string) $sgs_request['cwd'] );
foreach ( (array) ( $sgs_request['ini'] ?? array() ) as $sgs_name => $sgs_value ) {
	ini_set( (string) $sgs_name, (string) $sgs_value ); // PHP puts it back when the request ends.
}
$sgs_env = (array) $sgs_request['env'];
if ( getenv( 'SGS_QA_SCAN_MEMO' ) ) {
	$sgs_env['SGS_QA_SCAN_MEMO'] = getenv( 'SGS_QA_SCAN_MEMO' ); // this server's own, never the caller's.
}
foreach ( array_keys( getenv() ) as $sgs_name ) {
	if ( ! array_key_exists( $sgs_name, $sgs_env ) ) {
		putenv( (string) $sgs_name ); // PHP puts the environment back when the request ends.
	}
}
foreach ( $sgs_env as $sgs_name => $sgs_value ) {
	if ( getenv( (string) $sgs_name ) !== (string) $sgs_value ) {
		putenv( $sgs_name . '=' . $sgs_value );
	}
}

// $_SERVER as the command line builds it: the environment, the arguments and the script's own path.
$sgs_script = (string) $sgs_request['script'];
$argv       = array_merge( array( $sgs_script ), array_map( 'strval', (array) $sgs_request['args'] ) );
$argc       = count( $argv );
$_SERVER    = array_merge(
	$sgs_env,
	array(
		'argv'               => $argv,
		'argc'               => $argc,
		'PHP_SELF'           => $sgs_script,
		'SCRIPT_NAME'        => $sgs_script,
		'SCRIPT_FILENAME'    => $sgs_script,
		'PATH_TRANSLATED'    => $sgs_script,
		'DOCUMENT_ROOT'      => '',
		'REQUEST_TIME'       => time(),
		'REQUEST_TIME_FLOAT' => microtime( true ),
	)
);
if ( ! defined( 'STDERR' ) ) {
	define( 'STDERR', fopen( $sgs_log, 'a' ) );
}
if ( ! defined( 'STDOUT' ) ) {
	define( 'STDOUT', fopen( 'php://output', 'w' ) );
}
unset( $sgs_request, $sgs_env, $sgs_name, $sgs_value, $sgs_log );

require $sgs_script;
