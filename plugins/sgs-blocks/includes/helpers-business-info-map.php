<?php
/**
 * Business Info (map): the embed URL for each map source.
 *
 * `address` searches Google Maps for the Site Info address (a bare pin). `business` searches for the
 * business name plus its address, which Google resolves to the business's own listing card; with no
 * business name stored it falls back to the address search. A share.google or maps.app.goo.gl short
 * link cannot be embedded, so the Site Info Maps link is never used here. Both texts arrive HTML-escaped
 * (WordPress stores the site title as `Joe&#039;s Cafe`, kses stores `&` in an address as `&amp;`), so they are
 * decoded to plain text before they are URL-encoded; otherwise Google searches for the entity.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_business_info_map_bar_html' ) ) {
	/**
	 * The bar attached under the map (`mapAddressBar`): the address and a Directions link, or '' when the setting is
	 * off or there is no address. The address is `mapAddressText` when set, else the Site Info address.
	 *
	 * The link is the Maps link every Site Info address binding uses (the stored Maps link, else the Maps CID, else a
	 * Maps search for the address); with none, the bar holds the address alone.
	 *
	 * @param array<string,mixed> $attributes Block attributes.
	 * @return string Escaped markup.
	 */
	function sgs_business_info_map_bar_html( array $attributes ): string {
		$own     = isset( $attributes['mapAddressText'] ) ? trim( (string) $attributes['mapAddressText'] ) : '';
		$address = '' !== $own ? esc_html( $own ) : (string) \SGS\Blocks\Sgs_Site_Info::get( 'address', '' );
		if ( empty( $attributes['mapAddressBar'] ) || '' === $address ) {
			return '';
		}
		$label = isset( $attributes['mapDirectionsLabel'] ) ? trim( (string) $attributes['mapDirectionsLabel'] ) : '';
		$href  = \SGS\Blocks\Sgs_Site_Info_Binding::link_for_key( 'address' );
		$link  = '' === $href ? '' : sprintf(
			'<a class="sgs-business-map__directions" href="%s" rel="noopener">%s</a>',
			esc_url( $href ),
			esc_html( '' !== $label ? $label : __( 'Directions', 'sgs-blocks' ) )
		);
		// Site Info stores the address as plain text and <br>, as the address display prints it.
		return '<div class="sgs-business-map__bar"><address class="sgs-business-map__address">' . wp_kses( $address, array( 'br' => array() ) ) . '</address>' . $link . '</div>';
	}
}

if ( ! function_exists( 'sgs_business_info_map_bar_css' ) ) {
	/**
	 * Scoped CSS for the address bar's own look: where it sits (`mapBarPlacement` 'over' stands it inside the map's height, at the foot, in one row, so a long address wraps beside the link; the map ends where the bar starts, which keeps the map provider's credit line in view),
	 * its fill, the colour of its top line and its padding per device. The address and link type are typography groups
	 * (`mapAddress`, `mapDirections`) emitted by render.php. An unset setting prints nothing.
	 *
	 * @param array<string,mixed> $attributes Block attributes.
	 * @param string              $root_sel   The block root selector.
	 * @return string CSS, '' when the bar is off or nothing is set.
	 */
	function sgs_business_info_map_bar_css( array $attributes, string $root_sel ): string {
		if ( empty( $attributes['mapAddressBar'] ) ) {
			return '';
		}
		$bar = $root_sel . ' .sgs-business-map__bar';
		$css = '';
		if ( 'over' === ( $attributes['mapBarPlacement'] ?? '' ) ) {
			$css .= ':where(' . $root_sel . ' .sgs-business-map){height:400px;}' . $root_sel . ' .sgs-business-map iframe{flex:1 1 0;height:0;min-height:0;}' . $bar . '{flex:none;flex-wrap:nowrap;}';
		}
		$decls = array();
		$fill  = sgs_colour_value( isset( $attributes['mapBarBackground'] ) ? (string) $attributes['mapBarBackground'] : '' );
		if ( '' !== $fill ) {
			$decls[] = 'background-color:' . $fill;
		}
		// The stylesheet draws the top edge only, so a border colour shows on that line alone.
		$border = sgs_border_element_decls(
			$attributes,
			'mapBar',
			$bar,
			array(
				'colour' => array(
					'base'  => 'mapBarBorderColour',
					'hover' => 'mapBarBorderColourHover',
				),
				'radius' => false,
			)
		);
		$decls  = array_merge( $decls, $border['base'] );
		if ( $decls ) {
			$css .= $bar . '{' . implode( ';', $decls ) . ';}';
		}
		if ( $border['hover'] ) {
			$css .= sgs_hover_state_rules( $bar, implode( ';', $border['hover'] ), ':focus-within' );
		}
		$css .= implode( '', $border['rules'] );
		// The line under the directions link, which the stylesheet draws in the link's own text colour.
		$link = $root_sel . ' .sgs-business-map__directions';
		$line = sgs_colour_value( (string) ( $attributes['mapDirectionsLineColour'] ?? '' ) );
		if ( '' !== $line ) {
			$css .= $link . '{border-bottom-color:' . $line . '}';
		}
		$line_hover = sgs_colour_value( (string) ( $attributes['mapDirectionsLineColourHover'] ?? '' ) );
		if ( '' !== $line_hover ) {
			$css .= sgs_hover_state_rules( $link, 'border-bottom-color:' . $line_hover );
		}
		foreach ( array( 'tablet', 'mobile' ) as $tier ) {
			if ( $border[ $tier ] ) {
				$css .= sgs_emit_tier_decls( $bar, array( $tier => $border[ $tier ] ) );
			}
		}
		$tiers = sgs_responsive_normalise_object( $attributes['mapBarPadding'] ?? null, true );
		$media = array(
			'desktop' => '',
			'tablet'  => SGS_Breakpoints::media( 'tablet' ),
			'mobile'  => SGS_Breakpoints::media( 'mobile' ),
		);
		foreach ( $media as $tier => $query ) {
			$sides = sgs_box_object_property_list( $tiers[ $tier ] ?? null, '--sgs-bi-map-bar-pad-' );
			if ( $sides ) {
				$rule = $bar . '{' . implode( ';', $sides ) . ';}';
				$css .= '' === $query ? $rule : $query . '{' . $rule . '}';
			}
		}
		return $css;
	}
}

if ( ! function_exists( 'sgs_business_info_map_url' ) ) {
	/**
	 * The iframe src for the map, or '' when there is nothing to search for.
	 *
	 * @param string $source        'address' (default) or 'business'.
	 * @param string $address       Site Info address; <br> separators are folded to commas.
	 * @param string $business_name The business name, used by the 'business' source.
	 * @return string Embed URL, unescaped.
	 */
	function sgs_business_info_map_url( string $source, string $address, string $business_name ): string {
		$query         = trim( html_entity_decode( (string) preg_replace( '/\s*<br\s*\/?>\s*/i', ', ', $address ), ENT_QUOTES | ENT_HTML5, 'UTF-8' ) );
		$business_name = trim( html_entity_decode( $business_name, ENT_QUOTES | ENT_HTML5, 'UTF-8' ) );
		if ( 'business' === $source && '' !== $business_name ) {
			$query = '' !== $query ? $business_name . ', ' . $query : $business_name;
		}
		if ( '' === $query ) {
			return '';
		}
		return 'https://maps.google.com/maps?q=' . rawurlencode( $query ) . '&z=15&hl=en&t=m&output=embed&iwloc=near';
	}
}
