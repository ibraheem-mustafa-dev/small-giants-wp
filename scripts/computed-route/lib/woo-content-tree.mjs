// The Cart and Checkout blocks' own content as skeleton nodes (Spec 48 FR-48-87, R250). WooCommerce's Cart and Checkout blocks keep
// their inner blocks (the checkout's steps, its place-order button, its terms; the basket's line items and totals) in the markup of
// the page that prints them. The route prints them from the cart and checkout TEMPLATES (the theme's own `sgs-cart-content` and
// `sgs-checkout-content` parts already do), so the block is a node of the template's tree with its inner blocks as nodes:
//   - the skeleton places the node at the draft's commerce region (lib/skeleton-commerce-region.mjs, rules.commerceRegion.roles);
//   - the piece `woo-content` (lib/template-piece-woo-content.mjs) fills it with WooCommerce's default composition (the theme's content
//     part, copied from a fresh WooCommerce page) and what the draft draws on top: the steps' titles, the place-order button's words, the
//     terms line, the gift switch, the notes (lib/site-build-checkout-content.mjs and lib/site-build-cart-content.mjs plan the changes);
//   - Fill writes the look of each node it can read: a note carries the draft line it was read from (`draftRef`), so its text look is
//     read by the main reader like any text block's; the block's own parts are read by Fill's part-look read
//     (lib/fill-part-look-modes.mjs::partLookModeWrites);
//   - the build builds the tree into the template, and Solve judges it with the rest of the page.
// This module is the pure part: the markup of the default composition, the draft's plan applied to it, and the result as nodes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseContent } from './checkout-content-markup.mjs';
import { WC, applyPlanTree, checkoutDraft, planCheckoutContent } from './site-build-checkout-content.mjs';
import { CART, applyCartPlanTree, cartDraft, planCartContent } from './site-build-cart-content.mjs';
import { fingerprintOf } from './identity.mjs';
import { inventoryModel } from './skeleton-model.mjs';
import { attrRow, openDb, paintsCss } from './db.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const REPO = path.resolve( HERE, '..', '..', '..' );
// The roles this module builds a block for, with the block each is and the theme part holding its default composition.
// (A function: the planning modules import each other, so their constants are read when it is called, not when this module loads.)
export const wooRoles = () => ( { cart: { block: CART.cart, part: 'sgs-cart-content.html' }, checkout: { block: WC.checkout, part: 'sgs-checkout-content.html' } } );

// The theme's content part of a role (WooCommerce's own default composition of that block), as markup.
export const defaultContent = ( role, repo = REPO ) => fs.readFileSync( path.join( repo, 'theme', 'sgs-theme', 'parts', wooRoles()[ role ].part ), 'utf8' );

// A parsed block as a skeleton node: its settings as `attributes`, its inner blocks as `innerBlocks`, and, for a block the plan placed from a
// draft element, that element as `draftRef` (so Fill reads its look), the elements its parts were read from as `draftSlots`, the
// draft state that shows them as `draftReveal` and the settings the builder decided as `decided`.
function toNode( block, m, notes, db ) {
	const held = ( key ) => {
		const el = m?.byKey?.[ key ];
		el || notes.push( `${ block.name } was read from ${ key }, which the inventory does not hold, so Fill reads no look for it` );
		return el;
	};
	// A part only a forced state draws (`draftReveal`) may be in no inventory: Fill finds it in that state by its key.
	const forced = !! block.draftReveal;
	const el = block.draftKey && ! forced ? held( block.draftKey ) : m?.byKey?.[ block.draftKey ] ?? null;
	const key = el?.key ?? ( forced ? block.draftKey : null );
	const slots = Object.entries( block.draftSlots || {} ).filter( ( [ , finder ] ) => key && ( forced || held( finder.tpl ) ) );
	// A setting that paints a property (`paintsCss`: a mode or switch with an `input:` property paints nothing) is never a node's attribute in a skeleton (lint rule R-47-10): the default composition's own
	// (the "You may be interested in" heading's colour and margin) travels in `decided`, which Fill writes as it stands.
	const attributes = {};
	const decided = { ...( block.decided ? structuredClone( block.decided ) : {} ) };
	for ( const [ k, v ] of Object.entries( block.attrs ) ) {
		( 'style' === k || paintsCss( attrRow( db, block.name, k ) ) ? decided : attributes )[ k ] = structuredClone( v );
	}
	return {
		name: block.name,
		attributes,
		...( key ? { draftRef: { tpl: key } } : {} ),
		...( el ? { draftFingerprint: fingerprintOf( el, m.byKey ) } : {} ),
		...( slots.length ? { draftSlots: Object.fromEntries( slots ) } : {} ),
		...( key && forced ? { draftReveal: structuredClone( block.draftReveal ) } : {} ),
		...( Object.keys( decided ).length ? { decided } : {} ),
		innerBlocks: block.inner.filter( ( x ) => 'string' !== typeof x ).map( ( c ) => toNode( c, m, notes, db ) ),
	};
}

// The block of `role` ('cart' or 'checkout') with the draft's content on it: { node, changes, notes, options } or { why } when the role
// has no block or the content holds none. `inventory`, `source` and `link( href )` are what the planning functions read (the surface's
// skeleton inventory, its draft file and the draft link resolver); `snapshot` and `noteRows` are the palette and the note block's rows for
// the notes' link look (null: the link look is left out); `products` the site's products for the empty basket's buttons (null: a button
// that adds a product by script is placed without a link and named in the notes); `content` the default composition (the theme's part);
// `wordings` every wording choice of the client's drafts (lib/draft-wordings.mjs::wordingConditions) and `file` the surface's draft file;
// `couponTitle` the checkout draft's words for the discount box, for the basket.
export function wooContentNode( { repo = REPO, role, inventory, source = null, link = () => null, snapshot = null, noteRows = null, products = null, content = null, db = null, wordings = null, file = '', couponTitle = null } ) {
	const spec = wooRoles()[ role ];
	if ( ! spec ) {
		return { why: `no block holds the ${ role } content` };
	}
	const tree = parseContent( content ?? defaultContent( role, repo ) );
	const checkout = 'checkout' === role;
	const draft = checkout ? checkoutDraft( { inventory, source, link } ) : cartDraft( { inventory, source, link, products, wordings, file } );
	const plan = checkout ? planCheckoutContent( draft, { noteRows, snapshot } ) : planCartContent( draft, { noteRows, snapshot, couponTitle } );
	const applied = checkout ? applyPlanTree( tree, plan, { root: spec.block } ) : applyCartPlanTree( tree, plan, { replaceAny: true } );
	if ( applied.missing ) {
		return { why: applied.notes.join( '; ' ) };
	}
	const notes = [ ...draft.gaps, ...applied.notes ];
	// The elements a draft state shows (inventory.revealed) are read in that state, so they are found beside the opening state's.
	const model = inventory ? inventoryModel( inventory ) : null;
	const byKey = model && { ...Object.fromEntries( ( inventory.revealed || [] ).map( ( e ) => [ e.key, e ] ) ), ...model.byKey };
	const node = toNode( applied.root, model && { byKey }, notes, db || openDb() );
	return { node, changes: applied.changes, notes, options: plan.options || [] };
}
