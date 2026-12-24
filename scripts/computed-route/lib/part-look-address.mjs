// The address of the finished page each part-look surface is read at (Spec 48 FR-48-87). Pure; part-look.mjs passes the site's facts in.

// `loc`: the surface's entry of data/part-locators.json; `rows`: the client's page map; `postId`: the post the surface's block is saved in;
// `productPath()`: the address of a real product the draft's product surface shows.
//   signed-in views  the account post
//   header           the home page: on the basket and the checkout the basket block prints a plain link and no panel
//                    (src/blocks/cart/render.php), so the panel's parts can only be read on another page
//   product          a real product, never the seed's fixture or the shop page, which show no buy box parts the draft drew
//   shop archive     its own address: its page id redirects to a product on a WooCommerce site
//   the rest         the page-map row of the surface's template, else the surface's own post
export function livePathOf( { surface, loc, rows, postId, productPath } ) {
	if ( loc.signedIn ) {
		return `/?page_id=${ postId }`;
	}
	if ( 'header' === ( loc.entryOf ?? surface ) ) {
		return '/';
	}
	if ( false === loc.basket && 'product' === loc.pageRole ) {
		return productPath();
	}
	const row = loc.template ? rows.find( ( r ) => r.template === loc.template ) : null;
	return row?.slug && 'shop' === row.postType ? `/${ row.slug }/` : `/?page_id=${ row?.id || postId }`;
}
