<?php
/**
 * Standalone test: the form's step layout, step counter, required-mark and label colours, saved-notice typography,
 * step-button icon, buttons-row note and space-between alignment, plus the file field's native look. Each setting has
 * a negative control (unset prints nothing new) and a positive case. Runs the real render.php files through the QA
 * render harness in a child process.
 *
 * Run: php tests/php/run-form-round3-standalone.php
 * Exit 0 all pass, 1 any failure.
 */

$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
$failed  = 0;

$stubs = tempnam( sys_get_temp_dir(), 'sgsst' );
file_put_contents(
	$stubs,
	'<?php
if ( ! defined( "DAY_IN_SECONDS" ) ) { define( "DAY_IN_SECONDS", 86400 ); }
if ( ! function_exists( "set_transient" ) ) { function set_transient( $k, $v, $e = 0 ) { return true; } }
if ( ! function_exists( "wp_interactivity_state" ) ) { function wp_interactivity_state( $ns = "", $s = array() ) { return array(); } }
if ( ! function_exists( "rest_url" ) ) { function rest_url( $p = "" ) { return "https://example.test/wp-json/" . $p; } }
if ( ! function_exists( "wp_create_nonce" ) ) { function wp_create_nonce( $a = -1 ) { return "nonce"; } }
'
);
register_shutdown_function( static function () use ( $stubs ) { @unlink( $stubs ); } ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged

/**
 * Render a block through the harness.
 *
 * @param string $slug    Block slug.
 * @param array  $attrs   Attributes.
 * @param string $content Rendered InnerBlocks HTML.
 * @param bool   $steps   Give the block two sgs/form-step inner blocks (a multi-step form).
 * @return array{html: string, css: string}
 */
function render_block_case( string $slug, array $attrs, string $content = '', bool $steps = false ): array {
	global $harness, $stubs;
	$file  = tempnam( sys_get_temp_dir(), 'sgsat' );
	$inner = tempnam( sys_get_temp_dir(), 'sgsib' );
	file_put_contents( $file, json_encode( (object) $attrs ) );
	file_put_contents(
		$inner,
		json_encode(
			$steps
				? array(
					array( 'name' => 'sgs/form-step', 'attributes' => array( 'label' => 'About you' ), 'html' => '' ),
					array( 'name' => 'sgs/form-step', 'attributes' => array( 'label' => 'Review' ), 'html' => '' ),
				)
				: array()
		)
	);
	$cmd = escapeshellarg( PHP_BINARY ) . ' -d auto_prepend_file=' . escapeshellarg( $stubs ) . ' ' . escapeshellarg( $harness )
		. ' --slug ' . escapeshellarg( $slug ) . ' --attrs-file ' . escapeshellarg( $file )
		. ' --inner-blocks-file ' . escapeshellarg( $inner )
		. ( '' !== $content ? ' --content ' . escapeshellarg( $content ) : '' ) . ' 2>&1';
	$out = (string) shell_exec( $cmd );
	unlink( $file );
	unlink( $inner );
	$decoded = json_decode( $out, true );
	if ( ! is_array( $decoded ) || empty( $decoded['ok'] ) ) {
		fwrite( STDERR, "harness failed for $slug: $out\n" );
		exit( 1 );
	}
	return array(
		'html' => (string) $decoded['html'],
		'css'  => (string) $decoded['css'],
	);
}

/**
 * Record one assertion.
 *
 * @param string $label Case name.
 * @param bool   $ok    Result.
 */
function check( string $label, bool $ok ): void {
	global $failed;
	echo ( $ok ? 'ok   ' : 'FAIL ' ) . $label . "\n";
	if ( ! $ok ) {
		++$failed;
	}
}

$uid = '\.sgs-form-[0-9a-f]{8}';

// --- Negative control: an untouched multi-step form prints none of the new markup or CSS.
$base = render_block_case( 'sgs/form', array( 'formId' => 'f1', 'savedProgress' => true ), '', true );
foreach ( array( 'sgs-form--stepper-inline', 'sgs-form__step-counter', 'sgs-form__status-row', 'sgs-form__actions-note', 'sgs-form__button--has-icon', 'sgs-form__button-icon', 'stepCounterLabel' ) as $needle ) {
	check( "unset: no $needle in the HTML", false === strpos( $base['html'], $needle ) );
}
foreach ( array( 'sgs-form-field__required', 'sgs-form-field__label', 'sgs-form__step-counter', 'sgs-form__saved-notice', 'button-icon', 'has-icon', 'actions-note' ) as $needle ) {
	check( "unset: no $needle in the CSS", false === strpos( $base['css'], $needle ) );
}
check( 'unset: the saved notice sits alone, not in a row', 1 === preg_match( '/<p class="sgs-form__saved-notice">/', $base['html'] ) );

// --- stepLayout.
$inline = render_block_case( 'sgs/form', array( 'formId' => 'f1', 'stepLayout' => 'inline' ), '', true );
check( 'stepLayout inline: root class', 1 === preg_match( '/class="[^"]*\bsgs-form--stepper-inline\b/', $inline['html'] ) );
$stacked = render_block_case( 'sgs/form', array( 'formId' => 'f1', 'stepLayout' => 'stacked' ), '', true );
check( 'stepLayout stacked: no class', false === strpos( $stacked['html'], 'sgs-form--stepper-inline' ) );

// --- stepCounter.
$counter = render_block_case(
	'sgs/form',
	array(
		'formId'                     => 'f1',
		'stepCounter'                => true,
		'stepCounterLabel'           => 'Step %1$d of %2$d',
		'stepCounterColour'          => '#0A7EA8',
		'stepCounterFontSize'        => array( 'desktop' => 13 ),
		'stepCounterFontWeight'      => '700',
		'stepCounterTextTransform'   => 'uppercase',
		'stepCounterLetterSpacing'   => array( 'desktop' => 0.12 ),
		'savedProgress'              => true,
		'savedNoticeFontSize'        => array( 'desktop' => 15 ),
	),
	'',
	true
);
check( 'counter on: span with the Interactivity text binding and the first-step text', false !== strpos( $counter['html'], '<span class="sgs-form__step-counter" data-wp-text="state.stepCounterText">Step 1 of 2</span>' ) );
check( 'counter on: one row holds the counter then the saved notice', 1 === preg_match( '/<div class="sgs-form__status-row"><span class="sgs-form__step-counter"[^>]*>[^<]*<\/span><p class="sgs-form__saved-notice">.*?<\/p>\s*<\/div>/s', $counter['html'] ) );
check( 'counter on: the wording rides in the context', false !== strpos( $counter['html'], 'stepCounterLabel' ) );
check( 'counter on: colour rule', 1 === preg_match( '/' . $uid . ' \.sgs-form__step-counter\{color:#0A7EA8;\}/i', $counter['css'] ) );
check(
	'counter on: typography rules',
	false !== strpos( $counter['css'], '.sgs-form__step-counter{font-weight:700;text-transform:uppercase;}' )
	&& 1 === preg_match( '/' . $uid . ' \.sgs-form__step-counter\{font-size:13px;letter-spacing:0\.12em;\}/', $counter['css'] )
);
check( 'saved notice typography rule', 1 === preg_match( '/' . $uid . ' \.sgs-form__saved-notice\{[^}]*font-size:15px/', $counter['css'] ) );
$custom = render_block_case( 'sgs/form', array( 'formId' => 'f1', 'stepCounter' => true, 'stepCounterLabel' => 'Page %1$d / %2$d' ), '', true );
check( 'counter wording is the author\'s', false !== strpos( $custom['html'], '>Page 1 / 2</span>' ) );
$single = render_block_case( 'sgs/form', array( 'formId' => 'f1', 'stepCounter' => true ) );
check( 'counter on a single-step form prints nothing', false === strpos( $single['html'], 'sgs-form__step-counter' ) );

// --- requiredMarkColour and labelColour.
$colours = render_block_case( 'sgs/form', array( 'formId' => 'f1', 'requiredMarkColour' => '#C8412B', 'labelColour' => 'ink' ) );
check( 'required mark colour rule', 1 === preg_match( '/' . $uid . ' \.sgs-form-field__required\{color:#C8412B;\}/i', $colours['css'] ) );
check( 'label colour rule resolves a slug to a var()', 1 === preg_match( '/' . $uid . ' \.sgs-form-field__label\{color:var\(--wp--preset--color--ink, currentColor\);\}/', $colours['css'] ) );
$brand = render_block_case( 'sgs/form', array( 'formId' => 'f1', 'requiredMarkColour' => 'brand-blue' ) );
check( 'required mark slug becomes a var()', false !== strpos( $brand['css'], '.sgs-form-field__required{color:var(--wp--preset--color--brand-blue, currentColor);}' ) );

// --- navIcon.
$icon = render_block_case( 'sgs/form', array( 'formId' => 'f1', 'navIcon' => 'arrow-right', 'navIconSize' => 20, 'navIconGap' => 12 ), '', true );
check( 'navIcon: submit prints the icon after the label', 1 === preg_match( '/sgs-form__button--submit[^"]*sgs-form__button--has-icon".*?>\s*Submit<span class="sgs-form__button-icon" aria-hidden="true">(?:<!--.*?-->)?<svg/s', $icon['html'] ) );
check( 'navIcon: next prints the icon after the label', 1 === preg_match( '/sgs-form__button--next sgs-form__button--has-icon".*?>\s*Next<span class="sgs-form__button-icon"/s', $icon['html'] ) );
check( 'navIcon: previous prints the icon before the label', 1 === preg_match( '/sgs-form__button--prev sgs-form__button--has-icon".*?>\s*<span class="sgs-form__button-icon" aria-hidden="true">(?:<!--.*?-->)?<svg.*?<\/svg><\/span>Previous/s', $icon['html'] ) );
check( 'navIcon: size and gap rules', false !== strpos( $icon['css'], '.sgs-form__button-icon{width:20px;height:20px;}' ) && false !== strpos( $icon['css'], '.sgs-form__button--has-icon{gap:12px;}' ) );
$unknown = render_block_case( 'sgs/form', array( 'formId' => 'f1', 'navIcon' => 'no-such-icon' ), '', true );
check( 'navIcon: an unknown slug prints nothing', false === strpos( $unknown['html'], 'has-icon' ) && false === strpos( $unknown['css'], 'button-icon' ) );

// --- navIconSvg: a custom drawing in the Lucide icon's place (the harness's wp_kses is a pass-through, so the sanitising itself is wp_kses with sgs_svg_kses_allowed_tags(), the allowlist sgs/button's iconSvg uses).
$custom = render_block_case( 'sgs/form', array( 'formId' => 'f1', 'navIconSvg' => '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor"/></svg>', 'navIcon' => 'arrow-right', 'navIconSize' => 16, 'navIconStrokeWidth' => 2.2 ), '', true );
check( 'navIconSvg: submit prints the custom drawing after the label', 1 === preg_match( '/sgs-form__button--submit[^"]*sgs-form__button--has-icon".*?>\s*Submit<span class="sgs-form__button-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/s', $custom['html'] ) );
check( 'navIconSvg: it wins over the Lucide slug', false !== strpos( $custom['html'], 'M5 12h14M13 6l6 6-6 6' ) && false === strpos( $custom['html'], 'arrow-right' ) );
check( 'navIconSvg: size and stroke rules print for it', false !== strpos( $custom['css'], '.sgs-form__button-icon{width:16px;height:16px;}' ) && false !== strpos( $custom['css'], 'stroke-width:2.2' ) );
$none = render_block_case( 'sgs/form', array( 'formId' => 'f1' ), '', true );
check( 'navIconSvg: unset prints no icon', false === strpos( $none['html'], 'has-icon' ) );

// --- The Submit button's icon circle (submitIconPosition, submitIconColour, submitIconBackground, submitIconShapeSize): opt-in with no stored default, because render.php hashes the attributes into the form's scope class, so a default would rename every saved form's class.
$manifest = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/form/block.json' ), true );
foreach ( array( 'submitIconPosition', 'submitIconColour', 'submitIconBackground', 'submitIconShapeSize', 'navIconSvg' ) as $key ) {
	check( "submit icon: $key is declared with no default", isset( $manifest['attributes'][ $key ] ) && ! array_key_exists( 'default', $manifest['attributes'][ $key ] ) );
}
$plain = render_block_case( 'sgs/form', array( 'formId' => 'f1', 'submitLabel' => 'Send', 'navIcon' => 'arrow-right', 'navIconSize' => 20, 'submitBackground' => 'accent', 'submitPadding' => array( 'top' => '10px', 'right' => '20px', 'bottom' => '10px', 'left' => '20px' ) ) );
check( 'submit icon unset: the form scope class is the one saved forms already carry', false !== strpos( $plain['css'], '.sgs-form-47d9e442 ' ) );
check( 'submit icon unset: no circle, no colour rule, the icon stays after the label', false === strpos( $plain['css'], 'submit-icon-shape-size' ) && false === strpos( $plain['css'], '.sgs-form__button--submit .sgs-form__button-icon' ) && 1 === preg_match( '/Send\s*<span class="sgs-form__button-icon"/', $plain['html'] ) );
$circ_attrs = array( 'formId' => 'f1', 'submitLabel' => 'Send', 'navIcon' => 'arrow-right', 'navIconSize' => 16, 'navIconGap' => '10px', 'submitIconColour' => 'mm-paper', 'submitIconBackground' => 'mm-cocoa', 'submitIconShapeSize' => array( 'desktop' => 32, 'tablet' => 28, 'mobile' => 24 ) );
$circ       = render_block_case( 'sgs/form', $circ_attrs, '', true );
$sub        = '\.sgs-form-[0-9a-f]{8} \.sgs-form__button--submit';
check( 'submit icon: the circle is round, sized by the per-device variable, filled and centred', 1 === preg_match( '/' . $sub . ' \.sgs-form__button-icon\{display:inline-flex;[^}]*border-radius:50%;width:var\(--sgs-form-submit-icon-shape-size,calc\(16px\*1\.8\)\);height:var\(--sgs-form-submit-icon-shape-size,calc\(16px\*1\.8\)\);background-color:var\(--wp--preset--color--mm-cocoa/', $circ['css'] ) );
check( 'submit icon: the diameter is set per device', 1 === preg_match( '/' . $sub . '\{--sgs-form-submit-icon-shape-size:32px;/', $circ['css'] ) && 1 === preg_match( '/max-width:1023\.98px\)\{[^}]*' . $sub . '\{--sgs-form-submit-icon-shape-size:28px;/', $circ['css'] ) && 1 === preg_match( '/max-width:767\.98px\)\{[^}]*' . $sub . '\{--sgs-form-submit-icon-shape-size:24px;/', $circ['css'] ) );
check( 'submit icon: the glyph keeps navIconSize inside the circle and takes the icon colour', 1 === preg_match( '/' . $sub . ' \.sgs-form__button-icon svg\{width:16px;height:16px;/', $circ['css'] ) && 1 === preg_match( '/' . $sub . ' \.sgs-form__button-icon\{color:var\(--wp--preset--color--mm-paper/', $circ['css'] ) );
check( 'submit icon: the form draws no hover-slide rules (its icon takes no motion)', false === strpos( $circ['css'], 'data-sgs-mc' ) && false === strpos( $circ['css'], 'sgs-icon-glyph' ) );
check( 'submit icon: Next and Previous keep the plain icon (the circle is scoped to Submit)', 0 === preg_match( '/sgs-form__button--(next|prev)[^{]*\{[^}]*border-radius:50%/', $circ['css'] ) );
check( 'submit icon: a colour with no circle prints the colour and no circle', false === strpos( render_block_case( 'sgs/form', array( 'formId' => 'f1', 'navIcon' => 'arrow-right', 'submitIconColour' => '#fff' ) )['css'], 'border-radius:50%' ) );
check( 'submit icon: a circle size with no fill draws the round box only', false !== strpos( render_block_case( 'sgs/form', array( 'formId' => 'f1', 'navIcon' => 'arrow-right', 'submitIconShapeSize' => array( 'desktop' => 30 ) ) )['css'], 'border-radius:50%' ) );
$front = render_block_case( 'sgs/form', array( 'formId' => 'f1', 'submitLabel' => 'Send', 'navIcon' => 'arrow-right', 'submitIconPosition' => 'before' ) );
check( 'submit icon before: the icon prints ahead of the label', 1 === preg_match( '/sgs-form__button--has-icon"[^>]*>\s*<span class="sgs-form__button-icon"[^>]*>.*?<\/span>\s*Send\s*<\/button>/s', $front['html'] ) );
check( 'submit icon after (the default) is not changed by the setting being absent', 1 === preg_match( '/Send\s*<span class="sgs-form__button-icon"/', $plain['html'] ) );
check( 'submit icon: with no icon at all the settings print nothing', false === strpos( render_block_case( 'sgs/form', array( 'formId' => 'f1', 'submitIconBackground' => 'x', 'submitIconPosition' => 'before' ) )['css'], 'submit-icon-shape-size' ) );

// --- actionsNote and submitAlign space-between.
$note = render_block_case(
	'sgs/form',
	array( 'formId' => 'f1', 'actionsNote' => 'Takes about <b>5 minutes</b> · Your progress saves automatically', 'submitAlign' => 'space-between', 'helpTextFontSize' => array( 'desktop' => 14 ) ),
	'',
	true
);
check( 'note: first inside the actions row, hidden after step one', false !== strpos( $note['html'], '<div class="sgs-form__actions"><span class="sgs-form__actions-note" data-wp-bind--hidden="!state.isFirstStep">Takes about <b>5 minutes</b> · Your progress saves automatically</span>' ) );
check( 'note: space-between row', false !== strpos( $note['css'], '.sgs-form__actions{justify-content:space-between;}' ) );
check( 'note: shares the help-text typography', 1 === preg_match( '/\.sgs-form-field__help, \.sgs-form-[0-9a-f]{8} \.sgs-form-field__file-hint, \.sgs-form-[0-9a-f]{8} \.sgs-form__actions-note\{[^}]*font-size:14px/', $note['css'] ) );
$every = render_block_case( 'sgs/form', array( 'formId' => 'f1', 'actionsNote' => 'Hello', 'actionsNoteFirstStepOnly' => false ), '', true );
check( 'note on every step: no hidden binding', false !== strpos( $every['html'], '<span class="sgs-form__actions-note">Hello</span>' ) );
// The note's own colour, type, space after it and widest size (R242): opt-in, the help text keeps its own type.
$own_note = render_block_case(
	'sgs/form',
	array(
		'formId'                 => 'f1',
		'actionsNote'            => 'Takes about 5 minutes',
		'helpTextFontSize'       => array( 'desktop' => 13 ),
		'actionsNoteColour'      => '#5E6873',
		'actionsNoteFontSize'    => array( 'desktop' => 15 ),
		'actionsNoteLineHeight'  => array( 'desktop' => 1.5 ),
		'actionsNoteFontFamily'  => 'Source Sans 3',
		'actionsNoteMarginRight' => array( 'desktop' => 0 ),
		'actionsNoteMaxWidth'    => array( 'desktop' => 420, 'tablet' => '60%' ),
	),
	'',
	true
);
check( 'own note: colour rule on the note alone', 1 === preg_match( '/' . $uid . ' \.sgs-form__actions-note\{color:#5E6873;\}/i', $own_note['css'] ) );
check( 'own note: type rule on the note alone', 1 === preg_match( '/' . $uid . ' \.sgs-form__actions-note\{[^}]*font-size:15px[^}]*\}/', $own_note['css'] ) && 1 === preg_match( '/' . $uid . ' \.sgs-form__actions-note\{[^}]*line-height:1\.5/', $own_note['css'] ) && false !== strpos( $own_note['css'], 'Source Sans 3' ) );
check( 'own note: it follows the help-text rule, so its size wins on the same selector', strpos( $own_note['css'], 'font-size:15px' ) > strpos( $own_note['css'], 'font-size:13px' ) );
check( 'own note: the fields\' help text keeps the help-text size (13px), not the note\'s', 1 === preg_match( '/\.sgs-form-field__help, [^{]*\{[^}]*font-size:13px/', $own_note['css'] ) );
check( 'own note: space after it and widest size', false !== strpos( $own_note['css'], '.sgs-form__actions-note{margin-right:0px;}' ) && false !== strpos( $own_note['css'], '.sgs-form__actions-note{max-width:420px;}' ) && false !== strpos( $own_note['css'], 'max-width:60%' ) );
$plain_note = render_block_case( 'sgs/form', array( 'formId' => 'f1', 'actionsNote' => 'Takes about 5 minutes', 'helpTextFontSize' => array( 'desktop' => 13 ) ), '', true );
check( 'plain note: none of the note\'s own rules print', false === strpos( $plain_note['css'], 'margin-right' ) && false === strpos( $plain_note['css'], 'max-width' ) && 1 !== preg_match( '/' . $uid . ' \.sgs-form__actions-note\{color/', $plain_note['css'] ) );
$note_attrs = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/form/block.json' ), true )['attributes'];
$note_new   = array_filter( array_keys( $note_attrs ), static fn( $k ) => 0 === strpos( $k, 'actionsNote' ) && ! in_array( $k, array( 'actionsNote', 'actionsNoteHidden', 'actionsNoteFirstStepOnly' ), true ) );
check( 'the note\'s own settings are opt-in: none declares a block.json default, so a saved form\'s scope class (a hash of its attributes) is unchanged', count( $note_new ) >= 20 && array() === array_filter( $note_new, static fn( $k ) => array_key_exists( 'default', $note_attrs[ $k ] ) ) );
$no_note = render_block_case( 'sgs/form', array( 'formId' => 'f1', 'helpTextFontSize' => array( 'desktop' => 14 ) ), '', true );
check( 'no note: help-text rule is unchanged', false === strpos( $no_note['css'], 'actions-note' ) );

// --- File field native look.
$dashed = render_block_case( 'sgs/form-field-file', array( 'fieldName' => 'cv', 'label' => 'CV' ) );
check( 'file default: drag-drop label, focus-source class, no native class', false !== strpos( $dashed['html'], 'sgs-form-field__file-label' ) && false !== strpos( $dashed['html'], 'sgs-focus-source' ) && false === strpos( $dashed['html'], '--native' ) && false === strpos( $dashed['html'], 'sgs-form-field__input' ) );
$native = render_block_case( 'sgs/form-field-file', array( 'fieldName' => 'cv', 'label' => 'CV', 'zoneStyle' => 'native' ) );
check( 'file native: zone class', false !== strpos( $native['html'], 'class="sgs-form-field__file-zone sgs-form-field__file-zone--native"' ) );
check( 'file native: input takes the field class and its own focus ring', false !== strpos( $native['html'], 'class="sgs-form-field__file-input sgs-form-field__input"' ) && false === strpos( $native['html'], 'sgs-focus-source' ) );
check( 'file native: no drag-drop label', false === strpos( $native['html'], 'sgs-form-field__file-label' ) && false === strpos( $native['html'], 'Drag a file here' ) );

// --- Form: the file-label colours also paint a native file input; other forms are unchanged.
$native_content = '<div class="sgs-form-field__file-zone sgs-form-field__file-zone--native"><input type="file" class="sgs-form-field__file-input sgs-form-field__input"></div>';
$file_attrs     = array( 'formId' => 'f1', 'fileLabelBorderColour' => '#0A7EA866', 'fileLabelBackgroundColour' => '#F4F9FB' );
$with_native    = render_block_case( 'sgs/form', $file_attrs, $native_content );
$without        = render_block_case( 'sgs/form', $file_attrs );
check( 'native file: border and background colours reach the input', 1 === preg_match( '/' . $uid . ' \.sgs-form-field__file-zone--native \.sgs-form-field__file-input\{border-color:#0A7EA866;\}/i', $with_native['css'] ) && 1 === preg_match( '/' . $uid . ' \.sgs-form-field__file-zone--native \.sgs-form-field__file-input\{background-color:#F4F9FB\}/i', $with_native['css'] ) );
check( 'no native file: the label selectors only', false === strpos( $without['css'], 'file-zone--native' ) && false !== strpos( $without['css'], '.sgs-form-field__file-label{' ) );

// --- The built-in Submit button's markup is byte-for-byte what it was before sendingLabel: with no sending words the label sits
// between the same whitespace as the single echo the block printed (no tabs added by the swap's if / else).
$submit_plain = render_block_case( 'sgs/form', array( 'formId' => 'f1' ) );
check( 'unset sendingLabel: the label is bare between the button\'s own tabs', 1 === preg_match( '/>\n\t\t\tSubmit\t\t<\/button>/', $submit_plain['html'] ) );
$submit_words = render_block_case( 'sgs/form', array( 'formId' => 'f1', 'submitLabel' => 'Send message' ) );
check( 'unset sendingLabel: a worded label is bare too, with no resting / sending spans', 1 === preg_match( '/>\n\t\t\tSend message\t\t<\/button>/', $submit_words['html'] ) && false === strpos( $submit_words['html'], 'button-label--sending' ) );
$submit_swap = render_block_case( 'sgs/form', array( 'formId' => 'f1', 'submitLabel' => 'Send message', 'sendingLabel' => 'Sending' ) );
check( 'sendingLabel set: the resting and sending words are the two spans', false !== strpos( $submit_swap['html'], 'sgs-form__button-label--resting">Send message</span><span class="sgs-form__button-label sgs-form__button-label--sending">Sending</span>' ) );

exit( $failed ? 1 : 0 );
