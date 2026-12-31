// The draftSlots of a block that draws its entries from the draft's loop and styles one part of each entry with its own settings
// (data/skeleton-decisions.json `rules.itemFieldSlots`): a timeline's year ring is the element that prints the entry's date, and the
// settings the framework database places on the date and its ring (css_element `date`, `dateRing`) are read there. The part is
// found by the field it prints, never by its shape or position: the loop's first copy's element that prints a field of the
// item (lib/fill-list-items.mjs::loopFieldElements), the draft field taking the block's item key of that role the way the list
// pass does (lib/fill-list-content.mjs::matchFields).
import { judgedWidth } from './per-width.mjs';
import { attrsFor } from './db.mjs';
import { navIconOf, lucideNearest } from './fill-icon.mjs';
import { matchFields } from './fill-list-content.mjs';
import { loopFieldElements, loopContainer, loopCopy, loopImageFrame, loopEntries } from './fill-list-items.mjs';
import { dateFormatOf } from './part-look-account-pages.mjs';
import { resting } from './skeleton-removed-consumers.mjs';

// rule: `rules.itemFieldSlots` ({ blocks: [ { block, parts: [ { key, elements: [ css_element ] } ], copy?: { elements: [ css_element ] }, image?: { elements: [ css_element ] }, list?: { elements: [ css_element ] } } ] }); the node's draft element
// key `rootKey`; inventory and factRecord as the writer holds them; calibrated: the block's calibrated settings; finder( element ):
// the walker finder of a model element; byKey: the model's elements by key; singlePost: the surface is one post's page, so a
// post list on it is that post's related list. Returns { slots: { <path>: finder }, attributes, notes }: `attributes` are the
// settings the entries themselves state (statedSettings below).
export function itemFieldSlots( { rule, db, block, rootKey, inventory, factRecord, rootComponent = null, calibrated = {}, finder, byKey, singlePost = false } ) {
	const out = { slots: {}, attributes: {}, notes: [] };
	const entry = ( rule?.blocks || [] ).find( ( b ) => b.block === block );
	if ( ! entry || ! db || ! factRecord ) {
		return out;
	}
	const printed = loopFieldElements( { inventory, facts: factRecord, rootKey, rootComponent } );
	const fields = Object.keys( printed ).map( ( name ) => ( { name, image: false } ) );
	if ( ! fields.length ) {
		return out;
	}
	const { map } = matchFields( fields, entry.parts.map( ( p ) => ( { key: p.key } ) ) );
	const rows = attrsFor( db, block ).filter( ( r ) => ! r.css_state );
	for ( const part of entry.parts ) {
		const field = Object.keys( map ).find( ( f ) => map[ f ] === part.key );
		const at = field ? byKey[ printed[ field ].key ] : null;
		if ( ! at ) {
			out.notes.push( `no element of the draft's first entry prints the ${ part.key } field, so its part's look is not read` );
			continue;
		}
		let read = 0;
		for ( const r of rows.filter( ( x ) => part.elements.includes( x.css_element ) ) ) {
			const slot = calibrated[ r.attr_name ]?.slot;
			'string' === typeof slot && '' !== slot && ! slot.includes( '::' ) && ( out.slots[ slot ] = finder( at ), read++ );
		}
		! read && out.notes.push( `the calibration has no element slot for the ${ part.key } part's settings, so the part's look is not read` );
	}
	const words = statedSettings( { entry, db, block, inventory, factRecord, rootKey, rootComponent, printed, map, singlePost } );
	Object.assign( out.attributes, words.attributes );
	if ( words.wordsAt ) {
		for ( const r of rows.filter( ( x ) => entry.words.elements.includes( x.css_element ) ) ) {
			const slot = calibrated[ r.attr_name ]?.slot;
			'string' === typeof slot && '' !== slot && ! slot.includes( '::' ) && ( out.slots[ slot ] = finder( byKey[ words.wordsAt.key ] ) );
		}
	}
	// The block's entry box (a post grid's card) is the loop's first copy in the draft, so its radius, fill and shadow settings are read
	// there, never at the first field element inside it.
	const copyElements = entry.copy?.elements;
	if ( copyElements?.length ) {
		const copy = loopCopy( { inventory, facts: factRecord, rootKey, rootComponent } );
		const at = copy ? byKey[ copy.key ] : null;
		let read = 0;
		for ( const r of at ? rows.filter( ( x ) => copyElements.includes( x.css_element ) ) : [] ) {
			const copySlot = calibrated[ r.attr_name ]?.slot;
			'string' === typeof copySlot && '' !== copySlot && ! copySlot.includes( '::' ) && ( out.slots[ copySlot ] = finder( at ), read++ );
		}
		! read && out.notes.push( 'the draft element of the first entry, or a calibrated slot for the entry box\'s settings, was not found, so the entry box\'s look is not read' );
	}
	// The block's picture part (a timeline's photo: its height, ratio and corners) is the frame the picture fills in the loop's first
	// copy, the picture's parent when it holds nothing else.
	const imageElements = entry.image?.elements;
	if ( imageElements?.length ) {
		const frame = loopImageFrame( { inventory, facts: factRecord, rootKey, rootComponent } );
		const at = frame ? byKey[ frame.key ] : null;
		let read = 0;
		for ( const r of at ? rows.filter( ( x ) => imageElements.includes( x.css_element ) ) : [] ) {
			const imageSlot = calibrated[ r.attr_name ]?.slot;
			'string' === typeof imageSlot && '' !== imageSlot && ! imageSlot.includes( '::' ) && ( out.slots[ imageSlot ] = finder( at ), read++ );
		}
		! read && out.notes.push( 'the draft element that frames the first entry\'s picture, or a calibrated slot for the picture part\'s settings, was not found, so the picture\'s look is not read' );
	}
	// The block's list part (a timeline's card row) is the element that lays out the loop's copies in the draft, so its gap, tracks
	// and wrapping settings are read there, never at the block's root, which holds the list and lays nothing out itself.
	const listElements = entry.list?.elements;
	if ( listElements?.length ) {
		const box = loopContainer( { inventory, facts: factRecord, rootKey, rootComponent } );
		const at = box ? byKey[ box.key ] : null;
		let read = 0;
		for ( const r of at ? rows.filter( ( x ) => listElements.includes( x.css_element ) ) : [] ) {
			const listSlot = calibrated[ r.attr_name ]?.slot;
			'string' === typeof listSlot && '' !== listSlot && ! listSlot.includes( '::' ) && ( out.slots[ listSlot ] = finder( at ), read++ );
		}
		! read && out.notes.push( 'the draft element that lays out the entries, or a calibrated slot for the list part\'s settings, was not found, so the list part\'s look is not read' );
	}
	return out;
}

// A label element's resting look, written to the settings `label` names. A per-device length (an object setting) takes the desktop
// number with its `<setting>Unit` in px; a string setting takes the value as it is. `normal` states no length.
function setLabelLook( label, element, has, set ) {
	if ( ! label || ! element ) {
		return;
	}
	for ( const [ setting, property ] of Object.entries( label.look || {} ) ) {
		const value = resting( element, property );
		if ( 'object' !== has.get( setting ) ) {
			value && set( setting, value );
		} else if ( Number.isFinite( parseFloat( value ) ) ) {
			set( setting, { desktop: parseFloat( value ) } );
			set( `${ setting }Unit`, 'px' );
		}
	}
	const sides = [ 'top', 'right', 'bottom', 'left' ].map( ( side ) => [ side, resting( element, `padding-${ side }` ) ] );
	sides.every( ( [ , v ] ) => v ) && set( label.padding, { desktop: Object.fromEntries( sides ) } );
}

// The settings the draft's own entries state, each named by the block's entry in the rule:
//   words  the entry's link words: the last element after the title that prints words of its own and no field of the item.
//          They go to `setting`, with `show` on; an entry that prints none turns `show` off.
//   date   the format every entry's `part` element prints its date in (the element showing the date alone).
//   border an entry box with a resting border and no resting shadow is the style `value`.
//   row    the two `parts` printed side by side under one parent take `value` (read only with the bordered style, the one
//          that draws the label beside the date).
//   label  with the bordered style, the `part` element's own look goes to the label settings that style draws it with: `look`
//          (setting: css property), `padding` the box setting.
//   count  a related list on one post's page shows as many entries as the draft's does.
function statedSettings( { entry, db, block, inventory, factRecord, rootKey, rootComponent, printed, map, singlePost } ) {
	const out = { attributes: {}, wordsAt: null };
	const loop = loopEntries( { inventory, facts: factRecord, rootKey, rootComponent } );
	const first = loop?.copies[ 0 ];
	if ( ! first ) {
		return out;
	}
	const has = new Map( db.prepare( 'SELECT attr_name, attr_type FROM block_attributes WHERE block_slug = ?' ).all( block ).map( ( r ) => [ r.attr_name, r.attr_type ] ) );
	const set = ( name, value ) => name && has.has( name ) && ( out.attributes[ name ] = value );
	const fieldOf = ( part ) => Object.keys( map ).find( ( f ) => map[ f ] === part );
	const elementOf = ( part ) => printed[ fieldOf( part ) ] ?? null;
	const inCopy = loop.within( first );
	const title = elementOf( 'title' );
	if ( entry.words && title ) {
		const literal = inCopy.slice( inCopy.findIndex( ( e ) => e.key === title.key ) + 1 )
			.filter( ( e ) => /\p{L}/u.test( String( e.words ?? '' ) ) && loop.within( e ).every( ( x ) => ! loop.holes( x ).length ) )
			.pop() ?? null;
		set( entry.words.show, !! literal );
		if ( literal ) {
			const text = String( literal.words ).replace( /\s+/g, ' ' ).trim();
			set( entry.words.setting, text );
			out.wordsAt = literal;
			// The mark after the words: the draft's own drawing as the Lucide icon it is, or none, so the block adds no arrow of its own.
			const icon = entry.words.icon;
			const drawn = literal.drawnTail?.svg ?? loop.within( literal ).filter( ( e ) => 'svg' === e.tag ).at( -1 )?.svg;
			if ( icon && drawn ) {
				const slug = navIconOf( drawn ).slug ?? lucideNearest( drawn, icon.tolerance, undefined, icon.outlineTolerance );
				slug && set( icon.setting, slug );
			} else if ( icon && ! /\}\}\s*$/.test( literal.srcOwnText ?? '' ) ) {
				set( icon.setting, 'none' );
			}
		}
	}
	const dateField = fieldOf( entry.date?.part );
	if ( dateField ) {
		const lines = loop.copies.map( ( c ) => loop.within( c ).find( ( e ) => loop.holes( e ).some( ( f ) => f.text && f.name === dateField ) ) )
			.filter( Boolean ).map( ( e ) => String( e.words ?? '' ).replace( /\s+/g, ' ' ).trim() );
		const read = dateFormatOf( lines );
		read && ! read.lead && ! read.rest && set( entry.date.setting, read.format );
	}
	const bordered = parseFloat( resting( first, 'border-top-width' ) ) > 0 && 'none' !== resting( first, 'border-top-style' ) && ! /(^|;)\s*box-shadow\s*:(?!\s*none)/i.test( first.attrs?.style ?? '' );
	if ( entry.border && bordered ) {
		set( entry.border.setting, entry.border.value );
		setLabelLook( entry.label, elementOf( entry.label?.part ), has, set );
		const [ a, b ] = ( entry.row?.parts || [] ).map( elementOf );
		const boxes = [ a, b ].map( ( e ) => e?.box?.[ judgedWidth( a ) ] );
		a && b && a.parentKey === b.parentKey && boxes.every( Boolean ) && boxes[ 0 ].y < boxes[ 1 ].y + boxes[ 1 ].h && boxes[ 1 ].y < boxes[ 0 ].y + boxes[ 0 ].h && set( entry.row.setting, entry.row.value );
	}
	singlePost && entry.count && set( entry.count.setting, loop.copies.length );
	return out;
}
