// The shop's looks are no stage of a site run: Fill writes each part-look surface onto the nodes of the surface that holds its block, and
// Solve's trial judges the written setting like any other (R250b: the shop-look stage is gone). One planted setting per part-look surface
// of data/part-locators.json is read by part-look's draft read (a stand-in report here), written onto the node of the tree by
// lib/fill-part-look-modes.mjs::partLookModeWrites, and taken out again by a rejecting trial verdict (lib/trial.mjs::applyVerdicts).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { gapRows, partLookModeWrites, partLookSurfacesFor, readLocators } from '../lib/fill-part-look-modes.mjs';
import { addRefs, nodeByRef, refOf, stripRefs } from '../lib/tree.mjs';
import { applyVerdicts } from '../lib/trial.mjs';
import { unknownStages } from '../site-run.mjs';
import { SURFACE_STAGES } from '../lib/clone-surface.mjs';
import { STAGE_ORDER } from '../lib/run-timings.mjs';
import { POST_STAGES } from '../site-run.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const ROUTE = path.join( HERE, '..' );
const locators = readLocators();
const db = openDb();

// The page template or the surfaces.json key Fill reads each surface on: a surface with a template is read on that template's tree, one
// with none (the account page, the header's basket) on the surface part-look reads it on.
const placeOf = ( surface, loc ) => ( loc.template || loc.fillTemplate ? { template: loc.template || loc.fillTemplate, surfaceKey: `template-${ loc.template || loc.fillTemplate }` } : { template: null, surfaceKey: loc.entryOf || surface } );

// For a surface that lists the settings it decides (`settings`: wording only), the last of them, as its rule writes it.
const listedSetting = ( loc ) => ( loc.settings ? db.prepare( 'SELECT attr_name, attr_type FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( loc.block, loc.settings.at( -1 ) ) : null );

// A setting of the block that paints, read from the framework database (never a made-up name).
const settingOf = ( block ) => db.prepare( "SELECT attr_name, attr_type FROM block_attributes WHERE block_slug = ? AND css_property IS NOT NULL AND css_property NOT LIKE 'input:%' AND source IN ( 'sgs', 'sgs-ext' ) AND attr_type IN ( 'string', 'boolean', 'number' ) ORDER BY attr_name" ).get( block );

for ( const [ surface, loc ] of Object.entries( locators.surfaces ) ) {
	test( `MUST FAIL: a planted ${ surface } setting is written by Fill onto the ${ loc.block } node and Solve's trial verdict reaches it`, async () => {
		const listed = listedSetting( loc );
		const setting = loc.settings ? listed : settingOf( loc.block );
		assert.ok( setting, `the framework database holds ${ loc.settings ? 'the listed setting' : 'a painting setting' } of ${ loc.block }` );
		const value = listed ? 'lowercase' : ( 'string' === setting.attr_type ? 'planted' : ( 'boolean' === setting.attr_type ? true : 7 ) );
		const node = { name: loc.block, attributes: {}, innerBlocks: [], ...( loc.loopCards ? { itemTemplate: true } : {} ), ...( loc.nodeParts ? { [ loc.nodeParts ]: { planted: { dc: 'Root', tpl: '1' } } } : {} ) };
		const tree = [ { name: 'sgs/container', attributes: {}, innerBlocks: [ node ] } ];
		const nodesOf = skeletonNodes( tree );
		const flat = nodesOf.map( ( r ) => r.node );
		addRefs( tree, 'surface' );
		const { template, surfaceKey } = placeOf( surface, loc );
		const wanted = partLookSurfacesFor( { locators, template, nodes: nodesOf, surfaceKey } );
		assert.ok( wanted.some( ( w ) => w.surface === surface ), `${ surface } is Fill's to read on ${ template ? `the ${ template } template` : surfaceKey }` );
		const planted = { attr: setting.attr_name, value, part: 'planted', property: 'planted', draft: { 1440: value }, ...( listed ? { mode: true } : {} ) };
		// A wording-only surface hands on nothing it does not list: a look planted beside its wording is not written.
		const look = listed ? settingOf( loc.block ) : null;
		const writes = [ planted, ...( look ? [ { attr: look.attr_name, value: 'planted', part: 'planted', property: 'planted', draft: { 1440: 'planted' } } ] : [] ) ];
		const report = { surfaces: { [ surface ]: { block: loc.block, build: { writes, gaps: [], noSetting: [ { part: 'planted', property: 'planted', draft: { 1440: 'x' } } ] } } }, refusals: [], unread: [], failures: [], notes: [] };
		const entry = { target: { template }, draftDir: 'sites/x/handoff', draftIndex: 'Index.dc.html' };
		const out = await partLookModeWrites( { client: 'x', repo: 'R', entry, surfaceKey, nodes: nodesOf, flat, refOf, db, pairedByFill: () => false, out: 'O', run: async () => ( { report } ) } );
		assert.equal( out.writes.filter( ( w ) => w.attr === setting.attr_name ).length, 1, `${ surface }: one write of ${ setting.attr_name }` );
		assert.equal( node.attributes[ setting.attr_name ], value );
		look && assert.equal( node.attributes[ look.attr_name ], undefined, `${ surface }: a look is not written` );
		assert.equal( out.writes[ 0 ].node, refOf( node ) );
		// What no setting holds is a Fill row, on the first node of the block.
		// The loop cards of the product page read the shop's cards, whose gaps the shop surface reports once.
		assert.equal( out.unmapped.some( ( u ) => 'planted' === u.slot && u.node === refOf( node ) && /^part-look /.test( u.reason ) ), ! loc.loopCards && ! loc.settings, `${ surface }: the look no setting holds is a Fill row${ loc.loopCards || loc.settings ? ' only on the surface that owns the read' : '' }` );
		// Solve rebuilds from this tree, so the setting is there to be judged: a rejecting verdict takes it back out.
		const start = structuredClone( tree );
		delete nodeByRef( start, refOf( node ) ).attributes[ setting.attr_name ];
		const w = { ref: refOf( node ), block: loc.block, attr: setting.attr_name, group: 'g', round: 1 };
		const verdict = applyVerdicts( { tree, start, writes: [ w ], gaps: {}, blocked: new Map(), results: [ { ref: w.ref, attr: w.attr, verdict: 'reject', delta: 9, worse: [] } ] } );
		assert.equal( nodeByRef( tree, w.ref ).attributes[ setting.attr_name ], undefined );
		assert.deepEqual( verdict.rejected, [ w ] );
		stripRefs( tree );
	} );
}

test( 'negative control: a surface whose block the tree does not hold is not Fill\'s to read there', () => {
	const nodesOf = [ { index: 0, name: 'sgs/container', node: {} } ];
	assert.deepEqual( partLookSurfacesFor( { locators, template: 'single-product', nodes: nodesOf, surfaceKey: 'template-single-product' } ), [] );
} );

test( 'MUST FAIL: part-look\'s gaps are Fill rows: a look no setting holds, a part with no draft element and a part with no locator', () => {
	const build = { noSetting: [ { part: 'title', property: 'color', draft: { 768: 'red', 1440: 'blue' } } ], unpaired: [ { part: 'badge', settings: 2 } ], noLocator: [ { part: 'coupon', settings: 3 } ] };
	const rows = gapRows( { surface: 'checkout', block: 'woocommerce/checkout', build, ref: 'r0' } );
	assert.deepEqual( rows.map( ( r ) => [ r.slot, r.property, r.value ] ), [ [ 'title', 'color', '"blue"' ], [ 'badge', '(part)', 'null' ], [ 'coupon', '(part)', 'null' ] ] );
	assert.ok( rows.every( ( r ) => 'r0' === r.node && 'woocommerce/checkout' === r.block && /^part-look checkout: / .test( r.reason ) ) );
	assert.deepEqual( gapRows( { surface: 'checkout', block: 'woocommerce/checkout', build: {}, ref: 'r0' } ), [] );
} );

test( 'MUST FAIL: there is no shop-look stage: no list of stages names it, no code of it is left, and a --stages list that still names it is refused', () => {
	assert.deepEqual( unknownStages( [ 'build', 'shop-look' ] ), [ 'shop-look' ] );
	for ( const list of [ SURFACE_STAGES, STAGE_ORDER, POST_STAGES ] ) {
		assert.equal( list.includes( 'shop-look' ), false );
	}
	assert.equal( fs.existsSync( path.join( ROUTE, 'lib', 'site-run-shop-look.mjs' ) ), false );
	const cli = fs.readFileSync( path.join( ROUTE, 'part-look.mjs' ), 'utf8' );
	assert.doesNotMatch( cli, /patchBlock|patchOpsFor|argv\.includes\( '--write' \)|streamPartLook/, 'part-look reads, compares and verifies; it writes no site' );
	const run = fs.readFileSync( path.join( ROUTE, 'site-run.mjs' ), 'utf8' );
	assert.doesNotMatch( run, /shopLook|SHOP_LOOK|shop-look|--shop-seed|--shop-login/ );
} );
