// A block can draw one part twice: the add-to-basket button in the configuration column and again inside the phone basket bar.
// A shop part's draft element is measured on the copy outside the other part, even when the calibration placed that part's
// settings on the inner copy only (lib/part-derive-shop.mjs::outsideCopy). Real framework DB, Mama's shop-parts record.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { openDb } from '../lib/db.mjs';
import { skeletonNodes } from '../lib/fill-skeleton.mjs';
import { shopPartTargets } from '../lib/part-derive-shop.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const record = JSON.parse( fs.readFileSync( path.join( HERE, '../../../sites/mamas-munches-redesign/build/shop-parts.json' ), 'utf8' ) );
const FACTS = JSON.parse( fs.readFileSync( path.join( HERE, 'fixtures/fix-R136/mamas-buybox-facts.json' ), 'utf8' ) );
const db = openDb();
const button = record.surfaces.flatMap( ( s ) => s.parts ).find( ( p ) => p.id === 'buybox-add-to-basket' );
const BAR = '.sgs-buybox__bar';
const INNER = `${ BAR } > button`;
const OUTER = '.sgs-buybox__config-col > form > button';
const set = ( slot ) => ( { slot, slots: [ slot ] } );
const calWith = ( pathClasses ) => ( { block: 'sgs/buybox', elements: {}, pathClasses, settings: { stickyBarBackground: set( BAR ), addToCartWidthType: set( INNER ) } } );
const targets = ( cal, facts = FACTS ) => {
	const nodes = skeletonNodes( [ { name: 'sgs/buybox', draftRef: { tpl: 'Root/1#0' }, attributes: {}, innerBlocks: [] } ] );
	return shopPartTargets( { record: { surfaces: [ { kind: 'buybox', parts: [ button ] } ] }, nodes, facts, rootComponent: 'Product', db, calFor: () => cal } ).added.map( ( a ) => a.slot );
};

test( 'MUST FAIL: the button is measured on its copy outside the basket bar', () => {
	assert.deepEqual( targets( calWith( { [ INNER ]: [ 'btn', 'add' ], [ OUTER ]: [ 'btn', 'add', 'add--price' ] } ) ), [ OUTER ] );
} );

test( 'a part drawn once, inside another part, keeps its place', () => {
	assert.deepEqual( targets( calWith( { [ INNER ]: [ 'btn', 'add' ], [ OUTER ]: [ 'btn' ] } ) ), [ INNER ] );
} );
