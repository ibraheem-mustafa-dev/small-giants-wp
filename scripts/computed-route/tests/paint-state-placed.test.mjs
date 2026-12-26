import test from 'node:test';
import assert from 'node:assert/strict';
import { calibrationForNode, placedParts } from '../lib/paint-state.mjs';
import { defaultPaint } from '../lib/fill-prop.mjs';

const BODY = '.sgs-card__body > .sgs-card__tag';
const PHOTO = '.sgs-card__media > .sgs-card__tag';
const paint = ( position, shadow ) => ( { 1440: { _position: position, _parentDisplay: 'flex', 'box-shadow': shadow } } );
const look = () => ( {
	elements: { '': paint( 'static', 'none' ), [ BODY ]: paint( 'static', 'none' ), [ PHOTO.replace( 'tag', 'note' ) ]: paint( 'absolute', 'none' ) },
	pathClasses: {},
	paintStates: { photo: { partsOnly: true, when: {}, elements: { [ PHOTO ]: paint( 'absolute', '1px 1px' ) } } },
} );
const rec = { targets: [ { slot: '', id: 'r' }, { slot: BODY, id: 't' } ] };
const reads = ( position ) => ( { widths: { 1440: { r: { position: 'static' }, t: { position } } } } );
const shadowAt = ( cal ) => defaultPaint( cal, BODY, 1440, 'box-shadow' );
const view = () => calibrationForNode( look(), { attributes: {} } );

test( 'a part the draft lays out of flow is compared with its paint in that place', () => {
	assert.equal( shadowAt( placedParts( view(), rec, reads( 'absolute' ) ) ), '1px 1px' );
} );

test( 'a part the draft keeps in flow is compared in flow', () => {
	assert.equal( shadowAt( placedParts( view(), rec, reads( 'static' ) ) ), 'none' );
} );

test( 'a path no second-place state added never stands in for the part', () => {
	const raw = look();
	delete raw.paintStates.photo.partsOnly;
	raw.elements[ PHOTO ] = paint( 'absolute', '1px 1px' );
	const cal = calibrationForNode( raw, { attributes: {} } );
	assert.equal( shadowAt( placedParts( cal, rec, reads( 'absolute' ) ) ), 'none' );
} );
