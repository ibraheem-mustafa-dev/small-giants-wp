// A part every page carries that changes on a sign-in value is built both ways (lib/skeleton-sign-in.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { signInBranches, signInNames, signInPass, customerFacts } from '../lib/skeleton-sign-in.mjs';
import { dataBranches } from '../lib/skeleton-data-branches.mjs';
import { loadDraft } from '../lib/intake-ast.mjs';
import { openDb } from '../lib/db.mjs';

// A planted header: an account link whose address and label the logic changes, a button with a signed-in dot, a signed-out
// invitation and a signed-in greeting reading the customer's first name. The names differ from any real draft's.
const LOGIC = `class Component extends DCLogic {
  renderVals() {
    const M = window.STORE;
    const member = M ? M.who() : false;
    return {
      isLoggedIn: member, loggedOut: !member,
      to: member ? 'Mine.dc.html' : 'Enter.dc.html', label: member ? 'My things' : 'Come in',
      friend: member ? (M.get().given || 'pal') : '', tone: member ? 'a' : 'a'
    };
  }
}`;
const FORM = '<form><input name="first" autocomplete="given-name" value="{{ form.given }}"></form>';

function plant( logic = LOGIC ) {
	const dir = fs.mkdtempSync( path.join( os.tmpdir(), 'sign-in-' ) );
	fs.writeFileSync( path.join( dir, 'Bar.dc.html' ), `<!DOCTYPE html><html><body><x-dc><div>${ FORM }</div></x-dc><script type="text/x-dc" data-dc-script>${ logic }</script></body></html>` );
	// `shown`: whether the branch is drawn at rest (signed out).
	const el = ( tag, { parent = [], scIf = [], holes = [], value, shown = false } = {} ) => ( { template: { tag, parentChain: parent, membership: { scIf: scIf.map( ( key ) => ( { key } ) ), scFor: [] }, own: { value }, holes, words: '' }, logic: { holes: 'sc-if' === tag ? { 'attr:value#0': { 1440: { v: [ { t: 'boolean', v: Boolean( shown ) } ] } } } : {} } } );
	const hole = ( where, expr ) => ( { id: `${ where }#0`, where, expr } );
	const record = { elements: {
		'Bar/1': el( 'a', { holes: [ hole( 'attr:href', 'to' ), hole( 'attr:aria-label', 'label' ) ] } ),
		'Bar/2': el( 'button' ),
		'Bar/3': el( 'sc-if', { parent: [ 'Bar/2' ], holes: [ hole( 'attr:value', 'isLoggedIn' ) ], value: '{{ isLoggedIn }}' } ),
		'Bar/4': el( 'sc-if', { holes: [ hole( 'attr:value', 'loggedOut' ) ], value: '{{ loggedOut }}', shown: true } ),
		'Bar/5': el( 'div', { parent: [ 'Bar/4' ], scIf: [ 'Bar/4' ] } ),
		'Bar/6': el( 'sc-if', { holes: [ hole( 'attr:value', 'isLoggedIn' ) ], value: '{{ isLoggedIn }}' } ),
		'Bar/7': el( 'p', { parent: [ 'Bar/6' ], scIf: [ 'Bar/6' ] } ),
	} };
	return { dir, record, draft: loadDraft( dir, 'Bar.dc.html' ) };
}
const inventory = { elements: [ { key: 'Root/1#0' }, { key: 'Root/5#0' }, { key: 'Root/7#0', srcOwnText: 'Hi {{ friend }}!' } ] };
const tree = () => [ { name: 'sgs/container', attributes: {}, innerBlocks: [
	{ name: 'sgs/icon', attributes: { linkUrl: '/enter/' }, draftRef: { tpl: 'Root/1#0' }, innerBlocks: [] },
	{ name: 'sgs/container', attributes: {}, draftRef: { tpl: 'Root/5#0' }, innerBlocks: [] },
	{ name: 'sgs/heading', attributes: {}, draftRef: { tpl: 'Root/7#0' }, innerBlocks: [] },
] } ];
const link = ( href ) => ( { 'Mine.dc.html': '/mine/', 'Enter.dc.html': '/enter/' } )[ href ] ?? null;
const run = ( p, t = tree() ) => ( { tree: t, ...signInPass( { tree: t, inventory, record: p.record, entry: 'Bar', draftOf: () => p.draft, link, customer: customerFacts( p.dir ), db: openDb() } ) } );

test( 'the sign-in names are the logged-in and logged-out values and what they are read from', () => {
	const { draft } = plant();
	assert.deepEqual( [ ...signInNames( draft.idx ) ], [ [ 'isLoggedIn', 1 ], [ 'member', 1 ], [ 'loggedOut', -1 ] ] );
} );

test( 'MUST FAIL: the inventory forces the signed-in branch, not the signed-out one and not a dot inside a button', () => {
	const { dir, record } = plant();
	assert.deepEqual( signInBranches( { folder: dir, record, find: dataBranches } ).map( ( b ) => b.el ), [ 'Bar/6' ] );
} );

test( 'MUST FAIL: both sides are shown to their visitors, the link is copied for signed-in ones and the name is bound', () => {
	const out = run( plant() );
	assert.deepEqual( out.problems, [] );
	const [ signedOut, signedIn, invitation, greeting ] = out.tree[ 0 ].innerBlocks;
	assert.deepEqual( signedOut.attributes, { linkUrl: '/enter/', sgsConditionLoggedIn: 'logged-out' } );
	assert.deepEqual( signedIn.attributes, { linkUrl: '/mine/', ariaLabel: 'My things', sgsConditionLoggedIn: 'logged-in' } );
	assert.deepEqual( signedIn.decided, { linkUrl: '/mine/', ariaLabel: 'My things' }, 'the signed-out read of the draft never replaces them' );
	assert.equal( signedIn.draftRef.tpl, 'Root/1#0' );
	assert.equal( invitation.attributes.sgsConditionLoggedIn, 'logged-out' );
	assert.equal( greeting.attributes.sgsConditionLoggedIn, 'logged-in' );
	assert.deepEqual( greeting.attributes.metadata.bindings.content, { source: 'sgs/customer', args: { key: 'first_name', format: 'Hi %s!' } } );
	assert.equal( greeting.decided.content, 'Hi pal!' );
} );

test( 'MUST FAIL: values declared in one object and returned through Object.assign are read', () => {
	const p = plant( `class Component extends DCLogic { renderVals() {
  const who = this.state.who;
  const base = { signedIn: !!who, label: who ? 'My things' : 'Come in', to: who ? 'Mine.dc.html' : 'Enter.dc.html' };
  return Object.assign(base, { wide: true });
} }` );
	assert.deepEqual( [ ...signInNames( p.draft.idx ) ], [ [ 'signedIn', 1 ], [ 'who', 1 ] ] );
	const [ signedOut, signedIn ] = run( p ).tree[ 0 ].innerBlocks;
	assert.equal( signedOut.attributes.sgsConditionLoggedIn, 'logged-out' );
	assert.deepEqual( signedIn.decided, { linkUrl: '/mine/', ariaLabel: 'My things' } );
} );

test( 'a draft whose logic has no sign-in value is left as it is', () => {
	const p = plant( `class Component extends DCLogic { renderVals() { const wide = window.W; return { isWide: wide, label: wide ? 'a' : 'b' }; } }` );
	const out = run( p );
	assert.deepEqual( out.tree, tree() );
	assert.deepEqual( out.placed, [] );
} );
