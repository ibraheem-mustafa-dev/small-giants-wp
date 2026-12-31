// The choice flow's nodes and rows (Spec 48 FR-48-6, rules.choiceFlow; Spec 43): lib/skeleton-choice-flow.mjs reads what the
// flow holds from the fact record; this file turns it into the inner blocks of the `sgs/choice-flow` node and settles the rows
// of the draft elements the flow absorbed. Each step is an `sgs/form-step` (FR-43-1) holding the panel's fields, then its
// `sgs/choice-flow-question` or `sgs/choice-flow-result`. Each node made from a rendered draft element reads the draft there
// (its draftRef, and its parts' draftSlots: lib/skeleton-choice-flow-refs.mjs); a step the page never showed has none, as a
// later form step has none (lib/skeleton-form-steps.mjs).
// The words the flow holds no setting for (the model's canvas groups) are top-level blocks of the flow post before or after
// the `sgs/choice-flow` block, built by the writer's ordinary rules.
//
// Rows: an absorbed element inside a covered piece names that piece; an element whose words are a covered piece's shown again
// (the summary's help note where the summary collapses) names it too; any other element with words or a control is a gap row
// (action `unresolved`, the missing-features list's input, FR-48-34) and its descendants stay absorbed inside it; an element
// with neither (a wrapper, a progress line) stays absorbed into the flow, which draws its own frame.
import { laterUnpricedRow, pieceSlots } from './skeleton-choice-flow-refs.mjs';
import { specHit } from './skeleton-facts.mjs';

const CONTROL = new Set( [ 'a', 'button', 'input', 'select', 'textarea', 'sc-raw-select' ] );
const flat = ( s ) => String( s ?? '' ).replace( /\s+/g, '' );

// The first rendered inventory element of each record key.
function renderedByKey( m, view ) {
	const rendered = new Map();
	m.els.forEach( ( e ) => {
		const k = view.entry( e )?.template.key;
		k && ! rendered.has( k ) && rendered.set( k, e );
	} );
	return rendered;
}

// The first element of each record key a draft state shows (the inventory's `revealed`, each with its `reveal`): the state of the
// lowest step the inventory read comes first. A key the opening state renders is read there instead (`at`).
function revealedByKey( m, view ) {
	const shown = new Map();
	( m.revealed || [] ).forEach( ( e ) => {
		const k = view.entry( e )?.template.key;
		k && ! shown.has( k ) && shown.set( k, e );
	} );
	return shown;
}

// The flow post's own blocks beside the flow (model.canvas, Spec 48 R-47-12): each group the flow does not draw is built by
// the ordinary rules (`build`, the writer's buildNode at the top level) in place of the rows the flow absorbed for it, which
// keep their place in the row book. o: { model, m, view, rows, rowOf, build }. Returns { before: [nodes], after: [nodes] }.
export function canvasSiblings( { model, m, view, rows, rowOf, build } ) {
	const out = { before: [], after: [] };
	const rendered = renderedByKey( m, view );
	for ( const c of model.canvas || [] ) {
		const e = rendered.get( c.key );
		if ( ! e ) {
			continue;
		}
		const under = ( x ) => {
			for ( let p = x; p; p = m.byKey[ p.parentKey ] ) {
				if ( p === e ) {
					return true;
				}
			}
			return false;
		};
		const mine = new Set( m.els.filter( under ).map( ( x ) => x.key ) );
		const at = rows.findIndex( ( r ) => mine.has( r.key ) );
		for ( let i = rows.length - 1; i >= 0; i-- ) {
			mine.has( rows[ i ].key ) && rows.splice( i, 1 );
		}
		mine.forEach( ( k ) => delete rowOf[ k ] );
		const start = rows.length;
		const made = [].concat( build( e ) || [] ).filter( Boolean );
		rows.splice( at < 0 ? rows.length : at, 0, ...rows.splice( start ) );
		out[ c.at ].push( ...made );
	}
	rows.forEach( ( r, i ) => ( r.order = i ) );
	return out;
}

// o: { model, R (rules.choiceFlow), m, view, finder (the element's draftRef), calSettings (block -> its calibration settings),
// inputSlot (field block -> the slot of its input part, or null: lib/skeleton-form-slots.mjs::fieldInputSlot) }. Returns
// { nodes (the flow node's inner blocks), slots (the flow root's draftSlots), reveals (the states of the slots only a state shows), notes, attributes? (the root's optionMediaSize) }.
export function flowNodes( { model, R, m, view, finder, calSettings = () => ( {} ), inputSlot = () => null } ) {
	const rendered = renderedByKey( m, view );
	const onlyInState = revealedByKey( m, view );
	// A piece key, `<key>~<copy>` for a later copy of a loop's row, or `<key>~later` for the row a later screen adds with no price.
	const at = ( k ) => {
		if ( null == k ) {
			return undefined;
		}
		const [ , key, copy ] = /^(.*)~(\d+|later)$/.exec( k ) || [];
		if ( 'later' === copy ) {
			return laterUnpricedRow( m, view, key, ( w ) => !! specHit( R.price, w ) );
		}
		return key ? [ m.els, m.revealed || [] ].map( ( list ) => list.filter( ( e ) => view.entry( e )?.template.key === key )[ copy ] ).find( Boolean ) : rendered.get( k ) ?? onlyInState.get( k );
	};
	const notes = [];
	// A node read at a draft element: its draftRef and fingerprint, the state that shows the element when only a state does
	// (`draftReveal`), and the draftSlots its pieces give (`draftSlotReveals`: the state of each slot's element that only a state shows).
	const read = ( node, e, slots = {}, slotReveals = {} ) => {
		if ( ! e ) {
			return node;
		}
		Object.assign( node, { draftRef: finder( e ), draftFingerprint: m.fingerprint( e ) } );
		e.reveal && ( node.draftReveal = { component: e.reveal.component, keys: e.reveal.keys } );
		Object.keys( slots ).length && ( node.draftSlots = slots );
		Object.keys( slotReveals ).length && ( node.draftSlotReveals = slotReveals );
		return node;
	};
	const partsOf = ( block, roles, map ) => {
		const r = pieceSlots( { roles, map, settings: calSettings( block ), at, finder, block } );
		notes.push( ...r.notes );
		return r;
	};
	const nodes = model.steps.map( ( s ) => {
		const field = ( f ) => {
			const e = at( f.key );
			const slot = e ? inputSlot( f.block ) : null;
			// The field's own drawn parts (column heading, row heading, file button) stand beside its input in the draft, each read as its own slot.
			const drawn = partsOf( f.block, f.drawn ?? {}, R.slots?.field );
			return read( { name: f.block, attributes: { ...( f.label ? { label: f.label } : {} ), ...f.attributes }, innerBlocks: [] }, e, { ...( slot ? { [ slot ]: finder( e ) } : {} ), ...drawn.slots }, drawn.reveals );
		};
		const parts = s.question ? partsOf( R.question, s.parts || {}, R.slots?.question ) : null;
		const question = s.question ? read( { name: R.question, attributes: s.question, innerBlocks: [] }, at( s.key ), parts.slots, parts.reveals ) : null;
		const result = s.result ? read( { name: R.result, attributes: s.result, innerBlocks: [] }, at( s.resultAt ) ) : null;
		const inner = [ ...s.fields.map( field ), ...( question ? [ question ] : [] ), ...( result ? [ result ] : [] ) ];
		return read( { name: R.step, attributes: { label: s.label }, innerBlocks: inner }, at( s.wrapper ) );
	} );
	// The size of a drawn option picture: its drawing's width in its band's at each width. The flow holds the first drawn
	// question's; a later question whose drawings take another share of their band holds its own.
	const drawn = model.steps.map( ( s, i ) => ( { i, band: at( s.parts?.band ), drawing: at( s.parts?.drawing ) } ) ).filter( ( d ) => d.band && d.drawing );
	const size = drawn.length ? mediaSize( drawn[ 0 ] ) : null;
	size && drawn.slice( 1 ).forEach( ( d ) => {
		const own = mediaSize( d, drawn[ 0 ].band );
		const question = nodes[ d.i ].innerBlocks.find( ( n ) => n.name === R.question );
		if ( ! own ) {
			notes.push( `question ${ d.i + 1 }: its drawings are not measured at every width, so they take the flow's picture size` );
		} else if ( ! question.attributes.optionMediaSize && Object.keys( own ).some( ( tier ) => own[ tier ] !== size[ tier ] ) ) {
			question.attributes = { ...question.attributes, optionMediaSize: own };
		}
	} );
	// The flow root's own pieces; the help toggle is the first rendered question's.
	const help = model.steps.find( ( s ) => at( s.parts?.toggle ) )?.parts.toggle ?? null;
	const ink = Object.fromEntries( Object.entries( R.ink ?? {} ).map( ( [ role, rule ] ) => [ role, rule.slot ] ) );
	const { slots, reveals } = partsOf( R.block, { ...( model.pieces || {} ), help }, { ...R.slots?.flow, ...ink } );
	return { nodes, slots, reveals, notes, ...( size ? { attributes: { optionMediaSize: size } } : {} ) };
}

// { desktop, tablet, mobile }: a drawing's width as a percentage of its band's at each width; null when one has no answer.
// The inventory may show a later question's state at some widths only. At a width it was not read in, its band is the first
// question's (`like`) when the two are equally wide at every width both were read in, and its drawing is the width it declares
// when it was drawn at that width wherever it was read.
const TIERS = { 1440: 'desktop', 768: 'tablet', 375: 'mobile' };
const widthAt = ( e, w ) => ( false !== e.visible?.[ w ] && e.box?.[ w ]?.w > 0 ? e.box[ w ].w : null );
function mediaSize( { drawing, band }, like = null ) {
	const widths = Object.keys( TIERS );
	const both = like ? widths.filter( ( w ) => widthAt( band, w ) && widthAt( like, w ) ) : [];
	const same = both.length > 0 && both.every( ( w ) => Math.abs( widthAt( band, w ) - widthAt( like, w ) ) <= 1 );
	const declared = Number( /^<\w+[^>]*?\swidth="([\d.]+)(?:px)?"/.exec( drawing.snippet ?? '' )?.[ 1 ] ) || null;
	const read = widths.map( ( w ) => widthAt( drawing, w ) ).filter( Boolean );
	const fixed = read.every( ( v ) => Math.abs( v - declared ) <= 1 ) ? declared : null;
	const out = Object.fromEntries( widths.map( ( w ) => {
		const room = widthAt( band, w ) ?? ( same ? widthAt( like, w ) : null );
		const wide = widthAt( drawing, w ) ?? fixed;
		return [ TIERS[ w ], room && wide ? Math.round( wide / room * 1000 ) / 10 : null ];
	} ) );
	return Object.values( out ).every( ( v ) => null !== v ) ? out : null;
}

// Settles the rows absorbed into the flow root (rule choiceFlow). o: { model, R, rows, root (the root element), block, m, view }.
// Returns the gap rows' keys.
export function settleFlowRows( { model, R, rows, root, block, m, view } ) {
	const gaps = new Set();
	const copied = new Map();
	const above = ( e, book ) => {
		for ( let p = m.byKey[ e.parentKey ]; p && p !== root; p = m.byKey[ p.parentKey ] ) {
			if ( book.has( p.key ) ) {
				return p.key;
			}
		}
		return null;
	};
	const gapAbove = ( e ) => above( e, gaps );
	for ( const row of rows.filter( ( r ) => r.into === root.key && 'choiceFlow' === r.rule ) ) {
		const e = m.byKey[ row.key ];
		const why = model.covered.get( view.entry( e )?.template.key );
		// An element showing a covered piece's words again, or one inside such an element, is that piece.
		const copy = ! why && ( copied.get( above( e, copied ) ) || model.copies.find( ( c ) => c.words && c.words === flat( e.allText ?? m.words( e ) ) ) );
		copy && copied.set( row.key, copy );
		const inside = ! why && ! copy ? gapAbove( e ) : null;
		if ( why || copy ) {
			row.reason = `drawn by ${ block }: ${ why || copy.reason }`;
		} else if ( inside ) {
			row.reason = `inside the gap row ${ inside }`;
		} else if ( m.words( e ) || CONTROL.has( view.realTag( e ) ) ) {
			Object.assign( row, { action: 'unresolved', block: null, reason: R.gapReason } );
			delete row.into;
			gaps.add( row.key );
		}
	}
	return [ ...gaps ];
}
