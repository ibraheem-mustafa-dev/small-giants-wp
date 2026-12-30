// A draft's choice chips carry no `name`, so the field they are takes its name and how many it picks from the script
// (lib/fill-form-behaviour.mjs::chipPickOf): the state the chips' `aria-pressed` test reads. lib/fill-form.mjs::formWrites
// then finds the required copy under that name and writes `multiSelect` with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { formWrites, formSources } from '../lib/fill-form.mjs';
import { chipPickOf } from '../lib/fill-form-behaviour.mjs';
import { openDb } from '../lib/db.mjs';

const FIX = path.join( path.dirname( fileURLToPath( import.meta.url ) ), 'fixtures', 'form-behaviour' );
const read = ( ...p ) => JSON.parse( fs.readFileSync( path.join( FIX, ...p ), 'utf8' ) );

// An invented draft: one `sc-for` of pressed buttons whose list the script builds with `script`.
function invented( script ) {
	const folder = fs.mkdtempSync( path.join( os.tmpdir(), 'chip-pick-' ) );
	fs.writeFileSync( path.join( folder, 'Menu.dc.html' ), `<html><body><x-dc><div><sc-for list="{{ sizes }}" as="sz"><button aria-pressed="{{ sz.chosen }}">{{ sz.l }}</button></sc-for></div></x-dc><script type="text/x-dc" data-dc-script>class M { renderVals() { ${ script } } }</script></body></html>` );
	const el = ( key, tag, attrs, parentChain ) => [ key, { template: { key, component: 'Menu', tag, attrs, parentChain } } ];
	const elements = Object.fromEntries( [
		el( 'Menu/1', 'div', {}, [] ),
		el( 'Menu/2', 'sc-for', { list: '{{ sizes }}', as: 'sz' }, [ 'Menu/1' ] ),
		el( 'Menu/3', 'button', { 'aria-pressed': '{{ sz.chosen }}' }, [ 'Menu/2', 'Menu/1' ] ),
	] );
	return chipPickOf( { factRecord: { elements }, key: 'Menu/1', folder } );
}

test( 'MUST FAIL: chips whose pressed test is `list.includes( item )` pick several, under the list\'s name', () => {
	assert.deepEqual( chipPickOf( { factRecord: read( 'indus', 'facts.json' ), key: 'EnquiryForm/11', folder: path.join( FIX, 'indus' ) } ), { key: 'topic', multi: true } );
} );

test( 'a `===` test picks one, a test written inline counts, and a list with no pressed test picks nothing', () => {
	assert.deepEqual( invented( 'return { sizes: S.map((l) => { const chosen = this.state.size === l; return { l, chosen }; }) };' ), { key: 'size', multi: false } );
	assert.deepEqual( invented( 'const { extras } = this.state; return { sizes: S.map((l) => ({ l, chosen: extras.has(l) })) };' ), { key: 'extras', multi: true } );
	assert.equal( invented( 'return { sizes: S.map((l) => ({ l, chosen: l.popular })) };' ), null );
	assert.equal( invented( 'return { sizes: S };' ), null );
} );

test( 'MUST FAIL: the chips field is written several-choice, required and with the draft\'s own line', () => {
	const facts = read( 'indus', 'facts.json' );
	const tree = read( 'indus', 'form-enquiry.skeleton.json' );
	const flat = [];
	const walk = ( list ) => list.forEach( ( n ) => {
		flat.push( n );
		walk( n.innerBlocks || [] );
	} );
	walk( tree );
	const nodes = flat.map( ( n, index ) => ( { index, name: n.name, targets: n.draftRef ? [ { slot: '', id: `t${ index }`, finder: { tpl: n.draftRef.tpl } } ] : [] } ) );
	const controls = { 'Root>EnquiryForm@468#0/11#0': { tag: 'div', type: null, id: null, name: null, required: false, chips: [ { label: 'Catering equipment', description: '' }, { label: 'Food service', description: '' } ] } };
	const reads = { widths: { 1440: Object.fromEntries( flat.map( ( n, i ) => [ `t${ i }`, { form: controls[ n.draftRef?.tpl ] || null } ] ) ) } };
	const db = openDb();
	const folder = path.join( FIX, 'indus' );
	const out = formWrites( { rawSnapshot: null, nodes, flat, refOf: ( n ) => `n${ flat.indexOf( n ) }`, reads, facts, db, component: 'EnquiryForm', sources: formSources( folder, facts, 'EnquiryForm' ), folder } );
	db.close();
	const tiles = Object.fromEntries( out.writes.filter( ( w ) => 'sgs/form-field-tiles' === w.block ).map( ( w ) => [ w.attr, w.after ] ) );
	assert.equal( tiles.multiSelect, true );
	assert.equal( tiles.required, true );
	assert.equal( tiles.msgRequired, 'Please choose at least one topic' );
} );
