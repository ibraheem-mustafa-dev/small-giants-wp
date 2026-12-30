/**
 * The Hover panel's Fine-tune fields (Spec 38A §5.1): which hover-state fields exist, how they are labelled and grouped,
 * and how each one is drawn. The fields themselves come from the schema extract (`HoverStateValues`, read through
 * `components/motion/motion-defs.js`): a group lists only the keys the schema declares, so a field the schema does not
 * (yet) hold, such as the ring, is never drawn. The label table covers every field the schema holds today;
 * `tests/js/motion-hover-panel.test.js` fails when the schema gains a field that has no label.
 *
 * @package
 */

import { __ } from '@wordpress/i18n';
import defs from '../../../../components/motion/motion-defs';

const SCHEMA = defs.$defs;

/** Field key to its label, and the extra atom hints a field needs (`lift`: offer negated distance tokens). */
export const FIELD_LABELS = Object.freeze( {
	translateX: { label: __( 'Move across (X)', 'sgs-blocks' ), lift: true },
	translateY: {
		label: __( 'Move up or down (Y)', 'sgs-blocks' ),
		lift: true,
	},
	scale: { label: __( 'Scale', 'sgs-blocks' ) },
	restRotate: { label: __( 'Rest rotate (Z)', 'sgs-blocks' ) },
	restOrigin: {
		label: __( 'Pivot', 'sgs-blocks' ),
		options: [
			{ value: 'centre', label: __( 'Centre', 'sgs-blocks' ) },
			{ value: 'left', label: __( 'Left edge', 'sgs-blocks' ) },
			{ value: 'right', label: __( 'Right edge', 'sgs-blocks' ) },
			{ value: 'top', label: __( 'Top edge', 'sgs-blocks' ) },
			{ value: 'bottom', label: __( 'Bottom edge', 'sgs-blocks' ) },
			{ value: 'custom', label: __( 'Custom point', 'sgs-blocks' ) },
		],
	},
	restOriginCustom: { label: __( 'Custom pivot', 'sgs-blocks' ) },
	rotate: { label: __( 'Hover rotate (Z)', 'sgs-blocks' ) },
	restRotateX: { label: __( 'Rest rotate X', 'sgs-blocks' ) },
	rotateX: { label: __( 'Hover rotate X', 'sgs-blocks' ) },
	restRotateY: { label: __( 'Rest rotate Y', 'sgs-blocks' ) },
	rotateY: { label: __( 'Hover rotate Y', 'sgs-blocks' ) },
	perspective: { label: __( 'Perspective', 'sgs-blocks' ) },
	perspectiveOn: {
		label: __( 'Perspective applies to', 'sgs-blocks' ),
		options: [
			{ value: 'self', label: __( 'This element', 'sgs-blocks' ) },
			{ value: 'parent', label: __( 'Its parent', 'sgs-blocks' ) },
		],
	},
	followPointer: { label: __( 'Follow pointer', 'sgs-blocks' ) },
	maxAngle: { label: __( 'Maximum angle', 'sgs-blocks' ) },
	axisLock: {
		label: __( 'Axis lock', 'sgs-blocks' ),
		options: [
			{ value: 'none', label: __( 'None', 'sgs-blocks' ) },
			{ value: 'x', label: __( 'X only', 'sgs-blocks' ) },
			{ value: 'y', label: __( 'Y only', 'sgs-blocks' ) },
		],
	},
	followEdge: {
		label: __( 'Distance from the edge at the full angle', 'sgs-blocks' ),
	},
	resetDuration: { label: __( 'Reset duration', 'sgs-blocks' ) },
	resetEasing: { label: __( 'Reset easing', 'sgs-blocks' ) },
	opacity: { label: __( 'Opacity on hover', 'sgs-blocks' ) },
	blur: { label: __( 'Blur on hover', 'sgs-blocks' ) },
	restOpacity: { label: __( 'Opacity at rest', 'sgs-blocks' ) },
	restGrayscale: { label: __( 'Grayscale at rest', 'sgs-blocks' ) },
	grayscale: { label: __( 'Grayscale on hover', 'sgs-blocks' ) },
	brightness: { label: __( 'Brightness on hover', 'sgs-blocks' ) },
	ringSpread: { label: __( 'Ring thickness', 'sgs-blocks' ) },
	ringColour: { label: __( 'Ring colour', 'sgs-blocks' ) },
	accentWidth: { label: __( 'Accent line thickness', 'sgs-blocks' ) },
	accentColour: { label: __( 'Accent line colour', 'sgs-blocks' ) },
	restIndent: { label: __( 'Inline-start padding at rest', 'sgs-blocks' ) },
	indent: { label: __( 'Indent on hover', 'sgs-blocks' ) },
	restWidth: { label: __( 'Width at rest', 'sgs-blocks' ) },
	width: { label: __( 'Width on hover', 'sgs-blocks' ) },
	duration: { label: __( 'Duration', 'sgs-blocks' ) },
	delay: { label: __( 'Delay', 'sgs-blocks' ) },
	easing: { label: __( 'Easing', 'sgs-blocks' ) },
	paintDuration: { label: __( 'Colour and shadow duration', 'sgs-blocks' ) },
	paintEasing: { label: __( 'Colour and shadow easing', 'sgs-blocks' ) },
	shadowDuration: { label: __( 'Shadow duration', 'sgs-blocks' ) },
	shadowEasing: { label: __( 'Shadow easing', 'sgs-blocks' ) },
	borderColour: { label: __( 'Border colour', 'sgs-blocks' ) },
	backgroundColour: { label: __( 'Background colour', 'sgs-blocks' ) },
} );

/** Fields the schema holds that the panel never offers (none: every field of the hover state is drawn). */
export const HIDDEN_KEYS = Object.freeze( [] );

/**
 * The key the panel leaves out unless the target may carry its perspective on its parent (a block's root placed directly
 * inside another SGS block, FR-38A-41); elsewhere the perspective always applies to the element itself.
 */
export const PARENT_KEYS = Object.freeze( [ 'perspectiveOn' ] );

/** The Hover panel's message in place of the ring and accent line fields on an element whose block sets a shadow (FR-38A-42). */
export const RING_REFUSAL_MESSAGE = __(
	'This element has a shadow of its own (or its style can add one), and a hover ring or accent line would replace it, so neither is offered here. Clear the shadow to use them, or put them on a different part.',
	'sgs-blocks'
);

/** The ring and accent line fields (both a `box-shadow`), which the Hover panel leaves out on a shadowed element. */
export const RING_KEYS = Object.freeze( [
	'ringSpread',
	'ringColour',
	'accentWidth',
	'accentColour',
] );

/** The groups of the hover state's Fine-tune, in order. */
export const HOVER_GROUPS = Object.freeze( [
	{
		id: 'move',
		label: __( 'Movement', 'sgs-blocks' ),
		keys: [ 'translateX', 'translateY', 'scale' ],
	},
	{
		id: 'rotate',
		label: __( 'Rotate', 'sgs-blocks' ),
		keys: [
			'restRotate',
			'restOrigin',
			'restOriginCustom',
			'rotate',
			'restRotateX',
			'restRotateY',
			'perspective',
			'perspectiveOn',
		],
		// The one modular Rotate (§5.1, FR-38A-41): a driver switch picks the hover X and Y angles or Follow pointer.
		driver: {
			key: 'followPointer',
			angleKeys: [ 'rotateX', 'rotateY' ],
			pointerKeys: [
				'maxAngle',
				'axisLock',
				'followEdge',
				'resetDuration',
				'resetEasing',
			],
		},
	},
	{
		id: 'look',
		label: __( 'Opacity and filter', 'sgs-blocks' ),
		keys: [
			'restOpacity',
			'opacity',
			'blur',
			'restGrayscale',
			'grayscale',
			'brightness',
		],
	},
	{
		id: 'ring',
		label: __( 'Ring and accent line', 'sgs-blocks' ),
		keys: [ 'ringSpread', 'ringColour', 'accentWidth', 'accentColour' ],
		refusable: true,
	},
	{
		id: 'indent',
		label: __( 'Indent', 'sgs-blocks' ),
		keys: [ 'restIndent', 'indent' ],
	},
	{
		id: 'width',
		label: __( 'Width', 'sgs-blocks' ),
		keys: [ 'restWidth', 'width' ],
	},
	{
		// Unset, the movement runs on the site's hover movement timing (settings.custom.hover).
		id: 'timing',
		label: __( 'Timing of this state change', 'sgs-blocks' ),
		keys: [ 'duration', 'delay', 'easing' ],
		unsetLabels: {
			duration: __( 'Site hover timing', 'sgs-blocks' ),
			easing: __( 'Site hover easing', 'sgs-blocks' ),
		},
	},
	{
		// Colour, background, border and shadow changes on hover; unset, they run on the site's fast transition.
		id: 'paint-timing',
		label: __( 'Colour and shadow timing', 'sgs-blocks' ),
		keys: [
			'paintDuration',
			'paintEasing',
			'shadowDuration',
			'shadowEasing',
		],
		unsetLabels: {
			paintDuration: __( 'Site fast transition', 'sgs-blocks' ),
			paintEasing: __( 'Site fast transition', 'sgs-blocks' ),
		},
	},
] );

/** The groups of the form-field Focus state, in order. */
export const FOCUS_GROUPS = Object.freeze( [
	{
		id: 'look',
		label: __( 'Focus look', 'sgs-blocks' ),
		keys: [ 'borderColour', 'backgroundColour' ],
	},
	{
		id: 'timing',
		label: __( 'Timing of this state change', 'sgs-blocks' ),
		keys: [ 'duration', 'delay', 'easing' ],
	},
] );

/**
 * The fields of one values `$def`, grouped. A key the `$def` does not declare is left out and a group left with no key
 * is dropped, so the panel draws exactly what the schema holds.
 *
 * @param {string}    defName The values `$def` (`HoverStateValues`).
 * @param {Object}    groups  `HOVER_GROUPS` or `FOCUS_GROUPS`.
 * @param {Object=}   root    The `$defs` to read (tests pass a changed copy).
 * @param {string[]=} omit    Keys left out for this element. A group marked `refusable` whose keys are left out stays in
 *                            the list with no fields and `refused: true`, so the panel can say why.
 * @return {{id: string, label: string, fields: Object[], driver: (Object|null), refused: boolean}[]} The groups with
 *         their fields.
 */
export function fieldGroups( defName, groups, root = SCHEMA, omit = [] ) {
	const properties = root[ defName ]?.properties || {};
	const fieldFor = ( key, unsetLabels ) => {
		const node = properties[ key ];
		const meta = node[ 'x-sgs-field' ] || {};
		return {
			key,
			label: FIELD_LABELS[ key ].label,
			unsetLabel: unsetLabels[ key ] || null,
			lift: Boolean( FIELD_LABELS[ key ].lift ),
			options: FIELD_LABELS[ key ].options || null,
			node,
			fieldType: meta.fieldType,
			perDevice: meta.perDevice === true,
		};
	};
	const fieldsOf = ( keys = [], unsetLabels = {} ) =>
		keys
			.filter(
				( key ) =>
					properties[ key ] &&
					FIELD_LABELS[ key ] &&
					! HIDDEN_KEYS.includes( key ) &&
					! omit.includes( key )
			)
			.map( ( key ) => fieldFor( key, unsetLabels ) );
	return groups
		.map( ( group ) => {
			const driven = group.driver && properties[ group.driver.key ];
			return {
				id: group.id,
				label: group.label,
				refused:
					group.refusable === true &&
					group.keys.some( ( key ) => omit.includes( key ) ),
				fields: fieldsOf( group.keys, group.unsetLabels ),
				driver: driven
					? {
							key: group.driver.key,
							angleFields: fieldsOf( group.driver.angleKeys ),
							pointerFields: fieldsOf( group.driver.pointerKeys ),
					  }
					: null,
			};
		} )
		.filter(
			( group ) =>
				group.fields.length > 0 || group.driver || group.refused
		);
}

/**
 * Every key a values `$def` holds that no group draws or hides on purpose.
 *
 * @param {string}  defName The values `$def`.
 * @param {Object}  groups  The groups.
 * @param {Object=} root    The `$defs` to read.
 * @return {string[]} The keys with no group, for the drift test.
 */
export function undrawnKeys( defName, groups, root = SCHEMA ) {
	const drawn = new Set( HIDDEN_KEYS );
	groups.forEach( ( group ) => {
		group.keys.forEach( ( key ) => drawn.add( key ) );
		if ( group.driver ) {
			drawn.add( group.driver.key );
			[ ...group.driver.angleKeys, ...group.driver.pointerKeys ].forEach(
				( key ) => drawn.add( key )
			);
		}
	} );
	return Object.keys( root[ defName ]?.properties || {} ).filter(
		( key ) => ! drawn.has( key )
	);
}
