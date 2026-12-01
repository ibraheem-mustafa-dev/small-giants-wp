// Spec 48 FR-48-30: a pick builder (two or more pick lists building one selection, every choice shown at once with no
// steps) is no choice flow. The page map keeps it a part of its page (`kind: 'builder'`, owner `page`) with a
// `custom-build` gap row, intake's missing-features list carries it (lib/intake-missing.mjs::builderMissing), and the
// skeleton stage builds its layout from native blocks because no page-map row makes it sgs/choice-flow. Fixture
// tests/fixtures/choice-flow-builder: Home.dc.html holds a "Box builder" section (a framed two-column grid, two labelled
// chip rows, a summary line and an add button, all at once) and a "Blend finder" section (each list behind an sc-if gate
// on `step`); surfaces.json records each as a form (S-09, S-10). Each MUST FAIL test turns red under a mutation in
// tests/intake-pagemap-builder.mutations.json. Home.dc.html also holds a "Size guide" dialog with its own modal record
// (S-11), which a builder never takes.
// (node scripts/computed-route/tools/mutate.mjs . tests/intake-pagemap-builder.mutations.json tests/intake-pagemap-builder.test.mjs, from scripts/computed-route).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { proposePageMap } from '../lib/intake-pagemap.mjs';
import { builderMissing, proposeMissingFeatures } from '../lib/intake-missing.mjs';
import { proposeSkeleton } from '../lib/skeleton-propose.mjs';
import { ownedSurfaces } from '../lib/intake-pagemap-owners.mjs';
import { syncIntake } from '../lib/intake-pagemap-regen.mjs';
import { crossCheck } from '../lib/intake-pagemap-hints.mjs';
import { E, R0, R01, build, db, facts, names } from './fixtures/choice-flow-fixture.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const FIX = path.join( HERE, 'fixtures', 'choice-flow-builder' );
const map = proposePageMap( { folder: FIX } );
const BUILDER = 'Home.dc.html:6:1 <section aria-label="Box builder">';

// The builder section's inventory and fact record, in the readers' shapes (tests/fixtures/choice-flow-fixture.mjs).
const SECTION = [
	E( 1, 'section', null, { attrs: { 'aria-label': 'Box builder' }, rendered: R0 } ),
	E( 2, 'div', 1, { rendered: R0 } ),
	E( 3, 'div', 2, { rendered: R0 } ),
	E( 4, 'h2', 3, { words: 'Box builder', rendered: R0 } ),
	E( 5, 'div', 3, { rendered: R0 } ),
	E( 6, 'p', 5, { words: '1 · Base', rendered: R0 } ),
	E( 7, 'div', 5, { rendered: R0 } ),
	E( 8, 'sc-for', 7, { items: 2, as: 'o' } ),
	E( 9, 'button', 8, { click: 'o.pick', text: [ 'Oat', 'Spelt' ], pressed: true, rendered: R01 } ),
	E( 10, 'div', 3, { rendered: R0 } ),
	E( 11, 'p', 10, { words: '2 · Size', rendered: R0 } ),
	E( 12, 'div', 10, { rendered: R0 } ),
	E( 13, 'sc-for', 12, { items: 2, as: 'o' } ),
	E( 14, 'button', 13, { click: 'o.pick', text: [ '6', '12' ], pressed: false, rendered: R01 } ),
	E( 15, 'div', 2, { rendered: R0 } ),
	E( 16, 'p', 15, { text: [ '6 x oat' ], rendered: R0 } ),
	E( 17, 'button', 15, { words: 'Add to basket', click: 'add', rendered: R0 } ),
];
// Proposes the builder section as the surface of record S-09 (its surfaces.json form record) against page-map rows
// `pageMap`, of kind `kind`.
const propose = ( pageMap, kind = 'page' ) => {
	const b = build( SECTION, { ids: { 'S-09': { kind, name: 'Box builder', root: 1 } } } );
	return proposeSkeleton( { inventory: b.inventory, facts: facts(), surface: 'home', surfaceKind: kind, surfaceName: 'Box builder', db, factRecord: b.record, openers: {}, pageMap, surfaceId: 'S-09' } );
};

test( 'MUST FAIL: a pick builder makes no choice flow row; it is a part of its page with a custom-build gap row', () => {
	assert.deepEqual( map.rows.filter( ( r ) => 'sgs_choice_flow' === r.postType ).map( ( r ) => `${ r.slug }:${ r.draftId }` ), [ 'choice-flow-blend-finder:surfaces.json S-10' ], 'only the stepped section is a flow' );
	assert.deepEqual( map.rows.find( ( r ) => 'home' === r.slug ).parts, [ { kind: 'builder', label: 'Box builder', owner: 'page', draftId: BUILDER } ] );
	const gaps = map.gaps.filter( ( g ) => 'custom-build' === g.construct );
	assert.deepEqual( gaps.map( ( g ) => g.draftId ), [ BUILDER ] );
	assert.match( gaps[ 0 ].error, /"Box builder" .* shows every choice at once, with no steps: its layout is built on its page from native blocks, and the interactive builder itself is a custom build/ );
	assert.ok( ! map.gaps.some( ( g ) => 'surfaces.json S-09' === g.draftId ), 'the builder pairs with its surfaces.json record' );
} );

test( 'MUST FAIL: the missing-features list carries the pick builder as one row', () => {
	const rows = proposeMissingFeatures( { pageMap: map.rows } ).rows.filter( ( r ) => 'page map' === r.from );
	assert.deepEqual( rows.map( ( r ) => [ r.rowId, r.draftId, r.construct ] ), [ [ `missing:builder:${ BUILDER }`, BUILDER, 'pick builder' ] ] );
	assert.match( rows[ 0 ].why, /home row/ );
} );

test( 'MUST FAIL: the builder section is proposed from native blocks, never sgs/choice-flow, on its page and as its own record', () => {
	for ( const kind of [ 'page', 'form' ] ) {
		const { skeleton, proposal } = propose( map.rows, kind );
		const blocks = names( skeleton );
		assert.ok( ! blocks.some( ( n ) => n.startsWith( 'sgs/choice-flow' ) || 'sgs/form-step' === n ), `${ kind }: no flow blocks: ${ blocks.join( ', ' ) }` );
		assert.ok( ! proposal.rows.some( ( r ) => 'choiceFlow' === r.rule ), `${ kind }: no row is the flow's` );
		assert.ok( blocks.includes( 'sgs/heading' ) && blocks.includes( 'sgs/button' ), `${ kind }: the heading and the add button are native blocks: ${ blocks.join( ', ' ) }` );
		const row = ( k ) => proposal.rows.find( ( r ) => r.key === k );
		assert.ok( row( 'Root/7#0' ).block, `${ kind }: the chip row is a block of its own (${ row( 'Root/7#0' ).block })` );
		assert.equal( row( 'Root/6#0' ).words, '1 · Base' );
	}
} );

test( 'negative control: the same section named by a choice flow row is sgs/choice-flow', () => {
	const { skeleton } = propose( [ { slug: 'choice-flow-box-builder', postType: 'sgs_choice_flow', draftId: 'surfaces.json S-09' } ], 'form' );
	assert.equal( skeleton[ 0 ].name, 'sgs/choice-flow' );
} );

const HINT = JSON.parse( fs.readFileSync( path.join( FIX, 'surfaces.json' ), 'utf8' ) );

test( "MUST FAIL: a builder takes no other surface's record, keeps the lone record of its page no other surface could take, and writes no surfaces-disagree row", () => {
	const m = proposePageMap( { folder: FIX, surfacesHint: { ...HINT, records: HINT.records.filter( ( r ) => 'S-09' !== r.id ) } } );
	assert.equal( m.rows.find( ( r ) => 'modal-size-guide' === r.slug )?.draftId, 'surfaces.json S-11', 'the dialog keeps its modal record' );
	assert.deepEqual( m.gaps.filter( ( g ) => 'surfaces-disagree' === g.construct ).map( ( g ) => g.draftId ), [], 'neither the dialog nor the builder is a disagreement' );
	const other = { id: 'S-12', kind: 'form', name: 'Newsletter', dc: 'Home', route: 'Home.dc.html' };
	const n = proposePageMap( { folder: FIX, surfacesHint: { ...HINT, records: [ ...HINT.records.filter( ( r ) => 'S-09' !== r.id ), other ] } } );
	assert.deepEqual( n.rows.find( ( r ) => 'home' === r.slug ).parts.map( ( p ) => `${ p.kind }:${ p.label }:${ p.owner }` ), [ 'builder:Box builder:page' ],
		'the lone unused record of its draft and page, which no other surface could take, is the builder\'s (it describes it in other words): no phantom part' );
	assert.deepEqual( n.gaps.filter( ( g ) => 'surfaces-disagree' === g.construct ).map( ( g ) => g.draftId ), [], 'and no surfaces-disagree row' );
	const at = { kind: 'builder', dc: 'Home', page: 'Home.dc.html', route: null };
	const two = crossCheck( [ { ...at, label: 'Box builder', draftId: 'a' }, { ...at, label: 'Tea builder', draftId: 'b' } ], { records: [ other ] } );
	assert.deepEqual( two.surfaces.filter( ( s ) => 'builder' === s.kind ).map( ( s ) => s.hint ?? null ), [ null, null ], 'two builders could each take it: neither does' );
	const code = [ { ...at, label: 'Box builder', draftId: 'a' } ];
	crossCheck( code, { records: [ other ] } );
	assert.equal( code[ 0 ].hint, undefined, 'the caller\'s surfaces are not changed' );
	const shared = HINT.records.filter( ( r ) => 'S-09' !== r.id ).map( ( r ) => ( 'S-11' === r.id ? { ...r, name: 'Box guide' } : r ) );
	const q = proposePageMap( { folder: FIX, surfacesHint: { ...HINT, records: shared } } );
	assert.equal( q.rows.find( ( r ) => 'modal-size-guide' === r.slug )?.draftId, 'surfaces.json S-11', 'a record naming both the dialog and the builder goes to the dialog: builders pair last' );
	assert.deepEqual( m.gaps.filter( ( g ) => 'custom-build' === g.construct ).map( ( g ) => g.draftId ), [ BUILDER ], 'the builder is listed by its custom-build row' );
} );

test( "MUST FAIL: a builder on a WooCommerce page is its page's, with the custom-build rows and the buy box named", () => {
	const product = { slug: 'product', route: 'Product.dc.html', postType: 'product', template: 'single-product' };
	const { parts } = ownedSurfaces( [ { kind: 'builder', label: 'Pick a set', page: 'Product.dc.html', draftId: 'Product.dc.html:9:1 <section>' } ], [ product ], new Map( [ [ 'Product.dc.html', 'product' ] ] ) );
	assert.deepEqual( parts.map( ( p ) => [ p.row?.slug, p.part.owner ] ), [ [ 'product', 'page' ] ] );
	const rows = builderMissing( [ { ...product, parts: [ parts[ 0 ].part ] } ] );
	assert.equal( rows.length, 1, 'a builder on a WooCommerce page is still a custom build to mark' );
	assert.match( rows[ 0 ].line, /WooCommerce product page: check whether the buy box's Pick a set mode/ );
} );

test( "MUST FAIL: a builder on no page (a shared component) is the site chrome's, and its rows say so", () => {
	const header = { slug: 'header', postType: 'sgs_header' };
	const { parts } = ownedSurfaces( [ { kind: 'builder', label: 'Quick pick', page: null, draftId: 'Picker.dc.html:2:1 <section>' } ], [ header ], new Map() );
	assert.deepEqual( parts.map( ( p ) => [ p.row, p.part.owner ] ), [ [ null, 'page' ] ], 'no page row holds it: the map gives it to the header row' );
	const [ row ] = builderMissing( [ { ...header, parts: [ parts[ 0 ].part ] } ] );
	assert.match( row.why, /the site chrome \(the header row\): it sits on no page/ );
	assert.match( row.line, /shared component on no page/ );
} );

test( 'MUST FAIL: regenerating the page map carries its gap rows and its missing-features rows into the intake record', () => {
	const intake = { pageMap: [], review: [],
		gaps: [ { construct: 'x', draftId: 'a', error: 'e', stage: 'census' }, { construct: 'surfaces-disagree', draftId: 'b', error: 'old', stage: 'page map' } ],
		missingFeatures: [ { rowId: 'missing:a', draftId: 'a', from: 'skeleton' }, { rowId: 'missing:builder:old', draftId: 'old', from: 'page map' }, { rowId: 'missing:c', draftId: 'c', from: 'census' } ] };
	const { record } = syncIntake( intake, map.rows, { gaps: map.gaps } );
	assert.deepEqual( record.gaps.map( ( g ) => `${ g.stage }:${ g.construct }` ), [ 'census:x', 'page map:custom-build' ], 'the old page-map gap rows give way to the new ones' );
	assert.deepEqual( record.missingFeatures.map( ( m ) => m.rowId ), [ 'missing:a', `missing:builder:${ BUILDER }`, 'missing:c' ], "the builder row takes the old one's place after the skeleton rows" );
} );

test( 'MUST FAIL: the regenerated page-map gap rows sit where a full run puts them, and a repeated missing-features ID takes ~2', () => {
	const later = { construct: 'handler', draftId: 'd', error: 'e', stage: 'draft defects' };
	const census = { construct: 'x', draftId: 'a', error: 'e', stage: 'census' };
	const placed = ( gaps ) => syncIntake( { pageMap: [], review: [], gaps, missingFeatures: [] }, map.rows, { gaps: map.gaps } ).record.gaps.map( ( g ) => `${ g.stage }:${ g.construct }` );
	assert.deepEqual( placed( [ census, { construct: 'surfaces-disagree', draftId: 'b', error: 'old', stage: 'page map' }, later ] ), [ 'census:x', 'page map:custom-build', 'draft defects:handler' ], "in the page map's stage place, wherever the old rows were" );
	assert.deepEqual( placed( [ census, later, { construct: 'surfaces-disagree', draftId: 'b', error: 'old', stage: 'page map' } ] ), [ 'census:x', 'page map:custom-build', 'draft defects:handler' ], 'old rows left at the end move back' );
	assert.deepEqual( placed( [ census, later ] ), [ 'census:x', 'page map:custom-build', 'draft defects:handler' ], 'after the stages run before the page map' );
	const twice = syncIntake( { pageMap: [], review: [], gaps: [], missingFeatures: [ { rowId: `missing:builder:${ BUILDER }`, draftId: BUILDER, from: 'skeleton' } ] }, map.rows, { gaps: map.gaps } ).record;
	assert.deepEqual( twice.missingFeatures.map( ( m ) => m.rowId ), [ `missing:builder:${ BUILDER }`, `missing:builder:${ BUILDER }~2` ] );
} );
