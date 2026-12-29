// Part pairing (Spec 48 FR-48-3, "code first, render confirms"): a setting the framework DB places on a part of a block
// (css_element other than `wrapper`: the burger, a label, a shape) is written only from the draft element paired to
// that part. A read taken from another element lands on the setting only by the accident that calibration also measured
// the setting at that element's slot (a burger height calibrated at the nav root reads the nav root's `height: 100%`).
// A part is paired when the element read is the part's own element (the slot its other settings are calibrated at), when
// calibration measured the read element and the part's element as the same box on this property at every width (a
// value other than the property's initial one, or one the block's stylesheet sets), or when
// the draft's element is the block's root and the part at once (rootIsPart), or the skeleton names one draft element for both.
import { attrsFor, isFormFieldBlock } from './db.mjs';
import { LOOSE } from './resolve.mjs';
import { defaultPaint, calibratedContext, INHERITED } from './fill-prop.mjs';
import { longhands } from './calibrate-props.mjs';
import { sameCanonical } from './css-equivalence/values.mjs';
import { paintAt } from './css-equivalence/effect.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { reachedBy, paintedProps, initialOf, longhandsOf } from './css-families.mjs';

const WIDTHS = [ 375, 768, 1440 ];

// The framework's name for a block's own background layer: a root pseudo-element that paints only the background.
const BACKGROUND_LAYER = 'background';

// The slot most of a part's resting settings are calibrated at, or null when the part has none. The slot compares
// without its :nth-of-type steps; exactHome keeps them, so each of a block's repeated parts (Bars 1 to 3) has its own.
export function partHome( db, block, cal, element, except, key = LOOSE ) {
	const counts = new Map();
	for ( const r of attrsFor( db, block ) ) {
		const slot = cal?.settings?.[ r.attr_name ]?.slot;
		if ( r.css_element === element && ! r.css_state && r.attr_name !== except && undefined !== slot ) {
			counts.set( key( slot ), ( counts.get( key( slot ) ) || 0 ) + 1 );
		}
	}
	return [ ...counts.entries() ].sort( ( a, b ) => b[ 1 ] - a[ 1 ] )[ 0 ]?.[ 0 ] ?? null;
}

// The place of a part only one setting paints (a stock line's in-stock colour): with no other setting to place the part, the
// setting's own calibrated slot does. Asked for an inherited property only: a read equal on its own element is asked of every other
// slot that differs (lib/fill-resolve-element.mjs), so the root's text colour would land on any part that has no other setting.
function loneHome( cal, attr, prop ) {
	const slot = cal?.settings?.[ attr ]?.slot;
	return INHERITED.includes( prop ) && 'string' === typeof slot ? LOOSE( slot ) : null;
}

export const exactHome = ( db, block, cal, element ) => partHome( db, block, cal, element, null, String );

// Whether the read slot is another part's own place: it is the setting's calibrated place only once positions are dropped,
// no setting of the setting's part is calibrated at it, and another part's resting setting is (the form's Previous and
// Next buttons are one class at two positions).
function anotherPartsPlace( db, block, cal, element, readSlot ) {
	if ( ! String( readSlot ).includes( ':nth-of-type(' ) ) {
		return false;
	}
	const rows = attrsFor( db, block ).filter( ( r ) => r.css_element && 'wrapper' !== r.css_element && ! r.css_state );
	const at = ( r ) => [ cal?.settings?.[ r.attr_name ]?.slot, ...( cal?.settings?.[ r.attr_name ]?.slots ?? [] ) ];
	return ! rows.some( ( r ) => r.css_element === element && at( r ).includes( readSlot ) ) &&
		rows.some( ( r ) => r.css_element !== element && cal?.settings?.[ r.attr_name ]?.slot === readSlot ) &&
		rows.some( ( r ) => r.css_element === element && at( r ).some( ( s ) => 'string' === typeof s && LOOSE( s ) === LOOSE( readSlot ) ) );
}

// The properties that place an element's children: they belong to the element laying out the children, wherever the
// draft and the block draw it.
const CHILD_LAYOUT = [ 'align-items', 'align-content', 'justify-content', 'justify-items', 'flex-direction', 'flex-wrap', 'gap', 'row-gap', 'column-gap' ];

// The draft parent of a target's element, from the surface's skeleton inventory: ( finder ) => the parent's key, or
// undefined. A finder is a skeleton draftRef or draftSlots value ({ tpl: 'Root/47#1' }) or the key itself. The function
// also carries `children( finder )` (the inventory records of the element's children, in document order) and
// `element( finder )` (the element's own record), which laysOutItems asks for.
export function draftParents( inventory ) {
	const rows = inventory?.elements ?? [];
	const parent = new Map( rows.map( ( e ) => [ e.key, e.parentKey ] ) );
	const byKey = new Map( rows.map( ( e ) => [ e.key, e ] ) );
	const kids = new Map();
	rows.forEach( ( e ) => kids.set( e.parentKey, [ ...( kids.get( e.parentKey ) ?? [] ), e ] ) );
	const keyOf = ( finder ) => finder?.tpl ?? finder;
	return Object.assign( ( finder ) => parent.get( keyOf( finder ) ), {
		children: ( finder ) => kids.get( keyOf( finder ) ) ?? [],
		element: ( finder ) => byKey.get( keyOf( finder ) ),
	} );
}

// The properties that distribute every laid-out child of a box along its axis: read from a box that may lay out more than
// the part's children, they are not the part's.
const DISTRIBUTION = [ 'justify-content', 'align-content' ];

// Whether every child of the draft element `own` has the tag of the one targeted item's element, and their number is the
// count the read gave at every width in `checked` where the element is drawn (`drawn( w )`; a width that draws nothing has
// no children to count).
function alikeChildren( { parentOf, own, item, checked, count, drawn } ) {
	const kids = parentOf.children?.( own ) ?? [];
	const tag = parentOf.element?.( item?.finder )?.tag;
	const shown = checked.filter( drawn );
	return !! tag && kids.length > 0 && kids.every( ( k ) => k.tag === tag ) && shown.length > 0 && shown.every( ( w ) => count( w ) === kids.length );
}

// Whether the read element lays out the part's items when the draft draws each item as one element and the block wraps it
// (the draft's <nav> lays out its links, where the block puts each link in an item inside its bar): the draft has no
// element of its own at `home` (laysOutPart asks); the targets whose element is a child of the read element's sit under `home` in two or more
// of its items (each its own first step below `home`), each box inside the read element's box at every width read; and no
// target outside `home` is a child of the read element. One targeted item is enough when the draft shows it stands for
// them all: every child of the read element has the item's tag and their count is the read's `layoutChildren` at every
// width read (a skeleton that names one link of five). parentOf: lib/fill-part-pairing.mjs::draftParents.
function laysOutItems( { readSlot, home, prop, targets, readAt, parentOf } ) {
	const self = targets.find( ( t ) => ( t.slot ?? '' ) === readSlot );
	if ( ! parentOf || ! self?.finder || DISTRIBUTION.includes( prop ) ) {
		return false;
	}
	const own = self.finder.tpl ?? self.finder;
	const children = targets.filter( ( t ) => t !== self && t.finder && parentOf( t.finder ) === own );
	const under = ( t ) => LOOSE( t.slot ?? '' ).startsWith( `${ home } > ` );
	const depth = home.split( ' > ' ).length;
	const items = new Set( children.filter( under ).map( ( t ) => String( t.slot ).split( ' > ' ).slice( 0, depth + 1 ).join( ' > ' ) ) );
	if ( items.size < 1 || children.some( ( t ) => ! under( t ) ) ) {
		return false;
	}
	const checked = WIDTHS.filter( ( w ) => readAt( self.id, w )?.rect && ! readAt( self.id, w ).missing );
	if ( items.size < 2 && ! alikeChildren( { parentOf, own, item: children[ 0 ], checked, count: ( w ) => readAt( self.id, w ).layoutChildren, drawn: ( w ) => readAt( self.id, w ).rect.w > 0 && readAt( self.id, w ).rect.h > 0 } ) ) {
		return false;
	}
	const inside = ( a, b ) => a.x >= b.x - 1 && a.y >= b.y - 1 && a.x + a.w <= b.x + b.w + 1 && a.y + a.h <= b.y + b.h + 1;
	return checked.length > 0 && checked.every( ( w ) => children.map( ( t ) => readAt( t.id, w ) ).filter( ( r ) => r && ! r.missing && r.rect && ( r.rect.w > 0 || r.rect.h > 0 ) ).every( ( r ) => inside( r.rect, readAt( self.id, w ).rect ) ) );
}

// Whether the draft element read at `readSlot` lays out the children the block draws inside the part at `home`: the part
// sits inside the read element, the draft has no element of its own for it (no target at `home`), and the node's targets
// directly under `home` are the read element's laid-out children at every width it is read (as many as its
// `layoutChildren`, each box inside its box), or, given the draft's parents (`parentOf`), the read element's children are
// the part's items (laysOutItems). targets: the node's skeleton targets; readAt( id, width ): a target's read.
export function laysOutPart( { readSlot, home, prop = null, targets = [], readAt = () => null, parentOf = null } ) {
	const own = LOOSE( readSlot );
	if ( ! String( home ).startsWith( `${ own ? `${ own } > ` : '' }` ) || home === own || targets.some( ( t ) => LOOSE( t.slot ?? '' ) === home ) ) {
		return false;
	}
	if ( laysOutItems( { readSlot, home, prop, targets, readAt, parentOf } ) ) {
		return true;
	}
	const kids = targets.filter( ( t ) => {
		const rest = LOOSE( t.slot ?? '' ).slice( home.length );
		return LOOSE( t.slot ?? '' ).startsWith( `${ home } > ` ) && ! rest.slice( 3 ).includes( ' > ' );
	} );
	const self = targets.find( ( t ) => ( t.slot ?? '' ) === readSlot );
	if ( ! kids.length || ! self ) {
		return false;
	}
	const inside = ( a, b ) => a.x >= b.x - 1 && a.y >= b.y - 1 && a.x + a.w <= b.x + b.w + 1 && a.y + a.h <= b.y + b.h + 1;
	const checked = WIDTHS.filter( ( w ) => {
		const r = readAt( self.id, w );
		return r && ! r.missing && r.rect && Number.isInteger( r.layoutChildren );
	} );
	return checked.length > 0 && checked.every( ( w ) => {
		const box = readAt( self.id, w );
		const shown = kids.map( ( t ) => readAt( t.id, w ) ).filter( ( r ) => r && ! r.missing && r.rect && ( r.rect.w > 0 || r.rect.h > 0 ) );
		return shown.length === box.layoutChildren && shown.every( ( r ) => inside( r.rect, box.rect ) );
	} );
}

// The slots a property placing children is asked of, the parts that hold the read element's own children first (laysOutPart: the
// draft's <nav> lays out the links the block draws inside its bar). Without that order the first part calibration lists with a
// setting for the property takes the value: the menu's 2px gap landed on the bars of its burger icon.
export function childHoldersFirst( slots, { readSlot, prop, targets = [], readAt = () => null, parentOf = null } ) {
	if ( ! CHILD_LAYOUT.includes( prop ) || slots.length < 2 ) {
		return slots;
	}
	const holds = slots.map( ( slot ) => laysOutPart( { readSlot, home: LOOSE( slot ), prop, targets, readAt, parentOf } ) );
	return [ ...slots.filter( ( _, i ) => holds[ i ] ), ...slots.filter( ( _, i ) => ! holds[ i ] ) ];
}

// The properties that switch a box's layout mode: the mode of the element read is that element's own, so a block's root or
// wrapper setting for one is written only from the root's own element or one calibration measured the setting painting.
const LAYOUT_MODE = [ 'display' ];

// Whether the site look's render of the setting's values (`discovered`) changed a layout mode on the element at `readSlot` and not on the
// block's root: a tile group's row setting lays out the box that holds the tiles, whatever other property its record places on the root.
// A part below a root the setting also switches changes with the root (a flex row's children become blocks) and is not its part.
function paintsItByValue( cal, attr, prop, readSlot ) {
	const at = LOOSE( readSlot );
	const slots = LAYOUT_MODE.includes( prop ) ? ( cal?.discovered?.[ attr ]?.[ prop ]?.slots || [] ).map( LOOSE ) : [];
	return '' !== at && ! slots.includes( '' ) && slots.includes( at ) && ! slots.some( ( s ) => at !== s && at.startsWith( `${ s } > ` ) );
}

// Whether calibration measured the setting `attr` itself painting `prop` on the element at `readSlot`, a part below the root
// (its own slot; a part setting calibrated at the root stays rootIsPart's to judge).
function paintsReadElement( cal, attr, prop, readSlot ) {
	const own = cal?.settings?.[ attr ];
	return paintsItByValue( cal, attr, prop, readSlot ) || '' !== LOOSE( readSlot ) && paintedProps( own ).some( ( q ) => q === prop || reachedBy( prop ).includes( q ) ) && [ ...( own.slots || [] ), own.slot ].some( ( s ) => 'string' === typeof s && LOOSE( s ) === LOOSE( readSlot ) );
}

// The padding of an element the draft draws as one box where the block draws it as two: a repeated item (a card) whose padding the
// block paints on a part inside it (cardPadding on the card's overlay) because the item itself has no padding setting. The draft's
// element is that item and the part at once when the draft has no element of its own at the part or between the item and it, and
// every other element the draft pairs below the item (the card's title and subline) sits inside the part in the block. Returns the
// slots of that part (the innermost one a padding setting paints), [] when the read is not such an item. `own` is the item's slot,
// `targets` the node's targets (each { slot }).
const PADDING_PROP = /^padding(-top|-right|-bottom|-left)?$/;
export function contentPartHomes( { cal, own, prop, targets = [] } ) {
	const item = LOOSE( own ?? '' );
	if ( '' === item || ! PADDING_PROP.test( prop ?? '' ) ) {
		return [];
	}
	const painting = Object.values( cal?.settings || {} ).filter( ( s ) => ! s.state && paintedProps( s ).some( ( q ) => PADDING_PROP.test( q ) ) );
	const slotsOf = ( s ) => ( s.slots?.length ? s.slots : [ s.slot ] ).filter( ( p ) => 'string' === typeof p ).map( LOOSE );
	if ( painting.some( ( s ) => slotsOf( s ).includes( item ) ) ) {
		return [];
	}
	const below = targets.map( ( t ) => LOOSE( t.slot ?? '' ) ).filter( ( t ) => t.startsWith( `${ item } > ` ) );
	if ( ! below.length ) {
		return [];
	}
	const holding = [ ...new Set( painting.flatMap( slotsOf ).filter( ( p ) => p.startsWith( `${ item } > ` ) && ! p.includes( '::' ) && ! targets.some( ( t ) => LOOSE( t.slot ?? '' ) === p ) && below.every( ( t ) => t.startsWith( `${ p } > ` ) ) ) ) ];
	// The innermost part: the box that holds the content itself, not an outer part (the image's wrapper) that holds it too.
	const inner = holding.filter( ( p ) => ! holding.some( ( q ) => q.startsWith( `${ p } > ` ) ) );
	// As the calibration spells them, the copy under this item first (a repeated item's own `:nth-of-type(n)` step).
	const raw = painting.flatMap( ( s ) => ( s.slots?.length ? s.slots : [ s.slot ] ) ).filter( ( p ) => 'string' === typeof p );
	return inner.map( ( p ) => raw.find( ( r ) => LOOSE( r ) === p && r.startsWith( `${ own } > ` ) ) ?? raw.find( ( r ) => LOOSE( r ) === p ) ?? p );
}

// The targets whose own draft element states `prop` at any width. A target the route derived for a box around a drawing
// (lib/part-derive.mjs, `wrapper`) reads an element the draft leaves unsized: it claims no size of that box. Each comes with `sizes`,
// the px its element is drawn at on that axis at each width (readAt: ( id, width ) => the read).
export const statesSize = ( targets, prop, declared, readAt = () => null ) => targets
	.filter( ( t ) => Object.values( declared ?? {} ).some( ( at ) => ! /^(auto)?$/.test( String( at?.[ t.id ]?.[ prop ] ?? '' ).trim() ) ) )
	.map( ( t ) => ( { ...t, sizes: Object.fromEntries( WIDTHS.map( ( w ) => [ w, parseFloat( readAt( t.id, w )?.styles?.[ prop ] ) ] ).filter( ( [ , px ] ) => Number.isFinite( px ) ) ) } ) );

// The size of an element the block draws filling a box of its own: the svg at 100% of its icon box, the initials at 100% of the avatar.
// The setting sizes the box and the element follows it, so the draft's one element (the icon alone) is the box too. Returns the slot of
// the nearest box above `own` whose size on that axis a setting paints, every step up to it measured at 100% of the one above, or []
// when a setting paints the element itself, when the draft sizes an element of its own on the way, or when a step does not fill its box.
// Written on the element alone (a rule on the svg), the box keeps its own size round it: an 18px icon in a 24px box made the basket
// button 4px wider than the draft's. Where several elements fill one box at different sizes (a menu button's two 22px lines and its
// 16px one), the box takes the largest and a smaller one keeps a size of its own. `targets`: the node's targets (each { slot }) whose own draft element states
// that size, with the `sizes` it is drawn at (statesSize).
export function filledPartHomes( { cal, own, prop, targets = [] } ) {
	const part = LOOSE( own ?? '' );
	if ( '' === part || part.includes( '::' ) || ! /^(width|height)$/.test( prop ?? '' ) ) {
		return [];
	}
	const slotsOf = ( s ) => ( s.slots?.length ? s.slots : [ s.slot ] ).filter( ( p ) => 'string' === typeof p );
	const sized = Object.values( cal?.settings || {} ).filter( ( s ) => ! s.state && paintedProps( s ).includes( prop ) ).flatMap( slotsOf );
	const painted = ( p ) => sized.some( ( x ) => LOOSE( x ) === LOOSE( p ) );
	const fills = ( p ) => {
		const at = WIDTHS.map( ( w ) => paintAt( cal, p, prop, w )?.value ).filter( ( v ) => undefined !== v );
		return at.length > 0 && at.every( ( v ) => '100%' === String( v ).trim() );
	};
	const mine = targets.find( ( t ) => t.slot === own )?.sizes ?? {};
	const larger = ( t ) => Object.entries( t.sizes ?? {} ).some( ( [ w, px ] ) => px > mine[ w ] + PX_TOL );
	for ( let at = String( own ); ! painted( at ) && fills( at ) && at.includes( ' > ' ); ) {
		at = at.slice( 0, at.lastIndexOf( ' > ' ) );
		if ( targets.some( ( t ) => LOOSE( t.slot ?? '' ) === LOOSE( at ) ) ) {
			return [];
		}
		if ( painted( at ) ) {
			return targets.some( ( t ) => larger( t ) && filledPartHomes( { cal, own: t.slot, prop, targets: targets.map( ( { slot } ) => ( { slot } ) ) } ).includes( at ) ) ? [] : [ at ];
		}
	}
	return [];
}

// The writes that carry a value: a unit written beside its value (xUnit with x) follows that value and is not judged alone.
const valueWrites = ( writes ) => ( writes ?? [] ).filter( ( w ) => ! ( /Unit$/.test( w.attr ) && writes.some( ( o ) => o.attr + 'Unit' === w.attr ) ) );

// The slots a read is asked of again once the parts of refused writes are left out, or null when asking again changes nothing.
// writes: the resolved writes; at: the slot they were answered at; refuses(write): whether the pairing rule (unpairedPart) refuses it.
// Only a read whose every write is refused is asked again (a write that is not refused is the pairing rule's to judge); the element's own
// slot (the first) stays, and at least one slot besides it must be left. A refused setting's part is every slot it paints and every slot it
// only reaches (calibration's `reaches`: a menu link's text, which the link colour setting answers for), except a slot another setting of the
// block paints itself; the slot it was answered at goes too, so a refusal never comes back from the slot it was answered at.
export function slotsWithoutRefused( { slots, writes, at = null, cal, refuses } ) {
	const values = valueWrites( writes );
	const refused = values.filter( refuses );
	if ( ! refused.length || refused.length < values.length ) {
		return null;
	}
	const own = ( s ) => ( s?.slots ?? [ s?.slot ] ).filter( ( p ) => 'string' === typeof p ).map( LOOSE );
	const painted = new Set( Object.values( cal?.settings ?? {} ).flatMap( own ) );
	const reached = refused.flatMap( ( w ) => ( cal?.settings?.[ w.attr ]?.reaches ?? [] ).filter( ( p ) => 'string' === typeof p ).map( LOOSE ) ).filter( ( p ) => ! painted.has( p ) );
	const gone = new Set( [ ...refused.flatMap( ( w ) => own( cal?.settings?.[ w.attr ] ) ), ...reached, ...( 'string' === typeof at ? [ LOOSE( at ) ] : [] ) ] );
	const kept = slots.filter( ( p, i ) => 0 === i || ! gone.has( LOOSE( p ) ) );
	return kept.length > 1 && kept.length < slots.length ? kept : null;
}

// A read answered by a setting the pairing rule refuses, asked again until a setting it does not refuse answers, the read is equal on
// the slots left, or no slot is left to take out (slotsWithoutRefused). res: the answer (resolveProperty's); slots: the slots it was asked of;
// ask(slots): the answer asked of those slots. A gap, or an answer that is no write, ends the asking and the answer stands as it was.
export function reaskWithoutRefused( { res, slots, cal, refuses, ask } ) {
	let now = res;
	let asked = slots;
	// Each asking takes at least one slot out, so there are never more askings than slots.
	for ( let pass = 0; pass < slots.length && 'written' === now.status; pass++ ) {
		const left = slotsWithoutRefused( { slots: asked, writes: now.writes, at: now.slot, cal, refuses } );
		const next = left && ask( left );
		if ( ! next || 'gap' === next.status ) {
			break;
		}
		now = next;
		asked = left;
	}
	// Every other slot's setting refused: the read's own slot, asked alone, may hold the value already.
	if ( 'written' === now.status && valueWrites( now.writes ).every( ( w ) => refuses( w ) ) ) {
		const own = ask( slots.slice( 0, 1 ) );
		return 'equal' === own.status ? own : now;
	}
	return now;
}

// Whether the skeleton names the element at `readSlot` at the slot `home` too (one finder for both).
function namedAsBoth( targets, readSlot, home ) {
	const self = targets.find( ( t ) => ( t.slot ?? '' ) === readSlot );
	return Boolean( self?.finder ) && targets.some( ( t ) => t !== self && LOOSE( t.slot ?? '' ) === home && JSON.stringify( t.finder ?? null ) === JSON.stringify( self.finder ) );
}

// Why a write of `attr` read from the element at `readSlot` does not belong to the part the setting paints, or null when
// it does. prop: the property written; value: the written text (named in the reason); targets and readAt: the node's
// targets and their reads, for a property that places children (laysOutPart). A setting on the root or wrapper (no part)
// takes any read, except a layout mode (LAYOUT_MODE) read from an element below the root when calibration measured the setting
// painting the root: a reviewer avatar's `display: flex` would make the whole block a flex row. A setting calibrated at a part
// (a post grid's `layout` at its inner list) is not this rule's.
export function unpairedPart( { db, block, cal, attr, readSlot, prop, value, targets = [], sizers = targets, readAt = () => null, parentOf = null, mixed = false } ) {
	const row = attrsFor( db, block ).find( ( r ) => r.attr_name === attr );
	const element = row?.css_element;
	if ( ! element || 'wrapper' === element ) {
		return LAYOUT_MODE.includes( prop ) && '' !== LOOSE( readSlot ) && '' === LOOSE( cal?.settings?.[ attr ]?.slot ?? '-' ) && ! paintsReadElement( cal, attr, prop, readSlot )
			? `unpaired-part: ${ attr } paints the root of ${ block }, but ${ prop } ${ value } was read from "${ readSlot }", an element below the root: its layout mode is that element's own and never the block's (calibration did not measure ${ attr } painting it); a value from another box is never written`
			: null;
	}
	if ( anotherPartsPlace( db, block, cal, element, readSlot ) ) {
		return `unpaired-part: ${ attr } paints the ${ element } part, but ${ prop } ${ value } was read from "${ readSlot }", another part's own place; a value from another box is never written`;
	}
	const home = partHome( db, block, cal, element, attr ) ?? loneHome( cal, attr, prop );
	if ( null === home || LOOSE( readSlot ) === home ) {
		return null;
	}
	// A form field's own element is its control, and its label is a box of its own, read through the label finder (part-locators.json
	// `field-label`: lib/fill-form.mjs, lib/apply-family-form.mjs); only an element the skeleton names as both is read for both.
	if ( 'label' === element && '' === LOOSE( readSlot ) && isFormFieldBlock( block ) && ! namedAsBoth( targets, readSlot, home ) ) {
		return `unpaired-part: ${ attr } paints the label part, but ${ prop } ${ value } was read from the field's own element; the label is read from the draft's label`;
	}
	// The draft's one element is the item and its content part at once (a card whose padding the block paints on the part inside it).
	if ( contentPartHomes( { cal, own: readSlot, prop, targets } ).some( ( h ) => LOOSE( h ) === home ) ) {
		return null;
	}
	// The draft's element is the box the setting sizes: the block draws it filling that box.
	if ( filledPartHomes( { cal, own: readSlot, prop, targets: sizers } ).some( ( h ) => ( cal?.settings?.[ attr ]?.slots ?? [ cal?.settings?.[ attr ]?.slot ] ).some( ( s ) => LOOSE( s ?? '' ) === LOOSE( h ) ) ) ) {
		return null;
	}
	// Calibration measured the setting itself painting the read element, a part below the root (its own slot; a part setting
	// calibrated at the root stays rootIsPart's to judge): the element is the setting's part,
	// whatever the other settings the DB ties to the same part name paint (an icon trigger's corners on the trigger button,
	// where the icon's colour paints its glyph layer).
	if ( paintsReadElement( cal, attr, prop, readSlot ) ) {
		return null;
	}
	// The skeleton names the read element at the setting's own part too (a text box that is the field block's root and its input part).
	if ( namedAsBoth( targets, readSlot, home ) ) {
		return null;
	}
	// An inherited property the setting's own value reached the read element with (calibration's `reaches`, the elements that
	// carried the marker) is the same value on both.
	if ( INHERITED.includes( prop ) && ( cal?.settings?.[ attr ]?.reaches || [] ).includes( readSlot ) ) {
		return null;
	}
	// A property placing children, read from the draft element that lays out the children the part holds.
	if ( CHILD_LAYOUT.includes( prop ) && laysOutPart( { readSlot, home, prop, targets, readAt, parentOf } ) ) {
		return null;
	}
	// The draft's one element is the block's root and this part at once.
	if ( rootIsPart( { db, block, cal, attr, readSlot, prop, value, home, targets, mixed } ) ) {
		return null;
	}
	// The same box: equal default paint at every width where both elements render. At a width where either element, or an
	// ancestor in the block, is display:none, its computed value is the declared one (a bar's `100%`), not a measurement.
	// Two elements that each show the property's initial value, which the block's stylesheet sets on neither, are only two
	// unstyled boxes (a row link and the expander circle inside it, both at `justify-content: normal`): that is no evidence.
	const at = ( slot ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, defaultPaint( cal, slot, w, prop ) ] ) );
	const here = at( readSlot );
	const part = at( home );
	const shown = WIDTHS.filter( ( w ) => rendered( cal, readSlot, w ) && rendered( cal, home, w ) );
	// A gap's initial `normal` is kept as 0px in the default paint (lib/fill-prop.mjs::defaultPaint): a menu and its burger icon that
	// both set no gap are two unstyled boxes too.
	const isInitial = ( v ) => v === initialOf( prop ) || ( /gap$/.test( prop ) && '0px' === v );
	const unstyled = ( w ) => isInitial( String( here[ w ] ).trim() ) && ! [ readSlot, home ].some( ( s ) => calibratedContext( cal, s, w )?.own?.includes( prop ) );
	// No shown width (every() of none) is unstyled at every width, so it pairs nothing.
	if ( shown.every( ( w ) => undefined !== here[ w ] && here[ w ] === part[ w ] ) && ! shown.every( unstyled ) ) {
		return null;
	}
	return `unpaired-part: ${ attr } paints the ${ element } part (calibrated at "${ home }"), but ${ prop } ${ value } was read from "${ readSlot }", an element the draft does not pair to that part (calibration measured a different ${ prop } on each); a value from another box, a percentage included, is never written`;
}

// Whether a read of `prop` (draft: { width: value }) states nothing at any width it was read: every value is the property's
// initial one (an aspect-ratio of `auto`, a radius of `0px`), which an element shows whether or not the draft chose it, so
// beside another element's stated value of the same setting it is no evidence (lib/fill-resolve-element.mjs::ownerKeeps).
// A shorthand with no initial value of its own is judged by its first longhand's.
export function statesInitialOnly( prop, draft ) {
	const initial = initialOf( prop ) ?? initialOf( longhandsOf( prop )[ 0 ] ?? '' );
	const values = Object.values( draft || {} );
	const zero = /^0(?:\.0+)?(?:px|em|rem|%)?(?:\s+0(?:\.0+)?(?:px|em|rem|%)?)*$/;
	return null !== initial && values.length > 0 && values.every( ( v ) => undefined !== v && ( sameCanonical( prop, v, initial ) || ( '0' === initial && zero.test( String( v ).trim() ) ) ) );
}

// A slot path's steps, each without a pseudo-element (an element's ::after lies in that element).
const stepsOf = ( slot ) => LOOSE( slot ).split( ' > ' ).map( ( s ) => s.replace( /::[a-z-]+$/, '' ) );

// Whether the draft element read at `readSlot` is the block's root and the part at `home` (the slot the part's other
// settings are calibrated at) at once, so a value read there is the part's. All of:
//   - the element read is the block's root, and the draft has no element of its own at the part (no target at `home`);
//   - no other setting of the block paints `prop` on the root (its css_property covers it, lib/calibrate-props.mjs::longhands):
//     none calibration measured at the root, and none of the root's own DB rows (no css_element, or `wrapper`) that
//     calibration did not measure and the record places at rest on `prop` (one it measured elsewhere, a gradient on the root's
//     ::before ring, paints that box; a row the record places nowhere, a hover mode, paints nothing at rest), so the root's value
//     has no other owner;
//   - the value holds no percentage (it resolves against another containing block on each box), except a gradient ground, whose
//     percentages resolve against the box that paints it, which is the one box when the element is the root and the part at once;
//   - calibration shows the part as the root's own box or the box holding its content: it measured `attr` itself painting
//     the root (a part the block renders only in some modes leaves the setting on the root in the others), or every
//     element it measured in the block (the default paint's elements and each resting setting's slot) lies in a copy of
//     the part or on the path from the root to one, so nothing the block draws sits beside the part. A pseudo-element
//     layer of the root is not shown by nesting: calibration records no box for it; the block's own background layer is the
//     one exception (BACKGROUND_LAYER). For a property that places children (CHILD_LAYOUT) a box calibration shows out of the root's flow takes no part in
//     placing them, so it is left out of the test: a root pseudo-element layer the block positions over the root's box (its settings
//     declare `position` and an inset on it: a border ring, a mask), and an element whose default paint is absolutely positioned (a
//     background image or SVG ground); and an inherited property (a font weight, a colour) read at the root is the
//     value the words part inherits whatever sits beside it, unless another part of the block that paints the same property has its own
//     draft element, or a setting that paints it reaches that element (an icon list's item size reaches the link the draft styles);
//   - no word drawn in the element differs on an inherited property (`mixed`, lib/fill-read-collect.mjs `mixedText`), unless
//     calibration measured the setting at the root.
export function rootIsPart( { db, block, cal, attr, readSlot, prop, value, home, targets = [], mixed = false } ) {
	const gradient = 'background-image' === prop && /gradient\(/.test( String( value ?? '' ) );
	if ( '' !== LOOSE( readSlot ) || ! home || ( ! gradient && /%/.test( String( value ?? '' ) ) ) || targets.some( ( t ) => LOOSE( t.slot ?? '' ) === home ) ) {
		return false;
	}
	const rows = attrsFor( db, block ).filter( ( r ) => ! r.css_state );
	const slotOf = ( name ) => ( 'string' === typeof cal?.settings?.[ name ]?.slot ? LOOSE( cal.settings[ name ].slot ) : null );
	const paints = ( r ) => rowPaints( r, prop );
	const placed = placedAtRest( db, block );
	const onRoot = ( r ) => ( null === slotOf( r.attr_name ) ? ( ! r.css_element || 'wrapper' === r.css_element ) && placed.some( ( p ) => p.setting === r.attr_name && rowPaints( { css_property: p.props.join( ',' ) }, prop ) ) : '' === slotOf( r.attr_name ) );
	if ( rows.some( ( r ) => r.attr_name !== attr && paints( r ) && onRoot( r ) ) ) {
		return false;
	}
	if ( '' === slotOf( attr ) ) {
		return true;
	}
	// The words drawn in the element differ on the property, so the root read is one part's value: no other part takes it.
	if ( mixed ) {
		return false;
	}
	// The words part inherits what the root reads, whatever else the block draws beside it: no other part of the block that paints
	// the property has an element of its own in the draft to hold another value.
	if ( INHERITED.includes( prop ) && null !== slotOf( attr ) && ! targets.some( ( t ) => '' !== LOOSE( t.slot ?? '' ) && paintsProp( cal, rows, LOOSE( t.slot ), prop ) ) && ! onlyOthersReach( cal, rows, targets, prop, attr ) ) {
		return true;
	}
	const lifted = CHILD_LAYOUT.includes( prop );
	// A part the block draws only once some setting is set (a layer's picture, which a layer holding words has none of) takes no part
	// in placing the children of the part that holds them (the record's `conditionalParts`).
	const optional = lifted ? Object.keys( cal?.conditionalParts || {} ).map( LOOSE ) : [];
	const isOptional = ( s ) => optional.some( ( o ) => o === s || o.endsWith( ` > ${ s }` ) );
	const everywhere = [ ...Object.keys( cal?.elements || {} ).map( LOOSE ), ...rows.map( ( r ) => slotOf( r.attr_name ) ).filter( ( s ) => null !== s ) ].filter( ( s ) => '' !== s );
	const measured = everywhere.filter( ( s ) => ! ( lifted && outOfFlow( cal, s ) ) && ! isOptional( s ) );
	// A pseudo-element of the root is a layer of the root's box, not a box holding its content: nesting cannot show what it covers.
	// The block's own background layer is the one layer known to cover the root: the framework names it `background`
	// (includes/helpers-tokens.php::sgs_block_background_layer_css paints it as the root's `::after` at inset 0 behind its
	// content, so a text gradient on the root cannot clip it), and the setting's effects show the layer over the root's box (layerCoversRoot).
	const part = stepsOf( home );
	if ( '' === part.join( '' ) ) {
		const effects = ( cal?.settings?.[ attr ]?.effects || [] ).map( String );
		return BACKGROUND_LAYER === attrsFor( db, block ).find( ( r ) => r.attr_name === attr )?.css_element && layerCoversRoot( effects, home );
	}
	const inPart = ( s ) => {
		const steps = stepsOf( s );
		return steps.some( ( _, i ) => part.every( ( step, j ) => steps[ i + j ] === step ) );
	};
	// Every other box is out of the children's flow or optional: the root and the part are the one box.
	if ( 0 === measured.length && everywhere.some( inPart ) ) {
		return true;
	}
	return measured.length > 0 && measured.every( ( s ) => inPart( s ) || measured.some( ( d ) => d.startsWith( `${ s } > ` ) && inPart( d ) ) );
}

// Whether calibration shows the box at `slot` out of the root's flow: a pseudo-element layer of the root drawn over it, or an element
// (or one inside it) whose default paint is `position: absolute` or `fixed` at every width it measured (a background image or
// an SVG ground the block lays behind its content), so it takes no part in placing the root's children.
function outOfFlow( cal, slot ) {
	if ( layerOverRoot( cal, slot ) ) {
		return true;
	}
	const steps = slot.split( ' > ' );
	const byLoose = Object.fromEntries( Object.entries( cal?.elements || {} ).map( ( [ k, v ] ) => [ LOOSE( k ), v ] ) );
	return steps.some( ( _, i ) => {
		const tiers = Object.values( byLoose[ steps.slice( 0, i + 1 ).join( ' > ' ) ] || {} );
		return tiers.length > 0 && tiers.every( ( paint ) => [ 'absolute', 'fixed' ].includes( paint?.position ) );
	} );
}

// The settings the record places on the root's pseudo-element layer `slot` (`::before`) as a box over the root: one of them declares
// `position` and an inset on it (a ring or a mask drawn at inset 0), so the layer is out of flow and places no child.
function layerOverRoot( cal, slot ) {
	if ( ! /^::[a-z-]+$/.test( slot ) ) {
		return false;
	}
	const effects = Object.values( cal?.settings || {} ).filter( ( c ) => ( c.slots || [ c.slot ] ).some( ( p ) => 'string' === typeof p && LOOSE( p ) === slot ) ).flatMap( ( c ) => ( c.effects || [] ).map( String ) );
	const has = ( p ) => effects.includes( `${ slot }|${ p }` );
	return has( 'position' ) && ( has( 'inset' ) || [ 'top', 'right', 'bottom', 'left' ].every( has ) );
}

// Whether a setting calibrated at `slot` paints `prop` there (another part of the block with a value of its own for it): by the
// property the calibration recorded, or by the framework row's css_property where the record names none.
const paintsProp = ( cal, rows, slot, prop ) => Object.entries( cal?.settings || {} ).some( ( [ name, c ] ) => ( c.slots || [ c.slot ] ).some( ( p ) => 'string' === typeof p && LOOSE( p ) === slot )
	&& ( paintedProps( c ).includes( prop ) || rows.some( ( r ) => r.attr_name === name && rowPaints( r, prop ) ) ) );

// Whether a setting that paints `prop` reaches an element the draft styles below the root and `attr` is neither that setting nor a part
// above it: an icon list's item size reaches the link the draft styles (and the item sits above the text element that does for the
// line height), so the link row's size is the item's, never the list heading's or an item description's, which sit beside it (EC-283).
function onlyOthersReach( cal, rows, targets, prop, attr ) {
	const read = targets.map( ( t ) => LOOSE( t.slot ?? '' ) ).filter( ( s ) => '' !== s );
	const slotsOf = ( c ) => ( c.slots || [ c.slot ] ).filter( ( p ) => 'string' === typeof p ).map( LOOSE );
	const paintsAt = ( name, c ) => paintedProps( c ).includes( prop ) || rows.some( ( r ) => r.attr_name === name && rowPaints( r, prop ) );
	const painting = Object.entries( cal?.settings || {} ).filter( ( [ name, c ] ) => paintsAt( name, c ) );
	const reaching = painting.filter( ( [ , c ] ) => ( c.reaches || [] ).some( ( p ) => 'string' === typeof p && read.includes( LOOSE( p ) ) ) );
	const mine = painting.find( ( [ name ] ) => name === attr )?.[ 1 ];
	const above = ( upper, lower ) => upper === lower || lower.startsWith( `${ upper } > ` );
	return read.length > 0 && reaching.length > 0 && ! reaching.some( ( [ name, c ] ) => name === attr || ( mine && slotsOf( mine ).some( ( u ) => slotsOf( c ).some( ( l ) => above( u, l ) ) ) ) );
}

// The record's resting placements of a block's settings (`setting_placements`: the setting, and the properties it paints on a part in
// no state), read once per database and block.
const restPlacements = new WeakMap();
function placedAtRest( db, block ) {
	if ( ! db?.prepare ) {
		return [];
	}
	const byBlock = restPlacements.get( db ) ?? restPlacements.set( db, new Map() ).get( db );
	if ( ! byBlock.has( block ) ) {
		const parse = ( v ) => {
			try {
				return JSON.parse( v ?? '[]' );
			} catch {
				return [];
			}
		};
		byBlock.set( block, db.prepare( 'SELECT setting, props, state FROM setting_placements WHERE block_slug = ?' ).all( block ).filter( ( r ) => ! r.state ).map( ( r ) => ( { setting: r.setting, props: parse( r.props ) } ) ) );
	}
	return byBlock.get( block );
}

// Whether a framework DB row's css_property covers `prop` (as listed, or as one of its longhands).
const rowPaints = ( r, prop ) => !! r.css_property && ( r.css_property.split( ',' ).map( ( p ) => p.trim() ).includes( prop ) || longhands( r.css_property ).includes( prop ) );

// Whether the draft element read at the block's root is the part at `home` for `prop`: a resting setting calibrated at `home`
// paints `prop` and the root read pairs with it (rootIsPart). The resolver asks it before it judges a root read equal to the
// root's own default (lib/fill-prop.mjs::resolveProperty, `rootPart`): the clone shows the value on the part, so the part's
// default is the one the draft's value is compared with (an icon disc's ring colour against the shape's ring, not the root's
// unpainted border colour).
export function rootPartFor( { db, block, cal, prop, value, home, targets = [], mixed = false } ) {
	const at = LOOSE( home ?? '' );
	return attrsFor( db, block ).some( ( r ) => ! r.css_state && rowPaints( r, prop ) && 'string' === typeof cal?.settings?.[ r.attr_name ]?.slot && LOOSE( cal.settings[ r.attr_name ].slot ) === at && rootIsPart( { db, block, cal, attr: r.attr_name, readSlot: '', prop, value, home: at, targets, mixed } ) );
}

// Whether a setting's effects show its root pseudo-element layer `home` drawn over the root's whole box: a measured width and
// height (browser calibration's form), or the setting record's form, the declarations that place it there: the layer is
// absolutely positioned (`position`) at an inset on every side (`inset`, or `top`, `right`, `bottom` and `left`) and the root
// is positioned (`|position`), so the root is the layer's containing block. The record lists the properties a setting
// declares, not their values; the framework's background layer declares `inset: 0` (sgs_block_background_layer_css).
export function layerCoversRoot( effects, home ) {
	const has = ( p ) => effects.includes( `${ home }|${ p }` );
	if ( has( 'width' ) && has( 'height' ) ) {
		return true;
	}
	const inset = has( 'inset' ) || [ 'top', 'right', 'bottom', 'left' ].every( has );
	return inset && has( 'position' ) && effects.includes( '|position' );
}

// Whether the element at `slot` renders at width `w` on the calibration page: neither it nor an ancestor in the block is
// display:none in calibration's default paint (an unread display counts as rendered).
export function rendered( cal, slot, w ) {
	const steps = String( slot ).split( ' > ' );
	const paths = [ '', ...steps.map( ( _, i ) => steps.slice( 0, i + 1 ).join( ' > ' ) ) ].filter( ( x, i, all ) => all.indexOf( x ) === i );
	return paths.every( ( p ) => 'none' !== defaultPaint( cal, p, w, 'display' ) );
}
