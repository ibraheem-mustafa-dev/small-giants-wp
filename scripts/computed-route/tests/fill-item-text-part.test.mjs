// A numbered step's title is the step element's own bare text beside the number's span (Eye Care Home's "How it works" list: an
// `<li>` holding `<span>1</span>` and the title typed after it). The skeleton pairs the number (a child element) and no title, because
// pairing looks for child elements only, so the block's title kept its default 20px / 700 where the draft's text is 15.5px / 400 (EC-216).
// lib/fill-derived-slots.mjs::deriveSlotTargets pairs the item element as the title part (kind item-text) and reads it for text
// properties only (`only`): a full read of the `<li>` would turn its padding, border and gap into title settings.
// Inputs: Eye Care's saved Home inventory (the list and its ancestors, trimmed to tests/fixtures/fix-R086/) and the sgs/process-steps
// record fixture (tests/fixtures/records/eye-care-ward-end), run through the skeleton proposal, the derived slot targets and Fill.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.mjs';
import { loadFacts } from '../lib/skeleton-facts.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { calKeysFor, calTagsFor, calSettingsFor, calPartsFor, calibrationsAt } from '../lib/skeleton-context.mjs';
import { inventoryModel } from '../lib/skeleton-model.mjs';
import { skeletonNodes, cleanTree } from '../lib/fill-skeleton.mjs';
import { addRefs } from '../lib/tree.mjs';
import { fillTree } from '../lib/fill-resolve.mjs';
import { deriveSlotTargets, TEXT_ONLY } from '../lib/fill-derived-slots.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '../../..' );
const CACHE = path.join( HERE, 'fixtures', 'records' );
const CLIENT = 'eye-care-ward-end';
const inventory = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'fix-R086', 'eye-home.inventory.json' ), 'utf8' ) );
const db = openDb();
const TITLE = '.sgs-process-steps__step:nth-of-type(1) > .sgs-process-steps__title';
const NUMBER = '.sgs-process-steps__step:nth-of-type(1) > .sgs-process-steps__number';
const STEP_1 = 'Root/223#0';
const NUMBER_1 = 'Root/224#0';
const BOX = /^(padding|margin|border|gap|row-gap|column-gap)/;

// The saved proposal's process-steps node, as a one-node skeleton.
function stepsSkeleton() {
	const log = console.log;
	console.log = () => {};
	try {
		const facts = loadFacts( { db, client: CLIENT, repo: REPO } );
		const r = proposeSkeleton( { inventory, facts, surface: 'home', surfaceKind: 'page', surfaceName: 'Home', db, factRecord: null, motion: new Set(), openers: {}, calKeys: calKeysFor( CLIENT, CACHE ), calTags: calTagsFor( CLIENT, CACHE ), calSettings: calSettingsFor( CLIENT, CACHE ), calParts: calPartsFor( CLIENT, CACHE ) } );
		const find = ( list ) => list.flatMap( ( n ) => [ ...( 'sgs/process-steps' === n.name ? [ n ] : [] ), ...find( n.innerBlocks || [] ) ] );
		return [ structuredClone( find( r.skeleton )[ 0 ] ) ];
	} finally {
		console.log = log;
	}
}
const calFor = calibrationsAt( CLIENT, CACHE );
const model = inventoryModel( inventory );
function derive( skeleton = stepsSkeleton(), before = () => {}, m = model ) {
	const nodes = skeletonNodes( skeleton );
	before( nodes );
	const out = deriveSlotTargets( { nodes, calFor, m, isBlock: () => true } );
	return { nodes, steps: nodes[ 0 ], skeleton, out };
}

test( 'harness: the three steps are one process-steps block whose numbers are paired', () => {
	const { steps } = derive();
	assert.equal( 'sgs/process-steps', steps.name );
	assert.deepEqual( steps.targets.find( ( t ) => NUMBER === t.slot )?.finder, { tpl: NUMBER_1 } );
} );

test( 'the step element is the title slot, read for text properties only', () => {
	const { steps, out } = derive();
	const title = steps.targets.find( ( t ) => TITLE === t.slot );
	assert.ok( title, `no target for the title part (targets: ${ steps.targets.map( ( t ) => t.slot.replace( '.sgs-process-steps__', '' ) ).join( ' | ' ) })` );
	assert.deepEqual( title.finder, { tpl: STEP_1 } );
	assert.equal( title.derived, 'item-text' );
	assert.deepEqual( title.only, TEXT_ONLY );
	assert.ok( title.only.includes( 'font-size' ) && title.only.includes( 'font-weight' ) );
	assert.ok( ! title.only.some( ( p ) => BOX.test( p ) ), `the title read takes the step's box properties: ${ JSON.stringify( title.only ) }` );
	assert.ok( out.derived.some( ( d ) => 'item-text' === d.kind && d.slot === TITLE ) );
} );

test( 'Fill writes the title settings from the step element\'s text properties, and the step\'s own gap and padding stay out of them', () => {
	const { nodes, skeleton } = derive();
	const tree = cleanTree( skeleton );
	addRefs( tree, 'ga' );
	const styles = { 'font-size': '15.5px', 'font-weight': '400', 'line-height': '24px', color: 'rgb(60, 60, 60)', 'font-family': 'Inter', display: 'flex', 'column-gap': '16px', 'row-gap': '16px', 'padding-top': '0px', 'padding-left': '0px' };
	const snap = ( t ) => ( { styles, pseudo: {}, rect: { x: 0, y: 0, w: 300, h: 40 }, inFlow: true, words: '', href: null, layoutDisplay: 'flex', layoutChildren: 2, el: t.id } );
	const W = [ 375, 768, 1440 ];
	const reads = { widths: Object.fromEntries( W.map( ( w ) => [ w, Object.fromEntries( nodes[ 0 ].targets.map( ( t ) => [ t.id, snap( t ) ] ) ) ] ) ), declared: Object.fromEntries( W.map( ( w ) => [ w, {} ] ) ), sweep: {}, origin: 'http://127.0.0.1:1' };
	const out = fillTree( { tree, nodes, reads, db, snapshot: { palette: [], spacing: [], fontSizes: [] }, rawSnapshot: {}, calFor, ledger: [], ledgerState: {} } );
	const a = tree[ 0 ].attributes;
	assert.deepEqual( a.titleFontSize, { desktop: 15.5 } );
	assert.equal( a.titleFontWeight, '400' );
	assert.equal( a.titleFontFamily, 'Inter' );
	assert.equal( a.titleColour, '#3C3C3C' );
	const titleWrites = out.writes.filter( ( w ) => /^title/.test( w.attr ) );
	assert.ok( titleWrites.length >= 4 );
	assert.ok( titleWrites.every( ( w ) => ! BOX.test( String( w.prop ) ) ), `a title setting took a box property: ${ JSON.stringify( titleWrites.map( ( w ) => [ w.attr, w.prop ] ) ) }` );
} );

test( 'controls: a title part a finder already reads, a list value no element prints, and an element with no child elements get no item-text target', () => {
	const named = derive( stepsSkeleton(), ( nodes ) => nodes[ 0 ].targets.push( { id: '0:title', index: 0, slot: TITLE, finder: { tpl: 'Root/999#0' }, scoped: true, state: null } ) );
	assert.equal( named.steps.targets.filter( ( t ) => TITLE === t.slot ).length, 1, 'the part is read once' );
	assert.equal( named.steps.targets.find( ( t ) => TITLE === t.slot ).finder.tpl, 'Root/999#0', 'by the finder that already named it' );
	const other = stepsSkeleton();
	other[ 0 ].decided.steps[ 0 ].title = 'A title no element prints';
	assert.equal( derive( other ).steps.targets.some( ( t ) => TITLE === t.slot ), false );
	const leaf = stepsSkeleton();
	leaf[ 0 ].decided.steps[ 0 ].title = '1';
	assert.equal( derive( leaf ).steps.targets.some( ( t ) => TITLE === t.slot ), false, 'the number\'s span holds no child element: it is no step item' );
	// The same words printed by two elements inside the list, or by one outside it, pair nothing: the draft says nowhere which is the title.
	const list = inventory.elements.find( ( e ) => 'Root/222#0' === e.key );
	const withExtra = ( extra ) => inventoryModel( { ...inventory, elements: [ ...inventory.elements, ...extra ] } );
	const step = inventory.elements.find( ( e ) => STEP_1 === e.key );
	const twin = { ...step, key: 'Root/990#0', parentKey: list.key };
	const twinKid = { ...inventory.elements.find( ( e ) => NUMBER_1 === e.key ), key: 'Root/991#0', parentKey: twin.key };
	assert.equal( derive( stepsSkeleton(), () => {}, withExtra( [ twin, twinKid ] ) ).steps.targets.some( ( t ) => TITLE === t.slot ), false, 'two elements print the title: no one is paired' );
	const outside = { ...step, key: 'Root/992#0', parentKey: list.parentKey, words: 'Words printed outside the list' };
	const outsideKid = { ...twinKid, key: 'Root/993#0', parentKey: outside.key };
	const printed = stepsSkeleton();
	printed[ 0 ].decided.steps[ 0 ].title = outside.words;
	assert.equal( derive( printed, () => {}, withExtra( [ outside, outsideKid ] ) ).steps.targets.some( ( t ) => TITLE === t.slot ), false, 'an element outside the node\'s own element is another block\'s' );
	const none = stepsSkeleton();
	delete none[ 0 ].decided;
	assert.equal( derive( none ).steps.targets.some( ( t ) => TITLE === t.slot ), false, 'a node with no list setting derives none' );
} );
