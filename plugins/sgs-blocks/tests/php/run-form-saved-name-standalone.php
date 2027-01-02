<?php
/**
 * Standalone test: the form inside a saved form is found wherever it stands in it (Spec 42 §2). The block names it with
 * the saved form's slug and keeps the box round it; the submit handler reads that same block's sign-in, rate limit and
 * notification settings. A second form keeps its own id, a link to another saved form is left as it is, and a link back
 * to a form being rendered is switched off so the page ends. Runs the real render.php through the QA render harness and
 * the real receiver with stubs.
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

	/** A form block that links the saved form `$slug`, as the picker saves it. */
	function link_to( string $slug ): array {
		return block_of( 'sgs/form', array( 'formId' => $slug, 'formIsLinked' => true ) );
	}

	$second_attrs              = array_merge( $form_attrs, array( 'formId' => 'form-9z9z9z9z', 'rateLimit' => 9, 'notifyEmail' => 'other@example.test' ) );
	$fixtures['two']           = array( block_of( 'sgs/form', $form_attrs ), block_of( 'sgs/container', array(), array( block_of( 'sgs/form', $second_attrs ) ) ) );
	$fixtures['link-boxed']    = array( block_of( 'sgs/container', array(), array( link_to( 'bare' ) ) ) );
	$fixtures['link-then-own'] = array( block_of( 'sgs/container', array(), array( link_to( 'bare' ) ) ), block_of( 'sgs/form', array_merge( $form_attrs, array( 'requireLogin' => true ) ) ) );
	$fixtures['self-second']   = array( block_of( 'sgs/form', $form_attrs ), block_of( 'sgs/container', array(), array( link_to( 'self-second' ) ) ) );
	$fixtures['self-twice']    = array( link_to( 'self-twice' ), link_to( 'self-twice' ) );
	$fixtures['ring-a']        = array( link_to( 'ring-b' ) );
	$fixtures['ring-b']        = array( link_to( 'ring-a' ) );
	$fixtures['case']          = array( link_to( 'Case' ) );
	// `savedModalLinks` stands for a saved modal's own content: a link the parsed blocks of this form never hold.
	$fixtures['modal-back']    = array( block_of( 'sgs/modal', array( 'savedModalLinks' => 'modal-back' ) ) );

	// render.php, the saved-form path: parse_blocks() gives the fixture and render_block() prints the block tree it got.
	$stubs = tempnam( sys_get_temp_dir(), 'sgsst' );
	file_put_contents(
		$stubs,
		'<?php
namespace SGS\Blocks { class Sgs_Block_CPTs { public static function resolve_form( $slug ) { $slug = strtolower( $slug ); return (object) array( "post_name" => $slug, "post_content" => $slug ); } } }
namespace {
function parse_blocks( $content ) { $f = json_decode( ' . var_export( (string) json_encode( $fixtures ), true ) . ', true ); return $f[ $content ]; }
function sgs_test_nested( $b ) {
	static $depth = 0;
	if ( "sgs/form" === $b["blockName"] && ! empty( $b["attrs"]["formIsLinked"] ) ) {
		if ( ++$depth > 6 ) { fwrite( STDOUT, "LOOP" ); exit( 1 ); }
		$attributes = $b["attrs"]; $content = ""; $block = null;
		ob_start(); include ' . var_export( dirname( __DIR__, 2 ) . '/src/blocks/form/render.php', true ) . '; ob_end_clean();
		--$depth;
	}
	if ( "sgs/modal" === $b["blockName"] ) {
		sgs_test_nested( array( "blockName" => "sgs/form", "attrs" => array( "formId" => $b["attrs"]["savedModalLinks"], "formIsLinked" => true ), "innerBlocks" => array() ) );
	}
	foreach ( $b["innerBlocks"] as $inner ) { sgs_test_nested( $inner ); }
}
function render_block( $block ) { sgs_test_nested( $block ); return json_encode( $block ) . "\n"; }
function wp_enqueue_script_module( $id ) {}
}
'
	);
	register_shutdown_function( static function () use ( $stubs ) { @unlink( $stubs ); } ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged

	/**
	 * What the page prints for a block that links the saved form `$slug`: the trees handed to render_block(), one per
	 * top-level block. Each link in them is rendered in turn, as WordPress would; null when the page never ends.
	 */
	function rendered_trees( string $slug ): ?array {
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
			fwrite( STDERR, 'harness failed: ' . substr( $out, 0, 500 ) . "\n" );
			return null;
		}
		return array_map( static fn( $line ) => (array) json_decode( $line, true ), explode( "\n", trim( (string) $decoded['html'] ) ) );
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
	function wp_salt( $scheme = '' ) { return 'test-salt'; }
	require dirname( __DIR__, 2 ) . '/includes/forms/class-form-mailer.php';
	require dirname( __DIR__, 2 ) . '/includes/forms/class-form-upload.php';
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

	$boxed = rendered_trees( 'boxed' )[0] ?? array();
	$form  = $boxed['innerBlocks'][0]['innerBlocks'][0]['attrs'] ?? array();
	check( 'block: a form two boxes deep takes the saved name', 'boxed' === ( $form['formId'] ?? '' ) && false === ( $form['formIsLinked'] ?? null ) );
	check( 'block: the boxes round the form are kept', 'sgs/container' === ( $boxed['blockName'] ?? '' ) && 'sgs/container' === ( $boxed['innerBlocks'][0]['blockName'] ?? '' ) );
	$bare = rendered_trees( 'bare' )[0] ?? array();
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

	// A file goes with a form only when the visitor holds the proof they uploaded it.
	$upload  = \SGS\Blocks\Forms\Form_Upload::class;
	$receive = static function ( array $ids, $tokens ): string {
		global $transients;
		$transients = array();
		$result     = \SGS\Blocks\Forms\Form_REST_Submission::handle_submit( new WP_REST_Request( array( 'formId' => 'bare', 'fields' => array( 'name' => 'A' ), 'fileIds' => $ids, 'fileTokens' => $tokens ) ) );
		return $result instanceof WP_Error ? $result->code : 'ok';
	};
	check( 'receiver: a file with its own token is accepted', 'ok' === $receive( array( 7 ), array( $upload::token( 7 ) ) ) );
	check( 'receiver: a file with no token is refused', 'file_not_recognised' === $receive( array( 7 ), array() ) );
	check( "receiver: another file's token is refused", 'file_not_recognised' === $receive( array( 8 ), array( $upload::token( 7 ) ) ) );
	check( 'receiver: one unproved file refuses the whole form', 'file_not_recognised' === $receive( array( 7, 8 ), array( $upload::token( 7 ), 'x' ) ) );
	check( 'receiver: a token that is not text is refused', 'file_not_recognised' === $receive( array( 7 ), array( array( $upload::token( 7 ) ) ) ) );
	$transients = array();

	$two    = rendered_trees( 'two' );
	$first  = $two[0]['attrs'] ?? array();
	$second = $two[1]['innerBlocks'][0]['attrs'] ?? array();
	check( 'block: of two forms the first takes the saved name', 'two' === ( $first['formId'] ?? '' ) );
	check( 'block: the second form keeps its own stored id and settings', $second === $second_attrs );
	check( 'receiver: of two forms the first answers', 'ok' === send( 'two' ) && 'desk@example.test' === ( \SGS\Blocks\Forms\Form_Processor::$last['email_settings']['notifyEmail'] ?? '' ) );

	$link = rendered_trees( 'link-boxed' )[0]['innerBlocks'][0]['attrs'] ?? array();
	check( 'block: a boxed link to another saved form is left as it is', array( 'formId' => 'bare', 'formIsLinked' => true ) === $link );
	check( 'receiver: a post holding only a link has no form of its own', 'form_config_unavailable' === send( 'link-boxed' ) );

	$mixed = rendered_trees( 'link-then-own' );
	check( 'block: a link ahead of the form is left alone and the form takes the saved name', array( 'formId' => 'bare', 'formIsLinked' => true ) === ( $mixed[0]['innerBlocks'][0]['attrs'] ?? null ) && 'link-then-own' === ( $mixed[1]['attrs']['formId'] ?? '' ) );
	check( 'receiver: the settings come from the form, not the link ahead of it', 'login_required' === send( 'link-then-own' ) );

	$self = rendered_trees( 'self-second' );
	check( 'block: a second form linked to its own post ends, its link switched off', null !== $self && false === ( $self[1]['innerBlocks'][0]['attrs']['formIsLinked'] ?? null ) );
	$twice = rendered_trees( 'self-twice' );
	check( 'block: two outermost links to their own post are both switched off', null !== $twice && false === ( $twice[0]['attrs']['formIsLinked'] ?? null ) && false === ( $twice[1]['attrs']['formIsLinked'] ?? null ) );
	check( 'block: two saved forms that link each other end', null !== rendered_trees( 'ring-a' ) );
	check( 'block: a link to its own post in another letter case ends', null !== rendered_trees( 'case' ) );
	check( 'block: a saved modal that links back to the form ends', null !== rendered_trees( 'modal-back' ) );

	exit( $failed ? 1 : 0 );
}
