// R068: the breadcrumb's middle crumb follows the draft's words. Indus apply: the trail is Home / Trade / Apply for Trade Account, and the "Trade" link
// goes to #/apply, the page the trail is on. lib/skeleton-child-slots.mjs::trailSlots dropped a middle crumb whose address equals the page's even
// when its words differ from the current crumb's, so the clone showed Apply for Trade Account twice and no Trade.
import test from 'node:test';
import assert from 'node:assert/strict';
import { trailSlots } from '../lib/skeleton-child-slots.mjs';
import { fixture } from './fix-skeleton-helper.mjs';

const els = fixture( 'fix-R068', 'indus-apply-trail.inventory.json' ).elements;
const m = { byKey: Object.fromEntries( els.map( ( e ) => [ e.key, e ] ) ), kids: ( e ) => els.filter( ( k ) => k.parentKey === e.key ) };
const CFG = { link: 'linkColour', separator: 'separatorColour', current: 'currentColour', homeLabel: 'homeLabel', middleLabel: 'middleCrumbLabel', middleUrl: 'middleCrumbUrl', glyph: 'separator' };
const CAL = { linkColour: { slot: '.l', property: 'color' }, separatorColour: { slot: '.s', property: 'color' }, currentColour: { slot: '.c', property: 'color', state: 'current' } };
const address = ( e ) => ( null != e?.attrs?.href ? e.attrs.href.replace( /^#/, '' ) : null );

test( 'R068: the middle crumb "Trade" stays when its address is the page\'s own but its words differ from the current crumb', () => {
	const r = trailSlots( { cfg: CFG, host: els[ 0 ], m, finder: ( e ) => ( { tpl: e.key } ), settings: CAL, address, here: '/apply' } );
	assert.equal( r.attributes.homeLabel, 'Home' );
	assert.equal( r.attributes.middleCrumbLabel, 'Trade', `expected middleCrumbLabel "Trade", got ${ JSON.stringify( r.attributes ) } (${ r.notes.join( '; ' ) })` );
} );
