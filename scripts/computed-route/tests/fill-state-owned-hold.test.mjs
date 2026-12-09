// A hold the node's content writer already decides (Spec 48 FR-48-131, lib/fill-state.mjs::holdDefaults): a brand icon in
// brand-glyph mode owns its hover glyph colour (lib/fill-brand-glyph.mjs), so the link's own text colour needs no hold, and the
// ground held with it is still held. The real case: the footer's WhatsApp link rests in the brand green on a white ground and
// declares only a border and a shadow on hover; Fill dropped the white hover ground (the colour hold "cannot be"), so the
// ground turned transparent on hover.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDb } from '../lib/db.mjs';
import { holdDefaults } from '../lib/fill-state.mjs';
import { OWNED } from '../lib/fill-prop.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const W = [ 375, 768, 1440 ];
const cal = JSON.parse( readFileSync( new URL( './fixtures/fill-state-gradient-ground/icon-cal.json', import.meta.url ), 'utf8' ) );
const BASE = { color: 'rgb(255, 255, 255)', 'border-top-width': '0px', 'border-top-color': 'rgb(255, 255, 255)', 'box-shadow': 'none', transform: 'none', 'outline-style': 'none', 'outline-color': 'rgb(255, 255, 255)', 'text-decoration-line': 'none' };
const WHATSAPP = { ...BASE, color: 'rgb(37, 211, 102)', 'background-color': 'rgb(255, 255, 255)', 'background-image': 'none' };
const HOVER = [ 'transform', 'box-shadow' ];
const drafts = ( props ) => new Map( props.map( ( prop ) => [ `hover||${ prop }`, { state: 'hover', prop, pseudo: '' } ] ) );
const run = ( { owned = null, slotMap = cal } = {} ) => {
	const node = { name: 'sgs/icon', attributes: { iconSource: 'brand', brandName: 'whatsapp', className: 'cr-ref-x-0', backgroundColour: 'rgb(255, 255, 255)' }, innerBlocks: [] };
	owned && OWNED.set( node, owned );
	const styles = WHATSAPP;
	const reads = { widths: Object.fromEntries( W.map( ( w ) => [ w, { t: { tag: 'a', styles } } ] ) ) };
	const out = holdDefaults( { node, ref: 'cr-ref-x-0', rec: { index: 0, name: 'sgs/icon' }, target: { id: 't', slot: '' }, cal: slotMap, db, snapshot, reads, drafts: drafts( HOVER ), held: new Set( [ 'hover' ] ), interaction: new Set( [ 'hover' ] ) } );
	return { ...out, attrs: node.attributes, holds: out.writes.map( ( w ) => w.attr ).sort() };
};

test( 'MUST FAIL: a hover glyph colour the content writer owns does not drop the ground held with it', () => {
	const r = run( { owned: { iconColour: '', iconColourHover: '' } } );
	assert.ok( r.holds.includes( 'backgroundColourHover' ), 'the white ground is held on hover' );
	assert.ok( ! r.holds.includes( 'iconColourHover' ), 'the owned colour is never written over' );
	assert.ok( ! r.unmapped.some( ( u ) => 'background-color' === u.property || 'color' === u.property ), 'neither is a gap' );
	assert.ok( r.held.some( ( h ) => 'color' === h.prop && /content writer/.test( h.reason ) ) );
} );

test( 'negative control: with nothing owned the glyph colour is held as before', () => {
	const r = run();
	assert.ok( r.holds.includes( 'iconColourHover' ) );
	assert.ok( r.holds.includes( 'backgroundColourHover' ) );
} );

test( 'negative control: a glyph colour no setting can hold, with nothing owned, is still a gap that keeps the ground from being held alone', () => {
	const settings = Object.fromEntries( Object.entries( cal.settings ).filter( ( [ attr ] ) => 'iconColourHover' !== attr ) );
	const r = run( { slotMap: { ...cal, settings } } );
	assert.deepEqual( r.holds, [] );
	assert.ok( r.unmapped.some( ( u ) => 'color' === u.property ) );
} );
