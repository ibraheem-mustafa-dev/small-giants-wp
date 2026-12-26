// The steps of a multi-step draft form in the skeleton (Spec 48 FR-48-57, FR-48-83 §10.1). A draft whose logic holds a form
// schema of more than one step (lib/fill-form-schema.mjs::formSchemaOf) gets its form as `sgs/form` > one `sgs/form-step` per
// schema step (its `label` the draft's); a step with no fields holds an `sgs/form-review`.
// The inventory of a form surface is the rendered page, which shows one step, so:
//   fields   each step holds its schema fields in schema order. A rendered field node is the schema field whose label is
//            its label, or whose options are its choices (a tiles field); every other schema field (a later step's, or one
//            the first step shows only while another field has a value) is built from the schema
//            (lib/skeleton-form-step-parts.mjs::schemaFieldNode): its block by the field's type, its label, required mark,
//            help text and `fieldName` the draft's, and Fill writes the rest from the schema (lib/fill-form.mjs::formWrites).
//            A rendered field no schema field claims stays in the first step, ahead of the schema's.
//   content  a rendered element whose text is bound to the current step's record (a heading reading `cur.title`) is that
//            step's content: it moves into the first step, and each later step holds a copy with that step's value, reading
//            the same draft element for its look.
//   chrome   the draft's own step indicator, "Step n of m" count and Next / Back buttons are what the form block draws for
//            itself (its progress bar, step list and Previous / Next buttons), so they are absorbed, never copied as static
//            blocks (lib/skeleton-form-step-parts.mjs::stepChrome; rules.formSteps).
//   submit   the draft's submit button, in a single-step form as in a multi-step one, is the form's own Submit button: absorbed and
//            recorded at the form's submit-button part with its words and sending words (the cloner never writes an `sgs/button`
//            with `isSubmit` for a form's submit). The row that held only the buttons and their note is the form's actions row; a button
//            that is a direct child of the form has no row, so its place in its draft parent at each width is kept (`submitPlace`,
//            lib/form-submit-align.mjs) and Fill writes the form's `submitAlign` from it.
// lib/fill-form.mjs::formWrites reads the same order: steps by schema order, then the review.
import { formSchemaOf } from './fill-form-schema.mjs';
import { stepChrome, schemaFieldNode, pairFields, boundKey, boundCopy, isField } from './skeleton-form-step-parts.mjs';
import { templateTagDiffers } from './skeleton-record.mjs';
import { restingWords, savesProgressKey, sendingWordsOf } from './fill-form-buttons.mjs';
import { submitPlaces } from './form-submit-align.mjs';

// Records an absorbed chrome node as the form's part. Its words are the draft's own, so they never wait on the calibration:
// host.draftChrome[ role ] = its rendered words (the first node of a role wins) is recorded whenever the role names a part, and Fill
// writes the form's own settings from them (lib/fill-form.mjs::formWrites). Only its look needs the part's slot: host.draftSlots[
// <the part's slot> ] = the node's draft finder is recorded when the calibration holds a slot for the part (a note says so when it
// does not, and when the node has no draft element the look is not read either). A role the rules name no part for records nothing.
function recordPart( host, n, role, parts, slotOf, note, stateText = null, dot = null, more = {} ) {
	const part = parts?.[ role ];
	if ( ! part || host.draftChrome?.[ role ] !== undefined ) {
		return;
	}
	const slot = n.draftRef?.tpl ? slotOf( part ) : null;
	const words = stateText?.resting ?? squash( [ 'text', 'content', 'label' ].map( ( a ) => n.attributes?.[ a ] ).find( ( v ) => 'string' === typeof v && v.trim() ) );
	n.draftRef?.tpl && ! slot && note( `the calibration holds no slot for the ${ part } part of sgs/form, so the draft's ${ role } element is not read for its look` );
	if ( slot ) {
		host.draftSlots = { ...host.draftSlots, [ slot ]: { tpl: n.draftRef.tpl } };
		// The notice's dot (a wordless element inside the notice's element) is the form's own dot part: read at its slot, so its colour
		// reaches savedProgressDotColour through the normal part pairing.
		const dotSlot = dot && parts?.dot ? slotOf( parts.dot ) : null;
		dot && parts?.dot && ! dotSlot && note( `the calibration holds no slot for the ${ parts.dot } part of sgs/form, so the draft's dot is not read for its colour` );
		dotSlot && ( host.draftSlots[ dotSlot ] = { tpl: dot } );
	}
	// A part with no slot and no words (the actions row) holds nothing Fill could use.
	if ( ! slot && ! words ) {
		return;
	}
	host.draftChrome = { ...host.draftChrome, [ role ]: words, ...( stateText?.other ? { [ `${ role }Other` ]: stateText.other } : {} ), ...more };
}

const squash = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim();
const hasStepNodes = ( n ) => ( n.innerBlocks || [] ).some( ( k ) => 'sgs/form-step' === k.name || 'sgs/form-review' === k.name );

function findForm( list ) {
	for ( const n of list ) {
		if ( 'sgs/form' === n.name ) {
			return n;
		}
		const inner = findForm( n.innerBlocks || [] );
		if ( inner ) {
			return inner;
		}
	}
	return null;
}

// Removes every node `take` picks from `list` (depth first, a picked node with everything in it); an ancestor left with no
// children goes too. Returns the picked nodes in document order.
function takeWhere( list, take, out = [], emptied = () => {} ) {
	for ( let i = 0; i < list.length; i++ ) {
		const n = list[ i ];
		if ( take( n ) ) {
			out.push( n );
			list.splice( i--, 1 );
			continue;
		}
		if ( n.innerBlocks?.length ) {
			takeWhere( n.innerBlocks, take, out, emptied );
			if ( ! n.innerBlocks.length ) {
				emptied( n );
				list.splice( i--, 1 );
			}
		}
	}
	return out;
}

const holds = ( n, pick ) => pick( n ) || ( n.innerBlocks || [] ).some( ( k ) => holds( k, pick ) );

// The chrome the form draws itself, absorbed from `host` (an `sgs/form` node, or the host standing for it): the draft's step list,
// step count, saved-progress notice, note, Next and Back buttons (steps given) and its Submit button (always), each taken out with
// everything inside it, `absorb`ed (its row settled as drawn by the form) and recorded as the form's part (recordPart). `steps` empty
// reads a single-step form: only the Submit button and the note in its row. The row that held only those parts and is left empty is
// the form's own actions row: recorded at its part too (rules.formSteps.parts.actions), so its look (top line, space above, placement)
// reaches the form's actions settings through the normal part pairing.
function absorbChrome( host, steps, { rules, draftOf, absorb, note, slotOf } ) {
	const parents = new Map();
	const roles = new Map();
	// Each node's chrome role is read before anything is taken out: a note or saved-progress text is placed by its row.
	const index = ( list, parent ) => list.forEach( ( n ) => {
		parents.set( n, parent );
		index( n.innerBlocks || [], n );
	} );
	index( host.innerBlocks, host );
	// A button drawn in a loop the form itself is not in is one of many copies, never the form's Submit.
	const hostLoops = new Set( draftOf( host )?.loops || [] );
	const submitDraftOf = ( n ) => {
		const d = draftOf( n );
		return d?.submit && ( d.loops || [] ).some( ( l ) => ! hostLoops.has( l ) ) ? { ...d, submit: false } : d;
	};
	const chrome = stepChrome( { steps, rules: rules.formSteps, draftOf: submitDraftOf, parentOf: ( n ) => parents.get( n ) ?? null } );
	let submitSeen = false;
	parents.forEach( ( p, n ) => {
		const role = chrome.roleOf( n );
		// A form has one Submit button: the first button that submits it is the form's, a later one stays what it is.
		const first = 'submit' !== role || ! submitSeen;
		submitSeen = submitSeen || 'submit' === role;
		roles.set( n, first ? role : null );
	} );
	const R = rules.formSteps || {};
	const rowRoles = [ 'next', 'back', 'submit', 'note' ];
	// The rows that hold a button or the note beside them: a row left empty once those are taken out is the form's actions row.
	const rows = new Set( [ ...roles ].filter( ( [ n, role ] ) => rowRoles.includes( role ) && parents.get( n ) !== host ).map( ( [ n ] ) => parents.get( n ) ) );
	const all = ( k, reason, role ) => {
		absorb( k, reason, role );
		( k.innerBlocks || [] ).forEach( ( c ) => all( c, reason, role ) );
	};
	// Each part the form draws itself that the draft showed as its own element (the step count, the saved-progress notice, the
	// note beside the buttons, the Next, Back and Submit buttons) is recorded as a draftSlots finder at the form's part, so Fill reads
	// that element's look (the Next button's radius and colours) through the normal part pairing, and its words are kept for
	// Fill to write the form's own settings (lib/fill-form.mjs::formWrites).
	takeWhere( host.innerBlocks, ( n ) => null !== ( roles.get( n ) ?? null ), [], ( row ) => {
		if ( rows.has( row ) ) {
			all( row, R.reasons?.actions ?? null, 'actions' );
			recordPart( host, row, 'actions', R.parts, slotOf, note );
		}
	} ).forEach( ( n ) => {
		const role = roles.get( n );
		all( n, R.reasons?.[ role ] ?? null, role );
		const d = draftOf( n );
		'indicator' === role && recordStepLook( host, d?.stepLook, slotOf, R.parts );
		recordPart( host, n, role, R.parts, slotOf, note, d?.stateText ?? null, d?.dot ?? null, 'submit' === role ? submitWords( d, R.parts, slotOf, parents.get( n ) === host ) : 'next' === role ? nextWords( d, R.parts, slotOf ) : {} );
	} );
	// Fill never writes `isSubmit` on a button block, so a draft button that submits its form and stands in the skeleton still is a plain
	// button that submits nothing: each is named as a skeleton problem (lib/fill-skeleton.mjs::skeletonProblems), never left silent.
	const stuck = ( list ) => list.flatMap( ( n ) => [ ...( R.navBlock === n.name && ( draftOf( n )?.submit || draftOf( n )?.renderedSubmit ) ? [ n ] : [] ), ...stuck( n.innerBlocks || [] ) ] );
	stuck( host.innerBlocks ).forEach( ( n ) => {
		const d = draftOf( n );
		const why = ( d.loops || [] ).some( ( l ) => ! hostLoops.has( l ) ) ? 'it is a copy repeated by a loop the form is not in' : submitSeen ? 'the form already has its Submit' : 'the draft could not be read for it';
		n.draftProblems = [ ...( n.draftProblems || [] ), `the draft's type="submit" button "${ squash( n.attributes?.label ?? n.attributes?.text ) }" is not absorbed as the form's Submit (${ why }), so it stays a button that submits nothing` ];
	} );
}

// The elements of the draft's step list and its progress line that the form block draws itself. A step is read on the list's second item
// (the first is the current step at load), its number and its name apart. The progress line is a wordless box beside the list holding one
// wordless box, the bar; `empty` when the bar has no width at load, so only finished steps count. Returns { item, number, name, track, bar, empty }.
export function stepLook( m, e ) {
	const kids = ( x ) => m.els.filter( ( k ) => k.parentKey === x.key );
	const said = ( k ) => String( k.allText ?? '' ).trim();
	const quiet = ( k ) => ! m.words( k ) && ! said( k );
	const item = kids( e )[ 1 ] ?? null;
	const inner = item ? kids( item ) : [];
	const number = inner.find( ( k ) => /^\d+$/.test( said( k ) ) ) ?? null;
	const name = inner.find( ( k ) => k !== number && said( k ) ) ?? null;
	const track = m.els.find( ( k ) => k !== e && k.parentKey === e.parentKey && quiet( k ) && 1 === kids( k ).length && quiet( kids( k )[ 0 ] ) ) ?? null;
	const bar = track ? kids( track )[ 0 ] : null;
	const boxes = Object.values( bar?.box || {} ).filter( Boolean );
	return { item, number, name, track, bar, empty: boxes.length > 0 && boxes.every( ( b ) => ! b.w ) };
}

// Records stepLook's elements as the form's draftSlots at their parts' calibrated slots, so Fill reads the progress line's and a step's
// look through the normal part pairing. The step itself (its layout) is the slot holding the step number's slot. An empty bar at load is
// kept as the form's `progressFill`.
function recordStepLook( host, look, slotOf, parts ) {
	if ( ! look ) {
		return;
	}
	const at = ( role ) => ( parts?.[ role ] ? slotOf( parts[ role ] ) : null );
	const put = ( slot, el ) => slot && el && ( host.draftSlots = { ...host.draftSlots, [ slot ]: { tpl: el.key } } );
	const number = at( 'stepNumber' );
	put( number, look.number );
	put( number?.split( ' > ' ).slice( 0, -1 ).join( ' > ' ), look.number ? look.item : null );
	put( at( 'stepName' ), look.name );
	put( at( 'track' ), look.track );
	put( at( 'bar' ), look.bar );
	look.empty && ( host.draftChrome = { ...host.draftChrome, progressFill: 'completed' } );
}

// What Fill needs of a recorded Submit button beyond its slot: the slot it is recorded at (`submitSlot`, so Fill reads that element's
// icon), the words it shows while the form is sending (`sending`) and, for a button that is a direct child of the form (no actions row of
// its own to read the placement from), where its box sits in its draft parent at each width (`submitPlace`, lib/form-submit-align.mjs:
// Fill writes the form's `submitAlign` from it).
function submitWords( d, parts, slotOf, direct = false ) {
	const slot = parts?.submit ? slotOf( parts.submit ) : null;
	return { ...( slot ? { submitSlot: slot } : {} ), ...( d?.sending?.sending ? { sending: d.sending.sending } : {} ), ...( direct && d?.place ? { submitPlace: d.place } : {} ), ...( d?.narrow ? { submitNarrow: d.narrow } : {} ) };
}

// What Fill needs of a recorded Next button beyond its words: the slot it is recorded at (`nextSlot`). A multi-step form's Next button is
// also its Submit on the last step and the form block prints one button icon on both, so Fill reads the icon at this element when the
// draft has no separate Submit button (lib/fill-form.mjs::formWrites).
function nextWords( d, parts, slotOf ) {
	const slot = parts?.next ? slotOf( parts.next ) : null;
	return { ...( slot ? { nextSlot: slot } : {} ), ...( d?.narrow ? { nextNarrow: d.narrow } : {} ) };
}

// The draft's field grid, when the proposal flattened it: the form names its element (`draftFieldGrid`) so Fill reads the row and column
// gap the draft spaces its fields by (lib/fill-form-inset.mjs::formGridWrites). `fieldGrid( fields )` gives the element's key.
function markFieldGrid( form, fieldGrid ) {
	const fields = form.innerBlocks.flatMap( ( n ) => ( 'sgs/form-step' === n.name ? n.innerBlocks : [ n ] ) ).filter( isField );
	const key = fieldGrid( fields );
	const stands = ( n ) => n.draftRef?.tpl === key || ( n.innerBlocks || [] ).some( stands );
	key && form.draftRef && ! stands( form ) && ( form.draftFieldGrid = { tpl: key } );
}

// A form with no steps of its own (a draft form that is one page): the form block draws its Submit button, so the draft's submit
// button, the note beside it and the row holding only those are absorbed from every `sgs/form` in the skeleton (a linked form
// reference, `formIsLinked`, holds nothing of its own, and a form inside another form is read by the one it sits in). The skeleton
// itself comes back.
function singleStepForms( skeleton, ctx ) {
	const visit = ( list ) => list.forEach( ( n ) => {
		if ( 'sgs/form' === n.name ) {
			if ( ! n.attributes?.formIsLinked ) {
				absorbChrome( n, [], ctx );
				markFieldGrid( n, ctx.fieldGrid );
			}
			return;
		}
		visit( n.innerBlocks || [] );
	} );
	visit( skeleton );
	return skeleton;
}

// The skeleton with the form's steps and review proposed, or the skeleton itself when the surface is not a form, the draft holds
// no multi-step schema, or the form already carries step nodes. `component` is the draft component the form surface's record
// names (its `dc`): its own schema, never another form's; none reads the first schema the record holds. rules: the standing
// rules (formControl, optionSetForm, cardHeading, formSteps); has( block, attr ): whether the block holds the attribute;
// draftOf( node ): { chips, holes, inLoop, handlers } of the node's draft element (formStepContext), or null; absorb( node,
// reason, role ): told of each node the form draws itself (and each node inside it), so its row is settled; note( text ): a
// schema field the form blocks hold no field for, or a setting a built node cannot hold; slotOf( part ): the calibrated slot of a
// part of the form block (a framework DB css_element), or null when the calibration has none (the default is the part's own name).
export function formStepNodes( skeleton, { factRecord, surfaceKind, component = null, rules = {}, has = () => true, draftOf = () => null, fieldGrid = () => null, absorb = () => {}, note = () => {}, slotOf = ( part ) => part } ) {
	const schema = 'form' === surfaceKind ? formSchemaOf( factRecord, component ) : null;
	if ( ! schema || schema.steps.length < 2 ) {
		return singleStepForms( skeleton, { rules, draftOf, fieldGrid, absorb, note, slotOf } );
	}
	const form = findForm( skeleton );
	if ( form && hasStepNodes( form ) ) {
		return skeleton;
	}
	const host = form || { name: 'sgs/form', attributes: {}, innerBlocks: skeleton };
	const steps = schema.steps;
	const first = steps.find( ( s ) => s.fields.length );
	const keyOf = ( n ) => boundKey( n, draftOf( n ), steps, first );
	const content = ( n ) => isField( n ) || null !== keyOf( n );
	// Where the first field or step content sat among the form's children is where the steps go.
	const before = host.innerBlocks.slice();
	const found = before.findIndex( ( n ) => holds( n, content ) );
	const at = Math.max( 0, found );
	// The child the step content sat in: once the content is out, a wrapper still standing is the card's body (beside its header
	// strip); a field or step content standing in the form itself moves into the steps.
	const body = found >= 0 ? before[ found ] : null;
	const bands = before.slice( 0, at ).filter( ( n ) => n.innerBlocks?.length && n.draftRef );
	// The draft's own step navigation is the form's: absorbed, with every node inside it.
	absorbChrome( host, steps, { rules, draftOf, absorb, note, slotOf } );
	// A header band that held only that chrome stands no more: the form names its draft element (`draftFormHeader`) so Fill reads the
	// inset it gave the chrome (lib/fill-form-inset.mjs).
	const band = bands.find( ( n ) => ! host.innerBlocks.includes( n ) );
	band && ( host.draftFormHeader = band.draftRef );
	// The order the content and the fields sat in: content before the first field leads each step, the rest follows it.
	const order = [];
	const walk = ( list ) => list.forEach( ( n ) => {
		order.push( n );
		! isField( n ) && walk( n.innerBlocks || [] );
	} );
	walk( host.innerBlocks );
	const moved = takeWhere( host.innerBlocks, content );
	const fields = moved.filter( isField );
	const firstField = fields.length ? order.indexOf( fields[ 0 ] ) : Infinity;
	const bound = moved.filter( ( n ) => ! isField( n ) ).map( ( n ) => ( { node: n, key: keyOf( n ), lead: order.indexOf( n ) < firstField } ) );
	const paired = pairFields( fields, steps, { rules, draftOf } );
	const made = steps.map( ( s ) => {
		if ( ! s.fields.length ) {
			// The review is the last step's content: the form's script finds `.sgs-form-review` inside the current step, so a
			// review beside the steps stays visible on every one and the step list has no label for it.
			return { name: 'sgs/form-step', attributes: { label: s.label }, innerBlocks: [ { name: 'sgs/form-review', attributes: {}, innerBlocks: [] } ] };
		}
		const own = bound.map( ( b ) => ( s === first ? b : { ...b, node: boundCopy( b.node, b.key, first, s ) } ) );
		const kids = s.fields.flatMap( ( f ) => {
			const hit = paired.byField.get( f );
			if ( hit ) {
				return [ hit ];
			}
			const built = schemaFieldNode( f, { rules, has } );
			built.note && note( `${ s.label }: ${ built.note }` );
			return built.node ? [ built.node ] : [];
		} );
		const lead = own.filter( ( b ) => b.lead ).map( ( b ) => b.node );
		const tail = own.filter( ( b ) => ! b.lead ).map( ( b ) => b.node );
		return { name: 'sgs/form-step', attributes: { label: s.label }, innerBlocks: [ ...lead, ...( s === first ? paired.unclaimed : [] ), ...kids, ...tail ] };
	} );
	// The children that sat before the anchor and are still here: the steps go after them.
	const kept = before.slice( 0, at ).filter( ( n ) => host.innerBlocks.includes( n ) ).length;
	host.innerBlocks.splice( kept, 0, ...made );
	// A body wrapper still holding something (the Next / Back row) stands after the steps it framed: Fill moves its inset onto
	// the form (lib/fill-form-inset.mjs), which the steps must sit in directly.
	body && host.innerBlocks.includes( body ) && ( body.draftFormBody = true );
	// A body wrapper that held nothing but the steps' content (the Next / Back row was the form's own chrome) stands no more: the form names
	// its draft element (`draftFormInset`) so Fill reads the padding it gave the steps (lib/fill-form-inset.mjs::foldFormInset).
	body && ! host.innerBlocks.includes( body ) && ! content( body ) && body.draftRef && ( host.draftFormInset = body.draftRef );
	markFieldGrid( host, fieldGrid );
	return form ? skeleton : [ host ];
}

// formStepNodes's reading of the proposal (lib/skeleton-propose.mjs::proposeSkeleton): m, view, nodeOfKey (element key -> its
// node), rowOf (element key -> its row), rows, rules (the standing rules) and attr( block, attr ) (the framework DB's
// attribute check). Returns { rules, has, draftOf, absorb, note }:
//   draftOf  a node's draft element: its choices (the words of the buttons it holds), its template's holes, whether it sits in
//            a loop, and the expressions of its event handlers (`{{ next }}` is `next`), and for a text that is the saved-progress
//            notice its `stateText` and the element of its `dot`, and for a button that submits its form `submit` and its `sending` words;
//   absorb   the node's row (and the rows absorbed into it) settled as drawn by the form; beside the step list or the step
//            count, a wordless element no block fits (the progress line) is drawn by the form too;
//   note     a line on the root row's slot notes;
//   slotOf   the calibrated slot of a part of the form block (the part's own name when none is given: lib/skeleton-form-steps.mjs);
//   idxFor   the parsed logic of a draft component (lib/fill-list-content.mjs::logicReader), which reads a text hole that is a ternary on a state key.
export function formStepContext( { m, view, nodeOfKey, rowOf, rows, rules = {}, attr = null, slotOf = undefined, idxFor = () => null } ) {
	const keyOf = new Map( Object.entries( nodeOfKey ).map( ( [ k, n ] ) => [ n, k ] ) );
	const draftOf = ( n ) => {
		const e = m.byKey[ keyOf.get( n ) ];
		if ( ! e ) {
			return null;
		}
		// The record's template for this element, unless it is another element's: a template of a different tag than the rendered element
		// (an inventory the draft has outgrown, whose keys now name the neighbouring template) is never read for it, and an element with no
		// record entry has none to read: the rendered element answers for its own type (view.checkTag lists the disagreement).
		const rec = view.entry( e )?.template;
		const t = templateTagDiffers( e, rec ) ? null : rec;
		const renderedSubmit = 'button' === e.tag && 'submit' === e.attrs?.type;
		const handlers = Object.entries( t?.attrs || {} ).filter( ( [ a ] ) => /^on[A-Z]/.test( a ) ).map( ( [ , v ] ) => String( v ).replace( /^\s*\{\{\s*|\s*\}\}\s*$/g, '' ) );
		// A text whose only content is one text hole that is a ternary of two strings on a draft state key (the saved-progress notice,
		// `saved ? 'Progress saved' : 'Saves as you go'`): { resting, other }, the resting words being the branch the component's
		// initial state takes, and only when the draft saves progress through that state key (fill-form-buttons.mjs::savesProgressKey). A
		// hole bound to page or product data is not one.
		const hole = 1 === ( t?.holes || [] ).length && 'text' === t.holes[ 0 ].where && /^\{\{[^}]*\}\}$/.test( String( t.words ?? '' ).trim() ) ? t.holes[ 0 ] : null;
		// The notice is the form's own saved-progress part only when the draft saves progress through that state key.
		const idx = hole ? idxFor( t.component ) : null;
		const read = hole ? restingWords( idx, hole.path ) : null;
		const stateText = read && savesProgressKey( idx, read.key ) ? read : null;
		// The notice's dot: the wordless element inside the element (an 8px circle span beside the text).
		const dot = stateText ? m.els.find( ( k ) => k.parentKey === e.key && ! m.words( k ) && ! String( k.allText ?? '' ).trim() )?.key ?? null : null;
		// Whether the element submits its form: type="submit", or a button with no type and no click handler (a button in a form submits
		// by default). `loops`: the loops it is drawn in; a button drawn in a loop the form is not in is a copy, never the form's Submit
		// (absorbChrome). The words it shows while the form is sending come from the draft's logic (sendingWordsOf).
		const submit = t ? 'button' === ( t.realTag || t.tag ) && ( 'submit' === t.attrs?.type || ( undefined === t.attrs?.type && ! handlers.length ) ) : renderedSubmit;
		const loops = ( t?.membership?.scFor || [] ).map( ( l ) => l?.key ?? l );
		t?.inFor && ! loops.length && loops.push( 'loop' );
		const sending = submit && t ? sendingWordsOf( t, idxFor( t.component ) ) : null;
		// Where the Submit button's box sits in its draft parent at each width read (lib/form-submit-align.mjs): the form's `submitAlign` when the button is a direct child of the form.
		const places = submit ? submitPlaces( e, m.byKey[ e.parentKey ] ) : null;
		const place = places && Object.keys( places ).length ? places : null;
		// Where any button sits in its parent on a phone: `full`, or a side it keeps at its own width.
		const narrow = 'button' === ( t ? t.realTag || t.tag : e.tag ) ? submitPlaces( e, m.byKey[ e.parentKey ] )?.[ 375 ] ?? null : null;
		// The step list's own parts (stepLook), for the element that lists the form's steps.
		const look = stepLook( m, e );
		return { ...( look.number || look.track ? { stepLook: look } : {} ), chips: m.blockKids( e ).filter( ( k ) => 'button' === view.realTag( k ) ).map( ( k ) => m.words( k ) ), holes: t?.holes || [], inLoop: !! t?.membership?.scFor?.length, handlers, ...( stateText ? { stateText } : {} ), ...( dot ? { dot } : {} ), ...( submit ? { submit: true } : {} ), ...( renderedSubmit ? { renderedSubmit: true } : {} ), ...( loops.length ? { loops } : {} ), ...( sending ? { sending } : {} ), ...( place ? { place } : {} ), ...( narrow ? { narrow } : {} ) };
	};
	// The grid or flex element laying the fields out: the nearest one above each field that holds another field in another child; the one
	// most fields sit in.
	const above = ( e ) => {
		const out = [];
		for ( let c = e; m.byKey[ c.parentKey ]; c = m.byKey[ c.parentKey ] ) {
			out.push( [ m.byKey[ c.parentKey ], c ] );
		}
		return out;
	};
	const fieldGrid = ( nodes ) => {
		const els = nodes.map( ( n ) => m.byKey[ keyOf.get( n ) ] ).filter( Boolean );
		const chains = new Map( els.map( ( e ) => [ e, above( e ) ] ) );
		const votes = new Map();
		els.forEach( ( e ) => {
			const hit = chains.get( e ).find( ( [ a, via ] ) => [ 'grid', 'flex' ].includes( a.display ) && els.some( ( o ) => o !== e && chains.get( o ).some( ( [ b, child ] ) => b === a && child !== via ) ) );
			hit && votes.set( hit[ 0 ].key, ( votes.get( hit[ 0 ].key ) || 0 ) + 1 );
		} );
		return [ ...votes ].sort( ( a, b ) => b[ 1 ] - a[ 1 ] )[ 0 ]?.[ 0 ] ?? null;
	};
	const R = rules.formSteps || {};
	const settle = ( row, reason ) => Object.assign( row, { action: 'absorbed', block: null, into: m.root.key, rule: 'formSteps', reason: `drawn by sgs/form: ${ reason }` } );
	const absorb = ( n, reason, role ) => {
		const key = keyOf.get( n );
		const row = rowOf[ key ];
		if ( ! row || ! reason ) {
			return;
		}
		settle( row, reason );
		rows.filter( ( r ) => r.into === key && 'absorbed' === r.action ).forEach( ( r ) => settle( r, reason ) );
		const e = m.byKey[ key ];
		// The notice's dot, a wordless element inside the notice's own element (left unresolved, or removed as a bare marker), is the form's dot.
		if ( e && 'saved' === role && R.reasons?.dot ) {
			m.els.filter( ( k ) => k.parentKey === e.key && [ 'unresolved', 'remove' ].includes( rowOf[ k.key ]?.action ) && ! m.words( k ) && ! String( k.allText ?? '' ).trim() ).forEach( ( k ) => settle( rowOf[ k.key ], R.reasons.dot ) );
		}
		if ( e && [ 'indicator', 'count' ].includes( role ) && R.reasons?.progress ) {
			const quiet = ( k ) => ! m.words( k ) && ! String( k.allText ?? '' ).trim();
			m.els.filter( ( k ) => k.parentKey === e.parentKey && k !== e && 'unresolved' === rowOf[ k.key ]?.action && quiet( k ) ).forEach( ( k ) => settle( rowOf[ k.key ], R.reasons.progress ) );
		}
	};
	const note = ( text ) => {
		const root = rowOf[ m.root.key ];
		root && ( root.slotNotes = [ ...( root.slotNotes || [] ), text ] );
	};
	return { rules, has: attr ? ( b, a ) => !! attr( b, a ) : () => true, draftOf, fieldGrid, absorb, note, ...( slotOf ? { slotOf } : {} ) };
}
