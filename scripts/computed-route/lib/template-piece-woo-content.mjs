// The content of WooCommerce's Cart and Checkout blocks on the cart and checkout templates (Spec 48 FR-48-87, data/template-pieces.json
// kind `woo-content`, R250). The skeleton placed the page's Cart or Checkout block at the draft's commerce region
// (lib/skeleton-commerce-region.mjs::commerceRegion; lib/template-piece-woo-layout.mjs stands it in for the region's layout), a bare
// node. This piece gives it its inner blocks: WooCommerce's default composition (the theme's content part) with what the draft draws on
// top, so the steps' titles, the place-order button's words, the terms line, the gift switch, the notes and the empty basket are nodes of
// the template's tree like any other (lib/woo-content-tree.mjs). Fill then writes their settings, the build builds them and Solve judges
// them. The block's own settings the region node already holds stay; the draft's words are added to them.
import path from 'node:path';
import { catalogueProducts } from './site-build-cart-content.mjs';
import { wordingConditions } from './draft-wordings.mjs';
import { wooContentNode } from './woo-content-tree.mjs';
import { regionRule } from './template-piece-woo-layout.mjs';
import { WC, checkoutCouponTitle, noteRowsOf, snapshotOf } from './site-build-checkout-content.mjs';
import { resolveDraftLink } from './draft-link.mjs';
import { readTargets, recordSites } from './site-targets.mjs';

// The region's node: the one block of the role's name that the draft has no element for.
function regionNode( tree, name ) {
	for ( const n of tree || [] ) {
		if ( name === n.name && ! n.draftRef ) {
			return n;
		}
		const inner = regionNode( n.innerBlocks, name );
		if ( inner ) {
			return inner;
		}
	}
	return null;
}

const namedNode = ( tree, name ) => ( tree || [] ).reduce( ( found, n ) => found || ( name === n.name ? n : namedNode( n.innerBlocks, name ) ), null );

// What the draft draws at the top of its form column (its eyebrow and page heading, which lib/template-piece-woo-layout.mjs
// sets as the nodes right before the block) goes to the top of the Checkout block's own form column: above the block those
// nodes span both columns and push the order summary down the page.
function headIntoFormColumn( tree, region, inventory ) {
	const column = namedNode( region.innerBlocks, WC.fields );
	const at = region.draftStandsFor?.tpl;
	if ( ! column || ! at ) {
		return { tree, moved: [] };
	}
	const parents = new Map( ( inventory.elements || [] ).map( ( e ) => [ e.key, e.parentKey ] ) );
	const inRegion = ( key ) => {
		for ( let k = parents.get( key ); k; k = parents.get( k ) ) {
			if ( k === at ) {
				return true;
			}
		}
		return false;
	};
	let moved = [];
	const lift = ( list ) => {
		const i = list.indexOf( region );
		if ( i < 0 ) {
			return list.map( ( n ) => ( n.innerBlocks?.length ? { ...n, innerBlocks: lift( n.innerBlocks ) } : n ) );
		}
		let from = i;
		while ( from > 0 && inRegion( list[ from - 1 ].draftRef?.tpl ) ) {
			from--;
		}
		moved = list.slice( from, i );
		return [ ...list.slice( 0, from ), ...list.slice( i ) ];
	};
	const lifted = lift( tree );
	column.innerBlocks = [ ...moved, ...( column.innerBlocks || [] ) ];
	return { tree: moved.length ? lifted : tree, moved };
}

export function place( ctx, piece ) {
	const tree = ctx.tree || [];
	const role = ctx.commerce?.role;
	const name = ( ctx.rule || regionRule() )?.roles?.[ role ]?.block;
	const leave = ( why ) => ( { tree, notes: [ `${ ctx.key }: piece "${ piece.id }" leaves the tree as it is: ${ why }` ] } );
	if ( ! name || ! [ 'cart', 'checkout' ].includes( role ) ) {
		return leave( 'the surface is neither the basket nor the checkout' );
	}
	const region = regionNode( tree, name );
	if ( ! region ) {
		return leave( `the tree holds no ${ name } placed at the commerce region` );
	}
	if ( ! ctx.inventory ) {
		return leave( 'no skeleton inventory was read' );
	}
	const link = ( href ) => {
		const r = resolveDraftLink( href, ctx.draftLinks, { file: ctx.draftFile || '' } );
		return 'address' === r.kind || 'external' === r.kind ? r.value : null;
	};
	const { snapshot, gap } = ctx.repo && ctx.client ? snapshotOf( { repo: ctx.repo, client: ctx.client } ) : { snapshot: null, gap: null };
	const couponTitle = 'cart' === role && ctx.repo && ctx.client ? checkoutCouponTitle( { repo: ctx.repo, client: ctx.client } ) : null;
	const got = wooContentNode( { couponTitle, repo: ctx.repo, role, inventory: ctx.inventory, source: ctx.draftSource, link, snapshot, noteRows: ctx.noteRows !== undefined ? ctx.noteRows : noteRowsOf(), products: ctx.products ?? catalogueProducts( ctx.catalogue, ctx.site ? recordSites( ctx.site, readTargets() ) : [] ), wordings: ctx.handoffDir ? wordingConditions( ctx.handoffDir ) : null, file: path.basename( ctx.draftFile || '' ) } );
	if ( got.why ) {
		return leave( got.why );
	}
	region.attributes = { ...got.node.attributes, ...( region.attributes || {} ) };
	if ( got.node.decided ) {
		region.decided = { ...got.node.decided, ...( region.decided || {} ) };
	}
	region.innerBlocks = got.node.innerBlocks;
	const head = headIntoFormColumn( tree, region, ctx.inventory );
	return {
		tree: head.tree,
		notes: [
			...head.moved.map( ( n ) => `${ ctx.key }: ${ n.draftRef.tpl } (${ n.name }) is at the top of the form column the draft draws it in, inside ${ WC.fields }` ),
			...( gap ? [ `${ ctx.key }: ${ gap }` ] : [] ),
			...got.notes.map( ( n ) => `${ ctx.key }: ${ n }` ),
			`${ ctx.key }: ${ name } holds WooCommerce's default composition with the draft's words on it (${ got.changes.length } change${ 1 === got.changes.length ? '' : 's' })`,
		],
	};
}
