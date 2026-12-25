// A button the site's preset lifts, whose draft hover keeps it still, and whose block has no setting that holds it:
// a zero hover move on the part (data/still-by-move.json).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDb } from '../lib/db.mjs';
import { motionDb } from '../lib/motion-db.mjs';
import { loadMotionSchema } from '../lib/motion-schema.mjs';
import { motionWrites } from '../lib/fill-motion.mjs';
import { motionFixtureDb } from './fixtures/motion-fixture-db.mjs';

const schema = loadMotionSchema();
const mdb = motionDb( openDb( motionFixtureDb( { 'sgs/form': [ { target: 'submit-button', css_element: '.sgs-form__button--submit' } ], 'sgs/whatsapp-cta': [], 'sgs/icon': [] } ) ) );
const LIFTS = { settings: { custom: { buttonPresets: { default: { 'hover-transform': 'matrix(1, 0, 0, 1, 0, -3)' } } } } };
const WIDTHS = [ 375, 768, 1440 ];
const SLOT = '.sgs-form__inner > .sgs-form__button--submit';

function reads( id, declared ) {
	const each = ( v ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, v ] ) );
	const rest = { 'background-color': 'rgb(0, 0, 0)' };
	const look = { states: [ 'hover' ], declared, rendered: declared, read: 'entered' };
	return { widths: each( { [ id ]: { styles: rest } } ), declared: each( { [ id ]: rest } ), states: each( { looks: { [ id ]: [ look ] } } ) };
}

function run( name, { slot = '', declared = { 'background-color': 'rgb(9, 9, 9)' }, site = LIFTS } = {} ) {
	const flat = [ { name, attributes: {}, ref: 'r0' } ];
	const nodes = [ { index: 0, name, targets: [ { id: '0:', slot, finder: { tpl: 'Root/1#0' } } ] } ];
	motionWrites( { nodes, flat, refOf: ( x ) => x.ref, records: [], mdb, schema, rawSnapshot: site, reads: reads( '0:', declared ) } );
	return flat[ 0 ].attributes.sgsMotion?.elements || {};
}

const moveOf = ( elements, part ) => elements[ part ]?.hover?.state?.values?.translateY;

test( 'MUST FAIL: a button root the draft keeps still on hover holds still by a zero move', () => {
	assert.equal( moveOf( run( 'sgs/whatsapp-cta' ), 'root' ), 0 );
} );

test( 'MUST FAIL: a form button the draft keeps still on hover holds still by a zero move on its own part', () => {
	assert.equal( moveOf( run( 'sgs/form', { slot: SLOT } ), 'submit-button' ), 0 );
} );

test( 'negative control: a button the draft moves or resizes, and a site with no lift, take no zero move', () => {
	assert.notEqual( moveOf( run( 'sgs/whatsapp-cta', { declared: { transform: 'matrix(1, 0, 0, 1, 0, -2)' } } ), 'root' ), 0 );
	assert.equal( moveOf( run( 'sgs/whatsapp-cta', { declared: { scale: '1.05' } } ), 'root' ), undefined );
	assert.equal( moveOf( run( 'sgs/whatsapp-cta', { site: { settings: { custom: {} } } } ), 'root' ), undefined );
	assert.equal( moveOf( run( 'sgs/icon' ), 'root' ), undefined );
} );

test( 'every listed part is excluded from its block\'s own lift by the move marker', () => {
	const data = JSON.parse( readFileSync( new URL( '../data/still-by-move.json', import.meta.url ), 'utf-8' ) );
	for ( const block of Object.keys( data ).filter( ( k ) => '_comment' !== k ) ) {
		const css = readFileSync( new URL( `../../../plugins/sgs-blocks/src/blocks/${ block.replace( 'sgs/', '' ) }/style.css`, import.meta.url ), 'utf-8' );
		assert.match( css, /:not\(\[data-sgs-mh-move\]|\[data-sgs-mh-move\][^{}]*\{\s*transform:\s*none/, `${ block } drops its lift for a moved part` );
	}
} );
