<?php
/**
 * What a saved `sgs/button` looks like when its settings leave a property unset, and what the form's own Submit settings must hold
 * to look the same.
 *
 * An `sgs/button` with no padding, border, radius or font size of its own is painted by its stylesheet (`.sgs-button` and the preset
 * class `.sgs-button--<preset>`), whose values come from the site's button-preset tokens (`--wp--custom--button-presets--<preset>--*`)
 * with the stylesheet's own fallbacks. The form's Submit is painted by a different stylesheet and different attribute defaults. When
 * `Sgs_Form_Submit_Folder` removes the button, the look the visitor saw has to be written onto the `submit*` settings wherever the
 * form's own default differs, or the converted submit changes shape.
 *
 * Nothing here is a copy of a value. Both stylesheets and both `block.json` files are read as they ship (the built CSS on a server,
 * the source CSS in a checkout), every `var(--token, fallback)` is resolved against the site's tokens (theme.json `settings.custom`,
 * and the font sizes, handed in by the caller), and the two looks are compared. A value that cannot be resolved is
 * reported, never guessed.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

// The plugin loads this class at boot; a harness that does not gets it here.
if ( ! class_exists( __NAMESPACE__ . '\\Sgs_Button_Hover_Parts', false ) ) {
	require_once __DIR__ . '/class-sgs-button-hover-parts.php';
}

/**
 * Reads the two stylesheets and answers: which `submit*` settings carry this button's own look.
 */
final class Sgs_Button_Effective_Look {

	/**
	 * Stylesheet rules by selector, each a property map in source order.
	 *
	 * @var array<string,array<string,string>>
	 */
	private array $button_rules;

	/**
	 * Stylesheet rules of the form, same shape.
	 *
	 * @var array<string,array<string,string>>
	 */
	private array $form_rules;

	/**
	 * Custom property name (`--wp--custom--...`, `--wp--preset--...`) to value.
	 *
	 * @var array<string,string>
	 */
	private array $tokens;

	/**
	 * Attribute defaults of `sgs/button` (`block.json`).
	 *
	 * @var array<string,mixed>
	 */
	private array $button_defaults;

	/**
	 * Attribute defaults of `sgs/form` (`block.json`).
	 *
	 * @var array<string,mixed>
	 */
	private array $form_defaults;

	/**
	 * The two corner keys of the form's border radius setting, in CSS corner order.
	 */
	private const CORNERS = array(
		'border-top-left-radius'     => 'topLeft',
		'border-top-right-radius'    => 'topRight',
		'border-bottom-right-radius' => 'bottomRight',
		'border-bottom-left-radius'  => 'bottomLeft',
	);

	/**
	 * The four sides in CSS order.
	 */
	private const SIDES = array( 'top', 'right', 'bottom', 'left' );

	/**
	 * Build it from stylesheet text, token map and attribute defaults.
	 *
	 * @param string               $button_css      The `sgs/button` stylesheet.
	 * @param string               $form_css        The `sgs/form` stylesheet.
	 * @param array<string,string> $tokens          Custom property name to value (see `tokens()`).
	 * @param array<string,mixed>  $button_defaults `block.json` attribute defaults of `sgs/button`.
	 * @param array<string,mixed>  $form_defaults   `block.json` attribute defaults of `sgs/form`.
	 */
	public function __construct( string $button_css, string $form_css, array $tokens, array $button_defaults, array $form_defaults ) {
		$this->button_rules    = self::parse_rules( $button_css );
		$this->form_rules      = self::parse_rules( $form_css );
		$this->tokens          = $tokens;
		$this->button_defaults = $button_defaults;
		$this->form_defaults   = $form_defaults;
	}

	/**
	 * Build it from a plugin folder: the built stylesheet and `block.json` when the folder holds a build, else the source ones.
	 *
	 * @param string               $plugin_dir Plugin folder with a trailing slash.
	 * @param array<string,string> $tokens     Custom property name to value.
	 * @return self|null Null when a file is missing.
	 */
	public static function from_plugin( string $plugin_dir, array $tokens ): ?self {
		$read   = static function ( string $slug ) use ( $plugin_dir ): ?array {
			$candidates = array(
				array( $plugin_dir . 'build/blocks/' . $slug . '/style-index.css', $plugin_dir . 'build/blocks/' . $slug . '/block.json' ),
				array( $plugin_dir . 'src/blocks/' . $slug . '/style.css', $plugin_dir . 'src/blocks/' . $slug . '/block.json' ),
			);
			foreach ( $candidates as list( $css, $json ) ) {
				if ( is_readable( $css ) && is_readable( $json ) ) {
					$manifest = json_decode( (string) file_get_contents( $json ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local plugin file.
					if ( ! is_array( $manifest ) ) {
						return null;
					}
					$defaults = array();
					foreach ( (array) ( $manifest['attributes'] ?? array() ) as $name => $def ) {
						if ( is_array( $def ) && array_key_exists( 'default', $def ) ) {
							$defaults[ $name ] = $def['default'];
						}
					}
					return array( (string) file_get_contents( $css ), $defaults ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local plugin file.
				}
			}
			return null;
		};
		$button = $read( 'button' );
		$form   = $read( 'form' );
		if ( null === $button || null === $form ) {
			return null;
		}
		return new self( $button[0], $form[0], $tokens, $button[1], $form[1] );
	}

	/**
	 * The token map a site's global settings give: theme.json `custom` as `--wp--custom--a--b-c` and the font sizes as
	 * `--wp--preset--font-size--<slug>`, named the way WordPress prints them. A colour preset (`--wp--preset--color--<slug>`) is not
	 * listed: a site's colour slugs are defined by its theme's CSS as well as its palette, and the form's colour settings take the same
	 * slugs, so a colour variable is always read as the slug it names.
	 *
	 * @param array<string,mixed>  $custom     `settings.custom`.
	 * @param array<string,string> $font_sizes Font size slug to size.
	 * @return array<string,string>
	 */
	public static function tokens( array $custom, array $font_sizes ): array {
		$out  = array();
		$walk = static function ( array $node, string $prefix ) use ( &$walk, &$out ): void {
			foreach ( $node as $key => $value ) {
				$name = $prefix . '--' . strtolower( (string) preg_replace( '/([a-z0-9])([A-Z])/', '$1-$2', (string) $key ) );
				if ( is_array( $value ) ) {
					$walk( $value, $name );
				} elseif ( is_scalar( $value ) ) {
					$out[ $name ] = (string) $value;
				}
			}
		};
		$walk( $custom, '--wp--custom' );
		foreach ( $font_sizes as $slug => $size ) {
			$out[ '--wp--preset--font-size--' . $slug ] = $size;
		}
		return $out;
	}

	/**
	 * The `submit*` settings that carry the button's own look, for the settings the button did not state itself.
	 *
	 * @param array<string,mixed> $button The stored `sgs/button` attributes.
	 * @param array<string,mixed> $set    The form settings the fold already wrote from the button's explicit settings.
	 * @param array<string,mixed> $form   The stored `sgs/form` attributes.
	 * @param bool                $single_step Whether the form has no steps (so its narrow-container button stretch can be turned off for the one button).
	 * @return array{writes:array<string,mixed>,notes:string[],unresolved:string[]}
	 */
	public function carry( array $button, array $set, array $form, bool $single_step = false ): array {
		$writes     = array();
		$notes      = array();
		$unresolved = array();

		$preset = isset( $button['inheritStyle'] ) && is_string( $button['inheritStyle'] ) && '' !== $button['inheritStyle']
			? $button['inheritStyle']
			: (string) ( $this->button_defaults['inheritStyle'] ?? '' );
		$base   = $this->button_rules['.sgs-button'] ?? array();
		$named  = $this->button_rules[ '.sgs-button--' . $preset ] ?? null;
		if ( null === $named && ! in_array( $preset, array( '', 'custom', 'link' ), true ) ) {
			$unresolved[] = sprintf( 'the button style "%s" is a named preset whose look the stylesheet does not hold; padding, border, font and colours of the converted submit are not carried', $preset );
			return array(
				'writes'     => $writes,
				'notes'      => $notes,
				'unresolved' => $unresolved,
			);
		}
		$look = $this->cascade( array( $base, $named ?? array() ) );
		$mine = $this->cascade( array( $this->form_rules[':where(.sgs-form__button)'] ?? array(), $this->form_rules['.sgs-form__button'] ?? array() ) );

		$has = static fn( string $attr ): bool => array_key_exists( $attr, $set );
		// The form's own value for an attribute: its stored value, else the block's default.
		$form_default = fn( string $attr ) => $this->form_defaults[ $attr ] ?? '';
		$held         = static fn( string $attr ) => isset( $form[ $attr ] ) && '' !== $form[ $attr ] && array() !== $form[ $attr ] ? $form[ $attr ] : null;
		$put          = static function ( string $attr, $value, string $why ) use ( &$writes, &$notes ): void {
			$writes[ $attr ] = $value;
			$notes[]         = $why . ' -> ' . $attr;
		};

		// Padding: the button's own sides win over its stylesheet's, side by side; a box that differs from the form's is written whole.
		$pad_btn  = array();
		$pad_form = array();
		foreach ( self::SIDES as $side ) {
			$pad_btn[ $side ]  = $look[ 'padding-' . $side ] ?? '';
			$pad_form[ $side ] = $mine[ 'padding-' . $side ] ?? '';
		}
		$explicit = is_array( $set['submitPadding'] ?? null ) ? $set['submitPadding'] : array();
		$final    = array();
		foreach ( self::SIDES as $side ) {
			$final[ $side ] = isset( $explicit[ $side ] ) && '' !== $explicit[ $side ] ? (string) $explicit[ $side ] : $pad_btn[ $side ];
		}
		if ( in_array( '', $final, true ) ) {
			$unresolved[] = 'padding: a side of the button\'s padding did not resolve';
		} elseif ( array() !== array_diff_key( array_flip( self::SIDES ), array_filter( $explicit, static fn( $v ) => '' !== $v ) ) && ( self::box_differs( $final, $pad_form ) || ( null !== $held( 'submitPadding' ) && ! $has( 'submitPadding' ) ) ) ) {
			$put( 'submitPadding', $final, 'padding ' . implode( ' ', $final ) . ' (the button\'s look; the form\'s is ' . implode( ' ', $pad_form ) . ')' );
		}

		// Minimum height.
		$min_btn = self::px( $look['min-height'] ?? '' );
		$min_frm = self::px( $mine['min-height'] ?? '' ) ?? 0.0;
		$min_own = $button['minHeight'] ?? null;
		if ( ! $has( 'submitMinHeight' ) ) {
			$desktop = is_array( $min_own ) ? ( $min_own['desktop'] ?? null ) : $min_own;
			if ( null !== $desktop && ( 'auto' === $desktop || 0.0 === self::px( (string) $desktop ) ) ) {
				if ( $min_frm > 0 ) {
					$unresolved[] = sprintf( 'min-height: the button set "auto" (no floor); the form keeps its own %spx floor and cannot drop it', rtrim( rtrim( number_format( $min_frm, 2, '.', '' ), '0' ), '.' ) );
				}
			} elseif ( null !== $min_btn && ( abs( $min_btn - $min_frm ) > 0.01 || null !== $held( 'submitMinHeight' ) ) ) {
				$put( 'submitMinHeight', (int) round( $min_btn ), 'min-height ' . self::trim_px( $min_btn ) . ' (the button\'s look; the form\'s is ' . self::trim_px( $min_frm ) . ')' );
			}
		}

		// Border: width and style from the preset (or none), colour from the preset's border colour.
		$bw_btn = array();
		$bw_frm = array();
		foreach ( self::SIDES as $side ) {
			$bw_btn[ $side ] = $look[ 'border-' . $side . '-width' ] ?? '0';
			$bw_frm[ $side ] = $mine[ 'border-' . $side . '-width' ] ?? '0';
		}
		$style_btn  = $look['border-style'] ?? 'none';
		$btn_border = 'none' !== $style_btn && 'hidden' !== $style_btn && array_filter( $bw_btn, static fn( $w ) => ( self::px( $w ) ?? 0.0 ) > 0 );
		if ( ! $has( 'submitBorderWidth' ) && ! $has( 'submitBorderStyle' ) ) {
			if ( $btn_border && self::box_differs( $bw_btn, $bw_frm ) ) {
				$put( 'submitBorderWidth', $bw_btn, 'border width ' . implode( ' ', $bw_btn ) . ' (the button\'s look; the form draws none)' );
				$put( 'submitBorderStyle', $style_btn, 'border style ' . $style_btn );
			}
		}
		$border_drawn = $has( 'submitBorderWidth' ) || isset( $writes['submitBorderWidth'] );
		if ( $border_drawn && ! $has( 'submitColourBorder' ) ) {
			$colour = self::colour( (string) ( $look['--sgs-btn-border'] ?? '' ) );
			if ( '' !== $colour && $colour !== $form_default( 'submitColourBorder' ) ) {
				$put( 'submitColourBorder', $colour, 'border colour ' . $colour );
			}
		}

		// Radius: the four corners.
		if ( ! $has( 'submitBorderRadius' ) ) {
			$r_btn = array();
			$r_frm = array();
			foreach ( self::CORNERS as $prop => $key ) {
				$r_btn[ $key ] = $look[ $prop ] ?? '0';
				$r_frm[ $key ] = $mine[ $prop ] ?? '0';
			}
			if ( self::box_differs( $r_btn, $r_frm ) || null !== $held( 'submitBorderRadius' ) ) {
				$put( 'submitBorderRadius', array( 'desktop' => $r_btn ), 'radius ' . implode( ' ', $r_btn ) . ' (the button\'s look; the form\'s is ' . implode( ' ', $r_frm ) . ')' );
			}
		}

		// Type: size, weight, line height, letter spacing, case.
		if ( ! $has( 'submitFontSize' ) ) {
			$size_btn = self::length( $look['font-size'] ?? '' );
			$size_frm = self::px( $mine['font-size'] ?? '' );
			if ( null === $size_btn ) {
				$unresolved[] = 'font-size: the button\'s size did not resolve to a number and a unit';
			} elseif ( null === $size_frm || self::px( $look['font-size'] ?? '' ) !== $size_frm || null !== $held( 'submitFontSize' ) ) {
				$put( 'submitFontSize', array( 'desktop' => $size_btn[0] ), 'font size ' . $look['font-size'] . ' (the button\'s look)' );
				if ( 'px' !== $size_btn[1] ) {
					$writes['submitFontSizeUnit'] = $size_btn[1];
				}
			}
		}
		if ( ! $has( 'submitFontWeight' ) ) {
			$weight_btn = $look['font-weight'] ?? '';
			if ( '' !== $weight_btn && ( ( $mine['font-weight'] ?? '' ) !== $weight_btn || null !== $held( 'submitFontWeight' ) ) ) {
				$put( 'submitFontWeight', $weight_btn, 'font weight ' . $weight_btn . ' (the button\'s look)' );
			}
		}
		if ( ! $has( 'submitLineHeight' ) ) {
			$lh_btn = $look['line-height'] ?? '';
			$lh_frm = $mine['line-height'] ?? '';
			if ( '' !== $lh_btn && is_numeric( $lh_btn ) && ( ! is_numeric( $lh_frm ) || abs( (float) $lh_btn - (float) $lh_frm ) > 0.0001 || null !== $held( 'submitLineHeight' ) ) ) {
				$put( 'submitLineHeight', array( 'desktop' => 0 + $lh_btn ), 'line height ' . $lh_btn . ' (the button\'s look; the form\'s is ' . $lh_frm . ')' );
				if ( 'em' !== ( $this->form_defaults['submitLineHeightUnit'] ?? 'em' ) ) {
					$writes['submitLineHeightUnit'] = 'em';
				}
			} elseif ( '' !== $lh_btn && ! is_numeric( $lh_btn ) ) {
				$unresolved[] = 'line-height: "' . $lh_btn . '" is not a plain multiple';
			}
		}
		if ( ! $has( 'submitLetterSpacing' ) ) {
			$ls = self::length( $look['letter-spacing'] ?? '' );
			if ( null !== $ls && abs( (float) $ls[0] ) > 0 && in_array( $ls[1], array( 'px', 'em', 'rem' ), true ) ) {
				$put( 'submitLetterSpacing', array( 'desktop' => $ls[0] ), 'letter spacing ' . $look['letter-spacing'] . ' (the button\'s look)' );
				$writes['submitLetterSpacingUnit'] = $ls[1];
			} elseif ( '' !== ( $look['letter-spacing'] ?? '' ) && null === $ls ) {
				$unresolved[] = 'letter-spacing: "' . $look['letter-spacing'] . '" did not resolve to a number and a unit';
			}
		}
		if ( ! $has( 'submitTextTransform' ) ) {
			$tt = $look['text-transform'] ?? '';
			if ( in_array( $tt, array( 'none', 'uppercase', 'lowercase', 'capitalize' ), true ) && 'none' !== $tt ) {
				$put( 'submitTextTransform', $tt, 'text case ' . $tt . ' (the button\'s look)' );
			}
		}

		// Colours at rest and on hover.
		$bg       = self::colour( (string) ( $look['--sgs-btn-bg'] ?? '' ) );
		$text     = self::colour( (string) ( $look['--sgs-btn-color'] ?? '' ) );
		$bg_hov   = self::colour( (string) ( $look['--sgs-btn-bg-hover'] ?? '' ) );
		$text_hov = self::colour( (string) ( $look['--sgs-btn-color-hover'] ?? '' ) );
		$bdr_hov  = self::colour( (string) ( $look['--sgs-btn-border-hover'] ?? '' ) );
		$bdr      = self::colour( (string) ( $look['--sgs-btn-border'] ?? '' ) );
		$colours  = array(
			array( 'submitBackground', $bg, $form_default( 'submitBackground' ), 'background' ),
			array( 'submitColour', $text, $form_default( 'submitColour' ), 'text colour' ),
		);
		foreach ( $colours as list( $attr, $target, $default, $label ) ) {
			if ( ! $has( $attr ) && '' !== $target && ( $target !== $default || ( null !== $held( $attr ) && $held( $attr ) !== $target ) ) ) {
				$put( $attr, $target, $label . ' ' . $target . ' (the button\'s look; the form\'s is ' . ( '' === $default ? 'none' : $default ) . ')' );
			}
		}
		$hover = array(
			array( 'submitBackgroundHover', $bg_hov, $bg, 'hover background' ),
			array( 'submitColourHover', $text_hov, $text, 'hover text colour' ),
		);
		if ( $border_drawn ) {
			$hover[] = array( 'submitColourBorderHover', $bdr_hov, $bdr, 'hover border colour' );
		}
		foreach ( $hover as list( $attr, $target, $rest, $label ) ) {
			if ( ! $has( $attr ) && '' !== $target && $target !== $rest ) {
				$put( $attr, $target, $label . ' ' . $target . ' (the button\'s look)' );
			}
		}
		if ( '' === $bg && '' === $text ) {
			$unresolved[] = 'colours: the button style "' . $preset . '" sets no colours, so the form\'s own colours stay';
		}

		// The icon: its size follows the font (1em) and the button sets no gap of its own, while the form's defaults are 18px and 10px.
		$has_icon = ( isset( $button['icon'] ) && '' !== $button['icon'] ) || ( isset( $button['iconSvg'] ) && '' !== $button['iconSvg'] );
		if ( $has_icon ) {
			if ( ! $has( 'navIconSize' ) ) {
				$stated  = is_array( $set['submitFontSize'] ?? null ) ? ( $set['submitFontSize']['desktop'] ?? null ) : null;
				$font_px = is_numeric( $stated ) ? self::px( $stated . ( $set['submitFontSizeUnit'] ?? 'px' ) ) : self::px( $look['font-size'] ?? '' );
				$def     = (float) ( $this->form_defaults['navIconSize'] ?? 18 );
				if ( null !== $font_px && abs( $font_px - $def ) > 0.01 ) {
					$put( 'navIconSize', floor( $font_px ) === round( $font_px, 2 ) ? (int) $font_px : round( $font_px, 2 ), 'icon size ' . self::trim_px( $font_px ) . ' (1em of the button\'s font; the form\'s is ' . self::trim_px( $def ) . ')' );
				}
			}
			if ( ! $has( 'navIconGap' ) ) {
				$gap_btn = $look['gap'] ?? $look['column-gap'] ?? '0';
				$gap_def = (string) ( $this->form_defaults['navIconGap'] ?? '10px' );
				if ( self::px( $gap_btn ) !== self::px( $gap_def ) ) {
					$put( 'navIconGap', 0.0 === self::px( $gap_btn ) ? '0px' : $gap_btn, 'icon gap ' . $gap_btn . ' (the button\'s look; the form\'s is ' . $gap_def . ')' );
				}
			}
		}

		// Width: a button that fits its text at every device must not stretch when the form's container is narrow.
		$widths = is_array( $button['widthType'] ?? null ) ? $button['widthType'] : array( 'desktop' => $button['widthType'] ?? ( $this->button_defaults['widthType']['desktop'] ?? 'fit' ) );
		if ( $single_step && ! in_array( 'full', $widths, true ) && ! array_key_exists( 'stretchButtonsNarrow', $form ) ) {
			$put( 'stretchButtonsNarrow', false, 'width fits the text at every device (the form stretches its buttons in a narrow container unless told not to)' );
		}

		// What the preset adds to the button on hover and at rest: its shadows and its hover movement.
		$token = '--wp--custom--button-presets--' . $preset . '--';
		foreach ( array(
			'shadow'       => 'submitShadow',
			'hover-shadow' => 'submitShadowHover',
		) as $role => $attr ) {
			$shadow = trim( (string) ( $this->tokens[ $token . $role ] ?? '' ) );
			if ( '' !== $shadow && ! $has( $attr ) ) {
				$put( $attr, $shadow, 'the preset "' . $preset . '" ' . $role . ' ' . $shadow );
			}
		}
		// A button with its own built-in lift switched off (`builtInHoverLift` false, class `sgs-button--hover-still`) held still on hover by its preset.
		$this->carry_hover_movement( $preset, $set, $form, $writes, $notes, $unresolved, false === ( $button['builtInHoverLift'] ?? true ) );

		return array(
			'writes'     => $writes,
			'notes'      => $notes,
			'unresolved' => $unresolved,
		);
	}

	/**
	 * The hover movement the button's preset gives it, written as the form's `submit-button` Motion hover (translateX, translateY, scale).
	 *
	 * The preset's `hover-transform` (its own, else the site's `default` preset's) is split by `Sgs_Button_Hover_Parts` into a lift, a scale and
	 * a rotation. The form's Submit already lifts by the `default` preset's lift token, so a movement that is only that lift is left to it.
	 * A value the button's own Motion hover already holds, or the form's, is kept. A rotation, or a transform that cannot be split, is reported.
	 * A button held still (`$still`) takes no movement from its preset: only the zero distances that cancel the default preset's lift are written.
	 *
	 * @param string              $preset     The button's style preset.
	 * @param array<string,mixed> $set        The settings the fold wrote.
	 * @param array<string,mixed> $form       The stored `sgs/form` attributes.
	 * @param array<string,mixed> $writes     Settings to write (added to).
	 * @param string[]            $notes      Notes (added to).
	 * @param string[]            $unresolved What could not be carried (added to).
	 * @param bool                $still      Whether the button's own preset movement is switched off.
	 */
	private function carry_hover_movement( string $preset, array $set, array $form, array &$writes, array &$notes, array &$unresolved, bool $still = false ): void {
		$own      = trim( (string) ( $this->tokens[ '--wp--custom--button-presets--' . $preset . '--hover-transform' ] ?? '' ) );
		$default  = trim( (string) ( $this->tokens['--wp--custom--button-presets--default--hover-transform'] ?? '' ) );
		$wanted   = '' !== $own ? $own : $default;
		$parts    = $still ? array() : Sgs_Button_Hover_Parts::split( $wanted );
		$form_has = Sgs_Button_Hover_Parts::split( $default );
		if ( isset( $parts[ Sgs_Button_Hover_Parts::WHOLE_MARKER ] ) ) {
			$unresolved[] = sprintf( 'the preset "%s" hover movement "%s" is more than a lift, a scale and a rotation in that order, so the form\'s Submit does not carry it', $preset, $wanted );
			return;
		}
		if ( isset( $parts['hover-rotate'] ) ) {
			$unresolved[] = sprintf( 'the preset "%s" hover movement turns the button (%s); the form\'s Submit hover carries a lift and a scale only', $preset, $parts['hover-rotate'] );
		}
		$lift      = self::translation( $parts['hover-lift'] ?? '' );
		$grow      = isset( $parts['hover-scale'] ) ? (float) trim( substr( $parts['hover-scale'], 6 ), ')' ) : 1.0;
		$rests     = self::translation( $form_has['hover-lift'] ?? '' );
		$same_lift = abs( $lift[0] - $rests[0] ) < 0.0001 && abs( $lift[1] - $rests[1] ) < 0.0001;
		$same_grow = abs( $grow - 1.0 ) < 0.0001;
		$motion = is_array( $set['sgsMotion'] ?? null ) ? $set['sgsMotion'] : ( is_array( $form['sgsMotion'] ?? null ) ? $form['sgsMotion'] : array( 'v' => 1 ) );
		$values = $motion['elements']['submit-button']['hover']['state']['values'] ?? array();
		$values = is_array( $values ) ? $values : array();
		$moves  = array(
			'translateX' => $same_lift || ( abs( $lift[0] ) < 0.0001 && abs( $rests[0] ) < 0.0001 ) ? null : $lift[0],
			'translateY' => $same_lift || ( abs( $lift[1] ) < 0.0001 && abs( $rests[1] ) < 0.0001 ) ? null : $lift[1],
			'scale'      => $same_grow ? null : $grow,
		);
		$added  = array();
		foreach ( $moves as $field => $value ) {
			if ( null !== $value && ! array_key_exists( $field, $values ) ) {
				$values[ $field ] = $value;
				$added[]          = $field . ' ' . $value;
			}
		}
		if ( array() === $added ) {
			return;
		}
		$motion['elements']                                       = is_array( $motion['elements'] ?? null ) ? $motion['elements'] : array();
		$motion['elements']['submit-button']                      = is_array( $motion['elements']['submit-button'] ?? null ) ? $motion['elements']['submit-button'] : array();
		$motion['elements']['submit-button']['hover']             = is_array( $motion['elements']['submit-button']['hover'] ?? null ) ? $motion['elements']['submit-button']['hover'] : array();
		$motion['elements']['submit-button']['hover']['state']    = is_array( $motion['elements']['submit-button']['hover']['state'] ?? null ) ? $motion['elements']['submit-button']['hover']['state'] : array();
		$motion['elements']['submit-button']['hover']['state']['values'] = $values;
		$writes['sgsMotion'] = $motion;
		$notes[]             = 'the preset "' . $preset . '" hover movement (' . implode( ', ', $added ) . ') -> sgsMotion.elements.submit-button.hover.state.values';
	}

	/**
	 * The x and y of a `translate(<x>px, <y>px)` value; zero for none.
	 *
	 * @param string $value A lift part from `Sgs_Button_Hover_Parts::split()`.
	 * @return array{0:float,1:float}
	 */
	private static function translation( string $value ): array {
		return 1 === preg_match( '/^translate\(\s*(-?[\d.]+)px\s*,\s*(-?[\d.]+)px\s*\)$/', $value, $m ) ? array( (float) $m[1], (float) $m[2] ) : array( 0.0, 0.0 );
	}

	/**
	 * Merge declaration sets in order into one resolved property map, shorthands expanded to sides and corners.
	 *
	 * @param array<int,array<string,string>> $sets Declaration maps, earliest first.
	 * @return array<string,string>
	 */
	private function cascade( array $sets ): array {
		$out = array();
		foreach ( $sets as $decls ) {
			foreach ( $decls as $prop => $raw ) {
				$value = trim( $this->resolve( $raw ) );
				if ( 0 === strpos( $prop, '--' ) ) {
					$out[ $prop ] = $value;
					continue;
				}
				switch ( $prop ) {
					case 'padding':
					case 'border-width':
						$sides = self::box_values( $value );
						foreach ( self::SIDES as $i => $side ) {
							$key         = 'padding' === $prop ? 'padding-' . $side : 'border-' . $side . '-width';
							$out[ $key ] = $sides[ $i ] ?? '';
						}
						break;
					case 'border-radius':
						$corners = self::box_values( $value );
						$i       = 0;
						foreach ( array_keys( self::CORNERS ) as $corner ) {
							$out[ $corner ] = $corners[ $i++ ] ?? '';
						}
						break;
					case 'border':
						if ( 'none' === $value || '0' === $value ) {
							foreach ( self::SIDES as $side ) {
								$out[ 'border-' . $side . '-width' ] = '0';
							}
							$out['border-style'] = 'none';
						}
						break;
					default:
						$out[ $prop ] = $value;
				}
			}
		}
		return $out;
	}

	/**
	 * Resolve every `var(--name, fallback)` in a value against the tokens; a colour preset stays a `@@color:slug@@` marker.
	 *
	 * @param string $value Declaration value.
	 * @param int    $depth Recursion guard.
	 */
	private function resolve( string $value, int $depth = 0 ): string {
		if ( $depth > 12 ) {
			return '';
		}
		$at = strpos( $value, 'var(' );
		while ( false !== $at ) {
			$len   = strlen( $value );
			$level = 1;
			$end   = $at + 4;
			while ( $end < $len && $level > 0 ) {
				if ( '(' === $value[ $end ] ) {
					++$level;
				} elseif ( ')' === $value[ $end ] ) {
					--$level;
				}
				++$end;
			}
			$inner = substr( $value, $at + 4, $end - $at - 5 );
			$parts = self::split_top( $inner, ',', 1 );
			$name  = trim( $parts[0] );
			$fall  = $parts[1] ?? null;
			if ( 0 === strpos( $name, '--wp--preset--color--' ) ) {
				$repl = '@@color:' . substr( $name, strlen( '--wp--preset--color--' ) ) . '@@';
			} elseif ( isset( $this->tokens[ $name ] ) ) {
				$repl = $this->resolve( $this->tokens[ $name ], $depth + 1 );
			} elseif ( null !== $fall ) {
				$repl = $this->resolve( trim( $fall ), $depth + 1 );
			} else {
				$repl = '';
			}
			$value = substr( $value, 0, $at ) . $repl . substr( $value, $end );
			$at    = strpos( $value, 'var(' );
		}
		return $value;
	}

	/**
	 * Parse a stylesheet's top-level rules (at-rules skipped) into selector to property map.
	 *
	 * @param string $css Stylesheet text.
	 * @return array<string,array<string,string>>
	 */
	private static function parse_rules( string $css ): array {
		$css = (string) preg_replace( '~/\*.*?\*/~s', '', $css );
		$out = array();
		$len = strlen( $css );
		$i   = 0;
		while ( $i < $len ) {
			$open = strpos( $css, '{', $i );
			if ( false === $open ) {
				break;
			}
			$prelude = trim( substr( $css, $i, $open - $i ) );
			$level   = 1;
			$j       = $open + 1;
			while ( $j < $len && $level > 0 ) {
				if ( '{' === $css[ $j ] ) {
					++$level;
				} elseif ( '}' === $css[ $j ] ) {
					--$level;
				}
				++$j;
			}
			$body = substr( $css, $open + 1, $j - $open - 2 );
			$i    = $j;
			$cut  = strrpos( $prelude, ';' );
			if ( false !== $cut ) {
				$prelude = trim( substr( $prelude, $cut + 1 ) );
			}
			if ( '' === $prelude || '@' === $prelude[0] ) {
				continue;
			}
			$decls = array();
			foreach ( self::split_top( $body, ';' ) as $decl ) {
				$colon = strpos( $decl, ':' );
				if ( false === $colon ) {
					continue;
				}
				$prop = strtolower( trim( substr( $decl, 0, $colon ) ) );
				$val  = trim( (string) preg_replace( '/\s*!important\s*$/i', '', substr( $decl, $colon + 1 ) ) );
				if ( '' !== $prop && '' !== $val ) {
					$decls[ $prop ] = $val;
				}
			}
			foreach ( self::split_top( $prelude, ',' ) as $selector ) {
				$selector = trim( $selector );
				if ( '' !== $selector ) {
					$out[ $selector ] = array_merge( $out[ $selector ] ?? array(), $decls );
				}
			}
		}
		return $out;
	}

	/**
	 * Split a string at a separator that sits outside parentheses.
	 *
	 * @param string $text  Text.
	 * @param string $sep   One-character separator.
	 * @param int    $limit Maximum parts (0 = no limit).
	 * @return string[]
	 */
	private static function split_top( string $text, string $sep, int $limit = 0 ): array {
		$parts = array();
		$level = 0;
		$start = 0;
		$len   = strlen( $text );
		for ( $k = 0; $k < $len; $k++ ) {
			$c = $text[ $k ];
			if ( '(' === $c ) {
				++$level;
			} elseif ( ')' === $c ) {
				--$level;
			} elseif ( $c === $sep && 0 === $level && ( 0 === $limit || count( $parts ) < $limit ) ) {
				$parts[] = substr( $text, $start, $k - $start );
				$start   = $k + 1;
			}
		}
		$parts[] = substr( $text, $start );
		return $parts;
	}

	/**
	 * A 1 to 4 value box shorthand as top, right, bottom, left.
	 *
	 * @param string $value Shorthand value.
	 * @return string[] Four values, or an empty array when it has none.
	 */
	private static function box_values( string $value ): array {
		$v = preg_split( '/\s+/', trim( $value ) );
		if ( ! is_array( $v ) || '' === $v[0] ) {
			return array();
		}
		$n = count( $v );
		if ( $n > 4 ) {
			return array();
		}
		return array( $v[0], $v[1] ?? $v[0], $v[2] ?? $v[0], $v[3] ?? ( $v[1] ?? $v[0] ) );
	}

	/**
	 * Pixels of a length (`rem` and `em` read at 16px), or null when it is not one.
	 *
	 * @param string $value Length.
	 */
	private static function px( string $value ): ?float {
		if ( ! preg_match( '/^\s*(-?\d*\.?\d+)\s*(px|rem|em)?\s*$/', $value, $m ) ) {
			return null;
		}
		return (float) $m[1] * ( 'px' === ( $m[2] ?? 'px' ) ? 1 : 16 );
	}

	/**
	 * A number and its unit.
	 *
	 * @param string $value Length.
	 * @return array{0:int|float,1:string}|null
	 */
	private static function length( string $value ): ?array {
		if ( ! preg_match( '/^\s*(-?\d*\.?\d+)\s*(px|rem|em)\s*$/', $value, $m ) ) {
			return null;
		}
		return array( 0 + $m[1], $m[2] );
	}

	/**
	 * A length for a message.
	 *
	 * @param float $px Pixels.
	 */
	private static function trim_px( float $px ): string {
		return rtrim( rtrim( number_format( $px, 2, '.', '' ), '0' ), '.' ) . 'px';
	}

	/**
	 * Whether two side or corner maps differ (lengths compared in pixels).
	 *
	 * @param array<string,string> $a First map.
	 * @param array<string,string> $b Second map.
	 */
	private static function box_differs( array $a, array $b ): bool {
		foreach ( $a as $key => $value ) {
			$other = (string) ( $b[ $key ] ?? '' );
			$pa    = self::px( (string) $value );
			$pb    = self::px( $other );
			if ( null !== $pa && null !== $pb ? abs( $pa - $pb ) > 0.01 : (string) $value !== $other ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * A resolved colour as the form's colour setting holds it: a palette slug, or the colour itself; empty when it is none.
	 *
	 * @param string $value Resolved value.
	 */
	private static function colour( string $value ): string {
		$value = trim( $value );
		if ( preg_match( '/^@@color:([a-z0-9-]+)@@$/', $value, $m ) ) {
			return $m[1];
		}
		return ( '' === $value || false !== strpos( $value, '@@' ) ) ? '' : $value;
	}
}
