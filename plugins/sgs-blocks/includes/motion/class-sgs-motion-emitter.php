<?php
/**
 * Motion emitter: one target's scoped custom properties per device, its `transition` list and its data attributes
 * (Spec 38A §6.5, §9, §10; FR-38A-16, FR-38A-18).
 *
 * The shared stylesheet (`assets/css/motion*.css`) owns every generic rule; this class writes only per-instance
 * values, through the shared collector, as plain custom properties on the target's scoped selector:
 *
 * - Hover state: the hover to-values as `--sgs-mh-to-<suffix>` (the suffix of the field's owner property, so
 *   `--sgs-mh-ty` gives `--sgs-mh-to-ty`); the resting fields (state `rest`: the rest Z, X and Y angles and the one
 *   perspective `--sgs-persp-self`) are written directly to their own property, and each hover angle is stored as
 *   the hover angle minus its rest angle (`Sgs_Motion_Rotation`). Only an X or Y angle or Follow pointer adds the
 *   `transform` channel (a perspective alone does not), and an element with one and no perspective gets the schema's
 *   default perspective. Follow pointer settles on its own transition, which runs only while the hover state is
 *   disengaged, so the element tracks the pointer at once and springs back on leave. The owner properties themselves (`--sgs-mh-*`) are switched on by the stylesheet
 *   under `:hover` and `:focus-visible` (or the root's or hover group's `:hover` and `:focus-within`), never here.
 * - Entrance: `--sgs-me-from-<suffix>`, `--sgs-me-to-<suffix>`, `--sgs-me-dur`, `--sgs-me-delay`, `--sgs-me-ease`, `--sgs-me-ease-scope` (`step` when a multi-keyframe entrance eases each step),
 *   `--sgs-me-start` and the one perspective `--sgs-persp-self` when the entrance sets it; multi-keyframe entrances also get `data-sgs-me-keyframes` (JSON) for the WAAPI module.
 *   A one-edge or anchored clip replaces the uniform clip holder with four edge holders (`Sgs_Motion_Clip_Edge`).
 *   The trigger passes through the `sgs_motion_entrance_trigger` filter (an empty string drops the entrance), and the
 *   `sgs_motion_entrance_css` filter appends a trigger's own rules (`Sgs_Motion_Trigger_Open_State`).
 * - `transition`: only the owners present on the element, each with its own duration, easing and delay (the hover
 *   state's list also carries `color`, `background-color`, `border-color` and `box-shadow`, and the entries the block's
 *   stylesheet holds on the part for properties no channel writes, `Sgs_Motion_Base_Transitions`), never `all`.
 * - The hover ring (`ringSpread`, `ringColour`) and the Border accent line (`accentWidth`, `accentColour`): a
 *   `box-shadow` painted by the stylesheet's `box-shadow` channel from their owner properties; dropped on an element
 *   whose block sets a shadow (`Sgs_Motion_Ring_Guard`).
 * - The rest grayscale (`restGrayscale`) is written plain to `--sgs-gray-rest`, and the hover grayscale is stored minus
 *   it, the same pair as the rotate angles (`Sgs_Motion_Rotation::PAIRS`).
 * - The form Focus state (`hover.focus`, `sgs/form` root only): its field-control rules (`Sgs_Motion_Focus_State`).
 *
 * Desktop values sit in the base rule; Tablet and Mobile overrides sit in `@media (max-width:1023.98px)` and
 * `@media (max-width:767.98px)` (the `SGS_Breakpoints` constants), and a tier with no override emits no block.
 * Every value is printed by `Sgs_Motion_Field_Types::css()`, which resolves `token:<family>.<key>` to
 * `var(--wp--custom--<family>--<key>)`. Field names, owner properties and channels are read from the schema.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks\Motion;

defined( 'ABSPATH' ) || exit;

/**
 * Class Sgs_Motion_Emitter
 */
final class Sgs_Motion_Emitter {

	const TIERS = array( 'desktop', 'tablet', 'mobile' );

	/** Hover colour and shadow properties whose timing the hover state owns (FR-38A-7). */
	const HOVER_PAINT = array( 'color', 'background-color', 'border-color', 'box-shadow' );

	/**
	 * The hover state's colour-and-shadow timing override: field key => its slot. Unset, the HOVER_PAINT properties run on
	 * the client's `transition.fast` (a duration and easing pair); either field set replaces that half, the other half
	 * taking `duration.fast` or `easing.default`.
	 */
	const PAINT_TIMING = array(
		'paintDuration'  => 'duration',
		'paintEasing'    => 'easing',
		'shadowDuration' => 'shadow-duration',
		'shadowEasing'   => 'shadow-easing',
	);

	/**
	 * The hover fields that move the element, by the marker each one sets (see `hover_part_markers`).
	 */
	const HOVER_PART_MARKERS = array(
		'translateX' => 'data-sgs-mh-move',
		'translateY' => 'data-sgs-mh-move',
		'scale'      => 'data-sgs-mh-scale',
		'rotate'     => 'data-sgs-mh-rotate',
	);

	const MH_PREFIX = '--sgs-mh-';
	const ME_PREFIX = '--sgs-me-';

	/**
	 * Emit one target.
	 *
	 * @param array<string,mixed> $element  The resolved element (refusals already dropped).
	 * @param string              $selector The target's scoped selector.
	 * @param array<string,mixed> $context  `match` (the target's matcher from `Sgs_Motion_Targets::resolve`: its item classes for a `restRotate` list), `above_fold` (bool), `suppress_entrance` (bool), `attributes` (the block's stored attributes, for the ring guard), `no_transition` (bool: a target
	 *                                      that shares its element with an earlier-declared one writes no `transition`,
	 *                                      `Sgs_Motion_Shared_Element`), `block`, `target`.
	 * @return array{css:string,attrs:array<string,string>,entrance:bool}
	 */
	public static function emit( array $element, string $selector, array $context ): array {
		$decls    = array_fill_keys( self::TIERS, array() );
		$attrs    = array();
		$channels = array();
		$trans    = array_fill_keys( self::TIERS, array() );
		$explicit = array_fill_keys( self::TIERS, array() );
		$extra    = array_fill_keys( self::TIERS, array() );
		$state    = $element['hover']['state'] ?? null;
		if ( is_array( $state ) && Sgs_Motion_Ring_Guard::has_ring( $state ) ) {
			// The ring and the accent line are a `box-shadow`: they would replace the element's own shadow on hover
			// (FR-38A-42), so a shadowed element drops both; an invisible pair (no colour, or a zero size on every device)
			// is dropped on its own.
			$block   = (string) ( $context['block'] ?? '' );
			$target  = (string) ( $context['target'] ?? '' );
			$refused = is_array( $context['attributes'] ?? null ) && Sgs_Motion_Ring_Guard::refused( $block, $target, $context['attributes'] );
			if ( $refused || ! Sgs_Motion_Ring_Guard::paints( $state ) ) {
				$state = Sgs_Motion_Ring_Guard::strip( $state, $refused );
			}
			if ( $refused ) {
				do_action(
					'sgs_motion_layer_dropped',
					$block,
					$target,
					array(
						'id'    => Sgs_Motion_Ring_Guard::REFUSAL,
						'layer' => 'hover.state',
					)
				);
			}
		}
		if ( is_array( $state ) ) {
			$attrs['data-sgs-mh'] = (string) ( $state['source'] ?? 'self' );
			$attrs               += self::hover_part_markers( $state );
			self::hover_state( $state, $decls, $trans, $channels, $explicit, $extra, $context );
		}
		foreach ( $element['hover']['effects'] ?? array() as $layer ) {
			self::effect_channels( $layer, $channels );
			self::effect_transition( $layer, $trans );
		}
		foreach ( array( $element['entrance']['text'] ?? array(), $element['effects'] ?? array() ) as $list ) {
			foreach ( is_array( $list ) ? $list : array() as $layer ) {
				self::effect_channels( $layer, $channels );
			}
		}
		$entrance = false;
		$base     = $element['entrance']['base'] ?? null;
		if ( is_array( $base ) && empty( $context['suppress_entrance'] ) ) {
			$entrance = self::entrance( $base, $decls, $attrs, $context );
		}
		Sgs_Motion_Rotation::default_perspective( $decls, isset( $channels['transform'] ) || in_array( 'transform', explode( ' ', $attrs['data-sgs-me'] ?? '' ), true ) );
		if ( array() !== $channels ) {
			$attrs['data-sgs-mc'] = implode( ' ', self::ordered_channels( $channels ) );
		}
		$entry_trigger = explode( ' ', $attrs['data-sgs-me'] ?? '' )[0];
		if ( $entrance && in_array( $entry_trigger, array( 'open', 'state' ), true ) ) {
			// The colour to-values join the one per-element list (each owner's own timing); a tier with its own hover list
			// carries them too, because its `transition` replaces the Desktop one.
			$colours = class_exists( __NAMESPACE__ . '\Sgs_Motion_Trigger_Open_State' ) ? Sgs_Motion_Trigger_Open_State::transition_entries( $base ) : array();
			foreach ( self::TIERS as $tier ) {
				if ( array() !== $colours && ( 'desktop' === $tier || array() !== $trans[ $tier ] ) ) {
					$trans[ $tier ] = array_merge( $trans[ $tier ], $colours );
				}
			}
		}
		// A block's own base transition on this part (the burger bars' morph pose) is a `transition` entry list the part's
		// stylesheet rule holds; this scoped `transition` replaces that rule's list, so the entries ride on ours.
		$table_entries = Sgs_Motion_Base_Transitions::entries( (string) ( $context['block'] ?? '' ), (string) ( $context['target'] ?? '' ), array_keys( $channels ) );
		$base_entries  = (array) apply_filters(
			'sgs_motion_base_transition',
			$table_entries,
			(string) ( $context['block'] ?? '' ),
			(string) ( $context['target'] ?? '' )
		);
		foreach ( self::TIERS as $tier ) {
			if ( array() !== $trans[ $tier ] && array() !== $base_entries ) {
				// The stylesheet's timing stays only where the hover state sets no movement duration or easing; an entry a
				// filter added (the burger's morph) keeps the timing its owner gave it.
				$kept = array_map(
					static function ( $entry ) use ( $table_entries, $explicit, $tier ): string {
						$entry = (string) $entry;
						return in_array( $entry, $table_entries, true ) ? Sgs_Motion_Base_Transitions::retime( array( $entry ), $explicit[ $tier ] )[0] : $entry;
					},
					$base_entries
				);
				$trans[ $tier ] = array_merge( $trans[ $tier ], $kept );
			}
		}
		foreach ( self::TIERS as $tier ) {
			if ( array() !== $trans[ $tier ] && empty( $context['no_transition'] ) ) {
				$decls[ $tier ]['transition'] = implode( ', ', $trans[ $tier ] );
			}
		}
		$parent = Sgs_Motion_Rotation::parent_perspective( $decls, is_array( $state ) ? $state : null, ! empty( $context['parent_owned'] ) );
		$css    = self::rules( $selector, $decls, $extra );
		if ( array() !== $parent ) {
			$css .= self::rules( ':has(> ' . $selector . ')', $parent + array_fill_keys( self::TIERS, array() ) );
		}
		if ( is_array( $state ) && 'root' === ( $context['target'] ?? '' ) && empty( $context['no_transition'] ) ) {
			$inner = Sgs_Motion_Base_Transitions::inner_paint( (string) ( $context['block'] ?? '' ), (array) ( $context['attributes'] ?? array() ), $trans, (array) ( $context['own_hover'] ?? array() ) );
			foreach ( $inner as $part_selector => $lists ) {
				$tiers = array_fill_keys( self::TIERS, array() );
				foreach ( $lists as $tier => $list ) {
					$tiers[ $tier ]['transition'] = $list;
				}
				$css .= self::rules( $selector . ' ' . $part_selector, $tiers );
			}
		}
		if ( is_array( $state ) && empty( $context['no_transition'] ) ) {
			$painters = Sgs_Motion_Base_Transitions::painters( (string) ( $context['block'] ?? '' ), (string) ( $context['target'] ?? '' ), (array) ( $context['attributes'] ?? array() ), self::set_timings( $state ), $inner ?? array() );
			// An element is reached from the block's scope class, not from the target's element, which need not hold it (a part's
			// ground painted on the pill round it); the class is repeated so the timing beats the block's own scoped rules.
			$scope = (string) strtok( $selector, ' ' );
			$reach = str_repeat( $scope, 3 );
			$self  = $scope . $selector;
			foreach ( $painters as $part_selector => $lists ) {
				$tiers = array_fill_keys( self::TIERS, array() );
				foreach ( $lists as $tier => $list ) {
					$tiers[ $tier ]['transition'] = $list;
				}
				// `&` is the target's own element (a pseudo-element it draws).
				$css .= self::rules( 0 === strpos( $part_selector, '&' ) ? $self . substr( $part_selector, 1 ) : $reach . ' ' . $part_selector, $tiers );
			}
		}
		if ( $entrance ) {
			// A trigger's own rules beyond the entrance values: the `open` close values and the `state` rule
			// (`Sgs_Motion_Trigger_Open_State`).
			$css .= (string) apply_filters( 'sgs_motion_entrance_css', '', $base, $selector, $attrs );
		}
		if ( is_array( $element['hover']['focus'] ?? null ) ) {
			$css .= Sgs_Motion_Focus_State::css( $element['hover']['focus'], $selector, $context );
		}
		return array(
			'css'      => $css,
			'attrs'    => $attrs,
			'entrance' => $entrance,
		);
	}

	/**
	 * The hover movements a state's own element performs, as markers: a stylesheet that paints a hover movement of its own
	 * (the button preset's lift, scale and rotate) reads them to drop only the matching part, so the preset and the motion
	 * state never both lift. Only a state whose source is `self` qualifies: a hover driven by the root, an item or a group
	 * moves another element. Rest effects, parallax and magnet are not hover movements and never set a marker.
	 *
	 * @param array<string,mixed> $state The hover state.
	 * @return array<string,string> Marker attribute => empty value.
	 */
	public static function hover_part_markers( array $state ): array {
		if ( 'self' !== (string) ( $state['source'] ?? 'self' ) ) {
			return array();
		}
		$markers = array();
		foreach ( self::tier_values( $state ) as $values ) {
			foreach ( self::HOVER_PART_MARKERS as $key => $marker ) {
				if ( isset( $values[ $key ] ) && '' !== $values[ $key ] ) {
					$markers[ $marker ] = '';
				}
			}
		}
		return $markers;
	}

	/**
	 * The fields of one values def: key => node, field type and CSS property.
	 *
	 * @param string $def A `$defs` name.
	 * @return array<string,array{node:array<string,mixed>,type:string,css:?string,state:?string,perDevice:bool}>
	 */
	public static function fields( string $def ): array {
		static $cache = array();
		if ( ! isset( $cache[ $def ] ) ) {
			$cache[ $def ] = array();
			foreach ( Sgs_Motion_Field_Types::defs()[ $def ]['properties'] ?? array() as $key => $node ) {
				$meta = is_array( $node ) ? ( $node['x-sgs-field'] ?? null ) : null;
				if ( is_array( $meta ) && isset( $meta['fieldType'] ) ) {
					$cache[ $def ][ (string) $key ] = array(
						'node'      => $node,
						'type'      => (string) $meta['fieldType'],
						'css'       => isset( $meta['cssProperty'] ) ? (string) $meta['cssProperty'] : null,
						'state'     => isset( $meta['state'] ) ? (string) $meta['state'] : null,
						'perDevice' => ! empty( $meta['perDevice'] ),
					);
				}
			}
		}
		return $cache[ $def ];
	}

	/**
	 * Owner (and shared, and plain input) custom property => channel, read from `x-sgs-channels`.
	 *
	 * @return array<string,string>
	 */
	public static function property_channels(): array {
		static $map = null;
		if ( null === $map ) {
			$map = array();
			foreach ( Sgs_Motion_Field_Types::schema()['x-sgs-channels'] ?? array() as $row ) {
				foreach ( $row['owners'] ?? array() as $owner ) {
					foreach ( $owner['properties'] ?? array() as $prop ) {
						$map[ (string) $prop['name'] ] = (string) $row['channel'];
					}
				}
				foreach ( array_merge( $row['shared'] ?? array(), $row['inputs'] ?? array() ) as $prop ) {
					$map[ (string) $prop['name'] ] = (string) $row['channel'];
				}
			}
		}
		return $map;
	}

	/**
	 * A value's CSS through its field type, or null.
	 *
	 * @param string $def   Values def.
	 * @param string $key   Field key.
	 * @param mixed  $value Value.
	 * @return string|null
	 */
	public static function value_css( string $def, string $key, $value ): ?string {
		$field = self::fields( $def )[ $key ] ?? null;
		if ( null === $field ) {
			return null;
		}
		$out = Sgs_Motion_Field_Types::css( $field['type'], $value, $field['node'] );
		return $out['ok'] && is_string( $out['css'] ?? null ) && '' !== $out['css'] ? $out['css'] : null;
	}

	/**
	 * A token reference's CSS (the defaults below), with a literal fallback.
	 *
	 * @param string $token    `token:<family>.<key>`.
	 * @param string $fallback Literal when the schema has no such token.
	 * @return string
	 */
	private static function token_or( string $token, string $fallback ): string {
		return Sgs_Motion_Field_Types::resolve_token( $token ) ?? $fallback;
	}

	/**
	 * Per-tier value sources of a layer: desktop is `values`, the others its device overrides.
	 *
	 * @param array<string,mixed> $layer A layer.
	 * @return array<string,array<string,mixed>>
	 */
	private static function tier_values( array $layer ): array {
		return array(
			'desktop' => is_array( $layer['values'] ?? null ) ? $layer['values'] : array(),
			'tablet'  => is_array( $layer['devices']['tablet'] ?? null ) ? $layer['devices']['tablet'] : array(),
			'mobile'  => is_array( $layer['devices']['mobile'] ?? null ) ? $layer['devices']['mobile'] : array(),
		);
	}

	/**
	 * The timing of the hover state's colour and shadow properties: the state's own `paintDuration` and `paintEasing`, else
	 * the client's `transition.fast`. The shadow takes `shadowDuration` and `shadowEasing` when the state sets them, each
	 * falling back to the colour half it replaces.
	 *
	 * @param array<string,string> $paint  The state's paint timing slots by name.
	 * @param bool                 $shadow Whether the shadow's timing is wanted.
	 * @return string `duration easing`, or the transition.fast pair when nothing is set.
	 */
	private static function paint_timing( array $paint, bool $shadow ): string {
		$duration = $paint['duration'] ?? null;
		$easing   = $paint['easing'] ?? null;
		if ( $shadow ) {
			$duration = $paint['shadow-duration'] ?? $duration;
			$easing   = $paint['shadow-easing'] ?? $easing;
		}
		if ( null === $duration && null === $easing ) {
			return 'var(--wp--custom--transition--fast, ' . self::token_or( 'token:duration.fast', '200ms' ) . ' ease)';
		}
		return ( $duration ?? self::token_or( 'token:duration.fast', '200ms' ) ) . ' ' . ( $easing ?? self::token_or( 'token:easing.default', 'ease' ) );
	}

	/**
	 * The `duration easing delay` a hover state sets itself for its movement, its colours and its shadow, per device: null
	 * where it sets neither half. A narrower device inherits the wider one's values.
	 *
	 * @param array<string,mixed> $state Hover state layer.
	 * @return array<string,array{paint:?string,shadow:?string,move:?string}>
	 */
	private static function set_timings( array $state ): array {
		$values = array();
		$out    = array();
		foreach ( self::tier_values( $state ) as $tier => $own ) {
			foreach ( $own as $key => $value ) {
				$css = self::value_css( 'HoverStateValues', (string) $key, $value );
				if ( null !== $css ) {
					$values[ $key ] = $css;
				}
			}
			$delay = $values['delay'] ?? '0ms';
			$pair  = static function ( string $duration, string $easing ) use ( $values, $delay ): ?string {
				if ( ! isset( $values[ $duration ] ) && ! isset( $values[ $easing ] ) ) {
					return null;
				}
				return ( $values[ $duration ] ?? self::token_or( 'token:duration.fast', '200ms' ) ) . ' ' . ( $values[ $easing ] ?? self::token_or( 'token:easing.default', 'ease' ) ) . ' ' . $delay;
			};
			$paint = $pair( 'paintDuration', 'paintEasing' );

			$out[ $tier ] = array(
				'paint'  => $paint,
				'shadow' => $pair( 'shadowDuration', 'shadowEasing' ) ?? $paint,
				'move'   => $pair( 'duration', 'easing' ),
			);
		}
		return $out;
	}

	/**
	 * The hover state's to-values, resting values, channels and transition list.
	 *
	 * @param array<string,mixed>                $state    Hover state layer.
	 * @param array<string,array<string,string>> $decls    Per-tier declarations (by reference).
	 * @param array<string,array<int,string>>    $trans    Per-tier transition entries (by reference).
	 * @param array<string,bool>                 $channels Channel set (by reference).
	 * @param array<string,array<string,string>> $explicit Per-tier movement `duration` and `easing` the state itself sets (by reference).
	 * @param array<string,array<int,array>>     $extra    Per-tier extra rules, `[selector suffix, declarations]` (by reference): a `restRotate` list's per-item rules.
	 * @param array<string,mixed>                $context  The emit context (`match`: the target's matcher, for a list's item class).
	 * @return void
	 */
	private static function hover_state( array $state, array &$decls, array &$trans, array &$channels, array &$explicit, array &$extra, array $context ): void {
		$def         = 'HoverStateValues';
		$fields      = self::fields( $def );
		$tiers       = self::tier_values( $state );
		$map         = self::property_channels();
		$owners      = array();
		// The movement timing: the client's hover movement token (settings.custom.hover), whose framework default is
		// duration.fast and easing.emphasised.
		$timing      = array(
			'transition-duration'        => 'var(--wp--custom--hover--duration, ' . self::token_or( 'token:duration.fast', '200ms' ) . ')',
			'transition-delay'           => '0ms',
			'transition-timing-function' => 'var(--wp--custom--hover--easing, ' . self::token_or( 'token:easing.emphasised', 'cubic-bezier(0.2, 0.7, 0.2, 1)' ) . ')',
		);
		$paint       = array();
		$follows     = Sgs_Motion_Rotation::follows( $tiers['desktop'] );
		$follow      = Sgs_Motion_Rotation::follow_defaults();
		$angles      = Sgs_Motion_Rotation::empty_angles();
		$raw         = $angles;
		$owner_count = 0;
		$set_timing  = array();
		$origin      = array();
		$list_seen   = false;
		$item_class  = is_array( $context['match'] ?? null ) && empty( $context['match']['root'] ) ? (array) ( $context['match']['classes'] ?? array() ) : array();
		// A root target inside a repeated list item (a query or product template) counts the list item's position.
		$in_item     = ! empty( $context['in_item'] ) && array() === $item_class;
		foreach ( self::TIERS as $tier ) {
			$timing_changed = 'desktop' === $tier;
			$angle_changed  = array();
			$origin_changed = false;
			$rest_here      = null;
			if ( $follows && Sgs_Motion_Rotation::follow_timing( $tiers[ $tier ], $follow ) ) {
				$timing_changed = true;
			}
			foreach ( $tiers[ $tier ] as $key => $value ) {
				$prop = $fields[ $key ]['css'] ?? null;
				$css  = self::value_css( $def, (string) $key, $value );
				if ( isset( self::PAINT_TIMING[ $key ] ) && null !== $css ) {
					$paint[ self::PAINT_TIMING[ $key ] ] = $css;
					$timing_changed                     = true;
					continue;
				}
				if ( null === $prop || null === $css ) {
					continue;
				}
				if ( Sgs_Motion_Rotation::is_origin_key( (string) $key ) ) {
					$origin[ $key ] = $value;
					$origin_changed = true;
					continue;
				}
				if ( isset( $timing[ $prop ] ) ) {
					$timing[ $prop ] = $css;
					$timing_changed  = true;
					if ( 'transition-duration' === $prop ) {
						$set_timing['duration'] = $css;
					} elseif ( 'transition-timing-function' === $prop ) {
						$set_timing['easing'] = $css;
					}
				} elseif ( Sgs_Motion_Rotation::is_angle( (string) $key ) ) {
					$angles[ $key ]        = $css;
					$raw[ $key ]           = $value;
					$angle_changed[ $key ] = true;
					if ( 'restRotate' === $key ) {
						// A list's angles are clamped and capped; a root target has no siblings to cycle through.
						$rest_here = Sgs_Motion_Field_Types::sanitise( $fields[ $key ]['type'], $value, $fields[ $key ]['node'] );
						if ( is_array( $rest_here ) && array() === $item_class && ! $in_item ) {
							do_action(
								'sgs_motion_layer_dropped',
								(string) ( $context['block'] ?? '' ),
								(string) ( $context['target'] ?? '' ),
								array(
									'id'    => 'rest-rotate-list-without-items',
									'layer' => 'hover.state',
								)
							);
							$rest_here = $rest_here[0];
						}
						$raw[ $key ] = $rest_here;
					}
				} elseif ( in_array( $fields[ $key ]['state'], array( 'rest', 'active' ), true ) ) {
					$decls[ $tier ][ $prop ] = $css;
				} elseif ( 0 === strpos( $prop, self::MH_PREFIX ) ) {
					$decls[ $tier ][ self::MH_PREFIX . 'to-' . substr( $prop, strlen( self::MH_PREFIX ) ) ] = $css;
					$owners[ $prop ] = true;
				} else {
					$decls[ $tier ][ self::MH_PREFIX . 'to-' . $key ] = $css;
					$owners[ $prop ]                                  = true;
				}
			}
			if ( array() !== $angle_changed ) {
				Sgs_Motion_Rotation::hover_angles( $angles, $raw, $angle_changed, $tier, $decls, $owners );
			}
			if ( null !== $rest_here && ( is_array( $rest_here ) || $list_seen ) ) {
				$extra[ $tier ] = array_merge( $extra[ $tier ], Sgs_Motion_Rotation::nth_rules( $rest_here, $item_class, $in_item ) );
			}
			$list_seen = $list_seen || is_array( $rest_here );
			if ( $origin_changed ) {
				$pivot = Sgs_Motion_Rotation::origin_css( $origin );
				if ( null !== $pivot ) {
					$decls[ $tier ]['transform-origin'] = $pivot;
				}
			}
			// A tier repeats the whole list when its timing or its owner set differs from the wider tier's.
			if ( $timing_changed || count( $owners ) !== $owner_count ) {
				$trans[ $tier ] = array();
				foreach ( array_keys( $owners ) as $prop ) {
					$trans[ $tier ][] = $prop . ' ' . $timing['transition-duration'] . ' ' . $timing['transition-timing-function'] . ' ' . $timing['transition-delay'];
				}
				$paint_timing = self::paint_timing( $paint, false );
				foreach ( self::HOVER_PAINT as $prop ) {
					$prop_timing      = 'box-shadow' === $prop ? self::paint_timing( $paint, true ) : $paint_timing;
					$trans[ $tier ][] = $prop . ' ' . $prop_timing . ' ' . $timing['transition-delay'];
				}
				if ( $follows ) {
					$trans[ $tier ] = array_merge( $trans[ $tier ], Sgs_Motion_Rotation::follow_entries( $follow ) );
				}
			}
			$owner_count      = count( $owners );
			$explicit[ $tier ] = $set_timing;
		}
		foreach ( array_keys( $owners ) as $prop ) {
			if ( isset( $map[ $prop ] ) ) {
				$channels[ $map[ $prop ] ] = true;
			}
		}
		foreach ( self::TIERS as $tier ) {
			// A resting width or opacity alone still paints its channel, so the part rests at its own value without a hover one.
			if ( isset( $decls[ $tier ]['--sgs-w-rest'] ) ) {
				$channels['width'] = true;
			}
			if ( isset( $decls[ $tier ]['--sgs-op-rest'] ) ) {
				$channels['opacity'] = true;
			}
		}
		Sgs_Motion_Rotation::angle_channels( $angles, $channels );
		if ( $follows ) {
			Sgs_Motion_Rotation::follow_channels( $channels );
		}
	}

	/**
	 * The channels an effect layer writes, from `x-sgs-writes`. `channels` lists every channel the effect can write;
	 * an optional `select` (`{field, true, false}`) narrows it to the list matching the layer's desktop boolean value,
	 * so parallax stamps `background-position` only when its `background` switch is on and `translate` otherwise.
	 *
	 * @param array<string,mixed> $layer    An effect layer.
	 * @param array<string,bool>  $channels Channel set (by reference).
	 * @return void
	 */
	private static function effect_channels( array $layer, array &$channels ): void {
		$writes = Sgs_Motion_Field_Types::schema()['x-sgs-writes'][ (string) ( $layer['effect'] ?? '' ) ] ?? array();
		$list   = $writes['channels'] ?? array();
		$select = $writes['select'] ?? null;
		if ( is_array( $select ) && isset( $select['field'] ) ) {
			$on   = ! empty( $layer['values'][ (string) $select['field'] ] );
			$list = $select[ $on ? 'true' : 'false' ] ?? $list;
		}
		foreach ( $list as $channel ) {
			$channels[ (string) $channel ] = true;
		}
	}

	/**
	 * A hover effect's own return transition: its owner properties (from `x-sgs-channels`) on its stored duration and easing
	 * fields (keyed `duration`/`easing`, else ending `Duration`/`Easing`). An effect whose `x-sgs-effects` row names
	 * `runtimeTiming` has its runtime time those properties (the magnet writes 0ms while the pointer tracks and the
	 * return duration on release): its entries read the runtime's custom properties, falling back to no duration and the
	 * stored easing, once for every tier, since the runtime reads each tier's stored value from the data attribute.
	 *
	 * @param array<string,mixed>             $layer A hover effect layer.
	 * @param array<string,array<int,string>> $trans Per-tier transition entries (by reference).
	 * @return void
	 */
	private static function effect_transition( array $layer, array &$trans ): void {
		$effect = (string) $layer['effect'];
		$props  = array();
		foreach ( Sgs_Motion_Field_Types::schema()['x-sgs-channels'] ?? array() as $row ) {
			foreach ( $row['owners'] ?? array() as $owner ) {
				if ( ( $owner['owner'] ?? '' ) === $effect ) {
					$props = array_merge( $props, array_column( $owner['properties'] ?? array(), 'name' ) );
				}
			}
		}
		$def = (string) str_replace( '#/$defs/', '', (string) ( Sgs_Motion_Field_Types::schema()['x-sgs-effects'][ $effect ]['values'] ?? '' ) );
		if ( array() === $props || '' === $def ) {
			return;
		}
		$dur_key  = null;
		$ease_key = null;
		foreach ( self::fields( $def ) as $key => $field ) {
			$dur_key  = self::better_timing_key( $dur_key, $key, 'duration' === $field['type'], 'Duration' );
			$ease_key = self::better_timing_key( $ease_key, $key, 'easing' === $field['type'], 'Easing' );
		}
		$duration = self::token_or( 'token:duration.medium', '300ms' );
		$easing   = self::token_or( 'token:easing.emphasised', 'cubic-bezier(0.2, 0.7, 0.2, 1)' );
		$tiers    = self::tier_values( $layer );
		if ( null !== $ease_key && isset( $tiers['desktop'][ $ease_key ] ) ) {
			$easing = self::value_css( $def, $ease_key, $tiers['desktop'][ $ease_key ] ) ?? $easing;
		}
		$runtime = Sgs_Motion_Field_Types::schema()['x-sgs-effects'][ $effect ]['runtimeTiming'] ?? null;
		if ( is_array( $runtime ) && isset( $runtime['duration'], $runtime['easing'] ) ) {
			foreach ( $props as $prop ) {
				$trans['desktop'][] = $prop . ' var(' . $runtime['duration'] . ', 0ms) var(' . $runtime['easing'] . ', ' . $easing . ') 0ms';
			}
			return;
		}
		foreach ( self::TIERS as $tier ) {
			$changed = 'desktop' === $tier;
			if ( null !== $dur_key && isset( $tiers[ $tier ][ $dur_key ] ) ) {
				$duration = self::value_css( $def, $dur_key, $tiers[ $tier ][ $dur_key ] ) ?? $duration;
				$changed  = true;
			}
			if ( $changed ) {
				foreach ( $props as $prop ) {
					$trans[ $tier ][] = $prop . ' ' . $duration . ' ' . $easing . ' 0ms';
				}
			}
		}
	}

	/**
	 * Which of two same-typed timing fields the return transition reads: the field keyed exactly `duration` or `easing`
	 * wins, then the first key ending in `Duration` or `Easing`.
	 *
	 * @param string|null $current  The key chosen so far.
	 * @param string      $key      The candidate field key.
	 * @param bool        $is_type  Whether the candidate has the wanted field type.
	 * @param string      $suffix   `Duration` or `Easing`.
	 * @return string|null
	 */
	private static function better_timing_key( ?string $current, string $key, bool $is_type, string $suffix ): ?string {
		if ( ! $is_type ) {
			return $current;
		}
		if ( strtolower( $suffix ) === $key ) {
			return $key;
		}
		if ( null === $current && substr( $key, -strlen( $suffix ) ) === $suffix ) {
			return $key;
		}
		return $current;
	}

	/**
	 * The entrance's from and to holders, timing, start line, channels and data attributes.
	 *
	 * @param array<string,mixed>                $base    Entrance base layer.
	 * @param array<string,array<string,string>> $decls   Per-tier declarations (by reference).
	 * @param array<string,string>               $attrs   Data attributes (by reference).
	 * @param array<string,mixed>                $context Render context.
	 * @return bool Whether an entrance was emitted.
	 */
	private static function entrance( array $base, array &$decls, array &$attrs, array $context ): bool {
		$trigger = (string) ( $base['trigger'] ?? 'scroll' );
		$trigger = (string) apply_filters( 'sgs_motion_entrance_trigger', $trigger, $base, $context );
		if ( '' === $trigger ) {
			return false;
		}
		$tiers   = self::tier_values( $base );
		$clamp   = in_array( $trigger, array( 'load', 'scroll' ), true ) && ! empty( $context['above_fold'] ) && true !== ( $tiers['desktop']['allowLcpFade'] ?? false );
		if ( $clamp ) {
			$tiers = self::clamp_hidden_starts( $tiers );
		}
		$map     = self::property_channels();
		$used    = array();
		$timing  = array(
			'duration' => 'dur',
			'delay'    => 'delay',
			'easing'   => 'ease',
			'start'    => 'start',
		);
		foreach ( self::TIERS as $tier ) {
			foreach ( array(
				'from' => 'EntranceFrom',
				'to'   => 'EntranceTo',
			) as $end => $def ) {
				foreach ( is_array( $tiers[ $tier ][ $end ] ?? null ) ? $tiers[ $tier ][ $end ] : array() as $key => $value ) {
					$prop = self::fields( $def )[ $key ]['css'] ?? null;
					$css  = self::value_css( $def, (string) $key, $value );
					if ( null === $prop || null === $css ) {
						continue;
					}
					$used[ $prop ] = true;
					$decls[ $tier ][ self::ME_PREFIX . $end . '-' . substr( $prop, strlen( self::ME_PREFIX ) ) ] = $css;
				}
			}
			foreach ( $timing as $key => $suffix ) {
				$css = array_key_exists( $key, $tiers[ $tier ] ) ? self::value_css( 'EntranceValues', $key, $tiers[ $tier ][ $key ] ) : null;
				if ( null !== $css ) {
					$decls[ $tier ][ self::ME_PREFIX . $suffix ] = $css;
				}
			}
			$persp = self::fields( 'EntranceValues' )['perspective']['css'] ?? null;
			$css   = null !== $persp && array_key_exists( 'perspective', $tiers[ $tier ] ) ? self::value_css( 'EntranceValues', 'perspective', $tiers[ $tier ]['perspective'] ) : null;
			if ( null !== $css ) {
				$decls[ $tier ][ $persp ] = $css;
			}
		}
		// A multi-keyframe entrance whose easing runs per step (a CSS animation's timing function eases each interval) says so for the
		// WAAPI module (assets/js/motion-keyframes.js); the default eases the whole run once.
		if ( 'step' === ( $tiers['desktop']['easingScope'] ?? null ) ) {
			$decls['desktop'][ self::ME_PREFIX . 'ease-scope' ] = 'step';
		}
		Sgs_Motion_Clip_Edge::apply( $tiers, $decls, $context );
		$keyframes = Sgs_Motion_Keyframes::json( $tiers['desktop']['keyframes'] ?? null, $used, $decls['desktop'] );
		if ( null !== $keyframes ) {
			$attrs['data-sgs-me-keyframes'] = $keyframes;
		}
		$channels = array();
		foreach ( array_keys( $used ) as $prop ) {
			if ( isset( $map[ $prop ] ) ) {
				$channels[ $map[ $prop ] ] = true;
			}
		}
		if ( array() === $channels && null === $keyframes && in_array( $trigger, array( 'load', 'scroll' ), true ) ) {
			// A timing-only entrance (a duration, delay or easing and no values) plays nothing: its custom properties
			// print for the part's own built-in animation to read, and the shared entrance rule never attaches, so it
			// cannot override that animation with a list of `none`.
			return false;
		}
		$attrs['data-sgs-me'] = trim( $trigger . ' ' . implode( ' ', self::ordered_channels( $channels ) ) );
		return true;
	}

	/**
	 * The start values that would hide an above-the-fold load or scroll entrance completely become the nearest visible
	 * ones: opacity 0 starts at 0.01, a full clip (100) at 99 and a scale of 0 at 0.01 (Spec 38A §9), so the element is
	 * eligible for LCP from its first paint. Applies to the from end and to the first keyframe (the lowest offset) at every
	 * device tier; every other value passes through.
	 *
	 * @param array<string,array<string,mixed>> $tiers Per-tier values.
	 * @return array<string,array<string,mixed>>
	 */
	private static function clamp_hidden_starts( array $tiers ): array {
		$floor = array(
			'opacity' => array( 0, 0.01 ),
			'clip'    => array( 100, 99 ),
			'scale'   => array( 0, 0.01 ),
		);
		$fix   = static function ( array $row ) use ( $floor ): array {
			foreach ( $floor as $key => $pair ) {
				if ( isset( $row[ $key ] ) && is_numeric( $row[ $key ] ) && (float) $row[ $key ] === (float) $pair[0] ) {
					$row[ $key ] = $pair[1];
				}
			}
			return $row;
		};
		foreach ( $tiers as $tier => $values ) {
			if ( is_array( $values['from'] ?? null ) ) {
				$tiers[ $tier ]['from'] = $fix( $values['from'] );
			}
			if ( is_array( $values['keyframes'] ?? null ) ) {
				$frames = array_values( $values['keyframes'] );
				$start  = 0;
				foreach ( $frames as $index => $frame ) {
					$offset = is_array( $frame ) ? ( $frame['offset'] ?? null ) : null;
					$least  = $frames[ $start ]['offset'] ?? null;
					if ( is_numeric( $offset ) && is_numeric( $least ) && $offset < $least ) {
						$start = $index;
					}
				}
				if ( is_array( $frames[ $start ] ?? null ) ) {
					$frames[ $start ] = $fix( $frames[ $start ] );
				}
				$tiers[ $tier ]['keyframes'] = $frames;
			}
		}
		return $tiers;
	}

	/**
	 * Channels in `x-sgs-channels` order.
	 *
	 * @param array<string,bool> $channels Channel set.
	 * @return array<int,string>
	 */
	private static function ordered_channels( array $channels ): array {
		$order = array_column( Sgs_Motion_Field_Types::schema()['x-sgs-channels'] ?? array(), 'channel' );
		$out   = array_values( array_intersect( $order, array_keys( $channels ) ) );
		return array_merge( $out, array_values( array_diff( array_keys( $channels ), $order ) ) );
	}

	/**
	 * The scoped rules: desktop in the base rule, Tablet and Mobile inside their media queries. The one per-device
	 * writer, also used by the trigger rules.
	 *
	 * @param string                             $selector Scoped selector.
	 * @param array<string,array<string,string>> $decls    Per-tier declarations.
	 * @param array<string,array<int,array>>     $extra    Per-tier extra rules, `[selector suffix, declarations]`, printed after the tier's own rule.
	 * @return string
	 */
	public static function rules( string $selector, array $decls, array $extra = array() ): string {
		$media = array(
			'desktop' => null,
			'tablet'  => \SGS_Breakpoints::media( 'tablet' ),
			'mobile'  => \SGS_Breakpoints::media( 'mobile' ),
		);
		$css   = '';
		foreach ( self::TIERS as $tier ) {
			if ( array() === $decls[ $tier ] && empty( $extra[ $tier ] ) ) {
				continue;
			}
			$body = '';
			foreach ( $decls[ $tier ] as $prop => $value ) {
				$body .= $prop . ':' . $value . ';';
			}
			$rule = array() === $decls[ $tier ] ? '' : $selector . '{' . $body . '}';
			// Per-item rules follow the tier's own rule inside the same wrapper (one specificity, source order decides).
			foreach ( $extra[ $tier ] ?? array() as $more ) {
				$part = '';
				foreach ( $more[1] as $prop => $value ) {
					$part .= $prop . ':' . $value . ';';
				}
				// A rule with a wrapper (`%s` is the element's selector) is keyed to the list item that holds the element.
				$rule .= ( isset( $more[2] ) ? sprintf( $more[2], $selector ) : $selector . $more[0] ) . '{' . $part . '}';
			}
			$css .= null === $media[ $tier ] ? $rule : $media[ $tier ] . '{' . $rule . '}';
		}
		return $css;
	}
}
