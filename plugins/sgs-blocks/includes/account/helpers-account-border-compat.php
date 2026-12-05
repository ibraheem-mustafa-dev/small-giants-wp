<?php
/**
 * The account block's border settings saved as one length per device, in the shape the border assembler reads.
 *
 * Before the shared border control, the account block's width settings (the sidebar and tab row lines, the frames around the sign-in
 * and register panels, the reset form, the error notice and the details sections) were `{desktop,tablet,mobile}` objects of one
 * length each, and its corner settings (menu item, panel, reset form and order row) were `{desktop,tablet,mobile}` objects of one
 * length each too. sgs_border_element_decls() reads a width as a box `{top,right,bottom,left}` (or a tier object of boxes) and a
 * tablet or mobile corner as a corner object. This helper turns a length saved the old way into the same width on every side (on
 * the one side the setting's line sits on, for a line) and a uniform corner object, so a block saved before the change paints what it
 * painted before. A box, a corner object and an empty value pass through unchanged, so the helper can run any number of times.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__ ) . '/helpers-responsive.php';

if ( ! function_exists( 'sgs_account_border_width_sides' ) ) {
	/**
	 * The width settings of this block that were one length per device, each with the one side its line sits on ('' = every side).
	 *
	 * @return array<string,string> Attribute name => side.
	 */
	function sgs_account_border_width_sides(): array {
		return array(
			'menuSidebarBorderWidth'     => 'left',
			'menuTabRowBorderWidth'      => 'bottom',
			'authPairBorderWidth'        => '',
			'authPairCellBorderWidth'    => '',
			'resetFormBorderWidth'       => '',
			'resetNoticeBorderWidth'     => '',
			'accountFieldsetBorderWidth' => '',
		);
	}
}

if ( ! function_exists( 'sgs_account_border_radius_names' ) ) {
	/**
	 * The corner settings of this block that were one length per device.
	 *
	 * @return string[]
	 */
	function sgs_account_border_radius_names(): array {
		return array( 'menuItemRadius', 'authPairCellRadius', 'resetFormRadius', 'ordersRowRadius' );
	}
}

if ( ! function_exists( 'sgs_account_border_attrs' ) ) {
	/**
	 * The attributes with every border width and corner this block saved as one length per device read in the assembler's shape.
	 *
	 * @param array<string,mixed> $attributes The block's attributes.
	 * @return array<string,mixed> The attributes.
	 */
	function sgs_account_border_attrs( array $attributes ): array {
		$tiers   = array( 'desktop', 'tablet', 'mobile' );
		$sides   = array( 'top', 'right', 'bottom', 'left' );
		$corners = array( 'topLeft', 'topRight', 'bottomRight', 'bottomLeft' );
		// A length as the old rules printed it: a bare number is pixels, a bare spacing-scale slug is the preset variable; '' for a
		// value that is no length.
		$length    = static function ( $value ): string {
			if ( ! ( ( is_string( $value ) && '' !== trim( $value ) ) || is_int( $value ) || is_float( $value ) ) ) {
				return '';
			}
			return sgs_length_transform( $value );
		};
		$is_tiered = static function ( $value ) use ( $tiers ): bool {
			return is_array( $value ) && array() !== array_intersect( $tiers, array_keys( $value ) );
		};

		foreach ( sgs_account_border_width_sides() as $name => $side ) {
			$value = $attributes[ $name ] ?? null;
			$box   = static function ( string $width ) use ( $side, $sides ): array {
				return '' === $side ? array_fill_keys( $sides, $width ) : array( $side => $width );
			};
			if ( $is_tiered( $value ) ) {
				foreach ( $tiers as $tier ) {
					if ( is_array( $value[ $tier ] ?? null ) || null === ( $value[ $tier ] ?? null ) ) {
						continue;
					}
					$width = $length( $value[ $tier ] );
					if ( '' === $width ) {
						unset( $value[ $tier ] );
					} else {
						$value[ $tier ] = $box( $width );
					}
				}
				$attributes[ $name ] = $value;
			} elseif ( ! is_array( $value ) && null !== $value ) {
				$width = $length( $value );
				if ( '' !== $width ) {
					$attributes[ $name ] = $box( $width );
				}
			}
		}

		foreach ( sgs_account_border_radius_names() as $name ) {
			$value = $attributes[ $name ] ?? null;
			if ( ! $is_tiered( $value ) ) {
				continue;
			}
			// The desktop length stays a string (the assembler reads it as every corner); a tablet or mobile one is a corner object.
			foreach ( $tiers as $tier ) {
				if ( is_array( $value[ $tier ] ?? null ) || null === ( $value[ $tier ] ?? null ) ) {
					continue;
				}
				$radius = $length( $value[ $tier ] );
				if ( '' === $radius ) {
					unset( $value[ $tier ] );
				} else {
					$value[ $tier ] = 'desktop' === $tier ? $radius : array_fill_keys( $corners, $radius );
				}
			}
			$attributes[ $name ] = $value;
		}
		return $attributes;
	}
}
