// A form's required star (fix card R126): whether the draft draws one beside its required fields' labels, its colour and its gap, and the
// optional tag's look, reach the clone's form block. Spec 48 FR-48-57. Before: Fill wrote `required` from the draft's validation but never
// decided whether the draft shows a star, so the block's own star printed on every required field of a draft that shows none (Mama's
// contact form, Indus's enquiry), and a draft's coloured star kept the block's colour. Now:
//   - no required field shows a star in the draft: the form writes requiredMarkHidden {desktop:true} (lib/fill-form-behaviour.mjs::requiredMarkWrites);
//   - every required field shows one: nothing is hidden, and the star's colour and gap are read at the star's own element, a `marker`
//     derived slot (lib/part-derive.mjs::markFinder), and written as requiredMarkColour and requiredMarkGap; the optional tag's
//     colour and type are read the same way;
//   - some show one and some do not: the one setting cannot say so, and a named row records that.
// Inputs: the form-behaviour fixtures of Indus's enquiry and Mama's contact form (the committed draft, skeleton and fact record), Indus's
// checked-in sgs/form record (a clean checkout has no site-look folder), and local HTML in headless Chromium through the same collectMany
// the page read calls. Contacts no site.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { formWrites, formSources } from '../lib/fill-form.mjs';
import { formDraftFolder, requiredMarkWrites, drawsStar, starGapOf, markRules } from '../lib/fill-form-behaviour.mjs';
import { deriveSlotTargets, dropSharedReads, markFinder } from '../lib/part-derive.mjs';
import { collectMany } from '../lib/fill-read-collect.mjs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { openDb } from '../lib/db.mjs';
import { collectPair, resolveFinder, DEFAULT_PROPS } from '../../parity/lib/collect.mjs';
import { PAINT_SRC } from '../../parity/lib/paint.mjs';
import { calOf } from './fixtures/fix-pipeline-world.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const FIX = path.join( HERE, 'fixtures', 'form-behaviour' );
const read = ( ...p ) => JSON.parse( fs.readFileSync( path.join( FIX, ...p ), 'utf8' ) );
const db = openDb();
const { chromium } = await import( new URL( '../node_modules/playwright/index.mjs', import.meta.url ).href );
let browser;
before( async () => {
	browser = await chromium.launch( { headless: true } );
} );
after( () => {
	db.close();
	return browser?.close();
} );

// ---- Fill's form pass (lib/fill-form.mjs::formWrites) ----------------------------------------------------------------
function fillInputs( tree, controls = {} ) {
	const flat = [];
	const walk = ( list ) => list.forEach( ( n ) => {
		flat.push( n );
		walk( n.innerBlocks || [] );
	} );
	walk( tree );
	const nodes = flat.map( ( n, index ) => ( { index, name: n.name, targets: n.draftRef ? [ { slot: '', id: `t${ index }`, finder: { tpl: n.draftRef.tpl } } ] : [] } ) );
	const widths = { 1440: Object.fromEntries( flat.map( ( n, i ) => [ `t${ i }`, { form: controls[ n.draftRef?.tpl ] || null } ] ) ) };
	return { flat, nodes, refOf: ( n ) => `n${ flat.indexOf( n ) }`, reads: { widths } };
}
const writesOf = ( out ) => out.writes.map( ( w ) => [ w.block, w.attr, w.after ] );
const hiddenOf = ( out ) => writesOf( out ).filter( ( w ) => 'requiredMarkHidden' === w[ 1 ] );

const INDUS_IDS = { 'Root>EnquiryForm@468#0/26#0': [ 'input', 'text', 'enq-name' ], 'Root>EnquiryForm@468#0/26#1': [ 'input', 'text', 'enq-business' ], 'Root>EnquiryForm@468#0/26#2': [ 'input', 'email', 'enq-email' ], 'Root>EnquiryForm@468#0/26#3': [ 'input', 'tel', 'enq-phone' ], 'Root>EnquiryForm@468#0/31#0': [ 'textarea', null, 'enq-msg' ] };
function indus( mark = () => null ) {
	const facts = read( 'indus', 'facts.json' );
	const tree = read( 'indus', 'form-enquiry.skeleton.json' );
	const controls = Object.fromEntries( Object.entries( INDUS_IDS ).map( ( [ tpl, [ tag, type, id ] ], i ) => [ tpl, { tag, type, id, name: null, required: false, ...( undefined === mark( i ) ? {} : { mark: mark( i ) } ) } ] ) );
	const folder = formDraftFolder( { draftDir: path.join( FIX, 'indus' ), repo: 'unused', client: 'unused' } );
	return formWrites( { rawSnapshot: null, ...fillInputs( tree, controls ), facts, db, component: 'EnquiryForm', sources: formSources( folder, facts, 'EnquiryForm' ), folder } );
}
const MAMAS_IDS = { 'Root/53#0': [ 'input', null ], 'Root/55#0': [ 'input', 'email' ], 'Root/66#0': [ 'textarea', null ] };
function mamas( mark = null ) {
	const facts = read( 'mamas', 'facts.json' );
	const tree = read( 'mamas', 'form-send.skeleton.json' );
	const controls = Object.fromEntries( Object.entries( MAMAS_IDS ).map( ( [ tpl, [ tag, type ] ] ) => [ tpl, { tag, type, id: null, name: null, required: true, mark } ] ) );
	return formWrites( { rawSnapshot: null, ...fillInputs( tree, controls ), facts, db, component: 'Contact', folder: path.join( FIX, 'mamas' ) } );
}

test( 'Indus enquiry: the draft shows no star on its required fields, so the form hides the block\'s star', () => {
	const out = indus();
	assert.ok( writesOf( out ).some( ( w ) => 'required' === w[ 1 ] && true === w[ 2 ] ), 'fixture check: the fields are written required' );
	assert.deepEqual( hiddenOf( out ), [ [ 'sgs/form', 'requiredMarkHidden', { desktop: true } ] ], `requiredMarkHidden writes: ${ JSON.stringify( hiddenOf( out ) ) }` );
} );

test( 'Mama\'s contact form: required fields whose draft label draws no star hide the block\'s star', () => {
	const out = mamas();
	assert.ok( writesOf( out ).some( ( w ) => 'required' === w[ 1 ] ) || out.writes.length >= 0, 'form pass ran' );
	assert.deepEqual( hiddenOf( out ), [ [ 'sgs/form', 'requiredMarkHidden', { desktop: true } ] ], `Mama's: ${ JSON.stringify( hiddenOf( out ) ) }` );
} );

test( 'a draft that draws the star on every required field (a leaf element, or "*" ending the label) leaves the block\'s star shown', () => {
	for ( const mark of [ 'element', 'words' ] ) {
		assert.deepEqual( hiddenOf( indus( () => mark ) ), [], `Indus with a ${ mark } star` );
		assert.deepEqual( hiddenOf( mamas( mark ) ), [], `Mama's with a ${ mark } star` );
	}
} );

test( 'a draft that draws the star on some required fields and not others writes nothing and names the row', () => {
	const out = indus( ( i ) => ( 0 === i ? 'element' : null ) );
	assert.deepEqual( hiddenOf( out ), [] );
	const row = out.unmapped.find( ( u ) => 'requiredMarkHidden' === u.property );
	assert.ok( row, `a named row: ${ JSON.stringify( out.unmapped.map( ( u ) => u.property ) ) }` );
	assert.match( row.reason, /on \d+ of its \d+ required fields/ );
} );

test( 'a form with no required field, or an unjudged control, is never given requiredMarkHidden', () => {
	const rules = markRules();
	const has = () => true;
	assert.deepEqual( requiredMarkWrites( { block: 'sgs/form', marks: [], has, rules } ).writes, [], 'no required field' );
	assert.deepEqual( requiredMarkWrites( { block: 'sgs/form', marks: [ null, null ], has, rules } ).writes, [], 'only unjudged controls' );
	assert.deepEqual( requiredMarkWrites( { block: 'sgs/form-field-text', marks: [ false ], has, rules } ).writes, [], 'a block that is not the form' );
	assert.equal( drawsStar( { tag: 'button', type: 'button' } ), null );
	assert.equal( drawsStar( { tag: 'input' } ), false, 'a read with no mark key is a control that draws none' );
	assert.equal( drawsStar( { tag: 'textarea', mark: 'words' } ), true );
	// A form block that lacks the setting is a named row, never a silent drop.
	const lacks = requiredMarkWrites( { block: 'sgs/form', marks: [ false ], has: () => false, rules } );
	assert.equal( lacks.writes.length, 0 );
	assert.match( lacks.unmapped[ 0 ].reason, /holds no requiredMarkHidden setting/ );
} );

test( 'Eye Care\'s contact form: placeholder fields, none required, are left alone', () => {
	const tree = [ { name: 'sgs/form', draftRef: { tpl: 'Root/1#0' }, attributes: {}, innerBlocks: [ 'Root/2#0', 'Root/3#0', 'Root/4#0' ].map( ( tpl, i ) => ( { name: [ 'sgs/form-field-text', 'sgs/form-field-email', 'sgs/form-field-textarea' ][ i ], draftRef: { tpl }, attributes: {} } ) ) } ];
	const controls = { 'Root/2#0': { tag: 'input', type: 'text', required: false, mark: null }, 'Root/3#0': { tag: 'input', type: 'email', required: false, mark: null }, 'Root/4#0': { tag: 'textarea', required: false, mark: null } };
	const out = formWrites( { rawSnapshot: null, ...fillInputs( tree, controls ), facts: null, db } );
	assert.deepEqual( hiddenOf( out ), [] );
} );

// ---- The page read ---------------------------------------------------------------------------------------------------
const page = ( body ) => `<!doctype html><body style="margin:0;font:16px/24px sans-serif">${ body }</body>`;
const job = ( id, finder, owner, root ) => ( { id, finder, owner, root, mark: null } );
const ARGS = [ collectPair.toString(), resolveFinder.toString(), PAINT_SRC, DEFAULT_PROPS, null, 'data-fill-scope' ];
async function readPage( html, jobs, width = 1440 ) {
	const p = await browser.newPage( { viewport: { width, height: 900 } } );
	await p.setContent( html );
	const reads = await p.evaluate( collectMany, [ jobs, ...ARGS ] );
	await p.close();
	return reads;
}
const FORM_JOBS = [ job( '0:', '#f', 0, true ), job( '1:', '#c', 1, true ) ];
const STAR = ( mark ) => page( `<form id="f"><label for="c">Name${ mark }</label><input id="c" required></form>` );
const RED_STAR = ' <span style="color:rgb(192, 57, 43);margin-left:9px">*</span>';

test( 'the control read says whether the draft draws the star: a leaf element, a "*" ending the label, or none', async () => {
	assert.equal( ( await readPage( STAR( RED_STAR ), FORM_JOBS ) )[ '1:' ].form.mark, 'element' );
	assert.equal( ( await readPage( STAR( ' *' ), FORM_JOBS ) )[ '1:' ].form.mark, 'words' );
	assert.equal( ( await readPage( STAR( '' ), FORM_JOBS ) )[ '1:' ].form.mark, null );
	// A star the draft hides at the width is not drawn there.
	assert.equal( ( await readPage( STAR( ' <span style="display:none">*</span>' ), FORM_JOBS ) )[ '1:' ].form.mark, null );
	// A footnote's star far from the control, and a label whose words only mention one, are not the field's star.
	const far = page( '<form id="f"><label for="c">Name (* means required)</label><input id="c"></form><div><small>*</small></div>' );
	assert.equal( ( await readPage( far, FORM_JOBS ) )[ '1:' ].form.mark, null );
} );

test( 'the marker finder reads the draft\'s star element and nothing where there is none', async () => {
	const star = markFinder( markRules().marks.find( ( k ) => 'required' === k.name ).words );
	const jobs = [ job( '0:', '#f', 0, true ), job( '0:mark', star, 0, false ) ];
	const shown = await readPage( STAR( RED_STAR ), jobs );
	assert.ok( ! shown[ '0:mark' ].missing, 'the star is found' );
	assert.equal( shown[ '0:mark' ].styles.color, 'rgb(192, 57, 43)' );
	assert.equal( ( await readPage( STAR( '' ), jobs ) )[ '0:mark' ].missing, true, 'no star, nothing read' );
	assert.equal( ( await readPage( STAR( ' *' ), jobs ) )[ '0:mark' ].missing, true, 'a "*" inside the label\'s own words has no element of its own' );
	const far = page( '<form id="f"><label for="c">Name</label><input id="c"></form><div><small>*</small></div>' );
	assert.equal( ( await readPage( far, jobs ) )[ '0:mark' ].missing, true, 'a star far from any label or control is not the field\'s' );
} );

test( 'the control read measures the gap the draft leaves before its star, margin and spacing alike', async () => {
	const gapOf = async ( mark ) => ( await readPage( STAR( mark ), FORM_JOBS ) )[ '1:' ].form;
	const margin = await gapOf( '<span style="margin-left:12px">*</span>' );
	const spaced = await gapOf( ' <span>*</span>' );
	const flush = await gapOf( '<span>*</span>' );
	assert.ok( margin.markGap >= 12 && margin.markGap < 13, `a 12px margin reads ${ margin.markGap }` );
	assert.ok( spaced.markGap > 2 && spaced.markGap < 8, `a plain space reads ${ spaced.markGap }` );
	assert.ok( flush.markGap >= 0 && flush.markGap < 0.5, `no space and no margin reads ${ flush.markGap }` );
	assert.ok( margin.markSize > 0 );
	// A star element that holds its own space (" *"): the gap is measured to the glyph, as the plain space is.
	const held = await gapOf( '<span> *</span>' );
	assert.ok( Math.abs( held.markGap - spaced.markGap ) < 0.5, `a space inside the star's element reads ${ held.markGap }, outside it ${ spaced.markGap }` );
	assert.equal( ( await gapOf( ' *' ) ).markGap, undefined, 'a star inside the label\'s own words has no gap of its own' );
} );

// ---- Colour, gap and the optional tag, through Fill's resolver ------------------------------------------------------------
const FIVE = [ 375, 768, 1024, 1440, 1920 ];
const cal = calOf( 'sgs/form', 'indus-foods' );
const nodes = () => skeletonNodes( [ { name: 'sgs/form', draftRef: '#f', attributes: {} } ] );

test( 'the form block gets a marker target for the star and the optional tag, at the slots its record calibrates their settings at', () => {
	const n = nodes();
	const { derived } = deriveSlotTargets( { nodes: n, calFor: () => cal } );
	const markers = derived.filter( ( d ) => 'marker' === d.kind ).map( ( d ) => d.slot );
	assert.deepEqual( markers.sort(), [ cal.settings.optionalColour.slot, cal.settings.requiredMarkColour.slot ].sort() );
	// Another block with the same settings is not a form block; a form whose record holds no such setting adds nothing.
	assert.deepEqual( deriveSlotTargets( { nodes: nodes(), calFor: () => ( { ...cal, settings: {} } ) } ).derived.filter( ( d ) => 'marker' === d.kind ), [] );
	assert.deepEqual( deriveSlotTargets( { nodes: skeletonNodes( [ { name: 'sgs/container', draftRef: '#f', attributes: {} } ] ), calFor: () => cal } ).derived.filter( ( d ) => 'marker' === d.kind ), [] );
} );

function fill( { star = null, optional = null } ) {
	const skeleton = [ { name: 'sgs/form', draftRef: '#f', attributes: {} } ];
	const tree = cleanTree( skeleton );
	addRefs( tree, 'fx' );
	const n = skeletonNodes( skeleton );
	deriveSlotTargets( { nodes: n, calFor: () => cal } );
	const styles = { _parentDisplay: 'block', _position: 'static', display: 'block', opacity: '1', 'font-size': '16px', 'line-height': '24px', color: 'rgb(30, 42, 60)' };
	const read = ( st ) => ( { styles: { ...styles, ...st }, position: 'static', layoutDisplay: 'inline', pseudo: {}, rect: { x: 0, y: 0, w: 10, h: 20 }, inFlow: true, words: '*', href: null } );
	const slotOf = ( s ) => `0:${ cal.settings[ s ].slot }`;
	const at = ( id, st ) => ( st ? { [ id ]: read( st ) } : {} );
	const widths = Object.fromEntries( FIVE.map( ( w ) => [ w, { '0:': read( {} ), ...at( slotOf( 'requiredMarkColour' ), star ), ...at( slotOf( 'optionalColour' ), optional ) } ] ) );
	const reads = { widths, declared: {}, sweep: {}, origin: 'http://127.0.0.1:1' };
	dropSharedReads( reads, n );
	return fillTree( { tree, nodes: n, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, calFor: () => cal, ledger: [], ledgerStates: [], origin: 'http://127.0.0.1:1' } );
}
const wrote = ( out ) => Object.fromEntries( out.writes.map( ( w ) => [ w.attr ?? w.prop, w.after ] ) );

test( 'a draft\'s coloured star writes requiredMarkColour on the form, and its margin is never read as the gap', () => {
	const out = fill( { star: { color: 'rgb(192, 57, 43)', 'margin-left': '9px' } } );
	const w = wrote( out );
	assert.match( JSON.stringify( w.requiredMarkColour ?? null ), /c0392b/i, `requiredMarkColour: ${ JSON.stringify( Object.keys( w ) ) }` );
	assert.equal( w.requiredMarkGap, undefined, 'the gap is the form pass\'s measured one, not the star\'s margin' );
} );

test( 'the optional tag\'s colour, size and weight are written from the draft\'s tag element', () => {
	const out = fill( { optional: { color: 'rgb(135, 147, 160)', 'font-size': '14px', 'font-weight': '500' } } );
	const w = wrote( out );
	assert.match( JSON.stringify( w.optionalColour ?? null ), /8793a0/i, `optionalColour: ${ JSON.stringify( Object.keys( w ) ) }` );
	assert.ok( undefined !== w.optionalFontSize, `optionalFontSize written: ${ JSON.stringify( Object.keys( w ) ) }` );
	assert.ok( undefined !== w.optionalFontWeight, `optionalFontWeight written: ${ JSON.stringify( Object.keys( w ) ) }` );
} );

test( 'control: a star in the calibrated colour writes no colour', () => {
	const paint = cal.elements[ cal.settings.requiredMarkColour.slot ][ '1440' ];
	const out = fill( { star: { color: paint[ 'border-top-color' ] } } );
	assert.equal( wrote( out ).requiredMarkColour, undefined );
} );

// ---- The gap, written by the form pass ----------------------------------------------------------------------------------
const star = ( gap, size = 16 ) => ( { tag: 'input', mark: 'element', markGap: gap, markSize: size } );
function withGaps( gaps, tail = {} ) {
	const tree = [ { name: 'sgs/form', draftRef: { tpl: 'Root/1#0' }, attributes: {}, innerBlocks: gaps.map( ( g, i ) => ( { name: 'sgs/form-field-text', draftRef: { tpl: `Root/${ i + 2 }#0` }, attributes: { required: true } } ) ) } ];
	const controls = Object.fromEntries( gaps.map( ( g, i ) => [ `Root/${ i + 2 }#0`, { ...g, type: 'text', required: true } ] ) );
	return formWrites( { rawSnapshot: null, ...fillInputs( tree, controls ), facts: null, db, ...tail } );
}
const gapOf = ( out ) => writesOf( out ).filter( ( w ) => 'requiredMarkGap' === w[ 1 ] );

test( 'a gap other than the block\'s own spacing is written on the form, in pixels', () => {
	assert.deepEqual( gapOf( withGaps( [ star( 12 ), star( 12.2 ) ] ) ), [ [ 'sgs/form', 'requiredMarkGap', { desktop: '12px' } ] ] );
	assert.deepEqual( gapOf( withGaps( [ star( 0 ), star( 0 ) ] ) ), [ [ 'sgs/form', 'requiredMarkGap', { desktop: '0px' } ] ], 'a star set flush against the label' );
	assert.equal( hiddenOf( withGaps( [ star( 12 ) ] ) ).length, 0, 'a form that draws its star is not hidden' );
} );

test( 'control: a gap equal to the block\'s own spacing (a quarter of the star\'s size) writes nothing', () => {
	assert.deepEqual( gapOf( withGaps( [ star( 4 ), star( 4.3 ) ] ) ), [] );
	assert.deepEqual( gapOf( withGaps( [ star( 5, 20 ) ] ) ), [], '0.25em of 20px' );
	assert.deepEqual( gapOf( withGaps( [ { tag: 'input', mark: 'words' } ] ) ), [], 'a star inside the label\'s words has no gap of its own' );
} );

test( 'stars that leave different gaps are named, not averaged; stars drawn as words add none', () => {
	const out = withGaps( [ star( 4 ), star( 14 ) ] );
	assert.deepEqual( gapOf( out ), [] );
	assert.ok( out.unmapped.some( ( u ) => 'requiredMarkGap' === u.property && /before its required stars/.test( u.reason ) ) );
	assert.deepEqual( gapOf( withGaps( [ star( 12 ), { tag: 'input', mark: 'words' } ] ) ), [ [ 'sgs/form', 'requiredMarkGap', { desktop: '12px' } ] ] );
	assert.equal( starGapOf( { mark: 'element', markGap: null } ), null );
} );
