<?php
/**
 * The border colour of a native-look upload field.
 *
 * A file field whose zoneStyle is 'native' has no label element: the upload zone's border colours (fileLabelBorderColour and its
 * Hover) paint the file input itself. The input takes the colours only: no width, style or corner radius, and no gradient ring (an
 * input has no pseudo-element to carry one). The upload zone's own border is the assembler call in the form's render.php; this
 * call lives in its own file so each call names the colour attributes once.
 *
 * @package SGS\Blocks\Forms
 */

namespace SGS\Blocks\Forms;

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__ ) . '/helpers-border-style.php';

/**
 * The assembler's declarations for the colour of a native file input.
 *
 * @param array<string, mixed> $attributes Form block attributes.
 * @param string               $selector   The scoped selector of the file input.
 * @return array{base: string[], tablet: string[], mobile: string[], hover: string[], rules: string[]}
 */
function file_zone_native_border_decls( array $attributes, string $selector ): array {
	return sgs_border_element_decls(
		sgs_border_attrs_without_box( $attributes, 'fileLabel' ),
		'fileLabel',
		$selector,
		array(
			'colour' => array(
				'base'  => 'fileLabelBorderColour',
				'hover' => 'fileLabelBorderColourHover',
			),
			'radius' => false,
		)
	);
}
