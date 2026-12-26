// The rule that a hover the route sets from the draft covers what the block's default would paint (Spec 48 FR-48-81, R243):
// where the draft's hover was read for an element, every hover property the block's default would otherwise paint is written with
// the draft's value, which is the resting value where the draft's hover does not change that property. The state writer
// (lib/fill-state.mjs) writes only what the draft's hover rules name, so without this the block's default shows through for the rest.
//
// Three sources of "what the default paints", each from data and none from a per-block list:
//   - the site's button preset (settings.custom.buttonPresets.<variant>, `hover-background`, `hover-text`, `hover-border`): a
//     preset block paints its variant's hover colours whatever the instance says (`presetHoverLook`, merged into the hold
//     in lib/fill-state.mjs::holdDefaults, which writes each one at the draft's resting value through the setting that holds it);
//   - a block's hover switches, found in the framework DB by their names' suffix and placed by the hover settings sharing their
//     prefix (`hoverSwitches`): `<prefix>HoverStill` (a colour the draft keeps still on hover, with the draft's hover shift written
//     as `<prefix>HoverOffsetX/Y`) and `<prefix>ShadowLiftOnHover` (the automatic lift of a resting shadow the draft's hover leaves);
//   - the preset's lift (`builtInHoverLift`), written by lib/fill-preset.mjs::presetWrites for a draft that lifts differently or
//     keeps the button still;
//   - a block's own lift distance that follows the site's button lift while it is unset (`hoverLiftSwitches`: a number setting
//     named `...HoverLift` on a hover transform with no default, such as the reviews block's `buttonHoverLift`): written 0 where the
//     draft's hover keeps the element still and the site's `default` preset lifts.
// A look the draft's script sets counts as a change (lib/fill-state-script.mjs puts it among the state drafts), so a hover that
// changes by script is never written still. A switch is written only where the block's own hover settings place its part on the
// target (the calibrated slot of any hover setting with the switch's prefix), and only where the draft's hover was read.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setAttr } from './tree.mjs';
import { LOOSE } from './resolve.mjs';
import { longhands } from './calibrate-props.mjs';
import { READ_WIDTHS } from './fill-read.mjs';
import { stateDrafts } from './fill-state-reach.mjs';
import { transformMatrix, sameMatrix } from './css-matrix.mjs';
import { presetVariants, plain, equal, presetDefault } from './fill-preset.mjs';
import { paintedProps } from './css-families.mjs';

const SIDES = [ 'top', 'right', 'bottom', 'left' ];
// The preset's hover keys, with the resting properties each one paints.
const PRESET_HOVER = [ [ 'hover-background', [ 'background-color' ] ], [ 'hover-text', [ 'color' ] ], [ 'hover-border', SIDES.map( ( s ) => `border-${ s }-color` ) ] ];
const PRESET_COMPARE = { 'hover-background': 'background', 'hover-text': 'text', 'hover-border': 'border' };

// Whether the draft's state read ran for this target at some width where it is drawn.
function hoverRead( reads, id ) {
	return READ_WIDTHS.some( ( w ) => reads.states?.[ w ] && reads.widths?.[ w ]?.[ id ] && ! reads.widths[ w ][ id ].missing );
}

// The properties the draft's hover changes on a target, every longhand of each, a look set by script included.
export function hoverChanges( reads, id ) {
	return new Set( [ ...stateDrafts( reads, id ).values() ].filter( ( d ) => 'hover' === d.state && ! d.pseudo ).flatMap( ( d ) => [ d.prop, ...longhands( d.prop ) ] ) );
}

// The button preset a block paints: the site's variant named by the block's preset setting, else by that setting's default; null
// where the block holds no preset or the site has no such variant.
function presetOf( { db, block, attributes, rawSnapshot, schemaOf } ) {
	const presets = rawSnapshot?.settings?.custom?.buttonPresets;
	const choice = presets ? presetVariants( db, presets, schemaOf )[ block ] : null;
	return ( choice && presets[ attributes?.[ choice.attr ] ?? presetDefault( db, block, choice.attr ) ] ) || null;
}

// Every property a block's button preset paints on hover by its own declaration, whatever the draft shows.
export function presetHoverProps( args ) {
	const preset = presetOf( args );
	return new Set( PRESET_HOVER.filter( ( [ key ] ) => undefined !== preset?.[ key ] ).flatMap( ( [ , props ] ) => props ) );
}

// What a preset block's default hover paints that differs from the draft's resting look: { '': Set of longhands } for
// lib/fill-state.mjs::defaultStateLook's shape, or {} when the block holds no preset, the variant it paints is not in the site's
// presets, or no hover value differs. rest: the target's resting values ({ prop: { width: value } }).
export function presetHoverLook( { db, block, node, target, rawSnapshot, snapshot, reads, rest, schemaOf } ) {
	const preset = '' === target.slot && hoverRead( reads, target.id ) ? presetOf( { db, block, attributes: node.attributes, rawSnapshot, schemaOf } ) : null;
	if ( ! preset ) {
		return {};
	}
	const props = new Set();
	for ( const [ key, painted ] of PRESET_HOVER ) {
		const want = undefined === preset[ key ] ? null : plain( preset[ key ], snapshot );
		if ( null === want ) {
			continue;
		}
		const differs = painted.some( ( p ) => Object.entries( rest[ p ] || {} ).some( ( [ w, v ] ) => ! equal( PRESET_COMPARE[ key ], want, v, parseFloat( rest[ 'font-size' ]?.[ w ] ) || 16 ) ) );
		differs && painted.forEach( ( p ) => props.add( p ) );
	}
	return props.size ? { '': props } : {};
}

// What the theme's link hover (`styles.elements.link[':hover']`) paints on a target that is a link, when it differs from the
// resting colour: { <slot>: Set of 'color' } in lib/fill-state.mjs::defaultStateLook's shape, or {}. The theme paints it on every
// link a block renders, and calibration measures a block with no link, so no default look lists it. A target is a link where the
// draft draws an `a` there, or, for the block's root, where the node holds a link address (the framework DB's `link-href` role:
// the block renders a link though the draft draws a button). A block that sets a resting colour on the element paints it itself,
// so the theme's link hover never reaches it. ownColour( slot ): whether the node holds such a setting; rest: the target's
// resting values ({ prop: { width: value } }).
export function linkHoverLook( { db, block, node, target, rawSnapshot, snapshot, reads, rest, ownColour } ) {
	const token = rawSnapshot?.styles?.elements?.link?.[ ':hover' ]?.color?.text;
	if ( ! token || ! hoverRead( reads, target.id ) || ownColour( target.slot ) ) {
		return {};
	}
	const drawn = READ_WIDTHS.some( ( w ) => 'a' === String( reads.widths?.[ w ]?.[ target.id ]?.tag ?? '' ).toLowerCase() );
	const rendered = '' === target.slot && db.prepare( "SELECT attr_name FROM block_attributes WHERE block_slug = ? AND role = 'link-href'" ).all( block ).some( ( r ) => ! [ undefined, null, '' ].includes( node.attributes?.[ r.attr_name ] ) );
	const want = drawn || rendered ? plain( String( token ).replace( /^var:preset\|color\|(.+)$/, 'var(--wp--preset--color--$1)' ), snapshot ) : null;
	if ( null === want || ! Object.entries( rest.color || {} ).some( ( [ w, v ] ) => ! equal( 'text', want, v, parseFloat( rest[ 'font-size' ]?.[ w ] ) || 16 ) ) ) {
		return {};
	}
	return { [ target.slot ]: new Set( [ 'color' ] ) };
}

// Whether the draft's hover read ran on a target and moves and resizes nothing there.
export function holdsStillOnHover( reads, id ) {
	return hoverRead( reads, id ) && ! [ 'transform', 'translate', 'scale' ].some( ( p ) => hoverChanges( reads, id ).has( p ) );
}

// The three kinds of movement, each as it stands on a still element.
const STILL = { move: '0,0', grow: '1,1', turn: '0' };
const MOVEMENT = [ 'transform', 'translate', 'scale', 'rotate' ];
const PAINTS = /^(color|background(-color|-image)?|(border(-(top|right|bottom|left))?|outline|text-decoration)-color|box-shadow|fill|stroke)$/;
const hundredth = ( n ) => String( Math.round( n * 100 ) / 100 + 0 );

// What one value of a movement property does to each kind, however it is spelled (`translate: 0 -2px` is `transform:
// translateY(-2px)`). A value no matrix reads (a calc()) stands as itself for each kind its functions name.
function movementOf( prop, value ) {
	const v = String( value ?? '' ).trim();
	if ( '' === v || 'none' === v ) {
		return STILL;
	}
	const text = 'transform' === prop ? v : `${ prop }(${ v.split( /\s+/ ).join( ', ' ) })`;
	const m = transformMatrix( text );
	if ( ! m ) {
		return { move: /translate|matrix/.test( text ) ? text : STILL.move, grow: /scale|matrix/.test( text ) ? text : STILL.grow, turn: /rotate|skew|matrix/.test( text ) ? text : STILL.turn };
	}
	return {
		move: `${ hundredth( m[ 12 ] ) },${ hundredth( m[ 13 ] ) }`,
		grow: `${ hundredth( Math.hypot( m[ 0 ], m[ 1 ] ) ) },${ hundredth( Math.hypot( m[ 4 ], m[ 5 ] ) ) }`,
		turn: hundredth( ( Math.atan2( m[ 1 ], m[ 0 ] ) * 180 ) / Math.PI ),
	};
}

// The movement a block gives the element at `slot` on hover by itself, per kind, as the value calibration read: { grow:
// 'scale(1.05)' }. It is read while a paint setting holds a hover value; a setting that moves something is the site's ask.
export function ownHoverMovement( cal, slot ) {
	const out = {};
	for ( const s of Object.values( cal?.settings || {} ) ) {
		const painted = paintedProps( s );
		if ( 'hover' !== s.state || painted.some( ( p ) => MOVEMENT.includes( p ) ) || ! painted.some( ( p ) => PAINTS.test( p ) ) ) {
			continue;
		}
		for ( const [ , props ] of Object.entries( s.look || {} ).filter( ( [ path ] ) => LOOSE( path ) === LOOSE( slot ) ) ) {
			for ( const prop of MOVEMENT ) {
				for ( const value of Object.values( props[ prop ] || {} ) ) {
					const does = movementOf( prop, value );
					Object.keys( STILL ).forEach( ( kind ) => does[ kind ] !== STILL[ kind ] && ( out[ kind ] ??= value ) );
				}
			}
		}
	}
	return out;
}

// The kinds of movement the draft's hover makes on a target, an ancestor's hover included; null where its hover was not read.
export function hoverMovement( reads, id ) {
	if ( ! hoverRead( reads, id ) ) {
		return null;
	}
	const out = new Set();
	for ( const w of READ_WIDTHS ) {
		const rest = reads.widths?.[ w ]?.[ id ]?.styles || {};
		for ( const look of ( reads.states?.[ w ]?.looks?.[ id ] || [] ).filter( ( l ) => [ ...l.states ].includes( 'hover' ) && ! l.pseudo ) ) {
			for ( const prop of MOVEMENT ) {
				const value = look.rendered?.[ prop ] ?? look.declared?.[ prop ];
				if ( value ) {
					const [ hovered, resting ] = [ movementOf( prop, value ), movementOf( prop, rest[ prop ] ) ];
					Object.keys( STILL ).forEach( ( kind ) => hovered[ kind ] !== resting[ kind ] && out.add( kind ) );
				}
			}
		}
	}
	return out;
}

// Whether the site's `default` button preset lifts on hover: its `hover-transform` is a transform that is not the identity
// (the stylesheet falls back to it for every button a block draws that sets no lift of its own).
export function siteLifts( rawSnapshot ) {
	const value = rawSnapshot?.settings?.custom?.buttonPresets?.default?.[ 'hover-transform' ];
	const m = 'string' === typeof value ? transformMatrix( value ) : null;
	return !! m && ! sameMatrix( m, transformMatrix( 'none' ), { tolPx: 0.01 } );
}

// The lift distances a block holds that follow the site's lift while they are unset, from the framework DB: [ { attr } ], a number
// setting named `...HoverLift` that paints a hover transform and has no default value (an unset one follows the site's lift,
// 0 holds the element still). A lift with a default of its own is the block's look, not the site's.
export function hoverLiftSwitches( db, block ) {
	return db.prepare( "SELECT attr_name, default_value FROM block_attributes WHERE block_slug = ? AND attr_type = 'number' AND css_state = 'hover' AND css_property IN ( 'transform', 'translate' ) AND attr_name LIKE '%HoverLift'" ).all( block )
		.filter( ( r ) => null === r.default_value || undefined === r.default_value || '' === r.default_value )
		.map( ( r ) => ( { attr: r.attr_name } ) );
}

// The move a part's own hover lift holds: a number setting named `...HoverLift` or `...LiftHover` prints as the part's translate
// upwards, so a motion hover state (`{ values, devices }`) that moves straight up, the same at every width, is that setting's:
// { attr, px }, else null. A move with a sideways part, a downward one or a per-width one stays on the motion layer.
// `tokens` resolves a distance written as a token reference (`-token:distance.sm`, lib/motion-tokens.mjs::snapToken).
export function hoverLiftMove( db, block, element, state, tokens = {} ) {
	const px = ( v ) => ( 'number' === typeof v ? v : ( /^(-?)token:(.+)$/.test( v ?? '' ) ? ( v.startsWith( '-' ) ? -1 : 1 ) * parseFloat( tokens[ v.replace( /^-?token:/, '' ) ] ) : NaN ) );
	const { translateX = 0, translateY } = state?.values || {};
	const rise = px( translateY );
	const tiered = Object.values( state?.devices || {} ).some( ( d ) => 'translateX' in d || 'translateY' in d );
	if ( ! ( rise < 0 ) || 0 !== px( translateX ) || tiered ) {
		return null;
	}
	const rows = db.prepare( "SELECT attr_name FROM block_attributes WHERE block_slug = ? AND css_element = ? AND attr_type = 'number' AND css_state = 'hover' AND css_property IN ( 'transform', 'translate' ) AND ( attr_name LIKE '%HoverLift' OR attr_name LIKE '%LiftHover' )" ).all( block, element );
	return 1 === rows.length ? { attr: rows[ 0 ].attr_name, px: Math.round( -rise ) } : null;
}

// The two settings a block's credit link keeps for its hover sweep, from the framework DB: the underline's colour (the one painting
// background-image) and the sweeping text's colour (the one painting color). Both are unset-by-default colours on the link part of a
// `displayType` attribution node, and the block's own sweep paints SGS's gold until they are set.
export function attributionSweep( db, block ) {
	const rows = db.prepare( "SELECT attr_name, css_property FROM block_attributes WHERE block_slug = ? AND attr_name LIKE 'attribution%HoverColour%' AND attr_type = 'string' AND css_element = 'link' AND ( css_state IS NULL OR '' = css_state ) AND css_property IN ( 'background-image', 'color' )" ).all( block );
	const underline = rows.find( ( r ) => 'background-image' === r.css_property );
	const text = rows.find( ( r ) => 'color' === r.css_property );
	return underline && text ? { underline: underline.attr_name, text: text.attr_name } : null;
}

const SWITCHES = [
	{ kind: 'still', re: /^(.*)HoverStill$/ },
	{ kind: 'shadow', re: /^(.*?)[Ss]hadowLiftOnHover$/ },
];

// The hover switches a block holds, from the framework DB: [ { attr, kind, prefix, owners } ], owners being the block's hover
// settings that place the switch's part (the settings sharing its prefix; for a shadow lift, those painting a box-shadow, and for a bare
// `shadowLiftOnHover`, those on the block's own element).
export function hoverSwitches( db, block ) {
	const rows = db.prepare( "SELECT attr_name, css_property, css_element, css_state, attr_type FROM block_attributes WHERE block_slug = ?" ).all( block );
	const hover = rows.filter( ( r ) => 'hover' === r.css_state );
	const out = [];
	for ( const r of rows.filter( ( x ) => 'boolean' === x.attr_type ) ) {
		for ( const { kind, re } of SWITCHES ) {
			const m = re.exec( r.attr_name );
			if ( ! m ) {
				continue;
			}
			const prefix = m[ 1 ];
			const own = ( h ) => ! h.css_element || 'wrapper' === h.css_element;
			const owners = hover.filter( ( h ) => ( '' === prefix ? 'shadow' === kind && 'box-shadow' === h.css_property && own( h ) : h.attr_name.startsWith( prefix ) && ( 'shadow' !== kind || 'box-shadow' === h.css_property ) ) ).map( ( h ) => h.attr_name );
			out.push( { attr: r.attr_name, kind, prefix, owners } );
		}
	}
	return out;
}

const MODES_FILE = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'data', 'part-look-modes.json' );

// The visibility settings of a block that a writer other than the presence reading decides, so "no presence reading" is no gap in
// them: a switch that shows or hides no element but changes how a part paints on hover or inside its box has nothing for a presence
// reading to see, and the draft's value is read by the writer that owns it, which reports its own gaps (a skip or a kept row).
//   hover switch  `<prefix>HoverStill` and `<prefix>ShadowLiftOnHover` with hover settings to place them
//                 (hoverSwitches, written by hoverCover);
//   mode rule     a setting a rule of data/part-look-modes.json decides from the part the draft draws (lib/fill-part-look-modes.mjs);
//   lift forcing  a boolean `<prefix>HoverLift` beside a `<prefix>HoverLiftDistance` setting: the draft's lift or stillness is
//                 written through the distance (lib/fill-builtin-button.mjs::hoverLiftWrite) and the forcing switch stays off by design.
// db: lib/db.mjs::openDb; modes: the parsed data/part-look-modes.json (read from disk when not given). Returns a Set of attribute names.
export function ownedSwitches( db, block, modes = null ) {
	const owned = new Set( hoverSwitches( db, block ).filter( ( sw ) => sw.owners.length ).map( ( sw ) => sw.attr ) );
	const data = modes || JSON.parse( fs.readFileSync( MODES_FILE, 'utf8' ) );
	( data.blocks?.[ block ]?.rules || [] ).forEach( ( rule ) => rule.setting && owned.add( rule.setting ) );
	const names = new Set( db.prepare( 'SELECT attr_name FROM block_attributes WHERE block_slug = ?' ).all( block ).map( ( r ) => r.attr_name ) );
	for ( const row of db.prepare( "SELECT attr_name FROM block_attributes WHERE block_slug = ? AND attr_type = 'boolean' AND attr_name LIKE '%HoverLift'" ).all( block ) ) {
		names.has( `${ row.attr_name }Distance` ) && owned.add( row.attr_name );
	}
	return owned;
}

// The pure translation a hover transform makes at one width: { x, y } in px, null when it is no translation or cannot be read.
function shiftOf( value ) {
	const m = transformMatrix( value );
	if ( ! m || [ 0, 5, 10, 15 ].some( ( i ) => Math.abs( m[ i ] - 1 ) > 0.001 ) || [ 1, 2, 3, 4, 6, 7, 8, 9, 11, 14 ].some( ( i ) => Math.abs( m[ i ] ) > 0.001 ) ) {
		return null;
	}
	return { x: m[ 12 ], y: m[ 13 ] };
}
const px = ( n ) => `${ Math.round( n * 100 ) / 100 }px`;

// Writes the hover switches of one target. Returns { writes, unmapped }. taken: the node's state settings written so far (a switch
// another writer set is never overwritten).
export function hoverCover( { node, ref, rec, target, cal, db, reads, taken = new Map(), rawSnapshot = null } ) {
	const out = { writes: [], unmapped: [] };
	if ( ! hoverRead( reads, target.id ) ) {
		return out;
	}
	const changed = hoverChanges( reads, target.id );
	const draft = ( prop ) => [ ...stateDrafts( reads, target.id ).values() ].find( ( d ) => 'hover' === d.state && ! d.pseudo && d.prop === prop );
	const resting = ( prop ) => READ_WIDTHS.map( ( w ) => reads.widths?.[ w ]?.[ target.id ]?.styles?.[ prop ] ).filter( Boolean );
	const placed = ( owners ) => owners.some( ( o ) => ( cal?.settings?.[ o ]?.slots || [] ).some( ( s ) => LOOSE( s ) === LOOSE( target.slot ) ) );
	const write = ( attr, value, prop, why ) => {
		if ( node.attributes?.[ attr ] === value || taken.has( attr ) ) {
			return;
		}
		const { before, after } = setAttr( node, { attr, value } );
		taken.set( attr, value );
		out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: target.slot, prop, state: 'hover', attr, before, after, widths: [], how: 'fill-state-cover', hold: why } );
	};
	for ( const sw of hoverSwitches( db, rec.name ).filter( ( s ) => s.owners.length && placed( s.owners ) ) ) {
		if ( 'shadow' === sw.kind && ! changed.has( 'box-shadow' ) && resting( 'box-shadow' ).some( ( v ) => 'none' !== v ) ) {
			write( sw.attr, false, 'box-shadow', `${ rec.name } lifts a resting shadow on hover by itself and the draft's hover leaves the shadow alone` );
		}
		if ( 'still' === sw.kind && ! ( changed.has( 'background-color' ) && changed.has( 'color' ) ) ) {
			write( sw.attr, true, 'background-color', `${ rec.name } brightens the fill and label on hover by itself and the draft's hover does not change both (a hover setting written for the other still wins)` );
			const lift = draft( 'transform' ) ?? draft( 'translate' );
			const shift = lift && shiftOf( lift.perWidth[ 1440 ] ?? Object.values( lift.perWidth ).pop() );
			const [ ax, ay ] = [ `${ sw.prefix }HoverOffsetX`, `${ sw.prefix }HoverOffsetY` ];
			if ( lift && ! shift ) {
				out.unmapped.push( { node: ref, block: rec.name, slot: target.slot, property: lift.prop, state: 'hover', value: JSON.stringify( lift.perWidth ), reason: `hover-offset: ${ sw.prefix }HoverOffsetX/Y hold a shift only, and the draft's hover ${ lift.prop } is not one` } );
			} else if ( shift && ( shift.x || shift.y ) && sw.owners.includes( ax ) && sw.owners.includes( ay ) ) {
				shift.x && write( ax, px( shift.x ), 'translate', `the draft's hover moves the element ${ px( shift.x ) } across` );
				shift.y && write( ay, px( shift.y ), 'translate', `the draft's hover moves the element ${ px( shift.y ) } down` );
			}
		}
	}
	// An unset lift distance follows the site's lift: where the site lifts and the draft's hover keeps this element still, 0 holds it still.
	if ( siteLifts( rawSnapshot ) && holdsStillOnHover( reads, target.id ) ) {
		for ( const sw of hoverLiftSwitches( db, rec.name ).filter( ( x ) => placed( [ x.attr ] ) && [ undefined, null, '' ].includes( node.attributes?.[ x.attr ] ) ) ) {
			write( sw.attr, 0, 'transform', `the site's buttons lift on hover and ${ rec.name } follows that lift while ${ sw.attr } is unset; the draft's hover keeps the element still` );
		}
	}
	// A credit link's hover colour (the colour it turns, or the one the draft's hover keeps) takes both sweep settings, so the underline
	// and the sweeping text follow the draft and not the block's own gold.
	const sweep = 'attribution' === node.attributes?.displayType && '' === target.slot ? attributionSweep( db, rec.name ) : null;
	const hoverText = node.attributes?.textColourHover;
	if ( sweep && 'string' === typeof hoverText && '' !== hoverText ) {
		for ( const attr of [ sweep.underline, sweep.text ] ) {
			[ undefined, null, '' ].includes( node.attributes?.[ attr ] ) && write( attr, hoverText, 'color', `the draft's credit link shows ${ hoverText } on hover; ${ rec.name } paints its own sweep and underline until ${ attr } is set` );
		}
	}
	return out;
}
