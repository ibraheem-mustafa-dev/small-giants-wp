<?php
/**
 * Server-side render for Phone Field block.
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
use function SGS\Blocks\Forms\field_input_attrs;
use function SGS\Blocks\Forms\field_fill_only_style;

require_once dirname( __DIR__, 3 ) . '/includes/forms/field-own-style.php';

$fid = field_id( $attributes['fieldName'] ?? 'unnamed' );

echo field_open( $attributes, 'phone', field_fill_only_style( $attributes ) );
echo field_label( $fid, $attributes );
echo '<input type="tel" pattern="[\d\s\+\-\(\)]{7,20}" class="sgs-form-field__input" ' . field_input_attrs( $fid, $attributes ) . ' />';
echo field_error( $fid );
echo field_help( $fid, $attributes );
echo field_close();
