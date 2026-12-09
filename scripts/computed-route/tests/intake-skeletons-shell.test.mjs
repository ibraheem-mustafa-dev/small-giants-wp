// A menu the header opens, named by several template ids whose last is a condition choosing the panel's content (a mega
// menu's `sc-if isSimple`), is rooted at the shell holding that condition (lib/intake-skeletons.mjs::surfaceRoots): the box
// that paints the panel (its width cap, ground, border, radius, shadow and the gap above it). Rooted at the condition's
// output, the shell was never read, so every panel took the nav's full width and opened flush to the header. MUST FAIL: the
// mega record roots at the shell; negative controls: a shell holding a rendered child, a record whose parent is no header,
// a last id that renders, a single id, and a condition outside the first id keep the record's last id.
import test from 'node:test';
import assert from 'node:assert/strict';
import { surfaceRoots } from '../lib/intake-skeletons.mjs';

const row = ( n, tag, parent ) => ( { kind: 'template-element', draftId: `Site:${ n }`, component: 'Site', detail: { tag, inFor: false, parent } } );
// 60 header; 63 sc-if open > 64 positioning div > 65 shell > 66 / 84 sc-if > 67 / 85 content.
const ROWS = [ row( 60, 'header', null ), row( 63, 'sc-if', '60' ), row( 64, 'div', '63' ), row( 65, 'div', '64' ), row( 66, 'sc-if', '65' ), row( 67, 'div', '66' ), row( 84, 'sc-if', '65' ), row( 85, 'div', '84' ) ];
const HEADER = { id: 'S-1', kind: 'header', name: 'Header', dc: 'Site', template_tpl_id: '60' };
const rootOf = ( record, rows = ROWS, parent = HEADER ) => surfaceRoots( { folder: '.', census: { rows }, records: [ parent, { id: 'S-2', name: 'About mega menu', dc: 'Site', parent: parent.id, ...record } ] } ).surfaces.find( ( s ) => 'S-2' === s.id )?.rootTpl;

test( 'MUST FAIL: a mega menu named by its open condition and its content condition roots at the shell between them', () => {
	assert.equal( rootOf( { kind: 'menu', template_tpl_id: [ '63', '66' ] } ), '65' );
	assert.equal( rootOf( { kind: 'menu', template_tpl_id: [ '63', '84' ] } ), '65', 'each panel the shell switches between' );
} );

test( 'the record keeps its last id where no shell holds the condition (negative controls)', () => {
	// The shell also renders a child of its own: it is no shell around switchable content.
	assert.equal( rootOf( { kind: 'menu', template_tpl_id: [ '63', '66' ] }, [ ...ROWS, row( 70, 'p', '65' ) ] ), '66' );
	// The menu is not opened from a header.
	assert.equal( rootOf( { kind: 'menu', template_tpl_id: [ '63', '66' ] }, ROWS, { ...HEADER, kind: 'page' } ), '66' );
	// The last id renders.
	assert.equal( rootOf( { kind: 'menu', template_tpl_id: [ '63', '67' ] } ), '67' );
	// One id only.
	assert.equal( rootOf( { kind: 'menu', template_tpl_id: '66' } ), '66' );
	// The condition does not sit inside the first id.
	assert.equal( rootOf( { kind: 'menu', template_tpl_id: [ '60', '66' ] }, ROWS.map( ( r ) => ( '63' === r.draftId.split( ':' )[ 1 ] ? row( 63, 'sc-if', null ) : r ) ) ), '66' );
	// Only conditions between the first id and the condition: no rendered box to root at.
	assert.equal( rootOf( { kind: 'menu', template_tpl_id: [ '64', '66' ] }, ROWS.map( ( r ) => ( '65' === r.draftId.split( ':' )[ 1 ] ? row( 65, 'sc-if', '64' ) : r ) ) ), '66' );
} );
