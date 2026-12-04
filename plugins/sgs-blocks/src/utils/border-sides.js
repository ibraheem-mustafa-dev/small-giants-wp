/**
 * Border style, colour and gradient values per side and per device: the editor's reading and writing of the shapes
 * `includes/helpers-border-style.php` prints. Keep the two in step.
 *
 * Style and colour (and the hover colour) are stored as:
 *   - a string: every side, every device (what every site saved before sides existed, and what a uniform choice still stores);
 *   - a box `{ top, right, bottom, left }`: the desktop value, per side;
 *   - a tier object `{ desktop, tablet, mobile }` of boxes: one per device.
 * A tier that is empty takes the nearest wider one, exactly as the width does (`border-style.js::borderWidthBoxForTier`).
 * Gradient is a string or a `{ desktop, tablet, mobile }` object of strings (one paint per device, never per side).
 */

export const BORDER_SIDES = Object.freeze( [ 'top', 'right', 'bottom', 'left' ] );
const TIERS = [ 'desktop', 'tablet', 'mobile' ];

/** The wider devices a device falls back to, nearest first. */
const CHAIN = {
	desktop: [ 'desktop' ],
	tablet: [ 'tablet', 'desktop' ],
	mobile: [ 'mobile', 'tablet', 'desktop' ],
};

const isSet = ( v ) => undefined !== v && null !== v && '' !== v;

const emptyBox = () => ( { top: '', right: '', bottom: '', left: '' } );

const boxHasAny = ( box ) => BORDER_SIDES.some( ( side ) => isSet( box?.[ side ] ) );

/** Is the stored value a tier object (any of desktop, tablet, mobile as a key)? */
function isTierObject( value ) {
	return (
		!! value &&
		'object' === typeof value &&
		TIERS.some( ( key ) => key in value )
	);
}

/**
 * One stored tier (a string or a box) as a full four-side box, empty sides as ''. null when it holds nothing.
 *
 * @param {*} part A string, a box or nothing.
 * @return {Object|null} The box.
 */
function toBox( part ) {
	if ( 'string' === typeof part || 'number' === typeof part ) {
		return isSet( part ) ? { top: part, right: part, bottom: part, left: part } : null;
	}
	if ( ! part || 'object' !== typeof part ) {
		return null;
	}
	const box = emptyBox();
	BORDER_SIDES.forEach( ( side ) => {
		if ( isSet( part[ side ] ) ) {
			box[ side ] = part[ side ];
		}
	} );
	return boxHasAny( box ) ? box : null;
}

/** The stored value as one box per device ( null where a device holds nothing ). */
function ownTiers( value ) {
	if ( isTierObject( value ) ) {
		return {
			desktop: toBox( value.desktop ),
			tablet: toBox( value.tablet ),
			mobile: toBox( value.mobile ),
		};
	}
	return { desktop: toBox( value ), tablet: null, mobile: null };
}

/** The box a device paints: its own, else the nearest wider device's, else null. */
function effectiveTier( tiers, tier ) {
	const key = ( CHAIN[ tier ] || CHAIN.desktop ).find( ( k ) => tiers[ k ] );
	return key ? tiers[ key ] : null;
}

/** Does every side of the box hold the same, non-empty value? */
function boxIsUniform( box ) {
	return (
		!! box &&
		isSet( box.top ) &&
		BORDER_SIDES.every( ( side ) => box[ side ] === box.top )
	);
}

/** A box without its empty sides. */
function compact( box ) {
	const out = {};
	BORDER_SIDES.forEach( ( side ) => {
		if ( isSet( box[ side ] ) ) {
			out[ side ] = box[ side ];
		}
	} );
	return out;
}

/**
 * The four-side box a device paints for a stored style or colour.
 *
 * @param {*}      value Stored value: a string, a box or a tier object.
 * @param {string} [tier='desktop']
 * @return {Object} `{ top, right, bottom, left }`, '' for a side nothing sets.
 */
export function borderSidedBoxForTier( value, tier = 'desktop' ) {
	return effectiveTier( ownTiers( value ), tier ) || emptyBox();
}

/**
 * What one side of a device paints, or what every side share.
 *
 * @param {*}      value Stored value.
 * @param {string} tier  'desktop' | 'tablet' | 'mobile'.
 * @param {string} side  'top' | 'right' | 'bottom' | 'left' | 'all' (the shared value, '' when the sides differ).
 * @return {string} The value, '' when unset.
 */
export function borderSideValue( value, tier, side ) {
	const box = borderSidedBoxForTier( value, tier );
	if ( 'all' === side ) {
		return boxIsUniform( box ) ? String( box.top ) : '';
	}
	return isSet( box[ side ] ) ? String( box[ side ] ) : '';
}

/**
 * The string every side of a device shares, '' when nothing is set, or null when the sides differ.
 *
 * @param {*}      value Stored value.
 * @param {string} [tier='desktop']
 * @return {string|null} The shared value, or null for a per-side value.
 */
export function borderUniformForTier( value, tier = 'desktop' ) {
	const box = borderSidedBoxForTier( value, tier );
	if ( ! boxHasAny( box ) ) {
		return '';
	}
	return boxIsUniform( box ) ? String( box.top ) : null;
}

/**
 * Do all four sides read the same on every device? (A value that is empty, a string, or boxes with one value each.)
 * Decides whether the control opens linked.
 *
 * @param {*} value Stored value.
 * @return {boolean} True when no device has sides that differ.
 */
export function borderSidedIsUniform( value ) {
	const tiers = ownTiers( value );
	return TIERS.every( ( key ) => ! tiers[ key ] || boxIsUniform( tiers[ key ] ) );
}

/** The next stored value for these device boxes: a string when only desktop is set and uniform, else a box or tier object. */
function collapse( tiers ) {
	const filled = TIERS.filter( ( key ) => tiers[ key ] );
	if ( ! filled.length ) {
		return '';
	}
	if ( 1 === filled.length && 'desktop' === filled[ 0 ] ) {
		return boxIsUniform( tiers.desktop )
			? String( tiers.desktop.top )
			: compact( tiers.desktop );
	}
	const out = {};
	filled.forEach( ( key ) => {
		out[ key ] = compact( tiers[ key ] );
	} );
	return out;
}

/**
 * The stored value after the client sets one side, or every side, on one device.
 *
 * A device with nothing of its own starts from what it paints now (the wider device's box), so setting one side on
 * tablet leaves the other three painting as they did. A uniform desktop value stays a plain string.
 *
 * @param {*}      value Stored value now.
 * @param {string} tier  'desktop' | 'tablet' | 'mobile'.
 * @param {string} side  'top' | 'right' | 'bottom' | 'left' | 'all'.
 * @param {string} next  The new value; '' clears.
 * @return {string|Object} The value to store ('' when nothing is left).
 */
export function writeBorderSided( value, tier, side, next ) {
	const tiers = ownTiers( value );
	const base = { ...( tiers[ tier ] || effectiveTier( tiers, tier ) || emptyBox() ) };
	const given = isSet( next ) ? next : '';
	( 'all' === side ? BORDER_SIDES : [ side ] ).forEach( ( key ) => {
		base[ key ] = given;
	} );
	tiers[ tier ] = boxHasAny( base ) ? base : null;
	return collapse( tiers );
}

/**
 * The gradient a device paints (its own, else the nearest wider device's).
 *
 * @param {*}      value Stored gradient: a string or a `{ desktop, tablet, mobile }` object.
 * @param {string} [tier='desktop']
 * @return {string} The gradient, '' when none.
 */
export function borderGradientForTier( value, tier = 'desktop' ) {
	if ( 'string' === typeof value ) {
		return value;
	}
	if ( ! value || 'object' !== typeof value ) {
		return '';
	}
	const key = ( CHAIN[ tier ] || CHAIN.desktop ).find( ( k ) => isSet( value[ k ] ) );
	return key ? String( value[ key ] ) : '';
}

/**
 * The stored gradient after the client sets (or clears) one device's.
 *
 * @param {*}      value Stored gradient now.
 * @param {string} tier  'desktop' | 'tablet' | 'mobile'.
 * @param {string} next  The new gradient; '' clears that device.
 * @return {string|Object} A string while only desktop is set, else a tier object; '' when nothing is left.
 */
export function writeBorderGradient( value, tier, next ) {
	const tiers = {};
	if ( 'string' === typeof value ) {
		tiers.desktop = value;
	} else if ( value && 'object' === typeof value ) {
		TIERS.forEach( ( key ) => {
			tiers[ key ] = value[ key ];
		} );
	}
	tiers[ tier ] = next;
	const filled = TIERS.filter( ( key ) => isSet( tiers[ key ] ) );
	if ( ! filled.length ) {
		return '';
	}
	if ( 1 === filled.length && 'desktop' === filled[ 0 ] ) {
		return String( tiers.desktop );
	}
	const out = {};
	filled.forEach( ( key ) => {
		out[ key ] = String( tiers[ key ] );
	} );
	return out;
}
