// Chrome rule: the tablet and mobile tiers of the blocks inside a mega panel. The drawer reuses each mega panel's post inside its
// accordion row, and the draft draws its own drawer copy of that panel at 768 and 375. The panel's drawer settings carry the part of
// that look the panel owns (apply-chrome-drawer-look.mjs: the shell, the link row's colours and sizes, the card); what is left is each
// block's own layout and type there (a link row's padding, gap and alignment, a title's line height, a card's border). Each block takes
// those from its counterpart in the copy, as the tablet and mobile tiers beside the desktop value it already holds.
//   - Counterpart: the block's own draft element (the inventory element with the block's template key) is paired by words. A worded
//     leaf (or a picture) takes the copy leaf with the same words (the n-th of equal words, when the panel and the copy hold the same
//     number of them; pictures are counted the same way); a box takes the copy box that sits above the counterparts of its worded leaves as many levels as the draft's box sits
//     above them, and only when that copy box holds no other words in flow (a tag laid over its picture takes no room). No counterpart writes nothing.
//   - Values: every setting of the block the framework database gives a tier object, no state and a part of the block's own box
//     (no part, or `wrapper`, `inner`, `content-band`), read from the counterpart at 768 and 375 through the shared reader
//     (fill-part-look.mjs::primitive, toSetting; apply-chrome-drawer-look.mjs::partStyle). A value counts where the copy states it, and
//     where the block holds a desktop value that the drawer would otherwise carry over (a box's padding or gap, a text block's size or
//     letter spacing: the block paints its own over whatever the drawer's layout gives, so the copy's computed value is the one to
//     match). Both tiers are written, as a deep merge, where either differs from the block's desktop value. A box's height is read
//     before its minimum height, so a copy that states a `height` writes it once.
//   - A child the copy gives a stated width (`width` or `min-width` above 0px) is a fixed column that wide (`columnTiers`).
//   - A setting that holds one value for every width (font family, colour, ground, a letter spacing with no tier object) cannot take a
//     tier: its value at 768 and 375 is written as a scoped @media rule in the block's Additional CSS (`scalarsFor`).
//   - No double paint: a property the panel's own drawer settings paint on the same element of the copy (drawerLook's `claimed`) is
//     left to them. A box property they paint on some sides only (`drawerLinkPaddingY` paints padding-block) keeps the copy's other
//     sides and takes 0px on the painted ones, so the block's own padding does not add to the panel's.
// A grid's columns and gap belong to drawerGridRule and the aside link button to drawerButtonRule: neither is written here.
import { declared, drawerLook, INHERITED, MEDIA, ownCopy, panelRows, partStyle, treeCached, wordsOf } from './apply-chrome-drawer-look.mjs';
import { drawerGridRule } from './apply-chrome-drawer-grid.mjs';
import { primitive, toSetting } from './fill-part-look.mjs';
import { blockRows } from './db.mjs';
import { settle } from './apply-chrome-records.mjs';
import { mediaRule, scopedCssPuts, TIER_RANGES } from './fill-width-gate.mjs';

const TIERS = [ [ 'tablet', '768' ], [ 'mobile', '375' ] ];
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
// The parts of a block that are its own box: the outer wrapper, the inner flex box and the padded content band.
const OWN_PARTS = new Set( [ 'wrapper', 'inner', 'content-band' ] );
// The properties a box hands down to its words, whose computed value is the layout's unless the copy states it.
const HANDED_DOWN = new Set( [ ...INHERITED, 'text-align' ] );
// The CSS properties this rule reads from the copy: the box's own layout, and the text it hands down. A setting whose property needs
// companions this rule does not read (a position with its insets, a width with its sizing mode) is left to the rules that read them.
const READS = new Set( [ 'padding', 'margin', 'gap', 'align-items', 'justify-content', 'border-width', 'border-radius', 'min-height', 'height', ...HANDED_DOWN ] );
// The properties a setting with no tier object holds that this rule carries to the drawer's widths as a scoped @media rule.
const SCALAR_READS = new Set( [ 'font-family', 'letter-spacing', 'color', 'background-color' ] );
// The sides of a box property that the panel's own settings paint: `padding` all four, `padding-block` the top and bottom (likewise margin).
const SIDES_OF = { padding: SIDES, 'padding-block': [ 'top', 'bottom' ], margin: SIDES, 'margin-block': [ 'top', 'bottom' ] };
const paintedSides = ( prop, claimed ) => [ ...new Set( [ prop, `${ prop }-block` ].filter( ( p ) => claimed?.has( p ) ).flatMap( ( p ) => SIDES_OF[ p ] ?? [] ) ) ];

// Two setting values are the same where their sides, corners and numbers are (the order a box lists its sides in carries nothing).
const canon = ( v ) => ( v && 'object' === typeof v ? Object.fromEntries( Object.keys( v ).sort().map( ( k ) => [ k, canon( v[ k ] ) ] ) ) : 'number' === typeof v ? Math.round( v * 100 ) / 100 : v );
const same = ( a, b ) => JSON.stringify( canon( a ) ) === JSON.stringify( canon( b ) );
const tiered = ( v ) => !! v && 'object' === typeof v && ( 'desktop' in v || 'tablet' in v || 'mobile' in v );
// A setting's desktop value: a tier object's own `desktop`, else the value itself (a flat box is the desktop one).
const desktop = ( v ) => ( tiered( v ) ? v.desktop : v );
const held = ( v ) => null != v && '' !== v && ! ( 'object' === typeof v && ! Object.keys( v ).length );
const templateOf = ( key ) => String( key ).replace( /#\d+$/, '' );

// The block's tier-object settings on its own box, the names of all its settings and their defaults, once per database handle and block.
const rowsByDb = new WeakMap();
function ownRows( db, block ) {
	rowsByDb.has( db ) || rowsByDb.set( db, new Map() );
	const cache = rowsByDb.get( db );
	if ( ! cache.has( block ) ) {
		const { rows, names } = blockRows( block, db );
		const own = ( r ) => ! r.css_state && r.css_property && ( ! r.css_element || OWN_PARTS.has( r.css_element ) );
		cache.set( block, {
			names,
			defaults: new Map( rows.map( ( r ) => [ r.attr_name, r.default_value ] ) ),
			rows: rows.filter( ( r ) => r.is_responsive && 'tier_object' === r.tier_shape && own( r ) ),
			// The settings that hold one value for every width (no tier object) and paint a look a drawer changes: they cannot take a tier.
			scalars: rows.filter( ( r ) => ! r.is_responsive && SCALAR_READS.has( r.css_property ) && ! r.css_state && ( ! r.css_element || OWN_PARTS.has( r.css_element ) || 'background' === r.css_element ) ),
		} );
	}
	return cache.get( block );
}

// The CSS properties the panel's own drawer settings (the ones this pass writes and the ones it already holds) paint, by the template of the element of the copy (every repeat of a row is the
// same template): Map( template -> Set( property ) ). Once per panel copy.
const claimsByCopy = new WeakMap();
function claimsOf( found, ctx ) {
	if ( ! claimsByCopy.has( found.panelCopy ) ) {
		const claimed = [];
		const { nodes, panel, tree, panelCopy } = found;
		const panelAttrs = Object.values( ctx.all?.blocks ?? {} ).find( ( b ) => 'sgs/mega-panel' === b.block )?.attrs ?? {};
		drawerLook( { panelCopy, tree, nodes, panel, snapshot: ctx.snapshot, records: ctx.recordsIndex, ...panelRows( ctx.db ), refused: [], claimed, panelAttrs } );
		const map = new Map();
		claimed.forEach( ( { key, prop } ) => map.set( templateOf( key ), ( map.get( templateOf( key ) ) ?? new Set() ).add( prop ) ) );
		claimsByCopy.set( found.panelCopy, map );
	}
	return claimsByCopy.get( found.panelCopy );
}

// What a leaf of a list of elements is paired by: its words, or `(picture)` for a picture with none.
const markOf = ( e ) => wordsOf( e ) || ( MEDIA.test( e.tag ) ? '(picture)' : '' );
// The leaves of a list of elements: those with words and no worded child, and the pictures with no picture inside.
function leavesOf( list ) {
	const parents = new Set( list.filter( markOf ).map( ( e ) => e.parentKey ) );
	return list.filter( ( e ) => markOf( e ) && ! parents.has( e.key ) );
}
const chainOf = ( e, byKey ) => {
	const out = [];
	for ( let x = e; x; x = byKey.get( x.parentKey ) ) {
		out.push( x );
	}
	return out;
};
const lowestShared = ( list, byKey ) => {
	const chains = list.map( ( e ) => chainOf( e, byKey ) );
	return chains[ 0 ].find( ( x ) => chains.every( ( c ) => c.includes( x ) ) ) ?? null;
};

// Whether `e` is laid over the box `top` (it or a box between them is positioned absolute or fixed): it takes no room in the box.
function overlaid( e, top, byKey ) {
	for ( let x = e; x && x !== top; x = byKey.get( x.parentKey ) ) {
		if ( /^(?:absolute|fixed)$/.test( declared( x.attrs?.style, 'position' ) ?? '' ) ) {
			return true;
		}
	}
	return false;
}

// The element of the draft's drawer copy that answers for `own` (an element of the panel's own surface), or null.
export function counterpartOf( own, ownInventory, copyTree, panelCopy ) {
	const ownTree = treeCached( ownInventory );
	const mine = leavesOf( [ own, ...ownTree.below( own ) ] );
	const inCopy = leavesOf( [ panelCopy, ...copyTree.below( panelCopy ) ] );
	const everywhere = leavesOf( ownInventory );
	const pairs = mine.map( ( leaf ) => {
		const there = everywhere.filter( ( e ) => markOf( e ) === markOf( leaf ) );
		const copies = inCopy.filter( ( e ) => markOf( e ) === markOf( leaf ) );
		return there.length && there.length === copies.length ? [ leaf, copies[ there.indexOf( leaf ) ] ] : null;
	} ).filter( Boolean );
	if ( ! pairs.length ) {
		return null;
	}
	// The draft's box sits `up` levels above the lowest box that holds the matched leaves; the copy's box sits as far above theirs.
	const low = lowestShared( pairs.map( ( [ leaf ] ) => leaf ), ownTree.byKey );
	const up = chainOf( low, ownTree.byKey ).indexOf( own );
	if ( up < 0 ) {
		return null;
	}
	let at = lowestShared( pairs.map( ( [ , copy ] ) => copy ), copyTree.byKey );
	for ( let i = 0; i < up && at; i++ ) {
		at = copyTree.byKey.get( at.parentKey ) ?? null;
	}
	if ( ! at || ! chainOf( at, copyTree.byKey ).includes( panelCopy ) || at === panelCopy ) {
		return null;
	}
	const matched = new Set( pairs.map( ( [ , copy ] ) => copy ) );
	return leavesOf( [ at, ...copyTree.below( at ) ] ).every( ( e ) => matched.has( e ) || overlaid( e, at, copyTree.byKey ) ) ? at : null;
}

// The copy's computed values at width `w` in the shape the shared reader takes: the part reader's styles, the display the inventory
// records at that width, and a border side the paint record leaves out (it records a side only where it paints) as no border.
function stylesAt( copy, byKey, top, w ) {
	const { styles, states } = partStyle( copy, byKey, top, w );
	'display' in styles || null == ( copy.displayAt?.[ w ] ?? copy.display ) || ( styles.display = copy.displayAt?.[ w ] ?? copy.display );
	'flex-direction' in styles || null == copy.flexDirection || ( styles[ 'flex-direction' ] = copy.flexDirection );
	// A flex or grid box that states no gap computes `normal`, which the shared reader takes as no gap.
	if ( /flex|grid/.test( styles.display ?? '' ) ) {
		[ 'row-gap', 'column-gap' ].forEach( ( p ) => p in styles || ( styles[ p ] = 'normal' ) );
	}
	if ( 'font-size' in styles ) {
		SIDES.forEach( ( side ) => `border-${ side }-width` in styles || ( styles[ `border-${ side }-width` ] = '0px' ) );
	}
	return { styles, states };
}

// Whether the settings that give a value its unit (`fontSizeUnit`) already hold the unit the value was read in: one unit serves every
// tier, so a tier in another unit is not written. A zero is the same in every unit.
function companionsHold( extra, saved, defaults ) {
	return Object.entries( extra ?? {} ).every( ( [ attr, unit ] ) => {
		const standing = attr in saved ? saved[ attr ] : defaults.get( attr ) && JSON.parse( defaults.get( attr ) );
		return standing === unit;
	} );
}

// The block's tier settings, per tier, from its counterpart `copy`: [ { attr, value: { tablet, mobile }, what } ].
function tiersFor( { rows, names, defaults, saved, copy, byKey, top, claimed, snapshot, skip } ) {
	const out = [];
	const read = TIERS.map( ( [ tier, w ] ) => [ tier, stylesAt( copy, byKey, top, w ) ] );
	// A box's height setting is read before its minimum: a copy that states a `height` also answers the minimum's read (the shared
	// statedness takes either), and the block would paint the same size twice.
	const sized = new Set();
	for ( const row of [ ...rows ].sort( ( a, b ) => ( 'height' === b.css_property ) - ( 'height' === a.css_property ) ) ) {
		if ( skip.has( row.attr_name ) ) {
			continue;
		}
		// The first property of the setting that the copy gives a value for.
		for ( const prop of String( row.css_property ).split( ',' ).map( ( p ) => p.trim() ).filter( ( p ) => READS.has( p ) ) ) {
			const sides = paintedSides( prop, claimed );
			if ( claimed?.has( prop ) && ! sides.length ) {
				break;
			}
			if ( 'min-height' === prop && sized.has( 'height' ) ) {
				break;
			}
			const stated = read[ 0 ][ 1 ].states( prop );
			// A value counts where the copy states it, and where the block holds a desktop value that the drawer would carry over
			// (`carried`: the shared reader then reads a copy that paints nothing as its initial value, where the block would paint its
			// desktop value: a letter spacing the copy leaves at `normal`).
			const carried = held( desktop( saved?.[ row.attr_name ] ) );
			if ( ! stated && ! carried ) {
				continue;
			}
			const value = {};
			let readable = true;
			for ( const [ tier, { styles } ] of read ) {
				const plain = primitive( prop, styles, row, carried );
				if ( null == plain ) {
					readable = false;
					break;
				}
				const taken = sides.length && 'object' === typeof plain ? { ...plain, ...Object.fromEntries( sides.map( ( s ) => [ s, 0 ] ) ) } : plain;
				const set = toSetting( { ...row, css_property: prop }, taken, { names, snapshot, log: [] } );
				if ( set.why || null == set.value || '' === set.value || ! ( 0 === set.value || companionsHold( set.extra, saved, defaults ) ) ) {
					readable = false;
					break;
				}
				value[ tier ] = set.value;
			}
			if ( ! readable ) {
				continue;
			}
			sized.add( prop );
			if ( TIERS.some( ( [ tier ] ) => ! same( value[ tier ], desktop( saved?.[ row.attr_name ] ) ) ) ) {
				out.push( { attr: row.attr_name, value, what: `${ prop }${ sides.length ? ` (the panel paints ${ sides.join( ', ' ) })` : '' }` } );
			}
			break;
		}
	}
	return out;
}

// The CSS value a scalar setting's tier rule paints: a preset the setting resolves to, else the copy's own computed value.
function cssOf( prop, set, styles ) {
	const v = String( set.value );
	if ( 'font-family' === prop ) {
		return /^[\w-]+$/.test( v ) ? `var(--wp--preset--font-family--${ v })` : styles[ 'font-family' ];
	}
	if ( 'letter-spacing' === prop ) {
		return styles[ 'letter-spacing' ];
	}
	return /^#/.test( v ) || 'transparent' === v ? v : `var(--wp--preset--color--${ v })`;
}

// The selector, relative to the block (`&`), of the part a setting paints, from the framework database's placements of that setting.
function scopeOf( db, block, row ) {
	const hit = db.prepare( "SELECT part, selector FROM setting_placements WHERE block_slug = ? AND setting = ? AND state = '' AND kind = 'value' AND props LIKE ? LIMIT 1" ).get( block, row.attr_name, `%"${ row.css_property }"%` );
	if ( ! hit ) {
		return null;
	}
	if ( hit.part.startsWith( 'ROOT' ) ) {
		return `&${ hit.part.slice( 4 ) }`;
	}
	return new RegExp( `>\\s*\\.${ hit.part }\\b` ).test( hit.selector ) ? `& > .${ hit.part }` : `& .${ hit.part }`;
}

// A setting that holds one value for every width (a font family, a letter spacing on a block that has no tier for it, a ground) cannot
// take the drawer's: its counterpart's value at 768 and 375 is written as a scoped @media rule in the block's Additional CSS
// (lib/fill-width-gate.mjs::scopedCssPuts), over the tier's range, where it differs from what the setting paints at desktop.
// [ { rule, what } ], one per property.
function scalarsFor( { db, block, rows, names, defaults, saved, copy, byKey, top, claimed, snapshot } ) {
	const out = [];
	const read = TIERS.map( ( [ tier, w ] ) => [ tier, stylesAt( copy, byKey, top, w ) ] );
	for ( const row of rows ) {
		const prop = row.css_property;
		if ( claimed?.has( prop ) ) {
			continue;
		}
		const carried = held( saved?.[ row.attr_name ] );
		if ( ! read[ 0 ][ 1 ].states( prop ) && ! carried ) {
			continue;
		}
		const standing = row.attr_name in saved ? saved[ row.attr_name ] : ( defaults.get( row.attr_name ) ? JSON.parse( defaults.get( row.attr_name ) ) : null );
		const css = {};
		let differs = false;
		for ( const [ tier, { styles } ] of read ) {
			const plain = primitive( prop, styles, row, carried );
			const set = null == plain ? null : toSetting( { ...row }, plain, { names, snapshot, log: [] } );
			if ( ! set || set.why || null == set.value || '' === set.value ) {
				differs = false;
				break;
			}
			differs ||= ! companionsHold( set.extra, saved, defaults ) || ! same( set.value, standing );
			css[ tier ] = cssOf( prop, set, styles );
		}
		const scope = differs && Object.keys( css ).length === TIERS.length && scopeOf( db, block, row );
		if ( scope ) {
			const ranges = css.tablet === css.mobile ? [ [ [ 0, TIER_RANGES.tablet[ 1 ] ], css.tablet ] ] : [ [ TIER_RANGES.tablet, css.tablet ], [ TIER_RANGES.mobile, css.mobile ] ];
			out.push( { rule: ranges.map( ( [ range, v ] ) => mediaRule( range, `${ scope } { ${ prop }: ${ v }; }` ) ).join( ' ' ), what: `${ prop } ${ JSON.stringify( css ) } (${ row.attr_name } holds one value for every width)` } );
		}
	}
	return out;
}

// The column a child of a flex row holds in the copy: where the copy states a width (`width` or `min-width`, in px, above 0) the child
// is a fixed column that wide (`sgsChildSizing` fixed with `sgsChildWidth`, a pair: neither means anything alone, and neither names
// a CSS property the shared reader could read). Each tier takes the width the copy draws at its viewport.
function columnTiers( { names, saved, copy } ) {
	const stated = [ 'width', 'min-width' ].map( ( p ) => String( declared( copy.attrs?.style, p ) ?? '' ) ).find( ( v ) => /^\d*\.?\d+px$/.test( v ) && parseFloat( v ) > 0 );
	if ( ! stated || ! names.has( 'sgsChildSizing' ) || ! names.has( 'sgsChildWidth' ) ) {
		return [];
	}
	const width = Object.fromEntries( TIERS.map( ( [ tier, w ] ) => [ tier, copy.resolved?.[ w ]?.width ] ) );
	if ( ! Object.values( width ).every( ( v ) => /^\d*\.?\d+px$/.test( String( v ?? '' ) ) && parseFloat( v ) > 0 ) ) {
		return [];
	}
	return [ [ 'sgsChildSizing', Object.fromEntries( TIERS.map( ( [ tier ] ) => [ tier, 'fixed' ] ) ) ], [ 'sgsChildWidth', width ] ]
		.filter( ( [ attr, value ] ) => TIERS.some( ( [ tier ] ) => ! same( value[ tier ], desktop( saved?.[ attr ] ) ) ) )
		.map( ( [ attr, value ] ) => ( { attr, value, what: `fixed column ${ JSON.stringify( width ) }` } ) );
}

export function drawerTiersRule( ctx ) {
	if ( ctx.target.slot || ! ctx.block || ! ctx.db || [ 'sgs/mega-panel', 'sgs/button' ].includes( ctx.block ) ) {
		return [];
	}
	const found = ownCopy( ctx );
	// The panel's own surface: its inventory holds the panel and nothing else, so equal words in it are the panel's own repeats.
	const inventory = ctx.clientData?.inventories?.[ ctx.surface?.name ] ?? [];
	const own = found?.panelCopy && inventory.find( ( e ) => e.key === ctx.target.tpl );
	const copy = own && counterpartOf( own, inventory, found.tree, found.panelCopy );
	if ( ! copy ) {
		return [];
	}
	// What the grid and button rules write is theirs.
	const skip = new Set( drawerGridRule( ctx ).map( ( i ) => i.prop ) );
	const { rows, names, defaults, scalars } = ownRows( ctx.db, ctx.block );
	const claimed = claimsOf( found, ctx ).get( templateOf( copy.key ) );
	const saved = ctx.saved ?? {};
	// The scoped rules go in the block's Additional CSS, with its scope key and label (scopedCssPuts), as one settle.
	const css = scalarsFor( { db: ctx.db, block: ctx.block, rows: scalars, names, defaults, saved, copy, byKey: found.tree.byKey, top: found.panelCopy, claimed, snapshot: ctx.snapshot } );
	const node = { attributes: { ...saved, className: [ saved.className, ctx.target.ref ].filter( Boolean ).join( ' ' ) } };
	const scoped = css.length ? [ { prop: 'sgsCustomCss', writes: scopedCssPuts( node, { css: css.map( ( c ) => c.rule ).join( ' ' ), label: 'Drawer look no tier setting holds', index: 0, why: 'drawer look' } ), why: `${ ctx.target.tpl } the draft's drawer copy ${ copy.key } draws ${ css.map( ( c ) => c.what ).join( '; ' ) } in the drawer's widths` } ] : [];
	return [
		...scoped.map( ( i ) => settle( { prop: i.prop, why: i.why, saved, writes: i.writes.map( ( { attr, value } ) => ( { attr, value } ) ) } ) ),
		...[ ...tiersFor( { rows, names, defaults, saved: ctx.saved ?? {}, copy, byKey: found.tree.byKey, top: found.panelCopy, claimed, snapshot: ctx.snapshot, skip } ), ...columnTiers( { names, saved, copy } ) ]
			.map( ( { attr, value, what } ) => settle( { prop: attr, why: `${ ctx.target.tpl } the draft's drawer copy ${ copy.key } draws ${ what } ${ JSON.stringify( value ) } in the drawer's widths`, saved, writes: [ { attr, value, merge: 'deep' } ] } ) ),
	];
}
