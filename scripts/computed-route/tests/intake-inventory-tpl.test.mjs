// Spec 48 FR-48-25, the template and stylesheet records (lib/intake-inventory-tpl.mjs::templateRecords) on a census
// written here (no browser): a value driven by an ancestor's style-hover custom property, and a reduced-motion record
// that lists every declaration of the matched @media block.
import test from 'node:test';
import assert from 'node:assert/strict';
import { templateRecords } from '../lib/intake-inventory-tpl.mjs';

const run = ( census ) => {
	const records = [];
	const add = ( prefix, record ) => {
		records.push( { prefix, ...record } );
		return records[ records.length - 1 ];
	};
	add.map = () => {};
	templateRecords( census, add );
	return records;
};

test( 'a transition on a var() value changed by an ancestor style-hover is a hover trigger with the resolved value', () => {
	const census = {
		sources: [ { component: 'App', file: 'App.dc.html', via: 'entry', logic: '', stamped: { elements: [
			{ n: '1', parent: null, tag: 'button', attrs: [ [ 'style', 'color:red' ], [ 'style-hover', '--cr:6px;--lx:5px' ] ], texts: [] },
			{ n: '2', parent: '1', tag: 'span', attrs: [ [ 'style', 'transform:translateX(var(--lx,0px));transition:transform .35s ease;' ] ], texts: [] },
		] } } ],
		rows: [ { id: 't@App:2', kind: 'transition', component: 'App', draftId: 'App:2', detail: { via: 'style', property: 'transition', value: 'transform .35s ease' } } ],
	};
	const rec = run( census ).find( ( r ) => 'TR' === r.prefix );
	assert.equal( rec.trigger.type, 'hover', JSON.stringify( rec.trigger ) );
	assert.match( rec.trigger.detail, /--lx/ );
	assert.equal( rec.properties[ 0 ].to, 'translateX(5px)' );
} );

test( 'a reduced-motion record lists every declaration of the matched @media block, not only the motion rows', () => {
	const body = '@media (prefers-reduced-motion: reduce) { * { transition-duration: .01ms !important; scroll-behavior: auto !important; } }';
	const census = {
		sources: [ { component: 'App', file: 'App.dc.html', via: 'entry', logic: '', stamped: { elements: [ { n: '1', parent: null, tag: 'sc-helmet', attrs: [], texts: [], body } ] } } ],
		rows: [ { id: 't@App:1', kind: 'transition', component: 'App', draftId: 'App:1', detail: { via: 'stylesheet', selector: '*', property: 'transition-duration', value: '.01ms !important' } } ],
	};
	const rm = run( census ).find( ( r ) => 'RM' === r.prefix );
	const names = rm.properties.map( ( p ) => p.property );
	assert.deepEqual( names, [ 'transition-duration', 'scroll-behavior' ] );
} );

// One element with inline animation declarations, as the census reads them (rows in declaration order).
const animated = ( declarations, extra = {} ) => {
	const rows = declarations.map( ( [ property, value ], i ) => ( { id: `k${ i }@App:1`, kind: 'keyframes', component: 'App', draftId: 'App:1', detail: { via: 'style', property, value } } ) );
	return run( {
		sources: [ { component: 'App', file: 'App.dc.html', via: 'entry', logic: '', stamped: { elements: [ { n: '1', parent: null, tag: 'a', attrs: [ [ 'style', declarations.map( ( d ) => d.join( ':' ) ).join( ';' ) ] ], texts: [] } ] } } ],
		rows, ...extra,
	} ).filter( ( r ) => 'K' === r.prefix );
};

test( 'an animation-delay written after the animation shorthand is the record\'s delay (the cascade gives the later longhand the win)', () => {
	const [ k, ...more ] = animated( [ [ 'animation', 'rise .5s both' ], [ 'animation-delay', '.15s' ] ] );
	assert.equal( more.length, 0 );
	assert.equal( k.delay_ms, 150 );
	assert.equal( k.duration_ms, 500 );
	assert.equal( k.fill, 'both' );
} );

test( 'a longhand written before the shorthand is reset by it, and a bound longhand leaves the parsed value', () => {
	assert.equal( animated( [ [ 'animation-delay', '.3s' ], [ 'animation', 'rise .5s both' ] ] )[ 0 ].delay_ms, 0 );
	assert.equal( animated( [ [ 'animation', 'rise .5s .2s both' ], [ 'animation-delay', '{{ d }}' ] ] )[ 0 ].delay_ms, 200 );
	assert.equal( animated( [ [ 'animation', 'rise .5s both' ], [ 'animation-timing-function', '{{ e }}' ] ] )[ 0 ].easing, 'ease' );
} );

test( 'the last of several longhands wins, and each longhand sets its own field', () => {
	const [ k ] = animated( [ [ 'animation', 'rise .5s both' ], [ 'animation-delay', '.1s' ], [ 'animation-delay', '250ms' ], [ 'animation-duration', '.8s' ], [ 'animation-iteration-count', '3' ], [ 'animation-timing-function', 'linear' ] ] );
	assert.deepEqual( [ k.delay_ms, k.duration_ms, k.iterations, k.easing ], [ 250, 800, 3, 'linear' ] );
} );

test( 'an animation-name with its timing in longhands only is one record carrying that timing', () => {
	const [ k, ...more ] = animated( [ [ 'animation-name', 'rise' ], [ 'animation-duration', '.5s' ], [ 'animation-delay', '.05s' ] ] );
	assert.equal( more.length, 0 );
	assert.deepEqual( [ k.duration_ms, k.delay_ms ], [ 500, 50 ] );
} );

test( 'a shorthand alone keeps its own delay (negative control)', () => {
	assert.equal( animated( [ [ 'animation', 'rise .5s .2s both' ] ] )[ 0 ].delay_ms, 200 );
} );

test( 'a stylesheet rule\'s animation-delay after its shorthand is the record\'s delay too', () => {
	const body = '.item { animation: rise .5s both; animation-delay: .1s; }';
	const rows = [ [ 'animation', 'rise .5s both' ], [ 'animation-delay', '.1s' ] ].map( ( [ property, value ], i ) => ( { id: `k${ i }@App:1`, kind: 'keyframes', component: 'App', draftId: 'App:1', detail: { via: 'stylesheet', selector: '.item', property, value } } ) );
	const ks = run( { sources: [ { component: 'App', file: 'App.dc.html', via: 'entry', logic: '', stamped: { elements: [ { n: '1', parent: null, tag: 'sc-helmet', attrs: [], texts: [], body } ] } } ], rows } ).filter( ( r ) => 'K' === r.prefix );
	assert.equal( ks.length, 1 );
	assert.deepEqual( [ ks[ 0 ].duration_ms, ks[ 0 ].delay_ms ], [ 500, 100 ] );
} );
