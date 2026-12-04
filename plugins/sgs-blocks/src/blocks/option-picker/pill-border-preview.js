/**
 * The option pill's border width and corner radius as the custom properties its stylesheet reads, for the editor canvas.
 *
 * The twin of pill-border-vars.php: `--sgs-op-border-width`, `--sgs-op-pill-radius` and `--sgs-op-sel-pill-radius` at the
 * previewed device. A width is a length (every side), a box or a per-device object of boxes; a radius is a length, a corner
 * object or a per-device object of corner objects. A corner the chosen pill's radius leaves unset keeps the resting pill's.
 *
 * @package SGS\Blocks
 */
import { borderWidthBox } from '../../utils/border-control-props';
import { borderWidthBoxForTier } from '../../utils/border-style';
import { borderRadiusLonghands } from '../../utils/radius-preview';
import { boxShorthand } from '../../utils/spacing-preview';
import { bareLength } from '../../utils/bare-length';

const CORNER_KEYS = [
	'borderTopLeftRadius',
	'borderTopRightRadius',
	'borderBottomRightRadius',
	'borderBottomLeftRadius',
];
const DEFAULT_CORNER = 'var(--wp--custom--border-radius--medium, 6px)';

/**
 * @param {*}      stored The stored width: a length, a box or a per-device object.
 * @param {string} tier   Previewed device.
 * @return {string|undefined} The `border-width` value, undefined when nothing is set.
 */
export function pillWidthValue( stored, tier ) {
	const box = borderWidthBoxForTier( borderWidthBox( stored ), tier );
	const lengths = {};
	[ 'top', 'right', 'bottom', 'left' ].forEach( ( side ) => {
		const value = box?.[ side ];
		if ( undefined !== value && null !== value && '' !== value ) {
			lengths[ side ] = bareLength( String( value ) );
		}
	} );
	const shorthand = boxShorthand( lengths );
	// Four equal sides are the one length, as pill-border-vars.php prints them.
	const sides = shorthand ? shorthand.split( ' ' ) : [];
	return 1 === new Set( sides ).size ? sides[ 0 ] : shorthand;
}

/**
 * @param {Object} corners Longhands from borderRadiusLonghands().
 * @param {Object} under   The four corners beneath (the resting pill's), or a default.
 * @return {Object} The four corners painted.
 */
function paintedCorners( corners, under ) {
	const out = {};
	CORNER_KEYS.forEach( ( key ) => {
		out[ key ] = bareLength( corners[ key ] ) ?? under[ key ];
	} );
	return out;
}

const asValue = ( corners ) => {
	const list = CORNER_KEYS.map( ( key ) => corners[ key ] );
	return 1 === new Set( list ).size ? list[ 0 ] : list.join( ' ' );
};

/**
 * @param {Object} attributes The block's attributes.
 * @param {string} tier       Previewed device.
 * @return {Object} The custom properties to set on the picker root; each is present only when the setting is.
 */
export function pillBorderVars( attributes, tier = 'desktop' ) {
	const vars = {};
	const width = pillWidthValue( attributes.pillBorderWidth, tier );
	if ( width ) {
		vars[ '--sgs-op-border-width' ] = width;
	}
	const rest = borderRadiusLonghands( attributes.pillBorderRadius, tier );
	const chosen = borderRadiusLonghands(
		attributes.pillSelectedBorderRadius,
		tier
	);
	const defaults = Object.fromEntries(
		CORNER_KEYS.map( ( key ) => [ key, DEFAULT_CORNER ] )
	);
	const restPainted = paintedCorners( rest, defaults );
	if ( Object.keys( rest ).length ) {
		vars[ '--sgs-op-pill-radius' ] = asValue( restPainted );
	}
	if ( Object.keys( chosen ).length ) {
		vars[ '--sgs-op-sel-pill-radius' ] = asValue(
			paintedCorners( chosen, restPainted )
		);
	}
	return vars;
}
