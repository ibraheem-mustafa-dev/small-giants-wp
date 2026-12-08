// The sort orders of the draft's shop that nothing can offer, as rows of the missing-features list (Spec 48 FR-48-34, FR-48-61):
// read from the draft file of the page map's shop row. Its sort control is the `<select>` of that file's template bound to a state
// key; in a file holding every page, the one that sorts by a product's field (another page's list may have a sort of its own). Each option's order is what the shop's own sorting reads
// (lib/template-piece-shop-sort.mjs::sortOptionsOf), so an order WooCommerce or the theme offers is never listed.
import { catalogueSources } from './catalogue-source.mjs';
import { draftFileOf } from './catalogue-read.mjs';
import { parseTemplate } from './shop-parts-read.mjs';
import { draftLogic } from './template-piece-draft.mjs';
import { sortOptionsOf } from './template-piece-shop-sort.mjs';
import { productFieldsOf } from './template-pieces-context.mjs';

const below = ( n ) => ( n.children || [] ).flatMap( ( c ) => [ c, ...below( c ) ] );
const wordsOf = ( n ) => below( n ).map( ( c ) => c.text ?? '' ).join( ' ' ).replace( /\s+/g, ' ' ).trim();
const snippet = ( n ) => `<${ n.tag }${ undefined === n.attrs.value ? '' : ` value="${ n.attrs.value }"` }>`;

// The select's options in the shape sortOptionsOf reads, from its template element.
function optionsOf( select, L, fields ) {
	const nodes = below( select ).filter( ( n ) => 'option' === n.tag );
	const byKey = new Map( nodes.map( ( n, i ) => [ i, { tag: n.tag, words: wordsOf( n ), snippet: snippet( n ) } ] ) );
	return sortOptionsOf( { index: { byKey, children: () => [ ...byKey.keys() ] }, select: { key: null, snippet: snippet( select ) }, L, fields } ).map( ( o, i ) => ( { ...o, tpl: nodes[ i ].tpl } ) );
}

// folder: the handoff folder; pageMap: the page map's rows. Returns the missing-features rows.
export function sortMissing( { folder, pageMap } ) {
	const row = ( Array.isArray( pageMap ) ? pageMap : [] ).find( ( r ) => 'shop' === r.postType );
	if ( ! folder || ! row ) {
		return [];
	}
	const { exp } = catalogueSources( folder );
	const draft = exp.drafts.find( ( d ) => d.file === draftFileOf( exp, row ) );
	const L = draft ? draftLogic( draft.text ) : null;
	const selects = L ? below( parseTemplate( draft.text ) ).filter( ( n ) => 'select' === n.tag && /\{\{/.test( n.attrs.value ?? '' ) ) : [];
	const fields = selects.length ? productFieldsOf( folder ) : {};
	const component = draft?.file.replace( /\.dc\.html$/i, '' );
	const isShops = ( list ) => draft.file === row.route || list.some( ( o ) => o.order && 'menu_order' !== o.order );
	return selects.map( ( s ) => optionsOf( s, L, fields ) ).filter( isShops ).flat().filter( ( o ) => ! o.order ).map( ( o ) => {
		const by = o.how ? `orders by ${ o.how.field }${ o.how.text ? ' as text' : '' } ${ 'asc' === o.how.dir ? 'upwards' : 'downwards' }` : 'orders in a way the logic does not show';
		const draftId = `${ component }:${ o.tpl }`;
		return { rowId: `missing:${ draftId }`, draftId, construct: 'sort order', from: 'shop', line: `the shop's sort option "${ o.words }": no order WooCommerce or the theme offers`, mainFlow: null, why: `"${ o.words }" (${ o.value }) ${ by }, which neither WooCommerce's sorting nor the theme's own orders do` };
	} );
}
