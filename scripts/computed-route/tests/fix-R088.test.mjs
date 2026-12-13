// R088: the article breadcrumb writes the draft's current crumb and switches off the automatic category crumb. Indus article: the draft trail is
// Home / Blog / Article, the last crumb a fixed literal ("Article", not a link) that is not the post's title. The block adds the post's category crumb
// (showTermCrumb defaults on) and uses the post title as the current crumb, so the clone showed an extra "Products" crumb.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import { trailSlots } from '../lib/skeleton-child-slots.mjs';
import { fixture, HERE } from './fix-skeleton-helper.mjs';

const els = fixture( 'fix-R088', 'indus-article-trail.inventory.json' ).elements;
const m = { byKey: Object.fromEntries( els.map( ( e ) => [ e.key, e ] ) ), kids: ( e ) => els.filter( ( k ) => k.parentKey === e.key ) };
// The trail rule's own config, as the standing decisions data holds it.
const rules = JSON.parse( fs.readFileSync( path.join( HERE, '..', 'data', 'skeleton-decisions.json' ), 'utf8' ) );
const cfg = JSON.stringify( rules ).match( /"trail":\s*(\{[^{}]*"middleUrl"[^{}]*\})/ ) && JSON.parse( JSON.stringify( rules ).match( /"trail":\s*(\{[^{}]*"middleUrl"[^{}]*\})/ )[ 1 ] );
const CAL = { linkColour: { slot: '.l', property: 'color' }, separatorColour: { slot: '.s', property: 'color' }, currentColour: { slot: '.c', property: 'color', state: 'current' } };
const address = ( e ) => ( null != e?.attrs?.href ? e.attrs.href.replace( /^#/, '' ) : null );

test( 'R088: Home / Blog / Article writes the current crumb "Article" and turns the automatic term and archive crumbs off', () => {
	const r = trailSlots( { cfg, host: els[ 0 ], m, finder: ( e ) => ( { tpl: e.key } ), settings: CAL, address, here: '/falak-rice-exclusive-uk-distribution', title: 'Falak rice: exclusive UK distribution', pageTitle: 'Falak rice: exclusive UK distribution' } );
	assert.equal( r.attributes.currentCrumbLabel, 'Article', `expected currentCrumbLabel Article, got ${ JSON.stringify( r.attributes ) }` );
	assert.equal( r.attributes.showTermCrumb, false, `expected showTermCrumb false (the draft draws no category crumb), got ${ JSON.stringify( r.attributes ) }` );
} );
