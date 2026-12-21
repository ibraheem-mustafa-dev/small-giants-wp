// The residual Custom CSS writer on the side margins of a full-width shell round a width band the skeleton unwrapped
// (lib/fill-residual-css.mjs::bandCentred, Spec 48 FR-48-109). A header panel's draft is a shell (an absolutely placed box as wide as the
// page, margins 0) holding a wrapper `max-width: 1440px; margin: 0 auto`. The skeleton drops the wrapper: the panel's own cap setting is
// `decided` from it and the block centres the capped box with its own auto side margins. Fill read the margins from the shell (0) and
// wrote `margin-left: 0; margin-right: 0` as a rule, which cancelled the centring: above 1440px every panel sat at the page's left
// edge while the draft's wrapper stayed centred (1920px: group at x 52 against 292). Contacts no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { residualCssWrites, bandCentred } from '../lib/fill-residual-css.mjs';
import { openDb } from '../lib/db.mjs';
import { fixtureDb } from './fixtures/framework-db.mjs';

const ext = ( block ) => [ 'sgsCustomCss', 'sgsCustomCssId', 'sgsCustomCssNote' ].map( ( a ) => ( { block_slug: block, attr_name: a, attr_type: 'string', source: 'sgs-ext' } ) );
const db = openDb( fixtureDb( { blocks: [ { slug: 'sgs/mp', title: 'Panel', category: 'sgs', type: 'dynamic' } ], block_attributes: ext( 'sgs/mp' ) } ) );
const W = [ 375, 768, 1440 ];
const snapshot = { palette: [], spacing: [], fontSizes: [], fontFamilies: [] };
const cal = ( margin = 'auto' ) => ( {
	settings: { maxWidth: { slot: '', slots: [ '' ], property: 'max-width', state: null }, panelPadding: { slot: '', slots: [ '' ], property: 'padding-top', state: null } },
	elements: { '': Object.fromEntries( W.map( ( w ) => [ w, { display: 'block', 'margin-left': margin, 'margin-right': margin, 'margin-top': margin } ] ) ) },
} );

function world( { decided = { maxWidth: { desktop: '1440px' } }, ownCap = 'none' } = {} ) {
	const flat = [ { name: 'sgs/mp', attributes: {}, ref: 'n0' } ];
	const targets = [ { id: '0:', index: 0, slot: '', finder: 'a' } ];
	const nodes = [ { index: 0, name: 'sgs/mp', parent: null, node: { name: 'sgs/mp', ...( decided ? { decided } : {} ) }, children: [], targets } ];
	const box = { rect: { x: 0, y: 0, w: 1440, h: 600 }, styles: { display: 'block', 'max-width': ownCap }, layoutDisplay: 'block' };
	const widths = Object.fromEntries( W.map( ( w ) => [ w, { '0:': structuredClone( box ) } ] ) );
	return { flat, nodes, reads: { widths, sweep: {} }, refOf: ( n ) => n.ref };
}
const row = ( property, value = '0px' ) => ( { node: 'n0', block: 'sgs/mp', slot: '', state: null, property, value, reason: `no-setting: no ${ property } setting on sgs/mp paints ""; equivalence: 1 spelling | 2 values: draft ${ value }; default paint auto | 3 inert: no | 4 effect: none | 5 judges: nothing written` } );
const run = ( w, margin, rows ) => residualCssWrites( { nodes: w.nodes, flat: w.flat, refOf: w.refOf, reads: w.reads, db, unmapped: rows, calFor: () => cal( margin ), snapshot, scope: 'mp', date: '2026-12-21' } );
const css = ( w ) => w.flat[ 0 ].attributes.sgsCustomCss;
const both = () => [ row( 'margin-left' ), row( 'margin-right' ) ];

test( 'MUST FAIL: the shell\'s 0 side margins beside a skeleton-decided cap the block centres are settled, not written as a rule', () => {
	const w = world();
	const r = run( w, 'auto', both() );
	assert.equal( css( w ), undefined, 'no margin rule that would cancel the block\'s own centring' );
	assert.equal( r.unmapped.length, 0 );
	assert.equal( r.answered.length, 2 );
	assert.match( r.answered[ 0 ].settledDetail, /maxWidth is the skeleton's cap for the width wrapper it unwrapped, and the block centres that capped box with its own auto margin-left/ );
} );

test( 'negative control: a cap the root carries itself (no skeleton decision) keeps the draft\'s 0 margins as a rule', () => {
	const w = world( { decided: null } );
	run( w, 'auto', both() );
	assert.match( css( w ), /margin-left: 0px/ );
	assert.match( css( w ), /margin-right: 0px/ );
} );

test( 'negative control: a block that paints 0 margins itself (no centring to cancel) is judged as before', () => {
	assert.equal( bandCentred( { decided: { maxWidth: {} }, cal: cal( '0px' ), target: { id: '0:', slot: '' }, prop: 'margin-left', values: { 1440: '0px' }, reads: world().reads } ), null );
} );

test( 'negative control: a draft root with a cap of its own is the capped box, so its margins are the draft\'s own', () => {
	const w = world( { ownCap: '1440px' } );
	run( w, 'auto', both() );
	assert.match( css( w ), /margin-left: 0px/ );
} );

test( 'negative control: a margin that is a length (the draft offsets the box) is written', () => {
	const w = world();
	run( w, 'auto', [ row( 'margin-left', '52px' ) ] );
	assert.match( css( w ), /margin-left: 52px/ );
} );

test( 'negative control: a decided setting that paints no max-width is no cap', () => {
	const w = world( { decided: { panelPadding: { desktop: {} } } } );
	run( w, 'auto', both() );
	assert.match( css( w ), /margin-left: 0px/ );
} );

test( 'a part is no root: its margins are never the shell\'s', () => {
	assert.equal( bandCentred( { decided: { maxWidth: {} }, cal: cal(), target: { id: '0:.x', slot: '.x' }, prop: 'margin-left', values: { 1440: '0px' }, reads: world().reads } ), null );
} );

test( 'negative control: the block-axis margin is no centring, so its 0 is judged as before', () => {
	const w = world();
	run( w, 'auto', [ row( 'margin-top' ) ] );
	assert.equal( bandCentred( { decided: { maxWidth: {} }, cal: cal(), target: { id: '0:', slot: '' }, prop: 'margin-top', values: { 1440: '0px' }, reads: w.reads } ), null );
} );
