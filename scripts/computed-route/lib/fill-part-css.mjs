// The looks of a part-look part that no setting holds, written as scoped Custom CSS on the block (Spec 48 FR-48-109). A block that prints
// its own inside (an account's order page, a buy box) has its parts read from the draft by lib/part-look*.mjs, and a look whose part has no
// setting for it is an unmapped row: the residual writer (lib/fill-residual-css.mjs) cannot take it, since no node of the tree is that
// element. This pass writes it on the part's own class.
//
// A row is written where all of these hold; every other row stays unmapped:
//   - the page draws one block of the kind on the surface, and the block has a Custom CSS setting;
//   - the part has one known place on the live page: data/part-live-selectors.json, the block's own declared element, or the one class the
//     framework database's setting_placements names for the part's settings (partSelector);
//   - no placed setting paints the property there: none on the class, and none of a part read from the same draft element (`shares`);
//   - the property is a paint, box or type look (WRITES): never a layout, a margin or a timing;
//   - the block's own stylesheet does not already paint the value there, and an inherited look differs from the text round the block or from the
//     box the part sits in (`apart`, lib/part-holder.mjs), or the stylesheet states one on that class (needed);
//   - a border's style and colour belong to a line the part draws: its width is written here, or (for the colour) a setting holds it;
//   - a hover movement is not one the block's own root motion already holds for this element (`movedByRoot`).
// `beyondSettings` in data/part-live-selectors.json names a part whose look has a second live home no setting reaches (the order page's
// status badge, which the badge settings do not paint) or whose element has no setting at all; part-look.mjs reads every look of those.
import { widestRead } from './per-width.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { setAttr } from './tree.mjs';
import { reaches, sheetOf } from './block-sheet.mjs';
import { onRootClass } from './fill-scoped-selector.mjs';
import { mediaRule, scopedCssPuts, TIER_RANGES } from './fill-width-gate.mjs';
import { COVERS, HIDDEN_BAR, ICON_MARK } from './fill-part-look.mjs';
import { hiddenBarCss } from './fill-scroll-row.mjs';
import { rootNamed } from './key-space.mjs';
import { blockSchema } from './resolve.mjs';
import { GLYPH, glyphRules, OWN_RULE } from './part-look-beyond.mjs';
import { tokenised } from './fill-residual-css.mjs';
import { safeCss, safeSlot } from './fill-width-ladder.mjs';
import { blocksOn, markupOf, paints, tagOf } from './part-own-paint.mjs';
import { parseColour, slugColourOf, snapFontFamily, toHex } from './normalise.mjs';
import { WIDTHS, answer } from './fill-regap.mjs';
import { heldAtWidth, lineWordShows, settingHolding } from './setting-holds.mjs';
import { INHERITED, ruleMeets } from './part-look-fit.mjs';
import { shadowColourAttr } from './shadow-setting.mjs';

export const PASS = 'part-css';
export { sheetOf };

// The sizes a part beyond the settings may state (lib/part-look-beyond.mjs `sized`, `fills`).
const SIZED = new Set( [ 'width', 'min-width', 'max-width', 'height', 'min-height', 'transform', 'display', 'justify-content', 'align-items' ] );
// The looks a part's hover or press may state (lib/part-look-hover-css.mjs), and the resting transition that goes with them.
const HOVERED = new Set( [ 'background-color', 'color', 'border-color', 'box-shadow', 'text-decoration', 'transform', 'opacity' ] );
const POINTED = new Set( [ 'hover', 'active' ] );
// The tick box tokens a site opted in to the shared look draws by default (theme assets/css/choice-controls.css).
const TICK_DEFAULTS = { size: '22px', gap: '10px', margin: '0px' };
// The motion hover's fields (sgsMotion elements.root.hover.state) that hold each hover movement a part's rule could state again.
const MOVES = { translate: [ 'translateX', 'translateY' ], scale: [ 'scale', 'scaleX', 'scaleY' ], rotate: [ 'rotate', 'rotateX', 'rotateY' ], opacity: [ 'opacity' ] };
MOVES.transform = [ ...MOVES.translate, ...MOVES.scale, ...MOVES.rotate ];

// Whether a part's hover movement is already held by the block's motion on its root: Fill settled the part as the block's own draft element
// (`root-held`) and the saved root hover holds that movement, at any device. The motion setting is the owner, because it is editable.
function movedByRoot( { look, node, ref, sel, settled } ) {
	const state = node.attributes?.sgsMotion?.elements?.root?.hover?.state;
	if ( 'hover' !== look.state || ! state || ! settled.some( ( r ) => 'root-held' === r.reason && r.node === ref && r.slot === sel ) ) {
		return false;
	}
	const held = [ state.values, ...Object.values( state.devices || {} ) ];
	return ( MOVES[ look.property ] || [] ).some( ( k ) => held.some( ( v ) => undefined !== v?.[ k ] ) );
}

const mayWrite = ( look ) => !! look.token || ( POINTED.has( look.state ) ? HOVERED.has( look.property ) : WRITES.includes( look.property ) || ( look.sized && SIZED.has( look.property ) ) || ( look.itemPaint && 'background-image' === look.property ) || ( look.direct && 'transition' === look.property ) || ( look.bottomEdge && 'padding-bottom' === look.property ) );
// A layout rule's properties (lib/fill-part-layout.mjs); every other property is refused.
export const LAYOUT_WRITES = new Set( [ 'display', 'grid-template-columns', 'grid-auto-flow', 'grid-auto-columns', 'grid-area', 'grid-column', 'gap', 'row-gap', 'column-gap', 'align-items', 'align-content', 'align-self', 'justify-self', 'justify-content', 'flex-direction', 'flex-wrap', 'flex-basis', 'order', 'margin', 'margin-top', 'margin-bottom', 'margin-left', 'margin-right', 'width', 'height', 'position', 'overflow', 'clip-path', 'white-space', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-radius', 'background-color', 'padding', 'opacity' ] );
const TIER = { 1440: 'desktop', 768: 'tablet', 375: 'mobile' };
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const CORNERS = [ 'topLeft', 'topRight', 'bottomRight', 'bottomLeft' ];
export const BOX_LOOK = /^(border(-|$)|background(-|$)|padding$|box-shadow$)/;
export const WRITES = [ 'color', 'background-color', 'border-width', 'border-style', 'border-color', 'border-radius', 'box-shadow', 'padding', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform', 'text-decoration', 'cursor' ];
const REPO = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..' );

const n2 = ( n ) => Math.round( n * 1000 ) / 1000;
const len = ( v ) => ( 'number' === typeof v ? ( 0 === v ? '0' : `${ n2( v ) }px` ) : String( v ) );
const box = ( v, keys ) => {
	const l = keys.map( ( k ) => len( v[ k ] ?? 0 ) );
	return l.every( ( x ) => x === l[ 0 ] ) ? l[ 0 ] : l.join( ' ' );
};

// A part look's typed value (lib/fill-part-look.mjs::readPart) as CSS text, or null where it holds none.
export function cssValue( property, value ) {
	if ( undefined === value || null === value || '' === value ) {
		return null;
	}
	if ( 'object' === typeof value ) {
		if ( 'box-shadow' === property ) {
			return `${ [ value.x, value.y, value.blur, value.spread ].map( ( v ) => len( v ?? 0 ) ).join( ' ' ) } ${ value.colour }`;
		}
		return box( value, 'border-radius' === property ? CORNERS : SIDES );
	}
	return 'number' === typeof value && 'line-height' !== property ? len( value ) : String( 'number' === typeof value ? n2( value ) : value );
}

export function stated( rules, cls ) {
	const ends = new RegExp( `\\.${ cls.replace( /[-/]/g, '\\$&' ) }$` );
	const out = {};
	for ( const r of rules.filter( ( x ) => x.selectors.some( ( s ) => ends.test( s ) ) ) ) {
		for ( const [ , p, v ] of r.body.matchAll( /([a-z-]+)\s*:\s*([^;]+)/g ) ) {
			out[ p ] = v.trim();
		}
	}
	return out;
}
// What the sheets of every block on a live element paint on it at rest (never a picked or pointed-at rule): the blocks the element
// belongs to first, the owner of the setting last, so its own rules win.
export function restingPaint( sel, block, sheet = sheetOf ) {
	const out = {};
	for ( const r of [ ...blocksOn( sel, block ), block ].flatMap( ( b ) => sheet( b ) ).filter( ( x ) => x.selectors.some( ( s ) => reaches( s, sel ) ) ) ) {
		for ( const [ , p, v ] of r.body.matchAll( /([a-z-]+)\s*:\s*([^;]+)/g ) ) {
			out[ p ] = v.trim();
		}
	}
	return out;
}
const familyOf = ( property ) => ( property.startsWith( 'border-' ) && 'border-radius' !== property ? [ property, 'border', ...SIDES.flatMap( ( s ) => [ `border-${ s }`, property.replace( 'border-', `border-${ s }-` ) ] ) ] : ( 'background-color' === property ? [ property, 'background' ] : ( 'padding' === property ? [ property, ...SIDES.map( ( s ) => `padding-${ s }` ), 'padding-block', 'padding-inline', 'padding-block-start', 'padding-block-end' ] : [ property ] ) ) );

// Whether two texts of one property are the same value: colours by their hex, else the text.
const sameText = ( a, b ) => {
	const hex = ( v ) => {
		const c = parseColour( String( v ) );
		return c ? toHex( c ).toLowerCase() : String( v ).replace( /["'\s]/g, '' ).toLowerCase();
	};
	return undefined !== a && null !== a && hex( a ) === hex( b );
};

// The computed styles round the block per width: its own root's, else the nearest block above it that was read.
export function textRound( { rec, nodes, reads } ) {
	for ( let at = rec; at; at = nodes.find( ( n ) => n.index === at.parent ) ) {
		const t = at.targets.find( ( x ) => '' === ( x.slot ?? '' ) && reads.widths?.[ WIDTHS[ 0 ] ]?.[ x.id ]?.styles );
		if ( t ) {
			return Object.fromEntries( WIDTHS.map( ( w ) => [ w, reads.widths[ w ]?.[ t.id ]?.styles ] ) );
		}
	}
	return {};
}

// What the draft's block root draws of an inherited property at a width, in the part reader's own terms.
function rootText( styles, property ) {
	const v = styles?.[ property ];
	if ( undefined === v ) {
		return null;
	}
	if ( 'font-family' === property ) {
		return String( v ).split( ',' )[ 0 ].trim();
	}
	if ( 'line-height' === property && /px$/.test( v ) ) {
		return String( n2( parseFloat( v ) / parseFloat( styles[ 'font-size' ] ) ) );
	}
	return 'letter-spacing' === property && 'normal' === v ? '0' : String( v );
}

// Whether a look needs writing: `own` is what the block's stylesheet states on the class, `roots` the computed styles round the block per width,
// `apart` whether the draft draws the part's look apart from the box it sits in.
export function needed( { property, values, own, roots, apart = false } ) {
	const said = familyOf( property ).filter( ( p ) => undefined !== own[ p ] );
	const all = Object.entries( values );
	if ( 1 === said.length && said[ 0 ] === property && all.every( ( [ , v ] ) => sameText( own[ property ], v ) ) ) {
		return false;
	}
	if ( INHERITED.has( property ) ) {
		// The box's own text answers for what the part inherits, except a `normal` line height: the live page gives text the theme's line
		// height unless a rule on the element, or a setting that reaches it, says `normal`, and the box's text in the draft is neither.
		const inherits = ( [ w, v ] ) => ! ( 'line-height' === property && 'normal' === v ) && sameText( rootText( roots?.[ w ], property ), v );
		return said.length > 0 || apart || ! all.every( inherits );
	}
	// A clear ground is read only where the live block paints one (lib/part-own-paint.mjs, or the locator's keepInitial).
	if ( 'background-color' === property && all.some( ( [ , v ] ) => 'transparent' === v ) ) {
		return true;
	}
	// A look that paints nothing is written only where the block's stylesheet paints something there.
	return said.length > 0 || ! all.every( ( [ , v ] ) => /^(none|0|transparent|normal)$/.test( v ) );
}

// Whether the block already paints the draft's border colour on the part. A border colour is read off the box with or without a
// line, so a matching width says nothing about it: only the painted colour does. It is the colour calibration measured on the
// part's own box where calibration drew it, else the one the block's stylesheet states for the class.
export function borderColourShown( { calibration = null, sel = '', cls, own, values, snapshot = null } ) {
	const wanted = Object.entries( values );
	const around = sel.split( /[\s>]+/ ).slice( 0, -1 ).filter( Boolean );
	const drawn = Object.keys( calibration?.elements || {} ).filter( ( path ) => ( calibration.pathClasses?.[ path ]?.includes( cls ) || new RegExp( `\\.${ cls }$` ).test( path ) ) && around.every( ( a ) => path.includes( a ) || calibration.pathClasses?.[ path ]?.includes( a.slice( 1 ) ) ) );
	if ( drawn.length ) {
		const side = [ 'border-color', ...SIDES.map( ( s ) => `border-${ s }-color` ) ];
		return wanted.length > 0 && drawn.every( ( path ) => wanted.every( ( [ w, v ] ) => {
			const at = calibration.elements[ path ][ String( 1920 === Number( w ) ? 1440 : w ) ] || {};
			const painted = side.filter( ( p ) => undefined !== at[ p ] );
			return painted.length > 0 && painted.every( ( p ) => sameText( at[ p ], v ) );
		} ) );
	}
	const said = Object.entries( own ).filter( ( [ p ] ) => /^border(-(top|right|bottom|left))?(-color)?$/.test( p ) ).map( ( [ , v ] ) => v );
	return wanted.length > 0 && said.length > 0 && wanted.every( ( [ , v ] ) => said.every( ( text ) => {
		const token = /var\(\s*(--wp--preset--color--[\w-]+)/.exec( text )?.[ 1 ];
		const paint = token ? `var(${ token })` : text.split( /\s+(?![^(]*\))/ ).at( -1 );
		return sameText( tokenised( 'border-color', v, snapshot ).value, paint ) || ! token && sameText( paint, v );
	} ) );
}

// The live selector of a part on one block: the named one, else the one own class the framework database places the part's settings on.
export function partSelector( { db, block, part, named = null } ) {
	const root = `.sgs-${ block.split( '/' ).pop() }`;
	if ( named ) {
		const sel = named.startsWith( `${ root } ` ) ? named.slice( root.length + 1 ) : named;
		// One selector only, and no pseudo-element but the hint words of a box (no setting reaches those on every block).
		return /,|::/.test( sel.replace( /::placeholder$/, '' ) ) || sel === root ? null : sel;
	}
	const at = db.prepare( "SELECT DISTINCT p.part FROM setting_placements p JOIN block_attributes a ON a.block_slug = p.block_slug AND a.attr_name = p.setting WHERE p.block_slug = ? AND a.css_element = ? AND p.state = ''" ).all( block, part ).map( ( r ) => r.part );
	return 1 === at.length && at[ 0 ].startsWith( `${ root.slice( 1 ) }__` ) && ! /\s/.test( at[ 0 ] ) ? `.${ at[ 0 ] }` : null;
}

// The placements at rest on the class a part's live selector ends on whose recorded rule meets that element in one of the ways `meets`
// (lib/part-look-fit.mjs::ruleMeets).
const onClass = ( { db, block, cls, sel, meets } ) => ( cls ? db.prepare( "SELECT * FROM setting_placements WHERE block_slug = ? AND part = ? AND state = ''" ).all( block, cls ).filter( ( r ) => meets.includes( ruleMeets( { block, selector: sel, recorded: r.selector } ) ) ) : [] );
const propsOf = ( rows ) => rows.flatMap( ( r ) => JSON.parse( r.props ) );

// The settings that paint any of `props` at rest through the placements `placed` or the named parts, as `attr, attr`.
const holders = ( db, block, placed, parts, props ) => {
	const rows = [ ...placed, ...parts.flatMap( ( part ) => db.prepare( "SELECT p.setting, p.props FROM setting_placements p JOIN block_attributes a ON a.block_slug = p.block_slug AND a.attr_name = p.setting WHERE p.block_slug = ? AND a.css_element = ? AND p.state = ''" ).all( block, part ) ) ];
	return [ ...new Set( rows.filter( ( r ) => JSON.parse( r.props ).some( ( p ) => props.includes( p ) ) ).map( ( r ) => r.setting ) ) ].sort().join( ', ' );
};

// Whether a setting's saved value shows the draft's text `css` of `property` at the widest width: a colour by the palette, a font by its
// family slug, a box by its desktop sides, a divider line by the field the property names, a number with or without its unit, a line height by
// its number or by the word its unit setting holds (`unit`; `normal`: what the word measures in the element's font).
export function settingShows( { property, saved, css, snapshot = null, fontPx = null, colour = null, unit = '', normal = null } ) {
	const word = 'line-height' === property ? lineWordShows( { saved: heldAtWidth( saved, 1440 ), unit, css, normal } ) : null;
	if ( null !== word ) {
		return word;
	}
	if ( undefined === saved || null === saved || '' === saved || undefined === css ) {
		return false;
	}
	if ( 'box-shadow' === property && colour ) {
		return shadowShows( { saved, colour, css, snapshot } );
	}
	if ( 'object' === typeof saved ) {
		const at = saved.desktop ?? saved;
		const field = LINE_FIELD[ property ];
		if ( field && 'object' === typeof at && LINE_KEYS.some( ( k ) => k in at ) ) {
			return lineShows( { field, held: at[ field ], css, snapshot } );
		}
		return 'object' === typeof at ? box( at, 'border-radius' === property ? CORNERS : SIDES ) === css : sameLength( at, css );
	}
	if ( 'font-family' === property && snapshot && snapFontFamily( css, snapshot ) === saved ) {
		return true;
	}
	if ( /colou?r/.test( property ) && snapshot ) {
		const shade = slugColourOf( snapshot, saved ) ?? saved;
		return sameText( 'object' === typeof shade ? toHex( shade ) : shade, css );
	}
	// A letter spacing is saved in ems of the part's own text size.
	if ( 'letter-spacing' === property && fontPx && Math.abs( Number( saved ) * fontPx - parseFloat( css ) ) < 0.05 ) {
		return true;
	}
	return sameLength( saved, css );
}
// A shadow saved as its lengths, its colour in the setting beside it (lib/shadow-setting.mjs), is one value: both must show the
// draft's `x y blur spread colour`.
function shadowShows( { saved, colour, css, snapshot } ) {
	const drawn = /^(.*?)\s+((?:rgba?|hsla?)\([^)]*\)|#[0-9a-f]{3,8})$/i.exec( String( css ) );
	const lengths = ( v ) => String( v ).trim().split( /\s+/ ).map( ( n ) => parseFloat( n ) ).join( ' ' );
	const shade = ( snapshot ? slugColourOf( snapshot, colour ) : null ) ?? colour;
	return !! drawn && lengths( saved ) === lengths( drawn[ 1 ] ) && sameText( 'object' === typeof shade ? toHex( shade ) : shade, drawn[ 2 ] );
}

// A divider line's saved value ({ width, style, colour }) is one edge's line, so it shows a width or style stated on exactly one edge.
const LINE_FIELD = { 'border-width': 'width', 'border-style': 'style', 'border-color': 'colour' };
const LINE_KEYS = Object.values( LINE_FIELD );
function lineShows( { field, held, css, snapshot } ) {
	if ( undefined === held || '' === held ) {
		return false;
	}
	if ( 'colour' === field ) {
		const shade = ( snapshot ? slugColourOf( snapshot, held ) : null ) ?? held;
		return sameText( 'object' === typeof shade ? toHex( shade ) : shade, css );
	}
	const drawn = String( css ).split( /\s+/ ).filter( ( v ) => ! /^(0(px)?|none)$/.test( v ) );
	return 1 === drawn.length && sameLength( held, drawn[ 0 ] );
}
const sameLength = ( saved, css ) => sameText( String( saved ).replace( /px$/, '' ), String( css ).replace( /px$/, '' ) );

// The outcomes of a declined look that leave nothing to write: the block already paints what the draft draws. Its row is settled, not unmapped.
export const DECLINED_EQUAL = { 'equal-to-block': 'the block already paints the draft value there', 'no-line': 'the draft draws no line there for this border look to belong to', 'a-setting-already-holds-it': 'a setting that paints it already holds the draft value', 'written-through-another-part': 'another part drawn by the same element wrote it', 'the-setting-default-shows-it': 'the setting that paints it draws the draft value left empty', 'used-by-a-block-setting': 'a setting of the block already took this value into what it paints' };

// The properties the block's placed settings paint at rest on a class, and through the settings of the named parts.
export const placedOn = ( db, block, cls ) => new Set( db.prepare( "SELECT props FROM setting_placements WHERE block_slug = ? AND part = ? AND state = ''" ).all( block, cls ).flatMap( ( r ) => JSON.parse( r.props ) ) );
// A gradient border draws its ring on a masked pseudo-element: that layer's ground, padding and radius are the ring's, so they
// hold nothing of the part's own box; nor does a placement on the press class, which is no resting look.
const NOT_A_RING = "NOT EXISTS (SELECT 1 FROM setting_placements m WHERE m.block_slug = p.block_slug AND m.setting = p.setting AND m.part = p.part AND m.props LIKE '%mask-composite%')";
export const placedBy = ( db, block, parts ) => new Set( parts.flatMap( ( part ) => db.prepare( `SELECT p.props FROM setting_placements p JOIN block_attributes a ON a.block_slug = p.block_slug AND a.attr_name = p.setting WHERE p.block_slug = ? AND a.css_element = ? AND p.state = '' AND p.part NOT LIKE 'sgs-pressed%' AND ${ NOT_A_RING }` ).all( block, part ) ).flatMap( ( r ) => JSON.parse( r.props ) ) );

// The saved setting of a part read from the same draft element that already shows a look: the block's own facts name its part and property
// (`block_attributes`), where no placement row does. `shows( name )`: whether that setting shows the look.
function sharerHolding( { db, block, parts, property, shows } ) {
	const props = COVERS[ property ] || [ property ];
	const of = db.prepare( "SELECT attr_name, css_property FROM block_attributes WHERE block_slug = ? AND css_element = ? AND COALESCE( css_state, '' ) = ''" );
	return parts.flatMap( ( part ) => of.all( block, part ) ).find( ( r ) => props.includes( r.css_property ) && shows( r.attr_name ) )?.attr_name ?? null;
}

// A value that paints nothing: empty, `none`, transparent or zero, in any shape a setting or a look holds it.
const drawsNothing = ( v ) => ( v && 'object' === typeof v ? Object.entries( v ).every( ( [ k, x ] ) => 'unit' === k || drawsNothing( x ) ) : /^\s*$|^(undefined|null|none|transparent|rgba\(0, 0, 0, 0\)|0(px)?( 0(px)?)*)$/.test( String( v ) ) );

// The saved setting that already draws the box a look was read from, or null: a setting of another part read from the same element, or the root
// setting of the block, or of a block around it, whose root the draft draws as that element. A box has one owner, whatever value the owner holds.
function boxOwner( { db, block, rec, nodes, flat, look, property, sel } ) {
	const family = familyKey( property );
	const held = ( index, names ) => names.find( ( n ) => ! drawsNothing( flat[ index ].attributes?.[ n ] ) ) ?? null;
	const of = db.prepare( "SELECT attr_name, css_property FROM block_attributes WHERE block_slug = ? AND css_element = ? AND COALESCE( css_state, '' ) = ''" );
	const byPart = held( rec.index, ( look.sameBox ?? look.shares ?? [] ).flatMap( ( p ) => of.all( block, p ) ).filter( ( r ) => r.css_property && familyKey( r.css_property ) === family ).map( ( r ) => r.attr_name ) );
	if ( byPart ) {
		return byPart;
	}
	const at = ( look.at || [] ).map( rootNamed );
	for ( let r = rec; r; r = nodes.find( ( n ) => n.index === r.parent ) ) {
		const tpl = r.targets?.find( ( t ) => '' === t.slot )?.finder?.tpl;
		// The block's own root class is the element itself, not a second box drawn over it.
		if ( ! tpl || ! at.includes( rootNamed( tpl ) ) || ( r === rec && sel === `.sgs-${ r.name.split( '/' ).pop() }` ) ) {
			continue;
		}
		const root = db.prepare( `SELECT p.setting, p.props FROM setting_placements p WHERE p.block_slug = ? AND p.part = 'ROOT' AND p.state = '' AND ${ NOT_A_RING }` ).all( r.name );
		const by = held( r.index, root.filter( ( row ) => JSON.parse( row.props ).some( ( p ) => familyKey( p ) === family ) ).map( ( row ) => row.setting ) );
		if ( by ) {
			return by;
		}
	}
	return null;
}

// Whether a border look belongs to a line the part draws. `widthHeld`: a setting holds the line's width.
export function lineDrawn( { property, looks, part, widthHeld, own } ) {
	if ( ! /^border-(style|color)$/.test( property ) ) {
		return true;
	}
	const of = ( name ) => looks.find( ( l ) => l.part === part && name === l.property )?.draft;
	if ( of( 'border-width' ) ) {
		return true;
	}
	const hidden = Object.values( of( 'border-style' ) || {} ).every( ( v ) => ! v || /^(none|hidden)$/.test( v ) );
	// No line in the draft: only its style is written, to take off one the block's stylesheet draws.
	return hidden ? 'border-style' === property && Object.keys( own ).some( ( p ) => /^border(-|$)/.test( p ) && 'border-radius' !== p ) : 'border-color' === property && widthHeld;
}

// A selector with each class named once. Custom CSS repeats its scope class more often than any settings emitter may (includes/custom-css.php
// SGS_CUSTOM_CSS_SCOPE_REPEAT), so it stands above every rule of the block without a part repeating its own class, and between two of its own
// rules on one element the later one wins.
const single = ( sel ) => sel.replace( /(\.[\w-]+)\1+(?![\w-])/g, '$1' );
// A rule that says how an element is displayed leaves one the block has put away (the `hidden` attribute on the Edit link of an open form) put away:
// Custom CSS stands above the block's own rule for that. `:where()` adds nothing to the rule's weight.
export const unlessHidden = ( sel, props ) => ( props.some( ( d ) => 'display' === d.property && Object.values( d.values ).some( ( v ) => 'none' !== v ) ) ? `${ sel }:where(:not([hidden]))` : sel );

// The rule that draws a drawing the draft carries beside a part's words (an arrow before "All orders", lib/fill-part-look-page.mjs `icon:mark`) on
// a part the live block draws no mark for: a box of the drawing's size on the part's own class, before or after its words, painted in the part's
// text colour through the drawing as a mask. null where the selector cannot be written as safe CSS.
export function iconRule( sel, mark ) {
	if ( ! safeSlot( sel ) || ! ( mark?.w > 0 ) || ! ( mark?.h > 0 ) ) {
		return null;
	}
	const url = `url("data:image/svg+xml,${ encodeURIComponent( mark.svg ).replace( /['()]/g, ( c ) => `%${ c.charCodeAt( 0 ).toString( 16 ).toUpperCase() }` ) }")`;
	const mask = `${ url } center / contain no-repeat`;
	return `& ${ single( sel ) }::${ 'after' === mark.side ? 'after' : 'before' } { content: ""; display: inline-block; flex: none; width: ${ n2( mark.w ) }px; height: ${ n2( mark.h ) }px; background-color: currentColor; -webkit-mask: ${ mask }; mask: ${ mask }; }`;
}

// The properties one shorthand can set between them, so two rules on one element that share a family depend on their order.
const familyKey = ( p ) => ( /^grid-(area|row|column)$/.test( p ) ? 'grid-place' : 'border-radius' === p ? p : /^(border|background|margin|padding|font|flex|text-decoration)(-|$)/.exec( p )?.[ 1 ] ?? p );

// One rule's declarations ([ property, value ]) in their shortest equal form: `place-self` for the two it stands for, and a grid area without the
// `span 1` an unstated end already means.
function shortened( of ) {
	const value = ( p ) => of.find( ( [ q ] ) => q === p )?.[ 1 ];
	const [ down, across ] = [ value( 'align-self' ), value( 'justify-self' ) ];
	const placed = down && across ? [ 'place-self', down === across ? down : `${ down } ${ across }` ] : null;
	return of.filter( ( [ p ] ) => ! placed || 'justify-self' !== p ).map( ( [ p, v ] ) => ( placed && 'align-self' === p ? placed : [ p, 'grid-area' === p ? v.replace( / \/ span 1$/, '' ).replace( /^([^/]+\/[^/]+) \/ span 1$/, '$1' ) : v ] ) );
}

// A selector is written under the block's scope, except one that names the scope itself (`:root:has(&) …`: a part the theme draws outside
// the block), which is written as it stands.
const scoped = ( sel ) => ( sel.startsWith( ':root' ) ? sel : `& ${ sel }` );

// Neighbouring rules ([ { sel, props } ]) as one text: every rule's widest values, then one query for what tablets and phones share, one
// for tablets and one for phones, each holding every rule's values there. A later rule's value would have stood above an earlier rule's narrower
// one, so where the two share a property the later rule states its value again inside the query.
function groupText( rules ) {
	const body = ( of ) => shortened( of ).map( ( [ p, v ] ) => `${ p }: ${ v }` ).join( '; ' );
	const text = ( sel, of ) => ( of.length ? [ `${ scoped( sel ) } { ${ body( of ) }; }` ] : [] );
	const at = ( d, w ) => d.values[ w ] ?? d.values[ 1440 ];
	const changed = ( d, w ) => undefined !== d.values[ w ] && d.values[ w ] !== d.values[ 1440 ];
	const shared = ( d ) => changed( d, 768 ) && d.values[ 768 ] === d.values[ 375 ];
	const restated = new Set();
	const query = ( range, w, changes ) => {
		const before = new Set();
		const inside = [];
		for ( const { sel, props } of rules ) {
			const own = props.filter( changes );
			const of = props.filter( ( d ) => own.includes( d ) || ( undefined !== at( d, w ) && before.has( familyKey( d.property ) ) ) );
			own.forEach( ( d ) => before.add( familyKey( d.property ) ) );
			of.forEach( ( d ) => own.includes( d ) || restated.add( d ) );
			inside.push( ...text( sel, of.map( ( d ) => [ d.property, at( d, w ) ] ) ) );
		}
		return inside.length ? [ mediaRule( range, inside.join( ' ' ) ) ] : [];
	};
	return [
		...rules.flatMap( ( { sel, props } ) => text( sel, props.filter( ( d ) => undefined !== d.values[ 1440 ] ).map( ( d ) => [ d.property, d.values[ 1440 ] ] ) ) ),
		...query( [ TIER_RANGES.mobile[ 0 ], TIER_RANGES.tablet[ 1 ] ], 768, shared ),
		...query( TIER_RANGES.tablet, 768, ( d ) => changed( d, 768 ) && ! shared( d ) ),
		...query( TIER_RANGES.mobile, 375, ( d ) => ( changed( d, 375 ) && ! shared( d ) ) || ( restated.has( d ) && at( d, 375 ) !== at( d, 768 ) ) ),
	].join( ' ' );
}

// The rules as the shortest text that keeps their order: each run of neighbours shares its queries where that is shorter than a query per rule.
export function rulesText( rules ) {
	const best = [ { length: 0, texts: [] } ];
	rules.forEach( ( r, i ) => {
		for ( let from = i; from >= 0; from-- ) {
			const t = groupText( rules.slice( from, i + 1 ) );
			const length = best[ from ].length + t.length + 1;
			if ( ! best[ i + 1 ] || length < best[ i + 1 ].length ) {
				best[ i + 1 ] = { length, texts: [ ...best[ from ].texts, t ] };
			}
		}
	} );
	return best[ rules.length ].texts.filter( Boolean ).join( ' ' );
}

// One rule per look a state gives several parts (`still`: the parts it holds still, whose narrower selector comes after those that move).
const alikeRules = ( rows, state ) => {
	const alike = new Map();
	for ( const { sel, props, still } of [ ...rows ].sort( ( a, b ) => a.still - b.still ) ) {
		const values = props.map( ( d ) => [ d.property, d.values ] ).sort( ( a, b ) => a[ 0 ].localeCompare( b[ 0 ] ) );
		const key = JSON.stringify( [ still, values ] );
		alike.set( key, { sels: [ ...( alike.get( key )?.sels || [] ), `${ single( sel ) }:${ state }` ], props: alike.get( key )?.props ?? props } );
	}
	return [ ...alike.values() ].map( ( { sels, props } ) => groupText( [ { sel: sels.map( ( sel, i ) => ( i ? scoped( sel ) : sel ) ).join( ', ' ), props } ] ) );
};

// The hover rules of a block: parts with one hover look between them share a rule, inside a query that leaves out a touch screen, where a tap
// would hold the hover. The rules that hold a part still come after those that move one, whose wider selector may name it too. A look that differs by width is a rule of its own with its width queries.
export function hoverText( hovers ) {
	const rules = alikeRules( hovers, 'hover' );
	const plain = rules.filter( ( r ) => ! r.includes( '@media' ) );
	return [ ...( plain.length ? [ `@media (hover: hover) { ${ plain.join( ' ' ) } }` ] : [] ), ...rules.filter( ( r ) => r.includes( '@media' ) ) ].join( ' ' );
}

// The pressed rules of a block, for a finger as for a pointer. They are written after the hover rules: a pressed control is pointed at too, and the press wins.
export const pressText = ( presses ) => alikeRules( presses, 'active' ).join( ' ' );

// The size of a text as the server sends it.
export const sentBytes = ( text ) => gzipSync( text ).length;

// The same rules without the spaces a browser does not need, for a page whose rules would otherwise pass its cap. Quoted text is left as it is.
export const tight = ( css ) => css.split( /("[^"]*")/ ).map( ( t, i ) => ( i % 2 ? t : t.replace( /([;{},]) +/g, '$1' ).replace( /([a-z]): +/g, '$1:' ).replace( / +([{}])/g, '$1' ).replace( /;}/g, '}' ).replace( /((?:padding|margin|border-width):)(\S+) (\S+) \2 \3(?=[;}])/g, '$1$2 $3' ).replace( /(?<![\w.])0\.(?=\d)/g, '.' ) ) ).join( '' );

// A layout rule's declarations in this writer's form ([ { property, values: { width: text } } ]), or none where its selector or a value is not safe CSS.
export function layoutProps( { sel, css } ) {
	const by = new Map();
	Object.entries( css ).forEach( ( [ w, decl ] ) => Object.entries( decl ).forEach( ( [ p, v ] ) => by.set( p, { ...( by.get( p ) || {} ), [ w ]: v } ) ) );
	const out = [ ...by ].map( ( [ property, values ] ) => ( { property, values } ) );
	return out.every( ( d ) => LAYOUT_WRITES.has( d.property ) && safeCss( d.property, sel, Object.values( d.values ) ) ) ? out : [];
}

// The states a placement records for the chosen item of a set.
const CHOSEN_STATE = /^(checked|current|selected|\[aria-[a-z]+(="true")?\])$/;

// A rest rule on `sel` stands above the block's own chosen look, so where a saved setting paints `property` on the chosen item of the class
// `cls`, the rule leaves that item out: `sel:not(<what marks it chosen>)`, as the setting's recorded selector marks it (a modifier class or
// attribute on the item, or a checked input before it). `sel` unchanged where no saved setting does.
export function outsideChosen( { db, block, cls, sel, property, attributes = {} } ) {
	if ( ! cls ) {
		return sel;
	}
	const marks = new Set();
	for ( const r of db.prepare( "SELECT * FROM setting_placements WHERE block_slug = ? AND part = ? AND state <> ''" ).all( block, cls ) ) {
		const saved = attributes[ r.setting ];
		if ( ! CHOSEN_STATE.test( r.state ) || undefined === saved || '' === saved || null === saved || ! JSON.parse( r.props ).includes( property ) ) {
			continue;
		}
		// A modifier written alone (`.tile--selected`) marks the item as `.tile.tile--selected` does.
		const recorded = String( r.selector ?? '' ).replace( new RegExp( `(^|[\\s>+~])\\.${ cls }--([\\w-]+)$` ), `$1.${ cls }.${ cls }--$2` );
		const own = new RegExp( `^(.*?)\\.${ cls }((?:\\.[\\w-]+|\\[[^\\]]+\\])*)$` ).exec( recorded );
		if ( ! own ) {
			continue;
		}
		const mark = own[ 2 ].replaceAll( `.${ cls }.`, '.' );
		const before = /((?:input\S*)?:checked)\s*~\s*$/.exec( own[ 1 ] )?.[ 1 ];
		mark ? marks.add( mark ) : before && marks.add( `${ before } ~ *` );
	}
	return [ ...marks ].reduce( ( out, mark ) => `${ out }:not(${ mark })`, sel );
}

// looks: [ { surface, block, part, selector (the named live selector or null), property, draft: { width: value }, conflicts, beyond } ]
// (lib/fill-part-look-modes.mjs `cssLooks`). layouts: [ { surface, block, rules: [ { sel, css: { width: { property: value } } } ] } ] (`layouts`, from
// lib/fill-part-layout.mjs; `only` the copies a loop-card read's rules are for), written after the looks and under the same cap. Returns { writes, unmapped, answered, gaps, rules, notes, bytes }.
export function partCssWrites( { apart = new Set(), calOf = null, looks, layouts = [], statuses = {}, nodes, flat, refOf, reads, db, snapshot = null, settled = [], unmapped, cap = Infinity, draws = () => true, sheet = sheetOf, markup = ( block ) => markupOf( REPO, block.split( '/' ).pop() ) } ) {
	const out = { writes: [], unmapped, answered: [], gaps: [], rules: [], notes: [], bytes: 0 };
	const byBlock = new Map();
	looks.forEach( ( l ) => byBlock.set( l.block, [ ...( byBlock.get( l.block ) || [] ), l ] ) );
	layouts.forEach( ( l ) => byBlock.has( l.block ) || byBlock.set( l.block, [] ) );
	// Why a look was not written, per block, part and property; the first reason given stands.
	const declined = new Map();
	const decline = ( look, code, setting = '' ) => {
		const k = `${ look.block } ${ look.part } ${ look.property }`;
		POINTED.has( look.state ) || declined.has( k ) || declined.set( k, { code, setting, look } );
	};
	for ( const [ block, list ] of byBlock ) {
		const recs = nodes.filter( ( n ) => n.name === block );
		if ( ! recs.length || ! db.prepare( "SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = 'sgsCustomCss'" ).get( block ) ) {
			list.forEach( ( l ) => decline( l, recs.length ? 'no-custom-css-setting' : 'no-block-on-surface' ) );
			continue;
		}
		// The draft draws one look for the surface, so every block of the kind takes it; a look of a part only some blocks draw (`draws`: a header's
		// pill button beside its icon button) goes to those.
		for ( const rec of recs ) {
		const node = flat[ rec.index ];
		// A node the tree draws as another thing than its block's other nodes (`apart`: a swatch filter's chips) takes none of their looks.
		const drawnHere = apart.has( node ) ? [] : list.filter( ( l ) => draws( l, node.attributes || {} ) );
		const roots = textRound( { rec, nodes, reads } );
		const taken = new Map();
		const decls = new Map();
		const narrower = new Map();
		const hovers = new Map();
		const presses = new Map();
		const rows = [];
		const icons = [];
		for ( const look of drawnHere ) {
			if ( ICON_MARK === look.property ) {
				const sel = partSelector( { db, block, part: look.part, named: look.selector } );
				const cls = /\.([\w-]+)$/.exec( sel ?? '' )?.[ 1 ];
				const own = cls && sheet( block ).some( ( r ) => r.selectors.some( ( s ) => new RegExp( `\\.${ cls }::?(before|after)$` ).test( s ) ) );
				const rule = sel && ! own ? iconRule( sel, look.draft?.[ WIDTHS[ 0 ] ] ) : null;
				if ( rule && ! taken.has( `${ sel } ${ ICON_MARK }` ) ) {
					taken.set( `${ sel } ${ ICON_MARK }`, { look, sel } );
					icons.push( { sel, rule } );
					rows.push( { look, sel } );
				}
				continue;
			}
			// The draft's sliding row shows no scroll bar. Written only where the block's own stylesheet makes this element slide (elsewhere
			// it has no bar here), and only where nothing has stated the bar of this element already.
			if ( HIDDEN_BAR === look.property ) {
				const sel = partSelector( { db, block, part: look.part, named: look.selector } );
				const painted = sel ? restingPaint( sel, block, sheet ) : {};
				const cls = /\.([\w-]+)$/.exec( sel ?? '' )?.[ 1 ];
				const stated = cls && new RegExp( `\\.${ cls }(?![\\w-])[^{}]*\\{[^}]*scrollbar-width` ).test( String( node.attributes?.sgsCustomCss ?? '' ) );
				if ( sel && /^(auto|scroll)/.test( painted[ 'overflow-x' ] ?? painted.overflow ?? '' ) && ! stated && ! blockSchema( block )?.scrollbarStyle ) {
					const readAt = Object.keys( look.draft ).map( Number );
					const rule = hiddenBarCss( `& ${ sel }`, readAt.filter( ( w ) => look.draft[ w ] ), readAt );
					icons.some( ( i ) => i.rule === rule ) || icons.push( { sel, rule, what: `the hidden scroll bar of ${ block } ${ sel }`, states: 'scrollbar-width' } );
					rows.push( { look, sel } );
				}
				continue;
			}
			if ( OWN_RULE === look.property ) {
				const rule = look.draft[ WIDTHS.at( -1 ) ];
				icons.some( ( i ) => i.rule === rule ) || icons.push( { sel: look.selector, rule, what: `an order of ${ block } ${ look.selector }` } );
				continue;
			}
			if ( GLYPH === look.property ) {
				for ( const rule of safeSlot( look.selector ) ? glyphRules( look.selector, Object.values( look.draft )[ 0 ] ) : [] ) {
					icons.some( ( i ) => i.rule === rule ) || icons.push( { sel: look.selector, rule, what: `a sign on ${ block } ${ look.selector }` } );
				}
				continue;
			}
			// Opacity at rest is written only to undo a fade a sheet paints on the element (a dimmed caption line): 0 hides a closed part and is left alone.
			const fade = 'opacity' === look.property && ! POINTED.has( look.state ) && ! look.token;
			const row = ( mayWrite( look ) || fade ) && ! look.conflicts?.length ? partSelector( { db, block, part: look.part, named: look.selector } ) : null;
			// A look of an element inside the part (the tick box of its row).
			const sel = row && look.inner ? `${ row } ${ look.inner }` : row;
			const cls = sel ? /\.([\w-]+)$/.exec( sel )?.[ 1 ] ?? null : null;
			if ( movedByRoot( { look, node, ref: refOf( node ), sel, settled } ) ) {
				out.notes.push( `${ refOf( node ) } ${ block }: the hover ${ look.property } of ${ look.part } (${ sel }) is not written, because the block's motion hover holds it on the same element` );
				continue;
			}
			const values = Object.fromEntries( Object.entries( look.draft || {} ).map( ( [ w, v ] ) => [ w, cssValue( look.property, v ) ] ).filter( ( [ , v ] ) => null !== v ) );
			const painted = cls ? restingPaint( sel, block, sheet ) : {};
			const writable = mayWrite( look ) || ( fade && paints( 'opacity', painted.opacity ?? '' ) && Object.values( values ).every( ( v ) => Number( v ) > 0 ) );
			const keys = [ sel, ...( look.at || [] ) ].map( ( k ) => `${ look.beyond ? sel : '' } ${ k } ${ look.property } ${ POINTED.has( look.state ) ? look.state : '' }` );
			if ( ! sel || ! writable || ! Object.keys( values ).length || keys.some( ( k ) => taken.has( k ) ) ) {
				const first = keys.map( ( k ) => taken.get( k ) ).find( Boolean );
				if ( first ) {
					// The look another part took for the same element: whatever became of that one is what became of this.
					// Written on another live element, it stays a row: only the same selector paints this part too.
					const was = declined.get( `${ block } ${ first.look.part } ${ first.look.property }` );
					decline( look, was?.code ?? ( first.sel === sel ? 'written-through-another-part' : 'written-by-the-part-sharing-the-element' ), was?.setting );
				} else {
					decline( look, ! writable ? 'property-not-written' : look.conflicts?.length ? 'draft-copies-differ' : ! sel ? 'no-live-selector' : 'no-draft-value' );
				}
				continue;
			}
			// A part beside another (`like`) has settings of its own for some looks; every other part beyond the settings is reached only by those of a
			// part read from the same draft element that the block draws as the same live element (an order's card and its row).
			const twins = look.beyond && ! look.direct ? ( look.shares || [] ).filter( ( p ) => partSelector( { db, block, part: p, named: list.find( ( l ) => l.part === p && ! l.beyond )?.selector ?? null } ) === sel ) : [];
			const place = { db, block, cls, sel };
			// Whether a setting the node saved shows the look at the widest width: its value, its unit and, for a shadow, the colour beside it.
			const saves = node.attributes || {};
			const shows = ( n, fontPx = null ) => settingShows( { property: look.property, saved: saves[ n ], css: values[ 1440 ] ?? Object.values( values ).at( -1 ), snapshot, fontPx, colour: saves[ shadowColourAttr( n, new Set( Object.keys( saves ) ) ) ], unit: saves[ `${ n }Unit` ], normal: look.normal } );
			const holdsValue = ( n ) => ( undefined !== saves[ n ] && '' !== saves[ n ] ) || ( 'line-height' === look.property && 'normal' === saves[ `${ n }Unit` ] );
			// No setting of the part paints its tick box.
			const held = look.token ? new Set() : look.like ? placedBy( db, block, [ look.part ] ) : look.beyond ? placedBy( db, block, twins ) : new Set( [ ...propsOf( onClass( { ...place, meets: [ 'own' ] } ) ), ...placedBy( db, block, [ look.part, ...( look.shares || [] ) ] ) ] );
			// A tick box look is the site's own token: a part writes it only where its draft differs from the token, on a site that uses the shared look.
			if ( look.token ) {
				const site = snapshot?.choice ? snapshot.choice[ look.token ] ?? TICK_DEFAULTS[ look.token ] : null;
				if ( ! site || Object.values( values ).every( ( v ) => v === site ) ) {
					decline( look, site ? 'equal-to-block' : 'site-without-tick-box-tokens' );
					continue;
				}
			}
			if ( ( COVERS[ look.property ] || [ look.property ] ).some( ( p ) => held.has( p ) ) ) {
				const names = holders( db, block, look.beyond || look.like ? [] : onClass( { ...place, meets: [ 'own' ] } ), look.like ? [ look.part ] : look.beyond ? twins : [ look.part, ...( look.shares || [] ) ], COVERS[ look.property ] || [ look.property ] );
				const saved = names.split( ', ' ).filter( ( n ) => holdsValue( n ) );
				const fontPx = parseFloat( widestRead( list.find( ( l ) => l.part === look.part && 'font-size' === l.property )?.draft ) ?? [ painted[ 'font-size' ] ].find( ( v ) => /px$/.test( v ?? '' ) ) ?? roots?.[ 1440 ]?.[ 'font-size' ] ) || null;
				const shown = saved.some( ( n ) => shows( n, fontPx ) );
				// Left empty, the setting shows the draft where the shop read found its own element drawing the block's default (`atDefault`), or
				// where the look is no more than what the block already paints.
				const own = painted;
				// A border colour is shown only where the block paints that colour (borderColourShown): a line whose width is already right
				// still counts as a line.
				const atDefault = () => names.split( ', ' ).some( ( n ) => 'atDefault' === statuses[ block ]?.[ n ] ) || ( 'border-color' === look.property
					? borderColourShown( { calibration: calOf?.( block ), sel, cls, own, values, snapshot } )
					: ! lineDrawn( { property: look.property, looks: list.filter( ( l ) => !! l.beyond === !! look.beyond ), part: look.part, widthHeld: false, own } ) || ! needed( { property: look.property, values, own, roots, apart: look.apart } ) );
				decline( look, shown ? 'a-setting-already-holds-it' : saved.length ? 'setting-holds-another-value' : atDefault() ? 'the-setting-default-shows-it' : 'setting-left-empty', names );
				continue;
			}
			// The entry's `yields` names a setting family that paints this place itself (the order badge's status colours).
			const family = look.yields && new RegExp( look.yields );
			const yielded = family ? Object.keys( node.attributes || {} ).filter( ( n ) => family.test( n ) && node.attributes[ n ] ).join( ', ' ) : '';
			if ( yielded ) {
				decline( look, 'a-setting-already-holds-it', yielded );
				continue;
			}
			// A setting whose rule paints this element along with others holds the look only while it shows the draft's value here.
			const wider = POINTED.has( look.state ) || look.token || look.like || look.beyond ? [] : onClass( { ...place, meets: [ 'over' ] } );
			const over = wider.filter( ( r ) => JSON.parse( r.props ).some( ( p ) => ( COVERS[ look.property ] || [ look.property ] ).includes( p ) ) ).map( ( r ) => r.setting );
			const showing = over.find( ( n ) => shows( n ) );
			if ( showing ) {
				decline( look, 'a-setting-already-holds-it', showing );
				continue;
			}
			// One owner: a setting of the node that already states this on the very class written keeps it, whatever the part's
			// settings are said not to reach (lib/setting-holds.mjs).
			const owner = ! POINTED.has( look.state ) && cls && sel === `.${ cls }` ? settingHolding( { db, block, attributes: node.attributes, part: cls, prop: look.property, values, snapshot, normal: look.normal } ) : null;
			if ( owner ) {
				decline( look, 'a-setting-already-holds-it', owner );
				continue;
			}
			const sharer = ! POINTED.has( look.state ) && ! look.token && ! look.like && ! look.beyond && look.shares?.length ? sharerHolding( { db, block, parts: look.shares, property: look.property, shows } ) : null;
			if ( sharer ) {
				decline( look, 'written-through-another-part', sharer );
				continue;
			}
			// Two parts read from one draft element (a card that is also its one line of words): the box is the part's whose settings paint a box,
			// as long as that part has the look to write (a menu's items share no one ground where the chosen item's differs, so the others' is written here).
			const boxed = ( parts ) => [ ...placedBy( db, block, parts ) ].some( ( p ) => BOX_LOOK.test( p ) );
			const sameBox = look.sameBox ?? look.shares ?? [];
			if ( ! look.beyond && BOX_LOOK.test( look.property ) && sameBox.length && ! boxed( [ look.part ] ) && list.some( ( l ) => sameBox.includes( l.part ) && l.property === look.property && l.state === look.state && boxed( [ l.part ] ) && ! l.conflicts?.length && Object.values( l.draft || {} ).some( ( v ) => null !== v ) ) ) {
				decline( look, 'written-by-the-part-sharing-the-element' );
				continue;
			}
			// One draft box has one owner: what another part or block already draws of it is not drawn again, and a line's style and colour go with its width.
			if ( ! POINTED.has( look.state ) && ! look.token && ! look.like && BOX_LOOK.test( look.property ) && ! drawsNothing( Object.values( values ) ) ) {
				const line = /^border-(style|color)$/.test( look.property ) ? [ look.property, 'border-width' ] : [ look.property ];
				const by = line.map( ( property ) => boxOwner( { db, block, rec, nodes, flat, look, property, sel } ) ).find( Boolean );
				if ( by ) {
					decline( look, 'written-through-another-part', by );
					continue;
				}
			}
			keys.forEach( ( k ) => taken.set( k, { look, sel } ) );
			const own = painted;
			// A look a setting already took whole (lib/part-look-item-spacing.mjs::unusedLooks) is not stated a second time.
			if ( look.used ) {
				decline( look, 'used-by-a-block-setting' );
				continue;
			}
			const line = look.direct || look.token || lineDrawn( { property: look.property, looks: list.filter( ( l ) => !! l.beyond === !! look.beyond ), part: look.part, widthHeld: held.has( 'border-width' ) || propsOf( wider ).includes( 'border-width' ), own } );
			if ( ! line || ( ! look.direct && ! look.token && ! needed( { property: look.property, values, own, roots, apart: look.apart } ) ) ) {
				decline( look, look.usedAll ? 'used-by-a-block-setting' : line ? 'equal-to-block' : 'no-line' );
				continue;
			}
			const written = Object.fromEntries( Object.entries( values ).map( ( [ w, v ] ) => [ w, tokenised( look.property, v, snapshot, [ Number( w ) ] ).value ] ) );
			if ( ! safeCss( look.property, sel, Object.values( written ) ) ) {
				decline( look, 'unsafe-css' );
				out.notes.push( `${ refOf( node ) } ${ block }: the ${ look.property } of ${ look.part } (${ sel }) is not written, because it cannot be stated as safe CSS` );
				continue;
			}
			const into = 'hover' === look.state ? hovers : 'active' === look.state ? presses : look.beyond ? narrower : decls;
			const ruled = POINTED.has( look.state ) ? sel : outsideChosen( { db, block, cls, sel, property: look.property, attributes: node.attributes } );
			const key = look.still ? `${ ruled } still` : ruled;
			const at = into.get( key ) ?? { sel: ruled, props: [], still: !! look.still };
			at.props.push( { property: look.property, values: written } );
			// A plain text link's room above and below its words (a tap area) takes space on the page only where the link is a box: a button, which has a
			// ground of its own, is one already, and a link whose room is carried by its line's margin (`inLine`) takes none.
			if ( 'padding' === look.property && ! look.inLine && ! POINTED.has( look.state ) && ! held.has( 'background-color' ) && ! propsOf( wider ).includes( 'background-color' ) && ! list.some( ( l ) => l.part === look.part && 'background-color' === l.property ) && ! painted.display && 'a' === tagOf( sel, markup( block ) ) && Object.values( written ).some( ( v ) => /^[^0\s]/.test( v ) ) ) {
				at.props.push( { property: 'display', values: { [ WIDTHS.at( -1 ) ]: 'inline-block' } } );
			}
			into.set( key, at );
			rows.push( { look, sel } );
		}
		const arranged = layouts.filter( ( l ) => l.block === block && ( ! l.only || l.only.includes( rec.index ) ) ).flatMap( ( l ) => l.rules ).map( ( r ) => ( { sel: r.sel, props: layoutProps( r ) } ) );
		arranged.filter( ( r ) => ! r.props.length ).forEach( ( r ) => out.notes.push( `${ refOf( node ) } ${ block }: the arrangement of ${ r.sel } is not written, because it cannot be stated as safe CSS` ) );
		const placing = arranged.filter( ( r ) => r.props.length );
		if ( ! decls.size && ! narrower.size && ! hovers.size && ! presses.size && ! icons.length && ! placing.length ) {
			continue;
		}
		const ordered = [];
		// A part beyond the settings is often a narrower case of one the settings reach, so its rules come after that one's.
		for ( const { sel, props, what = null } of [ ...decls.values(), ...narrower.values(), ...placing.map( ( r ) => ( { ...r, what: 'its place and arrangement' } ) ) ] ) {
			ordered.push( { sel: unlessHidden( single( sel ), props ), props } );
			const text = rulesText( ordered.slice( -1 ) );
			out.rules.push( { node: refOf( node ), block, part: sel, declarations: props.map( ( d ) => d.property ), css: text } );
			out.gaps.push( { node: refOf( node ), block, slot: sel, properties: props.map( ( d ) => d.property ), range: [ 0, Infinity ], css: text, how: PASS, control: what ? [ `${ what } on ${ block } ${ sel }` ] : props.map( ( d ) => `a ${ d.property } setting on ${ block } ${ sel }` ) } );
		}
		for ( const [ state, rule ] of [ ...[ ...hovers.values() ].map( ( r ) => [ 'hover', r ] ), ...[ ...presses.values() ].map( ( r ) => [ 'active', r ] ) ] ) {
			const { sel, props } = rule;
			const text = 'hover' === state ? hoverText( [ rule ] ) : pressText( [ rule ] );
			out.rules.push( { node: refOf( node ), block, part: sel, state, declarations: props.map( ( d ) => d.property ), css: text } );
			out.gaps.push( { node: refOf( node ), block, slot: sel, properties: props.map( ( d ) => d.property ), state, range: [ 0, Infinity ], css: text, how: PASS, control: props.map( ( d ) => `a ${ 'hover' === state ? 'hover' : 'pressed' } ${ d.property } setting on ${ block } ${ sel }` ) } );
		}
		const css = [ rulesText( ordered ), hoverText( [ ...hovers.values() ] ), pressText( [ ...presses.values() ] ) ].filter( Boolean );
		for ( const { sel, rule, what = null, states = null } of icons ) {
			css.push( rule );
			out.rules.push( { node: refOf( node ), block, part: sel, declarations: [ states ?? 'icon-mark' ], css: rule } );
			out.gaps.push( { node: refOf( node ), block, slot: sel, properties: [ states ?? 'mask' ], range: [ 0, Infinity ], css: rule, how: PASS, control: [ what ?? `a drawing beside the words of ${ block } ${ sel }` ] } );
		}
		const whole = onRootClass( css.join( ' ' ), block );
		const all = out.bytes + Buffer.byteLength( whole ) > cap ? tight( whole ) : whole;
		// The page's limit is a share of the bytes it may send, and rules that repeat each other are sent compressed: the looks of the parts of one block
		// are a few words said many times.
		const bytes = sentBytes( all );
		if ( out.bytes + bytes > cap ) {
			out.notes.push( `${ refOf( node ) } ${ block }: ${ bytes } bytes of part looks no setting holds would pass the page's Custom CSS cap, so none is written` );
			drawnHere.forEach( ( l ) => decline( l, 'over-the-css-cap' ) );
			out.gaps = out.gaps.filter( ( g ) => g.node !== refOf( node ) );
			out.rules = out.rules.filter( ( r ) => r.node !== refOf( node ) );
			continue;
		}
		for ( const x of scopedCssPuts( node, { css: all, index: rec.index, why: 'part looks', label: 'Part looks no setting holds' } ) ) {
			const { before, after } = setAttr( node, { attr: x.attr, value: x.value } );
			out.writes.push( { node: refOf( node ), index: rec.index, block, slot: '', prop: `(part css) ${ x.prop }`, attr: x.attr, before, after, widths: WIDTHS, how: PASS } );
		}
		out.bytes += bytes;
		const partCount = new Set( [ ...decls.values(), ...narrower.values(), ...hovers.values(), ...presses.values() ].map( ( r ) => r.sel ) ).size + icons.length;
		const done = ( u ) => u.block === block && rows.some( ( r ) => r.look.part === u.slot && r.look.property === u.property && String( u.reason ).startsWith( `part-look ${ r.look.surface }: a look ` ) );
		out.unmapped.filter( done ).forEach( ( u ) => out.answered.push( { ...answer( u, WIDTHS ), settledDetail: `lib/fill-part-css.mjs wrote it as Custom CSS on ${ rows.find( ( r ) => r.look.part === u.slot ).sel } (was: ${ u.reason })` } ) );
		out.unmapped = out.unmapped.filter( ( u ) => ! done( u ) );
		out.notes.push( `${ refOf( node ) } ${ block }: ${ rows.length } look${ 1 === rows.length ? '' : 's' } of ${ partCount } part${ 1 === partCount ? '' : 's' } no setting holds${ placing.length ? `, and the arrangement of ${ placing.length } of its parts` : '' }, written in Additional CSS (${ bytes } bytes)` );
		}
	}
	// Every row still open names why its look was not written; one the block already paints is settled.
	const still = [];
	for ( const u of out.unmapped ) {
		const d = declined.get( `${ u.block } ${ u.slot } ${ u.property }` );
		if ( ! d || ! String( u.reason ).startsWith( `part-look ${ d.look.surface }: a look ` ) ) {
			still.push( u );
		} else if ( DECLINED_EQUAL[ d.code ] ) {
			out.answered.push( { ...answer( u, WIDTHS ), settledDetail: `${ DECLINED_EQUAL[ d.code ] } (was: ${ u.reason })` } );
		} else {
			still.push( { ...u, code: d.setting ? `${ d.code }: ${ d.setting }` : d.code } );
		}
	}
	out.unmapped = still;
	return out;
}
