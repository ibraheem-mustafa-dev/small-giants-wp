<?php
/**
 * sgs_shell_exec(): shell_exec() for tests, with the offline block renders answered by one warm PHP process.
 *
 * A `php scripts/qa/lib/render-css-harness.php ...` command costs a PHP start and a fresh compile of the plugin (about
 * 0.1 to 0.6 s); the same render as a request to a long-lived `php -S` process (router.php) costs a few milliseconds and
 * gives the same output. Any other command, or one with its own `-d` settings, runs through shell_exec() unchanged.
 *
 * SGS_PHP_SERVICE=off runs every command the old way. SGS_PHP_SERVICE=compare runs both, returns the old result, and
 * appends each difference to the file SGS_PHP_SERVICE_LOG names (with `calls` counting the renders compared).
 *
 * @package SGS\Blocks\QA
 */

declare( strict_types=1 );

// phpcs:disable WordPress.PHP.DiscouragedPHPFunctions, WordPress.PHP.DevelopmentFunctions, WordPress.WP.AlternativeFunctions, WordPress.PHP.NoSilencedErrors, Generic.PHP.NoSilencedErrors, WordPress.Security -- offline test helper, not shipped code.

/** The scripts the warm process may run: ones proved to print the same there as from the command line. */
const SGS_PHP_SERVICE_SCRIPTS = array( 'render-css-harness.php' );

/**
 * The words a command line hands its program, as escapeshellarg() and the shell deliver them; null when the command
 * holds anything else (a pipe, a redirection other than a closing `2>&1`, an unmatched quote).
 *
 * @param string $command Command line.
 * @return array{words: string[], merge: bool}|null
 */
function sgs_command_words( string $command ): ?array {
	$command = trim( $command );
	$merge   = false;
	if ( str_ends_with( $command, ' 2>&1' ) ) {
		$merge   = true;
		$command = rtrim( substr( $command, 0, -5 ) );
	}
	$windows = 'Windows' === PHP_OS_FAMILY;
	$token   = $windows ? '"[^"]*"|[^\s"&|<>^%!]+' : "'(?:[^']|'\\\\'')*'|[^\\s'\"&|<>;`$\\\\()]+";
	if ( ! preg_match( '/^(?:(?:' . $token . ')(?:\s+|$))+$/', $command ) || ! preg_match_all( '/' . $token . '/', $command, $found ) ) {
		return null;
	}
	$words = array();
	foreach ( $found[0] as $word ) {
		if ( $windows && '"' === $word[0] ) {
			// The program's own reading of a quoted argument: backslashes before the closing quote count in pairs.
			$word    = substr( $word, 1, -1 );
			$slashes = strlen( $word ) - strlen( rtrim( $word, '\\' ) );
			$word    = rtrim( $word, '\\' ) . str_repeat( '\\', intdiv( $slashes, 2 ) );
		} elseif ( ! $windows && "'" === $word[0] ) {
			$word = str_replace( "'\\''", "'", substr( $word, 1, -1 ) );
		}
		$words[] = $word;
	}
	return array(
		'words' => $words,
		'merge' => $merge,
	);
}

/**
 * The port of warm process `$slot`, starting it on first use; 0 when it cannot start. A keeper process owns each server
 * and stops it when this process's pipe to it closes. One `php -S` answers one request at a time, so renders that run
 * side by side use several slots.
 *
 * @param int $slot Server number.
 */
function sgs_php_service_port( int $slot = 0 ): int {
	static $ports = array(), $keepers = array();
	if ( ! isset( $ports[ $slot ] ) ) {
		$pipes  = array();
		$keeper = proc_open(
			array( PHP_BINARY, __DIR__ . '/keeper.php' ),
			array(
				0 => array( 'pipe', 'r' ),
				1 => array( 'pipe', 'w' ),
				2 => array( 'file', 'Windows' === PHP_OS_FAMILY ? 'NUL' : '/dev/null', 'w' ),
			),
			$pipes
		);
		$ports[ $slot ] = is_resource( $keeper ) ? (int) fgets( $pipes[1] ) : 0;
		if ( is_resource( $keeper ) ) {
			$keepers[] = array( $keeper, $pipes );
			if ( 1 === count( $keepers ) ) {
				register_shutdown_function(
					static function () use ( &$keepers ): void {
						foreach ( $keepers as list( $process, $streams ) ) {
							foreach ( $streams as $stream ) {
								fclose( $stream );
							}
							proc_close( $process );
						}
					}
				);
			}
		}
	}
	return $ports[ $slot ];
}

/**
 * Send one render to a warm process and return the open connection its reply arrives on; null when it cannot be reached.
 *
 * @param string                $script Script path.
 * @param string[]              $args   Its arguments.
 * @param array<string, string> $env    Environment the script sees.
 * @param int                   $slot   Server number.
 * @param array<string, string> $ini    Settings the command line would have had from `-d`.
 * @return resource|null
 */
function sgs_php_send( string $script, array $args, array $env, int $slot = 0, array $ini = array() ) {
	$port = sgs_php_service_port( $slot );
	if ( ! $port ) {
		return null;
	}
	$body   = json_encode(
		array(
			'script' => (string) realpath( $script ),
			'args'   => array_values( $args ),
			'cwd'    => (string) getcwd(),
			'env'    => (object) $env,
			'ini'    => (object) $ini,
		),
		JSON_INVALID_UTF8_SUBSTITUTE
	);
	$socket = @fsockopen( '127.0.0.1', $port, $code, $message, 5 );
	if ( ! $socket ) {
		return null;
	}
	stream_set_timeout( $socket, 600 );
	fwrite( $socket, "POST / HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\nContent-Length: " . strlen( (string) $body ) . "\r\n\r\n" . $body );
	return $socket;
}

/**
 * A warm process's reply, split into what the command line would have written to standard output and standard error.
 *
 * @param string $reply Whole HTTP reply.
 * @return array{out: string, err: string}|null
 */
function sgs_php_reply( string $reply ): ?array {
	$split = strpos( $reply, "\r\n\r\n" );
	if ( false === $split || ! preg_match( '/^X-Sgs-Out: (\d+)/mi', substr( $reply, 0, $split ), $size ) ) {
		return null;
	}
	$payload = substr( $reply, $split + 4 );
	return array(
		'out' => substr( $payload, 0, (int) $size[1] ),
		'err' => (string) substr( $payload, (int) $size[1] ),
	);
}

/**
 * Run a PHP script in the warm process. Null when the process cannot be reached (the caller runs the command instead).
 *
 * @param string   $script Script path.
 * @param string[] $args   Its arguments.
 * @return array{out: string, err: string}|null
 */
function sgs_php_render( string $script, array $args ): ?array {
	$socket = sgs_php_send( $script, $args, getenv() );
	if ( null === $socket ) {
		return null;
	}
	$reply = (string) stream_get_contents( $socket );
	fclose( $socket );
	return sgs_php_reply( $reply );
}

/**
 * Many renders, several at once, each on its own warm process. Each reply is handed to `$done` as it arrives, so
 * thousands of renders are never held whole. Returns the keys that were run; the caller runs the rest itself.
 *
 * @param array<int|string, array{script: string, args: string[], env?: array<string, string>, ini?: array<string, string>}> $jobs Jobs by key; `env` adds to this process's environment.
 * @param callable                                                                                                     $done  Given each key and its {out, err} reply.
 * @param int                                                                                                          $slots Servers to use.
 * @return array<int|string, true>
 */
function sgs_php_render_many( array $jobs, callable $done, int $slots = 4 ): array {
	$queue = array_keys( $jobs );
	$free  = range( 0, max( 1, min( $slots, count( $jobs ) ) ) - 1 );
	$live  = array();
	$out   = array();
	$base  = getenv(); // Held once: a copy in every job would outgrow PHP's memory limit on a large survey.
	while ( $queue || $live ) {
		while ( $queue && $free ) {
			$key    = array_shift( $queue );
			$slot   = array_shift( $free );
			$job    = $jobs[ $key ];
			$socket = sgs_php_send( $job['script'], $job['args'], array_merge( $base, $job['env'] ?? array() ), $slot, $job['ini'] ?? array() );
			if ( null === $socket ) {
				$free[] = $slot;
				continue;
			}
			$live[ $slot ] = array( $key, $socket, '' );
		}
		if ( ! $live ) {
			continue;
		}
		$read   = array_column( $live, 1 );
		$write  = null;
		$except = null;
		if ( ! stream_select( $read, $write, $except, 600 ) ) {
			break;
		}
		foreach ( $live as $slot => list( $key, $socket ) ) {
			if ( ! in_array( $socket, $read, true ) ) {
				continue;
			}
			$live[ $slot ][2] .= (string) fread( $socket, 1 << 20 );
			if ( feof( $socket ) ) {
				fclose( $socket );
				$reply = sgs_php_reply( $live[ $slot ][2] );
				if ( null !== $reply ) {
					$done( $key, $reply );
					$out[ $key ] = true;
				}
				unset( $live[ $slot ] );
				$free[] = $slot;
			}
		}
	}
	return $out;
}

/**
 * shell_exec(), with a harness render answered by the warm process.
 *
 * @param string $command Command line.
 * @return string|false|null As shell_exec(): the output, null when there is none.
 */
function sgs_shell_exec( string $command ) {
	$mode = (string) getenv( 'SGS_PHP_SERVICE' );
	if ( 'off' === $mode ) {
		return shell_exec( $command );
	}
	$parsed = sgs_command_words( $command );
	$words  = $parsed['words'] ?? array();
	if ( count( $words ) < 2 || ( PHP_BINARY !== $words[0] && 'php' !== $words[0] )
		|| ! in_array( basename( $words[1] ), SGS_PHP_SERVICE_SCRIPTS, true ) || ! is_file( $words[1] ) ) {
		return shell_exec( $command );
	}
	$reply = sgs_php_render( $words[1], array_slice( $words, 2 ) );
	if ( null === $reply ) {
		return shell_exec( $command );
	}
	if ( ! $parsed['merge'] && '' !== $reply['err'] ) {
		fwrite( defined( 'STDERR' ) ? STDERR : fopen( 'php://stderr', 'w' ), $reply['err'] );
	}
	// A warning is written as it happens; the runner prints its result once, at the end.
	$output = $parsed['merge'] ? $reply['err'] . $reply['out'] : $reply['out'];
	$output = '' === $output ? null : $output;
	if ( 'compare' === $mode ) {
		$old = shell_exec( $command );
		$log = (string) getenv( 'SGS_PHP_SERVICE_LOG' );
		if ( '' !== $log ) {
			$same = str_replace( "\r\n", "\n", (string) $old ) === str_replace( "\r\n", "\n", (string) $output );
			file_put_contents(
				$log,
				$same ? "calls\n" : json_encode(
					array(
						'command' => $command,
						'old'     => $old,
						'new'     => $output,
					),
					JSON_INVALID_UTF8_SUBSTITUTE
				) . "\n",
				FILE_APPEND | LOCK_EX
			);
		}
		return $old;
	}
	return $output;
}
