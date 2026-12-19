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
//   - the block's own stylesheet does not already paint the value there, and an inherited look differs from the text round the block or the
//     stylesheet states one on that class (needed);
//   - a border's style and colour belong to a line the part draws: its width is written here, or (for the colour) a setting holds it.
// `beyondSettings` in data/part-live-selectors.json names a part whose look has a second live home no setting reaches (the order page's
// status badge, which the badge settings do not paint) or whose element has no setting at all; part-look.mjs reads every look of those.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setAttr } from './tree.mjs';
import { mediaRule, scopedCssPuts, TIER_RANGES } from './fill-width-gate.mjs';
import { COVERS, ICON_MARK } from './fill-part-look.mjs';
import { tokenised } from './fill-residual-css.mjs';
import { SAFE_SLOT, safeCss } from './fill-width-ladder.mjs';
import { parseColour, toHex } from './normalise.mjs';
import { WIDTHS, answer } from './fill-regap.mjs';

export const PASS = 'part-css';
const TIER = { 1440: 'desktop', 768: 'tablet', 375: 'mobile' };
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const CORNERS = [ 'topLeft', 'topRight', 'bottomRight', 'bottomLeft' ];
const INHERITED = new Set( [ 'color', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform' ] );
export const WRITES = [ 'color', 'background-color', 'border-width', 'border-style', 'border-color', 'border-radius', 'box-shadow', 'padding', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform', 'text-decoration' ];
const BLOCKS_DIR = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..', 'plugins', 'sgs-blocks', 'src', 'blocks' );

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

// The rules of a block's stylesheet whose last element is `cls`, as { property: the last value stated }, whatever query they sit in.
const sheets = new Map();
export function sheetOf( block, readFile = ( f ) => ( fs.existsSync( f ) ? fs.readFileSync( f, 'utf8' ) : '' ) ) {
	if ( ! sheets.has( block ) ) {
		const css = readFile( path.join( BLOCKS_DIR, block.split( '/' ).pop(), 'style.css' ) ).replace( /\/\*[\s\S]*?\*\//g, '' );
		sheets.set( block, [ ...css.matchAll( /([^{}]+)\{([^{}]*)\}/g ) ].map( ( m ) => ( { selectors: m[ 1 ].split( ',' ).map( ( s ) => s.trim().replace( /^:where\(\s*|\s*\)$/g, '' ) ), body: m[ 2 ] } ) ) );
	}
	return sheets.get( block );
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

// Whether a look needs writing: `own` is what the block's stylesheet states on the class, `roots` the computed styles round the block per width.
export function needed( { property, values, own, roots } ) {
	const said = familyOf( property ).filter( ( p ) => undefined !== own[ p ] );
	const all = Object.entries( values );
	if ( 1 === said.length && said[ 0 ] === property && all.every( ( [ , v ] ) => sameText( own[ property ], v ) ) ) {
		return false;
	}
	if ( INHERITED.has( property ) ) {
		return said.length > 0 || ! all.every( ( [ w, v ] ) => sameText( rootText( roots?.[ w ], property ), v ) );
	}
	// A clear ground is read only where the locator says the live block paints one (keepInitial, data/part-locators.json).
	if ( 'background-color' === property && all.some( ( [ , v ] ) => 'transparent' === v ) ) {
		return true;
	}
	// A look that paints nothing is written only where the block's stylesheet paints something there.
	return said.length > 0 || ! all.every( ( [ , v ] ) => /^(none|0|transparent|normal)$/.test( v ) );
}

// The live selector of a part on one block: the named one, else the one own class the framework database places the part's settings on.
export function partSelector( { db, block, part, named = null } ) {
	const root = `.sgs-${ block.split( '/' ).pop() }`;
	if ( named ) {
		const sel = named.startsWith( `${ root } ` ) ? named.slice( root.length + 1 ) : named;
		return /[,]|::/.test( sel ) || sel === root ? null : sel;
	}
	const at = db.prepare( "SELECT DISTINCT p.part FROM setting_placements p JOIN block_attributes a ON a.block_slug = p.block_slug AND a.attr_name = p.setting WHERE p.block_slug = ? AND a.css_element = ? AND p.state = ''" ).all( block, part ).map( ( r ) => r.part );
	return 1 === at.length && at[ 0 ].startsWith( `${ root.slice( 1 ) }__` ) && ! /\s/.test( at[ 0 ] ) ? `.${ at[ 0 ] }` : null;
}

// The properties the block's placed settings paint at rest on a class, and through the settings of the named parts.
const placedOn = ( db, block, cls ) => new Set( db.prepare( "SELECT props FROM setting_placements WHERE block_slug = ? AND part = ? AND state = ''" ).all( block, cls ).flatMap( ( r ) => JSON.parse( r.props ) ) );
const placedBy = ( db, block, parts ) => new Set( parts.flatMap( ( part ) => db.prepare( "SELECT p.props FROM setting_placements p JOIN block_attributes a ON a.block_slug = p.block_slug AND a.attr_name = p.setting WHERE p.block_slug = ? AND a.css_element = ? AND p.state = ''" ).all( block, part ) ).flatMap( ( r ) => JSON.parse( r.props ) ) );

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

// The part's own class twice, so a rule on it stands above the block's own text and link rules and below every setting's.
const doubled = ( sel ) => sel.replace( /\.([\w-]+)$/, '.$1.$1' );

// The rule that draws a drawing the draft carries beside a part's words (an arrow before "All orders", lib/fill-part-look-page.mjs `icon:mark`) on
// a part the live block draws no mark for: a box of the drawing's size on the part's own class, before or after its words, painted in the part's
// text colour through the drawing as a mask. null where the selector cannot be written as safe CSS.
export function iconRule( sel, mark ) {
	if ( ! SAFE_SLOT.test( sel ) || ! ( mark?.w > 0 ) || ! ( mark?.h > 0 ) ) {
		return null;
	}
	const strong = doubled( sel );
	const url = `url("data:image/svg+xml,${ encodeURIComponent( mark.svg ).replace( /['()]/g, ( c ) => `%${ c.charCodeAt( 0 ).toString( 16 ).toUpperCase() }` ) }")`;
	const mask = `${ url } center / contain no-repeat`;
	return `& ${ strong }::${ 'after' === mark.side ? 'after' : 'before' } { content: ""; display: inline-block; flex: none; width: ${ n2( mark.w ) }px; height: ${ n2( mark.h ) }px; background-color: currentColor; -webkit-mask: ${ mask }; mask: ${ mask }; }`;
}

// looks: [ { surface, block, part, selector (the named live selector or null), property, draft: { width: value }, conflicts, beyond } ]
// (lib/fill-part-look-modes.mjs `cssLooks`). Returns { writes, unmapped, answered, gaps, rules, notes, bytes }.
export function partCssWrites( { looks, nodes, flat, refOf, reads, db, snapshot = null, unmapped, cap = Infinity, sheet = sheetOf } ) {
	const out = { writes: [], unmapped, answered: [], gaps: [], rules: [], notes: [], bytes: 0 };
	const byBlock = new Map();
	looks.forEach( ( l ) => byBlock.set( l.block, [ ...( byBlock.get( l.block ) || [] ), l ] ) );
	for ( const [ block, list ] of byBlock ) {
		const recs = nodes.filter( ( n ) => n.name === block );
		if ( 1 !== recs.length || ! db.prepare( "SELECT 1 FROM block_attributes WHERE block_slug = ? AND attr_name = 'sgsCustomCss'" ).get( block ) ) {
			continue;
		}
		const rec = recs[ 0 ];
		const node = flat[ rec.index ];
		const roots = textRound( { rec, nodes, reads } );
		const taken = new Set();
		const decls = new Map();
		const rows = [];
		const icons = [];
		for ( const look of list ) {
			if ( ICON_MARK === look.property ) {
				const sel = partSelector( { db, block, part: look.part, named: look.selector } );
				const cls = /\.([\w-]+)$/.exec( sel ?? '' )?.[ 1 ];
				const own = cls && sheet( block ).some( ( r ) => r.selectors.some( ( s ) => new RegExp( `\\.${ cls }::?(before|after)$` ).test( s ) ) );
				const rule = sel && ! own ? iconRule( sel, look.draft?.[ WIDTHS[ 0 ] ] ) : null;
				if ( rule && ! taken.has( `${ sel } ${ ICON_MARK }` ) ) {
					taken.add( `${ sel } ${ ICON_MARK }` );
					icons.push( { sel, rule } );
					rows.push( { look, sel } );
				}
				continue;
			}
			const sel = WRITES.includes( look.property ) && ! look.conflicts?.length ? partSelector( { db, block, part: look.part, named: look.selector } ) : null;
			const cls = sel ? /\.([\w-]+)$/.exec( sel )?.[ 1 ] ?? null : null;
			const values = Object.fromEntries( Object.entries( look.draft || {} ).map( ( [ w, v ] ) => [ w, cssValue( look.property, v ) ] ).filter( ( [ , v ] ) => null !== v ) );
			const keys = [ sel, ...( look.at || [] ) ].map( ( k ) => `${ look.beyond ? sel : '' } ${ k } ${ look.property }` );
			if ( ! sel || ! Object.keys( values ).length || keys.some( ( k ) => taken.has( k ) ) ) {
				continue;
			}
			const held = look.beyond ? new Set() : new Set( [ ...( cls ? placedOn( db, block, cls ) : [] ), ...placedBy( db, block, [ look.part, ...( look.shares || [] ) ] ) ] );
			if ( ( COVERS[ look.property ] || [ look.property ] ).some( ( p ) => held.has( p ) ) ) {
				continue;
			}
			keys.forEach( ( k ) => taken.add( k ) );
			const own = cls ? stated( sheet( block ), cls ) : {};
			if ( ! lineDrawn( { property: look.property, looks: list.filter( ( l ) => !! l.beyond === !! look.beyond ), part: look.part, widthHeld: held.has( 'border-width' ), own } ) || ! needed( { property: look.property, values, own, roots } ) ) {
				continue;
			}
			const written = Object.fromEntries( Object.entries( values ).map( ( [ w, v ] ) => [ w, tokenised( look.property, v, snapshot ).value ] ) );
			if ( ! safeCss( look.property, sel, Object.values( written ) ) ) {
				continue;
			}
			decls.set( sel, [ ...( decls.get( sel ) || [] ), { property: look.property, values: written } ] );
			rows.push( { look, sel } );
		}
		if ( ! decls.size && ! icons.length ) {
			continue;
		}
		const css = [];
		for ( const [ sel, props ] of decls ) {
			// The class twice, so the rule stands above the block's own text and link rules and below every setting's.
			const strong = doubled( sel );
			const body = ( of ) => of.map( ( [ p, v ] ) => `${ p }: ${ v }` ).join( '; ' );
			const base = props.filter( ( d ) => undefined !== d.values[ 1440 ] ).map( ( d ) => [ d.property, d.values[ 1440 ] ] );
			const parts = base.length ? [ `& ${ strong } { ${ body( base ) }; }` ] : [];
			for ( const w of [ 768, 375 ] ) {
				const own = props.filter( ( d ) => undefined !== d.values[ w ] && d.values[ w ] !== d.values[ 1440 ] ).map( ( d ) => [ d.property, d.values[ w ] ] );
				own.length && parts.push( mediaRule( TIER_RANGES[ TIER[ w ] ], `& ${ strong } { ${ body( own ) }; }` ) );
			}
			const text = parts.join( ' ' );
			css.push( text );
			out.rules.push( { node: refOf( node ), block, part: sel, declarations: props.map( ( d ) => d.property ), css: text } );
			out.gaps.push( { node: refOf( node ), block, slot: sel, properties: props.map( ( d ) => d.property ), range: [ 0, Infinity ], css: text, how: PASS, control: props.map( ( d ) => `a ${ d.property } setting on ${ block } ${ sel }` ) } );
		}
		for ( const { sel, rule } of icons ) {
			css.push( rule );
			out.rules.push( { node: refOf( node ), block, part: sel, declarations: [ 'icon-mark' ], css: rule } );
			out.gaps.push( { node: refOf( node ), block, slot: sel, properties: [ 'mask' ], range: [ 0, Infinity ], css: rule, how: PASS, control: [ `a drawing beside the words of ${ block } ${ sel }` ] } );
		}
		const all = css.join( ' ' );
		const bytes = Buffer.byteLength( all );
		if ( out.bytes + bytes > cap ) {
			out.notes.push( `${ refOf( node ) } ${ block }: ${ bytes } bytes of part looks no setting holds would pass the page's Custom CSS cap, so none is written` );
			out.gaps = out.gaps.filter( ( g ) => g.block !== block );
			out.rules = out.rules.filter( ( r ) => r.block !== block );
			continue;
		}
		for ( const x of scopedCssPuts( node, { css: all, index: rec.index, why: 'part looks', label: 'Part looks no setting holds' } ) ) {
			const { before, after } = setAttr( node, { attr: x.attr, value: x.value } );
			out.writes.push( { node: refOf( node ), index: rec.index, block, slot: '', prop: `(part css) ${ x.prop }`, attr: x.attr, before, after, widths: WIDTHS, how: PASS } );
		}
		out.bytes += bytes;
		const done = ( u ) => u.block === block && rows.some( ( r ) => r.look.part === u.slot && r.look.property === u.property && String( u.reason ).startsWith( `part-look ${ r.look.surface }: a look ` ) );
		out.unmapped.filter( done ).forEach( ( u ) => out.answered.push( { ...answer( u, WIDTHS ), settledDetail: `lib/fill-part-css.mjs wrote it as Custom CSS on ${ rows.find( ( r ) => r.look.part === u.slot ).sel } (was: ${ u.reason })` } ) );
		out.unmapped = out.unmapped.filter( ( u ) => ! done( u ) );
		out.notes.push( `${ refOf( node ) } ${ block }: ${ rows.length } look${ 1 === rows.length ? '' : 's' } of ${ decls.size + icons.length } part${ 1 === decls.size + icons.length ? '' : 's' } no setting holds, written in Additional CSS (${ bytes } bytes)` );
	}
	return out;
}
