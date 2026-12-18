// Where a width-capped box sits in its parent (Spec 48 FR-48-8, R-47-5). A block's width cap can switch side margins on (the
// setting record's `effects`: sgs/text `maxWidth` paints `margin-inline: auto` beside its max-width), so a box the draft caps and
// leaves at the start edge came out centred: its 0px margins were judged equal to the block's default look, which is drawn with
// no cap. After a node's looks are written, each cap written on its root is judged again from the draft, per device:
//   centre  both side margins are `auto`, or equal and above 0: the cap's own centring already shows it;
//   left    both side margins are 0 in a block-flow parent;
//   right   the left margin is `auto` and the right is not.
// A box the cap centres in a flex column keeps its width: automatic cross-axis margins turn the column's stretch off, so a box
// the draft fills to its cap (a block child, which is as wide as the lesser of the cap and its parent's line) shrinks to its
// content. Where the clone's parent block lays its children out in a column, the box takes `width: 100%` at those widths
// (the block's width setting, else an unmapped row for Custom CSS); the cap and the centring stay.
// A box in a flex or grid parent is judged too: automatic margins take the free space before the parent's own alignment does,
// so the cap's centring moves an item its parent placed (a header's text box beside its button, pushed to the middle of a
// space-between row). There the draft's 0px margins leave the item to its parent, and they are written as 0px margins: a
// position setting's `left` (`margin-inline: 0 auto`) would take the free space on the right instead. A node whose side
// margins were written is left alone. Otherwise the place goes to the block's own position setting (a `margin-inline` setting
// on the root whose values name the sides), else to the block's margin sides through the resolver; with neither it is an
// unmapped row naming the cap, never a silent `equal`.
import { blockSchema } from './resolve.mjs';
import { centres } from './cap-centres.mjs';
import { resolveProperty } from './fill-prop.mjs';
import { elementContext } from './fill-held.mjs';
import { apply, unmapped } from './fill-resolve-element.mjs';
import { parentStacksChildren, parentFlowsChildren } from './fill-parent-item.mjs';

const TIERS = [ [ 'desktop', 1440 ], [ 'tablet', 768 ], [ 'mobile', 375 ] ];
const SIDES = [ 'margin-left', 'margin-right' ];
const TOL = 1.5;
const WORDS = { left: /^(?:left|start)$/, centre: /^cent(?:re|er)$/, right: /^(?:right|end)$/ };


// Whether a parent display lays its children out as flex or grid items.
export const laysOut = ( parentDisplay ) => /(?:flex|grid)$/.test( String( parentDisplay ?? '' ) );

// The place the draft gives the box at a width, or null: not drawn, or not decidable.
export function placeAt( { snap, declared = null } ) {
	if ( ! snap || snap.missing ) {
		return null;
	}
	const [ left, right ] = SIDES.map( ( p ) => ( { auto: 'auto' === String( declared?.[ p ] ?? '' ).trim(), px: parseFloat( snap.styles?.[ p ] ) } ) );
	if ( ( left.auto && right.auto ) || ( left.px > TOL && Math.abs( left.px - right.px ) <= TOL ) ) {
		return 'centre';
	}
	if ( left.auto ) {
		return 'right';
	}
	return Math.abs( left.px ) <= TOL && Math.abs( right.px ) <= TOL ? 'left' : null;
}

// The block's setting that places its capped root, with its word for each side: { attr, words: { left, centre, right } }, or null.
export function placeSetting( db, block ) {
	const rows = db.prepare( "SELECT attr_name, enum_values FROM block_attributes WHERE block_slug = ? AND css_property = 'margin-inline' AND css_element IN ('wrapper', 'root') AND css_state IS NULL AND enum_values IS NOT NULL" ).all( block );
	for ( const r of rows ) {
		const values = JSON.parse( r.enum_values );
		const words = Object.fromEntries( Object.entries( WORDS ).map( ( [ k, re ] ) => [ k, values.find( ( v ) => re.test( v ) ) ] ) );
		if ( Object.values( words ).every( Boolean ) ) {
			return { attr: r.attr_name, words };
		}
	}
	return null;
}

const EDGES = [ 'padding-left', 'padding-right', 'border-left-width', 'border-right-width' ];

// The draft's box at a width and its parent node, when the box is as wide as the lesser of its cap and its parent's line
// (a block child); null where the reads cannot say or the box is narrower.
function fillsParentLine( st, rec, root, w ) {
	const up = ( st.nodes[ rec.parent ]?.targets || [] ).find( ( t ) => '' === t.slot );
	const own = st.reads.widths?.[ w ]?.[ root.id ];
	const par = up ? st.reads.widths?.[ w ]?.[ up.id ] : null;
	const parent = st.flat[ st.nodes[ rec.parent ]?.index ];
	if ( ! own || own.missing || ! par || par.missing || ! parent || ! Number.isFinite( own.rect?.w ) || ! Number.isFinite( par.rect?.w ) ) {
		return null;
	}
	const line = par.rect.w - EDGES.reduce( ( sum, p ) => sum + ( parseFloat( par.styles?.[ p ] ) || 0 ), 0 );
	const cap = parseFloat( own.styles?.[ 'max-width' ] );
	const fills = own.rect.w >= line - TOL || ( Number.isFinite( cap ) && Math.abs( own.rect.w - cap ) <= TOL );
	return fills ? { name: st.nodes[ rec.parent ].name, attributes: parent.attributes } : null;
}

// Whether the draft's box at a width is as wide as the lesser of its cap and its parent's line (a block child), and the parent
// node lays its children out in a column in the clone.
export function filledInColumn( st, rec, root, w ) {
	const parent = fillsParentLine( st, rec, root, w );
	return !! parent && true === parentStacksChildren( ( b ) => st.calFor( b ), parent, w );
}

// The same fill where the clone's parent node lays its children out in block flow (a plain container), where a block whose own
// root paints a content-sized width stays at its content: a drawer's full-width button 290px beside the draft's 335px.
export function filledInFlow( st, rec, root, w ) {
	const parent = fillsParentLine( st, rec, root, w );
	return !! parent && true === parentFlowsChildren( ( b ) => st.calFor( b ), parent, w );
}

// Writes `width: 100%` for a centred capped box the clone's column parent would shrink. Returns the settings written.
function keepWidth( st, rec, ref, cal, root, places ) {
	const at = places.filter( ( p ) => 'centre' === p.place && filledInColumn( st, rec, root, p.w ) ).map( ( p ) => p.w );
	if ( ! at.length ) {
		return [];
	}
	const draft = Object.fromEntries( at.map( ( w ) => [ w, '100%' ] ) );
	const res = resolveProperty( { node: st.flat[ rec.index ], block: rec.name, prop: 'width', draft, baseline: () => 'auto', slots: [ '' ], calibration: cal, db: st.db, snapshot: st.snapshot, log: st.snaps } );
	if ( 'written' === res.status ) {
		apply( st, rec, ref, root, 'width', { ...res, how: 'capped-fill', answers: at }, '' );
		return res.writes.map( ( w ) => w.attr );
	}
	unmapped( st, rec, ref, { property: 'width', value: JSON.stringify( draft ), reason: `no-setting: ${ rec.name } has no width setting that keeps the cap, and its parent lays the capped box out in a column, where the cap's automatic margins shrink it to its content` } );
	return [];
}

// Fill's pass for one node. st: Fill's state (lib/fill-resolve-state.mjs::makeState). Returns the settings judged.
export function placeCapped( st, rec, ref, cal ) {
	const root = rec.targets.find( ( t ) => '' === t.slot );
	const mine = st.out.writes.filter( ( w ) => w.index === rec.index );
	const cap = mine.find( ( w ) => centres( cal?.settings?.[ w.attr ] ) );
	if ( ! st.db || ! root || ! cap || mine.some( ( w ) => SIDES.includes( w.prop ) ) ) {
		return [];
	}
	const places = TIERS.map( ( [ tier, w ] ) => ( { tier, w, laid: laysOut( elementContext( st, rec, root, w ).parentDisplay ), place: placeAt( { snap: st.reads.widths?.[ w ]?.[ root.id ], declared: st.reads.declared?.[ w ]?.[ root.id ] } ) } ) ).filter( ( p ) => p.place );
	const kept = keepWidth( st, rec, ref, cal, root, places );
	if ( places.every( ( p ) => 'centre' === p.place ) ) {
		return kept;
	}
	const widths = places.map( ( p ) => p.w );
	// The margins judged equal against the uncapped look are answered here instead.
	const withdraw = () => {
		st.out.settled = ( st.out.settled || [] ).filter( ( s ) => ! ( s.node === ref && '' === s.slot && SIDES.includes( s.property ) && 'equal' === s.reason ) );
	};
	// An item its flex or grid parent places at the start takes 0px margins, never the position setting's `left`.
	const own = places.some( ( p ) => p.laid && 'left' === p.place ) ? null : placeSetting( st.db, rec.name );
	if ( own ) {
		// A tier takes a value only where it differs from the wider one's; the widest shows the cap's own centring.
		const value = {};
		let shown = 'centre';
		for ( const p of places ) {
			if ( p.place !== shown ) {
				value[ p.tier ] = own.words[ p.place ];
				shown = p.place;
			}
		}
		const perDevice = [].concat( blockSchema( rec.name )?.[ own.attr ]?.type || [] ).includes( 'object' );
		if ( perDevice || 1 === new Set( places.map( ( p ) => p.place ) ).size ) {
			withdraw();
			apply( st, rec, ref, root, 'margin-left', { writes: [ { attr: own.attr, value: perDevice ? value : Object.values( value )[ 0 ], merge: 'replace' } ], included: Object.fromEntries( widths.map( ( w ) => [ w, true ] ) ), answers: widths, how: 'capped-place' }, '' );
			return [ ...kept, own.attr ];
		}
	}
	const off = places.filter( ( p ) => 'centre' !== p.place );
	const judged = [];
	withdraw();
	for ( const prop of SIDES ) {
		const draft = Object.fromEntries( off.filter( ( p ) => 'left' === p.place || 'margin-right' === prop ).map( ( p ) => [ p.w, '0px' ] ) );
		if ( ! Object.keys( draft ).length ) {
			continue;
		}
		const res = resolveProperty( { node: st.flat[ rec.index ], block: rec.name, prop, draft, baseline: () => 'auto', slots: [ '' ], calibration: cal, db: st.db, snapshot: st.snapshot, log: st.snaps } );
		if ( 'written' === res.status ) {
			apply( st, rec, ref, root, prop, { ...res, how: 'capped-place', answers: Object.keys( draft ).map( Number ) }, '' );
			judged.push( ...res.writes.map( ( w ) => w.attr ) );
		} else {
			unmapped( st, rec, ref, { property: prop, value: JSON.stringify( draft ), reason: `no-setting: ${ cap.attr } centres the capped box and no setting of ${ rec.name } places it at the ${ off[ 0 ].place } edge, where the draft has it` } );
		}
	}
	return [ ...kept, ...judged ];
}
