<?php
/**
 * Standalone test: the form inside a saved form is found wherever it stands in it (Spec 42 §2). The block names it with
 * the saved form's slug and keeps the box round it; the submit handler reads that same block's sign-in, rate limit and
 * notification settings. Runs the real render.php through the QA render harness and the real receiver with stubs.
 *
 * Run: php tests/php/run-form-saved-name-standalone.php
 * Exit 0 all pass, 1 any failure.
 */

namespace SGS\Blocks\Forms {
	/** Records what the receiver hands on; nothing is stored or sent. */
	class Form_Processor {
		public static $last = null;

		public static function process( $form_id, $fields, $file_ids, $store, $email_settings, $form_name ) {
			self::$last = compact( 'form_id', 'email_settings', 'form_name' );
			return array( 'submission_id' => 1 );
		}
	}
}

namespace {
	$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
	$failed  = 0;

	/**
	 * One block in the shape parse_blocks() returns.
	 *
	 * @param string $name  Block name.
	 * @param array  $attrs Attributes.
	 * @param array  $inner Inner blocks.
	 */
	function block_of( string $name, array $attrs = array(), array $inner = array() ): array {
		return array(
			'blockName'   => $name,
			'attrs'       => $attrs,
			'innerBlocks' => $inner,
		);
	}

	$form_attrs = array(
		'formId'       => 'form-1a2b3c4d',
		'requireLogin' => false,
		'rateLimit'    => 2,
		'notifyEmail'  => 'desk@example.test',
		'formName'     => 'Application',
	);
	$fixtures   = array(
		'boxed'       => array( block_of( 'sgs/container', array(), array( block_of( 'sgs/container', array(), array( block_of( 'sgs/form', $form_attrs ) ) ) ) ) ),
		'bare'        => array( block_of( 'sgs/form', $form_attrs ) ),
		'boxed-login' => array( block_of( 'sgs/container', array(), array( block_of( 'sgs/form', array_merge( $form_attrs, array( 'requireLogin' => true ) ) ) ) ) ),
		'no-form'     => array( block_of( 'sgs/container', array(), array( block_of( 'core/paragraph' ) ) ) ),
	);

	// render.php, the saved-form path: parse_blocks() gives the fixture and render_block() prints the block tree it got.
	$stubs = tempnam( sys_get_temp_dir(), 'sgsst' );
	file_put_contents(
		$stubs,
		'<?php
namespace SGS\Blocks { class Sgs_Block_CPTs { public static function resolve_form( $slug ) { return (object) array( "post_name" => $slug, "post_content" => $slug ); } } }
namespace {
function parse_blocks( $content ) { $f = json_decode( ' . var_export( (string) json_encode( $fixtures ), true ) . ', true ); return $f[ $content ]; }
function render_block( $block ) { return json_encode( $block ); }
function wp_enqueue_script_module( $id ) {}
}
'
	);
	register_shutdown_function( static function () use ( $stubs ) { @unlink( $stubs ); } ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged

	/** What the page prints for a block that links the saved form `$slug`: the tree handed to render_block(). */
	function rendered_tree( string $slug ): array {
		global $harness, $stubs;
		$file = tempnam( sys_get_temp_dir(), 'sgsat' );
		file_put_contents(
			$file,
			json_encode(
				array(
					'formId'       => $slug,
					'formIsLinked' => true,
				)
			)
		);
		$cmd = escapeshellarg( PHP_BINARY ) . ' -d auto_prepend_file=' . escapeshellarg( $stubs ) . ' ' . escapeshellarg( $harness ) . ' --slug sgs/form --attrs-file ' . escapeshellarg( $file ) . ' 2>&1';
		$out = (string) shell_exec( $cmd );
		unlink( $file );
		$decoded = json_decode( $out, true );
		if ( ! is_array( $decoded ) || empty( $decoded['ok'] ) ) {
			fwrite( STDERR, "harness failed: $out\n" );
			exit( 1 );
		}
		return (array) json_decode( trim( (string) $decoded['html'] ), true );
	}

	// The receiver, with the WordPress calls it makes.
	define( 'ABSPATH', __DIR__ . '/' );
	define( 'HOUR_IN_SECONDS', 3600 );
	$transients = array();
	function get_transient( $k ) { global $transients; return $transients[ $k ] ?? false; }
	function set_transient( $k, $v, $e = 0 ) { global $transients; $transients[ $k ] = $v; return true; }
	function sanitize_key( $k ) { return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $k ) ); }
	function sanitize_text_field( $v ) { return trim( (string) $v ); }
	function wp_unslash( $v ) { return $v; }
	function absint( $v ) { return abs( (int) $v ); }
	function __( $s, $d = '' ) { return $s; }
	function is_wp_error( $v ) { return $v instanceof \WP_Error; }
	function is_user_logged_in() { return false; }
	function parse_blocks( $content ) { global $fixtures; return $fixtures[ $content ]; }
	class WP_Error {
		public $code;
		public function __construct( $code, $message = '', $data = array() ) { $this->code = $code; }
	}
	class WP_REST_Response {
		public $data;
		public function __construct( $data, $status = 200 ) { $this->data = $data; }
	}
	class WP_REST_Request {
		private $params;
		public function __construct( array $params ) { $this->params = $params; }
		public function get_param( $k ) { return $this->params[ $k ] ?? null; }
	}
	eval( 'namespace SGS\Blocks; class Sgs_Block_CPTs { public static function resolve_form( $slug ) { global $fixtures; return isset( $fixtures[ $slug ] ) ? (object) array( "post_name" => $slug, "post_content" => $slug ) : null; } }' );
	require dirname( __DIR__, 2 ) . '/includes/forms/class-form-rest-submission.php';

	/** Send one field to the saved form `$slug`; returns 'ok' or the error code. */
	function send( string $slug ): string {
		$result = \SGS\Blocks\Forms\Form_REST_Submission::handle_submit(
			new WP_REST_Request(
				array(
					'formId' => $slug,
					'fields' => array( 'name' => 'A' ),
				)
			)
		);
		return $result instanceof WP_Error ? $result->code : 'ok';
	}

	/** Record one assertion. */
	function check( string $label, bool $ok ): void {
		global $failed;
		echo ( $ok ? 'ok   ' : 'FAIL ' ) . $label . "\n";
		if ( ! $ok ) {
			++$failed;
		}
	}

	$boxed = rendered_tree( 'boxed' );
	$form  = $boxed['innerBlocks'][0]['innerBlocks'][0]['attrs'] ?? array();
	check( 'block: a form two boxes deep takes the saved name', 'boxed' === ( $form['formId'] ?? '' ) && false === ( $form['formIsLinked'] ?? null ) );
	check( 'block: the boxes round the form are kept', 'sgs/container' === ( $boxed['blockName'] ?? '' ) && 'sgs/container' === ( $boxed['innerBlocks'][0]['blockName'] ?? '' ) );
	$bare = rendered_tree( 'bare' );
	check( 'block: a form with no box still takes the saved name', 'bare' === ( $bare['attrs']['formId'] ?? '' ) );

	// Each send starts with no 24-hour note: nothing but the saved post can answer for the form.
	check( 'receiver: a boxed form is accepted with no 24-hour note', 'ok' === send( 'boxed' ) );
	$last = \SGS\Blocks\Forms\Form_Processor::$last;
	check( 'receiver: the notification address and name come from the boxed form', 'desk@example.test' === ( $last['email_settings']['notifyEmail'] ?? '' ) && 'Application' === ( $last['form_name'] ?? '' ) );
	set_transient( 'sgs_form_config_boxed', array( 'requireLogin' => true ) );
	check( 'receiver: a boxed form is accepted with the 24-hour note present', 'ok' === send( 'boxed' ) );
	check( 'receiver: the rate limit comes from the boxed form', 'rate_limit_exceeded' === send( 'boxed' ) );
	check( 'receiver: a form with no box is still accepted', 'ok' === send( 'bare' ) );
	check( 'receiver: a boxed form that needs sign-in refuses a visitor', 'login_required' === send( 'boxed-login' ) );
	check( 'receiver: a post with no form still answers 503', 'form_config_unavailable' === send( 'no-form' ) );

	exit( $failed ? 1 : 0 );
}
