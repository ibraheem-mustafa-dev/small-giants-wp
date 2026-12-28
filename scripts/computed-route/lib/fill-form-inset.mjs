// The inner padding of a form card whose steps came out of a padded body wrapper (Spec 48 FR-48-57; the finished site pads
// the form itself: `sgs/form` `padding`, which paints its content band). A multi-step form's steps must sit directly in
// `sgs/form`, so lib/skeleton-form-steps.mjs takes the fields and step content out of the draft's body wrapper (the card's
// padded body beside its header strip) and marks the body (`draftFormBody`) when it still holds something (the Next / Back
// row), standing after the steps. The body's inset no longer frames the steps, so the fields sat at the card's edge.
// The same file holds the two other spaces a form draws that no part read reaches: the space above a Submit button the draft
// stands directly in its form, and the consent row's own height.
// Once Fill has resolved every node's padding, the form takes the inset its children share and each child gives up what the
// form took, per device tier (a side a tier leaves unset is the larger tier's, a desktop side unset is 0):
//   left, right   the body's;
//   top           the first child's when it is a padded wrapper standing before the steps (the header strip), else the body's;
//   bottom        the body's when the body is the last child, else nothing.
// The steps then take the body's top as theirs when a child stands before them (the gap between the header strip and the
// step's heading), and the body keeps only what the form did not take. A child whose side padding is less than the form's
// (one drawn edge to edge) would move inward, so nothing moves and a note says why; so does a value that is not in px.
import { standIn } from './fill-gap-margin.mjs';
import { setAttr } from './tree.mjs';
import { FORM_INSET_SLOT, FORM_HEADER_SLOT, FORM_GRID_SLOT } from './fill-skeleton.mjs';
import { MIN_TARGET } from './fill-dimensions.mjs';
import { colourValue } from './apply-probe-items.mjs';

const TIERS = [ 'desktop', 'tablet', 'mobile' ];
const DISSOLVED = Symbol( 'the dissolved body wrapper' );
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const px = ( v ) => {
	if ( undefined === v || null === v || '' === v ) {
		return 0;
	}
	const m = /^(-?\d*\.?\d+)(px)?$/.exec( String( v ).trim() );
	return m && ( m[ 2 ] || 0 === Number( m[ 1 ] ) ) ? Number( m[ 1 ] ) : null;
};

// A side's value in force at a tier: the tier's own, else the larger tier's, else 0. Null when a value in force is not px.
export function sideAt( padding, tier, side ) {
	for ( const t of TIERS.slice( 0, TIERS.indexOf( tier ) + 1 ).reverse() ) {
		const v = padding?.[ t ]?.[ side ];
		if ( undefined !== v && null !== v && '' !== v ) {
			return px( v );
		}
	}
	return 0;
}

// The tier object of four px sides per tier, a tier written only where it differs from the tier above it (a child left with
// no padding holds explicit zeros, so the write is a value the report can carry).
export function tierObject( sidesByTier ) {
	const out = {};
	let above = null;
	for ( const t of TIERS ) {
		const s = sidesByTier[ t ];
		if ( s && ( 'desktop' === t || SIDES.some( ( k ) => s[ k ] !== above[ k ] ) ) ) {
			out[ t ] = Object.fromEntries( SIDES.map( ( k ) => [ k, `${ s[ k ] }px` ] ) );
		}
		above = s || above;
	}
	return out;
}

// The padding of a form's dissolved body wrapper (`draftFormInset`, read as the target FORM_INSET_SLOT): taken off the reads before
// anything is resolved, into `rec.formInset` ({ tier: { top, right, bottom, left } }, px strings of the draft's computed padding at
// the widths read), and the wrapper's reads and target removed, as lib/fill-space-after.mjs::foldSpaceAfter does. A width the
// wrapper is not drawn at is a tier with no entry (the larger tier's holds). A dissolved header band (`draftFormHeader`, read as
// FORM_HEADER_SLOT) is taken off the same way, into `rec.formHeader`. Returns one line per element read.
const TIER_OF = { 1440: 'desktop', 768: 'tablet', 375: 'mobile' };
const FOLDED = [ [ FORM_INSET_SLOT, 'formInset', 'body wrapper' ], [ FORM_HEADER_SLOT, 'formHeader', 'header band' ] ];
export function foldFormInset( reads, nodes ) {
	const lines = [];
	for ( const rec of nodes ) {
		for ( const [ slot, key, called ] of FOLDED ) {
			const id = `${ rec.index }:${ slot }`;
			if ( ! rec.targets.some( ( t ) => slot === t.slot ) ) {
				continue;
			}
			const inset = {};
			for ( const w of Object.keys( reads?.widths || {} ) ) {
				const s = reads.widths[ w ]?.[ id ];
				if ( TIER_OF[ w ] && s && ! s.missing && s.styles ) {
					inset[ TIER_OF[ w ] ] = Object.fromEntries( SIDES.map( ( k ) => [ k, s.styles[ `padding-${ k }` ] ?? '0px' ] ) );
				}
				reads.widths[ w ] && delete reads.widths[ w ][ id ];
				reads.declared?.[ w ] && delete reads.declared[ w ][ id ];
			}
			reads.sweep && delete reads.sweep[ id ];
			rec.targets = rec.targets.filter( ( t ) => slot !== t.slot );
			if ( Object.keys( inset ).length ) {
				rec[ key ] = inset;
				lines.push( `node ${ rec.index }: the form's dissolved ${ called } is padded ${ Object.entries( inset ).map( ( [ t, p ] ) => `${ t } ${ SIDES.map( ( k ) => p[ k ] ).join( ' ' ) }` ).join( ', ' ) }` );
			}
		}
	}
	return lines;
}

// The writes and notes of the pass. nodes: Fill's node records (rec.node the skeleton node, carrying `draftFormBody`);
// flat: the tree nodes by index; has( block, attr ): whether the block holds the attribute (framework DB).
export function formInsetWrites( { nodes, flat, refOf, has } ) {
	const out = { writes: [], notes: [] };
	for ( const form of nodes.filter( ( r ) => 'sgs/form' === r.name ) ) {
		const kids = nodes.filter( ( r ) => r.parent === form.index );
		const body = kids.find( ( r ) => true === r.node?.draftFormBody );
		const steps = kids.filter( ( r ) => 'sgs/form-step' === r.name );
		// A body wrapper that stands no more is the draft's read of it (`form.formInset`), laid out as a padding of its own.
		const apart = ! body && form.formInset ? form.formInset : null;
		if ( ( ! body && ! apart ) || ! steps.length || ! has( 'sgs/form', 'padding' ) ) {
			continue;
		}
		const ref = refOf( flat[ form.index ] );
		const others = kids.filter( ( r ) => 'sgs/form-step' !== r.name );
		const pad = new Map( others.map( ( r ) => [ r, flat[ r.index ].attributes?.padding || {} ] ) );
		// The body the steps' inset came from: the node still standing, or the wrapper's read standing for it.
		const from = body ?? DISSOLVED;
		apart && pad.set( DISSOLVED, apart );
		const first = kids[ 0 ];
		const header = first !== body && 'sgs/form-step' !== first.name && Object.keys( pad.get( first ) ).length ? first : null;
		const last = ! body || kids[ kids.length - 1 ] === body;
		// A header band that stands no more (`form.formHeader`) gave the form's own chrome its top inset; the steps keep the body's.
		const gone = ! header && sideAt( form.formHeader || {}, 'desktop', 'top' ) > 0 ? form.formHeader : null;
		const tiers = TIERS.filter( ( t ) => 'desktop' === t || [ ...pad.values(), gone || {} ].some( ( p ) => p[ t ] ) );
		const formSides = {};
		const left = new Map( others.map( ( r ) => [ r, {} ] ) );
		const stepTop = {};
		let why = null;
		for ( const t of tiers ) {
			const at = ( r, side ) => sideAt( pad.get( r ), t, side );
			const f = { left: at( from, 'left' ), right: at( from, 'right' ), top: header ? at( header, 'top' ) : gone ? sideAt( gone, t, 'top' ) : at( from, 'top' ), bottom: last ? at( from, 'bottom' ) : 0 };
			if ( [ ...others.flatMap( ( r ) => SIDES.map( ( s ) => at( r, s ) ) ), ...Object.values( f ) ].includes( null ) ) {
				why = `a padding of the form's children at ${ t } is not in px`;
				break;
			}
			const narrow = others.find( ( r ) => at( r, 'left' ) < f.left || at( r, 'right' ) < f.right );
			if ( narrow ) {
				why = `${ refOf( flat[ narrow.index ] ) } ${ narrow.name } is padded less than the body at ${ t }, so the form's padding would move it inward`;
				break;
			}
			formSides[ t ] = f;
			stepTop[ t ] = header || gone ? at( from, 'top' ) : 0;
			for ( const r of others ) {
				const own = Object.fromEntries( SIDES.map( ( s ) => [ s, at( r, s ) ] ) );
				own.left -= f.left;
				own.right -= f.right;
				r === header && ( own.top = 0 );
				r === body && ( own.top = 0 );
				r === body && last && ( own.bottom = 0 );
				left.get( r )[ t ] = own;
			}
		}
		if ( why ) {
			out.notes.push( `${ ref } sgs/form: the body wrapper's inset stays where it is: ${ why }` );
			continue;
		}
		const write = ( rec, value, how ) => {
			const node = flat[ rec.index ];
			if ( JSON.stringify( value ) === JSON.stringify( node.attributes?.padding ) ) {
				return;
			}
			const { before, after } = setAttr( node, { attr: 'padding', value, merge: 'replace' } );
			out.writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: '', prop: 'padding', attr: 'padding', before, after, widths: [], how } );
		};
		write( form, tierObject( formSides ), 'form-inset' );
		others.forEach( ( r ) => write( r, tierObject( left.get( r ) ), 'form-inset' ) );
		const top = tierObject( Object.fromEntries( Object.entries( stepTop ).map( ( [ t, v ] ) => [ t, { top: v, right: 0, bottom: 0, left: 0 } ] ) ) );
		Object.values( stepTop ).some( Boolean ) && has( 'sgs/form-step', 'padding' ) && steps.forEach( ( r ) => write( r, top, 'form-inset' ) );
		out.notes.push( `${ ref } sgs/form: the card's inset its body wrapper gave the steps is the form's padding (lib/fill-form-inset.mjs)` );
	}
	return out;
}

// A field width's share of the form's six columns (form/style.css).
const FIELD_WIDTHS = { full: 6, half: 3, third: 2 };

// The row and column gap and the top margin of a form's flattened field grid (`draftFieldGrid`, read as FORM_GRID_SLOT): taken off
// the reads into `rec.formGrid` ({ tier: { row, column, top } }, px numbers).
export function foldFormGrid( reads, nodes ) {
	const lines = [];
	for ( const rec of nodes ) {
		const id = `${ rec.index }:${ FORM_GRID_SLOT }`;
		if ( ! rec.targets.some( ( t ) => FORM_GRID_SLOT === t.slot ) ) {
			continue;
		}
		const grid = {};
		for ( const w of Object.keys( reads?.widths || {} ) ) {
			const s = reads.widths[ w ]?.[ id ];
			if ( TIER_OF[ w ] && s && ! s.missing && s.styles ) {
				const top = s.styles[ 'margin-top' ];
				grid[ TIER_OF[ w ] ] = { row: parseFloat( s.styles[ 'row-gap' ] ) || 0, column: parseFloat( s.styles[ 'column-gap' ] ) || 0, ...( undefined === top ? {} : { top: parseFloat( top ) || 0 } ) };
			}
			reads.widths[ w ] && delete reads.widths[ w ][ id ];
			reads.declared?.[ w ] && delete reads.declared[ w ][ id ];
		}
		reads.sweep && delete reads.sweep[ id ];
		rec.targets = rec.targets.filter( ( t ) => FORM_GRID_SLOT !== t.slot );
		if ( grid.desktop && Object.values( grid ).some( ( g ) => g.row || g.column ) ) {
			rec.formGrid = grid;
			lines.push( `node ${ rec.index }: the form's field grid is gapped ${ Object.entries( grid ).map( ( [ t, g ] ) => `${ t } ${ g.row } ${ g.column }` ).join( ', ' ) }` );
		}
	}
	return lines;
}

// Writes a flattened field grid's gap into the form's `gap`. The form's row gap also separates the content above the first field and the
// actions row, which the draft spaces outside its grid, so each of those gives the row gap back from its own top margin. The grid's own
// top margin goes to every field of its first row (the first field alone on a phone, where the columns stack), less the row gap when
// content stands above it. Where a block of the first row has no margin setting, the block above holds that space under itself.
export function formGridWrites( { nodes, flat, refOf, has } ) {
	const out = { writes: [], notes: [] };
	for ( const form of nodes.filter( ( r ) => 'sgs/form' === r.name && r.formGrid ) ) {
		if ( ! has( 'sgs/form', 'gap' ) ) {
			continue;
		}
		const grid = form.formGrid;
		const tiers = TIERS.filter( ( t ) => grid[ t ] );
		const write = ( rec, attr, value ) => {
			const node = flat[ rec.index ];
			if ( JSON.stringify( value ) === JSON.stringify( node.attributes?.[ attr ] ) ) {
				return;
			}
			const { before, after } = setAttr( node, { attr, value, merge: 'replace' } );
			out.writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: '', prop: attr, attr, before, after, widths: [], how: 'form-field-grid' } );
		};
		const value = {};
		let last = null;
		for ( const t of tiers ) {
			const v = grid[ t ].row === grid[ t ].column ? `${ grid[ t ].row }px` : `${ grid[ t ].row }px ${ grid[ t ].column }px`;
			v !== last && ( value[ t ] = v );
			last = v;
		}
		write( form, 'gap', value );
		const kids = nodes.filter( ( r ) => r.parent === form.index );
		const steps = kids.filter( ( r ) => 'sgs/form-step' === r.name );
		const lists = steps.length ? steps.map( ( s ) => nodes.filter( ( r ) => r.parent === s.index ) ) : [ kids ];
		for ( const list of lists ) {
			const first = list.findIndex( ( r ) => /^sgs\/form-field/.test( r.name ) );
			for ( const rec of list.slice( 1, Math.max( 1, first ) ) ) {
				if ( ! has( rec.name, 'margin' ) ) {
					continue;
				}
				const margin = flat[ rec.index ].attributes?.margin || {};
				const next = { ...margin };
				let held = null;
				for ( const t of TIERS.filter( ( x ) => grid[ x ] || margin[ x ] ) ) {
					const row = [ ...TIERS.slice( 0, TIERS.indexOf( t ) + 1 ) ].reverse().map( ( x ) => grid[ x ]?.row ).find( ( v ) => undefined !== v ) ?? 0;
					const top = `${ sideAt( margin, t, 'top' ) - row }px`;
					( top !== held || margin[ t ]?.top ) && ( next[ t ] = { ...margin[ t ], top } );
					held = top;
				}
				write( rec, 'margin', next );
			}
			// The grid's first row: the first field and the fields after it that share its line.
			let used = 0;
			const firstRow = [];
			for ( const rec of first < 0 ? [] : list.slice( first ) ) {
				used += FIELD_WIDTHS[ flat[ rec.index ].attributes?.width ] ?? 6;
				if ( ! /^sgs\/form-field/.test( rec.name ) || used > 6 ) {
					break;
				}
				firstRow.push( rec );
			}
			// A first-row block with no margin setting cannot take the grid's top margin: the block above holds it under itself.
			const over = firstRow.length && first > 0 && ! firstRow.every( ( r ) => has( r.name, 'margin' ) ) && has( list[ first - 1 ].name, 'margin' ) ? list[ first - 1 ] : null;
			if ( over ) {
				const margin = flat[ over.index ].attributes?.margin || {};
				const next = { ...margin };
				const bottoms = {};
				let held = '0px';
				for ( const t of TIERS.filter( ( x ) => grid[ x ] || margin[ x ] ) ) {
					const at = ( key ) => [ ...TIERS.slice( 0, TIERS.indexOf( t ) + 1 ) ].reverse().map( ( x ) => grid[ x ]?.[ key ] ).find( ( v ) => undefined !== v );
					const add = undefined === at( 'top' ) ? 0 : at( 'top' ) - ( at( 'row' ) ?? 0 );
					bottoms[ t ] = sideAt( margin, t, 'bottom' ) + add;
					const bottom = `${ bottoms[ t ] }px`;
					( bottom !== held || margin[ t ]?.bottom ) && ( next[ t ] = { ...margin[ t ], bottom } );
					held = bottom;
				}
				if ( Object.keys( next ).length ) {
					write( over, 'margin', next );
					// Solve leaves a margin that stands in for the space under the block (lib/fill-config.mjs::liveReads).
					standIn( flat[ over.index ], Object.fromEntries( Object.entries( TIER_OF ).map( ( [ w, t ] ) => [ w, bottoms[ t ] ?? bottoms.desktop ?? 0 ] ) ) );
				}
			}
			( over ? [] : firstRow ).forEach( ( rec, n ) => {
				if ( ! has( rec.name, 'margin' ) ) {
					return;
				}
				const margin = flat[ rec.index ].attributes?.margin || {};
				const next = { ...margin };
				let held = '0px';
				for ( const t of TIERS.filter( ( x ) => grid[ x ] || margin[ x ] ) ) {
					const at = ( key ) => [ ...TIERS.slice( 0, TIERS.indexOf( t ) + 1 ) ].reverse().map( ( x ) => grid[ x ]?.[ key ] ).find( ( v ) => undefined !== v );
					const space = at( 'top' );
					const add = undefined === space || ( 'mobile' === t && n ) ? 0 : space - ( first ? at( 'row' ) ?? 0 : 0 );
					const top = `${ sideAt( margin, t, 'top' ) + add }px`;
					( top !== held || margin[ t ]?.top ) && ( next[ t ] = { ...margin[ t ], top } );
					held = top;
				}
				Object.keys( next ).length && write( rec, 'margin', next );
			} );
		}
		const actions = flat[ form.index ].attributes?.actionsTopMargin;
		if ( actions && has( 'sgs/form', 'actionsTopMargin' ) ) {
			const next = {};
			let held = null;
			for ( const t of TIERS.filter( ( x ) => grid[ x ] || actions[ x ] ) ) {
				const at = ( pick ) => [ ...TIERS.slice( 0, TIERS.indexOf( t ) + 1 ) ].reverse().map( pick ).find( ( v ) => undefined !== v );
				const space = parseFloat( at( ( x ) => actions[ x ] ) ) || 0;
				const row = at( ( x ) => grid[ x ]?.row ) ?? 0;
				space < row && out.notes.push( `${ refOf( flat[ form.index ] ) } sgs/form: the actions row sits ${ row - space }px lower than the draft at ${ t }: the field grid's row gap is more than the space above the buttons` );
				const top = `${ Math.max( 0, space - row ) }px`;
				top !== held && ( next[ t ] = top );
				held = top;
			}
			write( form, 'actionsTopMargin', next );
		}
		out.notes.push( `${ refOf( flat[ form.index ] ) } sgs/form: the draft's field grid was flattened, so its gap is the form's gap (lib/fill-form-inset.mjs)` );
	}
	return out;
}

const CONSENT_INPUT_SLOT = '.sgs-form-field__consent > input';
const TOP_MARGINS = [ 'margin', 'margin-top', 'margin-block', 'margin-block-start' ];

// The space above a Submit button the draft stands directly in its form (`draftChrome.submitPlace`: there is no actions row in the
// draft). The form block draws that button in an actions row of its own, so the button's top margin is the row's margin: taken off
// the reads here, into `rec.submitTop` ({ tier: px number }), before the resolver can find no setting of the button for it.
export function foldSubmitSpace( reads, nodes ) {
	const lines = [];
	for ( const rec of nodes ) {
		const chrome = rec.node?.draftChrome;
		const target = chrome?.submitPlace && rec.targets.find( ( t ) => t.slot === chrome.submitSlot );
		if ( ! target ) {
			continue;
		}
		const top = {};
		for ( const w of Object.keys( reads?.widths || {} ) ) {
			const s = reads.widths[ w ]?.[ target.id ];
			if ( TIER_OF[ w ] && s && ! s.missing && s.styles ) {
				top[ TIER_OF[ w ] ] = parseFloat( s.styles[ 'margin-top' ] ) || 0;
				delete s.styles[ 'margin-top' ];
			}
			const declared = reads.declared?.[ w ]?.[ target.id ];
			declared && TOP_MARGINS.forEach( ( p ) => delete declared[ p ] );
		}
		reads.sweep?.[ target.id ] && delete reads.sweep[ target.id ][ 'margin-top' ];
		if ( undefined !== top.desktop ) {
			rec.submitTop = top;
			lines.push( `node ${ rec.index }: the draft's Submit button stands in its form ${ Object.entries( top ).map( ( [ t, v ] ) => `${ t } ${ v }px` ).join( ', ' ) } below what is before it` );
		}
	}
	return lines;
}

// Writes that space as the actions row's top margin, with the row's own top padding (the stylesheet's 1rem) at 0. Runs before
// formGridWrites, which takes a flattened grid's row gap back out of this margin.
export function submitSpaceWrites( { nodes, flat, refOf, has } ) {
	const out = { writes: [], notes: [] };
	for ( const form of nodes.filter( ( r ) => 'sgs/form' === r.name && r.submitTop ) ) {
		if ( ! has( 'sgs/form', 'actionsTopMargin' ) || ! has( 'sgs/form', 'actionsTopPadding' ) ) {
			continue;
		}
		const node = flat[ form.index ];
		const margin = {};
		let above = null;
		for ( const t of TIERS.filter( ( x ) => undefined !== form.submitTop[ x ] ) ) {
			const v = `${ form.submitTop[ t ] }px`;
			v !== above && ( margin[ t ] = v );
			above = v;
		}
		for ( const [ attr, value ] of [ [ 'actionsTopMargin', margin ], [ 'actionsTopPadding', { desktop: '0px' } ] ] ) {
			if ( JSON.stringify( value ) !== JSON.stringify( node.attributes?.[ attr ] ) ) {
				const { before, after } = setAttr( node, { attr, value, merge: 'replace' } );
				out.writes.push( { node: refOf( node ), index: form.index, block: form.name, slot: '', prop: attr, attr, before, after, widths: [], how: 'form-submit-space' } );
			}
		}
		out.notes.push( `${ refOf( node ) } sgs/form: the draft's Submit button has no row of its own, so its top margin is the actions row's (lib/fill-form-inset.mjs)` );
	}
	return out;
}

// The consent row's minimum height, from the row the draft draws (a label round its tick box): its smallest drawn height, never
// under the touch floor, in place of the stylesheet's 44px.
export function consentRowWrites( { block, node, target, reads, has } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	const box = node.draftSlots?.[ CONSENT_INPUT_SLOT ]?.tpl;
	if ( 'sgs/form-field-consent' !== block || ! target || ! box || box === node.draftRef?.tpl || ! has( block, 'optionRowMinHeight' ) ) {
		return out;
	}
	const heights = Object.keys( reads?.widths || {} ).map( ( w ) => {
		const s = reads.widths[ w ]?.[ target.id ];
		return s && ! s.missing ? ( s.layoutRect || s.rect )?.h : 0;
	} ).filter( ( h ) => h > 0 );
	if ( ! heights.length ) {
		return out;
	}
	const drawn = Math.round( Math.min( ...heights ) );
	drawn < MIN_TARGET && out.notes.push( `the draft's ${ drawn }px consent row is raised to ${ MIN_TARGET }px (touch target)` );
	out.writes.push( { attr: 'optionRowMinHeight', value: `${ Math.max( MIN_TARGET, drawn ) }px`, merge: 'replace' } );
	return out;
}

// A tick box's option row and the box drawn in it: the parts a card row is read at.
export const OPTION_ROW_SLOT = '.sgs-form-field__option';
export const OPTION_BOX_SLOT = `${ OPTION_ROW_SLOT } input[type="checkbox"]`;
const CORNERS = { topLeft: 'top-left', topRight: 'top-right', bottomRight: 'bottom-right', bottomLeft: 'bottom-left' };
const bare = ( colour ) => ! colour || 'transparent' === colour || /^rgba\([^)]*,\s*0\)$/.test( colour );

// The card look of a tick box whose row the draft draws as a box (a border or a fill): the row's fill, border, corners,
// padding and gap, and the drawn box's size and corners. The row is read unticked; `rec.tickedRow` is its fill and border colour
// while ticked (lib/fill-form-steps-read.mjs), written where it differs.
export function optionCardWrites( { block, rec, reads, snapshot = null, has } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	const idOf = ( slot ) => ( rec.targets || [] ).find( ( t ) => t.slot === slot )?.id;
	const at = ( slot ) => Object.fromEntries( [ 1440, 768, 375 ].map( ( w ) => [ TIER_OF[ w ], reads?.widths?.[ w ]?.[ idOf( slot ) ] ] )
		.filter( ( [ , s ] ) => s && ! s.missing && s.styles ) );
	const rows = 'sgs/form-field-checkbox' === block && has( block, 'optionPresentation' ) ? at( OPTION_ROW_SLOT ) : {};
	const tiers = TIERS.filter( ( t ) => rows[ t ] );
	const row = rows[ tiers[ 0 ] ]?.styles;
	const bordered = row && parseFloat( row[ 'border-top-width' ] ) > 0 && 'none' !== row[ 'border-top-style' ];
	if ( ! row || ( ! bordered && bare( row[ 'background-color' ] ) ) ) {
		return out;
	}
	const put = ( attr, value ) => has( block, attr ) && undefined !== value && '' !== value && out.writes.push( { attr, value, merge: 'replace' } );
	const length = ( v ) => ( parseFloat( v ) > 0 ? v : '' );
	// A per-device value, a tier written only where it differs from the tier above it.
	const perDevice = ( of ) => {
		const made = {};
		let above = null;
		for ( const t of tiers ) {
			const value = of( rows[ t ].styles );
			JSON.stringify( value ) !== above && ( made[ t ] = value );
			above = JSON.stringify( value );
		}
		return made;
	};
	put( 'optionPresentation', 'card' );
	bare( row[ 'background-color' ] ) || put( 'rowBackground', colourValue( row[ 'background-color' ], snapshot ) );
	if ( bordered ) {
		put( 'rowBorderWidth', Object.fromEntries( SIDES.map( ( k ) => [ k, row[ `border-${ k }-width` ] ?? '0px' ] ) ) );
		'solid' === row[ 'border-top-style' ] || put( 'rowBorderStyle', row[ 'border-top-style' ] );
		put( 'rowBorderColour', colourValue( row[ 'border-top-color' ], snapshot ) );
	}
	const ticked = rec.tickedRow;
	const own = ( prop, attr ) => ticked?.[ prop ] && ticked[ prop ] !== row[ prop ] && put( attr, colourValue( ticked[ prop ], snapshot ) );
	own( 'background-color', 'rowBackgroundChecked' );
	bordered && own( 'border-top-color', 'rowBorderColourChecked' );
	const radius = perDevice( ( s ) => Object.fromEntries( Object.entries( CORNERS ).map( ( [ k, c ] ) => [ k, s[ `border-${ c }-radius` ] ?? '0px' ] ) ) );
	Object.values( radius ).some( ( r ) => Object.values( r ).some( length ) ) && put( 'rowBorderRadius', radius );
	put( 'rowPadding', perDevice( ( s ) => Object.fromEntries( SIDES.map( ( k ) => [ k, s[ `padding-${ k }` ] ?? '0px' ] ) ) ) );
	put( 'rowGap', length( row[ 'column-gap' ] ) );
	const box = Object.values( at( OPTION_BOX_SLOT ) )[ 0 ]?.styles;
	const size = parseFloat( box?.width ) || 0;
	if ( size ) {
		size < MIN_TARGET && out.notes.push( `the draft's ${ size }px tick box is raised to ${ MIN_TARGET }px (touch target)` );
		put( 'boxSize', `${ Math.max( MIN_TARGET, size ) }px` );
		put( 'boxRadius', length( box[ 'border-top-left-radius' ] ) );
	}
	return out;
}
