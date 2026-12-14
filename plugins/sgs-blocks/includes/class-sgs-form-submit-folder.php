<?php
/**
 * Turns an `sgs/button` with `isSubmit` inside an `sgs/form` into the form's own Submit settings, in one post's block content.
 *
 * A form draws its own Submit button (`submitLabel`, `sendingLabel`, the `submit*` look settings, the `navIcon*` icon settings), so a
 * hand-placed submit button inside it is the form's own button held twice. The first `isSubmit` button of each form (at any depth,
 * not inside a form nested in it) is read once: every setting it stores that the form can express moves onto the form (table below);
 * a setting the form cannot express is reported, never lost silently; the button block is then removed from the content. A second
 * `isSubmit` button of the same form stays what it is and is reported. Where the button sat (at the start of its own row of the
 * form's grid unless it filled the row or carried an auto margin), the space above it (its top margin) and the keyboard-focus
 * setting also move, so a one-step form's converted submit sits where the button sat, at the same distance below the last field. A value the form already holds that differs from the
 * button's is replaced by the button's (the button is what a visitor saw) and reported. Only the attribute JSON of the changed form
 * comment and the removed button comment change; every other byte of the post is untouched.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/class-sgs-button-effective-look.php';

/**
 * Pure mapping plus the text patcher. Used by `wp sgs form-submit-migrate`.
 */
final class Sgs_Form_Submit_Folder {

	/**
	 * The button's own stylesheet look, for the settings a button leaves unset (null: only the stated settings move).
	 *
	 * @var Sgs_Button_Effective_Look|null
	 */
	private ?Sgs_Button_Effective_Look $look;

	/**
	 * Set the effective look used for the button's unset padding, border, radius, type and colours.
	 *
	 * @param Sgs_Button_Effective_Look|null $look The look reader, or null for none.
	 */
	public function __construct( ?Sgs_Button_Effective_Look $look = null ) {
		$this->look = $look;
	}

	const TIERS = array( 'desktop', 'tablet', 'mobile' );

	/**
	 * The button setting and the form setting that holds it, copied as stored (same shape on both blocks).
	 */
	const SAME_SHAPE = array(
		'label'                         => 'submitLabel',
		'sendingLabel'                  => 'sendingLabel',
		'colourText'                    => 'submitColour',
		'colourBackground'              => 'submitBackground',
		'colourBackgroundHover'         => 'submitBackgroundHover',
		'colourTextHover'               => 'submitColourHover',
		'colourBackgroundGradient'      => 'submitBackgroundGradient',
		'colourBackgroundHoverGradient' => 'submitBackgroundHoverGradient',
		'colourTextGradient'            => 'submitColourGradient',
		'colourTextHoverGradient'       => 'submitColourHoverGradient',
		'borderColour'                  => 'submitColourBorder',
		'borderColourHover'             => 'submitColourBorderHover',
		'borderStyle'                   => 'submitBorderStyle',
		'borderWidth'                   => 'submitBorderWidth',
		'borderRadius'                  => 'submitBorderRadius',
		'boxShadow'                     => 'submitShadow',
		'boxShadowColour'               => 'submitShadowColour',
		'boxShadowHover'                => 'submitShadowHover',
		'boxShadowColourHover'          => 'submitShadowColourHover',
		'shadowLiftOnHover'             => 'submitShadowLiftOnHover',
		'fontWeight'                    => 'submitFontWeight',
		'fontSize'                      => 'submitFontSize',
		'fontSizeUnit'                  => 'submitFontSizeUnit',
		'fontStyle'                     => 'submitFontStyle',
		'fontFamily'                    => 'submitFontFamily',
		'lineHeight'                    => 'submitLineHeight',
		'lineHeightUnit'                => 'submitLineHeightUnit',
		'letterSpacing'                 => 'submitLetterSpacing',
		'textTransform'                 => 'submitTextTransform',
		'textDecoration'                => 'submitTextDecoration',
		'textAlign'                     => 'submitTextAlign',
		'textWrap'                      => 'submitTextWrap',
		'textStrokeWidth'               => 'submitTextStrokeWidth',
		'textStrokeColour'              => 'submitTextStrokeColour',
		'textStrokeColourHover'         => 'submitTextStrokeColourHover',
		'textColumns'                   => 'submitTextColumns',
		'writingMode'                   => 'submitWritingMode',
		'icon'                          => 'navIcon',
		'iconSvg'                       => 'navIconSvg',
		'iconColour'                    => 'submitIconColour',
		'iconBackground'                => 'submitIconBackground',
		'iconShapeSize'                 => 'submitIconShapeSize',
	);

	/**
	 * Button settings that never carry a look: stored by the editor or by a draft clone, and nothing a form's Submit needs.
	 */
	const NOT_A_SETTING = array( 'isSubmit', 'addProductId' );

	/**
	 * Whether a stored value is empty (nothing to move).
	 *
	 * @param mixed $value Stored value.
	 */
	private static function is_empty( $value ): bool {
		return null === $value || '' === $value || array() === $value;
	}

	/**
	 * The desktop value of a per-device object, and the other devices that hold a different value.
	 *
	 * @param mixed $value Stored value: a tier object, or already one value.
	 * @return array{value:mixed,dropped:array<string,mixed>}
	 */
	private static function desktop_of( $value ): array {
		if ( ! is_array( $value ) || ! array_intersect( self::TIERS, array_keys( $value ) ) ) {
			return array(
				'value'   => $value,
				'dropped' => array(),
			);
		}
		$set = array();
		foreach ( self::TIERS as $tier ) {
			if ( isset( $value[ $tier ] ) && ! self::is_empty( $value[ $tier ] ) ) {
				$set[ $tier ] = $value[ $tier ];
			}
		}
		if ( array() === $set ) {
			return array(
				'value'   => null,
				'dropped' => array(),
			);
		}
		$keep    = $set['desktop'] ?? reset( $set );
		$dropped = array();
		foreach ( $set as $tier => $one ) {
			if ( $one !== $keep ) {
				$dropped[ $tier ] = $one;
			}
		}
		return array(
			'value'   => $keep,
			'dropped' => $dropped,
		);
	}

	/**
	 * A whole number of pixels from a stored value (`60`, `"60"`, `"60px"`), or null.
	 *
	 * @param mixed $value Stored value.
	 */
	private static function pixels( $value ): ?int {
		if ( is_int( $value ) || is_float( $value ) || ( is_string( $value ) && is_numeric( trim( $value ) ) ) ) {
			return (int) round( (float) $value );
		}
		if ( is_string( $value ) && 1 === preg_match( '/^\s*(\d+(?:\.\d+)?)px\s*$/', $value, $m ) ) {
			return (int) round( (float) $m[1] );
		}
		return null;
	}

	/**
	 * What one submit button's stored settings become on the form.
	 *
	 * @param array<string,mixed>            $button Stored attributes of the `sgs/button`.
	 * @param array<string,mixed>            $form   Stored attributes of the `sgs/form`.
	 * @param Sgs_Button_Effective_Look|null $look The button stylesheet's look for unset settings, or null.
	 * @param bool                           $single_step Whether the form has no steps.
	 * @return array{attrs:array<string,mixed>,moved:string[],unmapped:array<string,string>,dropped:array<string,string>,replaced:string[],look:string[]}
	 */
	public static function fold( array $button, array $form, ?Sgs_Button_Effective_Look $look = null, bool $single_step = false ): array {
		$set      = array();
		$moved    = array();
		$unmapped = array();
		$dropped  = array();
		$note     = static function ( string $from, string $to, $value ) use ( &$set, &$moved ): void {
			$set[ $to ] = $value;
			$moved[]    = $from . ' -> ' . $to;
		};
		$handled  = array();
		foreach ( self::SAME_SHAPE as $from => $to ) {
			if ( array_key_exists( $from, $button ) && ! self::is_empty( $button[ $from ] ) ) {
				$note( $from, $to, $button[ $from ] );
			}
			$handled[ $from ] = true;
		}
		// The form's letter spacing unit defaults to em, the button's to px: a stored spacing keeps the unit it was drawn in.
		if ( isset( $set['submitLetterSpacing'] ) ) {
			$set['submitLetterSpacingUnit'] = is_string( $button['letterSpacingUnit'] ?? null ) && '' !== $button['letterSpacingUnit'] ? $button['letterSpacingUnit'] : 'px';
		}
		$handled['letterSpacingUnit'] = true;
		// The icon's side of the label: the form's Submit icon sits after the label unless set to `before`, so `after` is the default
		// moving nothing; `only` (an icon with no label) has no form equivalent.
		$handled['iconPosition'] = true;
		if ( is_string( $button['iconPosition'] ?? null ) && '' !== $button['iconPosition'] && 'after' !== $button['iconPosition'] ) {
			if ( 'before' === $button['iconPosition'] ) {
				$note( 'iconPosition', 'submitIconPosition', 'before' );
			} else {
				$unmapped['iconPosition'] = (string) wp_json_encode( $button['iconPosition'] ) . ' (the form places the icon before or after its label)';
			}
		}
		// The button style preset: the form takes a preset name; 'link' and 'custom' have no form equivalent.
		if ( isset( $button['inheritStyle'] ) && is_string( $button['inheritStyle'] ) && '' !== $button['inheritStyle'] ) {
			if ( in_array( $button['inheritStyle'], array( 'link', 'custom' ), true ) ) {
				$unmapped['inheritStyle'] = (string) wp_json_encode( $button['inheritStyle'] ) . ' (the form takes a preset name)';
			} else {
				$note( 'inheritStyle', 'submitStyle', $button['inheritStyle'] );
			}
		}
		$handled['inheritStyle'] = true;
		// Per-device settings the form holds as one value or one box: the desktop value moves, a different value on another device is reported.
		$one = static function ( string $from, string $to, callable $convert ) use ( $button, &$note, &$unmapped, &$dropped, &$handled ): void {
			$handled[ $from ] = true;
			if ( ! array_key_exists( $from, $button ) || self::is_empty( $button[ $from ] ) ) {
				return;
			}
			$tiers = self::desktop_of( $button[ $from ] );
			foreach ( $tiers['dropped'] as $tier => $value ) {
				$dropped[ $from . '.' . $tier ] = (string) wp_json_encode( $value );
			}
			if ( self::is_empty( $tiers['value'] ) ) {
				return;
			}
			$converted = $convert( $tiers['value'] );
			if ( false === $converted ) {
				return;
			}
			if ( null === $converted ) {
				$unmapped[ $from ] = (string) wp_json_encode( $button[ $from ] ) . ' (not a value the form takes)';
				return;
			}
			$note( $from, $to, $converted );
		};
		$one( 'padding', 'submitPadding', static fn( $v ) => is_array( $v ) ? $v : null );
		// A min height of `auto` or 0 sets no minimum: nothing to move.
		$one( 'minHeight', 'submitMinHeight', static fn( $v ) => ( 'auto' === $v || 0 === self::pixels( $v ) ) ? false : self::pixels( $v ) );
		$one( 'iconSize', 'navIconSize', static fn( $v ) => self::pixels( $v ) );
		$one( 'iconGap', 'navIconGap', static fn( $v ) => is_string( $v ) && '' !== trim( $v ) ? trim( $v ) : ( is_numeric( $v ) ? $v . 'px' : null ) );
		// A button's width per device: full width is the form's `nextButtonFill`, a width that fits the content is not filling.
		$handled['widthType'] = true;
		if ( is_array( $button['widthType'] ?? null ) ) {
			$fill = array();
			foreach ( self::TIERS as $tier ) {
				$kind = $button['widthType'][ $tier ] ?? '';
				if ( 'full' === $kind ) {
					$fill[ $tier ] = true;
				} elseif ( 'fit' === $kind ) {
					$fill[ $tier ] = false;
				} elseif ( '' !== $kind && null !== $kind ) {
					$unmapped[ 'widthType.' . $tier ] = (string) wp_json_encode( $kind ) . ' (the form fills the row or fits its content)';
				}
			}
			if ( array() !== $fill && in_array( true, $fill, true ) ) {
				$note( 'widthType', 'nextButtonFill', $fill );
			}
		}
		// Where the button sat. In a one-step form it was a grid item under the last field: its own `fit-content` width put it at the start
		// of the row unless the width was `full` (the form's fill setting, above) or an auto side margin pushed it to the centre or end.
		// The form's own Submit sits in a row that ends at the right unless told otherwise. The row's top space also differs: the button
		// had none of its own, the row has the stylesheet's 1rem, so the button's top margin becomes the row's top margin and the row's
		// own space is 0 (a form stating its own row space keeps it). A form with steps shares the row with Next and Previous, so none
		// of this moves there and the margin stays reported.
		if ( $single_step ) {
			$handled['margin'] = true;
			$width_kind        = is_array( $button['widthType'] ?? null ) ? ( $button['widthType']['desktop'] ?? '' ) : '';
			$width_kind        = is_string( $width_kind ) && '' !== $width_kind ? $width_kind : 'fit';
			$margin            = is_array( $button['margin'] ?? null ) ? $button['margin'] : array();
			$margin_tiers      = array_intersect( self::TIERS, array_keys( $margin ) ) ? $margin : array( 'desktop' => $margin );
			$top               = array();
			$auto              = array(
				'left'  => false,
				'right' => false,
			);
			foreach ( self::TIERS as $tier ) {
				$box = $margin_tiers[ $tier ] ?? null;
				if ( ! is_array( $box ) ) {
					continue;
				}
				foreach ( $box as $side => $value ) {
					if ( self::is_empty( $value ) ) {
						continue;
					}
					if ( 'top' === $side && 'auto' !== $value ) {
						if ( 0 !== self::pixels( $value ) ) {
							$top[ $tier ] = $value;
						}
					} elseif ( 'desktop' === $tier && 'auto' === $value && isset( $auto[ $side ] ) ) {
						$auto[ $side ] = true;
					} elseif ( 0 !== self::pixels( $value ) ) {
						$unmapped[ 'margin.' . $tier . '.' . $side ] = (string) wp_json_encode( $value ) . ' (the form places its Submit row, not a margin on the button)';
					}
				}
			}
			if ( 'full' !== $width_kind ) {
				$align = $auto['left'] && $auto['right'] ? 'center' : ( $auto['left'] ? 'end' : 'start' );
				$note( 'widthType/margin (where the button sat)', 'submitAlign', $align );
			}
			if ( array() !== $top ) {
				$note( 'margin.top', 'actionsTopMargin', $top );
			}
			$row_space = $form['actionsTopPadding'] ?? null;
			if ( self::is_empty( $row_space ) ) {
				$note( 'no space of its own above the button', 'actionsTopPadding', array( 'desktop' => 0 ) );
			}
		}
		// `builtInHoverLift` off (a button held still on hover) is read by the effective look's hover-movement carry.
		$handled['builtInHoverLift'] = true;
		// The universal "keyboard focus keeps the resting look" setting is the same attribute on the form (it reaches the form's Submit hover rules).
		$handled['sgsFocusRests'] = true;
		if ( ! empty( $button['sgsFocusRests'] ) ) {
			$note( 'sgsFocusRests', 'sgsFocusRests', true );
		}
		// The button's motion (its hover lift, a ripple) is the form's `submit-button` motion target: the button's own `root` (else
		// `button`) element becomes it; any other element of the button's motion (its icon) has no target on the form.
		$handled['sgsMotion'] = true;
		$motion_held          = null;
		if ( is_array( $button['sgsMotion'] ?? null ) && is_array( $button['sgsMotion']['elements'] ?? null ) && array() !== $button['sgsMotion']['elements'] ) {
			$elements = $button['sgsMotion']['elements'];
			$take     = isset( $elements['root'] ) ? 'root' : ( isset( $elements['button'] ) ? 'button' : null );
			foreach ( array_keys( $elements ) as $name ) {
				if ( $name !== $take ) {
					$unmapped[ 'sgsMotion.elements.' . $name ] = (string) wp_json_encode( $elements[ $name ] ) . ' (the form\'s motion target is its submit button)';
				}
			}
			if ( null !== $take ) {
				$motion                              = is_array( $form['sgsMotion'] ?? null ) ? $form['sgsMotion'] : array( 'v' => $button['sgsMotion']['v'] ?? 1 );
				$motion['elements']                  = is_array( $motion['elements'] ?? null ) ? $motion['elements'] : array();
				$motion_held                         = $motion['elements']['submit-button'] ?? null;
				$motion['elements']['submit-button'] = $elements[ $take ];
				$moved[]                             = 'sgsMotion.elements.' . $take . ' -> sgsMotion.elements.submit-button';
				$set['sgsMotion']                    = $motion;
			}
		}
		// Every other stored setting has no home on the form.
		foreach ( $button as $key => $value ) {
			if ( isset( $handled[ $key ] ) || in_array( $key, self::NOT_A_SETTING, true ) || self::is_empty( $value ) ) {
				continue;
			}
			$unmapped[ $key ] = (string) wp_json_encode( $value );
		}
		ksort( $unmapped );
		// What the button's stylesheet painted where it stated no setting: written explicitly where the form's own default differs.
		$unresolved = array();
		if ( null !== $look ) {
			$carried = $look->carry( $button, $set, $form, $single_step );
			foreach ( $carried['writes'] as $key => $value ) {
				$set[ $key ] = $value;
			}
			foreach ( $carried['notes'] as $line ) {
				$moved[] = 'default ' . $line;
			}
			$unresolved = $carried['unresolved'];
		}
		$replaced = array();
		if ( ! self::is_empty( $motion_held ) && ( $set['sgsMotion']['elements']['submit-button'] ?? null ) !== $motion_held ) {
			$replaced[] = 'sgsMotion.elements.submit-button (form held ' . wp_json_encode( $motion_held ) . ', the button\'s motion is kept)';
		}
		foreach ( $set as $key => $value ) {
			if ( 'sgsMotion' !== $key && array_key_exists( $key, $form ) && ! self::is_empty( $form[ $key ] ) && $form[ $key ] !== $value ) {
				$replaced[] = $key . ' (form held ' . wp_json_encode( $form[ $key ] ) . ', the button\'s ' . wp_json_encode( $value ) . ' is kept)';
			}
		}
		return array(
			'attrs'    => array_merge( $form, $set ),
			'moved'    => $moved,
			'unmapped' => $unmapped,
			'dropped'  => $dropped,
			'replaced' => $replaced,
			'look'     => $unresolved,
		);
	}

	/**
	 * Convert every form of one post's content.
	 *
	 * @param string $content The stored `post_content`.
	 * @return array{content:string,changed:bool,changes:array<int,array<string,mixed>>,leftover:string[],skipped?:string}
	 */
	public function migrate_content( string $content ): array {
		$unchanged = array(
			'content'  => $content,
			'changed'  => false,
			'changes'  => array(),
			'leftover' => array(),
		);
		if ( false === strpos( $content, 'isSubmit' ) ) {
			return $unchanged;
		}
		$run = array(
			'seq'     => 0,
			'patches' => array(),
			'removed' => array(),
			'changes' => array(),
			'left'    => array(),
		);
		$this->walk( parse_blocks( $content ), '', $run );
		if ( array() === $run['patches'] && array() === $run['removed'] ) {
			return array_merge( $unchanged, array( 'leftover' => $run['left'] ), array() === $run['left'] ? array() : array( 'skipped' => implode( '; ', $run['left'] ) ) );
		}
		$patched = self::patch_comments( $content, $run['patches'], $run['removed'], $run['seq'] );
		if ( null === $patched ) {
			return array_merge( $unchanged, array( 'skipped' => 'its block comments do not line up with the parsed blocks' ) );
		}
		return array(
			'content'  => $patched,
			'changed'  => $patched !== $content,
			'changes'  => $run['changes'],
			'leftover' => $run['left'],
		);
	}

	/**
	 * Walk the parsed blocks in document order, numbering every named block; each form takes its first submit button.
	 *
	 * @param array<int,array<string,mixed>> $blocks Parsed blocks.
	 * @param string                         $path   Path of the parent, for the report.
	 * @param array<string,mixed>            $run    Run state, by reference.
	 */
	private function walk( array $blocks, string $path, array &$run ): void {
		foreach ( $blocks as $index => $block ) {
			$here = '' === $path ? (string) $index : $path . '.' . $index;
			if ( empty( $block['blockName'] ) || ! is_string( $block['blockName'] ) ) {
				if ( ! empty( $block['innerBlocks'] ) && is_array( $block['innerBlocks'] ) ) {
					$this->walk( $block['innerBlocks'], $here, $run );
				}
				continue;
			}
			$seq = $run['seq']++;
			if ( 'sgs/form' === $block['blockName'] ) {
				$this->take_submit( $block, $seq, $here, $run );
			}
			$this->walk( is_array( $block['innerBlocks'] ?? null ) ? $block['innerBlocks'] : array(), $here, $run );
		}
	}

	/**
	 * How many named blocks a list holds, at every depth.
	 *
	 * @param array<int,array<string,mixed>> $blocks Parsed blocks.
	 */
	private function count_named( array $blocks ): int {
		$total = 0;
		foreach ( $blocks as $block ) {
			$total += ( ! empty( $block['blockName'] ) ? 1 : 0 ) + $this->count_named( is_array( $block['innerBlocks'] ?? null ) ? $block['innerBlocks'] : array() );
		}
		return $total;
	}

	/**
	 * Find the form's submit buttons (not inside a form nested in it) with their document-order numbers, relative to the form.
	 *
	 * @param array<int,array<string,mixed>> $blocks Parsed blocks under the form.
	 * @param int                            $next   Number of the next named block, by reference (the form itself is already counted).
	 * @param string                         $path   Path of the parent.
	 * @param array<int,array<string,mixed>> $found  The buttons found, by reference: seq, path, block.
	 */
	private function find_buttons( array $blocks, int &$next, string $path, array &$found ): void {
		foreach ( $blocks as $index => $block ) {
			$here = $path . '.' . $index;
			if ( ! empty( $block['blockName'] ) && is_string( $block['blockName'] ) ) {
				$seq = $next++;
				if ( 'sgs/button' === $block['blockName'] && ! empty( $block['attrs']['isSubmit'] ) ) {
					$found[] = array(
						'seq'   => $seq,
						'path'  => $here,
						'block' => $block,
					);
				}
			}
			$inner = is_array( $block['innerBlocks'] ?? null ) ? $block['innerBlocks'] : array();
			if ( array() !== $inner ) {
				if ( 'sgs/form' === ( $block['blockName'] ?? '' ) ) {
					$next += $this->count_named( $inner );
				} else {
					$this->find_buttons( $inner, $next, $here, $found );
				}
			}
		}
	}

	/**
	 * Convert one form's first submit button.
	 *
	 * @param array<string,mixed> $form Parsed `sgs/form` block.
	 * @param int                 $seq  The form's document-order number.
	 * @param string              $path Its path.
	 * @param array<string,mixed> $run  Run state, by reference.
	 */
	private function take_submit( array $form, int $seq, string $path, array &$run ): void {
		$next  = $seq + 1;
		$found = array();
		$this->find_buttons( is_array( $form['innerBlocks'] ?? null ) ? $form['innerBlocks'] : array(), $next, $path, $found );
		if ( array() === $found ) {
			return;
		}
		$first = array_shift( $found );
		foreach ( $found as $more ) {
			$run['left'][] = sprintf( 'block %s sgs/button: a second submit button of the form at %s stays a button block.', $more['path'], $path );
		}
		$button = $first['block'];
		if ( array() !== ( $button['innerBlocks'] ?? array() ) || '' !== trim( (string) ( $button['innerHTML'] ?? '' ) ) ) {
			$run['left'][] = sprintf( 'block %s sgs/button: holds inner content, so the form at %s keeps it as a button block.', $first['path'], $path );
			return;
		}
		$out                             = self::fold( is_array( $button['attrs'] ?? null ) ? $button['attrs'] : array(), is_array( $form['attrs'] ?? null ) ? $form['attrs'] : array(), $this->look, ! self::has_steps( is_array( $form['innerBlocks'] ?? null ) ? $form['innerBlocks'] : array() ) );
		$run['patches'][ $seq ]          = $out['attrs'];
		$run['removed'][ $first['seq'] ] = true;
		$run['changes'][]                = array(
			'path'     => $path,
			'block'    => 'sgs/form',
			'button'   => $first['path'],
			'moved'    => $out['moved'],
			'unmapped' => $out['unmapped'],
			'dropped'  => $out['dropped'],
			'replaced' => $out['replaced'],
			'look'     => $out['look'],
			'refused'  => array(),
		);
	}

	/**
	 * Whether any block below is a form step (a multi-step form).
	 *
	 * @param array<int,array<string,mixed>> $blocks Parsed blocks.
	 */
	private static function has_steps( array $blocks ): bool {
		foreach ( $blocks as $block ) {
			if ( 'sgs/form-step' === ( $block['blockName'] ?? '' ) || ( is_array( $block['innerBlocks'] ?? null ) && self::has_steps( $block['innerBlocks'] ) ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Replace the attribute JSON of the forms' opening comments and remove the converted buttons' comments.
	 *
	 * @param string                         $content Original text.
	 * @param array<int,array<string,mixed>> $patches New attributes by document-order block number.
	 * @param array<int,bool>                $removed Self-closing block comments to remove, by document-order block number.
	 * @param int                            $total   Number of named blocks the parser found.
	 * @return string|null Null when the comment count differs from the parsed block count.
	 */
	public static function patch_comments( string $content, array $patches, array $removed, int $total ): ?string {
		$count  = 0;
		$result = preg_replace_callback(
			'/<!--\s+wp:([a-z][a-z0-9_-]*(?:\/[a-z][a-z0-9_-]*)?)(\s+\{.*?\})?(\s*\/)?\s*-->(\r?\n)?/s',
			static function ( array $m ) use ( &$count, $patches, $removed ): string {
				$i = $count++;
				if ( isset( $removed[ $i ] ) && ! empty( $m[3] ) ) {
					return '';
				}
				if ( ! isset( $patches[ $i ] ) ) {
					return $m[0];
				}
				$attrs = array() === $patches[ $i ] ? '' : ' ' . serialize_block_attributes( $patches[ $i ] );
				return '<!-- wp:' . $m[1] . $attrs . ( empty( $m[3] ) ? ' -->' : ' /-->' ) . ( $m[4] ?? '' );
			},
			$content
		);
		return null === $result || $count !== $total ? null : $result;
	}
}
