// The look of the fields on a multi-step form's later steps (Spec 48 FR-48-57). A draft renders one step at a time, so the
// skeleton builds every other field from the form's schema and Fill has no element to read its look from: square boxes and
// stacked tiles where the draft draws rounded filled boxes and pills. The handoff records each step as a `form-step` state with
// the state key that shows it. This reader sets that key, finds each field's control by the words of its label (the control the
// label names, else the element after it; a tick box by its own words) and gives the field node targets read in that state
// (lib/fill-read.mjs::readRevealed). A field no step shows even after its press reads the control of the first
// read field of its own block, which the draft's one template draws the same. A tick box is read at its option row and the box
// drawn in it; one the draft shows ticked is pressed first, so the look read is the one it rests in. The targets are for the look alone (`lookOnly`):
// what a field asks, requires and offers stays the schema's (lib/fill-form.mjs).
//
// The draft's Back button shows from the second step on, so the form's Previous button is read there too: from the element the
// fact record says is Back (lib/fill-form-buttons.mjs::navButtons), never from the Next button beside it.
//
// A field or sub-heading that waits on another field's value is read after pressing that field's own control (the tick box
// unticked, or the choice with the condition's words). The draft's Next button drawn on the last step is its Submit button, so the form's
// Submit is read there. Neither Next nor Submit is ever pressed: a step is shown by setting its state key.
//
// The draft page is opened only when the skeleton holds such a field on a later step, the draft has a Back button the opening
// step does not show, or its last step draws the Submit button, and the handoff records that step's state.
import { settleAnimations } from '../../parity/lib/devtools.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';
import { setDraftState, snapshotDraftState, restoreDraftState, draftStateChanges } from './intake-state.mjs';
import { OPTION_ROW_SLOT, OPTION_BOX_SLOT } from './fill-form-inset.mjs';
import { ROOT_HOST } from './state-route.mjs';
import { rootNamed } from './key-space.mjs';
import { markRules } from './fill-form-behaviour.mjs';
import { longhandsOf } from './css-families.mjs';
import { pageInputs } from './fill-read-cache.mjs';
import { LOOSE } from './slot-key.mjs';
import { navButtons } from './fill-form-buttons.mjs';
import { formSources } from './fill-form.mjs';
import { formSchemaOf, conditionsFromSource } from './fill-form-schema.mjs';
import { declaredLine, lineStylesInPage } from './fill-declared.mjs';
import { formPartStyles, HOVERED_PARTS, PART_WIDTHS } from './fill-form-parts.mjs';

const SLOT = 'form-step-read';
// The setting whose calibrated place is the form's Previous button.
const BACK_ANCHOR = 'prevColourText';
// The setting whose calibrated place is the form's Submit button.
const SUBMIT_ANCHOR = 'submitBackground';
const INPUT_SLOT = '.sgs-form-field__input';
const INPUT_TAGS = [ 'input', 'select', 'textarea' ];
const isField = ( name ) => /^sgs\/form-field-/.test( name || '' );
const squash = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim();
const templateOf = ( key ) => String( key ).replace( /#\d+$/, '' );
const rootTarget = ( rec ) => rec.targets.find( ( t ) => '' === t.slot );

// The draft component a form's draft key sits in (`Root>Apply@466#0/6#0` is `Apply`).
const componentOfKey = ( key ) => String( key ).split( '/' )[ 0 ].split( '>' ).pop().split( '@' )[ 0 ];

// The state keys that show each step of a component's form, in step order: the first state of each `form-step` record whose keys
// are one number.
export function stepKeys( records, component ) {
	const keys = [];
	for ( const r of records || [] ) {
		if ( 'form-step' !== r.kind || r.dc !== component ) {
			continue;
		}
		const found = ( r.states || [] ).map( ( s ) => Object.entries( s.state_keys || {} ) ).find( ( e ) => 1 === e.length && Number.isInteger( e[ 0 ][ 1 ] ) );
		found && keys.push( { key: found[ 0 ][ 0 ], value: found[ 0 ][ 1 ] } );
	}
	return keys.sort( ( a, b ) => a.value - b.value ).map( ( k ) => ( { [ k.key ]: k.value } ) );
}

// The multi-step forms of a skeleton: [{ form (its record), steps: [ [ field records of step 1 ], [ of step 2 ], ... ], heads }],
// `heads` the sgs/heading records of each step (a step's own sub-headings).
export function steppedForms( nodes ) {
	const under = ( rec ) => rec.children.flatMap( ( i ) => [ nodes[ i ], ...under( nodes[ i ] ) ] );
	return nodes.filter( ( r ) => 'sgs/form' === r.name && r.node.draftRef?.tpl ).map( ( form ) => {
		const inSteps = form.children.map( ( i ) => nodes[ i ] ).filter( ( r ) => 'sgs/form-step' === r.name ).map( under );
		return { form, review: inSteps.findIndex( ( list ) => list.some( ( r ) => 'sgs/form-review' === r.name ) ), steps: inSteps.map( ( list ) => list.filter( ( r ) => isField( r.name ) ) ), heads: inSteps.map( ( list ) => list.filter( ( r ) => 'sgs/heading' === r.name ) ) };
	} ).filter( ( f ) => f.steps.length > 1 );
}

// What a field node is found by: the words of its label, else (a tick box, which has none) its one option's words.
export function fieldWords( node ) {
	const a = node.attributes || {};
	const own = squash( a.label );
	return own ? { id: own, label: own } : { id: squash( a.options?.[ 0 ]?.label ), tick: squash( a.options?.[ 0 ]?.label ) };
}

// In-page: for each wanted field, its control in the step now shown, with the first element of each template inside it and the
// marks beside its label: { [ n ]: { key, tag, inside: { template: key }, marks: [ { name, key } ] } }. A tick box's key is its
// row's, with `tick` and the key of the `box` drawn in it; one shown ticked is listed in out.ticked instead. A file control gives
// `upload`: { lines, row, icon }, its drop area's words, whether the icon sits beside them and whether it draws one. `back` names the
// templates of the draft's Back button (`Apply/81`): the one shown is returned as out.back: { key, marks: [] }. Given the Next
// button's templates too, the one shown is returned as out.onward: { key, marks: [] }, and beside Back out.navRow says whether the two
// share a row and whether Next grows in it: { sideBySide, nextFills }.
// Given the first two step names on the second step (`names`), out.pills is how a passed step's bubble and the two names look (when the
// passed one is ticked) and out.count is the step counter's words.
export function stepControls( [ paintSrc, wanted, marks, back = [], next = [], names = null ] ) {
	// eslint-disable-next-line no-new-func
	const { tplKeyOf } = new Function( `${ paintSrc }; return { tplKeyOf };` )();
	const words = ( el ) => ( el.textContent || '' ).replace( /\s+/g, ' ' ).trim();
	const stamped = ( el ) => el?.hasAttribute?.( 'data-dc-tpl' ) && !! el.closest( '.sc-host' );
	const shown = ( el ) => el.getBoundingClientRect().width > 1;
	const markOf = ( text ) => marks.find( ( m ) => new RegExp( m.words, 'i' ).test( text ) );
	const out = {};
	wanted.forEach( ( w, n ) => {
		// A field the record gives no words for (no label, no option yet) has no row to find.
		if ( ! w.head && ! w.label && ! w.tick ) {
			return;
		}
		let control = null;
		const found = [];
		const padded = [];
		if ( w.head ) {
			// A sub-heading is the element holding its words, never a label or a button that says the same.
			control = [ ...document.querySelectorAll( '[data-dc-tpl]' ) ].find( ( el ) => ! el.closest( 'label, button, select' ) && stamped( el ) && shown( el ) && words( el ) === w.head && ! [ ...el.querySelectorAll( '[data-dc-tpl]' ) ].some( ( c ) => words( c ) === w.head ) ) || null;
			// Its text is read at the innermost element; its box and spacing from the outermost element holding only those
			// words that draws a border, fill, shadow or spacing (a bare wrapper is the grid's cell, not the heading).
			const boxed = ( el ) => {
				const s = getComputedStyle( el );
				return s.backgroundImage !== 'none' || ! /^(transparent|rgba\(.*,\s*0\))$/.test( s.backgroundColor ) || s.boxShadow !== 'none' ||
					[ 'Top', 'Right', 'Bottom', 'Left' ].some( ( side ) => parseFloat( s[ `padding${ side }` ] ) || parseFloat( s[ `margin${ side }` ] ) ||
						( s[ `border${ side }Style` ] !== 'none' && parseFloat( s[ `border${ side }Width` ] ) ) );
			};
			const textAt = control;
			for ( let el = control?.parentElement; stamped( el ) && words( el ) === w.head; el = el.parentElement ) {
				control = boxed( el ) ? el : control;
			}
			// The elements from the words up to that box that pad them too.
			for ( let el = textAt; el && el !== control; el = el.parentElement ) {
				const s = getComputedStyle( el );
				stamped( el ) && [ 'Top', 'Right', 'Bottom', 'Left' ].some( ( side ) => parseFloat( s[ `padding${ side }` ] ) ) && padded.push( tplKeyOf( el ) );
			}
		} else if ( w.tick ) {
			control = [ ...document.querySelectorAll( '[role="checkbox"], input[type="checkbox"]' ) ]
				.find( ( el ) => words( el.matches( 'input' ) ? el.closest( 'label' ) || el : el ) === w.tick ) || null;
		} else {
			for ( const label of document.querySelectorAll( 'label' ) ) {
				const text = words( label );
				const rest = text.slice( w.label.length ).trim();
				if ( ! text.startsWith( w.label ) || ( rest && ! rest.split( ' ' ).every( markOf ) && ! markOf( rest ) ) ) {
					continue;
				}
				for ( const el of label.querySelectorAll( '*' ) ) {
					const mark = ! el.children.length && markOf( words( el ) );
					mark && stamped( el ) && found.push( { name: mark.name, key: tplKeyOf( el ) } );
				}
				control = label.control || label.nextElementSibling;
				break;
			}
		}
		// A tick box the draft shows ticked paints its ticked look, which is not the look the field rests in.
		if ( w.tick && ( true === control?.checked || 'true' === control?.getAttribute( 'aria-checked' ) ) ) {
			( out.ticked ||= [] ).push( n );
			return;
		}
		// A native tick box is the drawn box of the row its label makes; a drawn one is the row, its first textless child the box.
		let box = null;
		if ( w.tick && control ) {
			box = control.matches( 'input' ) ? control : control.firstElementChild;
			control = control.matches( 'input' ) ? control.closest( 'label' ) : control;
			box = box && ! words( box ) && stamped( box ) ? box : null;
		}
		// A file control is drawn by its own drop area, a label holding its prompt and hint, never by the hidden input.
		if ( 'file' === control?.type ) {
			const zone = control.closest( 'label' ) || [ ...( control.labels ?? [] ) ].find( ( l ) => ! words( l ).startsWith( w.label ) );
			const lines = [ ...( zone?.querySelectorAll( '*' ) ?? [] ) ].filter( ( el ) => [ ...el.childNodes ].some( ( c ) => 3 === c.nodeType && c.textContent.trim() ) ).map( words );
			lines.length && ( out[ n ] = { upload: { lines, row: 'row' === window.getComputedStyle( zone ).flexDirection && zone.children.length > 1, icon: !! zone.querySelector( 'svg' ) } } );
			return;
		}
		if ( ! control || ! stamped( control ) || ! shown( control ) ) {
			return;
		}
		const inside = {};
		for ( const el of control.querySelectorAll( '[data-dc-tpl]' ) ) {
			const key = tplKeyOf( el );
			inside[ key.replace( /#\d+$/, '' ) ] ??= key;
		}
		// How many other fields stand on a text control's row: its field group is the outermost element holding this control alone.
		let mates;
		if ( control.matches( 'input, select, textarea' ) ) {
			let cell = control;
			while ( cell.parentElement && cell.parentElement.querySelectorAll( 'input, select, textarea' ).length < 2 ) {
				cell = cell.parentElement;
			}
			const top = cell.getBoundingClientRect().top;
			mates = [ ...( cell.parentElement?.children ?? [] ) ].filter( ( c ) => c !== cell && shown( c ) && c.querySelector( 'input, select, textarea' ) && Math.abs( c.getBoundingClientRect().top - top ) < 2 ).length;
		}
		out[ n ] = { key: tplKeyOf( control ), tag: control.tagName.toLowerCase(), inside, marks: found, ...( undefined === mates ? {} : { mates } ), ...( padded.length ? { padded } : {} ), ...( w.tick ? { tick: true, box: box && tplKeyOf( box ) } : {} ) };
	} );
	// `Root>Apply@9#0/81#0` is the fact record's `Apply/81`.
	const factKey = ( key ) => `${ key.split( '/' )[ 0 ].split( '>' ).pop().split( /[@#]/ )[ 0 ] }/${ key.split( '/' ).pop().replace( /#\d+$/, '' ) }`;
	const drawn = ( templates ) => templates.length && [ ...document.querySelectorAll( '[data-dc-tpl]' ) ].find( ( el ) => stamped( el ) && shown( el ) && templates.includes( factKey( tplKeyOf( el ) ) ) );
	const button = drawn( back );
	button && ( out.back = { key: tplKeyOf( button ), marks: [] } );
	if ( names ) {
		const paint = ( el ) => window.getComputedStyle( el );
		const all = [ ...document.querySelectorAll( 'body *' ) ].filter( shown );
		// The element holding exactly these words deepest inside a progress step.
		const named = ( step, name ) => [ step, ...step.querySelectorAll( '*' ) ].filter( ( el ) => words( el ) === name ).pop();
		const stepOf = ( name ) => all.find( ( el ) => el.matches( 'button, li, a, [role="button"], [role="tab"]' ) && words( el ).endsWith( name ) && words( el ).length <= name.length + 3 );
		const [ passed, current ] = names.map( stepOf );
		const bubble = passed && [ ...passed.querySelectorAll( '*' ) ].find( ( el ) => /^[✓✔]$/.test( words( el ) ) || ( ! words( el ) && el.querySelector( ':scope > svg' ) ) );
		const [ done, on ] = [ passed && named( passed, names[ 0 ] ), current && named( current, names[ 1 ] ) ];
		bubble && done && on && ( out.pills = { background: paint( bubble ).backgroundColor, colour: paint( bubble ).color, completed: paint( done ).color, active: paint( on ).color } );
		// The ring round the current step's number: the outermost element inside it holding only that number.
		const number = current && [ ...current.querySelectorAll( '*' ) ].find( ( el ) => /^\d+$/.test( words( el ) ) );
		number && ( out.ring = paint( number ).borderTopWidth );
		const counts = all.filter( ( el ) => /\b\d+ of \d+\b/.test( words( el ) ) && words( el ).length < 80 );
		// The counter is the shortest element saying "N of M"; one that ends with the current step's name is preferred.
		counts.sort( ( a, b ) => words( a ).length - words( b ).length );
		const count = counts.find( ( el ) => words( el ).toLowerCase().endsWith( names[ 1 ].toLowerCase() ) ) ?? counts[ 0 ];
		count && ( out.count = words( count ) );
	}
	const onward = drawn( next );
	onward && ( out.onward = { key: tplKeyOf( onward ), marks: [] } );
	if ( button && onward ) {
		const [ a, b ] = [ button, onward ].map( ( el ) => el.getBoundingClientRect() );
		out.navRow = { sideBySide: Math.abs( a.top + a.height / 2 - b.top - b.height / 2 ) < a.height / 2, nextFills: Number( window.getComputedStyle( onward ).flexGrow ) > 0 };
	}
	return out;
}

// How a field or sub-heading that waits on another field is shown by the draft's own control, from the condition the draft's
// form schema sets on it (lib/fill-form-schema.mjs::conditionsFromSource): { tick } unticks the tick box with those words (the
// condition asks for an empty value), { label, value } chooses `value` in the field so labelled (for a `contains` condition
// the first listed option holding its words). The one asking is a field, by the `name` the form saves it under, or a
// sub-heading, by its `words`. null when no single condition names it or no one press meets it.
export function conditionPress( { words, name }, schema, conditions = {} ) {
	const fields = schema?.steps?.flatMap( ( s ) => s.fields ) || [];
	const held = fields.filter( ( f ) => conditions[ f.name ] && ( name ? f.name === name : 'heading' === f.type && squash( f.label ) === words ) );
	const c = 1 === held.length ? conditions[ held[ 0 ].name ] : null;
	const field = c && fields.find( ( f ) => f.name === c.field );
	if ( ! field ) {
		return null;
	}
	if ( 'is_empty' === c.op ) {
		return 'check' === field.type ? { tick: squash( field.text ?? field.label ) } : null;
	}
	const value = 'contains' === c.op ? ( field.options || [] ).map( String ).find( ( o ) => o.includes( c.value ) ) : 'equals' === c.op && c.value;
	return field.label && squash( value ) ? { label: squash( field.label ), value: squash( value ) } : null;
}

// In-page: makes each press (see conditionPress) on the draft's controls, never on a submit button; `{ tick, on: true }` ticks
// a box that rests unticked. Returns the draft's storage as it was before.
export function pressControls( presses ) {
	const stored = () => {
		try {
			return Object.entries( { ...window.localStorage } );
		} catch {
			return null;
		}
	};
	const before = stored();
	const words = ( el ) => ( el.textContent || '' ).replace( /\s+/g, ' ' ).trim();
	const isOn = ( el ) => true === el.checked || 'true' === el.getAttribute( 'aria-checked' ) || 'true' === el.getAttribute( 'aria-pressed' );
	for ( const { tick, on = false, label, value } of presses ) {
		if ( tick ) {
			for ( const el of document.querySelectorAll( '[role="checkbox"], input[type="checkbox"]' ) ) {
				const row = el.matches( 'input' ) ? el.closest( 'label' ) || el : el;
				isOn( el ) !== on && words( row ) === tick && el.click();
			}
			continue;
		}
		const named = [ ...document.querySelectorAll( 'label' ) ].find( ( l ) => words( l ).startsWith( label ) );
		const control = named && ( named.control || named.nextElementSibling );
		if ( 'SELECT' === control?.tagName ) {
			const option = [ ...control.options ].find( ( o ) => words( o ) === value );
			if ( option ) {
				Object.getOwnPropertyDescriptor( window.HTMLSelectElement.prototype, 'value' ).set.call( control, option.value );
				control.dispatchEvent( new window.Event( 'change', { bubbles: true } ) );
			}
			continue;
		}
		const choice = [ ...( control?.querySelectorAll( 'button:not([type="submit"]), [role="radio"], label' ) ?? [] ) ].find( ( el ) => words( el ) === value );
		choice && ! isOn( choice ) && choice.click();
	}
	return before;
}

// In-page: what the draft's review writes after each of these questions (`asks`, the questions' own words), none answered.
export function reviewValues( asks ) {
	const squash = ( n ) => ( n.textContent || '' ).replace( /\s+/g, ' ' ).trim();
	const out = [];
	for ( const el of document.querySelectorAll( 'body *' ) ) {
		if ( el.children.length || ! el.getClientRects().length || ! asks.includes( squash( el ) ) ) {
			continue;
		}
		// The draft runtime wraps a bound value in an element of its own: the answer is beside the element round the words.
		let asked = el;
		while ( ! asked.nextElementSibling && asked.parentElement && squash( asked.parentElement ) === squash( el ) ) {
			asked = asked.parentElement;
		}
		const next = asked.nextElementSibling;
		next && ! next.matches( 'input, select, textarea, button' ) && ! next.querySelector( 'input, select, textarea, button' ) && out.push( squash( next ) );
	}
	return out;
}

// The word the draft's review shows for an unanswered question: the one word every unanswered question it lists has; null when
// it lists none or they differ.
export const unansweredWord = ( values ) => ( values?.length && values[ 0 ] && values.every( ( v ) => v === values[ 0 ] ) ? values[ 0 ] : null );

// In-page: the fill and border colour of each of these tick rows that is drawn ticked, by the row's words.
export function tickedRowPaint( words ) {
	const out = {};
	for ( const el of document.querySelectorAll( '[role="checkbox"], input[type="checkbox"]' ) ) {
		const row = el.matches( 'input' ) ? el.closest( 'label' ) || el : el;
		const said = ( row.textContent || '' ).replace( /\s+/g, ' ' ).trim();
		if ( words.includes( said ) && ( true === el.checked || 'true' === el.getAttribute( 'aria-checked' ) ) ) {
			const style = window.getComputedStyle( row );
			out[ said ] = { 'background-color': style.backgroundColor, 'border-top-color': style.borderTopColor };
		}
	}
	return out;
}

// Ticks the rows that rest unticked and reads how each is then drawn. The caller restores the draft's state.
export async function readPressedTicks( page, words ) {
	if ( ! words.length ) {
		return {};
	}
	const before = await page.evaluate( pressControls, words.map( ( tick ) => ( { tick, on: true } ) ) );
	await settleAnimations( page, { floor: 300, cap: 3000 } );
	const paint = await page.evaluate( tickedRowPaint, words );
	await page.evaluate( restoreStorage, before );
	return paint;
}

const restoreStorage = ( entries ) => {
	if ( entries ) {
		window.localStorage.clear();
		entries.forEach( ( [ k, v ] ) => window.localStorage.setItem( k, v ) );
	}
};

// Makes the presses, reads the step again, and puts the draft's storage back: { again, keys }, `keys` the state keys that
// show what is read (null when nothing changed, and `again` is then empty).
async function readPressed( page, { component, presses, args } ) {
	const before = await page.evaluate( pressControls, presses );
	await settleAnimations( page, { floor: 300, cap: 3000 } );
	const [ keys ] = await draftStateChanges( page, { component, slot: SLOT } );
	const again = keys ? await page.evaluate( stepControls, args ) : {};
	await page.evaluate( restoreStorage, before );
	return { again, keys };
}

// The ticked tick boxes of a step, pressed once and read again, then what is not shown and one press meets: each press is made
// and read on its own, so two conditions on one field never undo each other: { [ n ]: hit with the `keys` that show it }.
async function readUnshown( page, { component, ticked = [], found, args } ) {
	const wanted = args[ 1 ];
	const out = {};
	const take = async ( indexes, presses ) => {
		if ( indexes.length ) {
			const { again, keys } = await readPressed( page, { component, presses, args } );
			indexes.filter( ( n ) => again[ n ] ).forEach( ( n ) => ( out[ n ] = { ...again[ n ], keys } ) );
		}
	};
	await take( ticked, ticked.map( ( n ) => ( { tick: wanted[ n ].tick } ) ) );
	const waiting = new Map();
	wanted.forEach( ( w, n ) => {
		if ( w.press && ! found[ n ] ) {
			const press = JSON.stringify( w.press );
			waiting.set( press, [ ...( waiting.get( press ) || [] ), n ] );
		}
	} );
	for ( const [ press, indexes ] of waiting ) {
		await take( indexes, [ JSON.parse( press ) ] );
	}
	return out;
}

// Which controls that share their row stand alone just under each of the draft's own width thresholds (ascending), with the
// draft as it is set: `stacksBelow` on a hit is the width under which the draft gives the control a row of its own, 0 where it
// keeps its row at every one. A control not found at a narrow width (one shown by a press) says nothing.
async function readNarrow( page, found, args, thresholds ) {
	let open = Object.keys( found ).filter( ( n ) => found[ n ]?.mates > 0 );
	if ( ! open.length || ! thresholds.length ) {
		return;
	}
	const size = page.viewportSize();
	try {
		for ( const at of thresholds ) {
			await page.setViewportSize( { width: at - 1, height: size.height } );
			await settleAnimations( page, { floor: 300, cap: 3000 } );
			const narrow = await page.evaluate( stepControls, args );
			open = open.filter( ( n ) => narrow[ n ] );
			open.forEach( ( n ) => ( found[ n ].stacksBelow = narrow[ n ].mates ? ( found[ n ].stacksBelow ?? 0 ) : at ) );
			open = open.filter( ( n ) => ! narrow[ n ].mates );
		}
	} finally {
		await page.setViewportSize( size );
		await settleAnimations( page, { floor: 60, cap: 3000 } );
	}
}

// The border and fill colours of the part named `name` while the pointer is on it; the pointer is put away after.
async function hoveredBox( page, name ) {
	const at = page.locator( `[data-sgs-part="${ name }"]` ).first();
	await at.evaluate( ( el ) => el.scrollIntoView( { block: 'center' } ) );
	await at.hover( { force: true } );
	await settleAnimations( page, { floor: 300, cap: 3000 } );
	const read = await at.evaluate( ( el ) => {
		const s = window.getComputedStyle( el );
		return { 'border-top-color': s.borderTopColor, 'background-color': s.backgroundColor, color: s.color };
	} );
	await page.mouse.move( 0, 0 );
	return read;
}

// Each of these steps' parts at each width, the draft's state and size put back: { upload: { 1440: {...} }, review: {...} }.
async function readFormParts( page, component, partSteps ) {
	const out = {};
	const size = page.viewportSize();
	for ( const step of partSteps ) {
		await snapshotDraftState( page, SLOT );
		try {
			const set = step.keys ? await setDraftState( page, { component, keys: step.keys } ).catch( () => 0 ) : 1;
			if ( ! set ) {
				continue;
			}
			out[ step.group ] = {};
			for ( const width of PART_WIDTHS ) {
				await page.setViewportSize( { width, height: size.height } );
				await settleAnimations( page, { floor: 300, cap: 3000 } );
				const found = await page.evaluate( formPartStyles, [ PAINT_SRC, step.want, { line: String( declaredLine ), styles: String( lineStylesInPage ) } ] );
				out[ step.group ][ width ] = { ...found[ step.group ], bare: found.bare };
				for ( const name of width === PART_WIDTHS[ 0 ] ? HOVERED_PARTS[ step.group ] : [] ) {
					const part = out[ step.group ][ width ][ name ];
					if ( part ) {
						part.hover = await hoveredBox( page, `${ step.group }-${ name }` );
					}
				}
			}
		} finally {
			await page.setViewportSize( size );
			await restoreDraftState( page, SLOT );
			await settleAnimations( page, { floor: 60, cap: 3000 } );
		}
	}
	return out;
}

// A donor's target given to another field: the same slot and read flags, at `finder`, read in `reveal`.
const lookTarget = ( rec, t, finder, reveal ) => {
	const { reveal: _r, ...rest } = t;
	return { ...rest, id: `${ rec.index }:${ t.slot }`, index: rec.index, finder, lookOnly: true, ...( reveal ? { reveal } : {} ) };
};

// The targets of a field whose control was found in a step: its control, the input part where the control is one, and the parts
// a rendered field drawn by the same template reads (`donor`), at the same templates inside this control.
export function controlTargets( rec, hit, donor, reveal ) {
	const finder = { tpl: hit.key };
	const base = { index: rec.index, scoped: false, state: null };
	if ( hit.tick ) {
		const part = ( slot, key ) => lookTarget( rec, { ...base, slot, scoped: true }, { tpl: key }, reveal );
		return [ part( OPTION_ROW_SLOT, hit.key ), ...( hit.box ? [ part( OPTION_BOX_SLOT, hit.box ) ] : [] ) ];
	}
	// `ownControl`: the element is this field's own control, not one whose look it borrows.
	const made = [ { ...lookTarget( rec, { ...base, slot: '' }, finder, reveal ), ownControl: true } ];
	INPUT_TAGS.includes( hit.tag ) && made.push( lookTarget( rec, { ...base, slot: INPUT_SLOT, scoped: true }, finder, reveal ) );
	const own = donor && rootTarget( donor )?.finder?.tpl;
	for ( const t of donor?.targets || [] ) {
		if ( ! t.finder?.tpl || made.some( ( m ) => LOOSE( m.slot ) === LOOSE( t.slot ) ) ) {
			continue;
		}
		const key = t.finder.tpl === own ? hit.key : hit.inside[ templateOf( t.finder.tpl ) ];
		key && made.push( lookTarget( rec, t, { tpl: key }, reveal ) );
	}
	return made;
}

// The origin row (lib/fill-skeleton.mjs::originMap's shape) of a block the step reading paired: its element, the parts read
// inside it and the state that shows them. A tick field's element is the option row the draft draws for it. The row names the
// draft's top component `Root`, as a skeleton pairing does, whatever address the step reading opened the draft at.
const stepRow = ( tpl, targets, reveal ) => {
	const slots = Object.fromEntries( targets.filter( ( t ) => t.slot && t.finder?.tpl ).map( ( t ) => [ t.slot, rootNamed( t.finder.tpl ) ] ) );
	return { tpl: rootNamed( tpl ), ...( Object.keys( slots ).length ? { slots } : {} ), ...( reveal ? { reveal } : {} ) };
};

// Writes those rows into the surface's origin map, so Apply pairs each block and compares it on the step that shows it. refs: the
// cr-ref of each node, by index. A block the map already pairs keeps its row.
export function withSteps( origin, nodes, refs ) {
	for ( const n of nodes ) {
		const ref = refs[ n.index ];
		if ( n.stepRow && ref && ! origin[ ref ]?.tpl ) {
			const decided = Object.keys( n.node.decided ?? {} ).length ? { decided: structuredClone( n.node.decided ) } : {};
			origin[ ref ] = { ...origin[ ref ], fingerprint: null, ...decided, ...n.stepRow };
		}
	}
}

// Gives the found controls to their field nodes, then every field still without an element the targets of the first read field
// of its own block. fields: every field record of the form; hits: Map record -> { hit, reveal }.
export function addStepTargets( fields, hits ) {
	const donors = fields.filter( ( r ) => rootTarget( r )?.finder?.tpl );
	const given = [];
	for ( const [ rec, { hit, reveal } ] of hits ) {
		const donor = donors.find( ( d ) => templateOf( rootTarget( d ).finder.tpl ) === templateOf( hit.key ) );
		const made = controlTargets( rec, hit, donor, reveal );
		rec.targets.push( ...made );
		rec.stepRow = stepRow( hit.key, made, reveal );
		given.push( rec );
	}
	const read = [ ...donors, ...given ];
	for ( const rec of fields.filter( ( r ) => ! r.targets.length ) ) {
		const like = read.find( ( d ) => d.name === rec.name );
		like && rec.targets.push( ...like.targets.filter( ( t ) => t.finder?.tpl ).map( ( t ) => lookTarget( rec, t, t.finder, t.reveal ) ) );
	}
}

// Gives the form node each mark (the optional tag, the required star) that only a later step draws, at the part its anchor
// setting is calibrated at.
export function addStepMarks( form, seen, cal, rules = markRules() ) {
	for ( const mark of rules.marks || [] ) {
		const slot = cal?.settings?.[ mark.anchor ]?.slot;
		const hit = seen.find( ( s ) => s.name === mark.name );
		if ( slot && hit ) {
			// The target that looks the mark up by its words reads the step the draft opens on, which does not draw this one.
			for ( let i = form.targets.length - 1; i >= 0; i-- ) {
				LOOSE( form.targets[ i ].slot ) === LOOSE( slot ) && form.targets.splice( i, 1 );
			}
			form.targets.push( { id: `${ form.index }:${ slot }`, index: form.index, slot, finder: { tpl: hit.key }, scoped: true, state: null, derived: 'marker', drop: longhandsOf( 'margin' ), lookOnly: true, reveal: hit.reveal } );
		}
	}
}

// The whole step for Fill. Returns { notes }.
export async function discoverFormSteps( { nodes, calFor, records, breakpoints = [], facts = null, rootComponent = null, folder = null, opener = null, read, cache = null, log = () => {} } ) {
	const notes = [];
	// The widths the draft's own layout changes at, each as the first width above its narrower range.
	const narrowAt = [ ...new Set( breakpoints.flatMap( ( b ) => b.thresholds || [] ).map( ( t ) => ( /^(<=|>)$/.test( t.operator ) ? t.value + 1 : t.value ) ).filter( ( w ) => w > 320 && w <= 1440 ) ) ].sort( ( a, b ) => a - b );
	for ( const { form, steps, heads, review } of opener ? [] : steppedForms( nodes ) ) {
		const name = componentOfKey( form.node.draftRef.tpl );
		const keys = stepKeys( records, name );
		const fields = steps.flat();
		const later = steps.map( ( list, i ) => ( { i, list: i && keys[ i ] ? [ ...list, ...heads[ i ] ].filter( ( r ) => ! r.targets.length ) : [] } ) ).filter( ( s ) => s.list.length );
		const settings = calFor( form.name, form )?.settings;
		const backSlot = settings?.[ BACK_ANCHOR ]?.slot;
		const submitSlot = settings?.[ SUBMIT_ANCHOR ]?.slot;
		const nav = keys[ 1 ] ? navButtons( { facts, component: name } ) : { back: [], next: [] };
		const templates = ( list ) => list.map( ( e ) => ( name === rootComponent ? e.template.key.replace( /^[^/]+/, ROOT_HOST ) : e.template.key ) );
		const back = backSlot && ! form.targets.some( ( t ) => t.slot === backSlot ) ? templates( nav.back ) : [];
		// How Back and Next sit on a phone, read on the second step.
		const row = nav.back.length && nav.next.length ? [ templates( nav.back ), templates( nav.next ) ] : null;
		const names = form.children?.map( ( i ) => nodes[ i ] ).filter( ( r ) => 'sgs/form-step' === r.name ).slice( 0, 2 ).map( ( r ) => squash( r.node.attributes?.label ) ) ?? [];
		const named = 2 === names.length && names.every( Boolean ) && keys[ 1 ] ? names : null;
		// The last step, when the draft's states match the form's steps one for one and it draws a Next button to press.
		const final = keys.length === steps.length && submitSlot && ! form.targets.some( ( t ) => t.slot === submitSlot ) ? keys[ steps.length - 1 ] : null;
		const next = final ? templates( nav.next ) : [];
		// The opening step's sub-headings not on screen that one press shows.
		const conditional = heads[ 0 ].filter( ( r ) => ! r.targets.length && r.node.attributes?.content );
		// The review step, asked what it writes for a question nobody answered (a tick box answers yes or no, a preset one its value).
		const asks = fields.filter( ( r ) => ! /checkbox|consent|hidden/.test( r.name ) && ! r.node.attributes?.defaultValue ).map( ( r ) => squash( r.node.attributes?.label ) ).filter( Boolean );
		const reviewKeys = review >= 0 && asks.length ? keys[ review ] || null : null;
		// The parts no field node stands for: a file field's drop area and the review step (lib/fill-form-parts.mjs).
		const partSteps = steps.flatMap( ( list, i ) => list.filter( ( r ) => 'sgs/form-field-file' === r.name ).slice( 0, 1 ).map( ( r ) => ( { group: 'upload', keys: i ? keys[ i ] : null, want: { upload: fieldWords( r.node ).label }, shown: ! i || !! keys[ i ] } ) ) ).slice( 0, 1 );
		reviewKeys && partSteps.push( { group: 'review', keys: reviewKeys, want: { review: asks }, shown: true } );
		const helpOf = ( list ) => list.map( ( r ) => squash( r.node.attributes?.helpText ) ).filter( Boolean );
		const hinted = steps.findIndex( ( list ) => helpOf( list ).length );
		hinted >= 0 && partSteps.push( { group: 'hint', keys: hinted ? keys[ hinted ] : null, want: { hint: helpOf( steps[ hinted ] ) }, shown: ! hinted || !! keys[ hinted ] } );
		if ( ! later.length && ! steps[ 0 ].some( ( r ) => ! r.targets.length ) && ! back.length && ! row && ! next.length && ! conditional.length && ! reviewKeys && ! partSteps.length && ! ( narrowAt.length && fields.length > 1 ) ) {
			continue;
		}
		const component = name === rootComponent ? ROOT_HOST : name;
		const marks = markRules().marks || [];
		const schema = facts ? formSchemaOf( facts, name ) : null;
		const conditions = schema ? conditionsFromSource( formSources( folder, facts, schema.component )[ schema.component ], schema ) : {};
		const headOf = ( words ) => ( { head: words, press: conditionPress( { words }, schema, conditions ) } );
		// A field no element stands for is pressed into view where it waits on another's value.
		const pressOf = ( r ) => ( r.targets.length ? null : conditionPress( { name: r.node.attributes?.fieldName }, schema, conditions ) );
		const wantedOf = ( list ) => list.map( ( r ) => ( isField( r.name ) ? { ...fieldWords( r.node ), press: pressOf( r ) } : headOf( squash( r.node.attributes?.content ) ) ) );
		// The first step is asked which marks it draws (a mark it draws is read there by the ordinary read) and for its
		// fields and sub-headings that wait on a field.
		const opening = conditional.filter( ( r ) => headOf( squash( r.node.attributes.content ) ).press );
		const asked = [ { keys: null, wanted: wantedOf( [ ...steps[ 0 ], ...opening ] ) }, ...later.map( ( s ) => ( { keys: keys[ s.i ], wanted: wantedOf( s.list ) } ) ) ];
		// The Back button is read on a later step already asked, else on the second step.
		back.length && ! later.length && asked.push( { keys: keys[ 1 ], wanted: [] } );
		next.length && ! asked.some( ( a ) => a.keys === final ) && asked.push( { keys: final, wanted: [] } );
		const readSteps = async ( page ) => {
			const out = [];
			for ( const step of asked ) {
				await snapshotDraftState( page, SLOT );
				try {
					// No keys: the step the draft opens on, read as it stands.
					const set = step.keys ? await setDraftState( page, { component, keys: step.keys } ).catch( () => 0 ) : 1;
					set && step.keys && await settleAnimations( page, { floor: 300, cap: 3000 } );
					const args = [ PAINT_SRC, step.wanted, marks, back, next, step.keys === keys[ 1 ] ? named : null ];
					const found = set ? await page.evaluate( stepControls, args ) : null;
					// Both looks of each tick row: the ticked paint beside the hit that reads the row unticked.
					const words = step.wanted.map( ( w ) => w.tick ).filter( Boolean );
					const shown = found && words.length ? await page.evaluate( tickedRowPaint, words ) : {};
					found && Object.assign( found, await readUnshown( page, { component, ticked: step.keys ? found.ticked : [], found, args } ) );
					found && await readNarrow( page, found, args, narrowAt );
					delete found?.ticked;
					if ( found && words.length ) {
						Object.assign( shown, await readPressedTicks( page, words.filter( ( w ) => ! shown[ w ] ) ) );
						found.on = Object.fromEntries( step.wanted.map( ( w, n ) => [ n, shown[ w.tick ] ] ).filter( ( [ , paint ] ) => paint ) );
					}
					out.push( found );
				} finally {
					await restoreDraftState( page, SLOT );
					await settleAnimations( page, { floor: 60, cap: 3000 } );
				}
			}
			if ( row ) {
				await snapshotDraftState( page, SLOT );
				const size = page.viewportSize();
				try {
					await page.setViewportSize( { width: 375, height: size.height } );
					const set = await setDraftState( page, { component, keys: keys[ 1 ] } ).catch( () => 0 );
					set && await settleAnimations( page, { floor: 300, cap: 3000 } );
					out.push( set ? await page.evaluate( stepControls, [ PAINT_SRC, [], [], ...row, named ] ) : null );
				} finally {
					await page.setViewportSize( size );
					await restoreDraftState( page, SLOT );
					await settleAnimations( page, { floor: 60, cap: 3000 } );
				}
			}
			if ( reviewKeys ) {
				await snapshotDraftState( page, SLOT );
				try {
					const set = await setDraftState( page, { component, keys: reviewKeys } ).catch( () => 0 );
					set && await settleAnimations( page, { floor: 300, cap: 3000 } );
					out.push( set ? await page.evaluate( reviewValues, asks ) : null );
				} finally {
					await restoreDraftState( page, SLOT );
					await settleAnimations( page, { floor: 60, cap: 3000 } );
				}
			}
			return out;
		};
		const { withDraftPage } = await import( './fill-read.mjs' );
		if ( partSteps.length ) {
			const readParts = ( page ) => readFormParts( page, component, partSteps.filter( ( p ) => p.shown ) );
			const lookIt = () => withDraftPage( read, readParts );
			form.parts = cache ? await cache.run( 'form parts', { inputs: { ...pageInputs( read ), component, partSteps, parts: 6 }, read: lookIt } ) : await lookIt();
			const bare = Object.values( form.parts ).flatMap( ( widths ) => Object.values( widths ).flatMap( ( w ) => w.bare ?? [] ) );
			if ( bare.length ) {
				throw new Error( `form parts of ${ name }: no draft element for the ${ [ ...new Set( bare ) ].join( ', ' ) }` );
			}
		}
		const readIt = () => withDraftPage( read, readSteps );
		const seen = cache ? await cache.run( 'form steps', { inputs: { ...pageInputs( read ), component, asked, marks, back, row, next, ticks: 'both', heads: 7, narrowAt, upload: 1, counter: 1, ring: 1, named, asks, answers: 2, reviewKeys }, read: readIt } ) : await readIt();
		form.unanswered = reviewKeys ? unansweredWord( seen.pop() ) : null;
		const hits = new Map();
		const seenMarks = [];
		const [ first, ...rest ] = row ? seen.slice( 0, -1 ) : seen;
		const narrow = row ? seen[ seen.length - 1 ] : null;
		narrow?.navRow && ( form.navRow = narrow.navRow );
		const second = rest[ later.findIndex( ( s ) => 1 === s.i ) ];
		second?.pills && ( form.pills = second.pills );
		second?.ring && ( form.ring = second.ring );
		narrow?.count && second?.count && ( form.counter = { wide: second.count, narrow: narrow.count, name: named?.[ 1 ] } );
		// The marks the opening step draws as it stands, never after a press.
		const drawnFirst = new Set( Object.values( first || {} ).filter( ( h ) => ! h.keys ).flatMap( ( h ) => h.marks?.map( ( m ) => m.name ) ?? [] ) );
		// A sub-heading found only after its press is read in the state the press made.
		const headTarget = ( rec, hit, reveal ) => {
			const shown = hit.keys ? { component, keys: hit.keys } : reveal;
			const from = rec.targets.length;
			rec.targets.push( { id: `${ rec.index }:`, index: rec.index, slot: '', finder: { tpl: hit.key }, scoped: false, state: null, lookOnly: true, reveal: shown } );
			( hit.padded ?? [] ).forEach( ( key, i ) => rec.targets.push( { id: `${ rec.index }:inner-${ i }`, index: rec.index, slot: `inner-${ i }`, finder: { tpl: key }, scoped: true, state: null, lookOnly: true, innerPadding: true, reveal: shown } ) );
			rec.stepRow = stepRow( hit.key, rec.targets.slice( from ), shown );
		};
		opening.forEach( ( rec, f ) => {
			const hit = first?.[ steps[ 0 ].length + f ];
			hit?.keys && headTarget( rec, hit, null );
		} );
		// A field found is given its control, read with the state its step (or its press) shows.
		const fieldFound = ( rec, hit, reveal ) => {
			const shown = hit.keys ? { component, keys: hit.keys } : reveal;
			hits.set( rec, { hit, reveal: shown } );
			seenMarks.push( ...hit.marks.map( ( m ) => ( { ...m, reveal: shown } ) ) );
		};
		steps[ 0 ].forEach( ( rec, f ) => {
			first?.on?.[ f ] && ( rec.tickedRow = first.on[ f ] );
			const hit = first?.[ f ];
			undefined !== hit?.stacksBelow && ( rec.stacksBelow = hit.stacksBelow );
			hit?.keys && ! rec.targets.length && fieldFound( rec, hit, null );
		} );
		later.forEach( ( s, n ) => {
			const reveal = { component, keys: asked[ n + 1 ].keys };
			if ( ! rest[ n ] ) {
				notes.push( `form steps: step ${ s.i + 1 } of ${ name } cannot be shown (${ JSON.stringify( reveal.keys ) } refused), so its fields are not read there` );
				return;
			}
			s.list.forEach( ( rec, f ) => {
				rest[ n ].on?.[ f ] && ( rec.tickedRow = rest[ n ].on[ f ] );
				const hit = rest[ n ][ f ];
				undefined !== hit?.stacksBelow && ( rec.stacksBelow = hit.stacksBelow );
				if ( hit?.upload ) {
					rec.upload = hit.upload;
				} else if ( hit && ! isField( rec.name ) ) {
					headTarget( rec, hit, reveal );
				} else if ( hit ) {
					fieldFound( rec, hit, reveal );
				}
			} );
		} );
		// A Back button the opening step draws is the ordinary read's.
		const shownAt = first?.back ? -1 : rest.findIndex( ( r ) => r?.back );
		shownAt >= 0 && form.targets.push( { id: `${ form.index }:${ backSlot }`, index: form.index, slot: backSlot, finder: { tpl: rest[ shownAt ].back.key }, scoped: true, state: null, lookOnly: true, reveal: { component, keys: asked[ shownAt + 1 ].keys } } );
		const submit = next.length ? seen[ asked.findIndex( ( a ) => a.keys === final ) ]?.onward : null;
		submit && form.targets.push( { id: `${ form.index }:${ submitSlot }`, index: form.index, slot: submitSlot, finder: { tpl: submit.key }, scoped: true, state: null, drop: longhandsOf( 'flex' ), lookOnly: true, reveal: { component, keys: final } } );
		addStepTargets( fields, hits );
		addStepMarks( form, seenMarks.filter( ( m ) => ! drawnFirst.has( m.name ) ), calFor( form.name, form ) );
		notes.push( `form steps: ${ hits.size } field control(s) of ${ name } read with their step or press; ${ fields.filter( ( r ) => r.targets.some( ( t ) => t.lookOnly ) ).length } field(s) take their look from a draft element` );
		log( notes[ notes.length - 1 ] );
	}
	// A tick row no step above read (a form with one step) has its ticked look read on the page as it opens.
	const rows = opener ? [] : nodes.filter( ( r ) => 'sgs/form-field-checkbox' === r.name && ! r.tickedRow && r.targets?.length );
	const words = rows.map( ( r ) => fieldWords( r.node ).tick ).filter( Boolean );
	if ( words.length ) {
		const readRows = async ( page ) => {
			await snapshotDraftState( page, SLOT );
			try {
				const shown = await page.evaluate( tickedRowPaint, words );
				return Object.assign( shown, await readPressedTicks( page, words.filter( ( w ) => ! shown[ w ] ) ) );
			} finally {
				await restoreDraftState( page, SLOT );
				await settleAnimations( page, { floor: 60, cap: 3000 } );
			}
		};
		const { withDraftPage } = await import( './fill-read.mjs' );
		const readIt = () => withDraftPage( read, readRows );
		const paint = cache ? await cache.run( 'tick rows', { inputs: { ...pageInputs( read ), words }, read: readIt } ) : await readIt();
		rows.forEach( ( r ) => {
			const on = paint?.[ fieldWords( r.node ).tick ];
			on && ( r.tickedRow = on );
		} );
	}
	// A form with no steps has its fields' rows read on the page as it opens.
	const inSteps = new Set( steppedForms( nodes ).map( ( f ) => f.form ) );
	const under = ( rec ) => rec.children.flatMap( ( i ) => [ nodes[ i ], ...under( nodes[ i ] ) ] );
	const flatForms = opener || ! narrowAt.length ? [] : nodes.filter( ( r ) => 'sgs/form' === r.name && ! inSteps.has( r ) ).map( ( f ) => under( f ).filter( ( r ) => isField( r.name ) ) ).filter( ( list ) => list.length > 1 );
	for ( const list of flatForms ) {
		const args = [ PAINT_SRC, list.map( ( r ) => fieldWords( r.node ) ), [] ];
		const readRows = async ( page ) => {
			const found = await page.evaluate( stepControls, args );
			await readNarrow( page, found, args, narrowAt );
			return found;
		};
		const { withDraftPage } = await import( './fill-read.mjs' );
		const readIt = () => withDraftPage( read, readRows );
		const found = cache ? await cache.run( 'form rows', { inputs: { ...pageInputs( read ), args: args[ 1 ], narrowAt }, read: readIt } ) : await readIt();
		list.forEach( ( r, n ) => undefined !== found?.[ n ]?.stacksBelow && ( r.stacksBelow = found[ n ].stacksBelow ) );
	}
	return { notes };
}
