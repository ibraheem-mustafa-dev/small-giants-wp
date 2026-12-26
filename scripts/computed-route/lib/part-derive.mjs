// The one deriver (Spec 48 FR-48-6, FR-48-60 to FR-48-62, FR-48-87): which draft element a part of a block is read at when no
// draftSlots finder names it. `deriveTargets` is its entry, run once by fill.mjs over the surface's nodes: the draft elements the
// client's shop parts record locates (lib/part-derive-shop.mjs) first, then the elements the block's own markup places by
// structure inside the node's draft element (`deriveSlotTargets`, below), so one slot is read at one element whichever finder
// names it. The part of a shop block no hand locator names is found on the finished page's own markup by
// lib/part-derive-live.mjs (the shop look, part-look.mjs); the in-page finders are lib/part-derive-finders.mjs. All three are
// re-exported here: this is the only module a caller imports. A calibrated part of a block that no draftSlots finder names is read
// at the draft element the block's own markup places it at, found by structure inside the node's draft element, never by a name or
// a hand list. Kinds, each from the block's setting record (its calibrated element paths) and the draft:
//   graphic  a slot whose element is a drawing or a picture (its path ends in `svg` or `img`, or the look records that tag
//            for it), or a wrapper that only sizes one (every setting calibrated there paints a size, and its only element
//            child is such a slot): the one drawing the
//            node's draft element holds outside every other node's element. A slot inside a repeated item of the block (a step
//            with :nth-of-type before its last) is the first of the draft's drawings when they are all copies of one template
//            element (the caret every submenu item draws).
//   wrapper  a painted slot whose only element child is a drawing (the caret's turning, half-faded box round its svg): the
//            drawing's parent in the draft, when that parent holds the drawing alone inside the node's element.
//   band     the block's content band (`cal.contentBand`, the element its children sit in) where the look does not hold it as
//            the root's box: the nearest draft element holding every child node's element, when it lies inside the node's own.
//   host     for a block with no band setting, the element of its own markup its children render in (in the look, the last
//            own element before another block's root): the nearest draft element holding every child node's element when it lies
//            inside the node's own; when the children sit directly in the node's own element (the draft draws root and host
//            as one box), that element, its read dropping every property a root setting paints and keeping only the properties
//            a host setting paints, so each is written once and a property no setting of the host paints stays the root's.
//   holder   a part of the block's own markup that lays out other parts a finder reads (the grid a field's tiles sit in): a
//            calibrated slot with two or more direct child slots read at exact draft elements, read at the nearest draft element
//            holding them all when it lies inside the node's own (one read part says nothing of what lays it out). Where that is the node's own
//            element (the draft draws root and holder as one box), the holder's read drops what a root setting paints and the
//            root's read drops what only the holder's settings paint, so each property is written once, by its own part.
//   child-wrap  the element a block draws round each child block (a tab's panel), where the draft draws none: the child elements
//            sit directly in the block's own element and it has no padding, so the wrapper is read there for its padding alone
//            (`only`), and the block's default padding round each child is not left in place.
//   marker   a part of a form block's own markup that draws a mark beside a field's label (the required star, the optional tag:
//            rules.formMarks in data/skeleton-decisions.json): the draft's shown leaf element, in a label or beside a control, whose
//            words are the mark's own (the rule's pattern), found by what it says and where it sits, never by a class. Its margins
//            are dropped from the read: the gap before a mark is spacing as well as margin, so the form pass measures it
//            (lib/fill-form-behaviour.mjs::requiredMarkWrites) and writes the form's one gap setting.
//   item-text  a repeated item's text part (`.x__step:nth-of-type(2) > .x__title`) that no finder names, whose item field (the node's
//            list setting, `steps: [ { title } ]`) is the words the draft's item element holds as its own bare text beside child
//            elements (a step `<li>` with the number in a span and the title typed after it): that item element, read for text
//            properties alone (`only`: font, size, weight, line height, letter spacing, case and colour), since a full read of
//            the item would turn its padding, border and gap into the title part's settings.
//   own-part  a text part of the block the node's own draft element is: the element prints the words of a text setting (`number`) whose
//            part is not the root, while the node's other text parts (`label`) are each read at an element of their own (a stat's
//            label beside its number, absorbed into the counter). The part's text look is read at the node's own element, for text
//            properties alone (`only`), so the root no longer carries a type the part draws (lib/fill-shared-element.mjs::rootDefersTo).
// A slot some finder already reads is left alone, and each derived target is listed with its kind for the report.
import { LOOSE } from './resolve.mjs';
import { calSameBox } from './fill-same-box.mjs';
import { finderKind } from './fill-skeleton.mjs';
import { longhandsOf, paintedProps } from './css-families.mjs';
import { markRules } from './fill-form-behaviour.mjs';
import { attrRow, openDb } from './db.mjs';
import { partElementSlots } from './skeleton-part-slots.mjs';
import { partName } from './skeleton-part-content.mjs';
import { GRAPHIC_TAGS, graphicFinder, markFinder, wrapperFinder } from './part-derive-finders.mjs';
import { shopPartTargets } from './part-derive-shop.mjs';
import { calibrationForNode } from './paint-state.mjs';
import { withEveryPart } from './setting-record.mjs';
import { ITEM_LAYOUT } from './fill-shared-element.mjs';

export * from './part-derive-finders.mjs';
export * from './part-derive-shop.mjs';
export * from './part-derive-live.mjs';

// What an own-words text part reads from the element it shares with other parts: the text's look only.
export const TEXT_ONLY = [ 'color', 'font-family', 'font-size', 'font-style', 'font-weight', 'line-height', 'letter-spacing', 'text-transform' ];
const ITEM_PART = /^(.*:nth-of-type\((\d+)\)) > \.[a-z0-9-]+__([a-z0-9-]+)$/i;
const fold = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim();
const STEP = ' > ';
const steps = ( p ) => ( '' === p ? [] : String( p ).split( STEP ) );
const tagOf = ( step ) => /^([a-z][a-z0-9-]*)/.exec( step ?? '' )?.[ 1 ] ?? null;
// The tag of the element at a path: the path's last step names it, else the look records it (`_tag`, the same at every
// width), so a drawing the markup marks by a class alone (`.sgs-whatsapp-cta__icon`, an svg) is still a drawing.
const elementTag = ( cal, p ) => tagOf( steps( p ).at( -1 ) ) ?? Object.values( cal?.elements?.[ p ] || {} ).find( ( v ) => v?._tag )?._tag?.toLowerCase() ?? null;
const SIZE = /^(width|height|min-width|min-height|max-width|max-height)$/;
// What a shared holder's read keeps beside the layout it names: the element's display and how it lays its parts out.
const LAYOUT_CONTEXT = [ 'display', 'flex-direction', 'flex-wrap', 'grid-template-columns', 'grid-template-rows', 'direction', 'column-count', 'column-width' ];
const GLYPH_SIZE = 'font-size';

// Whether the inventory element `key` holds a drawing (an svg or an img) anywhere below it: a glyph drawn as a character holds none.
export function holdsDrawing( m, key ) {
	const below = ( k ) => m.kids( m.byKey[ k ] ).some( ( c ) => GRAPHIC_TAGS.includes( c.tag ) || below( c.key ) );
	return !! m.byKey[ key ] && below( key );
}

// The block's element paths a setting is calibrated at (no pseudo-element, which no draft element is).
function slotsOf( cal ) {
	const out = new Set();
	for ( const s of Object.values( cal?.settings || {} ) ) {
		for ( const p of s.slots?.length ? s.slots : [ s.slot ?? '' ] ) {
			'' !== p && ! String( p ).includes( '::' ) && out.add( p );
		}
	}
	return [ ...out ];
}

// Whether the look draws a slot beneath a part positioned out of flow (absolute or fixed at every width it was read: a panel that opens
// from the block's button). Such a part is not inside the box the node's draft element draws, so a drawing found there by structure
// may be another part's.
export function outOfFlowSlot( cal, p ) {
	const st = steps( p );
	return st.slice( 1 ).some( ( _, i ) => {
		const reads = Object.values( cal?.elements?.[ st.slice( 0, i + 1 ).join( STEP ) ] || {} ).filter( ( v ) => v && 'object' === typeof v && undefined !== v.position );
		return reads.length > 0 && reads.every( ( v ) => [ 'absolute', 'fixed' ].includes( v.position ) );
	} );
}

// The element paths of the look directly under a path.
const childPaths = ( cal, p ) => Object.keys( cal?.elements || {} ).filter( ( k ) => ! k.includes( '::' ) && k.startsWith( `${ p }${ STEP }` ) && steps( k ).length === steps( p ).length + 1 );

// Whether a slot is the block's drawing, or a wrapper that only sizes its one drawing.
export function graphicSlot( cal, p ) {
	if ( GRAPHIC_TAGS.includes( elementTag( cal, p ) ) ) {
		return true;
	}
	const props = Object.values( cal?.settings || {} ).filter( ( s ) => ( s.slots?.length ? s.slots : [ s.slot ?? '' ] ).some( ( x ) => LOOSE( x ) === LOOSE( p ) ) ).flatMap( paintedProps );
	const kids = childPaths( cal, p );
	// A glyph drawn as a character (an emoji, an arrow) is sized by font-size where a drawing is sized by width and height, so a
	// size setting that paints both on one slot sizes either; a font-size painted with no width or height there is no drawing's.
	const sized = props.some( ( x ) => SIZE.test( x ) );
	return props.length > 0 && props.every( ( x ) => SIZE.test( x ) || ( sized && GLYPH_SIZE === x ) ) && 1 === kids.length && graphicSlot( cal, kids[ 0 ] );
}

// Whether a slot sits inside a repeated item of the block (an :nth-of-type step before its last).
export const repeatedSlot = ( p ) => steps( p ).slice( 0, -1 ).some( ( s ) => /:nth-of-type\(/.test( s ) );

// The tag of the drawing a graphic or wrapper slot stands for (`svg` or `img`): the slot's own element, or the one drawing a wrapper holds.
function drawingTag( cal, p ) {
	for ( let at = p; at; at = childPaths( cal, at ).length === 1 ? childPaths( cal, at )[ 0 ] : null ) {
		const tag = elementTag( cal, at );
		if ( GRAPHIC_TAGS.includes( tag ) ) {
			return tag;
		}
	}
	return null;
}

// Whether a slot is a painted box round one drawing (not a graphic slot itself: its settings paint more than a size).
export function wrapperSlot( cal, p ) {
	const kids = childPaths( cal, p );
	return ! graphicSlot( cal, p ) && 1 === kids.length && GRAPHIC_TAGS.includes( elementTag( cal, kids[ 0 ] ) );
}

// The nearest inventory element holding every key (null when none, or a key the inventory lacks).
function holderOf( m, keys ) {
	const chain = ( k ) => {
		const out = [];
		for ( let e = m.byKey[ k ]; e; e = m.byKey[ e.parentKey ] ) {
			out.push( e.key );
		}
		return out;
	};
	const chains = keys.map( chain );
	if ( ! chains.length || chains.some( ( c ) => ! c.length ) ) {
		return null;
	}
	return chains[ 0 ].find( ( k ) => chains.every( ( c ) => c.includes( k ) ) ) ?? null;
}

// The one in-flow part among a holder's parts, where the node's own element holds more in flow than those parts (a card's body
// under its photo): the holder's box is then that part's box and the others (a badge, a button) lie over it. null otherwise.
function overlaidBox( m, own, kids ) {
	const overlay = ( k ) => {
		const places = Object.values( m.byKey[ k ]?.position || {} );
		return places.length > 0 && places.every( ( v ) => [ 'absolute', 'fixed' ].includes( v ) );
	};
	const flow = kids.filter( ( k ) => ! overlay( k ) );
	if ( 1 !== flow.length || flow.length === kids.length || m.byKey[ flow[ 0 ] ]?.parentKey !== own ) {
		return null;
	}
	const holdsPart = ( k ) => kids.some( ( kid ) => holderOf( m, [ kid, k ] ) === k );
	return m.els.some( ( e ) => e.parentKey === own && ! overlay( e.key ) && ! holdsPart( e.key ) ) ? flow[ 0 ] : null;
}

// The draft elements a node reads at its own parts (the tpl finders of its slot targets).
export const partKeys = ( n ) => new Set( n.targets.filter( ( t ) => '' !== ( t.slot ?? '' ) && 'tpl' === finderKind( t.finder ) ).map( ( t ) => t.finder.tpl ) );

// Whether a child node's draft element lies inside an element its parent node reads at a part of its own (`parts`: partKeys): the
// block draws that child there, outside the markup its other children render in. A child named by a selector finder (a run of icons
// read by the `data-dc-tpl` of its first link) is found through the last template number the selector names.
export function liftedChild( { m, finder, parts } ) {
	const tpl = 'string' === typeof finder ? [ ...finder.matchAll( /data-dc-tpl="(\d+)"/g ) ].at( -1 )?.[ 1 ] : null;
	const at = tpl ? m?.els?.find( ( e ) => String( e.tpl ) === tpl ) : null;
	for ( let x = at ? m.byKey[ at.parentKey ] : null; x; x = m.byKey[ x.parentKey ] ) {
		if ( parts.has( x.key ) ) {
			return true;
		}
	}
	return false;
}

// The element of a block's own markup its children render in: in the look, the own path just before a step that is another
// block's root (`.sgs-<name>` for a block `sgs/<name>` isBlock knows). null when the children render in the root, in more than
// one place, or the look draws none.
export function childHost( cal, block, isBlock ) {
	const hosts = hostsOf( cal, block, isBlock );
	return 1 === hosts.length ? hosts[ 0 ] || null : null;
}

// The element a block draws round each child block: the look holds two or more child hosts that are one path but for the last
// step's number (a tab's panel). Returns the first copy's path, else null.
export function childWrapper( cal, block, isBlock ) {
	const hosts = hostsOf( cal, block, isBlock );
	const forms = new Set( hosts.map( ( h ) => h.replace( /:nth-of-type\(\d+\)$/, '' ) ) );
	return hosts.length > 1 && 1 === forms.size && hosts.every( ( h ) => /:nth-of-type\(\d+\)$/.test( h ) ) ? hosts[ 0 ] : null;
}

// Every own path in the look that a step naming another block's root sits directly under.
function hostsOf( cal, block, isBlock ) {
	const other = ( step ) => {
		const name = /^\.sgs-([a-z0-9-]+)(?=[.:[]|$)/.exec( step ?? '' )?.[ 1 ];
		return !! name && `sgs/${ name }` !== block && !! isBlock( `sgs/${ name }` );
	};
	const hosts = new Set();
	for ( const k of Object.keys( cal?.elements || {} ) ) {
		const s = steps( k );
		const at = k.includes( '::' ) || k.startsWith( '@' ) ? -1 : s.findIndex( other );
		at >= 0 && hosts.add( s.slice( 0, at ).join( STEP ) );
	}
	return [ ...hosts ];
}

// The longhands a block's settings paint at a slot (the root by default).
const slotProps = ( cal, slot = '' ) => [ ...new Set( Object.values( cal?.settings || {} ).filter( ( s ) => ( s.slots?.length ? s.slots : [ s.slot ?? '' ] ).some( ( x ) => LOOSE( x ) === LOOSE( slot ) ) ).flatMap( ( s ) => paintedProps( s ).flatMap( ( x ) => longhandsOf( x ) ) ) ) ];
const rootProps = ( cal ) => slotProps( cal, '' );

// The longhands the settings that take a value paint at a slot: an on/off setting (a boolean) paints one fixed value, so it cannot
// carry the draft's, and the part that holds it does not hold the draft's value for that property either.
let valueDb = null;
const valueProps = ( cal, slot, block ) => {
	valueDb ??= openDb();
	return [ ...new Set( Object.entries( cal?.settings || {} ).filter( ( [ attr, s ] ) => ( s.slots?.length ? s.slots : [ s.slot ?? '' ] ).some( ( x ) => LOOSE( x ) === LOOSE( slot ) ) && 'boolean' !== attrRow( valueDb, block, attr )?.attr_type ).flatMap( ( [ , s ] ) => paintedProps( s ).flatMap( ( x ) => longhandsOf( x ) ) ) ) ];
};

// The holder slots of a node: [ { slot, kids } ] for each calibrated slot that has two or more direct child slots read at
// exact draft elements (`kids`: those elements' keys). targets: the node's targets (lib/fill-skeleton.mjs::skeletonNodes).
export function holderSlots( cal, targets ) {
	const read = ( targets || [] ).filter( ( t ) => '' !== ( t.slot ?? '' ) && ! t.state && 'tpl' === finderKind( t.finder ) );
	const out = [];
	for ( const p of slotsOf( cal ) ) {
		// A holder inside one numbered copy of a repeated item (`.x__item:nth-of-type(1) > .x__body`) holds that copy's children only:
		// the other copies' children would widen it to the element holding every copy, the repeated block's own element.
		const copy = /:nth-of-type\(\d+\)/.test( p );
		const kids = read.filter( ( t ) => ( copy ? String( t.slot ).startsWith( `${ p }${ STEP }` ) : LOOSE( t.slot ).startsWith( `${ LOOSE( p ) }${ STEP }` ) ) && steps( t.slot ).length === steps( p ).length + 1 ).map( ( t ) => t.finder.tpl );
		kids.length > 1 && out.push( { slot: p, kids } );
	}
	return out;
}

// Drops, in place, from each target read at the node's own element beside the root (a target's `drop`) the properties the
// other read writes: from a derived host or holder those a root setting paints, from the root those only a holder's settings
// paint. Its styles and declarations at every width and its state looks. Returns a line per target.
export function dropSharedReads( reads, nodes ) {
	const lines = [];
	for ( const t of nodes.flatMap( ( n ) => n.targets ) ) {
		// A holder read at the element another part is read at (`sharedWith`), or an undrawn band, keeps the properties it names (`only`) and the ones that
		// say how that element lays its parts out (its display, flex direction and wrap, its tracks); the rest is the part's.
		const narrow = ( t.sharedWith || 'band' === t.derived ) && t.only?.length ? new Set( [ ...t.only, ...LAYOUT_CONTEXT ] ) : null;
		if ( ! narrow && ! t.drop?.length ) {
			continue;
		}
		const strip = ( o ) => o && ( narrow ? Object.keys( o ).filter( ( p ) => ! narrow.has( p ) ).forEach( ( p ) => delete o[ p ] ) : t.drop.forEach( ( p ) => delete o[ p ] ) );
		for ( const w of Object.keys( reads?.widths || {} ) ) {
			strip( reads.widths[ w ]?.[ t.id ]?.styles );
			strip( reads.declared?.[ w ]?.[ t.id ] );
		}
		for ( const w of Object.keys( reads?.states || {} ) ) {
			// A layout-only read has no state look: the hover, focus and open looks of the shared element are the part's.
			if ( narrow && reads.states[ w ]?.looks?.[ t.id ] ) {
				reads.states[ w ].looks[ t.id ] = [];
				continue;
			}
			( reads.states[ w ]?.looks?.[ t.id ] || [] ).forEach( ( l ) => {
				strip( l.declared );
				strip( l.rendered );
			} );
		}
		if ( narrow ) {
			lines.push( `${ t.id } read at the element of ${ t.sharedWith } for ${ t.only.join( ', ' ) } alone` );
			continue;
		}
		const n = `${ t.drop.length } propert${ 1 === t.drop.length ? 'y' : 'ies' }`;
		lines.push( '' === ( t.slot ?? '' ) ? `${ t.id } the root read without ${ n } a holder part reads at the same element` : `${ t.id } read at the node's own element without ${ t.drop.length } root propert${ 1 === t.drop.length ? 'y' : 'ies' }` );
	}
	return lines;
}

// The text settings of a node that name a part of the block: [ { attr, words, part, slots } ] for each setting holding words (a string or
// a number) whose framework-DB row names a part (`canonical_slot`) that settings of the block paint, `slots` the calibrated element
// slots of those settings at rest (never the root, never a pseudo-element).
function textParts( { n, cal, db } ) {
	const out = [];
	for ( const [ attr, value ] of Object.entries( { ...n.node?.decided, ...n.node?.attributes } ) ) {
		const words = [ 'string', 'number' ].includes( typeof value ) ? fold( String( value ) ) : '';
		const part = words ? db.prepare( 'SELECT canonical_slot FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( n.name, attr )?.canonical_slot : null;
		// The part's own element is named for it in the block's markup (`.sgs-counter__number` is `number`): a setting of another part
		// that the framework DB files under the same css_element name (a picker's label) is not this part's.
		const slots = part ? Object.keys( partElementSlots( { db, block: n.name, part, finder: {}, calibrated: cal.settings } ).slots ).filter( ( slot ) => partName( slot ) === part ) : [];
		slots.length && out.push( { attr, words, part, slots } );
	}
	return out;
}

// The text part slots the node's own draft element is: the element prints the words of one text setting, and every other text setting
// that names a part has a part slot read at a different draft element holding that setting's words. [ { slot } ] for the own part's
// slots no target holds yet and the look does not hold as the root's box.
export function ownTextParts( { n, cal, m, own, taken, db = ( valueDb ??= openDb() ) } ) {
	const element = own && m ? m.byKey[ own ] : null;
	if ( ! element || ! cal ) {
		return [];
	}
	const texts = textParts( { n, cal, db } );
	const mine = texts.filter( ( t ) => t.words === fold( m.words( element ) ) );
	const readApart = ( t ) => n.targets.some( ( x ) => t.slots.includes( x.slot ) && 'tpl' === finderKind( x.finder ) && m.byKey[ x.finder.tpl ] && fold( m.words( m.byKey[ x.finder.tpl ] ) ) === t.words );
	const others = texts.filter( ( t ) => ! mine.includes( t ) );
	if ( 1 !== new Set( mine.map( ( t ) => t.part ) ).size || ! others.length || ! others.every( readApart ) ) {
		return [];
	}
	return mine[ 0 ].slots.filter( ( slot ) => ! taken.has( LOOSE( slot ) ) && ! calSameBox( cal, '', slot ) ).map( ( slot ) => ( { slot } ) );
}

// Adds each node's derived targets (lib/fill-skeleton.mjs::skeletonNodes shape) and returns what was derived and what was not:
// { derived: [ { index, block, slot, kind } ], notes: [ text ] }. nodes: skeletonNodes; calFor: ( block ) => calibration;
// m: the surface's inventory model (lib/skeleton-model.mjs::inventoryModel), or null (no band or host is derived); isBlock:
// ( slug ) => whether a block of that name exists (the framework DB's blocks table).
export function deriveSlotTargets( { nodes, calFor, m = null, isBlock = () => false, marks = markRules() } ) {
	const derived = [];
	const notes = [];
	for ( const n of nodes ) {
		const root = n.targets.find( ( t ) => '' === t.slot );
		if ( ! root ) {
			continue;
		}
		let cal = null;
		try {
			// The look as the node draws it: a card grid with no variant draws the card style's parts, not the overlay style's (lib/paint-state.mjs).
			cal = calFor( n.name );
			cal = cal && n.node ? calibrationForNode( cal, n.node ) : cal;
		} catch ( e ) {
			cal = null;
		}
		if ( ! cal ) {
			continue;
		}
		const taken = new Set( n.targets.map( ( t ) => LOOSE( t.slot ) ) );
		const add = ( slot, finder, kind, drop = null, only = null ) => {
			n.targets.push( { id: `${ n.index }:${ slot }`, index: n.index, slot, finder, scoped: true, state: null, derived: kind, ...( drop ? { drop } : {} ), ...( only ? { only } : {} ) } );
			taken.add( LOOSE( slot ) );
			derived.push( { index: n.index, block: n.name, slot, kind } );
		};
		const own = 'tpl' === finderKind( root.finder ) ? root.finder.tpl : null;
		// A node's element holds one drawing for the one slot that is drawn inside its box: where the block also has a drawing in flow (the
		// basket button's icon), a drawing beneath a part the look draws out of flow (the panel's close cross) is not found by what the
		// node's element holds, or both slots would claim the one drawing there (the close cross read the button's icon).
		const lone = slotsOf( cal ).filter( ( slot ) => ! taken.has( LOOSE( slot ) ) && ! repeatedSlot( slot ) && ( graphicSlot( cal, slot ) || wrapperSlot( cal, slot ) ) );
		const apart = ( slot ) => outOfFlowSlot( cal, slot ) && lone.some( ( o ) => ! outOfFlowSlot( cal, o ) );
		for ( const slot of slotsOf( cal ) ) {
			// A glyph slot a size setting sizes by font-size as well as by width and height: where the draft element holds no
			// drawing the glyph is a character the element itself carries, read at that element for its font-size alone (`only`,
			// lib/fill-shared-element.mjs::rootTwinProps: the element's width, height, layout and line are its shape's and root's);
			// where it holds a drawing, the drawing's size is its width and height, never the font-size it inherits.
			const glyphProps = ! taken.has( LOOSE( slot ) ) && graphicSlot( cal, slot ) && ! apart( slot ) ? slotProps( cal, slot ) : [];
			if ( glyphProps.includes( GLYPH_SIZE ) ) {
				if ( own && m && ! holdsDrawing( m, own ) ) {
					add( slot, { tpl: own }, 'glyph-text', null, [ GLYPH_SIZE ] );
				} else {
					add( slot, graphicFinder( n.index, repeatedSlot( slot ), drawingTag( cal, slot ) ), 'graphic', [ GLYPH_SIZE ] );
				}
			} else if ( ! taken.has( LOOSE( slot ) ) && graphicSlot( cal, slot ) && ! apart( slot ) ) {
				add( slot, graphicFinder( n.index, repeatedSlot( slot ), drawingTag( cal, slot ) ), 'graphic' );
			} else if ( ! taken.has( LOOSE( slot ) ) && ! graphicSlot( cal, slot ) && wrapperSlot( cal, slot ) && ! apart( slot ) ) {
				add( slot, wrapperFinder( n.index, repeatedSlot( slot ), drawingTag( cal, slot ) ), 'wrapper' );
			}
		}
		// The form block's marks: each is read at the element its anchor setting is calibrated at.
		for ( const mark of n.name === marks.block ? marks.marks || [] : [] ) {
			const slot = cal.settings?.[ mark.anchor ]?.slot;
			slot && ! taken.has( LOOSE( slot ) ) && add( slot, markFinder( mark.words ), 'marker', longhandsOf( 'margin' ) );
		}
		// A field block's character counter (rules.formMarks.counter): the draft's "n / max" leaf beside the control, read at the part the
		// anchor setting is calibrated at.
		const counter = marks.counter;
		const counterSlot = counter ? cal.settings?.[ counter.anchor ]?.slot : null;
		if ( counterSlot && own && m && ! taken.has( LOOSE( counterSlot ) ) ) {
			// The field group that holds the control alone: its parent, or one of the two levels above while no other control is inside.
			const CONTROLS = [ 'input', 'select', 'textarea' ];
			const below = ( e ) => m.kids( e ).flatMap( ( k ) => [ k, ...below( k ) ] );
			let group = null;
			for ( let up = m.byKey[ m.byKey[ own ]?.parentKey ], depth = 0; up && depth < 3 && below( up ).filter( ( k ) => CONTROLS.includes( k.tag ) ).length < 2; up = m.byKey[ up.parentKey ], depth++ ) {
				group = up;
			}
			const leaf = group ? below( group ).find( ( k ) => k.key !== own && ! m.kids( k ).length && new RegExp( counter.words ).test( String( k.words ?? '' ).replace( /\s+/g, ' ' ).trim() ) ) : null;
			leaf && add( counterSlot, { tpl: leaf.key }, 'counter' );
		}
		// A block that holds its items in a setting draws its band only once a width or band padding is written: the element the
		// draft holds the items in is that band (`cal.undrawnBand`), read for what the band's settings paint alone (its margins
		// are the automatic ones that centre it, which the block's own stylesheet prints).
		const unset = n.node?.draftItemHolder && ! n.children.length ? cal.undrawnBand ?? null : null;
		const host = cal.contentBand || unset ? null : childHost( cal, n.name, isBlock );
		const band = cal.contentBand || unset || host;
		if ( band && ! taken.has( LOOSE( band ) ) && ! calSameBox( cal, '', band ) && m ) {
			const kind = host ? 'host' : 'band';
			// A child the block draws in another part of its own (the drawer's icon group, lifted into the top row) is not in the host.
			const inBand = n.children.filter( ( i ) => ! liftedChild( { m, finder: nodes[ i ]?.targets.find( ( t ) => '' === t.slot )?.finder, parts: partKeys( n ) } ) );
			const kids = inBand.map( ( i ) => nodes[ i ]?.targets.find( ( t ) => '' === t.slot )?.finder ).filter( ( f ) => f && 'tpl' === finderKind( f ) ).map( ( f ) => f.tpl );
			const held = n.node?.draftItemHolder;
			if ( own && held && ! n.children.length ) {
				// A block that holds its items in a setting has no child node to anchor its band on: the skeleton names the draft element
				// holding the items (`draftItemHolder`), and that element is the band when it lies inside the block's own element.
				( 'tpl' !== finderKind( held ) || ( held.tpl !== own && holderOf( m, [ held.tpl, own ] ) === own ) ) && add( band, held, kind, null, unset ? valueProps( withEveryPart( cal ), band, n.name ) : null );
			} else if ( ! own || ! kids.length || kids.length !== inBand.length ) {
				kids.length !== inBand.length && own && notes.push( `${ n.name } #${ n.index }: its ${ host ? 'child host' : 'content band' } is not derived, since a child node names no exact draft element` );
			} else {
				const holder = holderOf( m, kids );
				if ( holder && holder !== own && ! kids.includes( holder ) && holderOf( m, [ holder, own ] ) === own ) {
					add( band, { tpl: holder }, kind );
				} else if ( host && holder === own ) {
					// The one box is the root's and the host's: the host keeps to what its own settings paint (`only`), so what only the root
					// can hold (a z-index, an overflow the host's static box would not paint) stays a row of the root.
					add( band, { tpl: own }, kind, rootProps( cal ), valueProps( cal, band, n.name ) );
				}
			}
		}
		if ( ! own || ! m ) {
			continue;
		}
		// The wrapper a block draws round each child, where the draft draws none: every child element the skeleton found sits
		// directly in the block's own element, and that element has no padding, so the wrapper has none either. A child the
		// reading does not hold (a tab shown only once pressed) says nothing either way.
		const wrapper = childWrapper( cal, n.name, isBlock );
		if ( wrapper && ! taken.has( LOOSE( wrapper ) ) ) {
			const found = n.children.map( ( i ) => nodes[ i ]?.targets.find( ( t ) => '' === t.slot )?.finder ).filter( ( f ) => f && 'tpl' === finderKind( f ) && m.byKey[ f.tpl ] );
			const bare = Object.values( m.byKey[ own ]?.resolved || {} ).every( ( r ) => longhandsOf( 'padding' ).every( ( p ) => ! parseFloat( r[ p ] || 0 ) ) );
			found.length && bare && found.every( ( f ) => m.byKey[ f.tpl ]?.parentKey === own ) && add( wrapper, { tpl: own }, 'child-wrap', null, longhandsOf( 'padding' ) );
		}
		for ( const { slot, kids } of holderSlots( cal, n.targets ) ) {
			if ( taken.has( LOOSE( slot ) ) || calSameBox( cal, '', slot ) ) {
				continue;
			}
			const holder = holderOf( m, kids );
			if ( ! holder || kids.includes( holder ) ) {
				continue;
			}
			// An element another part of the node is already read at is that part's: a second part read there would write its box twice.
			const sharer = n.targets.find( ( t ) => '' !== ( t.slot ?? '' ) && 'tpl' === finderKind( t.finder ) && t.finder.tpl === holder );
			if ( sharer && holder !== own ) {
				// The draft draws a part and the holder inside it as one box (a button whose bars sit in it directly, with no bar-stack
				// element between), at an element the part's own finder places wherever the draft draws it (the menu button of the
				// compact row): the holder keeps the layout of the parts it holds (the gap between the bars, how they align) and the part
				// keeps the rest of the box, so the bars' gap is the bar stack's setting, not the button's own text gap.
				const layout = LOOSE( slot ).startsWith( `${ LOOSE( sharer.slot ) }${ STEP }` ) ? slotProps( cal, slot ).filter( ( p ) => ITEM_LAYOUT.test( p ) ) : [];
				if ( layout.length ) {
					add( slot, { tpl: holder }, 'holder', null, layout );
					n.targets.at( -1 ).sharedWith = sharer.slot;
					sharer.drop = [ ...new Set( [ ...( sharer.drop || [] ), ...layout ] ) ];
				}
				continue;
			}
			if ( holder !== own ) {
				holderOf( m, [ holder, own ] ) === own && add( slot, { tpl: holder }, 'holder' );
				continue;
			}
			// The holder is not the block's whole box: it reads the box of the one part its others lie over, for what it paints.
			const box = overlaidBox( m, own, kids );
			if ( box ) {
				const under = n.targets.find( ( t ) => '' !== ( t.slot ?? '' ) && 'tpl' === finderKind( t.finder ) && t.finder.tpl === box );
				const paints = slotProps( cal, slot );
				add( slot, { tpl: box }, 'holder', null, paints );
				if ( under ) {
					n.targets.at( -1 ).sharedWith = under.slot;
					under.drop = [ ...new Set( [ ...( under.drop || [] ), ...paints ] ) ];
				}
				continue;
			}
			const rootOwn = rootProps( cal );
			add( slot, { tpl: own }, 'holder', rootOwn );
			const onlyHolder = slotProps( cal, slot ).filter( ( p ) => ! rootOwn.includes( p ) );
			onlyHolder.length && ( root.drop = [ ...new Set( [ ...( root.drop || [] ), ...onlyHolder ] ) ] );
		}
		// The text part the node's own element is, when the node's other text parts are read at elements of their own.
		for ( const part of ownTextParts( { n, cal, m, own, taken } ) ) {
			add( part.slot, { tpl: own }, 'own-part', null, TEXT_ONLY );
		}
		// A repeated item's text part the item element prints as its own bare text beside child elements.
		const lists = [ n.node?.decided, n.node?.attributes ].flatMap( ( o ) => Object.values( o || {} ) ).filter( ( v ) => Array.isArray( v ) );
		const inside = ( e ) => {
			for ( let x = e; x; x = m.byKey[ x.parentKey ] ) {
				if ( x.key === own ) {
					return true;
				}
			}
			return false;
		};
		for ( const slot of slotsOf( cal ) ) {
			const part = ITEM_PART.exec( slot );
			if ( ! part || taken.has( LOOSE( slot ) ) || graphicSlot( cal, slot ) ) {
				continue;
			}
			// The slot names the first copy of the repeated item; the item's field is that item's value in the list.
			const [ , , index, field ] = part;
			const value = fold( lists.map( ( l ) => l[ Number( index ) - 1 ]?.[ field ] ).find( ( v ) => 'string' === typeof v && fold( v ) ) );
			const says = value ? m.els.filter( ( e ) => e.key !== own && inside( e ) && fold( m.words( e ) ) === value && m.kids( e ).length > 0 ) : [];
			1 === says.length && add( slot, { tpl: says[ 0 ].key }, 'item-text', null, TEXT_ONLY );
		}
	}
	return { derived, notes };
}

// Every target the surface's nodes take beyond the draftSlots finders: the shop parts' located elements, then the elements found by
// structure, in one pass over `nodes` (lib/fill-skeleton.mjs::skeletonNodes, targets added in place). A slot a node already reads is never given a second target: a shop part's slot is exact (each copy of a repeated part keeps its own
// `:nth-of-type` step), a structure-found slot compares with its steps dropped (LOOSE). shop:
// { record, facts, rootComponent, db } (the client's shop parts record and what resolves it) or null; the other fields are
// deriveSlotTargets'. Returns { derived: [ { index, block, slot, kind } ] (found by structure), added: [ { part, node, slot, finder } ]
// (found by the shop parts record), notes }.
export function deriveTargets( { nodes, calFor, m = null, isBlock = () => false, marks, shop = null } ) {
	const fromShop = shop ? shopPartTargets( { ...shop, nodes, calFor } ) : { added: [], notes: [] };
	const fromStructure = deriveSlotTargets( { nodes, calFor, m, isBlock, ...( marks ? { marks } : {} ) } );
	return { derived: fromStructure.derived, added: fromShop.added, notes: [ ...fromShop.notes, ...fromStructure.notes ] };
}
