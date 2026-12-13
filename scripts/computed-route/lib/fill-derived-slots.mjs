// Derived slot finders (Spec 48 FR-48-6): a calibrated part of a block that no draftSlots finder names is read at the draft
// element the block's own markup places it at, found by structure inside the node's draft element, never by a name or a hand
// list. The parts the shop look derives the same way are lib/part-look-derive.mjs's. Two kinds, each from the block's setting
// record (its calibrated element paths) and the draft:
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
//            as one box), that element, its read dropping every property a root setting paints, so each is written once.
//   holder   a part of the block's own markup that lays out other parts a finder reads (the grid a field's tiles sit in): a
//            calibrated slot with two or more direct child slots read at exact draft elements, read at the nearest draft element
//            holding them all when it lies inside the node's own (one read part says nothing of what lays it out). Where that is the node's own
//            element (the draft draws root and holder as one box), the holder's read drops what a root setting paints and the
//            root's read drops what only the holder's settings paint, so each property is written once, by its own part.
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
// A slot some finder already reads is left alone, and each derived target is listed with its kind for the report.
import { LOOSE } from './resolve.mjs';
import { calSameBox } from './fill-same-box.mjs';
import { finderKind } from './fill-skeleton.mjs';
import { longhandsOf, paintedProps } from './css-families.mjs';
import { markRules } from './fill-form-behaviour.mjs';

export const GRAPHIC_TAGS = [ 'svg', 'img' ];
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

// In-page (a `js` finder, run with the node's draft element as `root`): the drawing a graphic slot reads. `owner` is the node's
// index: a drawing inside another node's element (stamped data-fill-owner by the read) is that node's. `repeated`: the first
// drawing when every drawing is a copy of one template element (the nearest data-dc-tpl at or above it), else only a lone one.
// `tag`: what the slot's calibrated element is. A slot of `img` reads a picture, an img or the `image-slot` custom element a draft
// draws one as (lib/fill-list-items.mjs::IMAGE_TAGS), never the svg arrow in a text link; a slot of `svg` reads an svg where the
// element holds one (an img where it holds none); any other slot reads either.
export function graphicIn( root, owner, repeated, tag ) {
	const shown = ( e ) => e.getClientRects().length > 0 && 'hidden' !== getComputedStyle( e ).visibility;
	// The element above the drawing that a read stamped: a stamp on the drawing itself may be this very finder's.
	const ownerOf = ( e ) => e.parentElement?.closest( '[data-fill-owner]' )?.getAttribute( 'data-fill-owner' );
	const found = ( selector ) => [ ...root.querySelectorAll( selector ) ].filter( ( e ) => shown( e ) && ! e.parentElement?.closest( 'svg' ) && String( owner ) === ownerOf( e ) );
	const all = 'img' === tag ? found( 'img, image-slot' ) : 'svg' === tag && found( 'svg' ).length ? found( 'svg' ) : found( 'svg, img' );
	if ( 1 === all.length ) {
		return all[ 0 ];
	}
	if ( ! repeated || ! all.length ) {
		return null;
	}
	const tplOf = ( e ) => e.closest( '[data-dc-tpl]' )?.getAttribute( 'data-dc-tpl' ) ?? null;
	const first = tplOf( all[ 0 ] );
	return null !== first && all.every( ( e ) => tplOf( e ) === first ) ? all[ 0 ] : null;
}

// In-page (a `js` finder, run with the node's draft element as `root`): the first shown leaf element whose words match `words`
// (a regular expression source, case-insensitive) inside a label or beside a form control. A hidden mark is not found, so a width
// that hides it reads nothing there.
export function markIn( root, words ) {
	const re = new RegExp( words, 'i' );
	const text = ( n ) => ( n.textContent || '' ).replace( /\s+/g, ' ' ).trim();
	const shown = ( n ) => n.getClientRects().length > 0 && 'hidden' !== getComputedStyle( n ).visibility;
	return [ ...root.querySelectorAll( '*' ) ].find( ( n ) => ! n.children.length && re.test( text( n ) ) && shown( n ) && ( n.closest( 'label' ) || n.parentElement?.querySelector( 'input, select, textarea, label' ) ) ) ?? null;
}

// The `js` finder for a mark slot.
export const markFinder = ( words ) => ( { js: `( root ) => ( ${ markIn.toString() } )( root, ${ JSON.stringify( words ) } )` } );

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

// In-page: the element a wrapper slot reads, the parent of the drawing `find` (graphicIn) picks when it holds that drawing
// alone and lies inside the node's element.
export function wrapperIn( root, owner, repeated, find, tag ) {
	const d = find( root, owner, repeated, tag );
	const p = d?.parentElement;
	return p && p !== root && root.contains( p ) && 1 === p.children.length ? p : null;
}

// The `js` finder for a wrapper slot of node `owner`.
export const wrapperFinder = ( owner, repeated, tag = null ) => ( { js: `( root ) => ( ${ wrapperIn.toString() } )( root, ${ JSON.stringify( String( owner ) ) }, ${ !! repeated }, ${ graphicIn.toString() }, ${ JSON.stringify( tag ) } )` } );

// The `js` finder for a graphic slot of node `owner`.
export const graphicFinder = ( owner, repeated, tag = null ) => ( { js: `( root ) => ( ${ graphicIn.toString() } )( root, ${ JSON.stringify( String( owner ) ) }, ${ !! repeated }, ${ JSON.stringify( tag ) } )` } );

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

// The element of a block's own markup its children render in: in the look, the own path just before a step that is another
// block's root (`.sgs-<name>` for a block `sgs/<name>` isBlock knows). null when the children render in the root, in more than
// one place, or the look draws none.
export function childHost( cal, block, isBlock ) {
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
	return 1 === hosts.size ? [ ...hosts ][ 0 ] || null : null;
}

// The longhands a block's settings paint at a slot (the root by default).
const slotProps = ( cal, slot = '' ) => [ ...new Set( Object.values( cal?.settings || {} ).filter( ( s ) => ( s.slots?.length ? s.slots : [ s.slot ?? '' ] ).some( ( x ) => LOOSE( x ) === LOOSE( slot ) ) ).flatMap( ( s ) => paintedProps( s ).flatMap( ( x ) => longhandsOf( x ) ) ) ) ];
const rootProps = ( cal ) => slotProps( cal, '' );

// The holder slots of a node: [ { slot, kids } ] for each calibrated slot that has two or more direct child slots read at
// exact draft elements (`kids`: those elements' keys). targets: the node's targets (lib/fill-skeleton.mjs::skeletonNodes).
export function holderSlots( cal, targets ) {
	const read = ( targets || [] ).filter( ( t ) => '' !== ( t.slot ?? '' ) && ! t.state && 'tpl' === finderKind( t.finder ) );
	const out = [];
	for ( const p of slotsOf( cal ) ) {
		const kids = read.filter( ( t ) => LOOSE( t.slot ).startsWith( `${ LOOSE( p ) }${ STEP }` ) && steps( t.slot ).length === steps( p ).length + 1 ).map( ( t ) => t.finder.tpl );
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
		if ( ! t.drop?.length ) {
			continue;
		}
		const strip = ( o ) => o && t.drop.forEach( ( p ) => delete o[ p ] );
		for ( const w of Object.keys( reads?.widths || {} ) ) {
			strip( reads.widths[ w ]?.[ t.id ]?.styles );
			strip( reads.declared?.[ w ]?.[ t.id ] );
		}
		for ( const w of Object.keys( reads?.states || {} ) ) {
			( reads.states[ w ]?.looks?.[ t.id ] || [] ).forEach( ( l ) => {
				strip( l.declared );
				strip( l.rendered );
			} );
		}
		const n = `${ t.drop.length } propert${ 1 === t.drop.length ? 'y' : 'ies' }`;
		lines.push( '' === ( t.slot ?? '' ) ? `${ t.id } the root read without ${ n } a holder part reads at the same element` : `${ t.id } read at the node's own element without ${ t.drop.length } root propert${ 1 === t.drop.length ? 'y' : 'ies' }` );
	}
	return lines;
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
			cal = calFor( n.name );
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
		const host = cal.contentBand ? null : childHost( cal, n.name, isBlock );
		const band = cal.contentBand || host;
		if ( band && ! taken.has( LOOSE( band ) ) && ! calSameBox( cal, '', band ) && m ) {
			const kind = host ? 'host' : 'band';
			const kids = n.children.map( ( i ) => nodes[ i ]?.targets.find( ( t ) => '' === t.slot )?.finder ).filter( ( f ) => f && 'tpl' === finderKind( f ) ).map( ( f ) => f.tpl );
			const held = n.node?.draftItemHolder;
			if ( own && held && ! n.children.length ) {
				// A block that holds its items in a setting has no child node to anchor its band on: the skeleton names the draft element
				// holding the items (`draftItemHolder`), and that element is the band when it lies inside the block's own element.
				( 'tpl' !== finderKind( held ) || ( held.tpl !== own && holderOf( m, [ held.tpl, own ] ) === own ) ) && add( band, held, kind );
			} else if ( ! own || ! kids.length || kids.length !== n.children.length ) {
				kids.length !== n.children.length && own && notes.push( `${ n.name } #${ n.index }: its ${ host ? 'child host' : 'content band' } is not derived, since a child node names no exact draft element` );
			} else {
				const holder = holderOf( m, kids );
				if ( holder && holder !== own && ! kids.includes( holder ) && holderOf( m, [ holder, own ] ) === own ) {
					add( band, { tpl: holder }, kind );
				} else if ( host && holder === own ) {
					add( band, { tpl: own }, kind, rootProps( cal ) );
				}
			}
		}
		if ( ! own || ! m ) {
			continue;
		}
		for ( const { slot, kids } of holderSlots( cal, n.targets ) ) {
			if ( taken.has( LOOSE( slot ) ) || calSameBox( cal, '', slot ) ) {
				continue;
			}
			const holder = holderOf( m, kids );
			if ( ! holder || kids.includes( holder ) || ( holder !== own && holderOf( m, [ holder, own ] ) !== own ) ) {
				continue;
			}
			if ( holder !== own ) {
				add( slot, { tpl: holder }, 'holder' );
				continue;
			}
			const rootOwn = rootProps( cal );
			add( slot, { tpl: own }, 'holder', rootOwn );
			const onlyHolder = slotProps( cal, slot ).filter( ( p ) => ! rootOwn.includes( p ) );
			onlyHolder.length && ( root.drop = [ ...new Set( [ ...( root.drop || [] ), ...onlyHolder ] ) ] );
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
