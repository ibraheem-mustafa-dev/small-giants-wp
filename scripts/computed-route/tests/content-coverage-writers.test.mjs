// The reverse of tests/content-coverage.test.mjs's drift tests. Those prove a writer never writes OUTSIDE the settings the
// content coverage check claims for it; these prove every claimed setting is REALLY written by the writer for at least one
// realistic input. A claim the writer never honours would let the check say "covered" while the block keeps its default
// content, which is the silent failure the check exists to stop. Each claim that is a name list (form, icon, skeleton) is
// driven through the writer itself; tests/content-coverage-writers.mutations.json deletes one write at a time.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fixtureDb } from './fixtures/framework-db.mjs';
import { openDb } from '../lib/db.mjs';
import { formFieldWrites, formWrites, FORM_FIELD_SETTINGS, FORM_BLOCK_SETTINGS, formSettings } from '../lib/fill-form.mjs';
import { stepButtonWrites, stepButtonLabels, chromeWrites, submitIconWrites } from '../lib/fill-form-buttons.mjs';
import { parseLogic } from '../lib/intake-ast.mjs';
import { iconDecisions, ICON_SETTINGS, iconSettings, LUCIDE_FILE, BRAND_FILE } from '../lib/fill-icon.mjs';
import { makeContent, skeletonSettings } from '../lib/skeleton-write-content.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';

const attr = ( block_slug, attr_name, attr_type, more = {} ) => ( { block_slug, attr_name, attr_type, ...more } );
const blocks = ( ...slugs ) => slugs.map( ( slug ) => ( { slug, title: slug, category: 'sgs', type: 'dynamic' } ) );
const missing = ( claimed, written ) => claimed.filter( ( a ) => ! written.has( a ) );

test( 'every FORM_FIELD_SETTINGS name is written by formFieldWrites for some draft control', () => {
	const db = openDb( fixtureDb( { blocks: blocks( 'sgs/form-field-text' ), block_attributes: FORM_FIELD_SETTINGS.map( ( a ) => attr( 'sgs/form-field-text', a, 'string' ) ) } ) );
	const written = new Set();
	const run = ( o ) => formFieldWrites( { db, block: 'sgs/form-field-text', ...o } ).writes.forEach( ( w ) => written.add( w.attr ) );
	const copy = { required: 'Needed', tooLong: 'Too long' };
	run( { el: { tag: 'input', type: 'number', name: 'team', placeholder: 'Your name', autocomplete: 'name', inputmode: 'numeric', min: '1', max: '9', step: '2', maxlength: '20', counterMax: '20', value: 'x', checked: true, accept: 'image/png, image/jpeg', labelInside: false }, field: { field: { name: 'team', rxMsg: 'Bad' } }, params: new Set( [ 'team' ] ), condition: { field: 'kind', op: 'eq', value: 'other' }, copy } );
	run( { el: { tag: 'textarea', rows: '6', labelInside: true, counterMax: '100', counterLook: { size: 14, colour: 'rgb(1, 2, 3)', inside: true, overlaps: true } } } );
	run( { el: { tag: 'input', type: 'file', nativeFile: true, optionalMark: true, upload: { lines: [ 'Choose a file', 'PDF up to 1MB' ], row: true, icon: true } } } );
	run( { inFormGrid: true, el: { tag: 'input', type: 'text', rowShare: 0.484, rowMates: 1 } } );
	run( { el: { tag: 'select', options: [ { value: '', label: 'Pick one' }, { value: 'a', label: 'A', selected: true } ], value: 'a' } } );
	run( { el: { tag: 'div', chips: [ { label: 'Rice', description: 'Long grain' } ] }, field: { field: { multi: true } } } );
	assert.deepEqual( missing( FORM_FIELD_SETTINGS, written ), [], 'a claimed setting the field writer never writes' );
	assert.deepEqual( formSettings( 'sgs/form-field-date' ), FORM_FIELD_SETTINGS );
} );

test( 'every FORM_BLOCK_SETTINGS name is written by the form pass', () => {
	const db = openDb( fixtureDb( {
		blocks: blocks( 'sgs/button', 'sgs/form', 'sgs/form-step', 'sgs/form-review' ),
		block_attributes: Object.entries( FORM_BLOCK_SETTINGS ).flatMap( ( [ block, list ] ) => list.map( ( a ) => attr( block, a, 'string' ) ) ),
	} ) );
	const steps = [ { key: 'a', label: 'Business', fields: [ { name: 'x', label: 'X' } ] }, { key: 'review', label: 'Review', intro: 'Check your answers', fields: [] } ];
	const FACTS = {
		logic: { statics: { Apply: { entries: [ { name: 'schema', source: 'getter', kind: 'array', length: 2, value: steps } ] } } },
		elements: {
			'Apply/edit': { template: { key: 'Apply/edit', tag: 'button', words: 'Edit section', membership: { scFor: [ 'step' ] } } },
			'Apply/send': { template: { key: 'Apply/send', tag: 'button', realTag: 'button', words: '{{ sendLabel }}', holes: [ { id: 'text#0', where: 'text', path: 'sendLabel', expr: 'sendLabel' } ] }, logic: { holes: {} } },
		},
	};
	const flags = [ { kind: 'prototype-only', draftId: 'Apply.dc.html:js:1:1', text: 'localStorage.setItem(KEY, v)', why: 'browser storage write' } ];
	const flat = [
		{ name: 'sgs/form', attributes: {}, innerBlocks: [ { name: 'sgs/form-step' } ], ref: 'form' },
		{ name: 'sgs/form-step', attributes: {}, innerBlocks: [], ref: 'step' },
		{ name: 'sgs/form-review', attributes: {}, innerBlocks: [], ref: 'review' },
		{ name: 'sgs/button', attributes: {}, innerBlocks: [], ref: 'btn' },
	];
	const nodes = flat.map( ( n, i ) => ( { index: i, name: n.name, targets: [ { id: `${ i }:`, slot: '', ...( 'sgs/button' === n.name ? { finder: { tpl: 'Apply/send' } } : {} ) } ] } ) );
	// The review step's card, its heading and the draft's word for an unanswered question, as the step reader keeps them on the form.
	Object.assign( nodes[ 0 ], { parts: { review: { 1440: { card: { box: {}, text: {} }, heading: { words: 'Check and submit', box: {}, text: {} } } } }, unanswered: 'Not given' } );
	nodes[ 2 ].parent = 0;
	const out = formWrites( { rawSnapshot: null, nodes, flat, refOf: ( n ) => n.ref, reads: { widths: { 1440: {} } }, facts: FACTS, flags, db, component: 'Apply', idxFor: () => null } );
	const written = new Set( out.writes.map( ( w ) => `${ w.block }.${ w.attr }` ) );
	// The sent view's settings (lib/fill-form-sent.mjs): a form with no steps whose draft shows a view in the form's place, once
	// with a Lucide icon and once with an icon of its own.
	const look = { width: 54, color: 'rgb(30, 42, 60)', 'background-color': 'rgb(216, 202, 80)', 'font-family': 'Inter, sans-serif', 'font-size': '28px', 'font-weight': '800', 'line-height': '42px', 'letter-spacing': '1px', 'text-align': 'left', 'border-bottom-width': '2px', 'border-bottom-style': 'solid', 'border-bottom-color': 'rgb(216, 202, 80)', above: 12, turn: -8, height: 40, 'max-width': '460px', 'box-shadow': 'rgb(30, 42, 60) 5px 5px 0px 0px', 'text-decoration-line': 'underline', ...Object.fromEntries( [ 'top-left', 'top-right', 'bottom-right', 'bottom-left' ].map( ( c ) => [ `border-${ c }-radius`, '30px' ] ) ) };
	const part = ( n, text ) => ( { n, pieces: [ text ], look } );
	for ( const markup of [ '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M20 6 9 17l-5-5"/></svg>', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M3 3h7v9H3z"/></svg>' ] ) {
		const read = { heading: part( '1', 'Sent' ), paragraphs: [ part( '2', 'Thank you.' ) ], reset: part( '3', 'Send another' ), icon: { markup, colour: look.color, look }, panel: { look } };
		const view = { replaces: true, views: { desktop: read }, words: {}, hovers: { 3: 'color: #000000' } };
		const sent = formWrites( { rawSnapshot: null, nodes: [ { index: 0, name: 'sgs/form', targets: [ { id: '0:', slot: '' } ] } ], flat: [ { name: 'sgs/form', attributes: {}, innerBlocks: [], ref: 'sent' } ], refOf: ( n ) => n.ref, reads: { widths: { 1440: {} } }, facts: { elements: {} }, db, component: 'Apply', idxFor: () => null, sentViews: new Map( [ [ 0, view ] ] ) } );
		sent.writes.forEach( ( w ) => written.add( `${ w.block }.${ w.attr }` ) );
	}
	// A view whose icon sits in a square box.
	const square = { ...look, ...Object.fromEntries( [ 'top-left', 'top-right', 'bottom-right', 'bottom-left' ].map( ( c ) => [ `border-${ c }-radius`, '6px' ] ) ) };
	// A view that hides what sat beside the form, and a kept form whose message shares its button's line.
	for ( const view of [ { replaces: true, hidesBeside: true, views: { desktop: { heading: part( '1', 'Sent' ), paragraphs: [] } } }, { replaces: true, views: { desktop: { heading: part( '1', 'Sent' ), paragraphs: [], icon: { markup: lucideMarkup( 'check' ), colour: look.color, look: square } } } }, { replaces: false, views: { desktop: { paragraphs: [ part( '2', 'Thank you.' ) ], beside: true } } } ] ) {
		const sent = formWrites( { rawSnapshot: null, nodes: [ { index: 0, name: 'sgs/form', targets: [ { id: '0:', slot: '' } ] } ], flat: [ { name: 'sgs/form', attributes: {}, innerBlocks: [], ref: 'sent' } ], refOf: ( n ) => n.ref, reads: { widths: { 1440: {} } }, facts: { elements: {} }, db, component: 'Apply', idxFor: () => null, sentViews: new Map( [ [ 0, { words: {}, hovers: {}, ...view } ] ] ) } );
		sent.writes.forEach( ( w ) => written.add( `${ w.block }.${ w.attr }` ) );
	}
	// The form's button words come from the draft's Next and Back buttons (lib/fill-form-buttons.mjs::stepButtonLabels).
	const str = ( v ) => ( { 1440: { v: [ { t: 'string', v } ] } } );
	const button = ( key, words, onClick, holes = {} ) => ( {
		template: { key, tag: 'button', realTag: 'button', attrs: { type: 'button', onClick: `{{ ${ onClick } }}` }, words, inFor: false, membership: { scFor: [] }, holes: Object.keys( holes ).map( ( p, i ) => ( { id: `text#${ i }`, where: 'text', path: p, expr: p } ) ) },
		logic: { holes: Object.fromEntries( Object.values( holes ).map( ( r, i ) => [ `text#${ i }`, r ] ) ) },
	} );
	const els = [ button( 'Apply/85', '{{ nextLabel }}', 'next', { nextLabel: str( 'Continue' ) } ), button( 'Apply/81', 'Back', 'back' ) ];
	const idx = parseLogic( "class C { get schema() { return []; } renderVals() { const step = this.state.step; const S = this.schema, isReview = step === S.length - 1; return { nextLabel: isReview ? 'Send' : 'Continue' }; } }" );
	const rules = { next: { words: { patterns: [ '^(?:next|continue)$' ], flags: 'i' }, handlers: { patterns: [ '^next$' ] } }, back: { words: { patterns: [ '^back$' ], flags: 'i' }, handlers: { patterns: [ '^back$' ] } } };
	const { labels } = stepButtonLabels( { facts: { elements: Object.fromEntries( els.map( ( e ) => [ e.template.key, e ] ) ) }, component: 'Apply', idx, rules } );
	assert.equal( labels.submitLabel, 'Send', 'the Next button that reads Send on the last step gives the form its submitLabel' );
	stepButtonWrites( { labels, def: () => ( {} ) } ).writes.forEach( ( w ) => written.add( `sgs/form.${ w.attr }` ) );
	// The form's own chrome comes from the words the skeleton kept of the draft's absorbed parts (lib/fill-form-buttons.mjs::chromeWrites).
	chromeWrites( { chrome: { progressFill: 'completed', count: 'Page 1 of 2', saved: 'Autosaved', savedOther: 'Kept', note: 'Takes 5 minutes', submit: 'Send', sending: 'Sending…' }, total: 2, def: () => ( {} ) } ).writes.forEach( ( w ) => written.add( `sgs/form.${ w.attr }` ) );
	// A ticked passed step, a counter naming its step on a phone, and buttons that keep their width there.
	chromeWrites( { chrome: { submitNarrow: 'left', nextNarrow: 'full', navRow: { sideBySide: true, nextFills: true }, pills: { background: 'gold', colour: 'slate', completed: 'slate', active: 'slate' }, counter: { wide: 'Step 2 of 4', narrow: 'Step 2 of 4: You', name: 'You' }, ring: '2px' }, total: 4, def: () => ( {} ) } ).writes.forEach( ( w ) => written.add( `sgs/form.${ w.attr }` ) );
	assert.deepEqual( chromeWrites( { chrome: { ring: '3px' }, total: 4, def: () => ( {} ) } ).writes.filter( ( w ) => 'stepNumberActiveBorderWidth' === w.attr ), [], 'the ring the block draws already is not written' );
	// A Submit button that is a direct child of the form gives its `submitAlign` from where the draft draws it (lib/form-submit-align.mjs::submitAlignOf).
	chromeWrites( { chrome: { submitPlace: { 375: 'centre', 768: 'centre', 1440: 'centre' } }, total: 1, def: () => ( { default: '', enum: [ '', 'start', 'center', 'end', 'space-between' ] } ) } ).writes.forEach( ( w ) => written.add( `sgs/form.${ w.attr }` ) );
	// The form's button icon comes from the draft's Submit button (lib/fill-form-buttons.mjs::submitIconWrites): a Lucide icon, or a drawing of the client's own.
	const icon = ( markup, o ) => submitIconWrites( { snap: { svg: { markup }, stroke: { width: o.width, size: [ o.size, o.size ] }, styles: { 'column-gap': o.gap } }, def: () => ( {} ) } ).writes.forEach( ( w ) => written.add( `sgs/form.${ w.attr }` ) );
	icon( lucideMarkup( 'arrow-right' ), { width: 2, size: 20, gap: '6px' } );
	icon( '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>', { width: 2.2, size: 18, gap: '10px' } );
	const claimed = Object.entries( FORM_BLOCK_SETTINGS ).flatMap( ( [ block, list ] ) => list.map( ( a ) => `${ block }.${ a }` ) );
	assert.deepEqual( claimed.filter( ( c ) => ! written.has( c ) ), [], 'a claimed setting the form pass never writes' );
} );

const lucideMarkup = ( name ) => {
	const m = new RegExp( `'${ name }'\\s*=>\\s*'(?:<!--.*?-->)?(<svg.*?</svg>)'`, 's' ).exec( fs.readFileSync( LUCIDE_FILE, 'utf8' ) );
	return m[ 1 ].replace( /<(path|circle|rect|line|polyline|polygon|ellipse)\b/g, '<$1 fill="none" stroke="currentColor" stroke-width="2px" stroke-linecap="round" stroke-linejoin="round"' ).replace( / class="[^"]*"/g, '' );
};
const WHATSAPP = JSON.parse( fs.readFileSync( BRAND_FILE, 'utf8' ) ).brands.find( ( b ) => 'whatsapp' === b.slug ).glyph.svg;

test( 'every ICON_SETTINGS name is written by iconDecisions for some draft mark', () => {
	const schema = { iconSource: {}, iconName: {}, brandName: {}, iconSvg: {}, iconFill: {}, iconPosition: { enum: [ 'before', 'after' ], default: 'before' } };
	const written = new Set();
	const run = ( svg ) => iconDecisions( { svg, schema } ).writes.forEach( ( w ) => written.add( w.attr ) );
	run( { markup: lucideMarkup( 'activity' ), position: 'after' } );
	run( { markup: WHATSAPP } );
	run( { markup: '<svg viewBox="0 0 24 24"><path d="M2 2h20v20H2z" fill="#123456" stroke="none"/></svg>' } );
	assert.deepEqual( missing( ICON_SETTINGS, written ), [], 'a claimed setting the icon writer never writes' );
	assert.deepEqual( iconSettings( schema ), ICON_SETTINGS );
} );

// A skeleton fixture: one block per case, the facts read from it by the real loader.
const SK = {
	blocks: blocks( 'sgs/shell', 'sgs/root', 'sgs/responsive-logo', 'sgs/business-info', 'sgs/plain', 'sgs/navlike' ),
	block_attributes: [
		attr( 'sgs/shell', 'tagName', 'string', { enum_values: '["div","section"]' } ), attr( 'sgs/shell', 'layout', 'string', { enum_values: '["stack","flex"]' } ),
		attr( 'sgs/root', 'layout', 'string', { enum_values: '["stack","flex"]' } ),
		attr( 'sgs/responsive-logo', 'logoSource', 'object' ),
		attr( 'sgs/business-info', 'displayType', 'string', { enum_values: '["copyright","phone"]' } ), attr( 'sgs/business-info', 'copyrightPrefix', 'string' ), attr( 'sgs/business-info', 'label', 'string', { role: 'text-content' } ),
		attr( 'sgs/plain', 'heading', 'string', { role: 'text-content' } ), attr( 'sgs/plain', 'url', 'string', { role: 'link-href' } ), attr( 'sgs/plain', 'linkTarget', 'string' ),
		attr( 'sgs/navlike', 'ref', 'integer' ),
	],
	block_composition: [
		{ block_slug: 'sgs/shell', composition_role: 'wrapper-shell' }, { block_slug: 'sgs/root', composition_role: 'section-root' },
		{ block_slug: 'sgs/responsive-logo', composition_role: 'leaf' }, { block_slug: 'sgs/business-info', composition_role: 'leaf' }, { block_slug: 'sgs/plain', composition_role: 'leaf' }, { block_slug: 'sgs/navlike', composition_role: 'leaf' },
	],
	block_capabilities: [ { block_slug: 'sgs/responsive-logo', capability: 'logo' } ],
};
test( 'every setting skeletonSettings claims is written by contentAttrs or carriedAttrs', () => {
	const db = openDb( fixtureDb( SK ) );
	const facts = loadFacts( { db, client: '' } );
	const e = { key: 'k', tag: 'nav', words: 'Hello', display: 'flex', flexDirection: 'column', attrs: { href: '/x', target: '_blank' } };
	// The element is the surface's one top-level navigation group, so a menu block's ref is bound to its group.
	const m = { words: ( x ) => x.words ?? '', textWithBreaks: ( x ) => x.words ?? '', ownWords: ( x ) => x.words ?? '', blockKids: () => [], els: [ e ], byKey: { k: e } };
	const carried = { logo: () => ( { id: 5, asset: 'logo.png', url: 'https://t.test/logo.png' } ), menu: () => 9 };
	const { contentAttrs, carriedAttrs } = makeContent( { m, facts, view: 1440, carried, surfaceKind: 'header', siteLink: ( href ) => ( { kind: 'url', value: href } ) } );
		const writes = ( block, top = {} ) => new Set( [ ...Object.keys( contentAttrs( block, e, top ).a ), ...Object.keys( carriedAttrs( block, e ).attrs ) ] );
	// Each block is driven as a plain element and, for the Site Info block, as a Site Info line too: a claim holds when some input writes it.
	const cases = [ [ 'sgs/shell', [ {} ] ], [ 'sgs/root', [ {} ] ], [ 'sgs/responsive-logo', [ {} ] ], [ 'sgs/business-info', [ {}, { siteInfoKind: 'copyright' } ] ], [ 'sgs/plain', [ {} ] ], [ 'sgs/navlike', [ {} ] ] ];
	const claimedAll = [];
	for ( const [ block, tops ] of cases ) {
		const s = skeletonSettings( facts, block );
		const claimed = [ s.text, s.link, ...s.others ].filter( Boolean );
		claimedAll.push( ...claimed );
		const w = new Set( tops.flatMap( ( top ) => [ ...writes( block, top ) ] ) );
		assert.deepEqual( claimed.filter( ( a ) => ! w.has( a ) ), [], `${ block }: a claimed setting the skeleton writer never writes` );
	}
	for ( const a of [ 'tagName', 'layout', 'logoSource', 'displayType', 'copyrightPrefix', 'heading', 'url', 'linkTarget', 'ref' ] ) {
		assert.ok( claimedAll.includes( a ), `${ a } is claimed by some fixture block` );
	}
} );
