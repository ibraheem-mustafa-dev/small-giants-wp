<?php
/**
 * Child-process harness of BorderKitsMoveTest: renders the three shared kits' borders for a fixed set of cases and prints
 * the declarations that reach each element as JSON `{case: {"<context> || <selector>": ["prop:value", ...]}}`.
 *
 * Declaration SETS per context and selector, so rule grouping and declaration order may change and the printed values may not.
 * Run: php border-kits-harness.php > out.json
 *
 * @package SGS\Blocks\Tests
 */

define( 'ABSPATH', dirname( __DIR__, 3 ) . '/' );
define( 'SGS_BLOCKS_PATH', ABSPATH );
define( 'SGS_BLOCKS_VERSION', 't' );
require ABSPATH . 'scripts/qa/lib/wp-stubs.php';
require ABSPATH . 'includes/render-helpers.php';
if ( ! function_exists( '__' ) ) {
	function __( string $text, string $domain = '' ): string { // phpcs:ignore
		return $text;
	}
}
require_once ABSPATH . 'includes/media/media-values.php';
foreach ( glob( ABSPATH . 'includes/media/atoms/*.php' ) as $atom_file ) {
	require_once $atom_file;
}
require_once ABSPATH . 'includes/media/emit-none.php';

/**
 * Split CSS text into `context || selector` => sorted declaration list (a context is the chain of at-rule preludes).
 *
 * @param string   $css     CSS text.
 * @param string   $context At-rule chain so far.
 * @param string[] $out     Result, by reference.
 */
function sgs_kits_normalise( string $css, string $context, array &$out ): void {
	$i = 0;
	$n = strlen( $css );
	while ( $i < $n ) {
		$open = strpos( $css, '{', $i );
		if ( false === $open ) {
			break;
		}
		$prelude = trim( substr( $css, $i, $open - $i ) );
		$depth   = 1;
		$j       = $open + 1;
		while ( $j < $n && $depth > 0 ) {
			if ( '{' === $css[ $j ] ) {
				++$depth;
			} elseif ( '}' === $css[ $j ] ) {
				--$depth;
			}
			++$j;
		}
		$body = substr( $css, $open + 1, $j - $open - 2 );
		if ( 0 === strpos( $prelude, '@' ) && false === strpos( $prelude, '@font-face' ) ) {
			sgs_kits_normalise( $body, $context . '@' . trim( preg_replace( '/\s+/', ' ', $prelude ) ) . ' ', $out );
		} else {
			$key = $context . '|| ' . trim( preg_replace( '/\s*,\s*/', ',', $prelude ) );
			foreach ( preg_split( '/;(?![^(]*\))/', $body ) as $decl ) {
				$decl = trim( $decl );
				if ( '' !== $decl ) {
					$out[ $key ][] = preg_replace( '/\s*:\s*/', ':', $decl, 1 );
				}
			}
		}
		$i = $j;
	}
}

/**
 * Normalise one CSS string.
 *
 * @param string $css CSS text.
 * @return array<string,string[]>
 */
function sgs_kits_sets( string $css ): array {
	$out = array();
	sgs_kits_normalise( $css, '', $out );
	foreach ( $out as $key => $decls ) {
		$decls = array_values( array_unique( $decls ) );
		sort( $decls );
		$out[ $key ] = $decls;
	}
	ksort( $out );
	return $out;
}

$box  = static fn ( string $v ): array => array(
	'top'    => $v,
	'right'  => $v,
	'bottom' => $v,
	'left'   => $v,
);
$grad = 'linear-gradient(90deg,#f00,#00f)';

// ---- The button kit (prefix x) ------------------------------------------------------------------------------------
$sel   = '.u .btn';
$kit   = static fn ( array $a ): string => sgs_button_kit_css( $a, 'x', $sel );
$cases = array();

$cases['button unset']                     = $kit( array() );
$cases['button saved look']                = $kit(
	array(
		'xBorderStyle'       => 'dashed',
		'xBorderWidth'       => $box( '2px' ),
		'xColourBorder'      => 'accent',
		'xColourBorderHover' => '#ff0000',
		'xBorderRadius'      => array( 'desktop' => array( 'topLeft' => '4px', 'bottomRight' => '8px' ) ),
	)
);
$cases['button style without width']       = $kit( array( 'xBorderStyle' => 'dashed', 'xColourBorder' => '#123456' ) );
$cases['button none style']                = $kit( array( 'xBorderStyle' => 'none', 'xBorderWidth' => $box( '2px' ), 'xColourBorder' => '#123456' ) );
$cases['button width only']                = $kit( array( 'xBorderWidth' => $box( '3px' ) ) );
$cases['button gradient ring']             = $kit( array( 'xBorderWidth' => $box( '2px' ), 'xColourBorderGradient' => $grad, 'xColourBorderHover' => '#ff0000' ) );
$cases['button hover gradient only']       = $kit( array( 'xBorderWidth' => $box( '2px' ), 'xColourBorder' => '#000000', 'xColourBorderHoverGradient' => $grad ) );
$cases['button radius per device']         = $kit( array( 'xBorderRadius' => array( 'desktop' => array( 'topLeft' => '4px' ), 'tablet' => array( 'topLeft' => '2px' ), 'mobile' => array( 'topLeft' => '0' ) ) ) );
$cases['button radius string']             = $kit( array( 'xBorderRadius' => '6px' ) );
$cases['button hover colour only']         = $kit( array( 'xColourBorderHover' => '#ff0000' ) );
$cases['button element style scalars']     = sgs_button_element_style_css( array( 'ctaBorderWidth' => 3, 'ctaBorderRadius' => 6 ), 'cta', '.u .x' );
$cases['button element style bg layer']    = sgs_button_element_style_css(
	array(
		'ctaColourBackground' => 'primary',
		'ctaBorderStyle'      => 'solid',
		'ctaBorderWidth'      => $box( '1px' ),
		'ctaColourBorder'     => '#000',
		'ctaColourBorderHover' => '#f00',
	),
	'cta',
	'.u .x',
	true,
	true
);

// ---- The carousel dots kit (prefix dot) ---------------------------------------------------------------------------
$dots_sel = array(
	'group'        => '.u .dots',
	'dot'          => '.u .dot::before',
	'rest'         => '.u .dot:not(.dot--active)::before',
	'dot_hover'    => '.u .dot:not(.dot--active):hover::before',
	'active'       => '.u .dot--active::before',
	'active_hover' => '.u .dot--active:hover::before',
);
$dots     = static fn ( array $a ): string => sgs_carousel_dots_css( $a, 'dot', $dots_sel );

$cases['dots unset']            = $dots( array() );
$cases['dots saved string']     = $dots( array( 'dotBorderWidth' => '2px', 'dotBorderColour' => '#112233', 'dotRadius' => '50%' ) );
$cases['dots colour only']      = $dots( array( 'dotBorderColour' => '#112233' ) );
$cases['dots width only']       = $dots( array( 'dotBorderWidth' => '3px' ) );
$cases['dots radius only']      = $dots( array( 'dotRadius' => '4px' ) );
$cases['dots saved hover']      = $dots( array( 'dotBorderWidth' => '2px', 'dotBorderColour' => '#112233', 'dotBorderColourHover' => '#ff0000' ) );

// ---- The media atoms (slot prefix m) ------------------------------------------------------------------------------
$slot  = array( 'prefix' => 'm' );
$media = static function ( array $settings ) use ( $slot ): string {
	$attrs = array(
		'mSource' => array(
			'kind'   => 'image',
			'width'  => 1600,
			'height' => 900,
		),
	);
	foreach ( $settings as $base => $value ) {
		$attrs[ 'm' . $base ] = $value;
	}
	return sgs_media_atom_shape_emit( $slot, $attrs, 'u', false );
};
$n2 = array( 'top' => 2, 'right' => 2, 'bottom' => 2, 'left' => 2 );

$cases['media unset']              = $media( array() );
$cases['media saved flat']         = $media( array( 'BorderWidth' => $n2, 'BorderStyle' => 'dashed', 'BorderColour' => '#f00', 'BorderColourHover' => 'secondary' ) );
$cases['media width only']         = $media( array( 'BorderWidth' => array( 'top' => '3px' ) ) );
$cases['media none style']         = $media( array( 'BorderWidth' => $n2, 'BorderStyle' => 'none', 'BorderColour' => '#f00' ) );
$cases['media gradient']           = $media( array( 'BorderWidth' => $n2, 'BorderColourGradient' => $grad, 'Background' => '#ffffff' ) );
$cases['media gradient hover']     = $media( array( 'BorderWidth' => $n2, 'BorderColour' => '#f00', 'BorderColourGradient' => $grad, 'BorderColourHoverGradient' => 'linear-gradient(0deg,#000,#fff)' ) );
$cases['media radius corners']     = $media( array( 'Radius' => array( 'desktop' => array( 'topLeft' => 8, 'bottomRight' => '1rem' ) ) ) );

// ---- Target shapes the kits take now (per side, per device): no value of today's content, so no "before" ---------------
$tier_w = array(
	'desktop' => $box( '2px' ),
	'tablet'  => $box( '1px' ),
);
$cases['button per device width and colour'] = $kit(
	array(
		'xBorderWidth'       => $tier_w,
		'xBorderStyle'       => array( 'desktop' => 'solid', 'tablet' => 'dashed' ),
		'xColourBorder'      => array( 'desktop' => '#111111', 'mobile' => '#222222' ),
		'xColourBorderHover' => array( 'desktop' => '#aa0000', 'tablet' => '#bb0000' ),
	)
);
$cases['button per side style and colour']  = $kit(
	array(
		'xBorderWidth'  => $box( '2px' ),
		'xBorderStyle'  => array( 'top' => 'dashed', 'bottom' => 'dotted' ),
		'xColourBorder' => array( 'top' => '#111111', 'left' => '#222222' ),
	)
);
$cases['button one-side gradient ring']     = $kit(
	array(
		'xBorderWidth'         => array( 'top' => '3px' ),
		'xColourBorderGradient' => $grad,
	)
);
$cases['button guarded hover ring']         = sgs_button_kit_css(
	array( 'xBorderWidth' => $box( '2px' ), 'xColourBorderHoverGradient' => $grad ),
	'x',
	$sel,
	array( 'state_guard' => ':not([disabled])' )
);
$cases['button selector list gradient']     = sgs_button_kit_css(
	array( 'xBorderWidth' => $box( '2px' ), 'xColourBorderGradient' => $grad ),
	'x',
	'.u .a, .u .b'
);
$cases['dots per device width style colour hover'] = $dots(
	array(
		'dotBorderWidth'       => $tier_w,
		'dotBorderStyle'       => 'dashed',
		'dotBorderColour'      => array( 'desktop' => '#112233', 'mobile' => '#445566' ),
		'dotBorderColourHover' => array( 'desktop' => '#ff0000', 'tablet' => '#00ff00' ),
		'dotRadius'            => array( 'desktop' => array( 'topLeft' => '4px' ), 'tablet' => array( 'topLeft' => '2px' ) ),
	)
);
$cases['dots none style']                   = $dots( array( 'dotBorderWidth' => '2px', 'dotBorderStyle' => 'none' ) );
$cases['media per device width and colour'] = $media(
	array(
		'BorderWidth'       => array( 'desktop' => $n2, 'tablet' => array( 'top' => 1, 'right' => 1, 'bottom' => 1, 'left' => 1 ) ),
		'BorderStyle'       => array( 'desktop' => 'solid', 'tablet' => 'dashed' ),
		'BorderColour'      => array( 'desktop' => '#111111', 'mobile' => '#222222' ),
		'BorderColourHover' => array( 'desktop' => '#aa0000', 'tablet' => '#bb0000' ),
	)
);
$cases['media per side style and colour']   = $media(
	array(
		'BorderWidth'  => $n2,
		'BorderStyle'  => array( 'top' => 'dashed', 'bottom' => 'dotted' ),
		'BorderColour' => array( 'top' => '#111111', 'left' => '#222222' ),
	)
);
$cases['media one-side gradient ring']      = $media( array( 'BorderWidth' => array( 'top' => 3 ), 'BorderColourGradient' => $grad ) );
$cases['media zero width']                  = $media( array( 'BorderWidth' => array( 'top' => 0, 'right' => 0 ), 'BorderColour' => '#f00' ) );

$out = array();
foreach ( $cases as $name => $css ) {
	$out[ $name ] = sgs_kits_sets( $css );
}
echo json_encode( $out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES );
