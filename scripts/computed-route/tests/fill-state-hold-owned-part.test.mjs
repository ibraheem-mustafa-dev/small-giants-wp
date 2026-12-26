// A hold is not carried to a part whose colour another setting owns (lib/fill-state.mjs::holdSlots): a card's pointed-at
// text colour, read on the whole grid, never lands in the hover setting of a line that has its own resting colour. The part is
// matched by its class, so the copy the block draws on the picture is the same line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { holdDefaults } from '../lib/fill-state.mjs';
import { recordOwner } from '../lib/fill-resolve-element.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const W = [ 375, 768, 1440 ];
const ITEM = '.sgs-card-grid__item:nth-of-type(1)';
const BODY = `${ ITEM } > .sgs-card-grid__body > .sgs-card-grid__subtitle`;
const PICTURE = `${ ITEM } > .sgs-card-grid__image-wrap > .sgs-card-grid__overlay > .sgs-card-grid__subtitle`;
const setting = ( state, slots, extra = {} ) => ( { property: 'color', state, slot: slots[ 0 ], slots, effects: slots.map( ( s ) => `${ s }|color` ), reaches: [], ...extra } );
const cal = {
	block: 'sgs/card-grid',
	settings: {
		subtitleColour: setting( null, [ BODY, PICTURE ] ),
		subtitleColourHover: setting( 'hover', [ BODY, PICTURE ] ),
	},
	elements: { '': {}, [ ITEM ]: {}, [ BODY ]: {}, [ PICTURE ]: {} },
	discovered: {},
};
const BLACK = 'rgb(20, 20, 20)';
const GREY = 'rgb(119, 113, 106)';

const run = ( { own } ) => {
	const node = { name: 'sgs/card-grid', attributes: { subtitleColour: GREY }, innerBlocks: [] };
	const st = { flat: [ node ] };
	const rec = { index: 0, name: 'sgs/card-grid', targets: [ { id: 'root', slot: '' }, { id: 'sub', slot: BODY } ] };
	own && recordOwner( st, rec, rec.targets[ 1 ], 'color', 'subtitleColour', true );
	const reads = { widths: Object.fromEntries( W.map( ( w ) => [ w, { root: { tag: 'div', styles: { color: BLACK } }, sub: { tag: 'span', styles: { color: GREY } } } ] ) ) };
	const out = holdDefaults( { node, ref: 'cr-ref-x-0', rec, target: rec.targets[ 0 ], cal, db, snapshot, reads, drafts: new Map(), held: new Set( [ 'hover' ] ), interaction: new Set( [ 'hover' ] ) } );
	return { ...out, attrs: node.attributes };
};

test( 'MUST FAIL: the grid root hold does not paint the line that has its own colour', () => {
	const r = run( { own: true } );
	assert.equal( r.attrs.subtitleColourHover, undefined );
	assert.deepEqual( r.writes, [] );
} );

test( 'negative control: a line no setting owns is still held from the root', () => {
	const r = run( { own: false } );
	assert.ok( r.attrs.subtitleColourHover );
} );
