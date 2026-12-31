// Spec 48 FR-48-92: a product whose draft record states a picture fit or ground of its own has its pictures composed that way
// (lib/catalogue-picture.mjs). The reader takes the share, shape and ground from the draft code; the catalogue step draws the
// picture under php (GD) against the stand-in WooCommerce and uploads it as a new attachment; a product whose record states
// neither keeps the draft's file. Needs `php` with GD on PATH.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { catalogueImages, planCatalogue, readCatalogueState } from '../lib/site-build-catalogue.mjs';
import { readCatalogue } from '../lib/catalogue-read.mjs';
import { ROWS, run, seed, setup, shop } from './fixtures/catalogue/php-shop.mjs';
import { repoWith } from './fixtures/catalogue/repo.mjs';

const php = ( code, ...args ) => {
	const r = spawnSync( 'php', [ '-r', code, '--', ...args ], { encoding: 'utf8' } );
	assert.equal( r.status, 0, r.stderr || r.stdout );
	return r.stdout;
};
const LOGO = 'sites/demo/handoff/assets/mark.png';
// The fixture draft with a 66x40 blue mark for the jar: the record states `states`, the product page draws `p.look` so.
const stating = ( states ) => ( dir ) => {
	php( '$i = imagecreatetruecolor( 66, 40 ); imagefill( $i, 0, 0, imagecolorallocate( $i, 0, 0, 255 ) ); imagepng( $i, $argv[1] );', path.join( dir, 'assets', 'mark.png' ) );
	const data = path.join( dir, 'data.js' );
	fs.writeFileSync( data, fs.readFileSync( data, 'utf8' ).replace( "img: A + 'jar.svg', gallery: [A + 'jar.svg', A + 'jar-side.svg'],", `img: A + 'mark.png', gallery: [A + 'mark.png'], ${ states }` ) );
	const page = path.join( dir, 'Item.dc.html' );
	fs.writeFileSync( page, fs.readFileSync( page, 'utf8' )
		.replace( '<h1>{{ p.name }}</h1>', '<div style="aspect-ratio:1 / 1;background-color:{{ ground }};background-size:{{ size }}"></div><h1>{{ p.name }}</h1>' )
		.replace( "      p,\n", "      p,\n      ground: p.paper || '#F3E6CC', size: p.look === 'contain' ? '66%' : 'cover',\n" ) );
};
const jarOf = ( states ) => readCatalogue( { repo: repoWith( 'shared', stating( states ) ), client: 'demo', rows: ROWS } ).catalogue.products;
// [ width, height, corner colour, centre colour ] of a picture file.
const pixels = ( file ) => JSON.parse( php( '$i = imagecreatefromstring( file_get_contents( $argv[1] ) ); $w = imagesx( $i ); $h = imagesy( $i ); $at = function ( $x, $y ) use ( $i ) { $c = imagecolorsforindex( $i, imagecolorat( $i, $x, $y ) ); return sprintf( "#%02x%02x%02x", $c["red"], $c["green"], $c["blue"] ); }; echo json_encode( array( $w, $h, $at( 0, 0 ), $at( intdiv( $w, 2 ), intdiv( $h, 2 ) ) ) );', file ) );

test( 'MUST FAIL: a record stating a fit and a ground carries the draft share, shape and ground; other records carry none', () => {
	const products = jarOf( "look: 'contain', paper: '#F9D5D3'," );
	assert.deepEqual( products[ 0 ].picture, { share: 66, aspect: 1, ground: '#f9d5d3' } );
	assert.deepEqual( products.slice( 1 ).map( ( p ) => p.picture ), [ undefined, undefined ] );
} );

test( 'MUST FAIL: a fit alone takes the ground the draft falls back to, a ground alone takes no share', () => {
	assert.deepEqual( jarOf( "look: 'contain'," )[ 0 ].picture, { share: 66, aspect: 1, ground: '#f3e6cc' } );
	assert.deepEqual( jarOf( "paper: '#123456'," )[ 0 ].picture, { ground: '#123456' } );
} );

test( 'a record stating neither, or the fit every product has, keeps the draft file', () => {
	assert.equal( jarOf( '' )[ 0 ].picture, undefined );
	assert.equal( jarOf( "look: 'cover'," )[ 0 ].picture, undefined );
} );

test( 'MUST FAIL: the step uploads the composed tile as a new attachment, in place of the plain picture a product already has', () => {
	const { repo, catalogue } = setup( { edit: stating( "look: 'contain', paper: '#F9D5D3'," ) } );
	const images = catalogueImages( repo, catalogue );
	const key = `${ LOGO }#fit66-on-f9d5d3`;
	assert.equal( images[ key ].name, 'mark-fit66-on-f9d5d3.png' );
	assert.equal( images[ LOGO ], undefined, 'the plain picture is not uploaded for this product' );
	// The site's product already wears the plain copy of the mark, as thumbnail and gallery.
	const st = seed( { extra: { thumb: 60, gallery: [ 60 ] } } );
	st.posts[ 60 ] = { type: 'attachment', parent: 0, status: 'inherit', name: 'att60', slug: 'att60', sku: '', price: '', thumb: 0, gallery: [], attrs: {}, defaults: {}, vattrs: {}, meta: { _sgs_draft_asset: images[ key ].plain.sha, _wp_attached_file: '2026/10/mark.png' } };
	const s = shop( st );
	const plan = planCatalogue( catalogue, readCatalogueState( s.runPhp, catalogue, images ) );
	assert.match( plan.actions[ 0 ].say, /image \(as the draft composes it, in place of the plain picture\), gallery of 1/ );
	const done = run( repo, s.runPhp, true );
	assert.equal( done.code, 0, done.out.join( '\n' ) );
	const after = s.state();
	const thumb = after.posts[ 50 ].thumb;
	assert.notEqual( thumb, 60 );
	assert.equal( after.posts[ thumb ].meta._sgs_draft_asset, images[ key ].sha );
	assert.deepEqual( after.posts[ 50 ].gallery, [ thumb ] );
	assert.deepEqual( pixels( after.files[ thumb ] ), [ 100, 100, '#f9d5d3', '#0000ff' ], '66 px of mark on a 100 px tile of the draft ground' );
	assert.ok( done.out.some( ( l ) => /a fresh read plans 0/.test( l ) ), done.out.join( '\n' ) );
} );
