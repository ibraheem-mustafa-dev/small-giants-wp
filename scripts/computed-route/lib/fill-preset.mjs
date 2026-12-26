// The route sets the preset (Spec 48 FR-48-51, the route half of Spec 32 FR-32-8): a draft button whose base and hover looks all
// equal one `buttonPresets` variant of the client's theme snapshot (settings.custom.buttonPresets.<variant>: background, text,
// border, border-width, border-radius, padding, font-size, font-weight, min-height and the hover-* looks) is written as that
// variant (`inheritStyle: <variant>`, found by the database role `button-preset`) and none of the per-instance values the resolver wrote for those properties stay.
// A button paints the hover transform of its variant (the one written, or the block's default `primary` when none matches), so
// where that equals the draft's hover transform the preset is the one writer of the lift: the instance's `sgsMotion` hover state
// drops its transform channels (lib/fill-preset.mjs::dropPresetMotion, run after the motion writer), because both would paint
// and the lift would compound (1.05 twice is 1.1025). Its timing, effects and non-transform channels stay.
// A button that matches no variant, or only some of a variant's values, stays as the resolver wrote it; a block that is not a
// preset button is never touched, so a plain draft link stays a link. Values are compared at every read width within
// FR-48-36's tolerances (lib/fill-confirm.mjs::compareDR); a value the read did not return fails closed (no match).

import { setAttr } from './tree.mjs';
import { compareDR } from './fill-confirm.mjs';
import { READ_WIDTHS } from './fill-read.mjs';
import { transformChannels } from './motion-channels.mjs';
import { MOTION_STATE_PROPS } from './fill-state-motion.mjs';
import { blockSchema } from './resolve.mjs';
import { slugColourOf } from './normalise.mjs';
import { declaredAttr } from './fill-behaviour.mjs';
import { transformMatrix, sameMatrix } from './css-matrix.mjs';

// The preset keys and the CSS they set: [ key, [ CSS properties read from the element ], state ]. Padding is the four sides.
// The keys mirror the snapshot schema's `settings.custom.buttonPresets.<variant>` fields (the extractor writes them,
// plugins/sgs-blocks/scripts/theme-extractor/presets.py); the CSS each paints is that schema's meaning, not a framework fact
// the DB holds. The variants come from the snapshot and the DB (presetVariants), never from this list.
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
export const PRESET_KEYS = [
	[ 'background', [ 'background-color' ], null ], [ 'text', [ 'color' ], null ], [ 'border', [ 'border-top-color' ], null ],
	[ 'border-width', [ 'border-top-width' ], null ], [ 'border-radius', [ 'border-top-left-radius' ], null ],
	[ 'padding', SIDES.map( ( s ) => `padding-${ s }` ), null ], [ 'font-size', [ 'font-size' ], null ], [ 'font-weight', [ 'font-weight' ], null ],
	[ 'min-height', [ 'min-height' ], null ],
	[ 'hover-background', [ 'background-color' ], 'hover' ], [ 'hover-text', [ 'color' ], 'hover' ], [ 'hover-border', [ 'border-top-color' ], 'hover' ],
	[ 'hover-transform', [ 'transform' ], 'hover' ],
];

// The hover-state fields that paint the CSS `transform`: every channel transformChannels() splits a transform list into.
export const TRANSFORM_CHANNELS = new Set( [ 'translate(1px, 1px) scale(2) rotate(1deg)', 'scaleX(2) scaleY(3) rotateX(1deg) rotateY(2deg)' ].flatMap( ( t ) => Object.keys( transformChannels( t ).channels ) ) );

// The preset key whose property a motion channel also paints (the hover transform).
const LIFT_KEY = PRESET_KEYS.find( ( [ , props, state ] ) => state && props.some( ( p ) => MOTION_STATE_PROPS.includes( p ) ) );

// The names a button's `inheritStyle` takes for something other than a site preset: the site-wide `default` token group, the
// plain link look and the preset-less look.
export const RESERVED_STYLES = [ 'default', 'link', 'custom' ];

// The preset-choice settings of every block, by framework-DB query: { block: [ { attr, part, root, variants } ] } for every
// setting the database gives the role `button-preset` (a setting that picks one of a site's button presets), so a block holding
// several built-in buttons (a buy box's Add to Cart and its flow opener) lists each. `part` is the setting's `css_element`, the
// button it styles, else null. `root` is true when the setting styles the block's own element: it has no part and no other setting
// of the block starts with its name's prefix (`inheritStyle` of `sgs/button`; `ctaStyle` has `ctaFontSize` beside it, so it
// styles a part of its block's). A setting with an enum holds the snapshot's preset names (Object.keys of buttonPresets) that
// enum includes. A string setting with no enum is open (a site names its own presets, `namedButtonPresets`): it holds every
// snapshot preset name except RESERVED_STYLES. Whether a setting is open is block.json's to say: one whose block.json declares
// no `enum` is open whatever list the framework DB holds, because the reseed fills a string setting's list from what its source
// compares it with (sgs/button's render.php tests `link` and `custom`), which names the reserved styles and never a site's
// presets; a block.json enum is the list itself, and the DB list stands only for a block with no block.json here. A setting
// that is not a string is never a preset choice. A string block whose values hold none of the names is still listed: it paints
// its default variant's hover lift.
// schemaOf: a block's block.json attributes (lib/resolve.mjs::blockSchema; a test passes its own).
export function presetChoices( db, presets, schemaOf = blockSchema ) {
	const rows = db.prepare( "SELECT block_slug, attr_name, attr_type, enum_values, css_element FROM block_attributes WHERE role = 'button-preset' AND ( enum_values IS NOT NULL OR attr_type = 'string' )" ).all();
	const names = Object.keys( presets || {} );
	// The names a row's setting allows: block.json's own enum where block.json declares the setting (no enum is open: null), the
	// DB list only for a block with no block.json here. Only a string setting (by block.json, else the DB) is a preset choice.
	const defOf = ( r ) => schemaOf( r.block_slug )?.[ r.attr_name ];
	const allowedOf = ( r ) => {
		const def = defOf( r );
		if ( def ) {
			return Array.isArray( def.enum ) ? new Set( def.enum ) : null;
		}
		return null === r.enum_values ? null : new Set( JSON.parse( r.enum_values ) );
	};
	const attrsOf = new Map();
	const siblings = ( r ) => {
		if ( ! attrsOf.has( r.block_slug ) ) {
			attrsOf.set( r.block_slug, db.prepare( 'SELECT attr_name FROM block_attributes WHERE block_slug = ?' ).all( r.block_slug ).map( ( x ) => x.attr_name ) );
		}
		const prefix = r.attr_name.replace( /(Style|Preset)$/, '' );
		return attrsOf.get( r.block_slug ).filter( ( a ) => a !== r.attr_name && a.startsWith( prefix ) );
	};
	const out = {};
	for ( const r of rows.filter( ( x ) => 'string' === ( defOf( x )?.type ?? x.attr_type ) ) ) {
		const allowed = allowedOf( r );
		( out[ r.block_slug ] ??= [] ).push( {
			attr: r.attr_name, part: r.css_element ?? null, root: null === r.css_element && ! siblings( r ).length,
			variants: names.filter( ( v ) => ( allowed ? allowed.has( v ) : ! RESERVED_STYLES.includes( v ) ) ),
		} );
	}
	return out;
}

// The preset variants each block's own element can hold: { block: { attr, variants } } for every block with a root preset
// choice (presetChoices): sgs/button's `inheritStyle`. A preset choice that styles a part of its block (a product card's
// button, a buy box's opener) is not the block's own element's and is not listed: lib/fill-builtin-button.mjs reads those.
export function presetVariants( db, presets, schemaOf = blockSchema ) {
	return Object.fromEntries( Object.entries( presetChoices( db, presets, schemaOf ) ).flatMap( ( [ block, list ] ) => {
		const root = list.find( ( c ) => c.root );
		return root ? [ [ block, { attr: root.attr, variants: root.variants } ] ] : [];
	} ) );
}

// The block settings that hold every one of the named preset variants: { block: attr }.
export function presetBlocks( db, variants, schemaOf = blockSchema ) {
	const all = presetVariants( db, Object.fromEntries( variants.map( ( v ) => [ v, {} ] ) ), schemaOf );
	return Object.fromEntries( Object.entries( all ).filter( ( [ , x ] ) => x.variants.length === variants.length ).map( ( [ b, x ] ) => [ b, x.attr ] ) );
}

// A preset value as a plain CSS value: a `var(--wp--preset--color--<slug>)` is the colour the site paints for that slug, a palette shade
// or a colour role pointing at one (lib/normalise.mjs::slugColourOf).
export function plain( value, snapshot ) {
	const m = /^var\(--wp--preset--color--([\w-]+)\)$/.exec( String( value ).trim() );
	if ( ! m ) {
		return String( value ).trim();
	}
	const c = slugColourOf( snapshot, m[ 1 ] );
	return c ? `rgba(${ c.r }, ${ c.g }, ${ c.b }, ${ c.a })` : null;
}

// The draft's value for one preset key at one width: the base value, or for a hover key the hover look's value (the base
// value when the hover look leaves the property alone). Undefined when the read returned none.
function drawn( { reads, width, id, key, props, state } ) {
	const base = reads.widths?.[ width ]?.[ id ]?.styles;
	if ( ! base || reads.widths[ width ][ id ].missing ) {
		return undefined;
	}
	const hover = state ? ( reads.states?.[ width ]?.looks?.[ id ] || [] ).filter( ( l ) => l.states?.length === 1 && l.states[ 0 ] === state ) : [];
	const vals = props.map( ( p ) => hover.map( ( l ) => l.rendered?.[ p ] ?? l.declared?.[ p ] ).find( ( v ) => undefined !== v ) ?? base[ p ] );
	return vals.some( ( v ) => undefined === v ) ? undefined : ( 'padding' === key ? vals.join( ' ' ) : vals[ 0 ] );
}

// Whether the draft's value equals the preset's: 'padding' compares the four sides to the shorthand.
export function equal( key, preset, value, fontPx ) {
	if ( 'padding' === key ) {
		const want = String( preset ).trim().split( /\s+/ );
		const have = String( value ).split( ' ' );
		const four = 1 === want.length ? Array( 4 ).fill( want[ 0 ] ) : 2 === want.length ? [ want[ 0 ], want[ 1 ], want[ 0 ], want[ 1 ] ] : 3 === want.length ? [ want[ 0 ], want[ 1 ], want[ 2 ], want[ 1 ] ] : want;
		return four.length === 4 && four.every( ( w, i ) => 'agree' === compareDR( 'padding-top', w, have[ i ], fontPx ).dr );
	}
	const prop = key.replace( /^hover-/, '' );
	return 'agree' === compareDR( { text: 'color', background: 'background-color', border: 'border-top-color', 'border-radius': 'border-top-left-radius', 'border-width': 'border-top-width' }[ prop ] || prop, preset, value, fontPx ).dr;
}

// Whether one preset key agrees with the draft's drawn value: equal, or a minimum height the drawn button already reaches (a draft
// that states `height: 60px` and no minimum is the same button under a 48px minimum). Such a minimum paints nothing on the button, so it
// is agreed but not given: the button's own height stays written. `height` is the drawn height, undefined when the read returned none.
const agrees = ( key, want, got, fontPx, height ) => equal( key, want, got, fontPx ) || ( 'min-height' === key && PX.test( want ) && PX.test( String( height ) ) && parseFloat( height ) >= parseFloat( want ) );
const PX = /^\d+(\.\d+)?px$/;

// The preset variant a target matches at every read width, or null. presets: settings.custom.buttonPresets. `omits`: the preset keys
// the block does not print on this button (block.json builtinButtons `presetOmits`): they neither decide the match nor are given by it.
// `props` are the properties the preset gives the button.
export function matchPreset( { presets, reads, id, snapshot, omits = [] } ) {
	for ( const [ variant, preset ] of Object.entries( presets || {} ) ) {
		const keys = PRESET_KEYS.filter( ( [ k ] ) => undefined !== preset[ k ] && ! omits.includes( k ) );
		const floors = new Set();
		if ( ! keys.length ) {
			continue;
		}
		const ok = READ_WIDTHS.every( ( width ) => {
			const styles = reads.widths?.[ width ]?.[ id ]?.styles;
			const fontPx = parseFloat( styles?.[ 'font-size' ] ) || 16;
			return keys.every( ( [ key, props, state ] ) => {
				const want = plain( preset[ key ], snapshot );
				const got = drawn( { reads, width, id, key, props, state } );
				const ok = null !== want && undefined !== got && agrees( key, want, got, fontPx, styles.height );
				ok && ! equal( key, want, got, fontPx ) && floors.add( key );
				return ok;
			} );
		} );
		if ( ok ) {
			const props = [ ...new Set( keys.filter( ( [ key ] ) => ! floors.has( key ) ).flatMap( ( [ , list ] ) => list ) ) ];
			return { variant, props, hoverProps: props, hover: keys.some( ( [ , , s ] ) => s ) };
		}
	}
	return null;
}

// Whether a preset paints a pressed look: its own `active-*` values, else the site's `default` preset's (includes/helpers-button-press.php).
export const presetPresses = ( presets, variant ) => [ variant, 'default' ].some( ( v ) => Object.keys( presets?.[ v ] || {} ).some( ( k ) => k.startsWith( 'active-' ) ) );

// Whether the draft's element stays as it is while pressed: it was read with its states at some width, and at none has it a pressed look
// of its own or one the read could not enter. An element no width read with its states is not known to stay still.
function staysPressed( { reads, id } ) {
	const read = READ_WIDTHS.filter( ( w ) => reads.states?.[ w ] && reads.widths?.[ w ]?.[ id ] && ! reads.widths[ w ][ id ].missing );
	const pressed = ( w ) => ( reads.states[ w ].looks?.[ id ] ?? [] ).some( ( l ) => ! l.pseudo && l.states?.includes( 'active' ) ) ||
		( reads.states[ w ].unreached ?? [] ).some( ( u ) => id === u.id && /:active\b/.test( u.selector ) );
	return read.length > 0 && ! read.some( pressed );
}

// Why each variant of `presets` does not match a target: { variant: [ "<key>: the preset holds X, the draft Y at <width>px" ] },
// one line per key that differs at the first width where any does (a value the read did not return is "not read"). A variant
// with no keys is left out. For a report: matchPreset decides, this only says what it measured.
export function presetMisses( { presets, reads, id, snapshot, omits = [] } ) {
	const out = {};
	for ( const [ variant, preset ] of Object.entries( presets || {} ) ) {
		const keys = PRESET_KEYS.filter( ( [ key ] ) => undefined !== preset[ key ] && ! omits.includes( key ) );
		for ( const width of READ_WIDTHS ) {
			const styles = reads.widths?.[ width ]?.[ id ]?.styles;
			const fontPx = parseFloat( styles?.[ 'font-size' ] ) || 16;
			const lines = keys.flatMap( ( [ key, props, state ] ) => {
				const want = plain( preset[ key ], snapshot );
				const got = drawn( { reads, width, id, key, props, state } );
				if ( null === want || undefined === got ) {
					return [ `${ key }: ${ null === want ? 'the preset colour is not in the palette' : 'not read' } at ${ width }px` ];
				}
				return agrees( key, want, got, fontPx, styles?.height ) ? [] : [ `${ key }: the preset holds ${ want }, the draft ${ got } at ${ width }px` ];
			} );
			if ( lines.length ) {
				out[ variant ] = lines;
				break;
			}
		}
	}
	return out;
}

// The preset a mount names, matched key by key: { variant, props, hoverProps, hover } where `props` are the CSS properties of
// the resting keys whose value equals the draft's at every read width and `hoverProps` those of the hover keys. A key that
// differs (or that the read did not return) is not in either list, so the button keeps its own value for it.
export function matchNamed( { preset, variant, reads, id, snapshot } ) {
	const rest = new Set();
	const hover = new Set();
	for ( const [ key, props, state ] of PRESET_KEYS.filter( ( [ k ] ) => undefined !== preset[ k ] ) ) {
		const want = plain( preset[ key ], snapshot );
		const same = null !== want && READ_WIDTHS.every( ( width ) => {
			const got = drawn( { reads, width, id, key, props, state } );
			return undefined !== got && equal( key, want, got, parseFloat( reads.widths?.[ width ]?.[ id ]?.styles?.[ 'font-size' ] ) || 16 );
		} );
		same && props.forEach( ( p ) => ( state ? hover : rest ).add( p ) );
	}
	return { variant, props: [ ...rest ], hoverProps: [ ...hover ], hover: hover.size > 0 };
}

// The default variant of a preset block: its preset setting's default, by framework-DB query.
export function presetDefault( db, block, attr ) {
	const row = db.prepare( 'SELECT default_value FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( block, attr );
	try {
		return JSON.parse( row?.default_value );
	} catch {
		return null;
	}
}

// The hover transform a variant paints (its own, else the `default` look's: the button's stylesheet falls back to it) against
// the draft's at every read width: { same (equal everywhere, so the preset is the one lift), clash (the draft's differs, a still
// draft included, so the preset's lift is switched off), want, got }.
function liftOf( { presets, variant, reads, id, snapshot } ) {
	const [ key, props, state ] = LIFT_KEY;
	const want = plain( presets[ variant ]?.[ key ] ?? presets.default?.[ key ], snapshot );
	if ( ! want || 'none' === want ) {
		return { same: false, clash: false };
	}
	// A width where the element is absent (hidden there) paints no lift and is not compared; a width where it is present but the read returned no transform fails closed.
	const shown = READ_WIDTHS.filter( ( width ) => reads.widths?.[ width ]?.[ id ] && ! reads.widths[ width ][ id ].missing );
	const got = shown.map( ( width ) => drawn( { reads, width, id, key, props, state } ) );
	const same = got.length > 0 && got.every( ( g, i ) => undefined !== g && equal( key, want, g, parseFloat( reads.widths[ shown[ i ] ][ id ].styles?.[ 'font-size' ] ) || 16 ) );
	const lifts = got.filter( ( g ) => undefined !== g && 'none' !== g );
	// A draft that keeps the button still (every width read, none lifts) clashes with the preset's lift as a different lift does.
	return { same, clash: ! same && got.length > 0 && got.every( ( g ) => undefined !== g ), want, got: lifts[ 0 ] };
}

// Writes the matched variant onto every preset block whose draft element matches, and drops the per-instance values the
// resolver wrote for the properties the variant sets. nodes: skeletonNodes(); flat: tree nodes by index; refOf: tree node to
// ref; reads: readDraft's result; rawSnapshot/snapshot: the client's theme snapshot (raw, normalised); writes: Fill's writes;
// mounts: lib/fill-mount-version.mjs::mountVersions (the preset a draft mount names), which wins over matching the look: a node
// mounted with a version the snapshot carries takes that preset and drops only the per-instance values equal to the preset's;
// a version the snapshot does not carry is left unwritten and noted. schemaOf: as presetVariants.
// Returns { writes (the list without the dropped ones, plus the variant writes), notes, lifted (the nodes whose painted
// variant holds the draft's hover transform: dropPresetMotion's input, liftOff: the nodes whose preset lift was switched off
// because the draft lifts differently or not at all, with whether the draft lifts: dropPresetMotion's second input) }.
export function presetWrites( { nodes, flat, refOf, reads, rawSnapshot, snapshot, writes, db, mounts = null, schemaOf = blockSchema } ) {
	const presets = rawSnapshot?.settings?.custom?.buttonPresets;
	const out = { writes, notes: [], lifted: [], liftOff: [] };
	if ( ! presets || ! Object.keys( presets ).length ) {
		return out;
	}
	const blocks = presetVariants( db, presets, schemaOf );
	for ( const n of nodes ) {
		const attr = blocks[ n.name ]?.attr;
		const target = n.targets.find( ( t ) => '' === t.slot );
		if ( ! attr || ! target ) {
			continue;
		}
		const held = Object.fromEntries( Object.entries( presets ).filter( ( [ v ] ) => blocks[ n.name ].variants.includes( v ) ) );
		const node = flat[ n.index ];
		const ref = refOf( node );
		const mount = mounts?.get( n.index ) ?? null;
		if ( mount && ! held[ mount.version ] ) {
			out.notes.push( `${ ref } ${ n.name }: the draft mounts ${ mount.component } with version ${ mount.version }, which the site's buttonPresets does not carry for this block, so no preset is written` );
		}
		const m = mount ? ( held[ mount.version ] ? matchNamed( { preset: held[ mount.version ], variant: mount.version, reads, id: target.id, snapshot } ) : null ) : matchPreset( { presets: held, reads, id: target.id, snapshot } );
		// The variant the button paints: the one just matched, else the one it holds, else the block's default (a button that
		// matches no variant still paints its default variant's hover lift).
		const effective = m?.variant ?? node.attributes?.[ attr ] ?? presetDefault( db, n.name, attr );
		const lift = liftOf( { presets, variant: effective, reads, id: target.id, snapshot } );
		lift.same && out.lifted.push( { node: ref, index: n.index } );
		if ( lift.clash ) {
			out.notes.push( `${ ref } ${ n.name }: the ${ effective } preset paints the hover transform ${ lift.want } and the draft's is ${ lift.got ?? 'none (the draft keeps the button still)' }, so both the preset and the instance motion paint a lift` );
			// The button's own switch for the style's built-in lift (the specialised setting, as lib/apply-family-statemotion.mjs writes it): the draft's hover pose, or its stillness, is the only one painted.
			if ( declaredAttr( n.name, 'builtInHoverLift', db ) && false !== node.attributes?.builtInHoverLift ) {
				const { before, after } = setAttr( node, { attr: 'builtInHoverLift', value: false } );
				out.writes.push( { node: ref, index: n.index, block: n.name, slot: '', prop: 'built-in hover lift', attr: 'builtInHoverLift', before, after, widths: [], how: 'preset' } );
				out.liftOff.push( { node: ref, index: n.index, draftLifts: undefined !== lift.got && ! sameMatrix( transformMatrix( lift.got ), transformMatrix( 'none' ), { tolPx: 0.5 } ) } );
				out.notes.push( `${ ref } ${ n.name }: builtInHoverLift is off, so the draft's hover pose is the only lift painted` );
			}
		}
		// The style's pressed look, on an element the draft leaves alone while it is pressed (a plain text link holding the default style).
		if ( 'link' !== effective && presetPresses( presets, effective ) && staysPressed( { reads, id: target.id } ) && declaredAttr( n.name, 'builtInPress', db ) && false !== node.attributes?.builtInPress ) {
			const { before, after } = setAttr( node, { attr: 'builtInPress', value: false } );
			out.writes.push( { node: ref, index: n.index, block: n.name, slot: '', prop: 'built-in press', attr: 'builtInPress', before, after, widths: [], how: 'preset' } );
			out.notes.push( `${ ref } ${ n.name }: the ${ effective } preset has a pressed look and the draft's element has none, so builtInPress is off` );
		}
		if ( ! m ) {
			continue;
		}
		const dropped = out.writes.filter( ( w ) => w.node === ref && '' === String( w.slot ?? '' ) && ( ! w.state || 'hover' === w.state ) && ( 'hover' === w.state ? m.hoverProps : m.props ).includes( w.prop ) );
		// Several writes to one attribute each hold the value the one before left as their `before`: undoing them last to first ends on the first `before`.
		for ( const w of [ ...dropped ].reverse() ) {
			null === w.before ? delete node.attributes[ w.attr ] : ( node.attributes[ w.attr ] = w.before );
		}
		const { before, after } = setAttr( node, { attr, value: m.variant } );
		out.writes = [ ...out.writes.filter( ( w ) => ! dropped.includes( w ) ), { node: ref, index: n.index, block: n.name, slot: '', prop: `preset ${ m.variant }`, attr, before, after, widths: [], how: 'preset' } ];
		out.notes.push( mount
			? `${ ref } ${ n.name }: the draft mounts ${ mount.component } as version ${ mount.version }, so ${ attr } is ${ m.variant } and ${ dropped.length } per-instance value${ 1 === dropped.length ? '' : 's' } equal to the preset are not written; the rest stay as the draft draws them`
			: `${ ref } ${ n.name }: its base${ m.hover ? ' and hover' : '' } looks equal the ${ m.variant } preset, so ${ attr } is ${ m.variant } and ${ dropped.length } per-instance value${ 1 === dropped.length ? '' : 's' } are not written` );
	}
	return out;
}

// The hover state's transform channels leave the per-instance motion of every node whose painted preset variant holds the draft's
// hover transform (presetWrites' `lifted`), so the preset is the one writer of the lift. Run after lib/fill-motion.mjs::motionWrites
// has written: writes is Fill's list with the motion writes in it. A node with no hover transform in its motion, or whose motion
// holds other values (timing, effects, colours), keeps those. Returns { writes (a motion write left empty is gone), notes }.
export function dropPresetMotion( { lifted, flat, writes, liftOff = [] } ) {
	const out = { writes, notes: [] };
	// A preset lift switched off for a draft that lifts needs the instance's own hover pose to paint it: where the motion writer wrote
	// no transform (a hover a script sets has no record to read), the switch goes back on, so the button keeps a lift rather than none.
	for ( const { node: ref, index, draftLifts } of liftOff ) {
		const w = out.writes.find( ( x ) => x.node === ref && 'builtInHoverLift' === x.attr );
		const values = flat[ index ].attributes?.sgsMotion?.elements?.root?.hover?.state?.values || {};
		if ( ! w || ! draftLifts || Object.keys( values ).some( ( k ) => TRANSFORM_CHANNELS.has( k ) ) ) {
			continue;
		}
		null === w.before ? delete flat[ index ].attributes.builtInHoverLift : ( flat[ index ].attributes.builtInHoverLift = w.before );
		out.writes = out.writes.filter( ( x ) => x.attr !== 'builtInHoverLift' || x.node !== ref );
		out.notes.push( `${ ref }: the draft lifts on hover but no instance hover pose paints it, so the preset's own lift stays on` );
	}
	for ( const { node: ref, index } of lifted || [] ) {
		const w = out.writes.find( ( x ) => x.node === ref && 'sgsMotion' === x.attr && 'motion' === x.how );
		const doc = w ? structuredClone( flat[ index ].attributes?.sgsMotion ) : null;
		const state = doc?.elements?.root?.hover?.state;
		const gone = [];
		const strip = ( values ) => values && Object.keys( values ).filter( ( k ) => TRANSFORM_CHANNELS.has( k ) ).forEach( ( k ) => {
			gone.push( k );
			delete values[ k ];
		} );
		strip( state?.values );
		Object.values( state?.devices || {} ).forEach( strip );
		if ( ! gone.length ) {
			continue;
		}
		delete state.preset;
		for ( const [ tier, v ] of Object.entries( state.devices || {} ) ) {
			! Object.keys( v ).length && delete state.devices[ tier ];
		}
		! Object.keys( state.devices || {} ).length && delete state.devices;
		const node = flat[ index ];
		const left = Object.keys( state.values || {} ).length || state.devices;
		! left && delete doc.elements.root.hover.state;
		! Object.keys( doc.elements.root.hover ).length && delete doc.elements.root.hover;
		! Object.keys( doc.elements.root ).length && delete doc.elements.root;
		if ( Object.keys( doc.elements ).length ) {
			w.after = setAttr( node, { attr: 'sgsMotion', value: doc } ).after;
		} else {
			null === w.before ? delete node.attributes.sgsMotion : ( node.attributes.sgsMotion = w.before );
			out.writes = out.writes.filter( ( x ) => x !== w );
		}
		out.notes.push( `${ ref }: its preset holds the hover transform, so the hover ${ [ ...new Set( gone ) ].join( ', ' ) } of sgsMotion is not written` );
	}
	return out;
}
