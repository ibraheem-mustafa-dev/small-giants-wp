// The one property-to-setting engine (FR-47-1, R-47-3). Given a block, the rendered element (slot) a difference
// sits on, a CSS property, a state and the measured draft value at each width, it returns the setting writes in the
// block's storage shape, or a gap with its reason. Candidates come from the framework database (source 'sgs' only);
// calibration decides which candidate paints that slot (R-47-6); values snap to the site's tokens (R-47-7).
import { LAYOUT_EFFECTS, mayAnswer, outvoted, childAxis, columnTracks, layoutContradicts, heldElsewhere } from './discovered-layout.mjs';
import { nearestHome, narrowestParts } from './resolve-nearest.mjs';
import { sideEffectFree, backgroundBehindBox } from './resolve-side-effects.mjs';
import { shorthandTie } from './resolve-shorthand.mjs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { candidates, sameState, siblings, isPseudoProperty, listedProperties } from './db.mjs';
import { parseLength, toPx, pxTo, snapColour, snapFontFamily, ratioSetting, tracksSetting, trackCount, declaredTracks, equalFlexTracks, round } from './normalise.mjs';
import { applyClamp } from './fill-values.mjs';
import { familyOf, axisOf, expand, settingKey, foldParts, unfoldValue, physicalOf, storedKeys, reachedBy, canonicalName, paintedProps } from './css-families.mjs';
import { focalOf } from './media/style-rows.mjs';
import { safeLengthExpression } from './length-expression.mjs';
import { declaredTiers, declaredUnit, inheritedUnit, declaredLength, resolveWeightKeyword, sizeKeyword, marginKeyword, sizePercent, keywordForm, sizeShape, offsetShape, isSizeProperty, holdsString, holdsCount } from './resolve-declared.mjs';
import { consult } from './css-equivalence/index.mjs';
import { valueBlind } from './css-equivalence/effect.mjs';
import { LOOSE, keyOfSlot } from './slot-key.mjs';
import { readAt, readAny, hasValue, valueNames, readsAt } from './discovered-reads.mjs';
import { holdsValue, mapTiers, pinEdges } from './resolve-enum.mjs';
import { inForceAt } from './fill-device-mode.mjs';
import { variantHeld } from './setting-variant.mjs';
import { inSwitchedMode } from './resolve-switch-gate.mjs';
import { coversSlot } from './resolve-layer.mjs';
import { inMode } from './resolve-mode-part.mjs';
import { namedPlace, placedOn } from './resolve-placement.mjs';
import { deepMerge } from './deep-merge.mjs';
export { valueBlind };
import { sameAlignment, sideWord } from './css-equivalence/keywords.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { modifierCandidates } from './setting-record-host.mjs';
import { trackMinTie } from './resolve-track-min.mjs';
import { paintedAxis } from './block-sheet.mjs';

export const COVERAGE_WRITES = [
	'aria-attr:aria-hidden',
	'css-function:calc',
	'css-function:clamp',
	'css-function:linear-gradient',
	'css-function:max',
	'css-function:min',
	'css-function:radial-gradient',
	'css-function:repeating-linear-gradient',
	'css-pseudo-class:any-link',
	'css-pseudo-class:dir',
	'css-pseudo-class:empty',
	'css-pseudo-class:first-child',
	'css-pseudo-class:first-of-type',
	'css-pseudo-class:has',
	'css-pseudo-class:heading',
	'css-pseudo-class:is',
	'css-pseudo-class:lang',
	'css-pseudo-class:last-child',
	'css-pseudo-class:last-of-type',
	'css-pseudo-class:link',
	'css-pseudo-class:not',
	'css-pseudo-class:nth-child',
	'css-pseudo-class:nth-last-child',
	'css-pseudo-class:nth-last-of-type',
	'css-pseudo-class:nth-of-type',
	'css-pseudo-class:only-child',
	'css-pseudo-class:only-of-type',
	'css-pseudo-class:root',
	'css-pseudo-class:scope',
	'css-pseudo-class:where',
	'css-unit:vh',
	'css-unit:vw',
];

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
export const BLOCKS_DIR = path.resolve( HERE, '../../../plugins/sgs-blocks/src/blocks' );

// Gap reasons (§3.1), plus `uncalibrated` (the block has no calibration file yet, so no slot is proven).
export const GAPS = [ 'no-setting', 'ambiguous', 'shape', 'uncalibrated' ];
// The structured code of the shape gap a single-value setting raises when the draft's value differs by width; the passes that
// act on that gap (lib/fill-logo-size.mjs) match this code, never the reason's wording.
export const ONE_VALUE_EVERY_WIDTH = 'one-value-every-width';

const TIER_OF = { 375: 'mobile', 768: 'tablet', 1440: 'desktop' };
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const COLOUR_PROPS = [ 'color', 'background-color', 'border-color', ...SIDES.map( ( s ) => `border-${ s }-color` ) ];
const TIME_PROPS = [ 'transition-duration', 'transition-delay', 'animation-duration', 'animation-delay' ];

let schemaIndex = null;
// block.json attributes for a block slug, read from the plugin's block sources (not its scripts, R-47-1).
// A per-breakpoint object declares no enum in block.json (WordPress would reject the object value): the seeder stores the
// choices of ONE tier in the DB row's enum_values, and each tier's value is checked against them. A size setting's stored
// choices are the presets its control offers beside a free length or keyword (`contentWidth`'s `wide`, `minHeight`'s `50vh`):
// its emitter prints any of them, so they never close the setting.
export function tierEnumDef( def, row ) {
	return def && 'object' === def.type && ! Array.isArray( def.enum ) && 'tier_object' === row?.tier_shape && row.enum_values && ! isSizeProperty( row.css_property ) ? { ...def, enum: JSON.parse( row.enum_values ) } : def;
}

export function blockSchema( slug ) {
	if ( ! schemaIndex ) {
		schemaIndex = {};
		for ( const dir of fs.readdirSync( BLOCKS_DIR ) ) {
			const f = path.join( BLOCKS_DIR, dir, 'block.json' );
			if ( fs.existsSync( f ) ) {
				const j = JSON.parse( fs.readFileSync( f, 'utf8' ) );
				schemaIndex[ j.name ] = j.attributes || {};
			}
		}
	}
	return schemaIndex[ slug ] || null;
}

let elementsIndex = null;
// A block's declared elements from its block.json manifest (`supports.sgs.elements`): { "<element>": "<selector>" }.
export function blockElements( slug ) {
	if ( ! elementsIndex ) {
		elementsIndex = {};
		for ( const dir of fs.readdirSync( BLOCKS_DIR ) ) {
			const f = path.join( BLOCKS_DIR, dir, 'block.json' );
			if ( fs.existsSync( f ) ) {
				const j = JSON.parse( fs.readFileSync( f, 'utf8' ) );
				elementsIndex[ j.name ] = Object.fromEntries( Object.entries( j.supports?.sgs?.elements || {} ).filter( ( [ , e ] ) => 'string' === typeof e?.selector && e.selector.trim() ).map( ( [ k, e ] ) => [ k, e.selector.trim() ] ) );
			}
		}
	}
	return elementsIndex[ slug ] || {};
}

let wrapperIndex = null;
// The elements a block's manifest marks `isWrapper`: each is the block root itself (sgs/button's `button`), so it has no
// selector of its own.
export function blockWrapperElements( slug ) {
	if ( ! wrapperIndex ) {
		wrapperIndex = {};
		for ( const dir of fs.readdirSync( BLOCKS_DIR ) ) {
			const f = path.join( BLOCKS_DIR, dir, 'block.json' );
			if ( fs.existsSync( f ) ) {
				const j = JSON.parse( fs.readFileSync( f, 'utf8' ) );
				wrapperIndex[ j.name ] = new Set( Object.entries( j.supports?.sgs?.elements || {} ).filter( ( [ , e ] ) => true === e?.isWrapper ).map( ( [ k ] ) => k ) );
			}
		}
	}
	return wrapperIndex[ slug ] || new Set();
}

let renderContexts = null;
// The render context a block's manifest limits an element to (`onlyIn`), or null: the same post drawn a second time inside another
// surface has parts and a root look of its own there (a mega panel's copy in the mobile drawer), and their settings paint nothing
// on the block itself.
export function elementContext( slug, element ) {
	if ( ! renderContexts ) {
		renderContexts = {};
		for ( const dir of fs.readdirSync( BLOCKS_DIR ) ) {
			const f = path.join( BLOCKS_DIR, dir, 'block.json' );
			if ( fs.existsSync( f ) ) {
				const j = JSON.parse( fs.readFileSync( f, 'utf8' ) );
				renderContexts[ j.name ] = Object.fromEntries( Object.entries( j.supports?.sgs?.elements || {} ).filter( ( [ , e ] ) => 'string' === typeof e?.onlyIn && e.onlyIn ).map( ( [ k, e ] ) => [ k, e.onlyIn ] ) );
			}
		}
	}
	return renderContexts[ slug ]?.[ element ] ?? null;
}

let variantParts = null;
// Whether a block printing in a variant leaves an element out (`absentIn`) that only its modifier class tells from the element the
// variant does print (`.sgs-testimonial__footer--review` beside every other variant's `__footer`): the draft element read at the
// shared class then belongs to the plain one, and the absent one's setting would print a rule that matches nothing. An element with
// a class of its own cannot be mistaken so, and its setting may serve another part (a split hero's band settings), so it stays.
export function absentPart( slug, element, variant ) {
	if ( ! element || ! variant ) {
		return false;
	}
	if ( ! variantParts ) {
		variantParts = {};
		for ( const dir of fs.readdirSync( BLOCKS_DIR ) ) {
			const f = path.join( BLOCKS_DIR, dir, 'block.json' );
			if ( fs.existsSync( f ) ) {
				const j = JSON.parse( fs.readFileSync( f, 'utf8' ) );
				variantParts[ j.name ] = Object.fromEntries( Object.entries( j.supports?.sgs?.elements || {} ).filter( ( [ , e ] ) => Array.isArray( e?.absentIn ) && /__[A-Za-z0-9-]+?--[A-Za-z0-9-]+$/.test( e.selector ?? '' ) ).map( ( [ k, e ] ) => [ k, e.absentIn ] ) );
			}
		}
	}
	return !! variantParts[ slug ]?.[ element ]?.includes( variant );
}

// A path with its :nth-of-type steps dropped (lib/slot-key.mjs): an enclosing block's calibration fixture repeats the child at other
// positions, so paths from two different trees compare without their indices (the same rule `resolve`'s own `loose`
// applies under anyIndex). An element is looked up in a record with keyOfSlot, which takes the path's own element first.
export { LOOSE };

let contextIndex = null;
// A block's block-context channel, read from its block.json: { provides: { "<context key>": "<attribute>" }, uses:
// [ "<context key>" ] }. A child that `usesContext` a key an ancestor `providesContext` receives that ancestor's
// attribute at render (accordion-item/render.php reads $block->context['sgs/accordionHeaderPadding']), so the setting
// that holds the value sits on the ancestor and nothing on the child declares it. 32 provide keys across 5 blocks and
// 34 uses across 8 (sgs/accordion holds 25).
export function blockContext( slug ) {
	if ( ! contextIndex ) {
		contextIndex = {};
		for ( const dir of fs.readdirSync( BLOCKS_DIR ) ) {
			const f = path.join( BLOCKS_DIR, dir, 'block.json' );
			if ( fs.existsSync( f ) ) {
				const j = JSON.parse( fs.readFileSync( f, 'utf8' ) );
				contextIndex[ j.name ] = { provides: j.providesContext || {}, uses: j.usesContext || [] };
			}
		}
	}
	return contextIndex[ slug ] || null;
}

// A walker property (a longhand) as the database's property and the part of a shape it writes: { short, side } and, for a
// corner of border-radius, `corner`. A side of an edge family (padding, margin, border width, colour and style, inset;
// physical or logical) carries `side`. The families come from mdn-data (lib/css-families.mjs).
export function splitProperty( prop ) {
	const fam = familyOf( prop );
	const short = settingKey( prop );
	return { short, side: 'side' === fam?.kind && short !== prop ? fam.part : null, ...( 'corner' === fam?.kind ? { corner: fam.part } : {} ) };
}

// Measured widths grouped into tiers (Spec 48 FR-48-74). The desktop tier is read at 1440 alone; 1920 is never a
// source. Where 1920 reads a different value from 1440, `confirm` carries both readings ({ at1440, at1920 }) so the
// caller can route the difference to a declared fluid form or record it as instrument debt; otherwise `confirm` is null.
export function tiersOf( perWidth, prop ) {
	const tiers = {};
	for ( const [ w, v ] of Object.entries( perWidth ) ) {
		const t = TIER_OF[ w ];
		if ( t ) {
			tiers[ t ] = v;
		}
	}
	const [ at1440, at1920 ] = [ perWidth[ 1440 ], perWidth[ 1920 ] ];
	const confirm = undefined !== at1440 && undefined !== at1920 && ! sameMeasured( prop, at1440, at1920 ) ? { at1440, at1920 } : null;
	return { tiers, confirm };
}

// The calibration form a declared fluid value takes (Spec 48 FR-48-1, row 8): 'clamp' for clamp(), 'min' or 'max' for
// those functions, 'vw' for a plain viewport length, 'calc' for a calc() with a viewport length among its terms (a
// full-bleed `calc(50% - 50vw)`: its pixels at one width are that width's result, never the rule); null for anything
// else (a fixed length, a calc() of fixed lengths, a keyword, absent).
export function fluidForm( declared ) {
	const s = String( declared ?? '' ).trim();
	const fn = s.match( /^(clamp|min|max)\(/i );
	if ( fn ) {
		return fn[ 1 ].toLowerCase();
	}
	if ( /^calc\(/i.test( s ) ) {
		return VIEWPORT_TERM.test( s ) ? 'calc' : null;
	}
	return /^-?(\d+(\.\d+)?|\.\d+)vw$/i.test( s ) ? 'vw' : null;
}

// A viewport-percentage length (CSS Values 4: vw, vh, vi, vb, vmin, vmax, each with its small, large and dynamic forms).
const VIEWPORT_TERM = /(?:\d|\.)(?:[sld]?(?:vw|vh|vi|vb|vmin|vmax))\b/i;

// Whether a setting with no recorded `calc` form holds a declared viewport calc() whole: a box of CSS length strings,
// which the shared box printer passes side by side through helpers-css-safety.php::sgs_css_length_value, the sanitiser
// that keeps calc() (helpers-box.php::sgs_box_object_longhand_list). A box whose record paints bare numbers
// (`leaves: 'number'`) holds px counts, never an expression; any other setting needs its recorded form, since its own
// printer may read an unknown string as a preset slug.
export function viewportCalcHeld( form, box, def, entry ) {
	return 'calc' === form && !! box && 'number' !== entry?.leaves && holdsString( def );
}

const sameMeasured = ( prop, a, b ) => {
	if ( 'grid-template-columns' === prop ) {
		return tracksSetting( a ).value === tracksSetting( b ).value;
	}
	const la = parseLength( a );
	const lb = parseLength( b );
	return la && lb ? la.unit === lb.unit && Math.abs( la.n - lb.n ) <= PX_TOL : String( a ) === String( b );
};

// A setting whose record entry paints several properties writes one value to all of them. For a row on one of two exact sizes
// (width, height), or on any property the draft gives as a length with a unit (a count bubble's 14px line-height, where the
// setting paints that length as the bubble's height too), it is no candidate when the draft states an exact size it paints
// as something else (a 320px-wide element with an auto or 48px height; a 20px-tall bubble): the setting would paint that
// size off the draft. An unread sibling decides nothing; min- and max- sizes never decide, and neither does a row whose value
// is no length (a colour or a unitless number is not painted alike onto a size).
// The unit a number prints in while its unit setting is empty or absent, as the shared typography emitter reads it
// (plugins/sgs-blocks/includes/helpers-typography.php): a line height is the plain multiplier, a letter spacing is in em, the rest are px.
export const emptyUnit = ( prop ) => ( { 'line-height': '', 'letter-spacing': 'em' }[ prop ] ?? 'px' );
const EXACT_SIZE = /^(width|height|block-size|inline-size)$/;
const unitLength = ( v ) => !! parseLength( v )?.unit;
export function otherSizeAgrees( entry, prop, perWidth, siblings = {} ) {
	if ( ! EXACT_SIZE.test( prop ) && ! Object.values( perWidth || {} ).some( unitLength ) ) {
		return true;
	}
	const own = [ prop, ...reachedBy( prop ) ];
	return paintedProps( entry ).filter( ( q ) => EXACT_SIZE.test( q ) && ! own.includes( q ) ).every( ( q ) => Object.entries( perWidth || {} ).every( ( [ w, v ] ) => undefined === siblings?.[ q ]?.[ w ] || sameMeasured( q, siblings[ q ][ w ], v ) ) );
}

// One CSS time ("0.25s", "250ms", "1s") as a whole number of milliseconds, or null when it is not one non-negative time.
export function timeToMs( raw ) {
	const m = String( raw ?? '' ).trim().match( /^(\d*\.?\d+)(ms|s)$/i );
	if ( ! m ) {
		return null;
	}
	return Math.round( parseFloat( m[ 1 ] ) * ( 's' === m[ 2 ].toLowerCase() ? 1000 : 1 ) );
}

// One measured value in the setting's form. Returns { value } or { error }. layout: the draft element's display, flex-wrap
// and flex-direction at the tier's width, for an enum value spelt as another alignment keyword of the same edge.
// An opacity setting held as 0 to 100 rather than CSS's 0 to 1: the media atoms' opacity (block.json `_generated`), and any whose
// default is above 1.
export const percentOpacity = ( def ) => 'media-atoms' === def?._generated || Number( def?.default?.desktop ?? def?.default ) > 1;
const inPercent = ( v ) => ( '' !== v && Number.isFinite( Number( v ) ) ? Math.round( Number( v ) * 10000 ) / 100 : v );

function formatValue( { prop, raw, def, unit, fontPx, forms, prefer, snapshot, log, where, layout = {} } ) {
	if ( COLOUR_PROPS.includes( prop ) ) {
		const s = snapColour( raw, snapshot, { log, where, prefer } );
		if ( ! s ) {
			return { error: `colour ${ raw } not parsed` };
		}
		if ( 'slug' === s.form && forms && ! forms.includes( 'slug' ) ) {
			return { value: snapColour( raw, { palette: [] }, { log: [] } ).value };
		}
		return { value: s.value };
	}
	if ( 'aspect-ratio' === prop ) {
		return ratioSetting( raw, def );
	}
	if ( 'grid-template-columns' === prop ) {
		// A column-count setting holds the number of tracks, never the track string (a string cast to a count reads 1).
		return holdsCount( def, forms ) ? trackCount( raw ) : tracksSetting( raw );
	}
	if ( Array.isArray( def?.enum ) ) {
		const hit = def.enum.includes( raw ) ? raw : def.enum.find( ( v ) => '' !== v && sameAlignment( prop, v, raw, layout ) ) ?? sideWord( prop, def.enum, raw, layout );
		return undefined !== hit ? { value: hit } : { error: `${ raw } is not one of ${ def.enum.join( ', ' ) }` };
	}
	if ( 'font-weight' === prop ) {
		return { value: String( raw ) };
	}
	if ( 'font-family' === prop && snapshot ) {
		// A stack whose first family is a theme preset is written as that preset's slug, so it follows the client's theme.
		const slug = snapFontFamily( raw, snapshot, { log, where, prefer } );
		if ( slug ) {
			return { value: slug };
		}
	}
	if ( 'background-image' === prop && [].concat( def?.type || [] ).includes( 'object' ) ) {
		// An image setting holds { url }: a measured url(...) maps to it; a gradient or several layers cannot.
		const m = String( raw ).match( /^url\(["']?([^"')]+)["']?\)$/ );
		return m ? { value: { url: m[ 1 ] } } : { error: `${ raw } is not one image` };
	}
	if ( 'background-image' === prop && /url\(/i.test( String( raw ) ) ) {
		// Every other background-image setting holds a gradient, and the plugin's sgs_css_gradient_value() rejects any value carrying url(): a
		// picture is the media writer's (lib/fill-media.mjs), written to the block's Source, never as a gradient string.
		return { error: `${ raw } is a picture, not a gradient: the media writer takes it` };
	}
	if ( 'backdrop-filter' === prop ) {
		// A backdrop blur setting holds the radius (helpers-scrim.php paints blur(<length>)): one blur() is its length,
		// none is no blur; any other filter list is not one radius.
		const v = String( raw ?? '' ).trim();
		const m = v.match( /^blur\(\s*([^()\s]+)\s*\)$/ );
		if ( 'none' === v ) {
			return { value: '0px' };
		}
		return m ? formatValue( { prop: 'width', raw: m[ 1 ], def: { type: 'string' }, fontPx, log, where } ) : { error: `${ raw } is not one blur() radius` };
	}
	if ( TIME_PROPS.includes( prop ) ) {
		// A time setting holds whole milliseconds: seconds convert (0.25s is 250), never a decimal or a unit suffix. A list
		// repeating one time for every transitioned property ("0.25s, 0.25s") is that time.
		const times = [ ...new Set( String( raw ?? '' ).split( ',' ).map( ( v ) => timeToMs( v ) ) ) ];
		const ms = 1 === times.length ? times[ 0 ] : null;
		if ( null === ms ) {
			return { error: `${ raw } is not one non-negative time` };
		}
		return { value: [].concat( def?.type || [] ).includes( 'string' ) && ! [].concat( def?.type || [] ).includes( 'number' ) ? String( ms ) : ms };
	}
	// The gap setting's two-value form "<row> <column>" (includes/helpers-container.php::sgs_container_gap_value prints it as it stands):
	// each length is formatted as a lone gap is, and the pair is the setting's string.
	if ( 'gap' === prop && /^\S+\s+\S+$/.test( String( raw ?? '' ).trim() ) && [].concat( def?.type || [] ).includes( 'object' ) ) {
		const parts = String( raw ).trim().split( /\s+/ ).map( ( p ) => formatValue( { prop, raw: p, def, unit, fontPx, forms, prefer, snapshot, log, where, layout } ) );
		return parts.every( ( x ) => 'string' === typeof x.value ) ? { value: parts.map( ( x ) => x.value ).join( ' ' ) } : parts.find( ( x ) => x.error ) ?? { error: `${ raw } cannot be held` };
	}
	const shaped = sizeShape( { prop, raw, def } );
	if ( shaped ) {
		return shaped;
	}
	// A shift setting holds an {x,y} pair of lengths, not the computed matrix string (lib/resolve-declared.mjs::offsetShape).
	const offset = offsetShape( { prop, raw, def } );
	if ( offset ) {
		return offset;
	}
	const keyword = sizeKeyword( { prop, raw, def } ) ?? marginKeyword( { prop, raw, def } ) ?? sizePercent( { prop, raw, def, unit } );
	if ( keyword ) {
		return keyword;
	}
	const px = toPx( raw, fontPx );
	// A unitless number (an opacity, a z-index, a flex factor) is that number in a setting typed number.
	const bare = parseLength( raw );
	if ( bare && '' === bare.unit && [].concat( def?.type || [] ).includes( 'number' ) ) {
		return { value: bare.n };
	}
	if ( null === px ) {
		// Keywords (none, normal, a font stack) are written as measured when the setting takes a string.
		if ( [].concat( def?.type || [] ).includes( 'string' ) && 'line-height' !== prop ) {
			return { value: raw };
		}
		// Otherwise the keyword's own form where the setting has one (no added spacing is 0, no rotation is 0), else the row says why.
		const form = keywordForm( { prop, raw, def } );
		return form?.length ? formatValue( { prop, raw: form.length, def, unit, fontPx, forms, prefer, snapshot, log, where, layout } ) : form ?? { error: `${ raw } cannot be held` };
	}
	if ( undefined !== unit ) {
		const n = '' === unit || 'unitless' === unit ? ( 'line-height' === prop ? round( px / fontPx ) : null ) : pxTo( px, unit, fontPx );
		if ( null === n ) {
			return { error: `cannot convert ${ raw } to unit "${ unit }"` };
		}
		// A string setting beside its unit setting holds the number as text ("37").
		return { value: [].concat( def?.type || [] ).includes( 'string' ) && ! [].concat( def?.type || [] ).includes( 'number' ) ? String( n ) : n };
	}
	const types = [].concat( def?.type || [] );
	// A line height with no unit setting beside it is its share of the font size: such a setting takes a plain number and paints nothing for a length.
	if ( 'line-height' === prop && fontPx > 0 ) {
		return { value: types.includes( 'string' ) && ! types.includes( 'number' ) ? String( round( px / fontPx ) ) : round( px / fontPx ) };
	}
	// A setting typed number alone holds the px count ("0"), never "0px": the editor refuses a string in a number setting.
	return { value: types.includes( 'number' ) && ! types.includes( 'string' ) ? round( px ) : `${ round( px ) }px` };
}

// A CSS keyword value (`auto`, `x mandatory`, `column`): no length, number, colour, function or comma list.
const KEYWORD = /^[a-z]+(?:-[a-z]+)*(?: [a-z]+(?:-[a-z]+)*)*$/i;

// A per-device discovered setting: each tier takes the value whose recorded effect equals the draft at that tier's
// width (an unlisted value is the setting's empty state); a smaller tier is written only where it differs from the
// tier above. A value fits a width only where none of its other recorded keyword effects contradicts what the draft
// draws there (`contradicts( value, width )`): a swipe row's item snap alignment is no swipe row at a width where the
// draft's grid neither scrolls nor flows into columns. Returns { writes }, a gap when a tier fits two values, or null when
// no tier fits any.
function tierWrite( attr, d, perWidth, at, same, contradicts = () => false, slot = '', lp = undefined ) {
	const value = {};
	for ( const [ t, w ] of [ [ 'desktop', 1440 ], [ 'tablet', 768 ], [ 'mobile', 375 ] ] ) {
		if ( undefined === at( perWidth, w ) ) {
			continue;
		}
		const fit = readsAt( d, slot, lp ).filter( ( [ v, values ] ) => undefined !== values[ w ] && same( values[ w ], at( perWidth, w ) ) && ! contradicts( v, w ) ).map( ( [ v ] ) => v );
		if ( fit.length > 1 ) {
			return { gap: 'ambiguous', detail: `${ attr } values ${ fit.join( ', ' ) } all give the draft at ${ w }` };
		}
		const above = 'mobile' === t ? value.tablet ?? value.desktop : value.desktop;
		const v = fit[ 0 ] ?? '';
		if ( 'desktop' === t || v !== ( above ?? '' ) ) {
			value[ t ] = v;
		}
	}
	return Object.values( value ).some( ( v ) => '' !== v ) ? { writes: [ { attr, value, merge: 'deep' } ] } : null;
}

// The calibrated default paint of one element (calibration.elements, the site's default instance) for `prop` at each
// calibrated width: { width: value }, holding only the widths the paint records. The path's own element is read first; `same` compares
// two element paths where the record holds none under that path.
export function defaultPaint( calibration, slot, prop, same = ( a, b ) => a === b ) {
	const elements = calibration?.elements || {};
	const key = Object.hasOwn( elements, slot ?? '' ) ? slot ?? '' : Object.keys( elements ).find( ( k ) => same( k, slot ) );
	const out = {};
	for ( const w of [ 375, 768, 1440 ] ) {
		const v = undefined === key ? undefined : elements[ key ]?.[ w ]?.[ prop ];
		if ( undefined !== v ) {
			out[ w ] = v;
		}
	}
	return out;
}

// childAxis, columnTracks and the layout-contradiction judgement live in lib/discovered-layout.mjs (shared with the equivalence engine).
export { childAxis, columnTracks };

// Whether value `value` of choice setting `attr`, taken for one keyword it paints, draws a look the element's own read
// contradicts more often than it agrees with (calibration.discovered; lib/discovered-layout.mjs::outvoted): a border, ground or
// shadow the draft never draws.
export function paintsAnotherLook( { calibration, attr, value, slot, look } ) {
	let matched = 0;
	let against = 0;
	for ( const [ p, e ] of Object.entries( calibration?.discovered?.[ attr ] || {} ) ) {
		if ( e.state || ! ( e.slots || [] ).includes( slot ) ) {
			continue;
		}
		const paints = readAt( e, value, slot, String ) || {};
		const drawn = look?.[ p ] || {};
		const widths = [ 375, 768, 1440 ].filter( ( w ) => undefined !== paints[ w ] && undefined !== drawn[ w ] );
		if ( widths.length ) {
			widths.every( ( w ) => String( paints[ w ] ).replace( /\s+/g, '' ) === String( drawn[ w ] ).replace( /\s+/g, '' ) ) ? matched++ : against++;
		}
	}
	return outvoted( matched, against );
}

// A setting with no css_property that calibration showed paints `prop` on `slot` (calibration.discovered): the enum
// value whose paint equals the draft at every width the row states. Discovery records a width only where the value changed
// the paint (lib/calibrate.mjs::discoverEffects), so at an unrecorded width the value paints the element's default, which
// is compared instead (a width with neither does not fit), and at least one row width must be a recorded one. Ties go to the value whose measured effect
// matches more of the element's other draft properties (`siblings`: { prop: { width: value } }), compared at the row's own
// widths only (a sibling's value at a width the row does not cover says nothing about this write). Every property the
// setting's discovery records (for any of its values) takes part: a value recording no change to it leaves it at the
// element's default paint, so that value is compared with the default instead: a row-direction draft fits `flex` (no
// recorded flex-direction, so the default row) and not `stack` (recorded column). Evidence measured on the row's own
// element outranks evidence measured on another element of the block: the most matches on `slot` decide, and matches on
// other elements (an inner wrapper's flex-wrap or min-height) break only a tie that remains.
// Slots compare under the same `loose` rule every other path comparison uses, taking `anyIndex` from the input, so a
// setting discovered on a fixture's second repetition is found on a client's first. `state` must equal the state
// discovery recorded for the entry (an entry recording no state answers rest rows only): a resting measurement can
// never prove an open or hover value. `owned` ({ attr: value }) names the settings a content writer decided from the draft
// (an icon's source from its mark, lib/fill-icon.mjs): no other value of them is ever an answer, so a look the draft's own
// element paints (an SVG's display) is never held by turning the icon into a source that draws no SVG.
export function resolveDiscovered( { block = null, slot, prop, perWidth, siblings = {}, initials = {}, anyIndex = false, state = null, owned = null, vetoed = null, drawnAt = null, look = null }, calibration ) {
	// The element's whole read where a pass asks about one property (lib/fill-regap.mjs::reresolve): a value is judged on every
	// property it paints, so one that adds a border, ground or shadow the draft never draws is refused.
	const judged = look ? { ...look, ...siblings } : siblings;
	const lp = ( p ) => ( anyIndex ? LOOSE( p ) : String( p ?? '' ) );
	// The desktop tier is read at 1440 alone (FR-48-74): 1920 never stands in for it.
	const at = ( pw, w ) => pw[ w ];
	const same = ( a, b ) => String( a ).replace( /\s+/g, '' ) === String( b ).replace( /\s+/g, '' );
	// What the draft draws for `p2` at width w on the element at calibrated path `s`: the row's own element from `siblings`,
	// another element the node's draft was read at from `drawnAt( s, p2, w )` (undefined where the draft has no such element).
	const drawn = ( s, p2, w ) => ( lp( s ) === lp( slot ) ? siblings[ p2 ]?.[ w ] : drawnAt?.( s, p2, w ) );
	// Whether a per-device value's recorded keyword effects (a mode's signature: overflow-x auto, grid-auto-flow column; never a
	// length, a number, a colour or a list, which depend on the box and the content) contradict the draft at width w on an
	// element the draft was read at, the row's own property on its own element aside (lib/resolve.mjs::tierWrite).
	const contradictsOf = ( props ) => ( value, w ) => Object.entries( props ).some( ( [ p2, e ] ) => {
		return ( e.slots || [] ).some( ( s ) => {
			const mine = e?.state ? undefined : readAt( e, value, s, lp )?.[ w ];
			if ( undefined === mine || ! KEYWORD.test( String( mine ) ) ) {
				return false;
			}
			const got = p2 === prop && lp( s ) === lp( slot ) ? undefined : drawn( s, p2, w );
			return undefined !== got && null !== got && KEYWORD.test( String( got ) ) && ! same( got, mine );
		} );
	} );
	// base: the element's default paint of the property, what the value paints where it recorded nothing.
	const fits = ( values, pw, base = {} ) => {
		const ws = [ 375, 768, 1440 ].filter( ( w ) => undefined !== at( pw, w ) );
		return ws.length > 0 && ws.every( ( w ) => undefined !== ( values[ w ] ?? base[ w ] ) && same( values[ w ] ?? base[ w ], at( pw, w ) ) );
	};
	const baseOf = ( p ) => defaultPaint( calibration, slot, p, ( a, b ) => lp( a ) === lp( b ) );
	const rowWidths = [ 375, 768, 1440 ].filter( ( w ) => undefined !== at( perWidth, w ) );
	const atRow = ( pw ) => Object.fromEntries( rowWidths.filter( ( w ) => undefined !== pw[ w ] ).map( ( w ) => [ w, pw[ w ] ] ) );
	// A sibling property another setting of the block was measured painting at the draft's value on the row's element (its
	// enumReads: sgs/trust-bar's flexWrap nowrap on the root) is written by that setting whichever value this one takes, so
	// it is no evidence for or against a value.
	// A property a value of this setting records at exactly another setting's default on the same element (a flex layout's
	// `flex-wrap: wrap`, the wrap setting's block.json default) is that setting showing through, which it writes differently
	// when the draft asks: no evidence for or against any value (lib/resolve.mjs::shownThrough).
	const heldBySetting = ( attr, p2, pw ) => heldElsewhere( { calibration, slot, lp, attr, p2, pw, fits } ) || ( Object.keys( pw ).length > 0 && shownThrough( { block, slot, lp, same, calibration }, attr, p2 ) );
	// Whether a value reshapes the layout the draft draws at width w, through what it records on an element's display,
	// flex-direction or grid tracks (LAYOUT_EFFECTS), so its fit on the row is no answer (a client's mega panels, 2026-12-09: the panel style
	// `minimal` paints the band's flex-wrap nowrap and also turns its row into a column; `cards` paints it by making the band a
	// grid, where flex-wrap paints nothing). On each element of the node where the value records a mode and the draft was read:
	//   - it places the element's children on another axis than the draft (lib/resolve.mjs::childAxis), its unrecorded mode
	//     properties being the element's default paint and a mode another setting of the row's element paints at the draft's
	//     value being the draft's; or
	//   - on the row's own element, its display differs from the draft's and the row's property applies to no box of that
	//     display (lib/css-equivalence/inert.mjs::appliesIn): the value matches only with a value that paints nothing. A row on
	//     an axis property (display, flex-direction, grid columns) is judged by the axis alone: a check tile drawn as a flex row
	//     is answered by a value that lays it out as a two-column grid.
	// The draft's own read stands for the row's property, and its unstated initial values (`initials`) count as drawn on its
	// own element; an element whose display or axis property the draft does not state is not judged.
	const drawnHere = ( s, p2, w ) => ( lp( s ) === lp( slot ) ? ( p2 === prop ? perWidth[ w ] : siblings[ p2 ]?.[ w ] ?? initials[ p2 ]?.[ w ] ) : drawnAt?.( s, p2, w ) );
	const reshapes = ( attr, props, value, w ) => {
		const recorded = ( p2, s ) => ( ! props[ p2 ]?.state && ( props[ p2 ]?.slots || [] ).map( lp ).includes( lp( s ) ) ? readAt( props[ p2 ], value, s, lp )?.[ w ] : undefined );
		const slots = [ ...new Set( LAYOUT_EFFECTS.flatMap( ( p2 ) => ( props[ p2 ]?.slots || [] ).filter( ( s ) => undefined !== recorded( p2, s ) ) ) ) ];
		return slots.some( ( s ) => {
			const own = lp( s ) === lp( slot );
			const draft = ( p2 ) => drawnHere( s, p2, w );
			const mine = ( p2 ) => {
				const d = draft( p2 );
				if ( own && undefined !== d && null !== d && heldBySetting( attr, p2, { [ w ]: d } ) ) {
					return d;
				}
				return recorded( p2, s ) ?? defaultPaint( calibration, s, p2, ( a, b ) => lp( a ) === lp( b ) )[ w ];
			};
			return layoutContradicts( { prop, own, draft, mine } );
		} );
	};
	// What a value of another property of the setting read on the row's element, else (that property recorded on other elements only)
	// what it read anywhere: the row's draft is judged against the element's other properties either way.
	const readOf = ( e, value ) => readAt( e, value, slot, lp ) ?? readAny( e, value ) ?? {};
	const options = [];
	for ( const [ attr, props ] of Object.entries( calibration?.discovered || {} ) ) {
		const d = props[ prop ];
		if ( ! d || ! ( d.slots || [] ).map( lp ).includes( lp( slot ) ) || ( d.state ?? null ) !== ( state || null ) ) {
			continue;
		}
		if ( 'tier_object' === d.tier ) {
			const w = owned && attr in owned ? null : tierWrite( attr, d, perWidth, at, same, state ? undefined : contradictsOf( props ), slot, lp );
			if ( w ) {
				return w;
			}
			continue;
		}
		if ( valueBlind( d ) ) {
			continue;
		}
		for ( const value of valueNames( d ) ) {
			const values = readAt( d, value, slot, lp ) || {};
			if ( owned && attr in owned && String( owned[ attr ] ) !== value ) {
				continue;
			}
			// A value that hides a part the draft draws never answers a layout row (lib/fill-presence.mjs::hidingValues).
			if ( vetoed?.[ attr ]?.includes( value ) ) {
				continue;
			}
			// A colour, ground, border, shadow or size row is never answered by a value that also switches a layout mode on (an option
			// picker's `tile` style draws a cocoa border and a 44px minimum height and also turns its options into a one-column grid).
			if ( ! mayAnswer( props, value, prop ) ) {
				continue;
			}
			if ( rowWidths.some( ( w ) => undefined !== values[ w ] ) && fits( values, perWidth, baseOf( prop ) ) && ! rowWidths.some( ( w ) => reshapes( attr, props, value, w ) ) ) {
				const matched = Object.entries( judged ).filter( ( [ p2, pw ] ) => p2 !== prop && props[ p2 ] && ! heldBySetting( attr, p2, atRow( pw ) ) && fits( readOf( props[ p2 ], value ), atRow( pw ), baseOf( p2 ) ) ).map( ( [ p2 ] ) => p2 );
				const own = matched.filter( ( p2 ) => ( props[ p2 ].slots || [] ).map( lp ).includes( lp( slot ) ) ).length;
				// The draft's other properties the value itself records and paints differently at a width the draft states (a value says
				// nothing about a property it records nothing for): a value the draft contradicts more often than it agrees with is not the
				// draft's look (lib/discovered-layout.mjs::outvoted).
				const against = Object.entries( judged ).filter( ( [ p2, pw ] ) => p2 !== prop && props[ p2 ] && ! props[ p2 ].state && ! matched.includes( p2 ) && ! heldBySetting( attr, p2, atRow( pw ) )
					&& Object.keys( atRow( pw ) ).some( ( w ) => undefined !== readOf( props[ p2 ], value )[ w ] && ! same( readOf( props[ p2 ], value )[ w ], atRow( pw )[ w ] ) ) ).length;
				if ( outvoted( matched.length, against ) ) {
					continue;
				}
				const score = [ own, matched.length - own ];
				options.push( { attr, value, score } );
			}
		}
	}
	if ( ! options.length ) {
		return null;
	}
	const bestOwn = Math.max( ...options.map( ( o ) => o.score[ 0 ] ) );
	const best = Math.max( ...options.filter( ( o ) => o.score[ 0 ] === bestOwn ).map( ( o ) => o.score[ 1 ] ) );
	let top = options.filter( ( o ) => o.score[ 0 ] === bestOwn && o.score[ 1 ] === best );
	if ( top.length > 1 ) {
		top = initialTie( top, { slot, lp, rowWidths, siblings, initials, block, baseOf, same, calibration } );
	}
	if ( top.length > 1 ) {
		return { gap: 'ambiguous', detail: `${ top.map( ( o ) => `${ o.attr }=${ o.value || '(none)' }` ).join( ', ' ) } all give ${ prop } on "${ slot }"` };
	}
	return { writes: [ { attr: top[ 0 ].attr, value: top[ 0 ].value, merge: 'replace' } ] };
}

// Whether a value of discovered setting `attr` records `p2` on the row's element at exactly what another setting placed on that
// element paints by default (its block.json default; a per-device default's desktop tier): that is the other setting showing
// through, which it can write differently, so `p2` says nothing about `attr` (a flex layout's `flex-wrap: wrap` is the wrap
// setting's default). Values are compared as written: a setting whose values are not CSS keywords never matches.
export function shownThrough( { block, slot, lp, same, calibration }, attr, p2 ) {
	const schema = block ? blockSchema( block ) || {} : {};
	const defaultOf = ( name ) => {
		const d = schema[ name ]?.default;
		return d && 'object' === typeof d ? d.desktop : d;
	};
	const others = Object.entries( calibration?.settings || {} ).filter( ( [ other, s ] ) => other !== attr && paintedProps( s ).includes( p2 )
		&& ( s.slots || [ s.slot ] ).map( lp ).includes( lp( slot ) ) && 'string' === typeof defaultOf( other ) && '' !== defaultOf( other ) );
	const entry = calibration?.discovered?.[ attr ]?.[ p2 ];
	if ( ! others.length || ! ( entry?.slots || [] ).map( lp ).includes( lp( slot ) ) ) {
		return false;
	}
	return readsAt( entry, slot, lp ).some( ( [ , rec ] ) => Object.keys( rec ).length > 0 && others.some( ( [ other ] ) => Object.values( rec ).every( ( v ) => same( v, defaultOf( other ) ) ) ) );
}

// The last tie rule of resolveDiscovered: the draft's whole read of the row's element decides, the values it holds at their
// initial value with nothing declaring them (`initials`, which Fill otherwise leaves to the block's own layout) included, since
// an explicit initial value that tells two settings' values apart is evidence (a flex row's `flex-direction: row` against a
// stack's recorded column). A property another setting shows through on (shownThrough) is no evidence. The values matching the
// draft on the most remaining properties stay tied; all of `top` when none tells them apart.
function initialTie( top, { slot, lp, rowWidths, siblings, initials, block, baseOf, same, calibration } ) {
	const read = { ...initials, ...siblings };
	const onSlot = ( e ) => ( e?.slots || [] ).map( lp ).includes( lp( slot ) );
	const props = [ ...new Set( top.flatMap( ( o ) => Object.keys( calibration.discovered[ o.attr ] || {} ).filter( ( p2 ) => onSlot( calibration.discovered[ o.attr ][ p2 ] ) && read[ p2 ] ) ) ) ];
	const evidence = props.filter( ( p2 ) => ! top.some( ( o ) => shownThrough( { block, slot, lp, same, calibration }, o.attr, p2 ) ) );
	const fitsAt = ( o, p2 ) => {
		const rec = readAt( calibration.discovered[ o.attr ]?.[ p2 ], o.value, slot, lp ) || {};
		const base = baseOf( p2 );
		const ws = rowWidths.filter( ( w ) => undefined !== read[ p2 ][ w ] );
		return ws.every( ( w ) => undefined !== ( rec[ w ] ?? base[ w ] ) && same( rec[ w ] ?? base[ w ], read[ p2 ][ w ] ) );
	};
	const scored = top.map( ( o ) => ( { o, n: evidence.filter( ( p2 ) => fitsAt( o, p2 ) ).length } ) );
	const most = Math.max( ...scored.map( ( s ) => s.n ) );
	return scored.filter( ( s ) => s.n === most ).map( ( s ) => s.o );
}

// What a discovered setting's value changes on an element (calibration.discovered): { prop: { width: value } } for every
// property calibration recorded for `value` on `slot`, so a write of it can be checked on each (lib/fill-confirm.mjs).
export function discoveredEffects( calibration, attr, value, slot, anyIndex = false ) {
	const lp = ( p ) => ( anyIndex ? LOOSE( p ) : String( p ?? '' ) );
	return Object.fromEntries( Object.entries( calibration?.discovered?.[ attr ] || {} ).filter( ( [ , e ] ) => ! e.state && hasValue( e, value ) && ( e.slots || [] ).map( lp ).includes( lp( slot ) ) ).map( ( [ p, e ] ) => [ p, readAt( e, value, slot, lp ) ?? {} ] ) );
}

// FR-47-1. input: { block, slot, prop, state, perWidth: { width: value }, fontPx: { width: px }, current: node attrs,
// siblings: the element's other draft properties, for settings found by calibration }.
// ctx: { db, calibration: { settings: { attr: { slot, forms } } } | null, snapshot, log }.
// Returns { writes: [{ attr, value, merge: 'deep'|'replace' }] } or { gap, detail }.
// A border-radius box stores corners, never sides (helpers-box.php::sgs_border_radius_tiers reads topLeft, topRight,
// bottomLeft, bottomRight and ignores any other key), per device when the attribute's default is a tier object.
export const CORNERS = [ 'topLeft', 'topRight', 'bottomRight', 'bottomLeft' ];

// A per-device size held as { width, height } in each tier (block.json describes it "{desktop:{width,height},…}";
// icon/render.php reads `shapeSize[tier]['width']` and ignores a plain length). True for such a setting's schema entry.
export const isSizeBox = ( def ) => /\{desktop:\{width,\s*height\}/.test( def?.description ?? '' );

// The computed border-radius shorthand ("8px", "8px 4px", …) as corners, or null for an elliptical radius.
export function radiusCorners( raw ) {
	const v = String( raw ).trim().split( /\s+/ );
	if ( ! v.length || v.length > 4 || v.some( ( x ) => '/' === x || ! parseLength( x ) ) ) {
		return null;
	}
	const [ a, b = a, c = a, d = b ] = v;
	return Object.fromEntries( CORNERS.map( ( k, i ) => [ k, [ a, b, c, d ][ i ] ] ) );
}

// Whether a setting holds a box of sides: its block_attributes row says so, or the setting record painted a side-keyed value with
// it in the row's own shape, flat or per device (`sides`, lib/setting-record.mjs::sidesOf).
export const isBoxRow = ( row, entry ) => !! row.box_family || 'box_only' === row.tier_shape || !! entry?.sides?.includes( 'tier_object' === row.tier_shape ? 'device' : 'flat' );

// Whether a radius setting holds its four corners: its row says so (a box family, a one-box label, a media-atoms radius), or the setting
// record painted four corners with it in the row's own shape. `several` is whether the draft's corners differ: a setting the record also
// painted with one length per device keeps that length while one length says it all.
export const holdsCorners = ( row, entry, def, several ) => !! row.box_family || 'box_only' === row.tier_shape || MEDIA_ATOM_RADIUS( def ) ||
	( !! entry?.corners?.includes( 'tier_object' === row.tier_shape ? 'device' : 'flat' ) && ( several || ! entry.corners.includes( 'text' ) ) );

// A per-device setting whose device value is a border object `{ width, style, colour }` (one setting paints the border's width,
// style and colour: the framework row lists the three border properties of one edge set, or a border shorthand, and holds no
// box family): each of the draft's border properties is one member of every device's object, never the device's whole value.
// The row says so by itself, so no block or setting is named.
const BORDER_PROPERTY = /^border(?:-(?:top|right|bottom|left))?(?:-(width|style|color))?$/;
const MEMBER_OF = { width: 'width', style: 'style', color: 'colour' };
export function isBorderObject( row ) {
	if ( 'tier_object' !== row?.tier_shape || row.box_family ) {
		return false;
	}
	const listed = listedProperties( row.css_property );
	const parts = listed.map( ( p ) => BORDER_PROPERTY.exec( p ) );
	return listed.length > 0 && parts.every( Boolean ) && ( parts.some( ( m ) => ! m[ 1 ] ) || new Set( parts.map( ( m ) => m[ 1 ] ) ).size > 1 );
}

// The member of a border object a draft property is (`border-bottom-style` is `style`), or null where the setting holds no border
// object or the property is none of its members.
export const borderMember = ( row, prop ) => ( isBorderObject( row ) ? MEMBER_OF[ BORDER_PROPERTY.exec( prop )?.[ 1 ] ] ?? null : null );

// A longhand that reached its setting through the shorthand family (a corner reaching `border-radius`, a side reaching a
// single-colour `border-color`, an `overflow-x` reaching `overflow`) is one part of the shape the setting holds, so its value
// is folded with the element's other parts (`siblings`: { longhand: { width: value } }, a part the draft did not state coming
// from the shorthand's own reading). A shape setting (border-radius with corners) takes the folded shorthand per tier; a
// setting that holds one value takes it only when every stated part is equal and is otherwise raised, never written wrong.
// A part that reached an edge box (padding, margin, border width) writes its own side and is left alone.
// Returns { tiers } or { gap: 'shape', detail }.
function foldFamily( { prop, perWidth, siblings = {}, row, entry, def, attr, tiers, layout = null } ) {
	const sides4 = familyOf( prop );
	// A setting of one axis (`padding-block`) holds one value for the two sides it paints.
	const axis = axisOf( prop );
	const ofAxis = axis && listedProperties( row.css_property ).includes( axis );
	const own = physicalOf( prop );
	// A layout that keeps one axis of the part at 0 leaves the setting the other (lib/block-sheet.mjs::paintedAxis): those two
	// sides are the shape, where the draft's held sides are 0 too.
	const spent = 'side' === sides4?.kind && layout ? paintedAxis( { ...layout, property: sides4.short, attr } ) : null;
	const bare = spent && spent.held.every( ( m ) => Object.keys( perWidth ).every( ( w ) => /^0(px)?$/.test( String( ( m === own ? perWidth[ w ] : siblings[ m ]?.[ w ] ) ?? '0px' ).trim() ) ) );
	if ( bare && spent.held.includes( own ) ) {
		return { gap: 'no-setting', detail: `${ attr } paints ${ spent.sides.join( ' and ' ) } in this layout; the block keeps ${ own } at 0` };
	}
	const fam = ofAxis ? { ...sides4, members: expand( axis ) } : ( bare ? { ...sides4, members: spent.sides } : sides4 );
	const exact = listedProperties( row.css_property ).some( ( stored ) => storedKeys( stored ).some( ( k ) => k === prop || k === own ) );
	const isBox = isBoxRow( row, entry );
	// The row and column gap pair is judged by Fill's spacing ownership (the parent's gap follows the rendered gaps between
	// children, lib/fill-resolve-element.mjs), whose per-tier value is the prop's own, so it is not folded from the raw reads.
	const owned = 'axis' === fam?.kind && /^(row|column)$/.test( fam.part );
	if ( ! fam || 'mixed' === fam.kind || exact || owned || ( isBox && 'corner' !== fam.kind ) ) {
		return { tiers };
	}
	const corner = 'corner' === fam.kind;
	const out = { ...tiers };
	for ( const [ w, value ] of Object.entries( perWidth ) ) {
		const tier = TIER_OF[ w ];
		if ( ! tier ) {
			continue;
		}
		const whole = siblings[ fam.short ]?.[ w ] ? unfoldValue( fam.short, siblings[ fam.short ][ w ] ) : null;
		const parts = Object.fromEntries( fam.members.map( ( m ) => [ m, m === own ? value : siblings[ m ]?.[ w ] ?? whole?.[ m ] ] ) );
		// The draft's border width beside each style side at this width (a side with no stated width is judged by its style).
		const widths = 'border-style' === fam.short ? Object.fromEntries( fam.members.map( ( m ) => [ m, parseFloat( siblings[ m.replace( /-style$/, '-width' ) ]?.[ w ] ) ] ) ) : {};
		const fold = ofAxis || bare ? { equal: 1 === new Set( fam.members.map( ( m ) => String( parts[ m ] ?? '' ).trim() ) ).size } : foldParts( fam.short, parts );
		if ( corner && ( isBox || holdsCorners( row, entry, def, ! fold.equal ) ) ) {
			if ( fold.missing.length || Object.values( parts ).some( ( v ) => /\s/.test( String( v ).trim() ) ) ) {
				return { gap: 'shape', detail: fold.missing.length ? `${ attr } needs all ${ fam.members.length } corners and the draft states ${ fam.members.length - fold.missing.length } at ${ w }` : `${ attr } cannot hold an elliptical corner (${ Object.values( parts ).join( ', ' ) } at ${ w })` };
			}
			out[ tier ] = fold.css;
		} else if ( ! fold.equal && drawnStyle( fam.short, parts, widths ) ) {
			// A side whose border style is none or hidden, or whose width is 0, draws no border (the block's per-side width
			// keeps it bare), so one style for every side draws the draft when the drawn sides agree.
			out[ tier ] = drawnStyle( fam.short, parts, widths );
		} else if ( ! fold.equal ) {
			return { gap: 'shape', detail: `${ attr } holds one value for every ${ 'corner' === fam.kind ? 'corner' : ( 'side' === fam.kind ? 'side' : fam.short ) }; draft has ${ fam.members.map( ( m ) => `${ m } ${ parts[ m ] ?? '(unstated)' }` ).join( ', ' ) } at ${ w }` };
		}
	}
	return { tiers: out };
}

// The one border style the drawn sides share, when at least one side draws and the drawn sides agree; null otherwise, and
// for any family but border-style. A side draws when its style is neither none nor hidden and its width, where `widths`
// ({ member: px }) states one, is above 0 (`border: 0 solid` beside a 2px dashed bottom draws the bottom only). An unstated
// side is a style of its own, so it never agrees.
export function drawnStyle( short, parts, widths = {} ) {
	if ( 'border-style' !== short ) {
		return null;
	}
	const draws = ( [ m, v ] ) => ! /^(none|hidden)$/.test( String( v ).trim() ) && 0 !== widths[ m ];
	const drawn = [ ...new Set( Object.entries( parts ).filter( draws ).map( ( [ , v ] ) => String( v ).trim() ) ) ];
	return 1 === drawn.length ? drawn[ 0 ] : null;
}

// A radius setting the media atoms generate (block.json `_generated: "media-atoms"`) holds corners per device: the atom's emitter
// (includes/media/atoms/shape.php::sgs_media_atom_shape_emit) prints a corner only for a key of the device's value, so a plain
// length per device prints no rule. Its block.json entry has no default to say so.
export const MEDIA_ATOM_RADIUS = ( def ) => 'media-atoms' === def?._generated;

// A radius setting holds corners per device when its block.json default names a tier or the framework DB records it as a tier
// object (`block_attributes.tier_shape`: the timeline's cardBorderRadius, whose default is an empty object), and every
// media-atoms radius does. Any other box radius holds one set of corners for every width.
function radiusWrite( attr, tiers, def, row ) {
	const perTier = Object.fromEntries( Object.entries( tiers ).map( ( [ t, raw ] ) => [ t, radiusCorners( raw ) ] ) );
	const bad = Object.entries( perTier ).find( ( [ , c ] ) => ! c );
	if ( bad ) {
		return { gap: 'shape', detail: `${ attr } cannot hold the radius ${ tiers[ bad[ 0 ] ] }` };
	}
	if ( ( def?.default && 'object' === typeof def.default && 'desktop' in def.default ) || MEDIA_ATOM_RADIUS( def ) || 'tier_object' === row?.tier_shape ) {
		return { writes: [ { attr, value: perTier, merge: 'deep' } ] };
	}
	const vals = [ ...new Set( Object.values( perTier ).map( ( c ) => JSON.stringify( c ) ) ) ];
	if ( vals.length > 1 ) {
		return { gap: 'shape', detail: `${ attr } holds one radius for every width; draft has ${ vals.join( ', ' ) }` };
	}
	return { writes: [ { attr, value: JSON.parse( vals[ 0 ] ), merge: 'replace' } ] };
}

// No setting holds the property by name: the equivalence engine (lib/css-equivalence, FR-48-86) is consulted first. A legacy
// alias or vendor spelling is resolved again under its standard name; a setting whose measured effect equals the draft is
// written; a row the engine holds (the block's default paint, or a value that paints nothing) stays a no-setting gap
// carrying `code` 'held:<reason>' and the engine's verdict; anything else is the gap with every layer tried named.
function noSetting( input, ctx, detail ) {
	const canon = canonicalName( input.prop );
	if ( canon !== input.prop && ! input.respelt ) {
		return resolve( { ...input, prop: canon, respelt: true }, ctx );
	}
	const eq = consult( input, ctx );
	if ( 'write' === eq.verdict ) {
		// A choice the draft's value predicts is taken with its whole look: one that draws what the element does not is refused.
		const other = eq.writes.find( ( w ) => 'string' === typeof w.value && paintsAnotherLook( { calibration: ctx.calibration, attr: w.attr, value: w.value, slot: input.slot, look: input.look ?? input.siblings } ) );
		return other ? { gap: 'no-setting', detail: `${ detail }; ${ other.attr }=${ other.value } paints it with a look the draft's element does not draw` } : { writes: eq.writes, equivalence: eq };
	}
	return { gap: 'no-setting', detail: `${ detail }; ${ 'held' === eq.verdict ? `held (${ eq.reason }): ${ eq.detail }` : eq.detail }`, equivalence: eq, ...( 'held' === eq.verdict ? { code: `held:${ eq.reason }` } : {} ) };
}

const slotLookups = new WeakMap();
// The DB slot a setting is tied to (`block_attributes.canonical_slot`: the named part of the block it paints), or null.
// A database without the column (a test fixture), or no database at all, ties nothing to a part. The lookup statement is
// prepared once per database.
export function canonicalSlotOf( db, block, attr ) {
	if ( ! db ) {
		return null;
	}
	if ( ! slotLookups.has( db ) ) {
		const has = db.prepare( 'PRAGMA table_info(block_attributes)' ).all().some( ( c ) => 'canonical_slot' === c.name );
		slotLookups.set( db, has ? db.prepare( 'SELECT canonical_slot FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ) : null );
	}
	return slotLookups.get( db )?.get( block, attr )?.canonical_slot ?? null;
}

// A tie between settings that paint one slot breaks on the DB slot (`canonical_slot`, `css_element`): a setting the DB ties
// to a named part of the block (a canonical_slot and no css_element: `bgSvgMinHeight`, `background-svg`) sizes that part, so
// it never competes for the element's own paint with the one setting the DB ties to an element (`minHeight`, css_element
// `wrapper`). Only a tie of exactly that shape breaks; any other tie stays ambiguous.
export function ownElementSetting( db, block, tied ) {
	if ( tied.length < 2 ) {
		return tied;
	}
	const parts = tied.filter( ( r ) => ! r.css_element && null !== canonicalSlotOf( db, block, r.attr_name ) );
	const rest = tied.filter( ( r ) => ! parts.includes( r ) );
	return 1 === rest.length && rest[ 0 ].css_element ? rest : tied;
}

// A setting the framework stores as a gradient BORDER control (`border-color-gradient`, `border-top-color-gradient`): its layer
// paints the border box only, so it never gives a draft's `background-image`, whatever calibration measured it painting.
export const borderGradientOnly = ( row ) => {
	const listed = String( row.css_property ?? '' ).split( ',' ).map( ( p ) => p.trim() ).filter( Boolean );
	return listed.length > 0 && listed.every( ( p ) => /^border(-[a-z]+)*-color-gradient$/.test( p ) );
};

// A setting a content writer decided from the draft (`input.owned`, lib/fill-prop.mjs::OWNED: the media writer's Ratio, Height and
// Min height, an icon's source, a skeleton rule's `decided` values) is never changed by a styling answer, on the main path as on the
// discovered one (resolveDiscovered): an answer that would leave an owned setting holding anything but its decided value is a
// no-setting gap with the code `owned` for the draft's value (it goes where no setting holds it), never a write over the decision.
// A setting block.json declares as standing in for another (`standsInFor`: a value saved before the other existed, which the
// render reads only while the other is empty) is no candidate while the other one is.
export function withoutStandIns( tied, schema ) {
	const names = new Set( tied.map( ( r ) => r.attr_name ) );
	return tied.filter( ( r ) => ! names.has( schema?.[ r.attr_name ]?.standsInFor ) );
}

export function resolve( input, ctx ) {
	const r = resolveUnowned( input, ctx );
	const clash = input.owned && r?.writes?.length ? ownedClash( input.owned, r.writes ) : null;
	return clash ? { gap: 'no-setting', code: 'owned', detail: `${ clash.attr } holds ${ JSON.stringify( input.owned[ clash.attr ] ) }, which a content writer decided from the draft; the draft's ${ input.prop } is not written over it` } : r;
}

// Two setting values are the same when they hold the same tiers, sides and values: key order aside, and a scalar compared as
// text, the form a discovered answer carries its value in (resolveDiscovered writes 'true' for true).
const sameSetting = ( a, b ) => {
	const obj = ( v ) => v && 'object' === typeof v;
	if ( ! obj( a ) || ! obj( b ) ) {
		return ! obj( a ) && ! obj( b ) && String( a ) === String( b );
	}
	if ( Array.isArray( a ) !== Array.isArray( b ) || Object.keys( a ).length !== Object.keys( b ).length ) {
		return false;
	}
	return Object.keys( a ).every( ( k ) => Object.hasOwn( b, k ) && sameSetting( a[ k ], b[ k ] ) );
};

// The first write that leaves an owned setting holding anything but its decided value, judged by what lib/tree.mjs::setAttr
// would leave (a 'deep' write merges at every level), or null.
export function ownedClash( owned, writes ) {
	const after = ( w ) => ( 'deep' === w.merge && w.value && 'object' === typeof w.value && ! Array.isArray( w.value ) ? deepMerge( owned[ w.attr ], w.value ) : w.value );
	return writes.find( ( w ) => Object.hasOwn( owned, w.attr ) && ! sameSetting( after( w ), owned[ w.attr ] ) ) ?? null;
}

// The shape lib/resolve-declared.mjs::offsetShape reads a shift for.
const XY_SHAPE = { type: 'object', description: '{x,y}' };

// A shift kept as two length settings (`<name>OffsetX`, printing `translate`, and `<name>OffsetY`, printing `translate-y`)
// holds a draft transform that only shifts: both are written from it, where calibration ties both to the slot in the asked
// state. Each holds one value, so the widths must agree. { writes } or null.
function offsetPair( { input, ctx, loose, slot, state } ) {
	const { block, prop, perWidth } = input;
	if ( 'transform' !== prop || ! ctx.calibration ) {
		return null;
	}
	const shifts = Object.values( perWidth ).map( ( raw ) => offsetShape( { prop, raw, def: XY_SHAPE } ) );
	const each = shifts.map( ( s ) => ( s.value ? `${ s.value.x ?? '0px' } ${ s.value.y ?? '0px' }` : null ) );
	if ( ! each.length || each.includes( null ) || new Set( each ).size > 1 ) {
		return null;
	}
	const tied = ( r ) => {
		const c = ctx.calibration.settings?.[ r.attr_name ];
		return !! c && sameState( ctx.db, c.state, state ) && variantHeld( c, input.variants ) && ( c.slots || [ c.slot ] ).some( ( p ) => loose( p ) === slot );
	};
	const ys = candidates( ctx.db, block, 'translate-y', state ).filter( tied ).map( ( r ) => r.attr_name );
	const xs = candidates( ctx.db, block, 'translate', state ).filter( tied ).map( ( r ) => r.attr_name ).filter( ( a ) => /OffsetX$/.test( a ) && ys.includes( a.replace( /X$/, 'Y' ) ) );
	if ( 1 !== xs.length ) {
		return null;
	}
	const [ x, y ] = each[ 0 ].split( ' ' );
	return { writes: [ { attr: xs[ 0 ], value: x, merge: 'replace' }, { attr: xs[ 0 ].replace( /X$/, 'Y' ), value: y, merge: 'replace' } ] };
}

function resolveUnowned( input, ctx ) {
	const { block, prop, state = null, perWidth, fontPx = {}, current = {} } = input;
	// anyIndex (a setting of an enclosing block): calibration's fixture repeats the child at other positions, so paths
	// compare without their :nth-of-type steps.
	const loose = ( p ) => ( input.anyIndex ? String( p ).replace( /:nth-of-type\(\d+\)/g, '' ) : p );
	const slot = loose( input.slot );
	// An enclosing block's setting also matches on the element's tag where both sides know it (calibration's _tag).
	const tagAt = ( p ) => Object.values( ctx.calibration?.elements?.[ p ] || {} ).find( ( v ) => v?._tag )?._tag;
	const sameKind = ( p ) => ! input.anyIndex || ! input.tag || ! tagAt( p ) || tagAt( p ) === input.tag;
	const { short, side } = splitProperty( prop );
	// A part that stands for a state (`input.paintState`) keeps its settings at rest or under that state's name.
	const asked = input.paintState && ! state ? [ state, input.paintState ] : [ state ];
	let rows = [ ...asked.flatMap( ( s ) => [ ...candidates( ctx.db, block, short, s ), ...( short !== prop ? candidates( ctx.db, block, prop, s ) : [] ) ] ), ...modifierCandidates( ctx.db, ctx.calibration, block, short, state ) ]
		.filter( ( r, i, all ) => all.findIndex( ( x ) => x.attr_name === r.attr_name ) === i )
		.filter( ( r ) => ! ( 'background-image' === short && borderGradientOnly( r ) ) );
	// A host block record's track minimum and track count are told apart by the form the draft declares (lib/resolve-track-min.mjs).
	if ( 'grid-template-columns' === short && ! state ) {
		const tie = trackMinTie( { rows, calibration: ctx.calibration, declaredForm: input.declaredForm } );
		if ( tie.write ) {
			return { writes: [ tie.write ] };
		}
		rows = tie.rows;
	}
	if ( ! rows.length ) {
		return offsetPair( { input, ctx, loose, slot, state } ) || resolveDiscovered( { ...input, state }, ctx.calibration ) || noSetting( { ...input, state }, ctx, 'display' === prop && ! state ? `no layout setting holds display:${ [ ...new Set( Object.values( perWidth ) ) ].join( ', ' ) } on ${ block } "${ slot }"` : `${ block } has no setting for ${ prop }${ state ? ' (' + state + ')' : '' }` );
	}
	if ( ! ctx.calibration ) {
		return { gap: 'uncalibrated', detail: `${ block } has no calibration file` };
	}
	// A yes/no setting has one state besides its default, and calibration measured it: on its measured element the
	// marker changed `prop` only at reachedAt, so at every other width that element keeps its default paint whatever
	// the setting holds. Where the draft differs from the default paint at such a width, the setting cannot give the
	// draft and is no candidate (a hide-on-desktop toggle cannot give display:flex at 375). Rest rows only: the default
	// paint is the resting instance. Without a reachedAt or a default paint at a width, nothing is proven and it stays.
	const schemaOf = blockSchema( block ) || {};
	const canGive = ( r, c ) => {
		const type = [].concat( r.attr_type ?? schemaOf[ r.attr_name ]?.type ?? [] );
		if ( state || ! type.includes( 'boolean' ) || 1 !== type.length || r.tier_shape || ! Array.isArray( c.reachedAt ) || loose( c.slot ?? '' ) !== slot ) {
			return true;
		}
		const paint = defaultPaint( ctx.calibration, input.slot, prop, ( a, b ) => loose( a ) === loose( b ) );
		return [ 375, 768, 1440 ].every( ( w ) => undefined === perWidth[ w ] || c.reachedAt.includes( w ) || undefined === paint[ w ] || sameMeasured( prop, paint[ w ], perWidth[ w ] ) );
	};
	// A yes/no setting tied to display is a visibility toggle: it paints the hidden state, so it is a candidate only for a
	// draft that hides the element at some width; a draft of flex, grid or block at every width is no hide.
	const holdsDisplay = ( r ) => {
		const type = [].concat( r.attr_type ?? schemaOf[ r.attr_name ]?.type ?? [] );
		return 'display' !== prop || ! ( 1 === type.length && 'boolean' === type[ 0 ] ) || Object.values( perWidth ).some( ( v ) => 'none' === v );
	};
	// A node drawn in another mode at some widths (calibration.modeAt, lib/fill-device-mode.mjs): a setting calibration measured
	// only in variants not in force at a width paints nothing there, so it is a candidate only where the draft's value at every
	// such width is what the mode in force already paints (its default paint at that width).
	const inForce = ( c ) => {
		const modeAt = ctx.calibration.modeAt;
		if ( ! modeAt ) {
			return true;
		}
		const off = [ 375, 768, 1440 ].filter( ( w ) => undefined !== perWidth[ w ] && ! inForceAt( modeAt, c, w ) );
		if ( ! off.length ) {
			return true;
		}
		const paint = defaultPaint( ctx.calibration, input.slot, prop, ( a, b ) => loose( a ) === loose( b ) );
		return off.every( ( w ) => undefined !== paint[ w ] && sameMeasured( prop, paint[ w ], perWidth[ w ] ) );
	};
	// A shift setting may print the `translate` property while the draft moves the element with `transform`: the two draw the same
	// where the draft's transform only shifts (lib/resolve-declared.mjs::offsetShape reads it as the setting's {x,y} pair).
	const isShift = ( r ) => 'transform' === prop && Object.values( perWidth ).every( ( raw ) => offsetShape( { prop, raw, def: schemaOf[ r.attr_name ] } )?.value );
	// A setting painting the slot itself wins; otherwise one whose inherited value calibration saw reach the slot. A setting
	// its record places in a state (a tile's selected ground, painted while it is checked) is no candidate for another state,
	// even where its block_attributes row names none. `input.paintState` names that state where the caller reads a part
	// that stands for it at rest (form-field-tiles' tile-selected: the tile while checked).
	// A button preset choice (role `button-preset`) lists every property its presets paint, but it holds a preset's name:
	// lib/fill-preset.mjs picks the preset, and no property's value is ever written into it, alone or in a tie.
	// A record that places the setting in no state takes the state its row names, where the caller reads the part standing for it.
	const stateHeld = ( c, r ) => sameState( ctx.db, c.state, input.paintState ?? state ) || ( ! state && ! c.state && !! input.paintState && !! r.css_state && sameState( ctx.db, r.css_state, input.paintState ) );
	const tiedBy = ( paths, layer = false ) => rows.filter( ( r ) => {
		if ( 'button-preset' === r.role ) {
			return false;
		}
		const c = ctx.calibration.settings?.[ r.attr_name ];
		return c && variantHeld( c, input.variants ) && paths( c ).some( ( p ) => ( loose( p ) === slot || ( layer && coversSlot( c, p, slot, short ) ) ) && sameKind( p ) ) && ( ! c.property || paintedProps( c ).some( ( q ) => q === short || reachedBy( prop ).includes( q ) || ( 'translate' === q && isShift( r ) ) ) ) && otherSizeAgrees( c, prop, perWidth, input.siblings ) && stateHeld( c, r ) && canGive( r, c ) && holdsDisplay( r ) && inForce( c );
	} );
	const painting = ( c ) => c.slots || [ c.slot ];
	// A setting on the element itself, else one on a cover layer over it (lib/resolve-layer.mjs), else one whose inherited value reaches it.
	const direct = tiedBy( painting );
	const covered = direct.length ? direct : tiedBy( painting, true );
	const reached = covered.length ? covered : tiedBy( ( c ) => c.reaches || [] );
	// A tie between settings on the element and on its ancestors goes to the nearest (lib/resolve-nearest.mjs).
	const near = nearestHome( reached, ( r ) => ( 'string' === typeof ctx.calibration.settings[ r.attr_name ]?.slot ? loose( ctx.calibration.settings[ r.attr_name ].slot ) : undefined ), slot );
	let tied = withoutStandIns( near ?? reached, blockSchema( block ) );
	// A tied setting of a mode the node's switch has not turned on paints nothing on it (lib/resolve-switch-gate.mjs). Asked first: it is
	// no rival below, whatever was measured of it.
	tied = tied.length > 1 ? inSwitchedMode( tied, { settings: ctx.calibration.settings, current: input.current, defaultOf: ( a ) => blockSchema( block )?.[ a ]?.default, declaredOf: ( a ) => blockSchema( block )?.[ a ]?.gatedBy } ) : tied;
	// A setting placed from its database row alone (`fromAttributes`: the record tried it and it painted nothing) is no
	// candidate beside one the record measured painting.
	const measured = tied.filter( ( r ) => ! ctx.calibration.settings[ r.attr_name ].fromAttributes );
	tied = measured.length ? measured : tied;
	// A state setting calibration never measured (no trigger for that state yet) is unproven, not missing.
	if ( ! tied.length && state && ! rows.some( ( r ) => ctx.calibration.settings?.[ r.attr_name ] ) ) {
		return { gap: 'uncalibrated', detail: `${ block } ${ rows.map( ( r ) => r.attr_name ).join( ', ' ) } (${ state }) not calibrated` };
	}
	if ( ! tied.length ) {
		const named = 'display' === prop ? `no layout setting holds display:${ [ ...new Set( Object.values( perWidth ) ) ].join( ', ' ) } on ${ block } "${ slot }"` : `no ${ prop } setting on ${ block } paints "${ slot }"`;
		return offsetPair( { input, ctx, loose, slot, state } ) || resolveDiscovered( { ...input, state }, ctx.calibration ) || noSetting( { ...input, state }, ctx, `${ named } (candidates: ${ rows.map( ( r ) => r.attr_name ).join( ', ' ) })` );
	}
	// A lone text gradient cannot give a background the draft paints behind its box (lib/resolve-side-effects.mjs::backgroundBehindBox);
	// a tie between settings goes to the side-effect rule below.
	if ( 'background-image' === short && ! state && 1 === tied.length ) {
		const behind = backgroundBehindBox( tied, { effectsOf: ( r ) => ctx.calibration.settings?.[ r.attr_name ]?.effects, slot, same: ( p, s ) => loose( p ) === s, siblings: input.siblings || {} } );
		if ( behind.dropped.length ) {
			return resolveDiscovered( { ...input, state }, ctx.calibration ) || noSetting( { ...input, state }, ctx, `no background-image setting on ${ block } paints "${ slot }" behind the box (${ behind.dropped.map( ( r ) => r.attr_name ).join( ', ' ) } clips the background to the text, and the draft's background-clip is ${ [ ...new Set( Object.values( input.siblings[ 'background-clip' ] ) ) ].join( ', ' ) })` );
		}
	}
	const split = ( rows ) => {
		const f = rows.filter( ( r ) => 'flat_sibling' === r.tier_shape );
		return { flat: f, others: ownElementSetting( ctx.db, block, rows.filter( ( r ) => 'flat_sibling' !== r.tier_shape ) ), bases: new Set( f.map( ( r ) => r.attr_name.replace( /(Tablet|Mobile)$/, '' ) ) ) };
	};
	// A tied setting whose value list cannot hold the draft's value is no candidate while another can (lib/resolve-enum.mjs).
	if ( tied.length > 1 ) {
		const holding = tied.filter( ( r ) => holdsValue( r, blockSchema( block )?.[ r.attr_name ], ctx.calibration.settings?.[ r.attr_name ], prop, perWidth, input.stated ?? {} ) );
		tied = holding.length ? holding : tied;
	}
	// A tied setting of a way of drawing the node does not use paints nothing on it (lib/resolve-mode-part.mjs).
	tied = tied.length > 1 ? inMode( tied, { db: ctx.db, block, current: input.current, widths: Object.keys( perWidth ) } ) : tied;
	// A tied setting whose placements on the slot's own part paint other properties paints nothing of this one there (lib/resolve-placement.mjs).
	tied = tied.length > 1 ? placedOn( tied, { db: ctx.db, block, slot, names: [ short, ...reachedBy( prop ) ] } ) : tied;
	// A tie the placements' parts leave is settled by the place each rule names (lib/resolve-placement.mjs::namedPlace).
	tied = tied.length > 1 ? namedPlace( tied, { db: ctx.db, block, slot, names: [ short, ...reachedBy( prop ) ], current: input.current } ) : tied;
	let { flat, others, bases } = split( tied );
	// A tie the other rules leave goes, as the last resort, to the settings whose other paint on the element the draft does
	// not contradict (lib/resolve-side-effects.mjs).
	if ( others.length + bases.size > 1 ) {
		tied = sideEffectFree( tied, { effectsOf: ( r ) => ctx.calibration.settings?.[ r.attr_name ]?.effects, slot, same: ( p, s ) => loose( p ) === s, siblings: input.siblings || {}, paintOf: ( p ) => defaultPaint( ctx.calibration, input.slot, p, ( a, b ) => loose( a ) === loose( b ) ), equal: sameMeasured, isLength: ( v ) => !! parseLength( v ) } );
		( { flat, others, bases } = split( tied ) );
	}
	const schema0 = blockSchema( block ) || {};
	// A column list the draft's code declares as equal flexible tracks at every width it states (repeat(6, minmax(0, 1fr))) is a
	// number of columns: the one setting holding a count of columns gives it exactly and stays fluid, where a track list setting
	// would copy the string beside it.
	if ( others.length + bases.size > 1 && 'grid-template-columns' === short && ! state ) {
		const counting = tied.filter( ( r ) => holdsCount( schema0[ r.attr_name ], ctx.calibration.settings?.[ r.attr_name ]?.forms ) );
		const stated = Object.keys( perWidth ).filter( ( w ) => [ 375, 768, 1440 ].includes( Number( w ) ) );
		if ( 1 === counting.length && stated.length && stated.every( ( w ) => equalFlexTracks( input.declaredForm?.[ w ] ) ) ) {
			tied = counting;
			( { flat, others, bases } = split( tied ) );
		}
	}
	// A shorthand setting and a longhand setting tied on one property go by the draft's other longhands (lib/resolve-shorthand.mjs).
	if ( others.length + bases.size > 1 ) {
		tied = shorthandTie( tied, { prop, perWidth, siblings: input.siblings || {}, equal: sameMeasured, listed: listedProperties } );
		( { flat, others, bases } = split( tied ) );
	}
	// Settings still tied that each name their own element go to the one placed on fewer of the same parts (lib/resolve-nearest.mjs).
	if ( others.length + bases.size > 1 ) {
		const placed = ctx.db.prepare( 'SELECT DISTINCT part FROM setting_placements WHERE block_slug = ? AND setting = ?' );
		const all = [ ...others, ...flat ];
		const narrow = narrowestParts( all, ( attr ) => new Set( placed.all( block, attr ).map( ( r ) => r.part ) ) );
		// A narrower setting whose value list cannot hold the draft's value wins nothing: the tie stays.
		tied = narrow.every( ( r ) => holdsValue( r, blockSchema( block )?.[ r.attr_name ], ctx.calibration.settings?.[ r.attr_name ], prop, perWidth, input.stated ?? {} ) ) ? narrow : all;
		( { flat, others, bases } = split( tied ) );
	}
	if ( others.length + bases.size > 1 ) {
		return { gap: 'ambiguous', detail: `${ [ ...others.map( ( r ) => r.attr_name ), ...bases ].join( ', ' ) } all paint ${ prop } on "${ slot }"` };
	}
	let { tiers, confirm } = tiersOf( perWidth, prop );
	// Extension settings (source sgs-ext) are not in block.json: their database rows give type, default and enum.
	const rowDef = ( r ) => ( { type: r.attr_type, default: r.default_value ?? undefined, ...( r.enum_values ? { enum: JSON.parse( r.enum_values ) } : {} ) } );
	// A setting's unit companion (`<attr>Unit`, no css_property of its own) is an extension row too: without it the resolver has no unit
	// setting beside the number, writes the px count it measured, and the block prints that count in its own default unit (emptyUnit).
	const unitRows = tied.filter( ( r ) => 'sgs-ext' === r.source ).flatMap( ( r ) => ctx.db.prepare( 'SELECT * FROM block_attributes WHERE block_slug = ? AND attr_name = ? AND source = ?' ).all( block, `${ r.attr_name }Unit`, 'sgs-ext' ) );
	const schema = { ...Object.fromEntries( [ ...tied.filter( ( r ) => 'sgs-ext' === r.source ), ...unitRows ].map( ( r ) => [ r.attr_name, rowDef( r ) ] ) ), ...( blockSchema( block ) || {} ) };
	const row = others[ 0 ] || flat[ 0 ];
	const attr = others[ 0 ] ? row.attr_name : [ ...bases ][ 0 ];
	// A pseudo-namespaced setting (anim:duration, anim:easing, fx:*) holds a KEYWORD slug, not a measured CSS value:
	// a block clamps such a setting to a list of keyword slugs, and
	// block.json declares the attribute `{ type: 'string' }` with no enum, so a measured "0.3s" would be written and
	// then silently coerced back to the default on render. The measured value is only written when the schema declares
	// it as one of the setting's own values; otherwise the row is a shape gap, and what the route still needs is a
	// calibration discovery of which keyword gives which duration, not a hardcoded keyword-to-duration table.
	if ( isPseudoProperty( row.css_property ) ) {
		const allowed = [].concat( schema[ attr ]?.enum || [] );
		const bad = Object.values( tiers ).find( ( v ) => ! allowed.includes( String( v ) ) );
		if ( undefined !== bad ) {
			return { gap: 'shape', detail: `${ attr } holds a ${ row.css_property } keyword (a slug the block clamps to its own list), not the measured ${ bad }` };
		}
	}
	const unitAttr = schema[ `${ attr }Unit` ] ? `${ attr }Unit` : null;
	const unitHeld = unitAttr ? current[ unitAttr ] ?? schema[ unitAttr ].default ?? '' : undefined;
	// Automatic (`normal`) is no unit a number is counted in.
	const unit = [ '', 'normal' ].includes( unitHeld ) ? emptyUnit( short ) : unitHeld;
	// The draft's line is its font's own (input.natural): the unit says so alone (Automatic), and each text takes its own font's line.
	if ( input.natural && unitAttr && 'line-height' === short ) {
		return { writes: [ { attr: unitAttr, value: 'normal', merge: 'replace', unit: true } ] };
	}
	const forms = ctx.calibration.settings[ row.attr_name ]?.forms;
	// A declared fluid value (input.declared: the draft code's value for prop, a string or { width: value }, read at
	// 1440) is written whole where calibration lists its form among the setting's forms (FR-48-1, row 8); the per-tier
	// values below are then reduced to desktop, the tier the fluid value is written into. A form the setting does not
	// list is written per tier from 375, 768 and 1440, and the row is instrument debt (R-48-4).
	const declaredRaw = input.declared && 'object' === typeof input.declared ? input.declared[ 1440 ] ?? input.declared[ 1920 ] : input.declared;
	const form = fluidForm( declaredRaw );
	const takes = ( f ) => !! forms?.includes( f ) || viewportCalcHeld( f, isBoxRow( row, ctx.calibration.settings[ row.attr_name ] ), schema[ attr ], ctx.calibration.settings[ row.attr_name ] );
	// input.declaredTiers ({ desktop: statement, ... }): the devices that keep their own statement where the widths do not all
	// state one. Only a setting with a value per device holds it beside the other devices' px.
	const perDevice = !! input.declaredTiers && ( [ 'tier_object', 'flat_sibling' ].includes( row.tier_shape ) || !! narrowerTiersOf( ctx.db, block, attr ) );
	const kept = perDevice ? Object.entries( input.declaredTiers ).filter( ( [ t, s ] ) => undefined !== tiers[ t ] && ( fluidForm( s ) ? takes( fluidForm( s ) ) : ! unitAttr && holdsString( schema[ attr ] ) && 'number' !== ctx.calibration.settings[ row.attr_name ]?.leaves ) ) : [];
	let fluid = form ? { declared: String( declaredRaw ).trim(), form, accepted: takes( form ) } : null;
	if ( fluid?.accepted && undefined !== tiers.desktop ) {
		tiers = { desktop: tiers.desktop };
	}
	if ( kept.length && ! fluid ) {
		const [ , s ] = kept.find( ( [ t ] ) => 'desktop' === t ) || kept[ 0 ];
		fluid = { declared: s, form: fluidForm( s ), accepted: true, tiers: kept.map( ( [ t ] ) => t ) };
	}
	// FR-48-74: a 1440/1920 difference is never a shape gap. Explained by an accepted fluid form, it is that form;
	// otherwise the desktop tier keeps the 1440 value and the row carries an I-calibration note with both readings.
	const debt = ( detail ) => ( { class: 'I-calibration', property: prop, ...( confirm || {} ), detail } );
	const instrumentDebt = fluid && ! fluid.accepted
		? debt( `${ row.attr_name } forms do not list ${ form }: ${ fluid.declared } written per tier from 375, 768 and 1440` )
		: ( confirm && ! fluid ? debt( `${ prop } reads ${ confirm.at1440 } at 1440 and ${ confirm.at1920 } at 1920 and the draft declares no fluid form: desktop written from 1440` ) : null );
	const done = ( out ) => ( out.writes ? { ...out, ...( fluid ? { fluid } : {} ), ...( instrumentDebt ? { instrumentDebt } : {} ) } : out );
	const tierPx = ( t ) => fontPx[ { mobile: 375, tablet: 768, desktop: 1440 }[ t ] ] || 16;
	// The draft element's layout context at a tier's width (else the one value every read width agrees on).
	const layoutAt = ( t ) => Object.fromEntries( [ 'display', 'flex-wrap', 'flex-direction', 'direction' ].map( ( p ) => {
		const pw = input.siblings?.[ p ] || {};
		const all = [ ...new Set( Object.values( pw ) ) ];
		return [ p, pw[ { mobile: 375, tablet: 768, desktop: 1440 }[ t ] ] ?? ( 1 === all.length ? all[ 0 ] : undefined ) ];
	} ) );
	const fmt = ( t, raw, def ) => formatValue( { prop: short, raw, def, unit, fontPx: tierPx( t ), forms, prefer: typeof current[ attr ] === 'string' ? current[ attr ] : null,
		snapshot: ctx.snapshot, log: ctx.log || [], where: `${ block } ${ slot } ${ prop }@${ t }`, layout: layoutAt( t ) } );
	const folded = foldFamily( { prop, perWidth, siblings: input.siblings, row, entry: ctx.calibration.settings?.[ row.attr_name ], def: schema[ attr ], attr, tiers, layout: { block, part: slot, attributes: current } } );
	if ( folded.gap ) {
		return folded;
	}
	tiers = folded.tiers;
	// A computed keyword the setting's value list does not hold is written as the value that paints it (lib/resolve-enum.mjs).
	const listed = pinEdges( row, schema[ attr ], prop, tiers, input.siblings ) ?? mapTiers( row, schema[ attr ], ctx.calibration.settings?.[ row.attr_name ], prop, tiers, layoutAt, ( t ) => input.stated?.[ { mobile: 375, tablet: 768, desktop: 1440 }[ t ] ] );
	if ( listed.error ) {
		return { gap: 'shape', detail: listed.error };
	}
	// The value standing for a keyword brings its whole look with it.
	const other = Object.entries( listed.tiers ).find( ( [ t, v ] ) => v !== tiers[ t ] && paintsAnotherLook( { calibration: ctx.calibration, attr, value: v, slot: input.slot, look: input.look ?? input.siblings } ) );
	if ( other ) {
		return { gap: 'no-setting', detail: `${ attr }=${ other[ 1 ] } paints ${ prop } ${ tiers[ other[ 0 ] ] } and a look the draft's element does not draw` };
	}
	tiers = listed.tiers;
	if ( 'border-radius' === short && holdsCorners( row, ctx.calibration.settings?.[ row.attr_name ], schema[ attr ], Object.values( tiers ).some( ( v ) => /\s/.test( String( v ).trim() ) ) ) ) {
		return done( radiusWrite( attr, tiers, schema[ attr ], row ) );
	}
	const isBox = isBoxRow( row, ctx.calibration.settings?.[ row.attr_name ] );
	// FR-48-36: a tier whose declared and rendered values agree (input.declaredForm) is written with the declared value
	// in the setting's own form; a unit setting switches to the declared unit when every written tier states it
	// (lib/resolve-declared.mjs). A declared form the setting cannot hold is formatted as the rendered value is (the two
	// agree, so a relative length gives the same px), and one the formatter cannot read falls back to the rendered value.
	const decl = declaredTiers( input.declaredForm, tiers, TIER_OF );
	const unitTo = unitAttr ? declaredUnit( { prop: short, decl, tiers, unit, attr, current, flat: 'flat_sibling' === row.tier_shape, defaultValue: schema[ attr ]?.default } ) ?? inheritedUnit( { prop: short, decl, unit, read: input.declaredForm } ) : null;
	const fmtTier = ( t, raw, def ) => {
		const d = decl[ t ];
		if ( undefined === d ) {
			return fmt( t, raw, def );
		}
		// A declared column track list is written as declared (lib/normalise.mjs::declaredTracks) where the setting holds a
		// string; the measured shares stay the answer where the code declares none or one the setting cannot hold.
		const tracks = 'grid-template-columns' === short && holdsString( def ) && ! holdsCount( def, forms ) ? declaredTracks( d, raw ) : null;
		if ( tracks ) {
			return tracks;
		}
		const held = declaredLength( { prop: short, declared: d, def, unit: unitAttr ? unitTo ?? unit : undefined, forms, box: isBox } );
		if ( held ) {
			return held;
		}
		const f = fmt( t, resolveWeightKeyword( short, d ), def );
		return f.error ? fmt( t, raw, def ) : f;
	};
	// A border object holds each of its members as a string: the draft's width, style or colour is formatted as one.
	const member = borderMember( row, prop );
	const out = {};
	const leaves = ctx.calibration.settings?.[ row.attr_name ]?.leaves;
	const percent = 'opacity' === short && percentOpacity( schema[ attr ] );
	for ( const [ t, raw ] of Object.entries( tiers ) ) {
		// A setting the record painted only with a bare number per device holds the px count (lib/setting-record.mjs::numberLeavesOf).
		// One it painted with a CSS keyword per device, whose choices the database does not list, takes the keyword as text (keywordLeavesOf).
		const def = 'flat_sibling' === row.tier_shape ? schema[ attr + ( 'desktop' === t ? '' : t[ 0 ].toUpperCase() + t.slice( 1 ) ) ] : member ? { type: 'string' } : 'number' === leaves ? { type: 'number' } : 'keyword' === leaves && ! row.enum_values ? { type: 'string' } : tierEnumDef( schema[ attr ], row );
		// A setting the record painted with a focal point per device holds the draft's position as that {x, y} pair of shares.
		if ( 'point' === leaves ) {
			const point = focalOf( raw, {} );
			if ( ! point ) {
				return { gap: 'shape', detail: `${ raw } cannot be held (${ prop } is a focal point of shares of the picture here: keywords and percentages are, a length is not)` };
			}
			out[ t ] = point;
			continue;
		}
		const f = fmtTier( t, raw, def );
		if ( f.error ) {
			// A setting the record painted with typed lengths per device (lib/setting-record.mjs::lengthLeavesOf) holds an expression the
			// draft states (a column's share of its row) as written.
			const typed = 'length' === leaves && /^(calc|min|max|clamp)\(/i.test( String( raw ).trim() ) ? safeLengthExpression( raw ).value : undefined;
			if ( undefined === typed ) {
				return { gap: 'shape', detail: f.error };
			}
			out[ t ] = typed;
			continue;
		}
		out[ t ] = percent ? inPercent( f.value ) : f.value;
	}
	for ( const [ t, s ] of kept ) {
		out[ t ] = s;
	}
	// Padding and margin boxes print only their set sides (sgs_box_object_longhands), so writing one side leaves the
	// others to the stylesheet or a wider tier, and nothing is seeded. A border width prints 0 for every unset side
	// (an unset width must be 0), so the first side written into an empty width box brings the other sides at their
	// calibrated default paint.
	const seedsUnsetSides = 'border-width' === short;
	const seedSides = ( t, existing ) => {
		if ( ! side || ! seedsUnsetSides || ( existing && Object.keys( existing ).length ) ) {
			return {};
		}
		const elementKey = keyOfSlot( ctx.calibration.elements, input.slot, loose ) ?? slot;
		const paint = ctx.calibration.elements?.[ elementKey ]?.[ { mobile: 375, tablet: 768, desktop: 1440 }[ t ] ] || {};
		return Object.fromEntries( SIDES.filter( ( s ) => s !== side ).map( ( s ) => [ s, paint[ 'border-width' === short ? `border-${ s }-width` : `${ short }-${ s }` ] ] ).filter( ( [ , v ] ) => undefined !== v ) );
	};
	const boxed = ( v, t ) => {
		if ( ! isBox ) {
			return v;
		}
		if ( ! side ) {
			return Object.fromEntries( SIDES.map( ( s ) => [ s, v ] ) );
		}
		const existing = 'tier_object' === row.tier_shape ? current[ attr ]?.[ t ] : current[ attr ];
		return { ...seedSides( t, existing ), [ side ]: v };
	};
	const writes = [];
	if ( 'flat_sibling' === row.tier_shape ) {
		// A smaller device's sibling inherits the next larger device's value, so it is written only where its value
		// differs from that one or the node already holds the sibling (which would otherwise keep its old value).
		let inherited;
		for ( const t of [ 'desktop', 'tablet', 'mobile' ].filter( ( x ) => x in out ) ) {
			const v = out[ t ];
			const name = siblings( ctx.db, block, attr ).find( ( r ) => r.css_tier === t )?.attr_name;
			if ( ! name ) {
				return { gap: 'shape', detail: `${ attr } has no ${ t } sibling` };
			}
			const same = undefined !== inherited && JSON.stringify( v ) === JSON.stringify( inherited );
			inherited = v;
			if ( same && undefined === current[ name ] ) {
				continue;
			}
			writes.push( { attr: name, value: v, merge: 'replace' } );
		}
	} else if ( 'tier_object' === row.tier_shape ) {
		// A size box keys each tier by the dimension: a setting printed as width and height (sgs/icon shapeSize) or as
		// min-width and min-height (sgs/cart triggerSize, a floor) holds the property's dimension under `width` or `height`.
		const dimension = isSizeBox( schema[ attr ] ) ? /^(?:min-)?(width|height)$/.exec( short )?.[ 1 ] : null;
		writes.push( { attr, value: Object.fromEntries( Object.entries( out ).map( ( [ t, v ] ) => [ t, dimension ? { [ dimension ]: v } : member ? { [ member ]: v } : boxed( v, t ) ] ) ), merge: 'deep' } );
	} else if ( 'desktop' in out && narrowerTiersOf( ctx.db, block, attr ) ) {
		// A one-value box with a `<name>Tier` partner: the desktop value stays in the setting, a narrower tier goes to the partner and only
		// where it differs from the tier above, which an empty tier inherits.
		writes.push( { attr, value: boxed( out.desktop, 'desktop' ), merge: isBox ? 'deep' : 'replace' } );
		const tier = `${ attr }Tier`;
		let above = out.desktop;
		const narrower = {};
		for ( const t of [ 'tablet', 'mobile' ].filter( ( x ) => x in out ) ) {
			if ( JSON.stringify( out[ t ] ) !== JSON.stringify( above ) || undefined !== current[ tier ]?.[ t ] ) {
				narrower[ t ] = boxed( out[ t ], t );
			}
			above = out[ t ];
		}
		Object.keys( narrower ).length && writes.push( { attr: tier, value: narrower, merge: 'deep' } );
	} else {
		// A browser draws a natural line in whole pixels, so one font's line height reads 1.444 at 18px (26px) and 1.429 at 21px (30px). Unitless line
		// heights that draw every device's line within half a pixel of the widest device's are that one value.
		const oneLine = 'line-height' === short && [ undefined, null, '', 'unitless' ].includes( unit ) && Object.entries( out ).every( ( [ t, v ] ) => Math.abs( Number( v ) - Number( out.desktop ) ) * tierPx( t ) < PX_TOL );
		const vals = [ ...new Set( ( oneLine ? [ out.desktop ] : Object.values( out ) ).map( ( v ) => JSON.stringify( v ) ) ) ];
		if ( 1 !== vals.length || undefined === vals[ 0 ] ) {
			return vals.length > 1
				? { gap: 'shape', code: ONE_VALUE_EVERY_WIDTH, detail: `${ attr } holds one value for every width; draft has ${ vals.join( ', ' ) }` }
				: { gap: 'shape', detail: `no draft value for ${ prop }` };
		}
		writes.push( { attr, value: boxed( JSON.parse( vals[ 0 ] ), 'desktop' ), merge: isBox ? 'deep' : 'replace' } );
	}
	if ( null !== unitTo ) {
		writes.push( { attr: unitAttr, value: unitTo, merge: 'replace', unit: true } );
	}
	return done( { writes: fluid?.accepted && ! fluid.tiers ? applyClamp( writes, fluid.declared, side ) : writes } );
}

// Whether a setting's tablet and mobile values are held by a `<name>Tier` object beside it (sgs/product-card cardPadding and
// cardPaddingTier): the database marks the partner as a tier object with no CSS property of its own.
const narrowerTiersOf = ( db, block, attr ) => 'tier_object' === db.prepare( 'SELECT tier_shape FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( block, `${ attr }Tier` )?.tier_shape;

// The measured descendants one ancestor setting's paint reaches: the element paths the CALLER measured an open row of
// this property on (ctx.measuredSlots, in the ancestor's own path space), that the ancestor's calibration shows this
// setting painting or reaching. Counted from measurement only. An ancestor merely declaring a property of the same
// name proves nothing about paint, so a setting with no calibration entry reaches nothing and can never be written.
// The match is loose, because the calibration fixture and the client tree index their repetitions differently; the
// COUNT is of the measured paths as measured. Two accordion items share one loose path and are still two descendants,
// so counting loose forms would collapse them and let a parent attribute be written over both.
export function reachedDescendants( attr, ancestor, measuredSlots ) {
	const c = ancestor.calibration?.settings?.[ attr ];
	const paints = [ ...( c?.slots || ( c?.slot ? [ c.slot ] : [] ) ), ...( c?.reaches || [] ) ].map( LOOSE );
	return [ ...new Set( measuredSlots || [] ) ].filter( ( p ) => paints.includes( LOOSE( p ) ) );
}

// FR-47-8 / R-47-12: the canvas-awareness hop. The caller invokes it ONLY after the existing `owners` retry has
// exhausted (its result still carries a gap), so the order is direct match → calibration `reaches` tie → the existing
// caller hop → this hop. A row that resolves today therefore cannot change, and deleting this one call restores the
// previous behaviour exactly, which is what makes the hop falsifiable.
//
// input: the row's own resolver input ({ block, slot, prop, state, perWidth, fontPx, siblings }).
// ctx: { db, snapshot, log, canvas: the surface's manifest flag (§2), ancestors: [ { ref, block, path, tag,
//   attributes, calibration } ] nearest first — built by the caller from the row's own `owners`, with no tree walk and
//   no new lookup — and measuredSlots: the element paths under the ancestor carrying an open row for this property.
//
// Returns one of:
//   null                                      no block in the chain declares the property in the row's state
//   { writes, on, via, cite }                 a proven write whose paint reaches exactly ONE measured descendant, or several that
//                                             are all copies of one loop body (ctx.loopBody, lib/loop-body.mjs, FR-48-14)
//   { gap: 'canvas-settable', detail, cite }  on a canvas: a block that can hold it, cited, and no write (R-47-5)
//   { cite }                                  off a canvas: the same citation, for the caller's `evidence`, and the
//                                             row's existing classification untouched — the five ordinary pages are
//                                             the route's own output, so a missing setting there stays a real gap
export function resolveViaAncestor( input, ctx ) {
	const { prop, state = null } = input;
	const { short } = splitProperty( prop );
	const uses = blockContext( input.block )?.uses || [];
	for ( const a of ctx.ancestors || [] ) {
		const rows = [ ...candidates( ctx.db, a.block, short, state ), ...( short !== prop ? candidates( ctx.db, a.block, prop, state ) : [] ) ]
			.filter( ( r, i, all ) => all.findIndex( ( x ) => x.attr_name === r.attr_name ) === i );
		if ( ! rows.length ) {
			// Nothing on this ancestor declares the property IN THE ROW'S STATE. A resting setting is never cited for an
			// open or hover row: that citation would be the false positive this hop exists to avoid.
			continue;
		}
		// Write-prover 1: the ancestor's own calibration proves one of those settings paints or reaches this element.
		const painted = rows.find( ( r ) => {
			const c = a.calibration?.settings?.[ r.attr_name ];
			return c && [ ...( c.slots || ( c.slot ? [ c.slot ] : [] ) ), ...( c.reaches || [] ) ].some( ( p ) => LOOSE( p ) === LOOSE( a.path ) ) &&
				( ! c.property || paintedProps( c ).some( ( q ) => q === short || reachedBy( prop ).includes( q ) ) ) && otherSizeAgrees( c, prop, input.perWidth, input.siblings ) && sameState( ctx.db, c.state, state );
		} );
		// Write-prover 2: the block-context channel. The row's block `usesContext` a key this ancestor
		// `providesContext`, and the attribute behind that key is one of the candidates.
		const provides = blockContext( a.block )?.provides || {};
		const viaContext = rows.find( ( r ) => Object.entries( provides ).some( ( [ key, attr ] ) => attr === r.attr_name && uses.includes( key ) ) );
		const row = painted || viaContext || rows[ 0 ];
		const via = painted ? 'calibration' : ( viaContext ? 'context' : 'declared' );
		const cite = { check: 'canvas-settable', ref: a.ref ?? null, block: a.block, setting: row.attr_name, property: row.css_property, via };
		if ( painted || viaContext ) {
			// R-47-5, the refuse-to-write guard: a parent attribute is written only where its paint reaches exactly one
			// measured descendant. sgs/container's inherited typography and sgs/accordion's headerPadding both reach
			// every item, so on a real page they are explained and cited, never written; the write belongs on the child.
			const reach = reachedDescendants( row.attr_name, a, ctx.measuredSlots );
			cite.measuredDescendants = reach;
			// FR-48-14: several descendants that are all copies of one `sc-for` loop body, the property static in it, are one write.
			const loop = reach.length > 1 && ctx.loopBody ? ctx.loopBody( { ancestor: a, paths: reach, prop, state } ) : null;
			loop && ( cite.loop = loop.key );
			if ( 1 === reach.length || loop ) {
				const out = resolve( { ...input, block: a.block, slot: a.path, anyIndex: true, tag: a.tag || null, current: a.attributes || {} },
					{ ...ctx, calibration: a.calibration } );
				if ( out.writes ) {
					return { writes: out.writes, on: { ref: a.ref ?? null, block: a.block, path: a.path }, via, cite, ...( out.instrumentDebt ? { instrumentDebt: out.instrumentDebt } : {} ) };
				}
				cite.resolverGap = out.gap;
			}
		}
		return ctx.canvas
			? { gap: 'canvas-settable', detail: `${ a.block }::${ row.attr_name } is already in this canvas and can hold ${ prop }${ state ? ' (' + state + ')' : '' }`, cite }
			: { cite };
	}
	return null;
}
