<?php
/**
 * Runs the theme's own Customizer registrations against a recording stand-in for WP_Customize_Manager and prints
 * what they register as JSON (id, type, default, sanitiser, label, choices, the file and function that registers it).
 * Read-only: it needs no WordPress, database or site. Usage: php recorder.php <theme-dir>
 *
 * Only theme files that mention `customize_register` are loaded, so nothing else in the theme runs.
 */
define( 'ABSPATH', __DIR__ . '/' );

$GLOBALS['sgs_hooks']   = array();
$GLOBALS['sgs_current'] = null;
$GLOBALS['sgs_rows']    = array();
$GLOBALS['sgs_sections'] = array();

function __( $text ) { return $text; }
function esc_html__( $text ) { return $text; }
function _x( $text ) { return $text; }
function add_action( $hook, $callback, $priority = 10 ) { $GLOBALS['sgs_hooks'][ $hook ][] = array( $callback, $priority ); return true; }
function add_filter( $hook, $callback, $priority = 10 ) { return add_action( $hook, $callback, $priority ); }

class WP_Customize_Control {
	public $id;
	public $args;
	public function __construct( $manager, $id, $args = array() ) { $this->id = $id; $this->args = $args; }
}
class WP_Customize_Color_Control extends WP_Customize_Control {}
class WP_Customize_Setting {}

class WP_Customize_Manager {
	public function add_section( $id, $args = array() ) { $GLOBALS['sgs_sections'][ $id ] = $args; }
	public function add_panel( $id, $args = array() ) { $GLOBALS['sgs_sections'][ $id ] = $args; }
	public function add_setting( $id, $args = array() ) {
		$GLOBALS['sgs_rows'][ $id ] = array(
			'id'        => $id,
			'default'   => $args['default'] ?? null,
			'sanitiser' => is_string( $args['sanitize_callback'] ?? null ) ? $args['sanitize_callback'] : ( isset( $args['sanitize_callback'] ) ? 'closure' : null ),
			'transport' => $args['transport'] ?? 'refresh',
			'file'      => $GLOBALS['sgs_current']['file'] ?? null,
			'function'  => $GLOBALS['sgs_current']['function'] ?? null,
		);
	}
	public function add_control( $id, $args = array() ) {
		if ( $id instanceof WP_Customize_Control ) {
			$args = $id->args;
			$cid  = $id->id;
			$kind = 'color' === strtolower( preg_replace( '/^WP_Customize_|_Control$/', '', get_class( $id ) ) ) ? 'color' : 'object';
		} else {
			$cid  = $id;
			$kind = $args['type'] ?? 'text';
		}
		if ( ! isset( $GLOBALS['sgs_rows'][ $cid ] ) ) {
			$GLOBALS['sgs_rows'][ $cid ] = array( 'id' => $cid, 'control_without_setting' => true );
		}
		$GLOBALS['sgs_rows'][ $cid ] += array();
		$GLOBALS['sgs_rows'][ $cid ]['control']     = $kind;
		$GLOBALS['sgs_rows'][ $cid ]['section']     = $args['section'] ?? null;
		$GLOBALS['sgs_rows'][ $cid ]['label']       = $args['label'] ?? null;
		$GLOBALS['sgs_rows'][ $cid ]['description'] = $args['description'] ?? null;
		$GLOBALS['sgs_rows'][ $cid ]['choices']     = ! empty( $args['choices'] ) ? $args['choices'] : null;
		$GLOBALS['sgs_rows'][ $cid ]['input_attrs'] = ! empty( $args['input_attrs'] ) ? $args['input_attrs'] : null;
	}
}

$theme = realpath( $argv[1] ?? '' );
if ( false === $theme ) {
	fwrite( STDERR, "theme dir not found\n" );
	exit( 2 );
}
$files = array();
$it    = new RecursiveIteratorIterator( new RecursiveDirectoryIterator( $theme, FilesystemIterator::SKIP_DOTS ) );
foreach ( $it as $f ) {
	$p = $f->getPathname();
	if ( 'php' !== $f->getExtension() || preg_match( '#/(tests|node_modules|vendor|build)/#', str_replace( chr( 92 ), '/', $p ) ) ) {
		continue;
	}
	if ( false !== strpos( (string) file_get_contents( $p ), 'customize_register' ) ) {
		$files[] = $p;
	}
}
sort( $files );
$errors = array();
foreach ( $files as $file ) {
	try {
		require_once $file;
	} catch ( \Throwable $e ) {
		$errors[] = basename( $file ) . ': ' . $e->getMessage();
	}
}

$hooks = $GLOBALS['sgs_hooks']['customize_register'] ?? array();
usort( $hooks, function ( $a, $b ) { return $a[1] <=> $b[1]; } );
$manager = new WP_Customize_Manager();
foreach ( $hooks as $h ) {
	try {
		$ref = new ReflectionFunction( $h[0] );
		$GLOBALS['sgs_current'] = array( 'file' => str_replace( chr( 92 ), '/', substr( $ref->getFileName(), strlen( $theme ) + 1 ) ), 'function' => $ref->getShortName() );
		call_user_func( $h[0], $manager );
	} catch ( \Throwable $e ) {
		$errors[] = ( is_string( $h[0] ) ? $h[0] : 'callback' ) . ': ' . $e->getMessage();
	}
}
echo json_encode( array( 'settings' => array_values( $GLOBALS['sgs_rows'] ), 'sections' => $GLOBALS['sgs_sections'], 'files' => array_map( function ( $f ) use ( $theme ) { return str_replace( chr( 92 ), '/', substr( $f, strlen( $theme ) + 1 ) ); }, $files ), 'errors' => $errors ), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT );
