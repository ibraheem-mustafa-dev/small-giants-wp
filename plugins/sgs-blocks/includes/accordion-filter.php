<?php
/**
 * Accordion filter: the search box, topic chips, live count and empty message above an sgs/accordion's items.
 *
 * Printed only when the accordion's `filterEnabled` is on; with it off nothing here runs and the accordion's HTML
 * is unchanged. The bar (and a count printed below it) prints `hidden`, so with no JavaScript every item shows and no
 * dead control appears; with JavaScript on, assets/css/accordion-filter.css shows it from the first paint through the
 * head's `.sgs-js` flag, so the frontend module (src/blocks/accordion/filter.js) wires it without moving the items.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_accordion_filter_categories' ) ) {

	/**
	 * The distinct non-empty item categories, in first-seen order.
	 *
	 * @param iterable $inner_blocks The accordion's inner blocks.
	 * @return string[] Category labels.
	 */
	function sgs_accordion_filter_categories( $inner_blocks ): array {
		$seen = array();
		foreach ( $inner_blocks as $inner ) {
			if ( ! is_object( $inner ) || 'sgs/accordion-item' !== ( $inner->name ?? '' ) ) {
				continue;
			}
			$category = trim( (string) ( $inner->attributes['category'] ?? '' ) );
			if ( '' !== $category && ! in_array( $category, $seen, true ) ) {
				$seen[] = $category;
			}
		}
		return $seen;
	}

	/**
	 * A count template with its {count} token replaced.
	 *
	 * @param string $template Template such as "{count} answers".
	 * @param int    $count    The number to print.
	 * @return string Plain text (escape on output).
	 */
	function sgs_accordion_filter_count_text( string $template, int $count ): string {
		return str_replace( '{count}', (string) $count, $template );
	}

	/**
	 * The count line the attributes select for a number (singular for one, plural otherwise).
	 *
	 * @param array $attributes Accordion attributes.
	 * @param int   $count      The number to print.
	 * @return string Plain text (escape on output).
	 */
	function sgs_accordion_filter_count_for( array $attributes, int $count ): string {
		$plural   = (string) ( $attributes['filterCountTemplate'] ?? '' );
		$singular = (string) ( $attributes['filterCountSingular'] ?? '' );
		$plural   = '' !== trim( $plural ) ? $plural : '{count}';
		$singular = '' !== trim( $singular ) ? $singular : $plural;
		return sgs_accordion_filter_count_text( 1 === $count ? $singular : $plural, $count );
	}

	/**
	 * The filter bar HTML (search, chips, count).
	 *
	 * @param array    $attributes Accordion attributes.
	 * @param string[] $categories Distinct categories, first-seen order.
	 * @param int      $total      Number of items in the accordion.
	 * @param string   $uid        The accordion's scope class, used to make the search input id unique.
	 * @return string HTML.
	 */
	function sgs_accordion_filter_bar_html( array $attributes, array $categories, int $total, string $uid ): string {
		$show_search = ! array_key_exists( 'filterSearch', $attributes ) || ! empty( $attributes['filterSearch'] );
		$show_chips  = ( ! array_key_exists( 'filterChips', $attributes ) || ! empty( $attributes['filterChips'] ) ) && $categories;
		$search_id   = $uid . '-search';

		$out = '<div class="sgs-accordion__filter" data-sgs-accordion-filter hidden>';

		if ( $show_search ) {
			$label       = (string) ( $attributes['filterSearchLabel'] ?? '' );
			$label       = '' !== trim( $label ) ? $label : __( 'Search', 'sgs-blocks' );
			$placeholder = (string) ( $attributes['filterSearchPlaceholder'] ?? '' );
			$icon_name   = trim( (string) ( $attributes['filterSearchIcon'] ?? '' ) );
			$icon_markup = '';
			if ( '' !== $icon_name ) {
				require_once __DIR__ . '/lucide-icons.php';
				$icon_markup = sgs_get_lucide_icon( $icon_name );
			}
			$out        .= '<div class="sgs-accordion__search' . ( '' !== $icon_markup ? ' sgs-accordion__search--has-icon' : '' ) . '" role="search">'
				. '<label class="sgs-accordion__sr-only" for="' . esc_attr( $search_id ) . '">' . esc_html( $label ) . '</label>'
				. ( '' !== $icon_markup ? '<span class="sgs-accordion__search-icon" aria-hidden="true">' . $icon_markup . '</span>' : '' ) // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- sgs_get_lucide_icon() returns pre-sanitised SVG markup.
				. '<input class="sgs-accordion__search-input" type="search" id="' . esc_attr( $search_id ) . '" autocomplete="off" placeholder="' . esc_attr( $placeholder ) . '">'
				. '</div>';
		}

		if ( $show_chips ) {
			$group_label = (string) ( $attributes['filterChipsLabel'] ?? '' );
			$group_label = '' !== trim( $group_label ) ? $group_label : __( 'Filter by topic', 'sgs-blocks' );
			$all_label   = (string) ( $attributes['filterAllLabel'] ?? '' );
			$all_label   = '' !== trim( $all_label ) ? $all_label : __( 'All', 'sgs-blocks' );
			$out        .= '<div class="sgs-accordion__chips" role="group" aria-label="' . esc_attr( $group_label ) . '">'
				. '<button type="button" class="sgs-accordion__chip" aria-pressed="true" data-category="">' . esc_html( $all_label ) . '</button>';
			foreach ( $categories as $category ) {
				$out .= '<button type="button" class="sgs-accordion__chip" aria-pressed="false" data-category="' . esc_attr( $category ) . '">' . esc_html( $category ) . '</button>';
			}
			$out .= '</div>';
		}

		// The painted count is aria-hidden; the visually hidden status node speaks one settled count after a visitor's input and is empty until then.
		// With a band in use the count follows the band as its own row (it prints `hidden` like the bar), so the band holds only the search box and chips.
		$plural   = (string) ( $attributes['filterCountTemplate'] ?? '' );
		$singular = (string) ( $attributes['filterCountSingular'] ?? '' );
		$below    = sgs_accordion_filter_band_in_use( $attributes );
		$count    = '<p class="sgs-accordion__count' . ( $below ? ' sgs-accordion__count--below' : '' ) . '"' . ( $below ? ' data-sgs-accordion-count hidden' : '' )
			. ' data-template="' . esc_attr( $plural ) . '" data-singular="' . esc_attr( $singular ) . '">'
			. '<span class="sgs-accordion__count-text" aria-hidden="true">' . esc_html( sgs_accordion_filter_count_for( $attributes, $total ) ) . '</span>'
			. '<span class="sgs-accordion__sr-only" role="status" aria-live="polite" data-sgs-accordion-live></span>'
			. '</p>';

		return $below ? $out . '</div>' . $count : $out . $count . '</div>';
	}

	/**
	 * The band's border through the shared assembler: base declarations and the `facts` (has_width). The one call in this file.
	 *
	 * @param array  $attributes Accordion attributes.
	 * @param string $selector   The bar's selector, for the rules the assembler prints whole.
	 * @return array The assembler's result.
	 */
	function sgs_accordion_filter_band_border( array $attributes, string $selector = '.sgs-accordion__filter' ): array {
		return sgs_border_element_decls(
			$attributes,
			'filterBand',
			$selector,
			array(
				'colour'         => array(
					'base'  => 'filterBandBorderColour',
					'hover' => 'filterBandBorderColourHover',
				),
				'colour_default' => 'currentColor',
				'radius'         => false,
				'facts'          => true,
			)
		);
	}

	/**
	 * Whether the bar is drawn as a band: any of its fill, padding or border width is set.
	 *
	 * @param array $attributes Accordion attributes.
	 * @return bool True when the count moves out of the bar to follow it.
	 */
	function sgs_accordion_filter_band_in_use( array $attributes ): bool {
		foreach ( array( 'filterBandBackground', 'filterBandPadding' ) as $key ) {
			if ( ! empty( $attributes[ $key ] ) ) {
				return true;
			}
		}
		// The border width is read only through the shared assembler, which reports whether any side has a width.
		$border = sgs_accordion_filter_band_border( $attributes );
		if ( ! empty( $border['facts']['has_width'] ) ) {
			return true;
		}
		return false;
	}

	/**
	 * The empty-result node: the configured message (or a neutral one) and an optional link. Prints `hidden`.
	 *
	 * @param array $attributes Accordion attributes.
	 * @return string HTML.
	 */
	function sgs_accordion_filter_empty_html( array $attributes ): string {
		$message = trim( (string) ( $attributes['filterEmptyMessage'] ?? '' ) );
		$body    = '' !== $message ? wp_kses_post( $message ) : esc_html__( 'Nothing matches that yet.', 'sgs-blocks' );
		$link    = is_array( $attributes['filterEmptyLink'] ?? null ) ? $attributes['filterEmptyLink'] : array();
		$source  = (string) ( $link['source'] ?? '' );
		$typed   = (string) ( $link['url'] ?? '' );
		if ( '' !== $source && 'url' !== $source ) {
			require_once __DIR__ . '/helpers-link-source.php';
			$typed = sgs_resolve_link_source( $source, $typed )['url'];
		}
		$url     = esc_url( $typed );
		$text    = trim( (string) ( $link['label'] ?? '' ) );
		$anchor  = '' !== $url && '' !== $text ? ' <a class="sgs-accordion__empty-link" href="' . $url . '">' . esc_html( $text ) . '</a>' : '';
		return '<div class="sgs-accordion__empty" data-sgs-accordion-empty hidden>' . $body . $anchor . '</div>';
	}

	/**
	 * Scoped CSS for the chip, selected-chip, count, chip-row and search-box settings.
	 *
	 * @param array  $attributes Accordion attributes.
	 * @param string $root_sel   The accordion's scoped root selector.
	 * @return string CSS ('' when no setting is set).
	 */
	function sgs_accordion_filter_css( array $attributes, string $root_sel ): string {
		$colour = static function ( string $key ) use ( $attributes ): string {
			return sgs_colour_value( (string) ( $attributes[ $key ] ?? '' ) );
		};
		require_once __DIR__ . '/helpers-typography.php';
		require_once __DIR__ . '/helpers-hover-lift.php';
		$icon_offset = sgs_css_single_length_value( (string) ( $attributes['filterSearchIconOffset'] ?? '' ) );
		$rules       = array(
			'.sgs-accordion__filter'                    => array(
				'background-color' => $colour( 'filterBandBackground' ),
			),
			'.sgs-accordion__chip'                      => array(
				'color'            => $colour( 'filterChipColour' ),
				'background-color' => $colour( 'filterChipBackground' ),
				'font-family'      => sgs_font_family_sanitise( $attributes['filterChipFontFamily'] ?? '' ),
			),
			'.sgs-accordion__chip[aria-pressed="true"]' => array(
				'color'            => $colour( 'filterChipColourPressed' ),
				'background-color' => $colour( 'filterChipBackgroundPressed' ),
			),
			'.sgs-accordion__count'                     => array(
				'color' => $colour( 'filterCountColour' ),
			),
			'.sgs-accordion__search-input'              => array(
				'background-color'     => $colour( 'filterSearchBackground' ),
				'font-family'          => sgs_font_family_sanitise( $attributes['filterSearchFontFamily'] ?? '' ),
				'padding-inline-start' => '' !== $icon_offset && '' !== trim( (string) ( $attributes['filterSearchIcon'] ?? '' ) ) ? 'calc(' . $icon_offset . ' + var(--sgs-accordion-search-icon-size,1.25rem) + 0.75rem)' : '',
			),
			'.sgs-accordion__search-icon'               => array(
				'color'               => $colour( 'filterSearchIconColour' ),
				'inset-inline-start' => $icon_offset,
			),
			'.sgs-accordion__search'                    => array(
				'--sgs-accordion-search-icon-size' => sgs_css_single_length_value( (string) ( $attributes['filterSearchIconSize'] ?? '' ) ),
			),
		);

		// Selector => ready "prop:value" declarations.
		$lists = array();
		foreach ( $rules as $selector => $decls ) {
			foreach ( $decls as $prop => $value ) {
				if ( '' !== $value ) {
					$lists[ $selector ][] = $prop . ':' . $value;
				}
			}
		}

		$band_css = sgs_accordion_filter_band_css( $attributes, $root_sel, $lists );

		// The chip's border colour (resting and hover) and corner radius come out of the shared border assembler; the chip
		// has no stored width or style (its stylesheet draws the line), so only the colour and radius print.
		$chip_sel    = '.sgs-accordion__chip';
		$chip_border = sgs_border_element_decls(
			$attributes,
			'filterChip',
			$root_sel . ' ' . $chip_sel,
			array(
				'colour' => array(
					'base'  => 'filterChipBorderColour',
					'hover' => 'filterChipBorderColourHover',
				),
				'radius' => 'filterChipRadius',
			)
		);
		foreach ( $chip_border['base'] as $decl ) {
			$lists[ $chip_sel ][] = $decl;
		}
		$chip_border_css = sgs_emit_tier_decls(
			$root_sel . ' ' . $chip_sel,
			array(
				'tablet' => $chip_border['tablet'],
				'mobile' => $chip_border['mobile'],
			)
		) . implode( '', $chip_border['rules'] );
		if ( $chip_border['hover'] ) {
			$chip_border_css .= sgs_hover_state_rules( $root_sel . ' ' . $chip_sel, implode( ';', $chip_border['hover'] ), ':focus-visible' );
		}

		// The chip's hover and keyboard-focus colours. A pressed chip keeps its own.
		$chip_hover = array_filter(
			array(
				'color'            => $colour( 'filterChipColourHover' ),
				'background-color' => $colour( 'filterChipBackgroundHover' ),
			)
		);
		foreach ( $chip_hover as $prop => $value ) {
			$chip_border_css .= sgs_hover_state_rules( $root_sel . ' ' . $chip_sel . ':not([aria-pressed="true"])', $prop . ':' . $value );
		}

		// The unselected chips' hover lift, in place of the stylesheet's own; 0 keeps them still. Once it is set, a selected chip
		// keeps its resting pose on hover, its own offset included.
		$chip_lift = sgs_hover_lift_distance_rule( $root_sel . ' ' . $chip_sel . ':not([aria-pressed="true"])', $attributes['filterChipHoverLiftDistance'] ?? '' );
		if ( '' !== $chip_lift ) {
			$chip_border_css .= $chip_lift . sgs_hover_state_rules( $root_sel . ' ' . $chip_sel . '[aria-pressed="true"]', 'transform:none' );
		}

		// The chips (resting and selected) and the search box take the shared layered shadow; the selected chip also takes an offset
		// through the individual `translate` property, so the chip's hover `transform` is untouched.
		$resting_sh = sgs_shadow_decls(
			$attributes,
			array(
				'base'   => 'filterChipShadow',
				'colour' => 'filterChipShadowColour',
			),
			'sgs/accordion'
		)['normal'];
		foreach ( $resting_sh as $decl ) {
			$lists['.sgs-accordion__chip'][] = $decl;
		}
		$selected = '.sgs-accordion__chip[aria-pressed="true"]';
		$chip_sh  = sgs_shadow_decls(
			$attributes,
			array(
				'base'   => 'filterChipSelectedShadow',
				'colour' => 'filterChipSelectedShadowColour',
			),
			'sgs/accordion'
		)['normal'];
		foreach ( $chip_sh as $decl ) {
			$lists[ $selected ][] = $decl;
		}
		$offset_x = sgs_css_length_value( (string) ( $attributes['filterChipSelectedOffsetX'] ?? '' ) );
		$offset_y = sgs_css_length_value( (string) ( $attributes['filterChipSelectedOffsetY'] ?? '' ) );
		if ( '' !== $offset_x || '' !== $offset_y ) {
			$lists[ $selected ][] = 'translate:' . ( '' !== $offset_x ? $offset_x : '0' ) . ' ' . ( '' !== $offset_y ? $offset_y : '0' );
		}
		$search_sh = sgs_shadow_decls(
			$attributes,
			array(
				'base'   => 'filterSearchShadow',
				'colour' => 'filterSearchShadowColour',
			),
			'sgs/accordion'
		)['normal'];
		foreach ( $search_sh as $decl ) {
			$lists['.sgs-accordion__search-input'][] = $decl;
		}

		$css = '';
		foreach ( $lists as $selector => $parts ) {
			$css .= $root_sel . ' ' . $selector . '{' . implode( ';', $parts ) . ';}';
		}
		return $css . $band_css . $chip_border_css . sgs_accordion_filter_tier_css( $attributes, $root_sel );
	}

	/**
	 * The band's bottom border, added to the bar's own rule, and its full-width spread rules.
	 *
	 * The band is the bar drawn as a coloured strip (background, padding, bottom border; padding is a per-device setting printed
	 * by sgs_accordion_filter_tier_css). With "full width" on, the strip's background and line also reach both viewport edges
	 * while the bar's contents keep the accordion's content box. Neither paint adds scroll width: a box-shadow spread and
	 * border-image-outset are ink overflow, not scrollable overflow, so no `100vw` or negative margin is needed, the scrollbar
	 * is never counted, and an off-centre accordion is covered because the spread is symmetric around the bar's own box. A
	 * clip-path on the pseudo-element keeps the shadow from spreading vertically. The line is a solid line in this mode.
	 *
	 * @param array               $attributes Accordion attributes.
	 * @param string              $root_sel   The accordion's scoped root selector.
	 * @param array<string,array> $lists      Selector => "prop:value" declarations; the bar's list gains the border declarations.
	 * @return string CSS for the full-width rules ('' when the switch is off).
	 */
	function sgs_accordion_filter_band_css( array $attributes, string $root_sel, array &$lists ): string {
		$bar        = '.sgs-accordion__filter';
		$full       = ! empty( $attributes['filterBandFullWidth'] );
		$background = sgs_colour_value( (string) ( $attributes['filterBandBackground'] ?? '' ) );

		// The width, style and colour come out of the shared border assembler; an unset width prints nothing, and an unset colour with a width paints the current text colour.
		$band_sel = $root_sel . ' ' . $bar;
		$border   = sgs_accordion_filter_band_border( $attributes, $band_sel );
		$line     = '';
		foreach ( $border['base'] as $decl ) {
			if ( ! $full ) {
				$lists[ $bar ][] = $decl;
				continue;
			}
			// Full width keeps only the bottom edge: the other widths would draw into the image's corner slices.
			if ( 0 === strpos( $decl, 'border-width:' ) ) {
				$edges = preg_split( '/\s+/', trim( substr( $decl, strlen( 'border-width:' ) ) ) );
				$edge  = is_array( $edges ) ? ( $edges[2] ?? $edges[0] ?? '' ) : '';
				if ( '' !== $edge && ! preg_match( '/^0+(\.0+)?[a-z%]*$/', $edge ) ) {
					$line            = $edge;
					$lists[ $bar ][] = 'border-width:0 0 ' . $edge . ' 0';
				}
				continue;
			}
			$lists[ $bar ][] = $decl;
		}
		// The hover colour, and the tablet and mobile widths and colours (a full-width band keeps its desktop line: the
		// border-image below carries the one bottom line, in each device's bottom colour).
		$extra = '';
		if ( ! $full ) {
			$extra .= sgs_emit_tier_decls(
				$band_sel,
				array(
					'tablet' => $border['tablet'],
					'mobile' => $border['mobile'],
				)
			);
		}
		if ( $border['hover'] ) {
			$extra .= sgs_hover_state_rules( $band_sel, implode( ';', $border['hover'] ), ':focus-within' );
		}
		// The tablet and mobile hover colours.
		$extra .= implode( '', preg_grep( '/^@media/', $border['rules'] ) );
		if ( ! $full ) {
			return $extra;
		}

		$css = $root_sel . ' ' . $bar . '{position:relative;isolation:isolate;}';
		if ( '' !== $line ) {
			// The bottom side's colour among a device's border declarations, as the image's declaration.
			$image = static function ( array $decls, string $paint = '' ) use ( $line ): array {
				foreach ( $decls as $decl ) {
					if ( preg_match( '/^border-(?:bottom-)?color:(.+)$/', $decl, $found ) ) {
						$paint = $found[1];
					}
				}
				return '' === $paint ? array() : array( 'border-image:linear-gradient(' . $paint . ',' . $paint . ') 0 0 1 0/0 0 ' . $line . ' 0/0 100vmax' );
			};

			$lists[ $bar ] = array_merge( $lists[ $bar ], $image( $border['base'], 'currentColor' ) );

			$extra .= sgs_emit_tier_decls(
				$band_sel,
				array(
					'tablet' => $image( $border['tablet'] ),
					'mobile' => $image( $border['mobile'] ),
				)
			);
		}
		if ( '' !== $background ) {
			// sgs-shadow-fallback: a decorative fill spread behind the bar; in forced-colours mode the band is plain and the bar stays readable.
			$css .= $root_sel . ' ' . $bar . '::before{content:"";position:absolute;inset-block:0;inset-inline:0;z-index:-1;background-color:' . $background
				. ';box-shadow:0 0 0 100vmax ' . $background . ';clip-path:inset(0 -100vmax);}';
		}
		return $css . $extra;
	}

	/**
	 * Per-device CSS for the chip row, the chips' text size and the search box's height, padding and text size.
	 *
	 * Every setting is a `{desktop,tablet,mobile}` object read through sgs_emit_responsive_css; an unset one prints nothing.
	 * A "nowrap" tier is a one-row scrolling lane: the row scrolls sideways and each chip keeps its own width.
	 *
	 * @param array  $attributes Accordion attributes.
	 * @param string $root_sel   The accordion's scoped root selector.
	 * @return string CSS ('' when no setting is set).
	 */
	function sgs_accordion_filter_tier_css( array $attributes, string $root_sel ): string {
		$tier = static function ( string $key ) use ( $attributes ): array {
			return is_array( $attributes[ $key ] ?? null ) ? $attributes[ $key ] : array();
		};
		$pick = static function ( array $map ): callable {
			return static function ( $raw ) use ( $map ) {
				return ( is_string( $raw ) && isset( $map[ $raw ] ) ) ? $map[ $raw ] : '';
			};
		};
		$wrap = $tier( 'filterChipsWrap' );
		// Auto margins in the bar's flex column shrink a box to its content, so a box with a cap or an alignment also takes the full width up to the cap.
		$search_fill = array();
		foreach ( array( 'desktop', 'tablet', 'mobile' ) as $device ) {
			$capped = '' !== trim( (string) ( $tier( 'filterSearchMaxWidth' )[ $device ] ?? '' ) ) || '' !== trim( (string) ( $tier( 'filterSearchAlign' )[ $device ] ?? '' ) );
			if ( $capped ) {
				$search_fill[ $device ] = 'fill';
			}
		}

		$rules = array(
			'.sgs-accordion__filter'       => array(
				array(
					'value'        => $tier( 'filterBandPadding' ),
					'css'          => 'padding',
					'box'          => true,
					'unit_default' => 'px',
				),
			),
			'.sgs-accordion__chips'        => array(
				array(
					'value'     => $wrap,
					'css'       => 'flex-wrap',
					'transform' => $pick(
						array(
							'wrap'   => 'wrap',
							'nowrap' => 'nowrap',
						)
					),
				),
				array(
					'value'     => $wrap,
					'css'       => 'overflow-x',
					'transform' => $pick(
						array(
							'wrap'   => 'visible',
							'nowrap' => 'auto',
						)
					),
				),
				array(
					'value'     => $tier( 'filterChipsJustify' ),
					'css'       => 'justify-content',
					'transform' => $pick(
						array(
							'left'   => 'flex-start',
							'center' => 'center',
							'right'  => 'flex-end',
						)
					),
				),
				array(
					'value'        => $tier( 'filterChipsPadding' ),
					'css'          => 'padding',
					'box'          => true,
					'unit_default' => 'px',
				),
			),
			'.sgs-accordion__chip'         => array(
				array(
					'value'     => $wrap,
					'css'       => 'flex',
					'transform' => $pick(
						array(
							'wrap'   => '0 1 auto',
							'nowrap' => 'none',
						)
					),
				),
				array(
					'value'     => $wrap,
					'css'       => 'white-space',
					'transform' => $pick(
						array(
							'wrap'   => 'normal',
							'nowrap' => 'nowrap',
						)
					),
				),
				array(
					'value' => $tier( 'filterChipFontSize' ),
					'css'   => 'font-size',
				),
			),
			'.sgs-accordion__search'       => array(
				array(
					'value'     => $search_fill,
					'css'       => 'width',
					'transform' => $pick( array( 'fill' => '100%' ) ),
				),
				array(
					'value' => $tier( 'filterSearchMaxWidth' ),
					'css'   => 'max-width',
				),
				array(
					'value'     => $tier( 'filterSearchAlign' ),
					'css'       => 'margin-inline',
					'transform' => $pick(
						array(
							'left'   => '0 auto',
							'center' => 'auto',
							'right'  => 'auto 0',
						)
					),
				),
			),
			'.sgs-accordion__search-input' => array(
				array(
					'value' => $tier( 'filterSearchHeight' ),
					'css'   => 'min-height',
				),
				array(
					'value'        => $tier( 'filterSearchPadding' ),
					'css'          => 'padding',
					'box'          => true,
					'unit_default' => 'px',
				),
				array(
					'value' => $tier( 'filterSearchFontSize' ),
					'css'   => 'font-size',
				),
			),
		);
		$css   = '';
		foreach ( $rules as $selector => $specs ) {
			$css .= sgs_emit_responsive_css( $root_sel . ' ' . $selector, $specs );
		}
		// The chip's and the search box's text members; their size and family are printed above.
		$css .= sgs_typography_css_rule( $attributes, 'filterChip', $root_sel . ' .sgs-accordion__chip', '', false, false, sgs_object_attr_keys( 'sgs/accordion' ), array(), array( 'FontWeight', 'LineHeight', 'LetterSpacing', 'TextTransform' ) );
		$css .= sgs_typography_css_rule( $attributes, 'filterSearch', $root_sel . ' .sgs-accordion__search-input', '', false, false, sgs_object_attr_keys( 'sgs/accordion' ), array(), array( 'FontWeight', 'LineHeight', 'LetterSpacing', 'TextTransform' ) );
		return $css;
	}

	/**
	 * Load the filter's script module and stylesheet; called only by an accordion with the filter on.
	 *
	 * @return void
	 */
	function sgs_accordion_filter_enqueue(): void {
		$base = defined( 'SGS_BLOCKS_PATH' ) ? SGS_BLOCKS_PATH : dirname( __DIR__ ) . '/';
		$url  = defined( 'SGS_BLOCKS_URL' ) ? SGS_BLOCKS_URL : '';

		$css = 'assets/css/accordion-filter.css';
		if ( is_file( $base . $css ) ) {
			wp_enqueue_style( 'sgs-accordion-filter', $url . $css, array(), (string) filemtime( $base . $css ) );
		}

		$js = 'build/accordion-filter/index.js';
		if ( is_file( $base . $js ) ) {
			wp_enqueue_script_module( '@sgs/accordion-filter', $url . $js, array(), (string) filemtime( $base . $js ) );
		}
	}
}
