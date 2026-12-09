// A form on a page is a link to its saved form (Spec 48 FR-48-57, §3.3 reference blocks; lib/skeleton-form-link.mjs). A planted
// fact record holds a page, the form record that sits on it (its root is the draft's condition around the <form>) and a second
// form record on another page that shares the same root template (an inline form repeated for several pages). The page
// proposal holds one linked `sgs/form` where its form is, with no children and no draft link, and the form's own proposal is
// still its tree. Each test fails against code that leaves the page's form inline.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { recordView, surfaceContext } from '../lib/skeleton-record.mjs';
import { formLinksOf, linkedFormOf } from '../lib/skeleton-form-link.mjs';
import { skeletonProblems } from '../lib/fill-skeleton.mjs';
import { lintSkeleton } from '../lint.mjs';

const db = openDb();
const REFS = { 'sgs/form': { kind: 'linked', flag: 'formIsLinked', key: 'formId' }, 'sgs/modal': { kind: 'frame', key: 'modalRef' } };
const BOX = { 375: { x: 0, y: 0, w: 300, h: 40 }, 768: { x: 0, y: 0, w: 300, h: 40 }, 1440: { x: 0, y: 0, w: 300, h: 40 } };
const SHOWN = { 375: true, 768: true, 1440: true };

const tplOf = ( key ) => Number( /\/(\d+)#/.exec( key )[ 1 ] );
const el = ( key, parentKey, tag, words, x = {} ) => ( { key, parentKey, depth: x.depth ?? 1, tag, template: 'Root', tpl: tplOf( key ), attrs: x.attrs || {}, words, allText: words, membership: [], srcTag: tag, srcOwnText: words, snippet: `<${ tag } data-dc-tpl="${ tplOf( key ) }">${ words }</${ tag }>`, box: x.box || BOX, visible: SHOWN, display: 'block', flexDirection: 'row', screenshots: {} } );
const STACK = ( y ) => Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { x: 0, y, w: 300, h: 40 } ] ) );
const input = ( key, parentKey, type = 'text' ) => el( key, parentKey, 'input', '', { depth: 3, attrs: { type, name: key, required: '' } } );

// The page: main > h1, div > (a condition) > form > two inputs and a button.
const inventory = () => ( {
	generated: 'x', source: 'planted', root: 'main', keyFormat: 'x', checks: { duplicateKeys: 0 },
	elements: [
		el( 'Root/1#0', null, 'main', '', { depth: 0 } ),
		el( 'Root/2#0', 'Root/1#0', 'h1', 'Contact us' ),
		el( 'Root/3#0', 'Root/1#0', 'div', '' ),
		el( 'Root/6#0', 'Root/3#0', 'form', '', { depth: 2 } ),
		input( 'Root/7#0', 'Root/6#0' ),
		input( 'Root/8#0', 'Root/6#0', 'email' ),
		el( 'Root/9#0', 'Root/6#0', 'button', 'Send', { depth: 3, attrs: { type: 'submit' } } ),
	],
} );

const tpl = ( tag, parent, realParent, chain ) => ( { realTag: tag, attrs: {}, style: { static: [], holes: [] }, holes: [], membership: { scIf: [], scFor: [] }, parent, realParent, parentChain: chain } );
const entry = ( tag, parent, realParent, chain, surfaces = [] ) => ( { template: tpl( tag, parent, realParent, chain ), surfaces, logic: { holes: {} } } );
const RECORD = ( { formParent = 'S-1', extra = {} } = {} ) => ( {
	surfaces: {
		'S-1': { id: 'S-1', kind: 'page', name: 'Contact us', dc: 'Site', parent: null, roots: [ 'Site/1' ], parts: [] },
		'S-2': { id: 'S-2', kind: 'form', name: 'Enquiry', dc: 'Site', parent: formParent, roots: [ 'Site/4', 'Site/5' ], parts: [] },
		'S-3': { id: 'S-3', kind: 'form', name: 'Newsletter', dc: 'Site', parent: 'S-9', roots: [ 'Site/4', 'Site/5' ], parts: [] },
		...extra,
	},
	elements: {
		'Site/1': entry( 'main', null, null, [] ),
		'Site/2': entry( 'h1', 'Site/1', 'Site/1', [ 'Site/1' ] ),
		'Site/3': entry( 'div', 'Site/1', 'Site/1', [ 'Site/1' ] ),
		'Site/4': entry( 'sc-if', 'Site/3', 'Site/3', [ 'Site/3', 'Site/1' ] ),
		'Site/5': entry( 'sc-if', 'Site/4', 'Site/3', [ 'Site/4', 'Site/3', 'Site/1' ] ),
		'Site/6': entry( 'form', 'Site/5', 'Site/3', [ 'Site/5', 'Site/4', 'Site/3', 'Site/1' ] ),
		'Site/7': entry( 'input', 'Site/6', 'Site/6', [ 'Site/6' ] ),
		'Site/8': entry( 'input', 'Site/6', 'Site/6', [ 'Site/6' ] ),
		'Site/9': entry( 'button', 'Site/6', 'Site/6', [ 'Site/6' ] ),
	},
} );
const LINKS = [ { recordId: 'S-2', slug: 'enquiry', block: 'sgs/form' }, { recordId: 'S-3', slug: 'newsletter', block: 'sgs/form' } ];

const nodes = ( list ) => list.flatMap( ( n ) => [ n, ...nodes( n.innerBlocks || [] ) ] );
const facts = () => loadFacts( { db, client: 'eye-care-ward-end', repo: new URL( '../../..', import.meta.url ).pathname.replace( /^\/([A-Za-z]:)/, '$1' ), siteName: 'Planted' } );
const propose = ( o = {} ) => proposeSkeleton( { inventory: inventory(), facts: facts(), surface: 'contact', surfaceKind: 'page', surfaceName: 'Contact us', db, rootComponent: 'Site', factRecord: RECORD(), formLinks: LINKS, openers: {}, ...o } );

test( 'formLinksOf takes the form entries a manifest provides, by the record id of their intake skeleton', () => {
	const surfaces = {
		'form-enquiry': { intakeSurface: 'contact-enquiry', provides: [ 'sgs/form:enquiry' ] },
		'form-newsletter': { intakeSurface: 'inline-form-newsletter', provides: [ 'sgs/form:newsletter' ] },
		header: { intakeSurface: 'sticky-header', provides: [ 'core/template-part:header' ] },
		'form-nowhere': { provides: [ 'sgs/form:nowhere' ] },
		'modal-x': { intakeSurface: 'modal-x', provides: [ 'sgs/modal:x' ] },
	};
	const intake = { skeletons: { 'contact-enquiry': { id: 'S-2' }, 'inline-form-newsletter': { id: 'S-3' }, 'sticky-header': { id: 'S-7' }, 'modal-x': { id: 'S-8' } } };
	assert.deepEqual( formLinksOf( { surfaces, intake, refs: REFS } ), LINKS );
} );

// The 9 December Mama's clone: the page map no longer holds the build-your-box choice flow (a pick builder stays on its page),
// but surfaces.json kept its entry, so the home page linked a flow the site run never builds and showed its "not available"
// notice. A page links only the saved forms and flows the page map holds.
test( 'MUST FAIL: a manifest entry whose row the page map dropped is never linked from a page; the rows the map holds still are', async () => {
	const fs = await import( 'node:fs' );
	const os = await import( 'node:os' );
	const path = await import( 'node:path' );
	const { formLinksFor } = await import( '../lib/skeleton-form-link.mjs' );
	const repo = fs.mkdtempSync( path.join( os.tmpdir(), 'cr-form-link-map-' ) );
	const build = path.join( repo, 'sites', 'acme', 'build' );
	fs.mkdirSync( path.join( build, 'intake' ), { recursive: true } );
	const surfaces = {
		'form-enquiry': { intakeSurface: 'contact-enquiry', provides: [ 'sgs/form:enquiry' ] },
		'flow-choice-flow-build': { intakeSurface: 'build-your-box', provides: [ 'sgs/choice-flow:choice-flow-build' ] },
	};
	fs.writeFileSync( path.join( build, 'surfaces.json' ), JSON.stringify( surfaces ) );
	fs.writeFileSync( path.join( build, 'intake', 'intake.json' ), JSON.stringify( { skeletons: { 'contact-enquiry': { id: 'S-2' }, 'build-your-box': { id: 'S-8' } } } ) );
	const refs = { ...REFS, 'sgs/choice-flow': { kind: 'linked', flag: 'flowIsLinked', key: 'flowId' } };
	const write = ( rows ) => fs.writeFileSync( path.join( build, 'page-map.json' ), JSON.stringify( rows ) );
	write( [ { postType: 'page', slug: 'home', id: 2 }, { postType: 'sgs_form', slug: 'enquiry', id: 7 } ] );
	assert.deepEqual( formLinksFor( { repo, client: 'acme', refs } ), [ { recordId: 'S-2', slug: 'enquiry', block: 'sgs/form' } ], 'the flow the page map dropped is not linked' );
	write( [ { postType: 'page', slug: 'home', id: 2 }, { postType: 'sgs_form', slug: 'enquiry', id: 7 }, { postType: 'sgs_choice_flow', slug: 'choice-flow-build', id: 9 } ] );
	assert.deepEqual( formLinksFor( { repo, client: 'acme', refs } ).map( ( l ) => l.slug ), [ 'enquiry', 'choice-flow-build' ], 'negative control: a flow the page map holds is linked' );
	assert.deepEqual( formLinksOf( { surfaces, intake: { skeletons: { 'contact-enquiry': { id: 'S-2' }, 'build-your-box': { id: 'S-8' } } }, refs } ).map( ( l ) => l.slug ), [ 'enquiry', 'choice-flow-build' ], 'negative control: with no page map named, every entry is taken' );
	fs.rmSync( repo, { recursive: true, force: true } );
} );

test( 'the form root on a page is the draft element under the innermost root of the form record that sits on that page', () => {
	const view = recordView( RECORD(), { rootComponent: 'Site' } );
	const scope = surfaceContext( view, { kind: 'page', name: 'Contact us' } );
	const of = linkedFormOf( { view, scope, links: LINKS, refs: REFS, els: inventory().elements, rule: { block: 'sgs/form' } } );
	const byKey = Object.fromEntries( inventory().elements.map( ( e ) => [ e.key, e ] ) );
	assert.deepEqual( of( byKey[ 'Root/6#0' ] ), { block: 'sgs/form', attributes: { formIsLinked: true, formId: 'enquiry' } } );
	for ( const k of [ 'Root/1#0', 'Root/2#0', 'Root/3#0', 'Root/7#0', 'Root/9#0' ] ) {
		assert.equal( of( byKey[ k ] ), null, k );
	}
} );

test( 'a form record on another page, a form surface and a page with no record link nothing', () => {
	const els = inventory().elements;
	const view = ( rec ) => recordView( rec, { rootComponent: 'Site' } );
	const call = ( rec, o ) => {
		const v = view( rec );
		return linkedFormOf( { view: v, scope: surfaceContext( v, { kind: o.kind ?? 'page', name: o.name ?? 'Contact us' } ), links: LINKS, refs: REFS, els, rule: { block: 'sgs/form' } } )( els[ 3 ] );
	};
	assert.equal( call( RECORD( { formParent: 'S-9' } ), {} ), null );
	assert.equal( call( RECORD(), { kind: 'form', name: 'Enquiry' } ), null );
	assert.equal( call( { surfaces: {}, elements: {} }, {} ), null );
} );

test( 'a block that is not a linked reference block is never a link', () => {
	const view = recordView( RECORD(), { rootComponent: 'Site' } );
	const scope = surfaceContext( view, { kind: 'page', name: 'Contact us' } );
	const els = inventory().elements;
	const of = linkedFormOf( { view, scope, links: [ { recordId: 'S-2', slug: 'enquiry', block: 'sgs/modal' } ], refs: REFS, els, rule: { block: 'sgs/form' } } );
	assert.equal( of( els[ 3 ] ), null );
} );

test( 'a page proposal holds the form as one linked sgs/form with no children and no draft link, and its fields are absorbed', () => {
	const r = propose();
	const forms = nodes( r.skeleton ).filter( ( n ) => 'sgs/form' === n.name );
	assert.equal( forms.length, 1 );
	assert.deepEqual( forms[ 0 ].attributes, { formIsLinked: true, formId: 'enquiry' } );
	assert.deepEqual( forms[ 0 ].innerBlocks, [] );
	assert.equal( forms[ 0 ].draftRef, undefined );
	assert.equal( forms[ 0 ].draftSlots, undefined );
	assert.equal( nodes( r.skeleton ).filter( ( n ) => /^sgs\/form-field-/.test( n.name ) ).length, 0 );
	assert.equal( nodes( r.skeleton ).some( ( n ) => 'sgs/button' === n.name && 'Send' === n.attributes?.text ), false );
	const row = ( key ) => r.proposal.rows.find( ( x ) => x.key === key );
	assert.equal( row( 'Root/6#0' ).block, 'sgs/form' );
	for ( const k of [ 'Root/7#0', 'Root/8#0', 'Root/9#0' ] ) {
		assert.equal( row( k ).action, 'absorbed', k );
		assert.equal( row( k ).into, 'Root/6#0', k );
	}
	assert.deepEqual( [ ...skeletonProblems( r.skeleton ), ...lintSkeleton( r.skeleton, db ) ], [] );
	assert.deepEqual( r.problems, [] );
} );

test( 'the same page with no form link keeps the fields inline, so the link is what removed them', () => {
	const r = propose( { formLinks: [] } );
	assert.ok( nodes( r.skeleton ).filter( ( n ) => /^sgs\/form-field-/.test( n.name ) ).length >= 2 );
} );

test( 'the form surface is still its own tree: a form host with its fields, never a link', () => {
	const form = inventory();
	form.elements = form.elements.slice( 3 ).map( ( e, i ) => ( 0 === i ? { ...e, depth: 0, parentKey: null } : { ...e, depth: e.depth - 2 } ) );
	const r = propose( { inventory: form, surface: 'form-enquiry', surfaceKind: 'form', surfaceName: 'Enquiry' } );
	const root = r.skeleton[ 0 ];
	assert.equal( root.name, 'sgs/form' );
	assert.equal( root.attributes.formIsLinked, undefined );
	assert.deepEqual( root.innerBlocks.map( ( n ) => n.name ).filter( ( n ) => /^sgs\/form-field-/.test( n ) ), [ 'sgs/form-field-text', 'sgs/form-field-email' ] );
} );

// RC11 (lib/skeleton-form-element.mjs::formElement): the form record's first element is a grid of the form card (its fields and
// button) and an aside shown beside the card. On the page the card is the linked form and the grid and aside are the page's own;
// on the form surface the grid is unwrapped and the aside removed, so the saved form holds only the card.
const CARD = Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { x: 0, y: 0, w: 600, h: 400 } ] ) );
const ASIDE = Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { x: 640, y: 0, w: 340, h: 200 } ] ) );
const gridInventory = () => ( {
	generated: 'x', source: 'planted', root: 'main', keyFormat: 'x', checks: { duplicateKeys: 0 },
	elements: [
		el( 'Root/1#0', null, 'main', '', { depth: 0 } ),
		el( 'Root/2#0', 'Root/1#0', 'h1', 'Contact us' ),
		el( 'Root/3#0', 'Root/1#0', 'div', '' ),
		el( 'Root/6#0', 'Root/3#0', 'div', '', { depth: 2 } ),
		el( 'Root/11#0', 'Root/6#0', 'div', '', { depth: 3, box: CARD } ),
		{ ...input( 'Root/7#0', 'Root/11#0' ), depth: 4 },
		{ ...input( 'Root/8#0', 'Root/11#0', 'email' ), depth: 4 },
		el( 'Root/9#0', 'Root/11#0', 'button', 'Send', { depth: 4, attrs: { type: 'submit' } } ),
		el( 'Root/12#0', 'Root/6#0', 'aside', 'Call us on 0121 000 0000', { depth: 3, box: ASIDE } ),
	],
} );
const gridRecord = () => {
	const rec = divRecord();
	Object.assign( rec.elements, {
		'Site/11': entry( 'div', 'Site/6', 'Site/6', [ 'Site/6' ] ),
		'Site/12': entry( 'aside', 'Site/6', 'Site/6', [ 'Site/6' ] ),
		'Site/7': entry( 'input', 'Site/11', 'Site/11', [ 'Site/11', 'Site/6' ] ),
		'Site/8': entry( 'input', 'Site/11', 'Site/11', [ 'Site/11', 'Site/6' ] ),
		'Site/9': entry( 'button', 'Site/11', 'Site/11', [ 'Site/11', 'Site/6' ] ),
	} );
	return rec;
};

test( 'MUST FAIL: on the page, the card in a grid beside an aside is the linked form; the grid and the aside stay the page\'s own', () => {
	const r = propose( { inventory: gridInventory(), factRecord: gridRecord() } );
	const row = ( key ) => r.proposal.rows.find( ( x ) => x.key === key );
	const forms = nodes( r.skeleton ).filter( ( n ) => 'sgs/form' === n.name );
	assert.equal( forms.length, 1 );
	assert.deepEqual( forms[ 0 ].attributes, { formIsLinked: true, formId: 'enquiry' } );
	assert.equal( row( 'Root/11#0' ).block, 'sgs/form', 'the card is the linked form' );
	assert.notEqual( row( 'Root/6#0' ).action, 'remove', 'the grid is the page\'s layout' );
	assert.notEqual( row( 'Root/12#0' ).action, 'remove', 'the aside is the page\'s' );
	assert.notEqual( row( 'Root/12#0' ).action, 'absorbed', 'the aside is not inside the saved form' );
	assert.ok( /Call us/.test( JSON.stringify( r.skeleton ) ), 'the aside is drawn on the page' );
} );

test( 'NEGATIVE: on the page, an aside stacked below the card (never beside it) is the form\'s own: the grid is the linked form, the aside goes with it', () => {
	const inv = gridInventory();
	inv.elements = inv.elements.map( ( e ) => ( 'Root/12#0' === e.key ? { ...e, box: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { x: 0, y: 420, w: 600, h: 200 } ] ) ) } : e ) );
	const r = propose( { inventory: inv, factRecord: gridRecord() } );
	const row = ( key ) => r.proposal.rows.find( ( x ) => x.key === key );
	const forms = nodes( r.skeleton ).filter( ( n ) => 'sgs/form' === n.name );
	assert.equal( forms.length, 1 );
	assert.deepEqual( forms[ 0 ].attributes, { formIsLinked: true, formId: 'enquiry' } );
	assert.equal( row( 'Root/6#0' ).block, 'sgs/form', 'the grid is the linked form' );
	assert.equal( row( 'Root/11#0' ).action, 'absorbed' );
	assert.deepEqual( [ row( 'Root/12#0' ).action, row( 'Root/12#0' ).into ], [ 'absorbed', 'Root/6#0' ], 'the aside goes into the saved form' );
	assert.equal( /Call us/.test( JSON.stringify( r.skeleton ) ), false, 'the page draws no aside of its own' );
} );

test( 'MUST FAIL: on the form surface, the grid is unwrapped and the aside removed, so the saved form\'s root is the card', () => {
	const inv = gridInventory();
	inv.elements = inv.elements.slice( 3 ).map( ( e, i ) => ( 0 === i ? { ...e, depth: 0, parentKey: null } : { ...e, depth: e.depth - 2 } ) );
	const r = propose( { inventory: inv, surface: 'form-enquiry', surfaceKind: 'form', surfaceName: 'Enquiry', factRecord: gridRecord() } );
	const row = ( key ) => r.proposal.rows.find( ( x ) => x.key === key );
	assert.equal( row( 'Root/6#0' ).action, 'unwrap' );
	assert.equal( row( 'Root/12#0' ).action, 'remove' );
	assert.equal( r.skeleton.length, 1 );
	assert.equal( r.skeleton[ 0 ].name, 'sgs/form' );
	assert.equal( r.skeleton[ 0 ].draftRef?.tpl, 'Root/11#0' );
	assert.equal( /Call us/.test( JSON.stringify( r.skeleton ) ), false );
	// Negative control: the aside stacked below the card (never beside it) leaves the grid the form, aside and all.
	const stacked = { ...inv, elements: inv.elements.map( ( e ) => ( 'Root/12#0' === e.key ? { ...e, box: Object.fromEntries( [ 375, 768, 1440 ].map( ( w ) => [ w, { x: 0, y: 420, w: 600, h: 200 } ] ) ) } : e ) ) };
	const s = propose( { inventory: stacked, surface: 'form-enquiry', surfaceKind: 'form', surfaceName: 'Enquiry', factRecord: gridRecord() } );
	assert.equal( s.skeleton[ 0 ].name, 'sgs/form' );
	assert.equal( s.skeleton[ 0 ].draftRef?.tpl, 'Root/6#0' );
	assert.notEqual( s.proposal.rows.find( ( x ) => x.key === 'Root/12#0' ).action, 'remove' );
} );

test( 'two draft elements under the form root are one link: the second is dropped', () => {
	const inv = inventory();
	inv.elements.push( el( 'Root/10#0', 'Root/3#0', 'div', 'After the form', { depth: 2 } ) );
	const rec = RECORD();
	rec.elements[ 'Site/10' ] = entry( 'div', 'Site/5', 'Site/3', [ 'Site/5', 'Site/4', 'Site/3', 'Site/1' ] );
	const r = propose( { inventory: inv, factRecord: rec } );
	assert.equal( nodes( r.skeleton ).filter( ( n ) => 'sgs/form' === n.name ).length, 1 );
	assert.equal( r.proposal.rows.find( ( x ) => 'Root/10#0' === x.key ).action, 'remove' );
} );

// A form surface whose draft is a wizard drawn in a <div>: the surface root is the saved form's root block.
const wizard = () => {
	const inv = inventory();
	inv.elements = [
		{ ...el( 'Root/6#0', null, 'div', '', { depth: 0 } ) },
		el( 'Root/10#0', 'Root/6#0', 'h2', 'Step one', { depth: 1 } ),
		{ ...input( 'Root/7#0', 'Root/6#0' ), depth: 1 },
		{ ...input( 'Root/8#0', 'Root/6#0', 'email' ), depth: 1 },
	];
	return inv;
};
const STEPS = [ { key: 'a', label: 'Business', fields: [ { name: 'a1' } ] }, { key: 'b', label: 'Contact', fields: [ { name: 'b1' } ] }, { key: 'r', label: 'Review', fields: [] } ];
const divRecord = () => {
	const rec = RECORD();
	rec.elements[ 'Site/6' ].template.realTag = 'div';
	return rec;
};
const withSchema = ( component ) => ( { ...divRecord(), logic: { statics: { [ component ]: { entries: [ { name: 'schema', kind: 'array', value: STEPS } ] } } } } );

test( 'the root of a form surface is the form block even when the draft draws it in a div', () => {
	const r = propose( { inventory: wizard(), surface: 'form-enquiry', surfaceKind: 'form', surfaceName: 'Enquiry', factRecord: divRecord() } );
	assert.equal( r.skeleton.length, 1 );
	assert.equal( r.skeleton[ 0 ].name, 'sgs/form' );
	assert.equal( nodes( r.skeleton ).filter( ( n ) => 'sgs/form' === n.name ).length, 1 );
	assert.equal( r.proposal.rows.find( ( x ) => 'Root/6#0' === x.key ).rule, 'formHost' );
} );

test( 'the root of a page is not made a form block because it holds fields', () => {
	const inv = wizard();
	const r = propose( { inventory: inv, surface: 'contact', surfaceKind: 'page', surfaceName: 'Contact us', formLinks: [], factRecord: divRecord() } );
	assert.notEqual( r.skeleton[ 0 ].name, 'sgs/form' );
} );

test( 'a form surface takes the steps of its own draft component, never another form\'s schema', () => {
	const own = propose( { inventory: wizard(), surface: 'form-enquiry', surfaceKind: 'form', surfaceName: 'Enquiry', factRecord: withSchema( 'Site' ) } );
	assert.deepEqual( own.skeleton[ 0 ].innerBlocks.filter( ( n ) => /^sgs\/form-(step|review)$/.test( n.name ) ).map( ( n ) => n.attributes.label ), [ 'Business', 'Contact', 'Review' ] );
	const other = propose( { inventory: wizard(), surface: 'form-enquiry', surfaceKind: 'form', surfaceName: 'Enquiry', factRecord: withSchema( 'SomeoneElse' ) } );
	assert.equal( other.skeleton[ 0 ].innerBlocks.some( ( n ) => /^sgs\/form-(step|review)$/.test( n.name ) ), false );
} );

// A choice flow on a page (Spec 43 FR-43-6, Spec 48 FR-48-57): its manifest entry provides `sgs/choice-flow:<slug>`, so the
// page holds one linked sgs/choice-flow where the flow's record root is, and the flow's own elements are absorbed.
const FLOW_REFS = { ...REFS, 'sgs/choice-flow': { kind: 'linked', flag: 'flowIsLinked', key: 'flowId' } };

test( 'MUST FAIL: a choice flow the manifest provides is placed on its page as one linked sgs/choice-flow', async () => {
	const { buildManifest } = await import( '../lib/manifest-build.mjs' );
	const flowRow = { postType: 'sgs_choice_flow', slug: 'choice-flow-build', title: 'Build', id: 7 };
	const { entries } = buildManifest( { client: 'acme', site: 'x-test', rows: [ flowRow ], records: [], target: { envFile: '.claude/secrets/x.env', envKey: 'X' }, entryFile: 'Site.dc.html', vocab: [] } );
	const surfaces = { 'flow-choice-flow-build': { ...entries[ 'flow-choice-flow-build' ], intakeSurface: 'build-your-flow' } };
	const links = formLinksOf( { surfaces, intake: { skeletons: { 'build-your-flow': { id: 'S-2' } } }, refs: FLOW_REFS } );
	assert.deepEqual( links, [ { recordId: 'S-2', slug: 'choice-flow-build', block: 'sgs/choice-flow' } ] );
	const r = propose( { formLinks: links, refs: FLOW_REFS } );
	const flows = nodes( r.skeleton ).filter( ( n ) => 'sgs/choice-flow' === n.name );
	assert.equal( flows.length, 1 );
	assert.deepEqual( flows[ 0 ].attributes, { flowIsLinked: true, flowId: 'choice-flow-build' } );
	assert.deepEqual( flows[ 0 ].innerBlocks, [] );
	assert.equal( flows[ 0 ].draftRef, undefined );
	assert.equal( nodes( r.skeleton ).filter( ( n ) => /^sgs\/form/.test( n.name ) ).length, 0, 'the flow\'s own elements are absorbed into the link' );
	assert.deepEqual( r.problems, [] );
} );

// rules.heroInner: the contact form sits inside the page's hero section (main > section > h1 + div > form). The form root is
// the form link's, never the hero's layout wrapper, so the page keeps its one linked form.
// The page of `inventory()` with a hero section around its content, and the form holding a heading and a wrapper div around its fields (the shape that made it a layout wrapper to the hero rule).
function heroPage() {
	const inv = inventory();
	const sect = el( 'Root/10#0', 'Root/1#0', 'section', '', { depth: 1 } );
	const els = [ inv.elements[ 0 ], sect, ...inv.elements.slice( 1 ).map( ( e ) => ( 'Root/1#0' === e.parentKey ? { ...e, parentKey: 'Root/10#0', depth: e.depth + 1 } : { ...e, depth: e.depth + 1 } ) ) ];
	els.push( el( 'Root/11#0', 'Root/6#0', 'h2', 'Or send me a message', { depth: 4, box: STACK( 0 ) } ), el( 'Root/12#0', 'Root/6#0', 'div', '', { depth: 4, box: STACK( 60 ) } ) );
	els.filter( ( e ) => 'Root/6#0' === e.parentKey ).forEach( ( e, i ) => { e.box = STACK( i * 60 ); } );
	const record = RECORD();
	record.elements[ 'Site/11' ] = entry( 'h2', 'Site/6', 'Site/6', [ 'Site/6' ] );
	record.elements[ 'Site/12' ] = entry( 'div', 'Site/6', 'Site/6', [ 'Site/6' ] );
	record.elements[ 'Site/10' ] = entry( 'section', 'Site/1', 'Site/1', [ 'Site/1' ] );
	return { inventory: { ...inv, elements: els }, factRecord: record };
}
const FORM_PARTS = [ 'Root/6#0', 'Root/7#0', 'Root/8#0', 'Root/9#0', 'Root/11#0', 'Root/12#0' ];

test( 'a form inside the hero section is the linked sgs/form, never the inner of the hero; the plain wrapper above it still unwraps; MUST FAIL on the unfixed heroInner', () => {
	const r = propose( heroPage() );
	const row = ( key ) => r.proposal.rows.find( ( x ) => x.key === key );
	assert.equal( row( 'Root/10#0' ).rule, 'hero' );
	assert.deepEqual( [ row( 'Root/6#0' ).rule, row( 'Root/6#0' ).block ], [ 'formLink', 'sgs/form' ] );
	assert.equal( nodes( r.skeleton ).filter( ( n ) => 'sgs/form' === n.name ).length, 1 );
	assert.equal( r.proposal.rows.filter( ( x ) => 'heroInner' === x.rule && FORM_PARTS.includes( x.key ) ).length, 0 );
	assert.equal( row( 'Root/3#0' ).rule, 'heroInner', 'negative control: a plain layout wrapper inside the hero still unwraps' );
} );

// A <form> the draft draws with no saved form behind it is still no layout wrapper of the hero: its own rule owns it.
test( 'a <form> inside the hero section with no saved form is never the inner of the hero; MUST FAIL without the <form> check', () => {
	const r = propose( { ...heroPage(), formLinks: [] } );
	assert.equal( r.proposal.rows.find( ( x ) => 'Root/10#0' === x.key ).rule, 'hero' );
	assert.equal( r.proposal.rows.filter( ( x ) => 'heroInner' === x.rule && FORM_PARTS.includes( x.key ) ).length, 0 );
	assert.equal( r.proposal.rows.find( ( x ) => 'Root/6#0' === x.key ).rule, 'formHost' );
	assert.equal( r.proposal.rows.find( ( x ) => 'Root/3#0' === x.key ).rule, 'heroInner', 'negative control: a plain layout wrapper inside the hero still unwraps' );
} );

// A form the draft draws in a <div> (no <form> element) is just as much the page's linked form.
test( 'a linked form drawn in a <div> inside the hero section is the linked sgs/form, never the inner of the hero; MUST FAIL without the linked-form check', () => {
	const page = heroPage();
	page.inventory.elements.find( ( e ) => 'Root/6#0' === e.key ).tag = 'div';
	page.factRecord.elements[ 'Site/6' ].template.realTag = 'div';
	const r = propose( page );
	const row = ( key ) => r.proposal.rows.find( ( x ) => x.key === key );
	assert.deepEqual( [ row( 'Root/6#0' ).rule, row( 'Root/6#0' ).block ], [ 'formLink', 'sgs/form' ] );
	assert.equal( r.proposal.rows.filter( ( x ) => 'heroInner' === x.rule && FORM_PARTS.includes( x.key ) ).length, 0 );
	assert.equal( row( 'Root/3#0' ).rule, 'heroInner', 'negative control: a plain layout wrapper inside the hero still unwraps' );
} );

// A form record whose root is the <form> element itself: the page's link stands on the <form>, never on its first child, and
// every element under it is absorbed.
test( 'a form record rooted on the <form> element links that element, not its first child; MUST FAIL on the first-child form', () => {
	const rec = RECORD( { extra: { 'S-2': { id: 'S-2', kind: 'form', name: 'Enquiry', dc: 'Site', parent: 'S-1', roots: [ 'Site/6' ], parts: [] } } } );
	const r = propose( { factRecord: rec } );
	const row = ( key ) => r.proposal.rows.find( ( x ) => x.key === key );
	assert.deepEqual( [ row( 'Root/6#0' ).rule, row( 'Root/6#0' ).block ], [ 'formLink', 'sgs/form' ] );
	for ( const k of [ 'Root/7#0', 'Root/8#0', 'Root/9#0' ] ) {
		assert.deepEqual( [ row( k ).rule, row( k ).action ], [ 'formLink', 'absorbed' ], k );
	}
	assert.equal( nodes( r.skeleton ).filter( ( n ) => 'sgs/form' === n.name ).length, 1 );
} );
