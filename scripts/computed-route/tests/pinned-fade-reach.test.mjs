// A proximity fade that runs over a share of the screen is the timeline's `panelFocusReach`: the draft's distance is read
// from the written formula with its local names expanded, and any other distance leaves the block's one-card fade.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { codeModel } from '../lib/intake-inventory-code.mjs';
import { writerSites } from '../lib/intake-inventory-target.mjs';
import { recogniseBehaviour } from '../lib/motion-behaviours.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const FIX = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures', 'behaviour-shape', 'draft-records.json' ), 'utf8' ) );

const propertiesOf = ( distance ) => {
	const logic = `class Component extends DCComponent {
updatePins( track ) {
const vw = window.innerWidth;
for ( const c of track.querySelectorAll( '[data-pin-card]' ) ) {
const cr = c.getBoundingClientRect(), cc = cr.left + cr.width / 2, d = Math.abs( cc - vw / 2 );
const k = Math.min( 1, ${ distance } );
c.style.opacity = (1 - k * 0.45).toFixed(3);
}
}
}`;
	const source = { component: 'App', file: 'App.dc.html', via: 'entry', logic, logicLine: 1, logicColumn: 0, scripts: [], stamped: { elements: [] } };
	return writerSites( codeModel( { sources: [ source ], rows: [] } ).progs.get( 'App' ) ).find( ( w ) => 'js-style-write' === w.mechanism ).properties;
};

const reachOf = ( distance ) => {
	const written = propertiesOf( distance )[ 0 ];
	const records = FIX.records.map( ( r ) => ( 'J-07' === r.id ? { ...r, properties: [ { ...r.properties[ 0 ], expanded: written.expanded } ] } : r ) );
	const hit = recogniseBehaviour( records.find( ( r ) => 'J-07' === r.id ), { records, template: FIX.template } );
	return hit.blocks[ 'sgs/timeline' ].find( ( s ) => 'panelFocusReach' === s.attr )?.value;
};

test( 'MUST FAIL: a fade over 0.7 of the screen width is read as that reach', () => {
	assert.equal( reachOf( 'd / (vw * 0.7)' ), 0.7 );
} );

test( 'a second share, written the other way round, is read too', () => {
	assert.equal( reachOf( 'd / (0.5 * window.innerWidth)' ), 0.5 );
} );

test( 'negative control: a fade over one card width, or over the screen height, sets no reach', () => {
	assert.equal( reachOf( 'd / cr.width' ), undefined );
	assert.equal( reachOf( 'd / (window.innerHeight * 0.7)' ), undefined );
} );
