<?php
/**
 * The words a visitor saw for each submitted value: the saved form's own field labels and option labels.
 *
 * A submission stores machine names ("deladdr" => "option-2"). The owner email and the submissions screen show the
 * form's labels instead, read from the published `sgs_form` post the submission names. A form that no longer exists,
 * or a field since renamed, falls back to the humanised key.
 *
 * @package SGS\Blocks\Forms
 */

namespace SGS\Blocks\Forms;

defined( 'ABSPATH' ) || exit;

/**
 * Field and option labels of a saved form.
 */
final class Form_Submission_Labels {

	/**
	 * Labels for every field of a saved form.
	 *
	 * @param string $form_id The form identifier a submission stores (a `sgs_form` slug).
	 * @return array<string, array{label: string, options: array<string, string>}> Keyed by stored field key; empty when
	 *                                                                             the form cannot be found.
	 */
	public static function for_form( string $form_id ): array {
		if ( ! class_exists( '\SGS\Blocks\Sgs_Block_CPTs' ) ) {
			return [];
		}

		$post = \SGS\Blocks\Sgs_Block_CPTs::resolve_form( $form_id );
		if ( null === $post ) {
			return [];
		}

		$form = Form_REST_Submission::find_own_form( \parse_blocks( $post->post_content ), (string) $post->post_name );
		if ( null === $form ) {
			return [];
		}

		// The same naming scope a render opens, so a derived name ("email-2") comes out as it was submitted.
		field_names_open_form( $form );
		$labels = self::collect( $form['innerBlocks'] ?? [], [] );
		field_names_close_form();

		return $labels;
	}

	/**
	 * The display label of a stored field.
	 *
	 * @param string $key    Stored field key.
	 * @param array  $labels for_form() result.
	 * @return string
	 */
	public static function label( string $key, array $labels ): string {
		$label = $labels[ $key ]['label'] ?? '';
		return '' !== $label ? $label : ucwords( trim( str_replace( [ '_', '-' ], ' ', $key ) ) );
	}

	/**
	 * A stored value as readable text: option values become option labels, a list becomes one item per line.
	 *
	 * @param string $key    Stored field key.
	 * @param mixed  $value  Stored value (scalar or a list of scalars).
	 * @param array  $labels for_form() result.
	 * @return string
	 */
	public static function value_text( string $key, $value, array $labels ): string {
		$options = $labels[ $key ]['options'] ?? [];
		$parts   = [];
		foreach ( (array) $value as $item ) {
			if ( ! is_scalar( $item ) || '' === (string) $item ) {
				continue;
			}
			$parts[] = $options[ (string) $item ] ?? (string) $item;
		}
		return implode( "\n", $parts );
	}

	/**
	 * Walk the form's blocks in document order, as a render does.
	 *
	 * @param array $blocks Parsed blocks.
	 * @param array $labels Labels found so far.
	 * @return array
	 */
	private static function collect( array $blocks, array $labels ): array {
		foreach ( $blocks as $block ) {
			$name = (string) ( $block['blockName'] ?? '' );
			if ( 0 === strpos( $name, 'sgs/form-field-' ) ) {
				$labels = self::add_field( $name, self::with_defaults( $name, (array) ( $block['attrs'] ?? [] ) ), $labels );
			}
			if ( ! empty( $block['innerBlocks'] ) ) {
				$labels = self::collect( $block['innerBlocks'], $labels );
			}
		}
		return $labels;
	}

	/**
	 * Record one field's label and options under the key its value is stored with.
	 *
	 * @param string $block_name Field block name.
	 * @param array  $attrs      Its attributes, defaults included.
	 * @param array  $labels     Labels found so far.
	 * @return array
	 */
	private static function add_field( string $block_name, array $attrs, array $labels ): array {
		if ( 'sgs/form-field-consent' === $block_name ) {
			$attrs['label'] = '' !== (string) ( $attrs['label'] ?? '' ) ? $attrs['label'] : 'consent';
		}

		$label = \sgs_authored_text_plain( $attrs['label'] ?? '' );

		// An unnamed, unlabelled field submits under an id only the page render knows; it keeps the humanised key.
		if ( '' === $label && '' === field_explicit_name( $attrs, field_name_suffix_reserve( $block_name ) ) ) {
			return $labels;
		}

		$key = sanitize_key( field_submission_name( '', $attrs, field_name_suffix_reserve( $block_name ) ) );

		if ( 'sgs/form-field-address' === $block_name ) {
			foreach ( ADDRESS_FIELD_PARTS as $part ) {
				$labels[ $key . '-' . $part ] = [
					'label'   => trim( $label . ' ' . self::address_part_label( $part ) ),
					'options' => [],
				];
			}
			return $labels;
		}

		$options = [];
		foreach ( (array) ( $attrs['options'] ?? $attrs['tiles'] ?? [] ) as $option ) {
			if ( ! is_array( $option ) || ! isset( $option['label'] ) ) {
				continue;
			}
			$value = (string) ( $option['value'] ?? '' );
			// A tile with no value of its own submits its label as a slug (form-field-tiles/render.php).
			$value = '' === $value && 'sgs/form-field-tiles' === $block_name ? sanitize_title( $option['label'] ) : $value;
			if ( '' !== $value ) {
				$options[ sanitize_text_field( $value ) ] = \sgs_authored_text_plain( $option['label'] );
			}
		}

		if ( 'sgs/form-field-consent' === $block_name ) {
			$label   = ucfirst( $label );
			$options = [ 'yes' => __( 'Yes', 'sgs-blocks' ) ];
		}

		$labels[ $key ] = [
			'label'   => $label,
			'options' => $options,
		];
		return $labels;
	}

	/**
	 * A parsed block's attributes with its registered defaults, which saved markup leaves out.
	 *
	 * @param string $block_name Block name.
	 * @param array  $attrs      Saved attributes.
	 * @return array
	 */
	private static function with_defaults( string $block_name, array $attrs ): array {
		$type = \WP_Block_Type_Registry::get_instance()->get_registered( $block_name );
		foreach ( (array) ( $type->attributes ?? [] ) as $name => $schema ) {
			if ( ! array_key_exists( $name, $attrs ) && array_key_exists( 'default', (array) $schema ) ) {
				$attrs[ $name ] = $schema['default'];
			}
		}
		return $attrs;
	}

	/**
	 * The words for one part of an address field.
	 *
	 * @param string $part One of ADDRESS_FIELD_PARTS.
	 * @return string
	 */
	private static function address_part_label( string $part ): string {
		$words = [
			'line1'    => __( 'line 1', 'sgs-blocks' ),
			'line2'    => __( 'line 2', 'sgs-blocks' ),
			'city'     => __( 'town or city', 'sgs-blocks' ),
			'county'   => __( 'county', 'sgs-blocks' ),
			'postcode' => __( 'postcode', 'sgs-blocks' ),
			'country'  => __( 'country', 'sgs-blocks' ),
		];
		return $words[ $part ] ?? $part;
	}
}
