// A hold is never carried into a part with a resting colour of its own, nor into anything drawn inside it (Spec 48 FR-48-81): a
// title's colour held on hover does not reach the icon inside a read more that was coloured from the read more itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../lib/db.mjs';
import { fillStates } from '../lib/fill-state.mjs';
import { recordOwner } from '../lib/fill-resolve-element.mjs';

const db = openDb();
const snapshot = { palette: [], spacing: [], fontSizes: [] };
const W = [ 375, 768, 1440 ];
const TITLE = '.sgs-post-grid__title';
const MORE = '.sgs-post-grid__readmore';
const ICON = `${ MORE } > .sgs-post-grid__readmore-icon`;
const INK = 'rgb(30, 42, 60)';
const BLUE = 'rgb(10, 126, 168)';
const setting = ( slots, extra = {} ) => ( { slot: slots[ 0 ], slots, property: 'color', state: null, forms: [ 'hex', 'slug' ], transform: null, reachedAt: W, effects: [], variants: [ 0 ], ...extra } );
const hover = ( slot ) => setting( [ slot ], { state: 'hover', effects: [ `${ slot }|color` ], look: { [ slot ]: { color: Object.fromEntries( W.map( ( w ) => [ w, 'rgb(216, 202, 80)' ] ) ) } } } );
const cal = () => ( { elements: { '': {}, [ TITLE ]: {}, [ MORE ]: {}, [ ICON ]: {} }, settings: {
	titleColour: setting( [ TITLE ] ),
	readMoreColour: setting( [ MORE, ICON ] ),
	arrowColourTextHover: hover( ICON ),
} } );
// The title has no hover colour of its own: its only way in is through another part's slot.
const targets = [ { id: 'title', slot: TITLE }, { id: 'more', slot: MORE } ];
const run = ( { own = true } = {} ) => {
	const attributes = { className: 'cr-ref-x-0', titleColour: 'ink', readMoreColour: '#0A7EA8' };
	const tree = [ { name: 'sgs/post-grid', attributes, innerBlocks: [] } ];
	const rec = { index: 0, name: 'sgs/post-grid', targets };
	own && recordOwner( { flat: tree }, rec, targets[ 1 ], 'color', 'readMoreColour', true );
	const reads = { widths: Object.fromEntries( W.map( ( w ) => [ w, { title: { tag: 'h3', styles: { color: INK } }, more: { tag: 'span', styles: { color: BLUE } } } ] ) ), states: {} };
	fillStates( { tree, nodes: [ rec ], reads, calFor: () => cal(), db, snapshot, open: [] } );
	return tree[ 0 ].attributes;
};

test( 'MUST FAIL: the title\'s colour is not held on the hover of an icon inside a read more that has its own colour', () => {
	const attrs = run();
	assert.doesNotMatch( String( attrs.arrowColourTextHover ?? '' ), /ink|#1E2A3C/i );
} );

test( 'negative control: with the read more not coloured from itself, the title\'s colour is carried in as before', () => {
	assert.match( String( run( { own: false } ).arrowColourTextHover ?? '' ), /./ );
} );
