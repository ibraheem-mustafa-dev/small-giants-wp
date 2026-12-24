// A block whose words are printed by its parts takes a text property on the part, not on its root or on a part that only holds
// them. A draft states such a property on the element around the words (a menu's text case on the <nav>), so Fill reads it on the
// root and on the bar part that stands for that element as well as on the part the words sit in. The part's setting holds it; a
// Custom CSS rule on the element around would reach no words of the block's own and only leak into what the block prints from
// elsewhere (a menu's panels, whose own words are set on their own blocks and sit inside the bar's list).
//
// textHome( { db, rec, node, reads, target, cal, prop, state } )   what holds the property for the words under the target, or null:
//   the property is a text property at rest, read on the target; at every width read the draft element has no words directly inside
//   it (`directText` of its read, else `textLines`, lib/fill-read-collect.mjs), or a part of this node reads those same words; and either
//   - for the root, the node holds a setting painting that property on a part below it that this node reads (the setting's attribute),
//     and every part below that prints text is held too (below);
//   - for a part, every part inside it that prints text is held (that setting, else NO_HOLD).
//   A part below is held when a setting set on this node paints the property on it, or a part around it that such a setting paints shows
//   the same value (it inherits it), or the block's own default paint (calibration's) of it is the draft's value at every width it is
//   read, so a rule on the root or the part would change none of them. A part prints text when it reads a letter, a digit or any visible
//   glyph (a dot between two messages, an arrow, a star) and no part inside it reads those same words (the block prints them there).
//   The root's parts are every part of the node; a part's are the ones inside it (a menu bar's links).
//
// textOpen( { db, rec, node, reads, target, cal, prop, state } )   what textHome judges: { root, home, shown, unheld }, or null where the
//   property is no text property of the target. `unheld` are the parts that print text and that nothing holds: the rule stays on the
//   element above them. lib/fill-residual-css.mjs asks it about a root's text row that the main pass refused for where its setting
//   sits (`unpaired-part`, `reach-only`): an unheld part makes the row the root's own rule to write.
//
// wordsReach( { cal, attr, prop, target, targets, readAt, widths } )   whether a text property read on a part a setting only
//   reaches (an inherited value) is that setting's to hold: the part holds words of its own at every width it is read, the
//   setting sits on a part and reaches it (calibration's `reaches`; a root setting also reaches the words of the blocks inside
//   the root and of what it draws from elsewhere, so it is taken only where the block's words are all its own, `leaf`, below,
//   and then the root reading those same words is no other element), and every other element of the node holding words that the setting reaches
//   either has a setting of its own for the property or shows the same value in the draft. The draft's words decide the look;
//   the element the setting sits on, around the words with none of its own (a menu row's link around its number and its
//   label), shows its own value nowhere.
//
// wordsAllOwn( { db, block, node } )   whether a block's words are all its own: it holds no blocks, and it declares no reference
//   to another post (`ref`, `modalRef`, `menuRef`, `drawerRef`), whose content it would draw (a pop-up's, a menu's panels).
import { candidates } from './db.mjs';
import { LOOSE } from './resolve.mjs';
import { paintedProps, isInherited } from './css-families.mjs';
import { INHERITED } from './calibrate-props.mjs';
import { nests } from './fill-inherit-pin.mjs';
import { defaultPaint } from './fill-prop.mjs';
import { exactPaint } from './css-equivalence/tolerance.mjs';

const isSet = ( v ) => undefined !== v && null !== v && '' !== v && ! ( 'object' === typeof v && ! Object.keys( v ).length );

const NO_HOLD = 'the default paint of the parts below it';

export function textHome( args ) {
	const o = textOpen( args );
	if ( ! o ) {
		return null;
	}
	// A rule on the root or on a part reaches every part inside it: it is left out only when each of them that prints text keeps the
	// draft's value without it. A root also needs a setting of the node painting the property on a part below it (the root's text
	// then has a home); a part with none is held by the parts' default paint alone.
	if ( o.root ) {
		return o.home && ! o.unheld.length ? o.home.attr_name : null;
	}
	return o.shown.length > 0 && ! o.unheld.length ? o.home?.attr_name ?? NO_HOLD : null;
}

// textOpen( { db, rec, node, reads, target, cal, prop, state } )   what textHome judges, or null where the property is no text
//   property of this target: { root, home (the node's setting painting the property on a part below, or undefined), shown (the
//   parts below that print text), unheld (those of them neither held by a setting nor showing the draft's value by default) }.
//   `lib/fill-residual-css.mjs` also asks it for a root's text row that a setting on a part refused: an `unheld` part makes it the
//   root's rule to write.
export function textOpen( { db, rec, node, reads, target, cal, prop, state = null } ) {
	const slot = String( target?.slot ?? '' );
	const root = '' === slot;
	if ( state || ! INHERITED.includes( prop ) || ( ! root && ( slot.startsWith( '>' ) || /::/.test( slot ) ) ) ) {
		return null;
	}
	const below = rec.targets.filter( ( t ) => t.slot && ( root || ( ! String( t.slot ).startsWith( '>' ) && ! /::/.test( t.slot ) && nests( slot, t.slot ) ) ) );
	const at = Object.values( reads.widths || {} ).filter( ( w ) => w?.[ target.id ] && ! w[ target.id ].missing );
	const direct = ( s ) => undefined === s.directText ? !! s.textLines : s.directText;
	const onPart = ( w ) => ! direct( w[ target.id ] ) || below.some( ( t ) => w[ t.id ] && ! w[ t.id ].missing && w[ t.id ].words === w[ target.id ].words );
	if ( ! at.length || ! at.every( onPart ) ) {
		return null;
	}
	const parts = new Set( below.map( ( t ) => LOOSE( t.slot ) ) );
	const home = candidates( db, rec.name, prop, null ).find( ( r ) => {
		const c = cal?.settings?.[ r.attr_name ];
		return c && isSet( node.attributes?.[ r.attr_name ] ) && ( c.slots || [ c.slot ] ).some( ( p ) => p && parts.has( LOOSE( p ) ) );
	} );
	const homeAt = home ? new Set( ( cal.settings[ home.attr_name ].slots || [ cal.settings[ home.attr_name ].slot ] ).filter( ( p ) => p ).map( LOOSE ) ) : new Set();
	return { root, home, ...unheldParts( { node, reads, below, cal, prop, homeAt } ) };
}

// Whether a read part prints text of its own: a letter, a digit or any visible glyph (a dot between two messages, an arrow, a
// star), none of which a block's setting for the words need cover, yet each paints in the size and weight it inherits.
export const paintsGlyphs = ( words ) => /[^\s\p{Cf}]/u.test( String( words ?? '' ) );

// The parts in `below` that print text in the draft, and those of them that do not keep the draft's value of `prop` without a rule
// on the element above them: { shown, unheld }. A part prints text when it reads a letter, a digit or a visible glyph at some width
// (`paintsGlyphs`) and no part inside it reads those same words (the block prints them in the inner part: a chip holds its words
// directly in the draft, where the block's label part prints them). A part is held when the setting textHome found paints it there
// (`homeAt`, its parts), or a setting this node holds paints the property on it, or a part around it that such a setting paints shows the
// draft's value it shows (the part inherits it), or the block's calibrated default paint of the part is the draft's value at every width
// the part is read. A part with no recorded default is not held.
function unheldParts( { node, reads, below, cal, prop, homeAt = new Set() } ) {
	const widths = Object.entries( reads.widths || {} );
	const said = ( s ) => String( s?.words ?? '' ).replace( /\s+/g, ' ' ).trim();
	const printsAt = ( t ) => widths.some( ( [ , w ] ) => {
		const own = w?.[ t.id ];
		return own && ! own.missing && paintsGlyphs( own.words ) && ! below.some( ( u ) => u !== t && nests( t.slot, u.slot ) && w[ u.id ] && ! w[ u.id ].missing && said( w[ u.id ] ) === said( own ) );
	} );
	const set = ( t ) => homeAt.has( LOOSE( t.slot ) ) || Object.entries( cal?.settings ?? {} ).some( ( [ attr, o ] ) => ! o.state && isSet( node.attributes?.[ attr ] ) && paintedProps( o ).includes( prop ) && ( o.slots || [ o.slot ] ).some( ( p ) => p && LOOSE( p ) === LOOSE( t.slot ) ) );
	// A part inside a part a setting paints inherits that setting's value where the draft shows both the same value at every width both
	// are read (a link's text span inside the link whose colour itemColour paints).
	const inherits = ( t ) => below.some( ( u ) => u !== t && nests( u.slot, t.slot ) && set( u ) && ( ( both ) => both.length > 0 && both.every( ( [ a, b ] ) => a === b ) )(
		widths.map( ( [ , w ] ) => [ w?.[ u.id ], w?.[ t.id ] ] ).filter( ( [ a, b ] ) => a && b && ! a.missing && ! b.missing && undefined !== a.styles?.[ prop ] && undefined !== b.styles?.[ prop ] ).map( ( [ a, b ] ) => [ a.styles[ prop ], b.styles[ prop ] ] ) ) );
	const shown = below.filter( printsAt );
	const unheld = shown.filter( ( t ) => ! set( t ) && ! inherits( t ) && ! widths.every( ( [ w, r ] ) => {
		const read = r?.[ t.id ];
		return ! read || read.missing || ! read.words || ( undefined !== read.styles?.[ prop ] && exactPaint( prop, read.styles[ prop ], defaultPaint( cal, t.slot, Number( w ), prop ) ) );
	} ) );
	return { shown, unheld };
}

// textPartHome( { db, rec, node, target, reads, cal, prop, state, slot } )   the slot of the part inside the draft element that
//   prints its words, when a setting of the block paints a text property there and nothing paints it on the element itself, or `slot`.
//   A draft chip holds its words directly (a <button> with the label's text inside), where the block prints them in a label part
//   inside its tile: the draft has no element for that part, so the chip's look is the part's setting, never a Custom CSS rule on
//   the tile that the part's own rule would beat. The part is the one the block prints the words of its list items' first text field in
//   (a tile's `label` item field is the part `__label`: the draft's words are an item's primary text), never a part the draft reads
//   an element of, and only when the words sit directly in the element at every width it is read. `schema`: the block's attribute
//   definitions (the framework DB, lib/fill-width-ladder.mjs::blockSchema).
//   The property is an inherited text property at rest, `slot` is a part (not a pseudo-element or a special slot), no setting paints
//   `slot` itself, and the settings that paint a part inside it are named by field in the node's list attribute.
export function textPartHome( { db, rec, schema, target, reads, cal, prop, state = null, slot } ) {
	if ( state || ! slot || String( slot ).startsWith( '>' ) || /::/.test( slot ) || ! INHERITED.includes( prop ) || target?.slot !== slot ) {
		return slot;
	}
	const rows = candidates( db, rec.name, prop, null ).map( ( r ) => r.attr_name.replace( /(Tablet|Mobile)$/, '' ) );
	const painted = [ ...new Set( rows.flatMap( ( a ) => ( cal?.settings?.[ a ]?.slots ?? [ cal?.settings?.[ a ]?.slot ] ).filter( Boolean ) ) ) ];
	if ( painted.some( ( p ) => LOOSE( p ) === LOOSE( slot ) ) ) {
		return slot;
	}
	const inside = painted.filter( ( p ) => String( p ).startsWith( `${ slot } > ` ) && ! /\s>\s.*\s>\s/.test( String( p ).slice( slot.length ) ) );
	if ( ! inside.length ) {
		return slot;
	}
	const read = Object.values( reads.widths || {} ).map( ( w ) => w?.[ target.id ] ).filter( ( s ) => s && ! s.missing );
	const words = ( s ) => String( s?.words ?? '' ).replace( /\s+/g, ' ' ).trim();
	const own = ( t ) => Object.values( reads.widths || {} ).some( ( w ) => w?.[ t.id ] && ! w[ t.id ].missing && w[ t.id ].words );
	if ( ! read.length || ! read.every( ( s ) => words( s ) ) || rec.targets.some( ( t ) => t !== target && t.slot && nests( slot, t.slot ) && own( t ) ) ) {
		return slot;
	}
	// The first text field of a list attribute's items names the part that prints the draft's words: `label` is `__label`.
	const primary = new Set( Object.values( schema ?? {} ).filter( ( a ) => 'array' === a?.type && a.items?.properties ).map( ( a ) => Object.entries( a.items.properties ).find( ( [ , f ] ) => 'text-content' === f?.role )?.[ 0 ] ).filter( Boolean ) );
	const named = inside.filter( ( p ) => primary.has( /__([a-z0-9-]+)$/i.exec( p )?.[ 1 ] ) );
	return 1 === named.length ? named[ 0 ] : slot;
}

// textLeak( { rec, reads, target, cal, prop, state } )   the part a Custom CSS rule for an inherited text property on the root would
//   paint wrongly, or null: a text part below the root (not a pseudo-element or a special slot) holds words at a width the root is
//   read and shows another value there, and no setting of the node's block paints that property on that part. The rule is inherited
//   into the part, so the root's value would show in words the draft styles otherwise (a tile's description inheriting its label's
//   weight). A part with a setting of its own for the property is set by that setting, so the root's rule cannot reach its look.
export function textLeak( { rec, reads, target, cal, prop, state = null } ) {
	if ( state || '' !== ( target?.slot ?? '' ) || ! isInherited( prop ) ) {
		return null;
	}
	const owned = ( slot ) => Object.values( cal?.settings ?? {} ).some( ( o ) => ! o.state && paintedProps( o ).includes( prop ) && ( o.slots || [ o.slot ] ).some( ( p ) => p && LOOSE( p ) === LOOSE( slot ) ) );
	const parts = rec.targets.filter( ( t ) => t.slot && ! String( t.slot ).startsWith( '>' ) && ! /::/.test( t.slot ) );
	return parts.find( ( t ) => ! owned( t.slot ) && Object.values( reads.widths || {} ).some( ( w ) => {
		const [ a, b ] = [ w?.[ t.id ], w?.[ target.id ] ];
		return a && b && ! a.missing && ! b.missing && a.words && a.styles?.[ prop ] && b.styles?.[ prop ] && a.styles[ prop ] !== b.styles[ prop ];
	} ) ) ?? null;
}

// inheritsHome( { cal, attr, prop, targets, target, readAt, widths } )   whether the part shows the very value the draft shows on the element the
//   setting sits on, at every width both are read: it inherits it, so the setting written from its own element already holds it. A length
//   in em is the same pixels on both and another number of the part's own font size (a pill's 1px spacing in its smaller count badge).
export function inheritsHome( { cal, attr, prop, target, targets, readAt, widths } ) {
	const c = cal?.settings?.[ attr ];
	const at = new Set( ( c?.slots || [ c?.slot ] ).filter( Boolean ).map( LOOSE ) );
	const shows = ( t, w ) => {
		const s = readAt( t.id, w );
		return s && ! s.missing ? s.styles?.[ prop ] : undefined;
	};
	return targets.some( ( t ) => {
		const both = t !== target && at.has( LOOSE( t.slot ) ) && target.slot.startsWith( `${ t.slot } ` ) ? widths.filter( ( w ) => undefined !== shows( t, w ) && undefined !== shows( target, w ) ) : [];
		return both.length > 0 && both.every( ( w ) => shows( t, w ) === shows( target, w ) );
	} );
}

export function wordsAllOwn( { db, block, node } ) {
	return ! node?.innerBlocks?.length && ! db.prepare( "SELECT 1 FROM block_attributes WHERE block_slug = ? AND ( attr_name = 'ref' OR attr_name GLOB '*Ref' ) LIMIT 1" ).get( block );
}

export function wordsReach( { cal, attr, prop, target, targets, readAt, widths, leaf = false } ) {
	const c = cal?.settings?.[ attr ];
	const reach = new Set( ( c?.reaches ?? [] ).map( LOOSE ) );
	const reads = ( t ) => widths.map( ( w ) => readAt( t.id, w ) ).filter( ( s ) => s && ! s.missing );
	const here = reads( target );
	// A part whose text is symbols only (a tick, a plus: no letter or digit) holds no words, so it never stands for the words a setting shows.
	if ( here.some( ( s ) => 'string' === typeof s.words && '' !== s.words.trim() && ! /[\p{L}\p{N}]/u.test( s.words ) ) ) {
		return false;
	}
	// A setting on the block's root reaches the words of the blocks inside it too, which no read of this node covers.
	if ( ! c || ( ! leaf && ( c.slots || [ c.slot ] ).includes( '' ) ) || ! reach.has( LOOSE( target.slot ) ) || ! here.length || ! here.every( ( s ) => s.textLines ) ) {
		return false;
	}
	const owned = ( slot ) => Object.values( cal.settings ).some( ( o ) => o !== c && paintedProps( o ).includes( prop ) && ! o.state && ( o.slots || [ o.slot ] ).some( ( p ) => LOOSE( p ) === LOOSE( slot ) ) );
	const same = ( t ) => widths.every( ( w ) => {
		const [ a, b ] = [ readAt( t.id, w ), readAt( target.id, w ) ];
		return ! a || a.missing || ! b || b.missing || a.styles?.[ prop ] === b.styles?.[ prop ];
	} );
	// The root of such a block reading the same words is the element around them, not other words.
	const said = ( t ) => reads( t ).map( ( s ) => String( s.words ?? '' ).replace( /\s+/g, ' ' ).trim() ).join( '|' );
	const around = ( t ) => leaf && '' === t.slot && said( t ) === said( target );
	return targets.filter( ( t ) => t !== target && reach.has( LOOSE( t.slot ) ) && reads( t ).some( ( s ) => s.textLines ) && ! owned( t.slot ) && ! around( t ) ).every( same );
}
