<?php
/**
 * Server-side render for File Upload Field block.
 *
 * allowedTypes is stored as an array of MIME types in block attributes
 * and rendered as a comma-separated string in the HTML accept attribute.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

use function SGS\Blocks\Forms\field_open;
use function SGS\Blocks\Forms\field_label;
use function SGS\Blocks\Forms\field_help;
use function SGS\Blocks\Forms\field_error;
use function SGS\Blocks\Forms\field_close;
use function SGS\Blocks\Forms\field_id;
use function SGS\Blocks\Forms\field_submission_name;

$fid         = field_id( $attributes['fieldName'] ?? 'unnamed' );
$field_name  = field_submission_name( $fid, $attributes );
$required    = ! empty( $attributes['required'] );
$max         = absint( $attributes['maxSize'] ?? 10 );
$upload_text = $attributes['uploadText'] ?? '';
// zoneStyle 'panel': a plain panel holding the help line and a Choose file button.
$is_panel    = 'panel' === ( $attributes['zoneStyle'] ?? 'dashed' );
// zoneStyle 'native': the browser's own file control, styled by the form's field settings; no drag-drop label.
$is_native   = 'native' === ( $attributes['zoneStyle'] ?? 'dashed' );

// allowedTypes is an array in the block schema — join for the HTML accept attribute.
$allowed_types_raw = $attributes['allowedTypes'] ?? array( 'image/*', 'application/pdf', '.doc', '.docx' );
if ( is_array( $allowed_types_raw ) ) {
	$accept = esc_attr( implode( ',', $allowed_types_raw ) );
} else {
	// Graceful fallback for any pre-migration string values still in post_content.
	$accept = esc_attr( $allowed_types_raw );
}

$drop_label = ! empty( $upload_text )
	? $upload_text
	: __( 'Drag a file here or click to browse', 'sgs-blocks' );

// The line under the prompt: the author's own text, else the generated size limit.
$hint_text = trim( (string) ( $attributes['hintText'] ?? '' ) );
$hint_text = '' !== $hint_text ? esc_html( $hint_text ) : sprintf( esc_html__( 'Max %d MB', 'sgs-blocks' ), $max );

// Optional Lucide icon (zoneIcon) before the prompt; the row layout belongs to the dashed look.
$zone_icon_slug = sanitize_key( (string) ( $attributes['zoneIcon'] ?? '' ) );
$zone_icon_svg  = '';
if ( '' !== $zone_icon_slug ) {
	require_once dirname( __DIR__, 3 ) . '/includes/lucide-icons.php';
	$zone_icon_svg = sgs_get_lucide_icon( $zone_icon_slug );
}
$is_row = 'row' === ( $attributes['zoneLayout'] ?? 'column' ) && ! $is_panel;

// The upload box's own border colour, at rest and on hover, under a uid class on the zone; unset prints nothing. It
// outranks the form's upload zone colour, and the hover keys on the zone because the file input covers the box.
$zone_uid    = 'sgs-fz-' . substr( md5( wp_json_encode( $attributes ) . $fid ), 0, 8 );
$zone_target = $is_native
	? '.sgs-form-field--file .sgs-form-field__file-zone--native.' . $zone_uid . ' .sgs-form-field__file-input'
	: '.sgs-form-field__file-zone.' . $zone_uid . ' .sgs-form-field__file-label';
$zone_css    = sgs_border_states_css(
	$zone_target,
	$attributes,
	$is_native
		? array(
			'base'  => 'fileLabelBorderColour',
			'hover' => 'fileLabelBorderColourHover',
		)
		: array( 'base' => 'fileLabelBorderColour' )
);
if ( ! $is_native ) {
	$zone_css .= sgs_hover_guarded_rule(
		'.sgs-form-field--file .sgs-form-field__file-zone.' . $zone_uid . ':not(.sgs-form-field__file-zone--native):hover .sgs-form-field__file-label',
		implode( ';', sgs_border_colour_decls( $attributes['fileLabelBorderColourHover'] ?? '' ) )
	);
}

echo field_open( $attributes, 'file' );
echo field_label( $fid, $attributes );
if ( '' !== $zone_css ) {
	echo '<style>' . wp_strip_all_tags( $zone_css ) . '</style>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- colour values from sgs_colour_value().
}
echo '<div class="sgs-form-field__file-zone' . ( $is_panel ? ' sgs-form-field__file-zone--panel' : '' ) . ( $is_native ? ' sgs-form-field__file-zone--native' : '' ) . ( '' !== $zone_css ? ' ' . esc_attr( $zone_uid ) : '' ) . '">';

// aria-describedby wires the error span and help text (when present) so that
// screen readers announce inline validation messages for this field.
$file_described_by = array( $fid . '-error' );
if ( ! empty( $attributes['helpText'] ) ) {
	$file_described_by[] = $fid . '-help';
}

// Native look: the input is the visible control, so it carries the form's field class (border, radius,
// padding, font from the field settings) and draws its own focus ring instead of a proxy label's.
printf(
	'<input type="file" id="%s" name="%s" accept="%s" class="%s" data-wp-on--change="actions.uploadFile" aria-describedby="%s"%s />',
	esc_attr( $fid ),
	esc_attr( $field_name ),
	$accept,
	$is_native ? 'sgs-form-field__file-input sgs-form-field__input' : 'sgs-form-field__file-input sgs-focus-source',
	esc_attr( implode( ' ', $file_described_by ) ),
	$required ? ' required aria-required="true"' : ''
);

if ( ! $is_native ) {
	echo '<div class="sgs-form-field__file-label sgs-focus-proxy' . ( $is_row ? ' sgs-form-field__file-label--row' : '' ) . '">';
	if ( '' !== $zone_icon_svg ) {
		echo '<span class="sgs-form-field__file-icon" aria-hidden="true">' . $zone_icon_svg . '</span>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- sgs_get_lucide_icon() returns pre-sanitised SVG markup.
	}
	echo $is_row ? '<span class="sgs-form-field__file-text">' : '';
	echo '<span>' . sgs_rich_text_kses( (string) $drop_label, false ) . '</span>';
	echo '<span class="sgs-form-field__file-hint">' . $hint_text . '</span>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped above.
	echo $is_row ? '</span>' : '';
	if ( $is_panel ) {
		// The help line and a button-look cue sit inside the panel; the whole panel is the file input's target.
		echo field_help( $fid, $attributes );
		$button_label = trim( (string) ( $attributes['buttonLabel'] ?? '' ) );
		echo '<span class="sgs-form-field__file-button" aria-hidden="true">' . sgs_rich_text_kses( '' !== $button_label ? $button_label : __( 'Choose file', 'sgs-blocks' ), false ) . '</span>';
	}
	echo '</div>';
}

echo '<div class="sgs-form-file__progress" hidden>' . esc_html__( 'Uploading…', 'sgs-blocks' ) . '</div>';
echo '<div class="sgs-form-file__preview" hidden></div>';

// The upload script writes the attachment ID to data-file-id and the form sends it in fileIds. No name: the
// carrier is not a field and never submits a value of its own.
printf(
	'<input type="hidden" value="" data-file-id="" data-file-field="%s" />',
	esc_attr( $field_name )
);

echo '</div>';

echo field_error( $fid );
if ( ! $is_panel ) {
	echo field_help( $fid, $attributes );
}
echo field_close();
