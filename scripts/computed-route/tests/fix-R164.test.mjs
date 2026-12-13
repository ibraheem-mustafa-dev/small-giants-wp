// R164 (D-11 A): Mama's sign-in draft (SignIn.dc.html) is its own page-map row, not folded into the my-account row; the my-account
// block's signedOutSignInUrl then points at it. Mama's saved handoff, read by lib/intake-pagemap.mjs::proposePageMap; no site.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { proposePageMap } from '../lib/intake-pagemap.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const FOLDER = path.resolve( HERE, '../../../sites/mamas-munches-redesign/handoff' );

test( 'SignIn.dc.html is a page of its own, and my-account folds nothing', { skip: ! fs.existsSync( FOLDER ) && 'no Mama\'s handoff in this checkout' }, () => {
	const { rows, routeSlug } = proposePageMap( { folder: FOLDER } );
	const own = rows.find( ( r ) => 'SignIn.dc.html' === r.route );
	assert.ok( own, `no page-map row holds route SignIn.dc.html (rows: ${ rows.map( ( r ) => r.route ).join( ', ' ) }; my-account folds ${ JSON.stringify( rows.find( ( r ) => 'my-account' === r.slug )?.folds ) })` );
	assert.notEqual( routeSlug[ 'SignIn.dc.html' ] ?? routeSlug.get?.( 'SignIn.dc.html' ), 'my-account' );
	assert.deepEqual( rows.find( ( r ) => 'my-account' === r.slug ).folds ?? [], [] );
} );

test( 'the sign-in page owns its sign-in, register, forgot and reset forms as WooCommerce parts, and my-account keeps the account forms', { skip: ! fs.existsSync( FOLDER ) && 'no Mama\'s handoff in this checkout' }, () => {
	const { rows } = proposePageMap( { folder: FOLDER } );
	const own = rows.find( ( r ) => 'SignIn.dc.html' === r.route );
	assert.equal( own.slug, 'sign-in' );
	assert.equal( own.postType, 'page' );
	assert.deepEqual( own.parts.map( ( p ) => [ p.label, p.owner ] ), [ [ 'doSignin', 'woocommerce' ], [ 'doRegister', 'woocommerce' ], [ 'doForgot', 'woocommerce' ], [ 'doReset', 'woocommerce' ] ] );
	const account = rows.find( ( r ) => 'my-account' === r.slug );
	assert.deepEqual( account.parts.filter( ( p ) => 'form' === p.kind ).map( ( p ) => p.label ), [ 'saveAddress', 'saveDetails', 'savePw' ] );
} );

test( 'a client whose one page holds the sign-in form and the change-password form, or has no account page, gets no sign-in row', () => {
	for ( const client of [ 'eye-care-ward-end', 'indus-foods' ] ) {
		const folder = path.resolve( HERE, `../../../sites/${ client }/handoff` );
		const { rows } = proposePageMap( { folder } );
		assert.equal( rows.filter( ( r ) => /sign-?in/.test( r.slug ) ).length, 0, `${ client } rows: ${ rows.map( ( r ) => r.slug ).join( ', ' ) }` );
	}
} );

// A copy of Mama's handoff with one draft file edited, read as the page map reads it.
function mapWith( file, edit ) {
	const copy = fs.mkdtempSync( path.join( os.tmpdir(), 'r164-' ) );
	fs.cpSync( FOLDER, copy, { recursive: true } );
	const at = path.join( copy, file );
	const text = fs.readFileSync( at, 'utf8' );
	const edited = edit( text );
	assert.notEqual( edited, text, `the edit of ${ file } changed nothing` );
	fs.writeFileSync( at, edited );
	try {
		return proposePageMap( { folder: copy } ).rows;
	} finally {
		fs.rmSync( copy, { recursive: true, force: true } );
	}
}

test( 'negative controls: no account page with a change-password form, or a sign-in page that holds one itself, leaves the sign-in draft folded', { skip: ! fs.existsSync( FOLDER ) && 'no Mama\'s handoff in this checkout' }, () => {
	const noChange = mapWith( 'Account.dc.html', ( t ) => t.replaceAll( 'autocomplete="current-password"', 'autocomplete="off"' ) );
	assert.equal( noChange.find( ( r ) => 'SignIn.dc.html' === r.route ), undefined, 'the account page has no change-password form, so the sign-in page is not told apart' );
	assert.deepEqual( noChange.find( ( r ) => 'my-account' === r.slug ).folds, [ 'SignIn.dc.html' ] );
	const both = mapWith( 'SignIn.dc.html', ( t ) => t.replace( '<form noValidate="{{ true }}" onSubmit="{{ doSignin }}"', '<form onSubmit="{{ doChange }}"><input type="password" autocomplete="current-password"></form><form noValidate="{{ true }}" onSubmit="{{ doSignin }}"' ) );
	assert.equal( both.find( ( r ) => 'SignIn.dc.html' === r.route ), undefined, 'the sign-in page holds a change-password form itself' );
} );
