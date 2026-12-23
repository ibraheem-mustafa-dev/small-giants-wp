// A test helper: the cart and checkout content plans (lib/site-build-checkout-content.mjs, lib/site-build-cart-content.mjs) applied to a
// block tree's saved markup, so a test can read the result as WooCommerce's editor would save it. The route itself applies a plan to the
// theme's default composition as nodes (lib/woo-content-tree.mjs) and never reads or writes a page's markup.
import { applyPlanTree, checkoutDraft, readWooArtefacts } from '../lib/site-build-checkout-content.mjs';
import { applyCartPlanTree, cartDraft, planCartContent } from '../lib/site-build-cart-content.mjs';
import { parseContent, serializeContent } from '../lib/checkout-content-markup.mjs';
import { draftLinksFor, resolveDraftLink } from '../lib/draft-link.mjs';

// The decided values (a node's `decided`) written into the blocks' own attributes, the form saved markup has.
function settleDecided( node ) {
	node.inner.forEach( ( x ) => {
		if ( 'string' !== typeof x ) {
			x.decided && Object.assign( x.attrs, x.decided ) && ( x.changed = true );
			settleDecided( x );
		}
	} );
}

const done = ( text, tree, result ) => {
	settleDecided( tree );
	return result.missing ? { content: text, changes: result.changes, notes: result.notes, missing: true } : { content: result.changes.length ? serializeContent( tree ) : text, changes: result.changes, notes: result.notes };
};

// The checkout plan applied to saved markup: { content, changes, notes, missing? }.
export function applyCheckoutPlan( text, plan, opts = {} ) {
	const tree = parseContent( text );
	return done( text, tree, applyPlanTree( tree, plan, opts ) );
}

// The basket plan applied to saved markup: { content, changes, notes, missing? }.
export function applyCartPlan( text, plan ) {
	const tree = parseContent( text );
	return done( text, tree, applyCartPlanTree( tree, plan ) );
}

// The draft read and the basket plan for a client: { draft, plan } or { why }.
export function cartPlanFor( { repo, client, products = null } ) {
	const a = readWooArtefacts( { repo, client, template: 'cart' } );
	if ( ! a ) {
		return { why: 'surfaces.json has no surface building the cart template' };
	}
	if ( ! a.source ) {
		return { why: `the ${ a.key } surface names no draft file` };
	}
	if ( ! a.inventory ) {
		return { why: `no inventory at sites/${ client }/build/skeleton/${ a.key }.inventory.json` };
	}
	const ctx = draftLinksFor( { repo, client } );
	const link = ( href ) => {
		const r = resolveDraftLink( href, ctx, { file: a.file } );
		return 'address' === r.kind || 'external' === r.kind ? r.value : null;
	};
	const draft = cartDraft( { inventory: a.inventory, source: a.source, file: a.file, link, products } );
	return { draft, plan: planCartContent( draft ) };
}

// The block tree of saved markup as indented lines of block names and the settings the steps write.
export function outlineContent( text ) {
	const lines = [];
	const shown = [ 'title', 'basketLabel', 'basketHelp', 'placeOrderButtonLabel', 'priceSeparator', 'className', 'text', 'linkLabel', 'linkUrl', 'showFormStepNumbers', 'sgsCheckoutStrings', 'sgsSummaryEditLinkLabel', 'sgsItemShowBrand', 'stepTitle', 'optionMeLabel', 'optionMeText', 'optionGiftLabel', 'optionGiftText', 'recipientLabel', 'messageLabel', 'messagePlaceholder', 'giftOnlyLine', 'recipientLimit', 'messageLimit' ];
	const go = ( node, depth ) => node.inner.forEach( ( x ) => {
		if ( 'string' === typeof x ) {
			return;
		}
		const attrs = Object.fromEntries( Object.entries( x.attrs ).filter( ( [ k ] ) => shown.includes( k ) ) );
		lines.push( `${ '  '.repeat( depth ) }${ x.name }${ Object.keys( attrs ).length ? ` ${ JSON.stringify( attrs ) }` : '' }` );
		go( x, depth + 1 );
	} );
	go( parseContent( text ), 0 );
	return lines;
}
