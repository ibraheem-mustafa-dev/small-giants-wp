// The declared value a confirmed row writes (Spec 48 FR-48-36, "What is written"): where the draft's code and its render
// agree, the setting is written with what the code states (a 2rem font size, a 0.05em letter spacing, a unitless line
// height), in the form the setting holds; a declared form the setting cannot hold keeps the rendered value.
// resolve.mjs::resolve calls these with input.declaredForm ({ width: value }, only the widths where D–R agrees,
// lib/fill-resolve-element.mjs::fillElement).

// The calibrated forms that prove a setting passes a CSS string through to its paint (lib/calibrate-markers.mjs::FLUID_MARKERS).
const STRING_FORMS = [ 'clamp', 'vw', 'min', 'max' ];
// A declared length in a unit a unit setting takes beside its number (src/components/TypographyControls.js: em, rem or
// px, and '' for a unitless line height; 'unitless' is the same as '', includes/helpers-typography.php::sgs_typography_css_rule).
const LENGTH = /^(-?\d*\.?\d+)(px|em|rem)?$/;

const clean = ( v ) => String( v ?? '' ).trim().replace( /\s*!important$/, '' );
const unitless = ( u ) => '' === u || 'unitless' === u;

// The declared value at each tier ({ tier: value }) for the tiers being written.
export function declaredTiers( declaredForm, tiers, tierOf ) {
	const out = {};
	for ( const [ w, v ] of Object.entries( declaredForm || {} ) ) {
		const t = tierOf[ w ];
		if ( t && t in tiers && '' !== clean( v ) ) {
			out[ t ] = clean( v );
		}
	}
	return out;
}

// A declared length's unit: px, em or rem; '' for a bare number on a line height; null for anything else (a bare number
// on another property, 0 without a unit, a keyword).
function unitOf( prop, declared ) {
	const m = LENGTH.exec( clean( declared ) );
	if ( ! m ) {
		return null;
	}
	return m[ 2 ] ?? ( 'line-height' === prop ? '' : null );
}

// Whether a declared value is a relative length (em, rem, or a unitless line height): the forms that differ from the
// rendered px the browser computes from them.
const isRelative = ( prop, declared ) => [ 'em', 'rem', '' ].includes( unitOf( prop, declared ) );

const sameUnit = ( a, b ) => a === b || ( unitless( a ) && unitless( b ) );

// The unit a unit setting switches to so it holds the declared numbers, or null to keep its unit: every tier written
// declares one unit, that unit differs from the setting's, and no tier the write leaves alone holds a value the switch
// would reinterpret. A per-tier unit setting (an object) and a flat Tablet/Mobile sibling setting never switch.
// o: { prop, decl ({ tier: declared }), tiers ({ tier: rendered }), unit (the setting's unit now), attr, current, flat,
// defaultValue (the attribute's schema default: a tier it fills, such as sgs/label fontSize { desktop: 12 }, is held too) }.
export function declaredUnit( { prop, decl, tiers, unit, attr, current = {}, flat = false, defaultValue = null } ) {
	if ( flat || 'string' !== typeof unit ) {
		return null;
	}
	const written = Object.keys( tiers );
	const units = written.map( ( t ) => ( t in decl ? unitOf( prop, decl[ t ] ) : null ) );
	if ( ! written.length || units.some( ( u ) => null === u ) || 1 !== new Set( units ).size || sameUnit( units[ 0 ], unit ) ) {
		return null;
	}
	const isObj = ( v ) => v && 'object' === typeof v && ! Array.isArray( v );
	const held = isObj( current[ attr ] ) || isObj( defaultValue ) ? { ...( isObj( defaultValue ) ? defaultValue : {} ), ...( isObj( current[ attr ] ) ? current[ attr ] : {} ) } : null;
	if ( held && Object.entries( held ).some( ( [ t, v ] ) => ! written.includes( t ) && null != v && '' !== v ) ) {
		return null;
	}
	return units[ 0 ];
}

// The unit a line height the draft element only inherits is written in: unitless where the setting holds em, the caller read
// the element's declared values (`read`, the resolver's declaredForm) and no tier declares a form. A caller that read none (a
// probe's computed styles: a form's label, a part's look, a state) cannot say the value is inherited, so the unit stays. On the element the two draw the same, but an em line height is fixed at the element's own font size and
// handed down whole, while a unitless one scales with each descendant's text, as the inherited ratio does in the draft (a
// 13.5px caption inside a 16px panel draws 20.25px, not 24px). A declared form keeps its unit (declaredUnit); null otherwise.
export const inheritedUnit = ( { prop, decl, unit, read } ) => ( 'line-height' === prop && 'em' === unit && read && ! Object.keys( decl || {} ).length ? '' : null );

// A declared font weight keyword as the number the weight vocabulary holds (bold is 700, normal 400); any other value as
// it is.
export const resolveWeightKeyword = ( prop, declared ) => ( 'font-weight' === prop ? { bold: '700', normal: '400' }[ String( declared ).trim().toLowerCase() ] ?? declared : declared );

// A declared length in the setting's own form, or null where this setting cannot hold it as declared.
// o: { prop, declared, def (the attribute's schema), unit (the unit the setting holds after any switch; undefined when
// the setting has no unit partner), forms (calibration's forms for the setting), box (a box setting) }.
export function declaredLength( { prop, declared, def, unit, forms = [], box = false } ) {
	const d = clean( declared );
	const m = LENGTH.exec( d );
	if ( ! m ) {
		return null;
	}
	const types = [].concat( def?.type || [] );
	if ( undefined !== unit ) {
		const u = unitOf( prop, d );
		if ( null === u || ! sameUnit( u, unit ) ) {
			return null;
		}
		const n = Number( m[ 1 ] );
		return { value: types.includes( 'string' ) && ! types.includes( 'number' ) ? String( n ) : n };
	}
	// A setting with no unit partner holds a relative length only where calibration proved it passes a CSS string through.
	// The number is written in its plain form (0.5rem, never .5rem): a font-size tier takes a raw value only as
	// <digits><unit> and reads anything else as a preset slug (includes/helpers-tokens.php::sgs_font_size_value).
	if ( ! isRelative( prop, d ) || box || ! forms.some( ( f ) => STRING_FORMS.includes( f ) ) ) {
		return null;
	}
	return { value: `${ Number( m[ 1 ] ) }${ m[ 2 ] ?? '' }` };
}

// The keywords a size property's CSS takes (CSS Sizing 3): `none` only on a max-*, `auto` on a width, height or min-*, and the
// three intrinsic keywords on any of them. The block-size and inline-size forms are their physical property.
const INTRINSIC = [ 'fit-content', 'min-content', 'max-content' ];
const EVERY_KEYWORD = [ 'auto', 'none', ...INTRINSIC ];
const SIZE_KEYWORDS = { exact: [ 'auto', ...INTRINSIC ], min: [ 'auto', ...INTRINSIC ], max: [ 'none', ...INTRINSIC ] };
const SIZE_PROP = /^(min-|max-)?(width|height|block-size|inline-size)$/;
export const isSizeProperty = ( prop ) => SIZE_PROP.test( String( prop ?? '' ) );

// Whether a tier-object setting holds a count per device (columns, items) and not a length. A length setting stores one string per
// device ("340px", includes/helpers-responsive.php::sgs_responsive_format_atom_value); a count setting's default tiers are numbers.
export const countsPerDevice = ( def ) => [].concat( def?.type || [] ).includes( 'object' ) && Object.values( def?.default && 'object' === typeof def.default ? def.default : {} ).some( ( v ) => 'number' === typeof v );

// Whether a setting holds a CSS string as its value (one string, or one string per device), not a number, a count per device
// or a value from a list.
// A column setting that holds a number of columns rather than a track list: its calibrated form is `count` (the calibration
// wrote a number and read the tracks it painted, lib/calibrate-markers.mjs), else its per-device defaults are numbers. A track
// list setting calibrates `repeat`.
export function holdsCount( def, forms ) {
	return [].concat( forms || [] ).includes( 'count' ) || ( ! [].concat( forms || [] ).includes( 'repeat' ) && countsPerDevice( def ) );
}

export function holdsString( def ) {
	const types = [].concat( def?.type || [] );
	return ! Array.isArray( def?.enum ) && ( types.includes( 'string' ) || ( types.includes( 'object' ) && ! countsPerDevice( def ) ) );
}

// A size a setting cannot hold in its own shape, whatever the draft's value: { error }, or null where the setting can hold it.
//  - A count per device paints a size property as a formula of the count (a strip's `max-width` is its columns times a tile), so
//    a measured length or keyword is no count: written, it prints as the count and collapses the box.
//  - A floor of nothing (`min-*` of 0) is the property's initial value, the draft declaring no floor, not a size: a setting that
//    stores a bare number (px, no keyword) cannot say "no floor", and 0 there is a size of its own that pushes the block to
//    nothing. The row stays for the dimension pass (lib/fill-dimensions.mjs), which settles a floor the block paints against
//    the draft's rendered size.
const zeroPx = ( raw ) => /^-?(\d+\.?\d*|\.\d+)(px)?$/.test( String( raw ?? '' ).trim() ) && 0 === parseFloat( raw );

export function sizeShape( { prop, raw, def } ) {
	const m = SIZE_PROP.exec( String( prop ?? '' ) );
	if ( ! m ) {
		return null;
	}
	if ( countsPerDevice( def ) ) {
		return { error: `${ raw } cannot be held (${ prop } is painted from a count per device, not a length)` };
	}
	const types = [].concat( def?.type || [] );
	const kind = m[ 1 ] ? m[ 1 ].slice( 0, 3 ) : 'exact';
	if ( 'min' === kind && types.includes( 'number' ) && ! types.includes( 'string' ) && ! types.includes( 'object' ) && zeroPx( raw ) ) {
		return { error: `${ raw } cannot be held (${ prop } of 0 is no floor, and the setting stores a number, so "no floor" is not a value it holds)` };
	}
	return null;
}

// A shift as the `{x,y}` pair of lengths a setting holds it in (form-field-tiles' tileSelectedOffset, the chosen tile's move): { value: { x, y } }
// for a draft transform that is a pure translation, as the browser reports it (`matrix(1, 0, 0, 1, 2, 2)`, `matrix3d(...)`) or as the
// draft writes it (`translate(2px, 2px)`, `translate3d()`, `translateX()`, `translateY()`), in px; `none` is the empty pair, the tile
// staying put. { error } where the transform also scales, rotates, skews or is not in px, and null where `prop` is not transform or the
// setting's description does not name an {x,y} pair (a string setting takes the string; any other object keeps its own shape).
const XY_PAIR = /\{\s*x\s*,\s*y\s*\}/;
const px = ( n ) => `${ Math.round( n * 1000 ) / 1000 }px`;
const near = ( n, to ) => Math.abs( n - to ) < 1e-6;
export function offsetShape( { prop, raw, def } ) {
	if ( 'transform' !== prop || ! [].concat( def?.type || [] ).includes( 'object' ) || ! XY_PAIR.test( String( def?.description ?? '' ) ) ) {
		return null;
	}
	const text = String( raw ?? '' ).trim();
	const bad = { error: `${ raw } cannot be held (${ prop } is a shift of {x,y} lengths here: only a pure translation in px is one)` };
	if ( 'none' === text ) {
		return { value: {} };
	}
	const call = /^(matrix3d|matrix|translate3d|translateX|translateY|translate)\(([^()]*)\)$/.exec( text );
	if ( ! call ) {
		return bad;
	}
	const [ , fn, body ] = call;
	const args = body.split( ',' ).map( ( v ) => v.trim() );
	const num = args.map( ( v ) => Number( v.replace( /px$/, '' ) ) );
	const lengths = fn.startsWith( 'matrix' ) || args.every( ( v ) => /^-?(\d+\.?\d*|\.\d+)(px)?$/.test( v ) );
	if ( ! lengths || num.some( ( n ) => Number.isNaN( n ) ) ) {
		return bad;
	}
	if ( 'matrix' === fn && 6 === num.length ) {
		return near( num[ 0 ], 1 ) && near( num[ 1 ], 0 ) && near( num[ 2 ], 0 ) && near( num[ 3 ], 1 ) ? { value: { x: px( num[ 4 ] ), y: px( num[ 5 ] ) } } : bad;
	}
	if ( 'matrix3d' === fn && 16 === num.length ) {
		const identity = [ 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, null, null, null, 1 ];
		return identity.every( ( v, i ) => null === v || near( num[ i ], v ) ) && near( num[ 14 ], 0 ) ? { value: { x: px( num[ 12 ] ), y: px( num[ 13 ] ) } } : bad;
	}
	if ( 'translate' === fn && num.length <= 2 ) {
		return { value: { x: px( num[ 0 ] ), y: px( num[ 1 ] ?? 0 ) } };
	}
	if ( 'translate3d' === fn && 3 === num.length && near( num[ 2 ], 0 ) ) {
		return { value: { x: px( num[ 0 ] ), y: px( num[ 1 ] ) } };
	}
	if ( 'translateX' === fn && 1 === num.length ) {
		return { value: { x: px( num[ 0 ] ), y: '0px' } };
	}
	if ( 'translateY' === fn && 1 === num.length ) {
		return { value: { x: '0px', y: px( num[ 0 ] ) } };
	}
	return bad;
}

// A size keyword as a setting's value: { value } where the setting's emitter prints a bare keyword, { error } where the
// property does not take the keyword (`none` on a min-height) or this setting cannot print it, and null where `prop` is not a
// size property or `raw` is not a size keyword. A setting prints a keyword when it is a tier object (includes/helpers-responsive.php::
// sgs_responsive_format_atom_value passes a non-numeric string through includes/helpers-css-safety.php::sgs_css_length_value,
// which returns a bare keyword unchanged) or a string. A setting holding a number prints `<number>px`, so a keyword is lost.
export function sizeKeyword( { prop, raw, def } ) {
	const m = SIZE_PROP.exec( String( prop ?? '' ) );
	const v = String( raw ?? '' ).trim().toLowerCase();
	if ( ! m || ! EVERY_KEYWORD.includes( v ) ) {
		return null;
	}
	if ( ! SIZE_KEYWORDS[ m[ 1 ] ? m[ 1 ].slice( 0, 3 ) : 'exact' ].includes( v ) ) {
		return { error: `${ raw } cannot be held (${ prop } does not take ${ raw })` };
	}
	const types = [].concat( def?.type || [] );
	return types.includes( 'object' ) || types.includes( 'string' ) ? { value: v } : { error: `${ raw } cannot be held (the setting stores a number, so the keyword is not printed)` };
}

// The `auto` keyword as a margin setting's value (the side margins that centre a box narrower than its parent): { value: 'auto' }
// where the setting prints a bare keyword (a box object or a string: includes/helpers-box.php::sgs_box_object_longhand_list passes
// each side through includes/helpers-css-safety.php::sgs_css_length_value, which returns a bare keyword unchanged), { error }
// where it stores a number of pixels, and null where `prop` is not a margin or `raw` is not `auto`.
export function marginKeyword( { prop, raw, def } ) {
	if ( ! /^margin(?:-(?:top|right|bottom|left|inline|block))?$/.test( String( prop ?? '' ) ) || 'auto' !== String( raw ?? '' ).trim().toLowerCase() ) {
		return null;
	}
	const types = [].concat( def?.type || [] );
	return types.includes( 'object' ) || types.includes( 'string' ) ? { value: 'auto' } : { error: `${ raw } cannot be held (the setting stores a number, so the keyword is not printed)` };
}

// A percentage of the box as a size or corner-radius setting's value: { value } where the setting prints a CSS length string (a tier object, which
// sgs_responsive_format_atom_value passes through includes/helpers-css-safety.php::sgs_css_length_value, or a string), { error } where
// the setting stores a number of pixels (or a number beside a unit setting, `unit` given), so no percentage is a value it holds, and
// null where `prop` is neither a size property nor `border-radius` or `raw` is not a percentage. A radius setting that holds corners per side goes through `resolve.mjs::radiusWrite` before this. A count per device is refused earlier (sizeShape).
const PERCENT = /^(-?\d*\.?\d+)%$/;
export function sizePercent( { prop, raw, def, unit } ) {
	const m = PERCENT.exec( clean( raw ) );
	if ( ! m || ! ( SIZE_PROP.test( String( prop ?? '' ) ) || 'border-radius' === prop ) ) {
		return null;
	}
	return undefined === unit && holdsString( def ) ? { value: `${ Number( m[ 1 ] ) }%` } : { error: `${ raw } cannot be held (${ prop } is stored as a number of pixels, so a percentage of the parent is not a value it holds)` };
}

// A keyword no length converts, as the form a setting that cannot print it holds, from the property's own definition:
//  - `letter-spacing` and `word-spacing` `normal` add no spacing (CSS Text 3: they compute to 0), so { length: '0px' } for the caller's
//    own unit conversion;
//  - `rotate: none` is no turn (CSS Transforms 2: the initial value, no rotation), so { value: 0 } for a setting that stores degrees
//    as a number;
//  - `line-height: normal` is the font's own spacing, which no number or length states: { error } naming that, so the row says what
//    a measured line height would have to supply (lib/fill-normal-keywords.mjs writes one where the draft read has it), except in a
//    setting that is a plain string, which holds the keyword itself;
// null for any other keyword, and for a keyword a setting that holds it (a string) has already taken.
export function keywordForm( { prop, raw, def } ) {
	const v = clean( raw ).toLowerCase();
	const types = [].concat( def?.type || [] );
	if ( 'normal' === v && [ 'letter-spacing', 'word-spacing' ].includes( prop ) ) {
		return { length: '0px' };
	}
	if ( 'none' === v && 'rotate' === prop ) {
		return types.includes( 'number' ) && ! types.includes( 'object' ) ? { value: 0 } : null;
	}
	if ( 'normal' === v && 'line-height' === prop ) {
		// A setting that is a free string (a form control's `inputLineHeight`) prints the keyword as it stands, so a line box that was
		// not measured is still the draft's own `normal`; a number or per-device number setting cannot print it.
		if ( types.includes( 'string' ) && ! types.includes( 'object' ) && ! types.includes( 'number' ) ) {
			return { value: 'normal' };
		}
		return { error: `${ raw } cannot be held (line-height normal is the font's own spacing, which no number or length states, so it is held only as a measured line height, and none was read for it here)` };
	}
	return null;
}
