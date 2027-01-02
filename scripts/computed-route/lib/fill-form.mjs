// The form writer (Spec 48 FR-48-57, FR-48-48; the route half of Spec 04 FR-4-3 to FR-4-11). A draft form control that the
// skeleton proposed as an `sgs/form-field-*` block (skeleton-decisions.json `formControl`, `optionSetForm`) gets the field's own
// settings from the draft: what the control renders (lib/fill-read.mjs, `snap.form`) and what the draft's logic says about it
// (lib/fill-form-schema.mjs). Every attribute written is one the block holds, by framework-DB query (FP-1); a draft fact whose
// block has no setting for it is a named UNMAPPED row, never dropped and never an inline attribute.
//   placeholder, autocomplete, inputmode, rows, min, max, step, a text or textarea `maxLength` (the attribute, else the draft's
//   "n / max" counter) with `showCounter`, the select's `options` (its prompt option, lib/fill-form-prompt.mjs::promptOf, is the `placeholder`),
//   `defaultValue` (a select's only when it is one of its options), `defaultChecked` (an input's `checked`, or a
//   `role="checkbox"` button's `aria-checked`), the file field's `allowedTypes` from `accept` and its `zoneStyle` native when the draft shows the
//   browser's own file control, `optionalTag` from an "Optional" tag the draft prints in the label, `tiles` (label, value and the
//   description line) and `multiSelect` from a group of choice chips, `floatingLabel` and its position from where the label
//   sits, `msgInvalid` from the schema's validation copy, `msgRequired` and `msgTooLong` from the copy the draft's own validation
//   shows for an empty or too-long field (lib/fill-form-schema.mjs::requiredCopyOf; a field the draft gives no copy writes nothing), `valueFromParam` where a link of the draft carries the control's name
//   as a query parameter, and `conditionalField` / `conditionalOperator` / `conditionalValue` from the draft's `show` test.
// A field node the skeleton built from the schema (a step the page never rendered, lib/skeleton-form-steps.mjs) has no draft
// control; its `fieldName` names the schema field, and the same settings come from that field (schemaControl).
// A form, its steps and its review step get theirs on the nodes the skeleton names as those blocks: `savedProgress`, each
// step's `label` and the review's `intro` and Edit label, from the schema of the surface's own component, and a multi-step
// form's `nextLabel`, `submitLabel` and `prevLabel` from the words of the draft's Next and Back buttons the skeleton absorbed
// into it (lib/fill-form-buttons.mjs), and the draft's submit button (absorbed the same way, lib/skeleton-form-steps.mjs) gives the form's
// `submitLabel`, `sendingLabel`, button icon (`navIcon`, its size, stroke width and gap) and, for a button that is a direct child of the form, `submitAlign` (from where its box sits in its draft parent: lib/form-submit-align.mjs); its look reaches the form's submit settings through
// the part pairing at the submit-button slot. No `sgs/button` with `isSubmit` is written for a form's submit. A linked reference block (a page's `sgs/form` with `formIsLinked`) renders the
// saved post's blocks and ignores its own settings, so nothing on it or inside it is written.
import { widestRead, widestFirst } from './fill-report.mjs';
import { consentRowWrites, optionCardWrites } from './fill-form-inset.mjs';
import { formPartWrites } from './fill-form-parts.mjs';
import { prefillParams } from './skeleton-form-prefill.mjs';
import { promptOf } from './fill-form-prompt.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { setAttr } from './tree.mjs';
import { formSchemaOf, schemaFieldOf, schemaFieldByName, schemaChipsOf, conditionsFromSource, linkParams, savesProgress, requiredCopyOf, copyFor } from './fill-form-schema.mjs';
import { parseTplKey } from './fill-skeleton.mjs';
import { detectReferences, referenceOf } from './references.mjs';
import { walk } from './tree.mjs';
import { stepButtonLabels, stepButtonWrites, stepRules, chromeWrites, submitIconWrites } from './fill-form-buttons.mjs';
import { colourValue } from './apply-probe-items.mjs';
import { successWrites, validationDisplayWrites, requiredFromCopy, requiredMarkWrites, drawsStar, starGapOf, chipPickOf, chipStateOf, labelLookWrites, questionPlacementWrites, questionLine } from './fill-form-behaviour.mjs';
import { sentViewWrites, sentFrameCss, holeValue, madeUpPrefix, SENT_SETTINGS } from './fill-form-sent.mjs';
import { scopedCssPuts } from './scoped-css-puts.mjs';
import { mediaRule } from './fill-width-gate.mjs';
import { templateKeyOf } from './form-scif-fields.mjs';
import { blockSchema } from './resolve.mjs';
import { isFormFieldBlock } from './db.mjs';
import { needsArgument } from './needs-argument.mjs';
import { readDraftText } from '../../parity/lib/text-colour-ruling.mjs';

export const COVERAGE_WRITES = [
	'aria-role:checkbox',
	'html-attr:button.type',
	'html-attr:input.accept',
	'html-attr:input.autocomplete',
	'html-attr:input.placeholder',
	'html-attr:input.required',
	'html-attr:input.value',
	'html-attr:option.value',
	'html-attr:select.name',
	'html-attr:select.required',
	'html-attr:textarea.maxlength',
	'html-attr:textarea.placeholder',
	'html-attr:textarea.required',
	'html-attr:textarea.rows',
	'html:button',
	'html:form',
	'html:input',
	'html:label',
	'html:option',
	'html:select',
	'html:textarea',
	'input-type:checkbox',
	'input-type:email',
	'input-type:file',
	'input-type:tel',
	'input-type:text',
];

// The settings Fill's form pass writes, by block: every field block (`sgs/form-field-*`) takes the draft control's settings
// (formFieldWrites), the form its button words and saved-progress flag, a step its label, the review its intro and edit
// label, and a submit button its flag. lib/content-coverage.mjs asks formSettings which settings a re-clone writes.
export { isFormFieldBlock };
export const FORM_FIELD_SETTINGS = [ 'counterPlacement', 'counterReserve', 'counterFontSize', 'counterColour', 'placeholder', 'autocomplete', 'inputmode', 'rows', 'min', 'max', 'step', 'maxLength', 'showCounter', 'options', 'defaultValue', 'defaultChecked', 'allowedTypes', 'tiles', 'multiSelect', 'floatingLabel', 'floatingLabelPosition', 'msgInvalid', 'msgRequired', 'msgTooLong', 'valueFromParam', 'conditionalField', 'conditionalOperator', 'conditionalValue', 'zoneStyle', 'uploadText', 'hintText', 'zoneLayout', 'zoneIcon', 'optionalTag', 'width' ];
export const FORM_BLOCK_SETTINGS = { 'sgs/form': [ 'savedProgress', 'savedProgressLabel', 'savedProgressSavedLabel', 'progressFill', 'stepCounter', 'stepCounterLabel', 'actionsNote', 'nextLabel', 'submitLabel', 'prevLabel', 'sendingLabel', 'validFieldLook', ...SENT_SETTINGS, 'navIcon', 'navIconSvg', 'navIconSize', 'navIconStrokeWidth', 'navIconGap', 'submitAlign', 'stretchButtonsNarrow', 'nextButtonFill', 'stepCompletedIcon', 'stepNumberCompletedBackground', 'stepNumberCompletedColour', 'stepLabelColourCompleted', 'stepLabelColourActive', 'stepCounterNameSuffix', 'stepCounterNameHidden', 'stepNumberActiveBorderWidth' ], 'sgs/form-step': [ 'label' ], 'sgs/form-review': [ 'heading', 'intro', 'editLabel', 'unansweredText' ] };
export const formSettings = ( block ) => ( isFormFieldBlock( block ) ? FORM_FIELD_SETTINGS : FORM_BLOCK_SETTINGS[ block ] || [] );

// What a field built from the schema takes from its drawn control (`seen`, the control's form read).
export function drawnOnStep( seen ) {
	// Every fact the drawn box gives; null is one it does not give, and a select drawn with no option keeps the schema's.
	return Object.fromEntries( Object.entries( seen || {} ).filter( ( [ key, value ] ) => null !== value && undefined !== value && ! ( 'options' === key && ! value.length ) ) );
}

// The attribute definition of a block by framework-DB query: { default, enum } (enum only for a setting with listed values) or null when the block holds no such attribute.
export function attrDef( db, block, attr ) {
	const row = db.prepare( 'SELECT default_value, enum_values FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( block, attr );
	if ( ! row ) {
		return null;
	}
	let values;
	try {
		values = row.enum_values ? JSON.parse( row.enum_values ) : undefined;
	} catch {
		values = undefined;
	}
	const more = Array.isArray( values ) ? { enum: values } : {};
	try {
		return { default: null == row.default_value ? undefined : JSON.parse( row.default_value ), ...more };
	} catch {
		return { default: row.default_value, ...more };
	}
}

const same = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );
const set = ( v ) => null !== v && undefined !== v && '' !== v;
const num = ( v ) => ( set( v ) && Number.isFinite( Number( v ) ) ? Number( v ) : null );

// The writes, UNMAPPED rows and notes for one field block. block: its slug; attributes: what the node holds; el: the draft
// control's `snap.form`; field: the schema field it is ({ field, step }) or null; param: the link parameter names of the
// draft; condition: { field, op, value } | { reason } | null; copy: { required?, tooLong? } the draft's validation shows for it.
export function formFieldWrites( { db, block, attributes = {}, el, field = null, params = new Set(), condition = null, copy = {}, pick = null, inFormGrid = false, snapshot = null } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	if ( ! el ) {
		return out;
	}
	const gap = ( property, value, reason ) => out.unmapped.push( { property, value: JSON.stringify( value ), slot: '', reason: `${ block } holds no setting for ${ reason }` } );
	const put = ( attr, value, property, why ) => {
		const def = attrDef( db, block, attr );
		if ( ! def ) {
			gap( property, value, why || `the draft's ${ property }` );
			return false;
		}
		// What the node reads as now: the value it holds, else the block's default; a write that changes nothing is skipped.
		if ( ! same( value, undefined === attributes[ attr ] ? def.default : attributes[ attr ] ) ) {
			out.writes.push( { attr, value, merge: 'replace' } );
		}
		return true;
	};
	const optional = ( attr, value ) => {
		if ( attrDef( db, block, attr ) ) {
			put( attr, value );
		}
	};
	const f = field?.field || {};
	const textual = !! attrDef( db, block, 'placeholder' ) || !! attrDef( db, block, 'maxLength' );
	if ( set( el.placeholder ) || set( f.ph ) ) {
		put( 'placeholder', el.placeholder || f.ph, 'placeholder' );
	}
	if ( set( el.autocomplete ) ) {
		put( 'autocomplete', el.autocomplete, 'autocomplete' );
	}
	if ( set( el.inputmode ) ) {
		put( 'inputmode', el.inputmode, 'inputmode' );
	}
	if ( set( el.rows ) && 'textarea' === el.tag ) {
		put( 'rows', num( el.rows ), 'rows' );
	}
	for ( const a of [ 'min', 'max', 'step' ] ) {
		if ( set( el[ a ] ) && 'number' === el.type ) {
			put( a, num( el[ a ] ), a );
		}
	}
	const cap = num( el.maxlength ) ?? num( el.counterMax );
	if ( null !== cap && textual ) {
		put( 'maxLength', cap, 'maxlength' );
		if ( null !== num( el.counterMax ) ) {
			put( 'showCounter', true, 'counter', 'a live character counter' );
		} else if ( attrDef( db, block, 'showCounter' ) ) {
			// A capped field whose draft draws no counter: the block's own counter would be one more line the draft does not have.
			put( 'showCounter', false, 'counter', 'the draft draws no character counter' );
		}
		// Where the draft draws its counter, and its type: the block's own inside placement rests at the box's bottom right, and
		// keeps room under the typed text unless the draft lets the counter lie over the box's padding.
		const look = null !== num( el.counterMax ) ? el.counterLook : null;
		if ( look && attrDef( db, block, 'counterPlacement' ) ) {
			look.inside && put( 'counterPlacement', 'inside', 'counter place' );
			look.inside && look.overlaps && optional( 'counterReserve', false );
			optional( 'counterFontSize', { desktop: look.size } );
			optional( 'counterColour', colourValue( look.colour, snapshot ) );
		}
	}
	if ( el.options?.length ) {
		const prompt = promptOf( el.options );
		const real = el.options.filter( ( o ) => o !== prompt && '' !== o.value );
		put( 'options', real.map( ( o ) => ( { value: o.value, label: o.label } ) ), 'option value', 'its options' );
		prompt && set( prompt.label ) && put( 'placeholder', prompt.label, 'placeholder' );
		if ( set( el.value ) && real.some( ( o ) => o.value === el.value && o.selected ) ) {
			put( 'defaultValue', el.value, 'value' );
		}
	} else if ( set( el.value ) && 'file' !== el.type && 'checkbox' !== el.type && 'radio' !== el.type ) {
		put( 'defaultValue', el.value, 'value' );
	}
	// A ticked start is the block's defaultChecked, else, for a tick of one option whose options each hold their own `checked`
	// (sgs/form-field-checkbox), that option ticked.
	if ( el.checked || true === f.dflt ) {
		const one = Array.isArray( attributes.options ) && 1 === attributes.options.length ? attributes.options[ 0 ] : null;
		! attrDef( db, block, 'defaultChecked' ) && one && blockSchema( block )?.options?.items?.properties?.checked ? put( 'options', [ { ...one, checked: true } ], 'checked', 'a ticked start' ) : put( 'defaultChecked', true, 'checked', 'a ticked start' );
	}
	// A file control the draft shows as the browser's own (Choose File button, no drop zone of the draft's own) is the field's native look.
	if ( 'file' === el.type && true === el.nativeFile ) {
		optional( 'zoneStyle', 'native' );
	}
	// A drawn drop area's own words and layout: its first line is the prompt, the rest the hint.
	if ( el.upload?.lines.length ) {
		const [ prompt, ...rest ] = el.upload.lines;
		put( 'uploadText', prompt, 'upload prompt' );
		rest.length && put( 'hintText', rest.join( ' ' ), 'upload hint' );
		el.upload.row && put( 'zoneLayout', 'row', 'flex-direction' );
		el.upload.icon && put( 'zoneIcon', 'upload', 'upload icon' );
	}
	// The "Optional" tag the draft prints beside the label of a field that is not required: the block prints it only when switched on.
	if ( true === el.optionalMark && ! el.required ) {
		optional( 'optionalTag', true );
	}
	// A field that shares its row with another takes half or a third of it in the form's six-track grid (only a field the grid places: a
	// field inside a wrapper of its own is placed by that wrapper). A tolerance covers the gap between the fields.
	if ( inFormGrid && el.rowMates > 0 && Number.isFinite( el.rowShare ) ) {
		const share = el.rowShare;
		const width = share >= 0.4 && share <= 0.52 ? 'half' : share >= 0.27 && share <= 0.37 ? 'third' : null;
		width && optional( 'width', width );
	}
	if ( set( el.accept ) ) {
		put( 'allowedTypes', String( el.accept ).split( ',' ).map( ( t ) => t.trim() ).filter( Boolean ), 'accept' );
	}
	if ( el.chips?.length ) {
		put( 'tiles', el.chips.map( ( c ) => ( { label: c.label, value: c.label, ...( c.description ? { description: c.description } : {} ) } ) ), 'choice chips', 'its choices' );
		if ( true === f.multi || pick?.multi ) {
			optional( 'multiSelect', true );
		}
		// The chips the draft shows chosen at load are the form's starting choice.
		const chosen = el.chips.filter( ( c ) => c.on ).map( ( c ) => c.label );
		chosen.length && put( 'defaultValue', chosen.join( ',' ), 'chosen chip', 'its starting choice' );
	}
	if ( null !== el.labelInside && undefined !== el.labelInside && attrDef( db, block, 'floatingLabel' ) ) {
		el.labelInside ? optional( 'floatingLabelPosition', 'inside' ) : put( 'floatingLabel', false, 'label' );
	}
	if ( set( f.rxMsg ) ) {
		put( 'msgInvalid', f.rxMsg, 'validation message' );
	}
	set( copy.required ) && put( 'msgRequired', copy.required, 'required message' );
	set( copy.tooLong ) && put( 'msgTooLong', copy.tooLong, 'too-long message' );
	const names = [ el.name, el.id, ...( field ? [ f.name ] : [] ) ].filter( Boolean );
	const linked = [ ...params ].find( ( p ) => names.some( ( n ) => n === p || n.endsWith( `-${ p }` ) ) );
	if ( linked ) {
		put( 'valueFromParam', linked, 'link parameter', `a value taken from the link's ${ linked } parameter` );
	}
	if ( condition?.reason ) {
		out.unmapped.push( { property: 'conditional field', value: JSON.stringify( condition.field ), slot: '', reason: `${ block } waits on one field, operator and value, and the draft's test is ${ condition.reason }` } );
	} else if ( condition ) {
		put( 'conditionalField', condition.field, 'conditional field' );
		put( 'conditionalOperator', condition.op, 'conditional field' );
		put( 'conditionalValue', condition.value, 'conditional field' );
	}
	return out;
}

// Reads a written value back against the draft fact it came from; returns the problems (empty when they agree).
export function formReadback( { writes, el, field = null, copy = {} } ) {
	const got = Object.fromEntries( writes.map( ( w ) => [ w.attr, w.value ] ) );
	const bad = [];
	if ( undefined !== got.autocomplete && got.autocomplete !== el.autocomplete ) {
		bad.push( `autocomplete ${ got.autocomplete } is not the draft's ${ el.autocomplete }` );
	}
	if ( undefined !== got.maxLength && got.maxLength !== ( num( el.maxlength ) ?? num( el.counterMax ) ) ) {
		bad.push( `maxLength ${ got.maxLength } is not the draft's cap` );
	}
	if ( undefined !== got.placeholder && ! [ el.placeholder, field?.field?.ph, ...( el.options || [] ).map( ( o ) => o.label ) ].includes( got.placeholder ) ) {
		bad.push( `placeholder ${ got.placeholder } is not the draft's` );
	}
	if ( undefined !== got.msgRequired && got.msgRequired !== copy.required ) {
		bad.push( `msgRequired ${ got.msgRequired } is not the draft's ${ copy.required }` );
	}
	if ( undefined !== got.msgTooLong && got.msgTooLong !== copy.tooLong ) {
		bad.push( `msgTooLong ${ got.msgTooLong } is not the draft's ${ copy.tooLong }` );
	}
	return bad;
}

// The control a schema field stands for when the page never rendered it, in the shape of the draft read's `snap.form`: its name,
// its autocomplete token, and its options as the block takes them (choices for a block holding `tiles`, else options whose value
// and label are the draft's option). The placeholder, a ticked start, a multiple choice and the validation copy come from the
// schema field itself in formFieldWrites.
export function schemaControl( db, block, f ) {
	const el = { name: f.name };
	set( f.ac ) && ( el.autocomplete = String( f.ac ) );
	// A field the draft's schema marks optional at rest (its template prints the Optional tag from that flag) reads as one with the tag.
	true === f.opt && ( el.optionalMark = true );
	if ( Array.isArray( f.options ) && f.options.length ) {
		const options = f.options.map( String );
		attrDef( db, block, 'tiles' ) ? ( el.chips = options.map( ( label ) => ( { label } ) ) ) : ( el.options = options.map( ( o ) => ( { value: o, label: o } ) ) );
	}
	return el;
}

// The Custom CSS that stacks a form's paired fields below the width the draft stacks them at: [ { field, css } ], `field` null for the
// form's own rule. `fields`: [ { field, below } ], `below` that width (lib/fill-form-steps-read.mjs): 0 where the draft keeps the pair
// at every width, undefined where not read. Only a width above `from`, the form width the block pairs at (its `fieldColumnsFrom`),
// needs a rule. One rule on the form takes every half and third field where all that were read stack at the same width; else each
// stacked field takes its own, so no field is found by name or position.
export function stackedRows( fields, from = 560 ) {
	const read = fields.filter( ( f ) => undefined !== f.below );
	const stacked = read.filter( ( f ) => f.below > from );
	const rule = ( selector, w ) => mediaRule( [ 0, w ], `${ selector } { grid-column: 1 / -1; }` );
	if ( stacked.length && stacked.length === read.length && 1 === new Set( read.map( ( f ) => f.below ) ).size ) {
		return [ { field: null, css: rule( '& .sgs-form-field--half, & .sgs-form-field--third', read[ 0 ].below ) } ];
	}
	return stacked.map( ( f ) => ( { field: f.field, css: rule( '&.sgs-form-field', f.below ) } ) );
}

// A single node's write: the attribute onto the tree node and a content write record for the report.
function apply( out, node, ref, rec, w ) {
	if ( same( w.value, node.attributes?.[ w.attr ] ) ) {
		return;
	}
	const { before, after } = setAttr( node, w );
	out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: '(content)', attr: w.attr, before, after, widths: [], how: 'content' } );
}

// The component whose template a control comes from: the innermost import in the chain of its `tpl` finder that is one of the
// candidates (the script that validates it), or null when the finder names no template.
export function componentOf( target, candidates ) {
	const key = 'string' === typeof target?.finder?.tpl ? parseTplKey( target.finder.tpl ) : null;
	const chain = ( key?.chain || [] ).map( ( c ) => c.split( '@' )[ 0 ] );
	return [ ...chain ].reverse().find( ( c ) => candidates.includes( c ) ) || null;
}

// The draft component that holds a node: the innermost component in its finder chain that has its own `.dc.html` in the fact
// record (a form imported from TradeApplication.dc.html is TradeApplication's), else `fallback`, the served page's component. Fill
// names the page's component for the run, which is not the form's when the page imports the form from its own draft file.
export function draftComponentOf( target, facts, fallback = null ) {
	const drafts = Object.keys( facts?.sources?.files || {} ).filter( ( f ) => f.endsWith( '.dc.html' ) ).map( ( f ) => f.slice( 0, -'.dc.html'.length ) );
	return componentOf( target, drafts ) || fallback;
}

// Fill's form pass. nodes/flat/refOf: the skeleton nodes, their tree nodes and the ref function; reads: readDraft's result;
// facts: the fact record (or null); flags: intake's flags; db: the framework DB; sources: { component: script text } for the
// draft's conditions and required copy (see formSources), read from `folder` for each form's own component when not given;
// component: the served page's component, the fallback for a form whose finder chain names no draft component of its own (none
// named reads the first schema the record holds); refs: lib/references.mjs::detectReferences;
// idxFor( component ): the parsed logic of a draft component (lib/fill-list-content.mjs::logicReader); buttonRules: rules.formSteps.
// Returns { writes, unmapped, notes, settled }: `settled` is one row (reason `row-held`) for each node on or inside a linked
// reference block that the draft read, naming the linked form that holds its settings, so no read there ends silent.
export function formWrites( { nodes, flat, refOf, reads, facts, flags = [], db, sources = null, readback = formReadback, component = null, refs = detectReferences(), idxFor = () => null, buttonRules = null, folder = null, sentViews = null, snapshot = null, rawSnapshot = needsArgument( 'formWrites', 'rawSnapshot' ) } ) {
	const has = ( block, attr ) => !! attrDef( db, block, attr );
	const out = { writes: [], unmapped: [], notes: [], settled: [], starts: new Map() };
	// The nodes of every linked reference block and the blocks inside it, each with the form its reference names.
	const linked = new Map();
	flat.forEach( ( node ) => {
		const ref = referenceOf( node, refs );
		if ( 'linked' === ref?.kind ) {
			walk( [ node ], ( n ) => linked.set( n, ref.value ) );
		}
	} );
	// Each node reads the form it sits in: the draft component that holds its enclosing `sgs/form` node (itself included; a node
	// with none reads its own finder chain), by draftComponentOf, else the served page's. A field built from the schema for a step
	// the page never rendered has no target of its own, and a field drawn by a nested component names that component, so the
	// enclosing form decides. Per form: its schema, the conditions and required copy of its sources, the fields its page's
	// openers prefill (lib/skeleton-form-prefill.mjs::prefillParams) and its step count.
	const byIndex = new Map( nodes.map( ( r ) => [ r.index, r ] ) );
	const slotTarget = ( r ) => ( r?.targets || [] ).find( ( t ) => '' === t.slot );
	const formOwner = ( rec ) => {
		for ( let r = rec; r; r = null == r.parent ? null : byIndex.get( r.parent ) ) {
			if ( 'sgs/form' === r.name ) {
				return r;
			}
		}
		return null;
	};
	const fromLinks = linkParams( facts );
	const forms = new Map();
	const formOf = ( rec ) => {
		const owner = formOwner( rec );
		const own = draftComponentOf( slotTarget( owner || rec ), facts, component );
		const key = owner ? `form ${ owner.index }` : `component ${ own }`;
		if ( ! forms.has( key ) ) {
			const schema = formSchemaOf( facts, own );
			const src = sources || formSources( folder, facts, schema?.component ?? own );
			forms.set( key, {
				schema,
				src,
				conditions: schema ? conditionsFromSource( src[ schema.component ], schema ) : {},
				standsFor: new Map(),
				picks: new Map(),
				owner,
				marks: [],
				gaps: [],
				labels: [],
				legends: [],
				copies: Object.fromEntries( Object.entries( src ).map( ( [ c, text ] ) => [ c, requiredCopyOf( text ) ] ) ),
				params: new Set( [ ...fromLinks, ...( folder ? prefillParams( { folder, record: facts, component: own } ) : [] ) ] ),
				steps: schema ? schema.steps : [],
				review: schema ? schema.steps.find( ( s ) => ! s.fields.length ) : null,
				stepNo: 0,
			} );
		}
		return forms.get( key );
	};
	// The control a field node stands for and the schema field it is: the draft control the page rendered, else (a field the page
	// never rendered, a later step's built from the schema by lib/skeleton-form-steps.mjs) the schema field its `fieldName` names,
	// read as a control (schemaControl).
	const fieldOf = ( rec, node, schema ) => {
		// A target given for the look alone (lib/fill-form-steps-read.mjs) is no control: the field stays the schema's.
		const target = rec.targets.find( ( t ) => '' === t.slot && ! t.lookOnly );
		// A file field's root is a wrapper round its label and its one input: the control is read at that input's own part. Only a
		// file input stands for its wrapper: a radio or checkbox group has several controls, and one of them is not the group.
		const own = ( t ) => widestRead( reads, t.id, 'form' );
		const controls = target && ! own( target ) ? rec.targets.filter( ( t ) => t.slot && ! String( t.slot ).startsWith( '>' ) && [ 'input', 'select', 'textarea' ].includes( own( t )?.tag ) ) : [];
		const inner = 1 === controls.length && 'file' === own( controls[ 0 ] ).type ? controls[ 0 ] : null;
		const el = target ? own( target ) || ( inner ? own( inner ) : null ) : null;
		const built = isFormFieldBlock( rec.name ) && ! el ? schemaFieldByName( schema, node.attributes?.fieldName ) : null;
		// A later step's own control, read with its step shown: how it draws its label, its placeholder and a select's prompt.
		const later = built ? rec.targets.find( ( t ) => t.ownControl ) : null;
		const control = el || ( built ? { ...schemaControl( db, rec.name, built.field ), ...drawnOnStep( later && own( later ) ), ...( rec.upload ? { upload: rec.upload } : {} ) } : null );
		const hit = isFormFieldBlock( rec.name ) && control ? built || ( el.chips ? schemaChipsOf( schema, el.chips ) : schemaFieldOf( schema, el ) ) : null;
		return { target, el, built, control, hit };
	};
	// The field node each schema field is, per form, so a condition names the field it waits on as the built form names it.
	nodes.forEach( ( rec ) => {
		const node = flat[ rec.index ];
		if ( isFormFieldBlock( rec.name ) && ! linked.has( node ) ) {
			const form = formOf( rec );
			const { hit } = fieldOf( rec, node, form.schema );
			hit && ! form.standsFor.has( hit.field.name ) && form.standsFor.set( hit.field.name, node );
		}
	} );
	for ( const rec of nodes ) {
		const node = flat[ rec.index ];
		if ( linked.has( node ) ) {
			const widths = [ 375, 768, 1440 ].filter( ( w ) => rec.targets.some( ( t ) => reads.widths?.[ w ]?.[ t.id ] && ! reads.widths[ w ][ t.id ].missing ) );
			widths.length && out.settled.push( { node: refOf( node ), block: rec.name, slot: '', property: '(linked form)', value: String( linked.get( node ) ), widths, reason: 'row-held', detail: `the form is the linked form "${ linked.get( node ) }": its fields and settings are that form's own, so nothing is written here` } );
			continue;
		}
		const ref = refOf( node );
		const form = formOf( rec );
		const { schema, conditions, copies, params, steps, review } = form;
		const { target, el, built, control, hit } = fieldOf( rec, node, schema );
		// A field the page never rendered draws its label where the field it is drawn like does (`draftUnrendered`, whose
		// borrowed targets read that one). The mark is read on the skeleton node (`rec.node`): `node` is the output tree's, which carries no
		// draft key (lib/fill-skeleton.mjs::cleanTree).
		const likeRoot = rec.node?.draftUnrendered && ! el ? rec.targets.find( ( t ) => '' === t.slot && t.lookOnly ) : null;
		const likeLabel = likeRoot ? widestRead( reads, likeRoot.id, 'form' )?.labelInside : undefined;
		const take = ( r ) => {
			r.writes.forEach( ( w ) => apply( out, node, ref, rec, w ) );
			out.unmapped.push( ...r.unmapped.map( ( u ) => ( { node: ref, block: rec.name, ...u } ) ) );
			out.notes.push( ...r.notes.map( ( n ) => `${ ref } ${ rec.name }: ${ n }` ) );
		};
		// The form's sent message and a field's required flag from the draft's validation (lib/fill-form-behaviour.mjs).
		// No draft marks a field that passes, so the form keeps its resting look there.
		'sgs/form' === rec.name && has( rec.name, 'validFieldLook' ) && undefined === node.attributes?.validFieldLook && apply( out, node, ref, rec, { attr: 'validFieldLook', value: 'none', merge: 'replace' } );
		'sgs/form' === rec.name && folder && ! sentViews?.has( rec.index ) && take( successWrites( { node: { ...node, draftRef: node.draftRef || { tpl: target?.finder?.tpl } }, block: rec.name, factRecord: facts, component, folder, has } ) );
		'sgs/form' === rec.name && folder && take( validationDisplayWrites( { node: { ...node, draftRef: node.draftRef || { tpl: target?.finder?.tpl } }, block: rec.name, factRecord: facts, component, folder, has } ) );
		// A group of chips the draft gives no checked state is no read control: the state its chips set still names it.
		const chipState = 'sgs/form-field-tiles' === rec.name && folder && target ? chipStateOf( { factRecord: facts, key: templateKeyOf( { draftRef: { tpl: target.finder?.tpl } }, component ), folder } ) : null;
		if ( chipState ) {
			form.picks.has( chipState.state ) || form.picks.set( chipState.state, node );
			// The state's first value is the chip chosen at load; the list writer sets it once the chips are written.
			chipState.initial && out.starts.set( rec.index, chipState.initial );
		}
		// The consent row's own height, read at the field's root whether or not the schema names a control for it.
		take( consentRowWrites( { block: rec.name, node: rec.node || {}, target, reads, has } ) );
		take( optionCardWrites( { block: rec.name, rec, reads, snapshot, has } ) );
		// Where a choice group's question sits, above its choices or beside them.
		if ( has( rec.name, 'questionPlacement' ) ) {
			const question = rec.targets.find( ( t ) => t.slot?.endsWith( '> .sgs-form-field__label' ) );
			const choices = rec.targets.filter( ( t ) => t.slot?.includes( '.sgs-form-tile' ) );
			const widths = [ 1440, 768, 375 ].map( ( w ) => questionLine( reads.widths[ w ]?.[ question?.id ]?.rect, choices.map( ( t ) => reads.widths[ w ]?.[ t.id ]?.rect ), parseFloat( reads.widths[ w ]?.[ question?.id ]?.styles?.[ 'margin-right' ] ) || 0 ) );
			questionPlacementWrites( { widths, attributes: node.attributes || {} } ).forEach( ( w ) => apply( out, node, ref, rec, w ) );
		}
		'sgs/form-field-file' === rec.name && el?.zoneEdge && take( formPartWrites( { block: rec.name, parts: { edge: el.zoneEdge, upload: formOwner( rec )?.parts?.upload }, snapshot, has } ) );
		if ( isFormFieldBlock( rec.name ) && 'boolean' === typeof likeLabel && attrDef( db, rec.name, 'floatingLabel' ) ) {
			apply( out, node, ref, rec, likeLabel ? { attr: 'floatingLabelPosition', value: 'inside', merge: 'replace' } : { attr: 'floatingLabel', value: false, merge: 'replace' } );
		}
		if ( isFormFieldBlock( rec.name ) && control ) {
			// A field another field's condition waits on submits under the draft's name for it, so the condition can name it.
			const watched = hit && Object.values( conditions ).some( ( c ) => c.field === hit.field.name );
			watched && ! node.attributes?.fieldName && has( rec.name, 'fieldName' ) && apply( out, node, ref, rec, { attr: 'fieldName', value: hit.field.name, merge: 'replace' } );
			// A chip group carries no name: the state it picks from is the name the draft's required check gives it.
			const pick = control.chips && folder && target ? chipPickOf( { factRecord: facts, key: templateKeyOf( { draftRef: { tpl: target.finder?.tpl } }, component ), folder } ) : null;
			pick && form.picks.set( pick.key, node );
			// The other state names the draft's own words can know this field by (lib/fill-form-sent.mjs): its control's name, id or
			// last id part.
			[ control.name, control.id, control.id?.split( /[-_]/ ).pop() ].forEach( ( n ) => n && ! form.picks.has( n ) && form.picks.set( n, node ) );
			const waits = hit ? namedCondition( form, conditions[ hit.field.name ] ) : null;
			// A field required whenever it is shown is a required one: the form asks nothing of a hidden field (blocks/form/view.js).
			const asks = waits?.required && ! waits.reason ? { ...hit.field, req: true } : hit?.field || null;
			const copy = copyFor( copies[ componentOf( target, Object.keys( copies ) ) || schema?.component ], [ control.name, control.id, hit?.field?.name, pick?.key ], asks );
			const made = formFieldWrites( { db, block: rec.name, attributes: node.attributes || {}, inFormGrid: [ 'sgs/form', 'sgs/form-step' ].includes( nodes.find( ( n ) => n.index === rec.parent )?.name ), el: control, field: hit, params, condition: waits, copy, pick, snapshot } );
			take( made );
			take( requiredFromCopy( { block: rec.name, attributes: node.attributes || {}, copy, has } ) );
			// Whether the draft draws the required star on a field written required: the form shows or hides the block's star as a whole.
			true === node.attributes?.required && ( form.marks.push( drawsStar( control ) ), form.gaps.push( starGapOf( control ) ) );
			// The drawn label's look (a text field's) or question's (a choice group's) at each width, for the form's label settings.
			// A field outside any sgs/form has no form to carry it: its label's look is the field's own setting.
			for ( const [ into, key ] of [ [ form.labels, 'labelLook' ], [ form.legends, 'legendLook' ] ] ) {
				const [ desktop, tablet, mobile ] = [ 1440, 768, 375 ].map( ( w ) => reads.widths[ w ]?.[ target?.id ]?.form?.[ key ] ?? null );
				if ( ! desktop ) {
					continue;
				}
				if ( 'labelLook' === key && ! formOwner( rec ) && has( rec.name, 'labelColour' ) ) {
					labelLookWrites( { labels: [ { desktop, tablet, mobile } ], attributes: node.attributes || {}, snapshot, has: ( a ) => has( rec.name, a ) } ).forEach( ( w ) => apply( out, node, ref, rec, w ) );
				} else {
					into.push( { desktop, tablet, mobile } );
				}
			}
			// The read-back: every value written must be the draft fact it came from; a disagreement is a named problem in the report.
			out.unmapped.push( ...readback( { writes: made.writes, el: control, field: hit, copy } ).map( ( reason ) => ( { node: ref, block: rec.name, property: 'form read-back', value: '', slot: '', reason } ) ) );
		} else if ( 'sgs/form' === rec.name ) {
			schema && savesProgress( flags, schema.component ) && apply( out, node, ref, rec, { attr: 'savedProgress', value: true, merge: 'replace' } );
			const defOf = ( attr ) => attrDef( db, rec.name, attr );
			// A multi-step form's Next button doubles as its Submit on the last step: its words give nextLabel and submitLabel. A
			// separate submit button of the draft is the Submit itself and its words win.
			if ( schema && ( node.innerBlocks || [] ).some( ( k ) => 'sgs/form-step' === k.name ) ) {
				const read = stepButtonLabels( { facts, component: schema.component, idx: idxFor( schema.component ), rules: buttonRules || stepRules() } );
				take( stepButtonWrites( { ...read, attributes: node.attributes || {}, def: defOf } ) );
			}
			const fromSteps = { ...( rec.navRow ? { navRow: rec.navRow } : {} ), ...( rec.pills ? { pills: rec.pills } : {} ), ...( rec.counter ? { counter: rec.counter } : {} ), ...( rec.ring ? { ring: rec.ring } : {} ) };
			take( formPartWrites( { block: rec.name, parts: rec.parts, snapshot, has } ) );
			( node.draftChrome || Object.keys( fromSteps ).length ) && take( chromeWrites( { chrome: { ...node.draftChrome, ...fromSteps }, total: steps.length, attributes: node.attributes || {}, def: defOf, colour: ( v ) => colourValue( v, snapshot ) } ) );
			// The button icon the draft's Submit button holds, read at the element recorded at the form's submit-button part.
			// A multi-step form's Next button, which the form block also prints as its Submit, holds it when the draft has no separate Submit.
			const iconSlot = node.draftChrome?.submitSlot ?? node.draftChrome?.nextSlot;
			const submitTarget = iconSlot ? rec.targets.find( ( t ) => t.slot === iconSlot ) : null;
			submitTarget && take( submitIconWrites( { snap: widestFirst( reads ).map( ( w ) => reads.widths[ w ]?.[ submitTarget.id ] ).find( Boolean ), attributes: node.attributes || {}, def: defOf } ) );
		} else if ( 'sgs/form-step' === rec.name && steps[ form.stepNo ] ) {
			apply( out, node, ref, rec, { attr: 'label', value: steps[ form.stepNo++ ].label, merge: 'replace' } );
		} else if ( 'sgs/form-review' === rec.name && schema ) {
			const unanswered = formOwner( rec )?.unanswered;
			take( formPartWrites( { block: rec.name, parts: formOwner( rec )?.parts, snapshot, has } ) );
			unanswered && has( rec.name, 'unansweredText' ) && unanswered !== node.attributes?.unansweredText && apply( out, node, ref, rec, { attr: 'unansweredText', value: unanswered, merge: 'replace' } );
			review?.intro && apply( out, node, ref, rec, { attr: 'intro', value: review.intro, merge: 'replace' } );
			const edit = Object.values( facts?.elements || {} ).find( ( e ) => 'button' === e.template?.tag && e.template.membership?.scFor?.length && /^edit/i.test( e.template.words || '' ) && String( e.template.key ).startsWith( `${ schema.component }/` ) );
			edit && edit.template.words !== 'Edit' && apply( out, node, ref, rec, { attr: 'editLabel', value: edit.template.words, merge: 'replace' } );
		} else if ( ! isFormFieldBlock( rec.name ) && formOwner( rec ) && 'sgs/form' !== rec.name && schema ) {
			// A block between the fields that the draft shows only while another field has a value (a heading over the delivery
			// fields) is the schema entry with its words that no field node is, and waits on the same condition through the form
			// answer rule every block holds (sgsConditionForm*, includes/conditional-field.php).
			const words = squash( TEXT_ATTRS.map( ( a ) => node.attributes?.[ a ] ).find( ( v ) => 'string' === typeof v && v.trim() ) );
			const entries = words ? steps.flatMap( ( s ) => s.fields ).filter( ( f ) => f?.name && conditions[ f.name ] && ! form.standsFor.has( f.name ) && squash( f.label ) === words ) : [];
			const c = 1 === entries.length ? namedCondition( form, conditions[ entries[ 0 ].name ] ) : null;
			if ( c?.reason ) {
				out.unmapped.push( { node: ref, block: rec.name, property: 'conditional field', value: JSON.stringify( c.field ), slot: '', reason: `${ rec.name } waits on one field, operator and value, and the draft's test is ${ c.reason }` } );
			} else if ( c && has( rec.name, 'sgsConditionFormField' ) ) {
				for ( const [ attr, value ] of [ [ 'sgsConditionFormField', c.field ], [ 'sgsConditionFormOperator', c.op ], [ 'sgsConditionFormValue', c.value ] ] ) {
					const def = attrDef( db, rec.name, attr );
					def && ! same( value, undefined === node.attributes?.[ attr ] ? def.default : node.attributes[ attr ] ) && apply( out, node, ref, rec, { attr, value, merge: 'replace' } );
				}
			}
		}
	}
	// The required star: the form block's one setting hides it, so it follows what the draft draws on the form's required fields. Fields
	// with no form block above them in the skeleton belong to the surface's one form block, when it has only one.
	const formRecs = nodes.filter( ( r ) => 'sgs/form' === r.name );
	// The sent view (lib/fill-form-sent.mjs), after the fields: a value the visitor typed is named by the field that holds it.
	for ( const rec of nodes ) {
		const view = sentViews?.get( rec.index );
		const node = flat[ rec.index ];
		if ( ! view || linked.has( node ) ) {
			continue;
		}
		const form = formOf( rec );
		const tokenOf = ( name ) => fieldToken( { form, idx: idxFor?.( view.component ), name, has, write: ( field, value ) => apply( out, field, refOf( field ), nodes[ flat.indexOf( field ) ], { attr: 'fieldName', value, merge: 'replace' } ) } );
		const sent = sentViewWrites( { block: rec.name, attributes: node.attributes || {}, view, tokenOf, hasBack: ( node.innerBlocks || [] ).some( ( k ) => 'sgs/form-step' === k.name ), snapshot, rawSnapshot, has } );
		sent.writes.forEach( ( w ) => apply( out, node, refOf( node ), rec, w ) );
		const card = ( rec.targets || [] ).find( ( t ) => '' === t.slot );
		const frameOff = has( rec.name, 'sgsCustomCss' ) ? sentFrameCss( view, [ 1440, 768, 375 ].map( ( w ) => reads.widths[ w ]?.[ card?.id ]?.styles ) ) : null;
		for ( const [ css, label ] of [ [ frameOff, 'Sent form: the card round the fields goes, the sent view stands alone' ], [ sent.css, 'Sent view: the mark is the character the draft types' ] ] ) {
			css && scopedCssPuts( node, { css, index: rec.index, why: 'form sent view', label } ).forEach( ( { attr, value } ) => apply( out, node, refOf( node ), rec, { attr, value, merge: 'replace' } ) );
		}
		if ( sent.blocks ) {
			// The blocks shown once sent replace any the form already holds.
			node.innerBlocks = [ ...( node.innerBlocks || [] ).filter( ( k ) => 'sgs/form-sent' !== k.name ), ...sent.blocks ];
			out.writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: '', prop: '(content)', attr: 'innerBlocks', before: [], after: sent.blocks, widths: [], how: 'content' } );
		}
		out.unmapped.push( ...sent.unmapped.map( ( u ) => ( { node: refOf( node ), block: rec.name, ...u } ) ) );
		out.notes.push( ...sent.notes.map( ( n ) => `${ refOf( node ) } ${ rec.name }: ${ n }` ) );
	}
	for ( const form of forms.values() ) {
		const owner = form.owner ?? ( ( form.marks.length || form.labels.length || form.legends.length ) && 1 === formRecs.length ? formRecs[ 0 ] : null );
		const node = owner ? flat[ owner.index ] : null;
		if ( ! node || linked.has( node ) ) {
			continue;
		}
		const looks = labelLookWrites( { labels: form.labels, legends: form.legends, attributes: node.attributes || {}, snapshot, has: ( a ) => has( owner.name, a ) } );
		looks.forEach( ( w ) => apply( out, node, refOf( node ), owner, w ) );
		const r = requiredMarkWrites( { block: owner.name, attributes: node.attributes || {}, marks: form.marks, gaps: form.gaps, has } );
		r.writes.forEach( ( w ) => apply( out, node, refOf( node ), owner, w ) );
		out.unmapped.push( ...r.unmapped.map( ( u ) => ( { node: refOf( node ), block: owner.name, ...u } ) ) );
		out.notes.push( ...r.notes.map( ( n ) => `${ refOf( node ) } ${ owner.name }: ${ n }` ) );
		const paired = nodes.filter( ( rec ) => isFormFieldBlock( rec.name ) && [ 'half', 'third' ].includes( flat[ rec.index ].attributes?.width ) && formOf( rec ) === form )
			.map( ( rec ) => ( { field: rec, below: rec.stacksBelow } ) );
		for ( const { field, css } of stackedRows( paired, Number( node.attributes?.fieldColumnsFrom ?? 560 ) ) ) {
			const rec = field ?? owner;
			has( rec.name, 'sgsCustomCss' ) && scopedCssPuts( flat[ rec.index ], { css, index: rec.index, why: 'paired fields the draft stacks', label: 'Fields take a row each where the draft stacks them' } )
				.forEach( ( { attr, value } ) => apply( out, flat[ rec.index ], refOf( flat[ rec.index ] ), rec, { attr, value, merge: 'replace' } ) );
		}
	}
	return out;
}

// The `{field:name}` token of a value the draft's sent view shows from a field of the form (the field's state name is one the
// hole's expression reads), giving the field that submission name when it has none; the `{reference:PREFIX}` token of a value the
// script makes up when it sends; null when it is neither.
function fieldToken( { form, idx, name, has, write } ) {
	const { names, lower, fallback } = holeValue( idx, name );
	const held = names.find( ( n ) => form.standsFor.has( n ) || form.picks.has( n ) );
	const field = held ? form.standsFor.get( held ) || form.picks.get( held ) : null;
	const fieldName = field?.attributes?.fieldName || held;
	if ( ! field || ( ! field.attributes?.fieldName && ! has( field.name, 'fieldName' ) ) ) {
		const prefix = madeUpPrefix( idx, name );
		return null === prefix ? null : `{reference:${ prefix }}`;
	}
	field.attributes?.fieldName || write( field, fieldName );
	return `{field:${ submissionName( fieldName ) }${ lower ? ':lower' : '' }${ fallback ? `|${ fallback }` : '' }}`;
}

const TEXT_ATTRS = [ 'text', 'content', 'label' ];
const squash = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim();

// The name a field submits under, as the plugin cleans its fieldName (includes/forms/field-render-helpers.php::
// field_explicit_name, sanitize_key): lower case, letters, digits, `_` and `-` only. The form's runtime matches a condition to
// the control of that name, and the plugin cleans the condition's field name the same way.
export const submissionName = ( name ) => String( name ).toLowerCase().replace( /[^a-z0-9_-]/g, '' );

// A condition of the draft as the built form says it: the field it waits on named as that field submits (its node's
// `fieldName`, else the draft's name, which formWrites writes on it), or a reason when no field node of the form is the field
// it waits on (a condition naming no control would hide its field for good). A reason or no condition comes back as it is.
export function namedCondition( form, c ) {
	if ( ! c || c.reason ) {
		return c || null;
	}
	const watched = form.standsFor.get( c.field );
	return watched ? { ...c, field: submissionName( watched.attributes?.fieldName || c.field ) } : { field: c.field, reason: `on ${ c.field }, which no field of this form is` };
}

// The scripts of the draft's components that hold a form schema or required-field copy: { component: text } read from
// `<folder>/<component>.dc.html`. component: the surface's own component, whose schema's script is read (none named reads
// the first schema's).
export function formSources( folder, facts, component = null ) {
	const schema = formSchemaOf( facts, component );
	const out = {};
	if ( ! folder || ! fs.existsSync( folder ) ) {
		return out;
	}
	for ( const name of fs.readdirSync( folder ).filter( ( n ) => n.endsWith( '.dc.html' ) ) ) {
		const component = name.slice( 0, -'.dc.html'.length );
		const text = readDraftText( path.join( folder, name ) );
		const copy = requiredCopyOf( text );
		if ( component === schema?.component || copy.byType || Object.keys( copy.fields ).length ) {
			out[ component ] = text;
		}
	}
	return out;
}
