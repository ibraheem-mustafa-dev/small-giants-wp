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
// lib/fill-form.mjs::formWrites reads the same order: steps by schema order, then the review.
import { formSchemaOf } from './fill-form-schema.mjs';
import { stepChrome, schemaFieldNode, pairFields, boundKey, boundCopy, isField } from './skeleton-form-step-parts.mjs';
import { restingWords, savesProgressKey } from './fill-form-buttons.mjs';

// Records an absorbed chrome node as the form's part: host.draftSlots[ <the part's slot> ] = the node's draft finder, and
// host.draftChrome[ role ] = its rendered words (the first node of a role wins). A node with no draft element, or a role the
// rules name no part for, records nothing.
function recordPart( host, n, role, parts, slotOf, note, stateText = null, dot = null ) {
	const part = parts?.[ role ];
	if ( ! part || ! n.draftRef?.tpl || host.draftChrome?.[ role ] !== undefined ) {
		return;
	}
	const slot = slotOf( part );
	if ( ! slot ) {
		note( `the calibration holds no slot for the ${ part } part of sgs/form, so the draft's ${ role } element is not read for its look` );
		return;
	}
	host.draftSlots = { ...host.draftSlots, [ slot ]: { tpl: n.draftRef.tpl } };
	// The notice's dot (a wordless element inside the notice's element) is the form's own dot part: read at its slot, so its colour
	// reaches savedProgressDotColour through the normal part pairing.
	const dotSlot = dot && parts?.dot ? slotOf( parts.dot ) : null;
	dot && parts?.dot && ! dotSlot && note( `the calibration holds no slot for the ${ parts.dot } part of sgs/form, so the draft's dot is not read for its colour` );
	dotSlot && ( host.draftSlots[ dotSlot ] = { tpl: dot } );
	const words = stateText?.resting ?? squash( [ 'text', 'content', 'label' ].map( ( a ) => n.attributes?.[ a ] ).find( ( v ) => 'string' === typeof v && v.trim() ) );
	host.draftChrome = { ...host.draftChrome, [ role ]: words, ...( stateText?.other ? { [ `${ role }Other` ]: stateText.other } : {} ) };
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
function takeWhere( list, take, out = [] ) {
	for ( let i = 0; i < list.length; i++ ) {
		const n = list[ i ];
		if ( take( n ) ) {
			out.push( n );
			list.splice( i--, 1 );
			continue;
		}
		if ( n.innerBlocks?.length ) {
			takeWhere( n.innerBlocks, take, out );
			! n.innerBlocks.length && list.splice( i--, 1 );
		}
	}
	return out;
}

const holds = ( n, pick ) => pick( n ) || ( n.innerBlocks || [] ).some( ( k ) => holds( k, pick ) );

// The skeleton with the form's steps and review proposed, or the skeleton itself when the surface is not a form, the draft holds
// no multi-step schema, or the form already carries step nodes. `component` is the draft component the form surface's record
// names (its `dc`): its own schema, never another form's; none reads the first schema the record holds. rules: the standing
// rules (formControl, optionSetForm, cardHeading, formSteps); has( block, attr ): whether the block holds the attribute;
// draftOf( node ): { chips, holes, inLoop, handlers } of the node's draft element (formStepContext), or null; absorb( node,
// reason, role ): told of each node the form draws itself (and each node inside it), so its row is settled; note( text ): a
// schema field the form blocks hold no field for, or a setting a built node cannot hold; slotOf( part ): the calibrated slot of a
// part of the form block (a framework DB css_element), or null when the calibration has none (the default is the part's own name).
export function formStepNodes( skeleton, { factRecord, surfaceKind, component = null, rules = {}, has = () => true, draftOf = () => null, absorb = () => {}, note = () => {}, slotOf = ( part ) => part } ) {
	const schema = 'form' === surfaceKind ? formSchemaOf( factRecord, component ) : null;
	if ( ! schema || schema.steps.length < 2 ) {
		return skeleton;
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
	// The draft's own step navigation is the form's: absorbed, with every node inside it.
	const parents = new Map();
	const roles = new Map();
	// Each node's chrome role is read before anything is taken out: a note or saved-progress text is placed by its row.
	const index = ( list, parent ) => list.forEach( ( n ) => {
		parents.set( n, parent );
		index( n.innerBlocks || [], n );
	} );
	index( host.innerBlocks, host );
	const chrome = stepChrome( { steps, rules: rules.formSteps, draftOf, parentOf: ( n ) => parents.get( n ) ?? null } );
	parents.forEach( ( p, n ) => roles.set( n, chrome.roleOf( n ) ) );
	// Each part the form draws itself that the draft showed as its own element (the step count, the saved-progress notice, the
	// note beside the buttons, the Next and Back buttons) is recorded as a draftSlots finder at the form's part, so Fill reads
	// that element's look (the Next button's radius and colours) through the normal part pairing, and its words are kept for
	// Fill to write the form's own settings (lib/fill-form.mjs::formWrites).
	takeWhere( host.innerBlocks, ( n ) => null !== ( roles.get( n ) ?? null ) ).forEach( ( n ) => {
		const role = roles.get( n );
		const reason = rules.formSteps?.reasons?.[ role ] ?? null;
		const all = ( k ) => {
			absorb( k, reason, role );
			( k.innerBlocks || [] ).forEach( all );
		};
		all( n );
		recordPart( host, n, role, rules.formSteps?.parts, slotOf, note, draftOf( n )?.stateText ?? null, draftOf( n )?.dot ?? null );
	} );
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
	return form ? skeleton : [ host ];
}

// formStepNodes's reading of the proposal (lib/skeleton-propose.mjs::proposeSkeleton): m, view, nodeOfKey (element key -> its
// node), rowOf (element key -> its row), rows, rules (the standing rules) and attr( block, attr ) (the framework DB's
// attribute check). Returns { rules, has, draftOf, absorb, note }:
//   draftOf  a node's draft element: its choices (the words of the buttons it holds), its template's holes, whether it sits in
//            a loop, and the expressions of its event handlers (`{{ next }}` is `next`), and for a text that is the saved-progress
//            notice its `stateText` and the element of its `dot`;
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
		const t = view.entry( e )?.template;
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
		return { chips: m.blockKids( e ).filter( ( k ) => 'button' === view.realTag( k ) ).map( ( k ) => m.words( k ) ), holes: t?.holes || [], inLoop: !! t?.membership?.scFor?.length, handlers, ...( stateText ? { stateText } : {} ), ...( dot ? { dot } : {} ) };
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
	return { rules, has: attr ? ( b, a ) => !! attr( b, a ) : () => true, draftOf, absorb, note, ...( slotOf ? { slotOf } : {} ) };
}
