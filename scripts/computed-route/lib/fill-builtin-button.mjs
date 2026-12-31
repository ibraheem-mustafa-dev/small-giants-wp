// The look of a built-in button, read from the draft (template-rework, the button kit: plugins/sgs-blocks/src/components/button-kit).
// A block that draws a button itself (a buy box's flow opener) declares it in block.json `supports.sgs.builtinButtons` as
// { prefix, part }. The framework database then holds a preset choice `<prefix>Style` (role `button-preset`, `css_element` = the part)
// and a prefixed look set whose rows carry `css_element` = the part with their `css_property` and `css_state`. lib/fill-part-look.mjs
// pairs the part's resting look with the rest-state rows by itself; this module adds what it leaves:
//   - the preset: when the draft's button, resting and hovered, equals one variant of the site's buttonPresets that the choice
//     allows (lib/fill-preset.mjs::matchPreset, the same rule a `sgs/button` follows), `<prefix>Style` is written as that variant
//     and the look writes the preset already gives are dropped. A variant that differs in any value it holds matches nothing, so a
//     dark outlined draft button never takes a preset drawn for a dark page;
//   - the clear ground: when no preset matches, a draft button with no fill writes its background as `transparent`, resting and hovered
//     (an unset background is the block's own fill, so a dark label would sit on a dark button);
//   - the hover look: when no preset matches, the draft's hovered colours go to the part's hover rows (css_state `hover`), the ones equal to the resting colour too;
//   - the content alignment: `<prefix>ContentAlign` from the button's computed justify-content (a label at one end and a price or note at
//     the other is space-between), per device, nothing where it is the block's own centre (the draft's `normal` or `center`);
//   - the hover lift: `<prefix>HoverLiftDistance` from how far the hovered button moves straight up (the Y translation of its hovered
//     transform against its resting one), whole px; `0px` for a draft button whose hover was read and stays still (it stays still where the
//     site's preset or `default` button token lifts). A hover that moves the button sideways, up and sideways, or straight down (a press), is no distance: the
//     setting is left unwritten (code `hoverMotion`, the move on the entry's `motion`) and the part's sgsMotion hover holds it
//     (lib/part-hover-motion.mjs; hoverMoveOwner is the one rule that says which). Nothing is written where the resting or hovered transform
//     is not a pure translation (a scale, rotation or skew: the lift rule prints `transform:none` on hover and would drop it), or where no hover
//     was read at 1440. A preset carries no per-button distance, so a distance is written whether or not a preset matched. Each is written only
//     where the block declares the attribute (`names`).
// A part the draft does not draw, a preset choice the database does not hold for the part, or draft instances that disagree
// write nothing here. Pure: the block's rows, the part-look build and the reads in, the build adjusted and notes out.
import fs from 'node:fs';
import path from 'node:path';
import { BLOCKS_DIR } from './resolve.mjs';
import { transformShape } from './normalise.mjs';

export { transformShape };
import { PRESET_KEYS, matchPreset, presetChoices, presetMisses } from './fill-preset.mjs';
import { READ_WIDTHS } from './fill-read.mjs';
import { WIDTHS, liftRowsOf, primitive, toSetting } from './fill-part-look.mjs';
import { copiesWidth, judgedCopies, widestRead } from './per-width.mjs';

// The computed properties read from the hovered element: every one a preset's hover keys read (hover-background, hover-text,
// hover-border, hover-transform) and what `primitive` needs to name a border colour. Hovering waits for the element's transition.
export const HOVER_PROPS = [ 'background-color', 'color', 'border-top-color', 'border-top-width', 'border-top-style', 'box-shadow', 'transform' ];

// The part-look settings (`css_property`) a preset's computed property paints: a matched preset drops the writes of these.
const PAINTS = {
	'background-color': [ 'background-color' ], color: [ 'color' ], 'border-top-color': [ 'border-color' ], 'border-top-width': [ 'border-width' ],
	'border-top-left-radius': [ 'border-radius' ], 'padding-top': [ 'padding' ], 'padding-right': [ 'padding' ], 'padding-bottom': [ 'padding' ], 'padding-left': [ 'padding' ],
	'font-size': [ 'font-size' ], 'font-weight': [ 'font-weight' ], 'min-height': [ 'min-height' ],
};
// The hover colours a part's hover rows can hold, by the property they paint.
const HOVER_COLOUR = [ 'background-color', 'color', 'border-color' ];
// The hover properties a part's hover rows are written for: the colours, and the box shadow (a draft's grown shadow).
const HOVER_ROWS = [ ...HOVER_COLOUR, 'box-shadow' ];
const PRESET_PROPS = [ ...new Set( PRESET_KEYS.filter( ( [ , , state ] ) => ! state ).flatMap( ( [ , props ] ) => props ) ) ];

// The `justify-content` values `<prefix>ContentAlign` takes, by the computed value that names each (the block's own centre is no write).
const ALIGN_VALUES = { 'flex-start': 'flex-start', start: 'flex-start', 'flex-end': 'flex-end', end: 'flex-end', 'space-between': 'space-between' };
const ALIGN_OWN = [ 'center', 'normal', '' ];
// The Y translation of a computed `transform` (px, up is negative): 'none' is 0, a matrix reads its ty, anything else is unreadable (null).
export function translateY( transform ) {
	return transformShape( transform )?.ty ?? null;
}

// The alignment a built-in button has of its own while it shows its price (`<prefix>ShowPrice`): the label at one end, the price at
// the other (src/blocks/buybox/style.css `.buybox__add-to-cart--show-price`).
export const PRICE_ALIGN = 'space-between';

// The `<prefix>ContentAlign` write of a part: the draft's computed justify-content at each width, as { desktop, tablet?, mobile? } where a
// narrower width differs from the one above it (part-look's rule for a per-device setting), the block's own alignment dropped: `own` is
// centre, or PRICE_ALIGN for a button that shows its price, where a draft that centres its content is written as centre. { write } or { skip }.
// A `normal` computed value is a button that lays its words out as text (centred by text-align): justify-content paints nothing on
// it, so Fill's own pairing cannot read the alignment, and the write is marked `asText` for this writer to keep (fill-part-look-modes.mjs).
export function contentAlignWrite( { attr, part, instances, explicit = false, own = 'center' } ) {
	const draft = {};
	for ( const width of WIDTHS ) {
		const seen = [ ...new Set( ( instances[ width ] || [] ).map( ( i ) => String( i.styles?.[ 'justify-content' ] ?? '' ).trim() ) ) ];
		if ( seen.length > 1 ) {
			return { skip: `the draft's instances of the button differ in justify-content at ${ width }px` };
		}
		draft[ width ] = seen[ 0 ];
	}
	// A button drawn only on a narrower device is written for that device: the desktop tier inherits the block's own.
	if ( undefined === widestRead( draft ) ) {
		return { skip: `the draft's justify-content was not read at any width` };
	}
	const effective = ( v ) => ALIGN_VALUES[ v ] ?? ( ALIGN_OWN.includes( v ) ? 'center' : null );
	const tiers = {};
	let above = own;
	for ( const [ tier, width ] of [ [ 'desktop', 1440 ], [ 'tablet', 768 ], [ 'mobile', 375 ] ] ) {
		const v = undefined === draft[ width ] ? above : effective( draft[ width ] );
		if ( null === v ) {
			return { skip: `the draft's justify-content (${ draft[ width ] }) has no content alignment setting value` };
		}
		v !== above && ( tiers[ tier ] = v );
		above = v;
	}
	// `explicit`: the button follows another whose alignment is written, so its own centre is written too (it would follow the other's).
	if ( ! Object.keys( tiers ).length && explicit ) {
		tiers.desktop = own;
	}
	const asText = [ 'normal', '' ].includes( widestRead( draft ) );
	return Object.keys( tiers ).length ? { write: { attr, value: tiers, part, property: 'justify-content', draft, defaultNotRead: true, ...( asText ? { asText } : {} ) } } : { skip: `the draft aligns the button's content as the block does of its own (${ own })` };
}

// Who holds a hovered button's move, from its resting and hovered transforms (computed text): one rule for the kit's lift distance and for the
// part's motion hover, so the two never both write one move.
//   - { owner: 'distance', up }: a move straight up, whole px: `<prefix>HoverLiftDistance` (the kit's lift; it prints `translate:0 -Npx`);
//   - { owner: 'motion', x, y }: a move with a sideways part, or a press straight down (whole px or more), with or without a vertical part
//     (px, y up is negative): the part's sgsMotion hover (lib/part-hover-motion.mjs), because a lift distance moves a button straight up and
//     writing its vertical part alone would drop the rest. A distance of 0 would also print `translate:none` and cancel the motion hover's
//     own `translate`, so none is written;
//   - { owner: 'none' }: a hover that stays still (under a pixel either way): the distance's 0px, so the site's own default lift stays off
//     the button;
//   - { owner: 'scaled' }: a scale, rotation or skew: neither (the lift rule prints `transform:none` and would drop it);
//   - { owner: 'unread' }: a transform the route cannot read.
export function hoverMoveOwner( resting, hovered ) {
	const [ rest, hover ] = [ transformShape( resting ), transformShape( hovered ) ];
	if ( ! rest || ! hover ) {
		return { owner: 'unread' };
	}
	if ( ! rest.pure || ! hover.pure ) {
		return { owner: 'scaled' };
	}
	const [ x, y ] = [ hover.tx - rest.tx, hover.ty - rest.ty ];
	const up = Math.round( -y );
	if ( Math.abs( x ) >= 1 || Math.round( y ) >= 1 ) {
		return { owner: 'motion', x: Math.round( x * 100 ) / 100, y: Math.round( y * 100 ) / 100 };
	}
	return up >= 1 ? { owner: 'distance', up } : { owner: 'none' };
}

// The `<prefix>HoverLiftDistance` write of a part: whole px the hovered button moves up from its resting place at 1440. { write }, or { skip }
// with `motion` { x, y } where the part's motion hover holds the move (hoverMoveOwner).
export function hoverLiftWrite( { attr, part, instance, width = 1440 } ) {
	if ( ! instance?.hover ) {
		return { skip: `the draft's hovered look was not read at ${ width }` };
	}
	const got = hoverMoveOwner( instance.styles?.transform, instance.hover.transform );
	if ( 'unread' === got.owner ) {
		return { skip: 'the hovered transform is not a translation the route reads' };
	}
	// The lift rule prints `transform:none` on hover (cancelling the site token's own hover transform), which would drop a scale, rotation or skew.
	if ( 'scaled' === got.owner ) {
		return { skip: `a lift distance cannot hold the draft's scaling hover (resting transform ${ instance.styles?.transform || 'none' }, hovered ${ instance.hover.transform })` };
	}
	if ( 'motion' === got.owner ) {
		return { skip: `a lift distance moves the button straight up, and the draft's hover also moves it sideways or down (by ${ got.x }px across and ${ got.y }px down, resting transform ${ instance.styles?.transform || 'none' }, hovered ${ instance.hover.transform }): the part's motion hover holds that move`, motion: { x: got.x, y: got.y } };
	}
	// A button that stays still writes 0px: it stays still where the site's preset or `default` token lifts.
	return { write: { attr, value: 'distance' === got.owner ? `${ Math.min( got.up, 24 ) }px` : '0px', part, property: 'transform (hover)', draft: { 1440: `${ got.up ?? 0 }px` }, defaultNotRead: true } };
}

let declaredIndex = null;
// The built-in buttons a block declares in its block.json: [ { prefix, part, label } ], empty for a block that declares none.
export function declaredButtons( block ) {
	if ( ! declaredIndex ) {
		declaredIndex = {};
		for ( const dir of fs.readdirSync( BLOCKS_DIR ) ) {
			const file = path.join( BLOCKS_DIR, dir, 'block.json' );
			if ( fs.existsSync( file ) ) {
				const json = JSON.parse( fs.readFileSync( file, 'utf8' ) );
				declaredIndex[ json.name ] = ( json.supports?.sgs?.builtinButtons || [] ).map( ( b ) => ( { prefix: b.prefix, part: b.part, label: b.label ?? null, follows: b.follows ?? null, ...( b.presetOmits ? { presetOmits: b.presetOmits } : {} ) } ) );
			}
		}
	}
	return declaredIndex[ block ] || [];
}

// The controls a block draws itself and declares in its block.json, its built-in buttons and its row or carousel dots:
// [ { className: the class its printed element carries, showWhen } ].
export function declaredControls( block ) {
	const name = String( block ).replace( /^sgs\//, '' );
	const file = path.join( BLOCKS_DIR, name, 'block.json' );
	const sgs = fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ).supports?.sgs : null;
	return [ ...( sgs?.builtinButtons || [] ), ...( sgs?.carouselDots ? [ sgs.carouselDots ] : [] ) ].map( ( b ) => ( { className: `sgs-${ name }__${ b.part }`, showWhen: b.showWhen || [] } ) );
}

// The instances of a part at each width as the preset matcher's reads: the first instance stands for the part, and `agree` is
// false where the instances of a width differ in a value a preset compares (the part-look reader refuses to average them).
export function presetReads( instances, id ) {
	const out = { widths: {}, states: {}, agree: true, hovered: true };
	for ( const width of READ_WIDTHS ) {
		const list = instances?.[ width ] || [];
		if ( ! list.length ) {
			out.widths[ width ] = {};
			out.states[ width ] = { looks: {} };
			out.hovered = false;
			continue;
		}
		const sig = ( i ) => JSON.stringify( [ PRESET_PROPS.map( ( p ) => i.styles?.[ p ] ), i.hover ? HOVER_PROPS.map( ( p ) => i.hover[ p ] ) : null ] );
		out.agree = out.agree && list.every( ( i ) => sig( i ) === sig( list[ 0 ] ) );
		const [ first ] = list;
		out.widths[ width ] = { [ id ]: { styles: first.styles } };
		const changed = first.hover && HOVER_PROPS.some( ( p ) => first.hover[ p ] !== first.styles?.[ p ] );
		out.states[ width ] = { looks: { [ id ]: changed ? [ { states: [ 'hover' ], declared: {}, rendered: first.hover } ] : [] } };
		first.hover || ( out.hovered = false );
	}
	return out;
}

// The hover write of one hover row from the part's first instance at 1440: { write } or { skip: reason }. A hovered colour that paints
// nothing is not written; one equal to the resting colour IS: an unset hover row follows the block's own hover look (a secondary
// button's dark text), so a draft that keeps its text colour on hover still has to say so (measured on a flow opener: the hovered
// background alone left its cream text dark).
function hoverWrite( { row, instance, snapshot, names, log } ) {
	const value = primitive( row.css_property, instance.hover, row, 'background-color' === row.css_property );
	if ( undefined === value || null === value ) {
		return { skip: 'the hovered look paints no value' };
	}
	const set = toSetting( row, value, { names, snapshot, log } );
	const draft = { 1440: value };
	return set.why ? { skip: set.why } : {
		write: { attr: row.attr_name, value: set.value, part: row.css_element, property: `${ row.css_property } (hover)`, draft, defaultNotRead: true },
		extra: Object.entries( set.extra || {} ).map( ( [ attr, v ] ) => ( { attr, value: v, part: row.css_element, property: `${ row.css_property } (hover, companion of ${ row.attr_name })`, draft, companionOf: row.attr_name, defaultNotRead: true } ) ),
	};
}

// Adjusts a part-look build (lib/fill-part-look.mjs::buildLook's result, changed in place) for the built-in buttons of `block`.
//   rows: the block's framework-database rows (part-look-run.mjs::blockRows); names: its attribute names; db: the framework database;
//   reads: { part: { width: [ { styles, hover } ] } } (the part-look reads, each instance carrying `hover` when hovered);
//   presets: settings.custom.buttonPresets of the client's raw snapshot; snapshot: the normalised snapshot;
//   buttons: the declared buttons (declaredButtons; a test passes its own); schemaOf: block.json attributes (lib/fill-preset.mjs).
// Returns { notes, buttons: [ { prefix, part, preset: variant|null, dropped: [ attr ], hover: [ attr ], misses, contentAlign: value|null, lift: '<n>px'|null, motion: { x, y }|null } ] }.
export function applyBuiltinButtons( { block, build, rows, names, db, reads, presets, snapshot, buttons = declaredButtons( block ), schemaOf } ) {
	const out = { notes: [], buttons: [] };
	const choices = buttons.length ? ( presetChoices( db, presets || {}, schemaOf )[ block ] || [] ) : [];
	for ( const { prefix, part, presetOmits: omits = [] } of buttons ) {
		const label = `${ block } ${ prefix } (${ part })`;
		const instances = reads[ part ] || {};
		if ( ! WIDTHS.some( ( w ) => ( instances[ w ] || [] ).length ) ) {
			out.notes.push( `${ label }: the draft draws no such button, so no preset or hover look is written` );
			continue;
		}
		const choice = choices.find( ( c ) => c.attr === `${ prefix }Style` && c.part === part );
		const entry = { prefix, part, preset: null, dropped: [], hover: [], misses: {}, contentAlign: null, lift: null, motion: null };
		out.buttons.push( entry );
		// The content alignment and the hover lift: one owner here, whether or not a preset matches and whether or not the part-look pass
		// wrote the setting from its own row (the hover row is a state setting it does not read).
		// A button the modes set to show its price is spread to both ends of its own (PRICE_ALIGN), so a centred draft is written as centre.
		const ownAlign = build.writes.some( ( w ) => `${ prefix }ShowPrice` === w.attr && true === w.value ) ? PRICE_ALIGN : 'center';
		for ( const [ base, made ] of [ [ 'ContentAlign', contentAlignWrite( { attr: `${ prefix }ContentAlign`, part, instances, own: ownAlign } ) ], [ 'HoverLiftDistance', hoverLiftWrite( { attr: `${ prefix }HoverLiftDistance`, part, instance: judgedCopies( instances )[ 0 ], width: copiesWidth( instances ) } ) ] ] ) {
			const attr = `${ prefix }${ base }`;
			if ( ! names.has( attr ) ) {
				continue;
			}
			build.writes = build.writes.filter( ( w ) => w.attr !== attr );
			if ( made.write ) {
				build.writes.push( made.write );
				build.settings[ attr ] = { status: 'written', reason: null, part, code: 'ContentAlign' === base ? 'contentAlign' : 'hoverLift' };
				entry[ 'ContentAlign' === base ? 'contentAlign' : 'lift' ] = made.write.value;
			} else {
				build.settings[ attr ] = { status: 'not-written', reason: made.skip, part, code: made.motion ? 'hoverMotion' : 'noDifference' };
				made.motion && ( entry.motion = made.motion );
			}
		}
		const id = part;
		const pr = presetReads( instances, id );
		const held = Object.fromEntries( Object.entries( presets || {} ).filter( ( [ v ] ) => choice?.variants.includes( v ) ) );
		let matched = null;
		if ( ! choice ) {
			out.notes.push( `${ label }: the framework database holds no preset choice ${ prefix }Style for the part, so only the look is written` );
		} else if ( ! Object.keys( held ).length ) {
			out.notes.push( `${ label }: the site's buttonPresets holds no variant ${ choice.attr } allows, so the draft's own look is written` );
		} else if ( ! pr.agree ) {
			out.notes.push( `${ label }: the draft's instances of the button differ, so no preset is matched` );
		} else if ( ! pr.hovered ) {
			out.notes.push( `${ label }: the draft's hovered look was not read at every width, so no preset is matched` );
		} else {
			matched = matchPreset( { presets: held, reads: pr, id, snapshot, omits } );
			if ( ! matched ) {
				entry.misses = presetMisses( { presets: held, reads: pr, id, snapshot, omits } );
				out.notes.push( `${ label }: no site preset equals the draft's button, so its own look is written (${ Object.entries( entry.misses ).map( ( [ v, l ] ) => `${ v }: ${ l[ 0 ] }` ).join( '; ' ) })` );
			}
		}
		if ( matched ) {
			const covered = new Set( [ ...matched.props ].flatMap( ( p ) => PAINTS[ p ] || [] ) );
			const dropped = build.writes.filter( ( w ) => w.part === part && ! w.mode && rows.some( ( r ) => r.attr_name === w.attr && r.css_element === part && covered.has( r.css_property ) ) );
			const gone = new Set( [ ...dropped.map( ( w ) => w.attr ) ] );
			build.writes = build.writes.filter( ( w ) => ! gone.has( w.attr ) && ! gone.has( w.companionOf ) );
			dropped.forEach( ( w ) => {
				build.settings[ w.attr ] = { status: 'not-written', reason: `the ${ matched.variant } preset of ${ choice.attr } gives it`, part, code: 'preset' };
			} );
			build.writes.push( { attr: choice.attr, value: matched.variant, part, property: '(preset)', draft: { 1440: matched.variant }, preset: true, mode: true, evidence: `the draft's ${ part } equals the site preset ${ matched.variant }, resting and hovered` } );
			build.settings[ choice.attr ] = { status: 'written', reason: null, part, code: 'preset' };
			entry.preset = matched.variant;
			entry.dropped = [ ...gone ];
			out.notes.push( `${ label }: its resting and hover looks equal the ${ matched.variant } preset, so ${ choice.attr } is ${ matched.variant } and ${ gone.size } look write${ 1 === gone.size ? '' : 's' } the preset gives are not written` );
		}
		// No preset: a resting background part-look left unwritten because the draft draws none, at every width and on every copy.
		const clear = ! matched && WIDTHS.flatMap( ( w ) => instances[ w ] || [] ).every( ( i ) => 'transparent' === primitive( 'background-color', i.styles, {}, true ) );
		for ( const row of clear ? rows.filter( ( r ) => r.css_element === part && ! r.css_state && 'background-color' === r.css_property ) : [] ) {
			const draft = Object.fromEntries( WIDTHS.filter( ( w ) => instances[ w ]?.length ).map( ( w ) => [ w, 'transparent' ] ) );
			build.writes.push( { attr: row.attr_name, value: 'transparent', part, property: 'background-color', draft, defaultNotRead: true } );
			build.settings[ row.attr_name ] = { status: 'written', reason: null, part, code: 'clear' };
		}
		// The hovered colours and shadow go to the part's hover rows (the rest of the resting look is part-look's own write). A matched preset
		// gives the colours; the shadow is no part of the match, so the button holds its own, hovered as at rest.
		const first = judgedCopies( instances )[ 0 ];
		if ( ! first?.hover ) {
			out.notes.push( `${ label }: the draft's hovered look was not read at ${ copiesWidth( instances ) }, so no hover colour is written` );
			continue;
		}
		const log = [];
		for ( const row of rows.filter( ( r ) => r.css_element === part && 'hover' === r.css_state && ( matched ? [ 'box-shadow' ] : HOVER_ROWS ).includes( r.css_property ) ) ) {
			const got = hoverWrite( { row, instance: first, snapshot, names, log } );
			if ( got.write ) {
				build.writes.push( got.write, ...( got.extra || [] ) );
				build.settings[ row.attr_name ] = { status: 'written', reason: null, part, code: 'hover' };
				entry.hover.push( row.attr_name );
			} else {
				build.settings[ row.attr_name ] = { status: 'not-written', reason: got.skip, part, code: 'noDifference' };
			}
		}
	}
	build.counts && Object.assign( build.counts, {
		written: build.writes.filter( ( w ) => ! w.companionOf ).length,
		companions: build.writes.filter( ( w ) => w.companionOf ).length,
	} );
	// A button that follows another (`follows` in its block.json declaration: every setting it leaves unset takes the other's, as the
	// buy box's flow opener takes Add to Cart's through the class it wears) gets its own content alignment written where the
	// followed button got one and this button's draft does not match it: its centre, or it would show the other's. Its lift needs no pass of
	// its own: the main pass above writes 0px for a still button, so a follower never takes the followed button's lift.
	for ( const { prefix, part, follows } of buttons.filter( ( b ) => b.follows ) ) {
		const instances = reads[ part ] || {};
		if ( ! WIDTHS.some( ( w ) => instances[ w ]?.length ) ) {
			continue;
		}
		const attr = `${ prefix }ContentAlign`;
		if ( ! names.has( attr ) || build.writes.some( ( w ) => w.attr === attr ) || ! build.writes.some( ( w ) => w.attr === `${ follows }ContentAlign` ) ) {
			continue;
		}
		const own = contentAlignWrite( { attr, part, instances, explicit: true } );
		if ( own.write ) {
			build.writes.push( own.write );
			build.settings[ attr ] = { status: 'written', reason: `it follows ${ follows }, whose ContentAlign is written`, part, code: 'contentAlign' };
		}
	}
	// A lift setting outside the declared buttons is written from the draft's own hovered look, 0px when the button stays still.
	for ( const row of liftRowsOf( rows, buttons ) ) {
		const part = row.css_element;
		const made = hoverLiftWrite( { attr: row.attr_name, part, instance: judgedCopies( reads[ part ] )[ 0 ], width: copiesWidth( reads[ part ] ) } );
		if ( made.write ) {
			build.writes = [ ...build.writes.filter( ( w ) => w.attr !== row.attr_name ), made.write ];
			build.settings[ row.attr_name ] = { status: 'written', reason: null, part, code: 'hoverLift' };
		} else {
			build.settings[ row.attr_name ] = { status: 'not-written', reason: made.skip, part, code: made.motion ? 'hoverMotion' : 'noDifference' };
		}
	}
	return out;
}

// The modes' writes, gaps and settings joined to one surface's build, then the built-in buttons applied on it (`buttons`: a function that calls
// applyBuiltinButtons on that build and returns its result). The buttons run after the join: a button the modes set to show its price
// (`<prefix>ShowPrice`) is read from the build's writes, and its content alignment is decided against the space-between it then has of its own.
export function joinModesAndButtons( { build, modes, buttons } ) {
	// A setting a mode decides takes the mode's value: the look pairing's plain reading of the same setting is dropped, and so is its note
	// that the part's copies disagree.
	const decided = new Set( modes.writes.filter( ( w ) => ! w.siteOption ).map( ( w ) => w.attr ) );
	build.writes = build.writes.filter( ( w ) => ! decided.has( w.attr ) );
	build.conflicts = ( build.conflicts || [] ).filter( ( c ) => ! decided.has( c.attr ) );
	build.writes.push( ...modes.writes );
	build.gaps.push( ...modes.gaps );
	Object.entries( modes.settings ).forEach( ( [ attr, st ] ) => ( build.settings[ attr ] ??= { status: st.code === 'written' ? 'written' : 'not-written', code: st.code, part: null } ) );
	build.counts.conflicts = build.conflicts.length;
	build.counts.modes = modes.writes.length;
	return buttons();
}
