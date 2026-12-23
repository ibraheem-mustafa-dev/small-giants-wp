<?php
/**
 * Renders any block offline from its setting-record fixture (scripts/setting-record/fixtures.json), many at once.
 *
 * Each render is the block's real render.php in a child PHP process, through the QA harness
 * (scripts/qa/lib/render-css-harness.php) with the flags the setting check uses (scripts/setting-record/render.py): the block's
 * defaults, its fixture attributes, its fixture children with the context the block hands them, the plugin's render_block
 * filters and the footer.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

trait BorderFixtureRenderTrait {

	/** @var array<string, mixed>|null */
	private static ?array $fixtures = null;

	/** @var array<string, array<string, mixed>> */
	private static array $block_jsons = array();

	/** The stand-in values a fixture's placeholders take (scripts/setting-record/render.py::PLACEHOLDERS). */
	private static array $placeholders = array(
		'{{image}}'        => 9001,
		'{{image.url}}'    => 'https://example.test/wp-content/uploads/calibration.jpg',
		'{{menu}}'         => 9101,
		'{{menuItem}}'     => 9102,
		'{{drawer}}'       => 9103,
		'{{post2}}'        => 9201,
		'{{mega}}'         => 9202,
		'{{product}}'      => 9301,
		'{{product:text}}' => '9301',
	);

	private static function plugin_dir(): string {
		// SGS_BORDER_PLUGIN renders another checkout's plugin, to compare what two versions print.
		$other = (string) getenv( 'SGS_BORDER_PLUGIN' );
		return '' !== $other ? rtrim( $other, '/\\' ) : dirname( __DIR__, 2 );
	}

	/**
	 * A block's fixture, or an empty one.
	 *
	 * @param string $name Block name.
	 * @return array<string, mixed>
	 */
	private static function fixture( string $name ): array {
		if ( null === self::$fixtures ) {
			$raw            = (string) file_get_contents( dirname( __DIR__, 2 ) . '/scripts/setting-record/fixtures.json' );
			self::$fixtures = json_decode( $raw, true, 512, JSON_THROW_ON_ERROR );
		}
		return is_array( self::$fixtures[ $name ] ?? null ) ? self::$fixtures[ $name ] : array();
	}

	/**
	 * A block's block.json, or an empty array.
	 *
	 * @param string $name Block name.
	 * @return array<string, mixed>
	 */
	private static function block_json( string $name ): array {
		if ( ! isset( self::$block_jsons[ $name ] ) ) {
			$file                       = self::plugin_dir() . '/src/blocks/' . substr( $name, 4 ) . '/block.json';
			self::$block_jsons[ $name ] = 0 === strpos( $name, 'sgs/' ) && is_file( $file ) ? (array) json_decode( (string) file_get_contents( $file ), true ) : array();
		}
		return self::$block_jsons[ $name ];
	}

	/**
	 * Every block with a render.php and a block.json.
	 *
	 * @return string[]
	 */
	private static function rendered_blocks(): array {
		$out = array();
		foreach ( (array) glob( self::plugin_dir() . '/src/blocks/*/block.json' ) as $file ) {
			if ( is_file( dirname( (string) $file ) . '/render.php' ) ) {
				$out[] = 'sgs/' . basename( dirname( (string) $file ) );
			}
		}
		return $out;
	}

	/**
	 * A value with its placeholders replaced.
	 *
	 * @param mixed $value Fixture value.
	 * @return mixed
	 */
	private static function fill( $value ) {
		if ( is_array( $value ) ) {
			return array_map( array( self::class, 'fill' ), $value );
		}
		return is_string( $value ) ? ( self::$placeholders[ $value ] ?? strtr( $value, array_map( 'strval', self::$placeholders ) ) ) : $value;
	}

	/**
	 * The given attributes over the block's declared defaults.
	 *
	 * @param string               $name  Block name.
	 * @param array<string, mixed> $attrs Attributes.
	 * @return array<string, mixed>
	 */
	private static function with_defaults( string $name, array $attrs ): array {
		foreach ( (array) ( self::block_json( $name )['attributes'] ?? array() ) as $key => $def ) {
			if ( is_array( $def ) && array_key_exists( 'default', $def ) && ! array_key_exists( $key, $attrs ) ) {
				$attrs[ $key ] = $def['default'];
			}
		}
		return $attrs;
	}

	/**
	 * The file holding a value, named by its content.
	 *
	 * @param string $text Content.
	 */
	private static function held( string $text ): string {
		$dir = sys_get_temp_dir() . '/sgs-border-renders';
		if ( ! is_dir( $dir ) ) {
			@mkdir( $dir, 0777, true ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- another process may make it first.
		}
		$file = $dir . '/' . md5( $text ) . '.txt';
		if ( ! is_file( $file ) ) {
			file_put_contents( $file, $text );
		}
		return $file;
	}

	/**
	 * JSON of an attribute or context map.
	 *
	 * @param array<string, mixed> $map Map.
	 */
	private static function map_json( array $map ): string {
		return json_encode( (object) $map, JSON_THROW_ON_ERROR );
	}

	/**
	 * The harness arguments a fixture asks for (scripts/setting-record/render.py::harness_args), less its context.
	 *
	 * @param array<string, mixed> $fixture Fixture.
	 * @return string[]
	 */
	private static function harness_args( array $fixture ): array {
		$h    = (array) ( $fixture['harness'] ?? array() );
		$args = array( '--render-children', '--motion-targets', '--render-block-filters', '--print-footer', '--wp-fidelity' );
		if ( ! empty( $h['stubWoocommerce'] ) ) {
			$args[] = '--stub-woocommerce';
		}
		$files = array(
			'renderFile'      => '--render-file',
			'postFile'        => '--post-file',
			'productFile'     => '--product-file',
			'attachmentsFile' => '--attachments-file',
		);
		foreach ( $files as $key => $flag ) {
			if ( isset( $h[ $key ] ) ) {
				array_push( $args, $flag, self::plugin_dir() . '/scripts/setting-record/' . $h[ $key ] );
			}
		}
		$inline = array(
			'product'        => '--product-file',
			'manifest'       => '--manifest-file',
			'queried'        => '--queried-file',
			'post'           => '--post-file',
			'attachments'    => '--attachments-file',
			'globalSettings' => '--global-settings-file',
			'taxonomies'     => '--taxonomies-file',
		);
		foreach ( $inline as $key => $flag ) {
			if ( isset( $h[ $key ] ) ) {
				array_push( $args, $flag, self::held( json_encode( $h[ $key ], JSON_THROW_ON_ERROR ) ) );
			}
		}
		if ( isset( $h['postContent'] ) ) {
			array_push( $args, '--post-content-file', self::held( (string) $h['postContent'] ) );
		}
		return $args;
	}

	/**
	 * Run harness commands, several at a time.
	 *
	 * @param array<int|string, array{slug: string, args: string[], env?: array<string, string>}> $commands Commands by key.
	 * @return array<int|string, array{ok: bool, error: string, css: string, html: string, notices: string[]}>
	 */
	private static function run_pool( array $commands ): array {
		$harness = self::plugin_dir() . '/scripts/qa/lib/render-css-harness.php';
		$limit   = max( 2, min( 12, (int) ( getenv( 'NUMBER_OF_PROCESSORS' ) ?: 4 ) ) );
		$warm    = self::run_warm( $harness, $commands );
		$check   = array();
		if ( 'compare' === getenv( 'SGS_PHP_SERVICE' ) ) { // Run everything the old way too and report differences.
			$check = $warm;
			$warm  = array();
		}
		$out     = $warm;
		$live  = array();
		$queue = array_keys( array_diff_key( $commands, $warm ) ); // What the warm processes could not run.
		while ( $queue || $live ) {
			while ( $queue && count( $live ) < $limit ) {
				$key = array_shift( $queue );
				$job = $commands[ $key ];
				$o   = (string) tempnam( sys_get_temp_dir(), 'sgsbo' );
				$e   = (string) tempnam( sys_get_temp_dir(), 'sgsbe' );
				$cmd = array_merge( array( PHP_BINARY, '-d', 'display_errors=stderr', '-d', 'error_reporting=-1', '-d', 'html_errors=0', $harness, '--slug', $job['slug'] ), $job['args'] );
				$p   = proc_open( $cmd, array( array( 'file', PHP_OS_FAMILY === 'Windows' ? 'NUL' : '/dev/null', 'r' ), array( 'file', $o, 'w' ), array( 'file', $e, 'w' ) ), $pipes, self::plugin_dir(), array_merge( getenv(), $job['env'] ?? array() ) );
				$live[ $key ] = array( $p, $o, $e );
			}
			foreach ( $live as $key => list( $p, $o, $e ) ) {
				if ( proc_get_status( $p )['running'] ) {
					continue;
				}
				proc_close( $p );
				$stdout = (string) file_get_contents( $o );
				$stderr = (string) file_get_contents( $e );
				@unlink( $o ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
				@unlink( $e ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
				unset( $live[ $key ] );
				$out[ $key ] = self::read_render( $stdout, $stderr );
			}
			usleep( 1500 );
		}
		foreach ( $check as $key => $new ) {
			$log = (string) getenv( 'SGS_PHP_SERVICE_LOG' );
			if ( '' !== $log ) {
				$same = $new === $out[ $key ];
				file_put_contents( $log, $same ? "calls\n" : json_encode( array( 'command' => $commands[ $key ], 'old' => $out[ $key ], 'new' => $new ), JSON_INVALID_UTF8_SUBSTITUTE ) . "\n", FILE_APPEND | LOCK_EX );
			}
		}
		// Keys in the order the commands were given, however they finished.
		return array_replace( array_intersect_key( $commands, $out ), $out );
	}

	/**
	 * The commands answered by warm render processes (scripts/qa/lib/php-service/), which give what `-d
	 * display_errors=stderr -d error_reporting=-1` gives on the command line: each warning once as logged and once as shown.
	 *
	 * @param string                                                                             $harness  Runner path.
	 * @param array<int|string, array{slug: string, args: string[], env?: array<string, string>}> $commands Commands by key.
	 * @return array<int|string, array{ok: bool, error: string, css: string, html: string, notices: string[]}>
	 */
	private static function run_warm( string $harness, array $commands ): array {
		if ( 'off' === getenv( 'SGS_PHP_SERVICE' ) ) {
			return array();
		}
		$jobs = array();
		foreach ( $commands as $key => $job ) {
			$jobs[ $key ] = array(
				'script' => $harness,
				'args'   => array_merge( array( '--slug', $job['slug'] ), $job['args'] ),
				'env'    => $job['env'] ?? array(),
				'ini'    => array( 'error_reporting' => '-1' ),
			);
		}
		$results = array();
		sgs_php_render_many(
			$jobs,
			static function ( $key, array $reply ) use ( &$results ): void {
				$shown           = (string) preg_replace( '/^PHP ([A-Za-z ]+):  (.*)$/m', "$0\n$1: $2", $reply['err'] );
				$results[ $key ] = self::read_render( $reply['out'], $shown );
			}
		);
		return $results;
	}

	/**
	 * One render's result from what the runner printed.
	 *
	 * @param string $stdout Standard output.
	 * @param string $stderr Standard error.
	 * @return array{ok: bool, error: string, css: string, html: string, notices: string[]}
	 */
	private static function read_render( string $stdout, string $stderr ): array {
		$start = strpos( $stdout, '{"ok"' );
		$res   = false === $start ? null : json_decode( substr( $stdout, $start ), true );
		preg_match_all( '/^.*Array to string conversion.*$/m', $stderr, $notices );
		return array(
			'ok'      => (bool) ( $res['ok'] ?? false ),
			'error'   => is_array( $res ) ? (string) ( $res['error'] ?? '' ) : 'no result: ' . substr( $stderr . $stdout, -400 ),
			'css'     => (string) ( $res['css'] ?? '' ),
			'html'    => (string) ( $res['html'] ?? '' ),
			'notices' => array_values( array_unique( array_map( 'trim', $notices[0] ) ) ),
		);
	}

	/**
	 * A fixture's children rendered with the context their ancestors hand down: the html, and the rows the parent iterates.
	 *
	 * @param array<int, array<string, mixed>> $rows    Fixture children.
	 * @param array<string, mixed>             $fixture The block's fixture.
	 * @param array<string, mixed>             $context Context from the ancestors.
	 * @return array{0: string, 1: array<int, array<string, mixed>>, 2: string[]} Html, rows and what went wrong.
	 */
	private static function render_inner( array $rows, array $fixture, array $context ): array {
		static $cache = array();
		$html = '';
		$out  = array();
		$bad  = array();
		foreach ( $rows as $row ) {
			$name  = (string) $row['name'];
			$meta  = self::block_json( $name );
			$attrs = (array) self::fill( $row['attributes'] ?? array() );
			$full  = self::with_defaults( $name, $attrs );
			$down  = array_merge( $context, self::provided_context( $name, $full ) );

			list( $sub_html, $sub_rows, $sub_bad ) = self::render_inner( (array) ( $row['innerBlocks'] ?? array() ), $fixture, $down );

			$bad  = array_merge( $bad, $sub_bad );
			$text = $sub_html;
			if ( $meta && is_file( self::plugin_dir() . '/src/blocks/' . substr( $name, 4 ) . '/render.php' ) ) {
				$given = array_intersect_key( array_merge( (array) ( $fixture['harness']['context'] ?? array() ), $context ), array_flip( (array) ( $meta['usesContext'] ?? array() ) ) );
				$job   = self::command( $name, $full, $fixture, $given, $sub_html, $sub_rows );
				$key   = md5( serialize( $job ) );

				$cache[ $key ] = $cache[ $key ] ?? self::run_pool( array( $job ) )[0];
				$text          = $cache[ $key ]['html'];
				if ( ! $cache[ $key ]['ok'] || $cache[ $key ]['notices'] ) {
					$bad[] = $name . ': ' . $cache[ $key ]['error'] . implode( ' ', $cache[ $key ]['notices'] );
				}
			}
			$html .= $text;
			$out[] = array(
				'name'        => $name,
				'attributes'  => (object) $attrs,
				'html'        => $text,
				'innerBlocks' => $row['innerBlocks'] ?? array(),
			);
		}
		return array( $html, $out, $bad );
	}

	/**
	 * The context a block hands its children (block.json `providesContext`).
	 *
	 * @param string               $name  Block name.
	 * @param array<string, mixed> $attrs Attributes with defaults.
	 * @return array<string, mixed>
	 */
	private static function provided_context( string $name, array $attrs ): array {
		$out = array();
		foreach ( (array) ( self::block_json( $name )['providesContext'] ?? array() ) as $key => $attr ) {
			if ( array_key_exists( $attr, $attrs ) ) {
				$out[ $key ] = $attrs[ $attr ];
			}
		}
		return $out;
	}

	/**
	 * One harness command.
	 *
	 * @param string                           $name    Block name.
	 * @param array<string, mixed>             $attrs   Attributes with defaults.
	 * @param array<string, mixed>             $fixture The fixture whose stand-ins apply.
	 * @param array<string, mixed>             $context Block context.
	 * @param string                           $content Children's html.
	 * @param array<int, array<string, mixed>> $rows    Children's rows.
	 * @return array{slug: string, args: string[], env: array<string, string>}
	 */
	private static function command( string $name, array $attrs, array $fixture, array $context, string $content, array $rows ): array {
		$args = array_merge( array( '--attrs-file', self::held( self::map_json( $attrs ) ) ), self::harness_args( $fixture ) );
		if ( $fixture !== self::fixture( $name ) && false !== ( $i = array_search( '--render-file', $args, true ) ) ) {
			array_splice( $args, $i, 2 ); // The fixture's render file is its own block's, never a child's.
		}
		if ( $context ) {
			array_push( $args, '--context-file', self::held( self::map_json( $context ) ) );
		}
		if ( '' !== $content ) {
			array_push( $args, '--content-file', self::held( $content ) );
		}
		if ( $rows ) {
			array_push( $args, '--inner-blocks-file', self::held( json_encode( $rows, JSON_THROW_ON_ERROR ) ) );
		}
		$options = $fixture['harness']['options'] ?? null;
		return array(
			'slug' => $name,
			'args' => $args,
			'env'  => $options ? array( 'SGS_QA_OPTIONS' => json_encode( $options, JSON_THROW_ON_ERROR ) ) : array(),
		);
	}

	/**
	 * Render blocks from their fixtures.
	 *
	 * @param array<int|string, array{0: string, 1: array<string, mixed>}> $jobs Block name and attributes by key.
	 * @return array<int|string, array{ok: bool, error: string, css: string, html: string, notices: string[]}>
	 */
	private static function render_fixtures( array $jobs ): array {
		$commands = array();
		$bad      = array();
		foreach ( $jobs as $key => list( $name, $attrs ) ) {
			$fixture = self::fixture( $name );
			$full    = self::with_defaults( $name, (array) self::fill( $attrs ) );

			list( $content, $rows, $bad[ $key ] ) = self::render_inner( (array) ( $fixture['inner'] ?? array() ), $fixture, self::provided_context( $name, $full ) );

			$commands[ $key ] = self::command( $name, $full, $fixture, (array) ( $fixture['harness']['context'] ?? array() ), $content, $rows );
		}
		$out = self::run_pool( $commands );
		foreach ( $bad as $key => $child_faults ) {
			$out[ $key ]['notices'] = array_merge( $out[ $key ]['notices'], $child_faults );
			// The children's own <style> is in the block's html and css already.
		}
		return $out;
	}

	/**
	 * Printed text with every generated instance id replaced, so two renders of one block compare.
	 *
	 * @param string $text CSS or html.
	 */
	private static function masked( string $text ): string {
		return (string) preg_replace( '/(?<=[a-z]-)(?=[0-9a-f]*[0-9])[0-9a-f]{6,40}(?![0-9a-z])|(?<=[a-z]-)[a-f]{8}(?![0-9a-z])/', 'ID', $text );
	}
}
