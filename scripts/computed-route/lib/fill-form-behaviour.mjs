// A cloned form keeps its behaviour (Spec 48 FR-48-100, FR-48-57), the parts Fill's form pass (lib/fill-form.mjs::formWrites)
// writes beside each field's own settings:
// - the success message: `successMessage` on the form is the words the draft shows once the form is sent, read from the fact
//   record: the sent state (sentStateOf) is the state of the form's record or of a `result` record of the same component that
//   holds the submit handler's literal setState writes (`sent = true`), else the `result` state that turns a resting key true;
//   the words of the text elements under the sc-if that state shows (never a button or link, never a glyph alone such as
//   a tick) are the message, one line each, joined by a line break. A text with a hole the visitor fills (`{{ name }}`) is
//   left out and named in a note;
// - a field the draft's own validation refuses empty (a copy lib/fill-form-schema.mjs::requiredCopyOf reads for it) is
//   `required`, so the clone refuses a blank submission as the draft does, and shows that copy (`msgRequired`);
// - how the form shows a wrong field: `validationDisplay` is `inline` where the draft turns the browser's own checking off
//   (`noValidate` on its <form>) or draws its own errors from state (its script writes `errs`), so the clone keeps the browser's popup
//   off and focuses the first wrong field as the draft's own script does; a draft with neither shows only the browser's popup, and
//   the form keeps its inline messages as well (a form always shows them: Bean, 2026-12-12), said in a note;
// - the draft folder the form pass reads its sources from is the one the draft's logic is read from (formDraftFolder), so a
//   draft served by URL (`--draft-url`, as site-run passes it) still hands the validation copy over;
// - the required star: whether the draft draws one beside its required fields' labels. Where it draws none on any of them the
//   form hides the block's own star (`requiredMarkHidden`, requiredMarkWrites); where it draws one its colour and gap are read
//   at the star's own element (lib/part-derive.mjs, a `marker` slot) and written like any part's.
import { colourValue } from './apply-probe-items.mjs';
import fs from 'fs';
import path from 'path';
import { loadDraft, readBinding, propName, keyName, subtree, bindingKey } from './intake-ast.mjs';
import { fnsNamed } from './intake-census-map.mjs';
import { fnWrites, ownWrites } from './intake-pagemap-flow-openers.mjs';
import { templateKeyOf } from './form-scif-fields.mjs';
import { templateKey } from './fact-key.mjs';
import { DECISIONS_FILE } from './skeleton-facts.mjs';
import { readDraftText } from '../../parity/lib/text-colour-ruling.mjs';

const GLYPH_ONLY = /^[^\p{L}\p{N}]*$/u;

// The draft folder Fill reads a draft's scripts from: --draft-dir, else the surface entry's draftDir, else the client's
// handoff folder (the folder lib/fill-list-content.mjs::logicReader is given).
export const formDraftFolder = ( { draftDir = null, repo, entryDraftDir = null, client } ) => draftDir || path.join( repo, entryDraftDir || path.join( 'sites', client, 'handoff' ) );

// Plain words as HTML text: the message is rich text, so the draft's own "<", ">" and "&" are escaped and only the line
// breaks between lines are markup.
const htmlText = ( s ) => String( s ).replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' );

// A literal as fnWrites writes it (`true`, `"size"`).
const lit = ( v ) => ( 'string' === typeof v ? JSON.stringify( v ) : String( v ) );

// The form record (kind form) whose roots hold the template element `key`, or null.
export function formRecordOf( factRecord, key ) {
	const chain = [ key, ...( factRecord?.elements?.[ key ]?.template?.parentChain || [] ) ];
	return Object.values( factRecord?.surfaces || {} ).find( ( s ) => 'form' === s.kind && ( s.roots || [] ).some( ( r ) => chain.includes( r ) ) ) || null;
}

// The fact-record template entries under the element `root`, itself included.
const templatesUnder = ( factRecord, root ) => Object.values( factRecord?.elements || {} ).map( ( e ) => e.template ).filter( ( t ) => t && ( t.key === root || ( t.parentChain || [] ).includes( root ) ) );

// The state a form record's draft shows once the form is sent: { sent: { s, st }, form } (form: its <form> template, or null), or
// { sent: null, note }. A <form> needs a submit handler. The handler's literal setState writes name the state where they can be
// read; a handler that writes a computed key or writes later, and a form drawn with no <form> element, are read from the record
// instead: a `result` state of the same component that sets to true a key the form's own state holds false.
export function sentStateOf( { factRecord, record, folder } ) {
	const forms = ( record?.roots || [] ).flatMap( ( r ) => templatesUnder( factRecord, r ) ).filter( ( t ) => 'form' === t.tag );
	const form = forms.find( ( t ) => t.attrs?.onSubmit ) || null;
	if ( forms.length && ! form ) {
		return { sent: null, form: null, note: `the form ${ record?.id || '?' } has no <form> with a submit handler, so its sent state is unread` };
	}
	const idx = fs.existsSync( path.join( folder, `${ record.dc }.dc.html` ) ) ? loadDraft( folder, `${ record.dc }.dc.html` ).idx : null;
	let expr = null;
	try {
		expr = form ? readBinding( form.attrs.onSubmit )?.expr : null;
	} catch {
		expr = null;
	}
	const name = expr && ( propName( expr ) || ( 'Identifier' === expr.type ? expr.name : null ) );
	// The handler's writes on the form's own component (a write through dcLogic('<dc>') included, one on another component not).
	const made = idx && name ? [ 'member', 'local', 'key' ].flatMap( ( how ) => fnsNamed( { nodes: idx.all }, name, how ) ).flatMap( ( fn ) => [ ...fnWrites( idx, fn ) ] ) : [];
	const writes = ownWrites( made, record.dc );
	// A handler whose writes are all on another component changes no state of this form.
	const elsewhere = made.length > 0 && 0 === writes.size;
	const records = Object.values( factRecord?.surfaces || {} ).filter( ( s ) => s.dc === record.dc && ( s === record || 'result' === s.kind ) );
	const shows = records.flatMap( ( s ) => ( s.states || [] ).map( ( st ) => ( { s, st } ) ) ).filter( ( { st } ) => Object.keys( st.state_keys || {} ).length && ( st.sc_if_tpl_ids || [] ).length );
	const resting = new Set( ( record.states || [] ).flatMap( ( st ) => Object.entries( st.state_keys || {} ) ).filter( ( [ , v ] ) => false === v ).map( ( [ k ] ) => k ) );
	const sent = shows.find( ( { st } ) => Object.entries( st.state_keys ).every( ( [ k, v ] ) => writes.has( `${ k }=${ lit( v ) }` ) ) )
		|| shows.find( ( { s, st } ) => ! elsewhere && 'result' === s.kind && Object.entries( st.state_keys ).some( ( [ k, v ] ) => true === v && resting.has( k ) ) )
		|| null;
	return sent ? { sent, form } : { sent: null, form, note: `the form ${ record.id }'s submit handler ${ name || '?' } shows no state of it or of a result record (writes: ${ [ ...writes ].join( ', ' ) || 'none' })` };
}

// { message, lines, notes } for a form record: the words its sent state shows, or message null with a note saying why.
export function successMessageOf( { factRecord, record, folder } ) {
	const notes = [];
	const under = ( root ) => templatesUnder( factRecord, root );
	const { sent, note } = sentStateOf( { factRecord, record, folder } );
	if ( ! sent ) {
		return { message: null, lines: [], notes: [ note ] };
	}
	const lines = [];
	for ( const id of sent.st.sc_if_tpl_ids ) {
		const shown = under( templateKey( { dc: record.dc, tpl: id } ) ).sort( ( a, b ) => Number( a.n ) - Number( b.n ) );
		const controls = shown.filter( ( t ) => [ 'button', 'a' ].includes( t.tag ) ).map( ( t ) => t.key );
		for ( const t of shown ) {
			const words = String( t.words || '' ).trim();
			if ( ! words || GLYPH_ONLY.test( words ) || controls.some( ( c ) => c === t.key || ( t.parentChain || [] ).includes( c ) ) ) {
				continue;
			}
			if ( /\{\{/.test( words ) ) {
				notes.push( `"${ words }" in the sent state fills in what the visitor typed, which a saved message cannot, so it is left out` );
				continue;
			}
			lines.push( words );
		}
	}
	return lines.length ? { message: lines.map( htmlText ).join( '<br>' ), lines, notes, state: `${ sent.s.id } ${ sent.st.name }` } : { message: null, lines, notes: [ ...notes, `the sent state ${ sent.s.id } "${ sent.st.name }" shows no words` ] };
}

// A name the script reads from state: `topic`, `pref`, `this.state.topic`. A list item's own name or property is not.
const stateName = ( node, items ) => {
	if ( 'Identifier' === node?.type ) {
		return items.has( node.name ) ? null : node.name;
	}
	return 'MemberExpression' === node?.type && ! node.computed && ! items.has( node.object.name ) ? node.property.name : null;
};

// How a list item's pressed test picks: `picked.includes( l )` takes several, `pref === l` takes one. Else null.
function pickOf( test, items ) {
	if ( 'CallExpression' === test?.type && [ 'includes', 'has' ].includes( propName( test.callee ) ) ) {
		const key = stateName( test.callee.object, items );
		return key ? { key, multi: true } : null;
	}
	if ( 'BinaryExpression' === test?.type && [ '===', '==' ].includes( test.operator ) ) {
		const key = stateName( test.left, items ) ?? stateName( test.right, items );
		return key ? { key, multi: false } : null;
	}
	return null;
}

// The state variable a draft's chip group picks from, and whether it takes several: { key, multi }, or null. The buttons inside
// the group (template key `key`) read `aria-pressed="{{ item.on }}"` under `<sc-for list="{{ items }}" as="item">`, and the
// script builds `items` with a `.map()` whose `on` is the pressed test.
export function chipPickOf( { factRecord, key, folder } ) {
	const els = factRecord?.elements || {};
	const bound = ( value ) => {
		try {
			return 'string' === typeof value ? readBinding( value )?.expr ?? null : null;
		} catch {
			return null;
		}
	};
	const pressed = ( t ) => bound( t.attrs?.[ 'aria-pressed' ] ?? t.attrs?.[ 'aria-checked' ] );
	const button = Object.values( els ).map( ( e ) => e.template ).find( ( t ) => t && ( t.parentChain || [] ).includes( key ) && 'MemberExpression' === pressed( t )?.type );
	if ( ! button ) {
		return null;
	}
	const { object, property } = pressed( button );
	const loop = button.parentChain.map( ( k ) => els[ k ]?.template ).find( ( t ) => 'sc-for' === t?.tag && t.attrs.as === object.name );
	const list = bindingKey( bound( loop?.attrs.list ) );
	const file = `${ button.component }.dc.html`;
	const idx = list && folder && fs.existsSync( path.join( folder, file ) ) ? loadDraft( folder, file ).idx : null;
	for ( const n of idx?.all || [] ) {
		const call = 'ObjectProperty' === n.type && keyName( n ) === list ? n.value : 'VariableDeclarator' === n.type && n.id.name === list ? n.init : null;
		const fn = 'CallExpression' === call?.type && 'map' === propName( call.callee ) ? call.arguments[ 0 ] : null;
		if ( ! fn?.params ) {
			continue;
		}
		const items = new Set( fn.params.flatMap( ( p ) => subtree( idx, p ) ).filter( ( x ) => 'Identifier' === x.type ).map( ( x ) => x.name ) );
		const inner = subtree( idx, fn );
		const own = inner.find( ( x ) => 'ObjectProperty' === x.type && keyName( x ) === property.name && 'ObjectPattern' !== x.value.type );
		const test = 'Identifier' === own?.value.type ? inner.find( ( x ) => 'VariableDeclarator' === x.type && x.id.name === own.value.name )?.init : own?.value;
		const pick = pickOf( test, items );
		if ( pick ) {
			return pick;
		}
	}
	return null;
}

// The state a group of chips sets when one is clicked, for a group its draft gives no checked state: { state, initial }, the key
// each chip's handler hands setState the looped item under (`onClick: () => this.setState( { pref: p } )`) and the text the
// component starts it with (`state = { pref: 'Email' }`, else null); null for a group whose chips set none. key: the group's
// template.
export function chipStateOf( { factRecord, key, folder } ) {
	const els = factRecord?.elements || {};
	const bound = ( value ) => {
		try {
			return 'string' === typeof value ? readBinding( value )?.expr ?? null : null;
		} catch {
			return null;
		}
	};
	const templates = Object.values( els ).map( ( e ) => e.template ).filter( Boolean );
	const button = templates.find( ( t ) => ( t.parentChain || [] ).includes( key ) && 'MemberExpression' === bound( t.attrs?.onClick )?.type );
	if ( ! button ) {
		return null;
	}
	const { object, property } = bound( button.attrs.onClick );
	const loop = button.parentChain.map( ( k ) => els[ k ]?.template ).find( ( t ) => 'sc-for' === t?.tag && t.attrs.as === object.name );
	const list = bindingKey( bound( loop?.attrs.list ) );
	const file = `${ button.component }.dc.html`;
	const idx = list && folder && fs.existsSync( path.join( folder, file ) ) ? loadDraft( folder, file ).idx : null;
	for ( const n of idx?.all || [] ) {
		const call = 'ObjectProperty' === n.type && keyName( n ) === list ? n.value : 'VariableDeclarator' === n.type && n.id.name === list ? n.init : null;
		const fn = 'CallExpression' === call?.type && 'map' === propName( call.callee ) ? call.arguments[ 0 ] : null;
		const item = fn?.params?.[ 0 ]?.name;
		const handler = item && subtree( idx, fn ).find( ( x ) => 'ObjectProperty' === x.type && keyName( x ) === property.name );
		const sets = handler ? subtree( idx, handler.value ).find( ( x ) => 'CallExpression' === x.type && 'setState' === propName( x.callee ) && 'ObjectExpression' === x.arguments[ 0 ]?.type ) : null;
		const held = sets?.arguments[ 0 ].properties.find( ( x ) => 'ObjectProperty' === x.type && 'Identifier' === x.value.type && x.value.name === item );
		if ( held ) {
			const state = keyName( held );
			const first = ( idx.all || [] ).filter( ( x ) => [ 'ClassProperty', 'PropertyDefinition' ].includes( x.type ) && 'state' === keyName( x ) && 'ObjectExpression' === x.value?.type )
				.flatMap( ( x ) => x.value.properties ).find( ( x ) => 'ObjectProperty' === x.type && keyName( x ) === state );
			return { state, initial: 'string' === typeof first?.value.value ? first.value.value : null };
		}
	}
	return null;
}

// The success message write for a skeleton's form node: { writes: [{ attr, value, merge }], unmapped: [], notes }. node: the
// `sgs/form` tree node (its draftRef names the draft's form element); component: the surface's root component; has( block,
// attr ): the block holds the setting.
export function successWrites( { node, block, factRecord, component, folder, has } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	const key = templateKeyOf( node, component );
	const record = key ? formRecordOf( factRecord, key ) : null;
	if ( ! record ) {
		return out;
	}
	const read = successMessageOf( { factRecord, record, folder } );
	out.notes.push( ...read.notes );
	if ( ! read.message ) {
		return out;
	}
	if ( ! has( block, 'successMessage' ) ) {
		out.unmapped.push( { property: 'success message', value: JSON.stringify( read.message ), slot: '', reason: `${ block } holds no setting for the draft's sent message` } );
		return out;
	}
	read.message !== node.attributes?.successMessage && out.writes.push( { attr: 'successMessage', value: read.message, merge: 'replace' } );
	return out;
}

// How a draft form shows a wrong field: { mode: 'inline' | 'both', why }. formAttrs: the attributes of its <form> element in the
// template; script: the draft component's source. `inline` when the form carries `noValidate` or the script writes the error
// state `errs` (`errs.name = '…'`, `errs[f.name] = …`, `errs.topic = true`), else `both`.
export function validationDisplayOf( { formAttrs = {}, script = '' } ) {
	const off = Object.entries( formAttrs ).some( ( [ name, v ] ) => 'novalidate' === name.toLowerCase() && ! /^\s*\{\{\s*(?:false|null|undefined)\s*\}\}\s*$/.test( String( v ) ) );
	if ( off ) {
		return { mode: 'inline', why: 'the draft turns the browser\'s own checking off (noValidate)' };
	}
	return /\berrs(?:\.\w+|\[[^\]]+\])\s*=(?!=)/.test( String( script ) ) ? { mode: 'inline', why: 'the draft draws its own errors from state (errs)' } : { mode: 'both', why: 'the draft shows only the browser\'s popup and draws no errors of its own' };
}

// The validationDisplay write for a skeleton's form node: { writes: [{ attr, value, merge }], unmapped: [], notes }. Arguments as
// successWrites; the draft's component source is read from `folder`.
export function validationDisplayWrites( { node, block, factRecord, component, folder, has } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	const key = templateKeyOf( node, component );
	const record = key ? formRecordOf( factRecord, key ) : null;
	if ( ! record ) {
		return out;
	}
	const els = factRecord?.elements || {};
	const under = ( root ) => Object.values( els ).map( ( e ) => e.template ).filter( ( t ) => t && ( t.key === root || ( t.parentChain || [] ).includes( root ) ) );
	const form = ( record.roots || [] ).flatMap( under ).find( ( t ) => 'form' === t.tag );
	const file = path.join( folder || '', `${ record.dc }.dc.html` );
	const script = folder && fs.existsSync( file ) ? readDraftText( file ) : '';
	const read = validationDisplayOf( { formAttrs: form?.attrs || {}, script } );
	if ( 'inline' !== read.mode ) {
		out.notes.push( `${ read.why }: the form keeps its inline messages with the popup (validationDisplay both)` );
		return out;
	}
	if ( ! has( block, 'validationDisplay' ) ) {
		out.unmapped.push( { property: 'validation display', value: '"inline"', slot: '', reason: `${ block } holds no setting for how a form shows its errors, and ${ read.why }` } );
		return out;
	}
	'inline' !== node.attributes?.validationDisplay && out.writes.push( { attr: 'validationDisplay', value: 'inline', merge: 'replace' } );
	out.notes.push( `validationDisplay inline: ${ read.why }` );
	return out;
}

// The required flag a field takes from the draft's validation copy: { writes, unmapped, notes }. copy: lib/fill-form-schema.mjs::copyFor's
// answer for the field; attributes: what the node holds.
export function requiredFromCopy( { block, attributes = {}, copy = {}, has } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	if ( ! copy?.required || true === attributes.required ) {
		return out;
	}
	if ( ! has( block, 'required' ) ) {
		out.unmapped.push( { property: 'required', value: 'true', slot: '', reason: `${ block } holds no required setting, and the draft refuses the field empty ("${ copy.required }")` } );
		return out;
	}
	out.writes.push( { attr: 'required', value: true, merge: 'replace' } );
	return out;
}

// The form's marks (data/skeleton-decisions.json `rules.formMarks`): { block, marks: [ { name, anchor, words } ], hidden: { setting,
// value } }, or {} where the rules name none.
export const markRules = () => JSON.parse( fs.readFileSync( DECISIONS_FILE, 'utf8' ) ).rules?.formMarks ?? {};

// Whether the draft draws the required star on a field's label, from the draft read of its control (lib/fill-read-collect.mjs
// `form.mark`: a leaf "*" beside the control's label, or a "*" ending the label's words): true, false, or null for a control the
// read does not judge (a toggle or a group of chips, which carry their own wording).
export const drawsStar = ( el ) => {
	if ( ! el || ! [ 'input', 'select', 'textarea' ].includes( el.tag ) ) {
		return null;
	}
	return !! el.mark;
};

// The gap and type size the draft leaves before its star, from the draft read of a control (`form.markGap`, `form.markSize`:
// lib/fill-read-collect.mjs, the measured distance from the label's last glyph to the star's edge, margin and spacing alike), or null
// where the star is no element of its own or nothing precedes it on its line.
export const starGapOf = ( el ) => ( 'element' === el?.mark && Number.isFinite( el.markGap ) ? { gap: el.markGap, size: Number.isFinite( el.markSize ) ? el.markSize : null } : null );

// The form's label settings from the looks its draft draws: `labels` are its text fields' labels and `legends` its choice groups'
// questions, each { desktop, tablet, mobile } of { size, weight, colour }. Looks that all agree are one setting: `label*` covers
// questions too (the block prints them with the label class); other questions that agree among themselves take `legend*`,
// which leaves a floating label alone. A kind whose looks disagree, or that the draft draws none of, writes nothing.
export function labelLookWrites( { labels = [], legends = [], attributes = {}, snapshot = null, has } ) {
	const key = ( l ) => JSON.stringify( [ l.desktop, l.tablet, l.mobile ] );
	const agreed = ( list ) => ( list.length && list.every( ( l ) => key( l ) === key( list[ 0 ] ) ) ? list[ 0 ] : null );
	const text = agreed( labels );
	const ask = agreed( legends );
	const of = ( prefix, look ) => {
		const size = { desktop: look.desktop.size };
		for ( const [ tier, above ] of [ [ 'tablet', look.desktop ], [ 'mobile', look.tablet || look.desktop ] ] ) {
			look[ tier ] && look[ tier ].size !== above.size && ( size[ tier ] = look[ tier ].size );
		}
		return [ [ `${ prefix }Colour`, colourValue( look.desktop.colour, snapshot ) ], [ `${ prefix }FontSize`, size ], [ `${ prefix }FontSizeUnit`, 'px' ], [ `${ prefix }FontWeight`, look.desktop.weight ] ];
	};
	const want = text ? of( 'label', text ) : [];
	if ( ask && ! ( text && key( ask ) === key( text ) ) ) {
		want.push( ...of( 'legend', ask ) );
	}
	return want.filter( ( [ attr, value ] ) => has( attr ) && null !== value && JSON.stringify( value ) !== JSON.stringify( attributes[ attr ] ) && ! ( /Unit$/.test( attr ) && undefined === attributes[ attr ] && 'px' === value ) )
		.map( ( [ attr, value ] ) => ( { attr, value, merge: 'replace' } ) );
}

// Whether a question's box (`q`) shares a line with the first choice and sits before it, and the space between them. `choices`
// holds the boxes read on the choices; the leftmost is the first choice's edge. The question's own margin on that side
// (`margin`) is written with its look, so it is not part of the gap.
export const questionLine = ( q, choices = [], margin = 0 ) => {
	const c = choices.filter( Boolean ).sort( ( a, z ) => a.x - z.x )[ 0 ];
	if ( ! q || ! c ) {
		return null;
	}
	const beside = q.y < c.y + c.h - 1 && q.y + q.h > c.y + 1 && q.x + q.w <= c.x + 1;
	return { beside, gap: beside ? Math.max( 0, Math.round( c.x - q.x - q.w - margin ) ) : null };
};

// A choice field's question on one line with its choices: `widths` holds `questionLine` at 1440, 768
// and 375. Nothing is written unless the draft sets it beside at some width; the block's own place is above, its gap 12px.
export function questionPlacementWrites( { widths = [], attributes = {} } ) {
	const [ desktop, tablet, mobile ] = widths;
	const beside = widths.find( ( q ) => q?.beside );
	if ( ! desktop || ! beside ) {
		return [];
	}
	const at = ( q ) => ( q.beside ? 'beside' : 'above' );
	const value = { desktop: at( desktop ) };
	for ( const [ tier, q, above ] of [ [ 'tablet', tablet, desktop ], [ 'mobile', mobile, tablet || desktop ] ] ) {
		q && at( q ) !== at( above ) && ( value[ tier ] = at( q ) );
	}
	const gap = `${ beside.gap }px`;
	return [ [ 'questionPlacement', value ], ...( '12px' === gap ? [] : [ [ 'questionGap', gap ] ] ) ]
		.filter( ( [ attr, v ] ) => JSON.stringify( v ) !== JSON.stringify( attributes[ attr ] ) )
		.map( ( [ attr, v ] ) => ( { attr, value: v, merge: 'replace' } ) );
}

// The required star on a form ({ writes, unmapped, notes }). `marks` holds, for each field written required that the draft showed a
// control for, whether the draft draws the star on its label (drawsStar); `gaps` the gap of each star it draws as an element
// (starGapOf).
//   - the draft draws none on any of those fields: the form hides the block's own star (`hidden`);
//   - it draws one on all: nothing is hidden, and the gap the draft leaves before it is the form's `gap` setting, a pixel length,
//     unless it equals the block's own spacing (`gap.defaultEm` of the star's size) or the stars do not agree (a named row); the
//     star's colour is read at its own element (a `marker` slot, lib/part-derive.mjs);
//   - it draws one on some: the form block shows or hides its star for the whole form, so nothing is hidden and a named row says why.
export function requiredMarkWrites( { block, attributes = {}, marks = [], gaps = [], has, rules = markRules() } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	const { hidden, gap } = rules;
	const judged = marks.filter( ( v ) => null !== v );
	if ( ! hidden || ! judged.length || block !== rules.block ) {
		return out;
	}
	const shown = judged.filter( Boolean ).length;
	if ( shown < judged.length ) {
		if ( ! has( block, hidden.setting ) ) {
			out.unmapped.push( { property: hidden.setting, value: JSON.stringify( hidden.value ), slot: '', reason: `${ block } holds no ${ hidden.setting } setting, and the draft draws no required star` } );
		} else if ( shown > 0 ) {
			out.unmapped.push( { property: hidden.setting, value: '', slot: '', reason: `the draft draws the required star on ${ shown } of its ${ judged.length } required fields; ${ block } shows or hides it for the whole form, so no ${ hidden.setting } is written` } );
		} else {
			out.writes.push( { attr: hidden.setting, value: hidden.value, merge: 'replace' } );
		}
		return out;
	}
	const read = gaps.filter( Boolean );
	if ( ! gap || ! read.length ) {
		return out;
	}
	const spread = Math.max( ...read.map( ( g ) => g.gap ) ) - Math.min( ...read.map( ( g ) => g.gap ) );
	const px = Math.round( read[ 0 ].gap * 10 ) / 10;
	const own = ( read[ 0 ].size ?? 16 ) * gap.defaultEm;
	if ( spread > gap.tolerancePx ) {
		out.unmapped.push( { property: gap.setting, value: '', slot: '', reason: `the draft leaves ${ read.map( ( g ) => g.gap ).join( ', ' ) }px before its required stars; ${ block } has one ${ gap.setting } for the form, so none is written` } );
	} else if ( Math.abs( px - own ) > gap.tolerancePx ) {
		has( block, gap.setting ) ? out.writes.push( { attr: gap.setting, value: { desktop: `${ px }px` }, merge: 'replace' } ) : out.unmapped.push( { property: gap.setting, value: `${ px }px`, slot: '', reason: `${ block } holds no ${ gap.setting } setting` } );
	}
	return out;
}
