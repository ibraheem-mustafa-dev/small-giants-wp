// A state setting the node holds paints more than its own property (Spec 48 FR-48-81, lib/fill-state.mjs::holdDefaults, the record's
// `effects`). The real case: the footer's WhatsApp icon rests on a green ground with a 2px dark border and declares only a
// transform and a shadow on hover. Fill holds the ground on hover (backgroundColourHover), and sgs/icon paints its hover border
// from that ground while no border colour of its own is set, so the dark outline turned green on hover (MM-036).
// Inputs: the draft's resting read of the icon's root (the linked circle) and a slice of the icon's setting record with its site look
// (tests/fixtures/fill-state-hold-effects/icon-cal.json), in which no default look records the border changing on hover: the record
// lists the border only as an effect of the hover ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDb } from '../lib/db.mjs';
import { holdDefaults } from '../lib/fill-state.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const W = [ 375, 768, 1440 ];
const cal = JSON.parse( readFileSync( new URL( './fixtures/fill-state-hold-effects/icon-cal.json', import.meta.url ), 'utf8' ) );
const COCOA = 'rgb(58, 42, 34)';
const GREEN = 'rgb(37, 211, 102)';
const rest = ( border ) => ( { color: 'rgb(255, 255, 255)', 'background-color': GREEN, 'background-image': 'none', 'border-top-width': '2px', 'border-top-style': 'solid', 'border-top-color': border, 'border-right-color': border, 'border-bottom-color': border, 'border-left-color': border, 'box-shadow': 'none', transform: 'none', 'outline-style': 'none', 'text-decoration-line': 'none' } );
const drafts = ( props ) => new Map( props.map( ( prop ) => [ `hover||${ prop }`, { state: 'hover', prop, pseudo: '' } ] ) );
const run = ( { cal: calIn = cal, styles = rest( COCOA ), stylesAt = () => styles, hover = [ 'transform', 'box-shadow' ], settings = cal.settings, attributes = { backgroundColour: GREEN }, taken } = {} ) => {
	const node = { name: 'sgs/icon', attributes: { iconSource: 'brand', brandName: 'whatsapp', className: 'cr-ref-x-0', iconColour: 'primary-text', ...attributes }, innerBlocks: [] };
	const reads = { widths: Object.fromEntries( W.map( ( w ) => [ w, { t: { tag: 'a', styles: stylesAt( w ) } } ] ) ) };
	const out = holdDefaults( { node, ref: 'cr-ref-x-0', rec: { index: 0, name: 'sgs/icon' }, target: { id: 't', slot: '' }, cal: { ...calIn, settings }, db, snapshot, reads, drafts: drafts( hover ), held: new Set( [ 'hover' ] ), interaction: new Set( [ 'hover' ] ), ...( taken ? { taken } : {} ) } );
	return { ...out, attrs: node.attributes, holds: out.writes.map( ( w ) => w.attr ).sort() };
};

test( "MUST FAIL: the border a held hover ground would repaint is held at the draft's resting colour (MM-036)", () => {
	const r = run();
	assert.ok( r.holds.includes( 'backgroundColourHover' ), r.holds.join() );
	assert.ok( r.holds.includes( 'borderColourHover' ), `the border colour follows the held ground on hover: ${ r.holds.join() }` );
	assert.equal( r.writes.find( ( w ) => 'borderColourHover' === w.attr ).prop.startsWith( 'border-' ), true );
	assert.ok( r.attrs.borderColourHover, JSON.stringify( r.attrs ) );
} );

test( 'negative controls: a border already the ground colour, a border the draft changes on hover, and one a setting of its own already holds', () => {
	assert.equal( run( { styles: rest( GREEN ) } ).holds.includes( 'borderColourHover' ), false, 'the held ground gives the border the colour it rests at' );
	assert.equal( run( { hover: [ 'transform', 'box-shadow', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color' ] } ).holds.includes( 'borderColourHover' ), false, "the draft's own hover look is the state pass's" );
	const own = run( { taken: new Map( [ [ 'borderColourHover', { desktop: 'accent' } ] ] ) } );
	assert.equal( own.holds.includes( 'borderColourHover' ), false, 'a border colour a look already wrote is never overwritten' );
	assert.deepEqual( own.unmapped, [] );
	assert.deepEqual( run().unmapped, [], 'no gap row for the properties that follow nothing' );
} );

test( 'negative control: an effect on another box than the element read', () => {
	// The record lists the border only on the shape; where the shape is a smaller box than the element read, the draft's border is not its.
	const size = ( px ) => Object.fromEntries( W.map( ( w ) => [ String( w ), { width: px, height: px } ] ) );
	const elements = Object.fromEntries( Object.entries( cal.elements ).map( ( [ path, at ] ) => [ path, Object.fromEntries( Object.entries( at ).map( ( [ w, paint ] ) => [ w, { ...paint, ...size( '' === path ? '100px' : '10px' )[ w ] } ] ) ) ] ) );
	assert.equal( run( { cal: { ...cal, elements } } ).holds.includes( 'borderColourHover' ), false );
} );

test( "a side with no border drawn, or a width it is not drawn at, is no reason to hold the others' colour or to hold none", () => {
	// No left border (width 0: lib/fill-prop.mjs::notPainted leaves its colour out of the resting read): the other sides still hold.
	const noLeft = { ...rest( COCOA ), 'border-left-width': '0px', 'border-left-style': 'none' };
	assert.ok( run( { styles: noLeft } ).holds.includes( 'borderColourHover' ) );
	// The border shows only at 768 and 1440, where it is the ground's own colour; the width it is missing at does not make it differ.
	const asGround = rest( GREEN );
	const none = { ...asGround, 'border-top-width': '0px', 'border-top-style': 'none' };
	assert.equal( run( { stylesAt: ( w ) => ( 375 === w ? none : asGround ) } ).holds.includes( 'borderColourHover' ), false );
} );
