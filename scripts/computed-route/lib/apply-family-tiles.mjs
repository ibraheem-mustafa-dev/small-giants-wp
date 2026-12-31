// Applier family: tiles. The first tile of an sgs/form-field-tiles block read at rest, hovered and selected (a click;
// lib/apply-probes.mjs) in the draft and the live block: the selected look (ground, border, label colour), the check mark (colour,
// ground, size, inset, corner or inline position, and whether it shows at all, and the selected style that draws no tick when the draft has none) and the resting look go through the resolver at the
// tile's parts. A hover border is the form's tile hover border setting (the form holds it for every tile field), a hover drop shadow is the tile's tileHoverShadow setting, a hover lift
// is the tile element's hover layer of sgsMotion, and a field whose second click keeps the first tile chosen is multiSelect.
import { partWidth } from './per-width.mjs';
import { instanceKey } from './fact-key.mjs';
import { colourValue, partItems } from './apply-probe-items.mjs';
import { elementMotion } from './fill-motion-element.mjs';
import { motionTools } from './apply-family-statemotion.mjs';
import { MOTION_LOOKS, motionOf } from './apply-hover.mjs';
import { recordsFor } from './apply-records.mjs';
import { validateMotionWrite, verdictProblems } from './motion-validate.mjs';
import { matches } from './apply-ops.mjs';
import { setAttr } from './tree.mjs';
import { shadowParts } from './motion-shadow.mjs';
import { PX_TOL, SCALE_TOL, ROTATE_TOL } from './css-equivalence/tolerance.mjs';

const SELECTED = [ 'background-color', 'border-top-color', 'border-top-width', 'box-shadow', 'color' ];
const CHECK = [ 'color', 'background-color', 'width', 'top' ];
const REST = [ 'background-color', 'border-top-color', 'border-top-width' ];
const HOVERED = [ 'background-color' ];
const SIDES = [ 'top', 'right', 'bottom', 'left' ];

// A tile part's border, all four sides. One colour setting holds them all, so the four are compared together; each width is
// resolved onto what the sides before it leave saved, so one side's write never puts another back.
function borderItems( { ctx, prop, draft, live, ...rest } ) {
	if ( 'border-top-color' === prop ) {
		return partItems( { ctx, prop, drafts: SIDES.map( ( s ) => draft?.[ `border-${ s }-color` ] ), lives: SIDES.map( ( s ) => live?.[ `border-${ s }-color` ] ), ...rest } );
	}
	let saved = ctx.saved;
	return SIDES.flatMap( ( side ) => {
		const at = `border-${ side }-width`;
		const items = partItems( { ctx: { ...ctx, saved }, prop: at, drafts: [ draft?.[ at ] ], lives: [ live?.[ at ] ], ...rest } );
		for ( const write of items.filter( ( i ) => 'op' === i.status ).flatMap( ( i ) => i.writes ) ) {
			const node = { attributes: structuredClone( saved ) };
			setAttr( node, write );
			saved = node.attributes;
		}
		return items;
	} );
}

// The tick as a visitor sees it: shown, and either a corner badge (absolute) or in line with the text.
const shown = ( check ) => ( check && 'none' !== check.display ? ( 'absolute' === check.position ? 'corner' : 'inline-start' ) : null );

// The form's own setting for the hover border of its tile fields: the form's attribute whose name is a tile border colour on hover.
function hoverBorder( { ctx, d, l } ) {
	const want = d.hover.tile[ 'border-top-color' ];
	const have = l.hover.tile[ 'border-top-color' ];
	if ( ! want || matches( have, want ) ) {
		return [];
	}
	const attr = ctx.db.prepare( "SELECT attr_name FROM block_attributes WHERE block_slug = 'sgs/form' AND attr_name LIKE 'tileBorderColour%Hover' AND attr_name NOT LIKE '%Gradient%'" ).get();
	const form = Object.entries( ctx.all?.blocks ?? {} ).find( ( [ , b ] ) => 'sgs/form' === b.block );
	if ( ! attr || ! form ) {
		return [ { status: 'no-setting', prop: 'tile hover border', state: 'hover', why: `${ attr ? 'the post has no sgs/form block' : 'sgs/form has no tile hover border setting' } for the draft's ${ want }` } ];
	}
	const value = colourValue( want, ctx.snapshot );
	if ( String( form[ 1 ].attrs[ attr.attr_name ] ?? '' ) === value ) {
		return [ { status: 'no-setting', prop: attr.attr_name, state: 'hover', why: `${ attr.attr_name } already holds ${ value } on ${ form[ 0 ] }, yet the live hover border is ${ have }, not the draft's ${ want }: another rule wins` } ];
	}
	return [ { status: 'op', ref: form[ 0 ], block: 'sgs/form', prop: attr.attr_name, state: 'hover', why: `tile hover border ${ value } on the form (${ form[ 0 ] }), read on the tile`, writes: [ { attr: attr.attr_name, value } ], checks: [] } ];
}

// The draft's tile hover drop shadow as the tile's own hover shadow setting (tileHoverShadow: the offsets, blur and spread; tileHoverShadowColour:
// the colour), the shadow settings the hover layer leaves alone. A ring or an accent line is the hover layer's; a draft with no hover shadow writes none; a shadow that is not one drop shadow is reported as no-setting.
function hoverShadow( { ctx, d, l } ) {
	const raw = String( d.hover.tile[ 'box-shadow' ] ?? '' ).trim();
	const want = shadowParts( raw );
	if ( raw && 'none' !== raw && ! want && ! matches( l.hover.tile[ 'box-shadow' ], raw ) ) {
		return [ { status: 'no-setting', prop: 'tileHoverShadow', state: 'hover', why: `the draft's tile hover shadow ${ raw } is not one drop shadow (a list of layers or a value that does not parse), so tileHoverShadow cannot hold it` } ];
	}
	if ( ! want || want.inset || ( 0 === want.x && 0 === want.blur && 0 !== want.spread ) || matches( l.hover.tile[ 'box-shadow' ], d.hover.tile[ 'box-shadow' ] ) ) {
		return [];
	}
	const shape = [ want.x, want.y, want.blur, want.spread ].map( ( n ) => ( 0 === n ? '0' : `${ n }px` ) ).join( ' ' );
	const colour = want.colour ? colourValue( want.colour, ctx.snapshot ) : '';
	if ( String( ctx.saved.tileHoverShadow ?? '' ) === shape && String( ctx.saved.tileHoverShadowColour ?? '' ) === colour ) {
		return [ { status: 'no-setting', prop: 'tileHoverShadow', state: 'hover', why: `tileHoverShadow already holds ${ shape } ${ colour }, yet the live hover shadow is ${ l.hover.tile[ 'box-shadow' ] }, not the draft's ${ d.hover.tile[ 'box-shadow' ] }: another rule wins` } ];
	}
	return [ { status: 'op', prop: 'tileHoverShadow', state: 'hover', why: `tile hover shadow ${ d.hover.tile[ 'box-shadow' ] } from the draft's hovered tile`, writes: [ { attr: 'tileHoverShadow', value: shape }, { attr: 'tileHoverShadowColour', value: colour } ], checks: [ { width: partWidth( ctx.draft ), prop: 'box-shadow', want: d.hover.tile[ 'box-shadow' ], probe: [ 'hover', 'tile' ] } ] } ];
}

// Two poses within half a pixel: a lift of two pixels is the whole of a tile's hover, so the looser comparison the other families use would read it as still.
const poseClose = ( a, b ) => Boolean( a && b ) && Math.abs( a.scale - b.scale ) <= SCALE_TOL && Math.abs( a.x - b.x ) <= PX_TOL && Math.abs( a.y - b.y ) <= PX_TOL && Math.abs( a.rotate - b.rotate ) <= ROTATE_TOL;

// The draft's tile hover pose and shadow as the tile element's hover layer of sgsMotion, from the hover records of the draft's tile.
function hoverLayer( { ctx, d, l } ) {
	const want = motionOf( d.hover.tile );
	const have = motionOf( l.hover.tile );
	if ( ! want || poseClose( want, { scale: 1, x: 0, y: 0, rotate: 0 } ) || poseClose( want, have ) ) {
		return [];
	}
	const { tplId, dc } = d.rest ?? {};
	const records = ( tplId && dc ? recordsFor( ctx.recordsIndex, instanceKey( { chain: [ dc ], tpl: tplId, copy: 0 } ) ) : [] ).filter( ( r ) => 'hover' === r.trigger?.type && ( r.properties || [] ).some( ( p ) => MOTION_LOOKS.includes( p.property ) && null !== p.to ) );
	if ( ! records.length ) {
		return [ { status: 'no-setting', prop: 'tile hover motion', state: 'hover', why: `the draft's tile lifts (${ JSON.stringify( want ) }) but the handoff holds no hover record for its element` } ];
	}
	const { mdb, schema, ctx: mctx } = motionTools( ctx.db, ctx.rawSnapshot );
	if ( ! mdb.targetsOf( ctx.block ).some( ( t ) => 'tile' === t.target ) ) {
		return [ { status: 'no-setting', prop: 'tile hover motion', state: 'hover', why: `${ ctx.block } declares no tile motion target` } ];
	}
	const m = elementMotion( records, { mdb, ctx: mctx, sampled: null, target: 'tile', offers: { names: [], opens: [], openWords: new Set() } } );
	if ( ! m.element.hover ) {
		return [ { status: 'no-setting', prop: 'tile hover motion', state: 'hover', why: m.unmapped.map( ( u ) => u.reason ).join( '; ' ) || 'no hover layer came from the records' } ];
	}
	if ( JSON.stringify( ctx.saved.sgsMotion?.elements?.tile?.hover ) === JSON.stringify( m.element.hover ) ) {
		return [ { status: 'no-setting', prop: 'tile hover motion', state: 'hover', why: 'the saved tile hover layer already holds the records, yet the live tile does not move like the draft' } ];
	}
	const doc = structuredClone( ctx.saved.sgsMotion ?? { v: 1, elements: {} } );
	doc.elements = { ...( doc.elements || {} ), tile: { ...( doc.elements?.tile || {} ), hover: m.element.hover } };
	const verdict = validateMotionWrite( doc, schema );
	if ( ! verdict.valid ) {
		return [ { status: 'no-setting', prop: 'tile hover motion', state: 'hover', why: `sgsMotion write refused: ${ verdictProblems( verdict ).join( '; ' ).slice( 0, 300 ) }` } ];
	}
	return [ { status: 'op', prop: 'tile hover motion', state: 'hover', why: `tile hover pose ${ JSON.stringify( want ) } from ${ records.map( ( r ) => r.id ).join( ', ' ) }`, writes: [ { attr: 'sgsMotion', value: { v: 1, elements: { tile: { hover: m.element.hover } } }, merge: 'deep' } ], record: records[ 0 ].id, checks: [ { width: partWidth( ctx.draft ), prop: 'pose', want: d.hover.tile.pose, probe: [ 'hover', 'tile' ] } ] } ];
}

// A picked tile the draft draws with no tick, over a live tile that draws one: the tick belongs to the block's default selected style
// (checkmark), so the selected style becomes one with no tick. The style that carries the draft's picked look: `background` when the
// picked tile's ground differs from the resting tile's, `border` when only its border differs; a picked tile that looks like the resting
// one (a lift or a shadow marks it) takes `background`, whose look the tile's own selected settings then override.
function selectedStyle( { ctx, d, have } ) {
	const [ rest, picked ] = [ d.rest.tile, d.selected.tile ];
	const bg = ! matches( picked[ 'background-color' ], rest[ 'background-color' ] );
	const border = ! matches( picked[ 'border-top-color' ], rest[ 'border-top-color' ] ) || ! matches( picked[ 'border-top-width' ], rest[ 'border-top-width' ] );
	const value = ! bg && border ? 'border' : 'background';
	if ( ctx.saved.selectedStyle === value ) {
		return [ { status: 'no-setting', prop: 'selectedStyle', why: `selectedStyle already holds ${ value }, yet the live picked tile still shows its tick (${ have }): another rule shows it` } ];
	}
	return [ { status: 'op', prop: 'selectedStyle', why: `the draft's picked tile has no tick and the live one shows it (${ have }); the ${ value } style draws the pick without one`, writes: [ { attr: 'selectedStyle', value } ], checks: [ { width: partWidth( ctx.draft ), prop: 'placement', want: null, probe: [ 'selected', 'check' ] } ] } ];
}

function multiSelect( { ctx, d, l } ) {
	if ( true !== d.multi || false !== l.multi ) {
		return [];
	}
	return [ { status: 'op', prop: 'multiSelect', why: 'a second click leaves the draft\'s first tile chosen, and moves the live choice', writes: [ { attr: 'multiSelect', value: true } ], checks: [] } ];
}

// The picked tile's move, read as its whole pose (lib/apply-probes.mjs::tileProbe composes translate, rotate, scale and transform):
// a draft moves it by one property and the block's setting prints another, so the pose is what both sides are compared and checked on.
const STILL = 'matrix(1, 0, 0, 1, 0, 0)';
const moveOf = ( pose ) => ( STILL === pose ? 'none' : pose );
function selectedMove( { ctx, d, l } ) {
	const [ want, have ] = [ d.selected.tile.pose, l.selected.tile.pose ];
	if ( undefined === want || undefined === have ) {
		return [];
	}
	return partItems( { ctx, element: 'tile-selected', prop: 'transform', drafts: [ moveOf( want ) ], lives: [ moveOf( have ) ], check: { probe: [ 'selected', 'tile' ] } } )
		.map( ( i ) => ( i.checks ? { ...i, checks: i.checks.map( ( c ) => ( 'transform' === c.prop ? { ...c, prop: 'pose', want } : c ) ) } : i ) );
}

export const tiles = {
	name: 'tiles',
	props: [],
	decide( ctx ) {
		const { draft, live, block } = ctx;
		const at = partWidth( draft );
		const d = draft[ at ]?.probes;
		const l = live[ at ]?.probes;
		if ( 'sgs/form-field-tiles' !== block || ! d?.selected || ! l?.selected ) {
			return [];
		}
		const items = [];
		const of = ( element, state, key, part, props, read = l ) => props.forEach( ( prop ) => {
			const [ draft, seen ] = [ d[ key ]?.[ part ], read[ key ]?.[ part ] ];
			const common = { ctx, element, prop, state, check: { probe: [ key, part ] } };
			items.push( ...( prop.startsWith( 'border-top-' ) ? borderItems( { ...common, draft, live: seen } ) : partItems( { ...common, drafts: [ draft?.[ prop ] ], lives: [ seen?.[ prop ] ] } ) ) );
		} );
		const want = shown( d.selected.check );
		const have = shown( l.selected.check );
		// A new selected style draws the pick its own way, so no live paint of the picked tile holds after it: every draft paint
		// of the pick is written, not only those that differ under the old style.
		const style = ! want && have ? selectedStyle( { ctx, d, have } ) : [];
		of( 'tile', null, 'rest', 'tile', REST );
		of( 'tile-selected', null, 'selected', 'tile', SELECTED, style.some( ( i ) => 'op' === i.status ) ? {} : l );
		items.push( ...selectedMove( { ctx, d, l } ) );
		// A tick the live tile does not draw yet, or draws elsewhere, has nothing to compare with: the draft's own looks are written in
		// the same round as its position. An inset (`top`) belongs to a corner badge only.
		if ( want ) {
			of( 'tile-check', null, 'selected', 'check', CHECK.filter( ( p ) => 'corner' === want || 'top' !== p ), want === have ? l : {} );
		}
		items.push( ...style );
		if ( want && want !== have ) {
			items.push( { status: 'op', prop: 'selectedCheckPosition', why: `the draft's tick is ${ 'corner' === want ? 'a corner badge' : 'in line with the text' }; the live tile ${ have ? `shows it as ${ have }` : 'shows none' }`, writes: [ { attr: 'selectedCheckPosition', value: want } ], checks: [ { width: at, prop: 'placement', want, probe: [ 'selected', 'check' ] } ] } );
		}
		if ( d.hover && l.hover ) {
			of( 'tile', 'hover', 'hover', 'tile', HOVERED );
			items.push( ...hoverBorder( { ctx, d, l } ), ...hoverShadow( { ctx, d, l } ), ...hoverLayer( { ctx, d, l } ) );
		}
		return [ ...items, ...multiSelect( { ctx, d, l } ) ];
	},
};
