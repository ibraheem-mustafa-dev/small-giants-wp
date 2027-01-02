// The catalogue step of the site build (Spec 48 FR-48-55, FR-48-92): every product of sites/<client>/build/catalogue.json
// made on one site as a WooCommerce product, with its variations, prices, image, gallery, categories and brand, through
// the same wp-cli path as the rest of the build (`wp eval-file -` over SSH, or in a local mirror's WSL docroot).
//   - plan (reads only): per product `create` (no product has its SKU, its draft id or its slug), `complete` (one does,
//     and lacks something the catalogue gives it), `exists` (nothing to add) or `left` (the product found is a fixture or
//     calibration product: `_sgs_cr_fixture`, `_sgs_fixture` or an `sgs-fixture-` SKU, never touched);
//   - apply: creates what is missing and only fills what an existing product lacks (a product the catalogue did not make
//     keeps its name, price and choices; its variations are made only when it has none; a product the route made, whose SKU is
//     the catalogue's own `sgs-draft-*`, is brought into line with its record: its choices and their terms, its price or its
//     variations' prices, and each variation the record does not have trashed, or set private when an order holds it,
//     lib/site-build-catalogue-axes.mjs),
//     then reads the site again, which must plan nothing, and records each draft id's product id and permalink in catalogue.json's `sites.<site>`;
//   - the product base the draft's manifest declares is set when the site's differs; a product's address is then the
//     one the link resolver writes (lib/draft-link.mjs);
//   - each facet (a filter the draft's shop offers) is a global attribute with its terms, and each product's terms a
//     filter-only product attribute (lib/site-build-catalogue-facets.mjs); a product lacking one is completed, and each
//     facet's attribute id is recorded in `sites.<site>.attributes`, and so is the id of the attribute a variation axis is that a
//     facet names (the attribute the product's choice made, read after the products step); a true-or-false facet is the shop's on-off filter,
//     which the site build places as an sgs/filter-switch block; this step only reads its term (lib/site-build-catalogue-toggle.mjs);
//   - a product dropped in the intake review is skipped; the page map is never read or written;
//   - each attribute's `variesBy` is written as `_sgs_variesby_value` on its terms that have none (an existing value is
//     never replaced), so SGS's product preflight publishes the product; a product with no variesBy axis (heldDraft) is
//     made and kept a draft, and the plan notes it;
//   - every brand the draft lists is a `product_brand` term, with or without a product (lib/site-build-catalogue-brands.mjs),
//     and `sites.<site>.brands` records each one's WordPress link; the retired calibration's test product, brands and
//     attributes are taken off the site (lib/site-build-catalogue-leftovers.mjs);
//   - an address image is found by `_sgs_draft_image_source`, or for a stock photo by the media upload's file name, else
//     fetched once whatever its address looks like (the file named from its stock name or address, its extension from
//     the image's own type);
//   - an attachment whose file is not on disk (a row copied from a mirror that lacks the uploads) is never matched: the
//     image is uploaded or fetched again, the plan notes the skipped attachment, and a product whose thumbnail or gallery
//     points only at such attachments counts as having no image there (the draft image or the photo-to-come image replaces it);
//   - a product that would otherwise have no image (the draft gives none and the product found has none, or the draft's
//     image cannot be added) gets the "photo to come" image (data/photo-to-come.png, Bean 2026-10-27), so WooCommerce's
//     product checks let it publish: one attachment per site (found by its file's sha or name on a re-run, never
//     uploaded twice), `_sgs_photo_to_come` on each product carrying it, and `photoToCome` in catalogue.json's
//     `sites.<site>` record; an image the product already has (its file exists) is never replaced by it, a draft image replaces it, and
//     the marker is cleared once the product shows another image. The product card shows it as the product's photo;
//   - a product's pick groups (`picks`, Spec 27 FR-27-PS1) are attributes that create no variations, with the record's terms
//     (swatches and the draft's order where a term has none) and their flags in `_sgs_attribute_flags` through the plugin's own
//     sanitiser, on a product the route made (lib/site-build-catalogue-picks.mjs); another author's product keeps its own;
//   - a product the route made takes the draft's place in the shop as its menu_order (`menuOrder`) and the card's per-product
//     words the draft holds (`card`: `_sgs_card_badge`, `_sgs_card_price_note`, `_sgs_card_cta_label`, `_sgs_card_cta_action`)
//     where it has none; a value it holds is never replaced, and a product the route only adopted gets neither.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { catalogueFile, loadCatalogue, productAddress } from './catalogue-read.mjs';
import { catalogueProblems } from './intake-catalogue-run.mjs';
import { textsOf } from './catalogue-texts.mjs';
import { variationTextsOf } from './catalogue-choices.mjs';
import { variationTextKeys, variationTextPlan } from './site-build-catalogue-variation-texts.mjs';
import { composedEntry, imageKey } from './catalogue-picture.mjs';
import { PHOTO_TO_COME, catalogueApplyPhp, catalogueStatePhp, productBaseFlushPhp } from './site-build-catalogue-php.mjs';
import { stockFileName, stockKey } from './media-stock.mjs';
import { attributeFacets, decodeName, dotLacks, facetLack, facetSay, planCategories, planFacets, tallyFacets, writtenFacets } from './site-build-catalogue-facets.mjs';
import { axisActs, axisChanges, axisLacks, axisNotes, routeMade } from './site-build-catalogue-axes.mjs';
import { packTileLacks, pickLacks, pickNotes } from './site-build-catalogue-picks.mjs';
import { runToggle } from './site-build-catalogue-toggle.mjs';
import { brandsOf, planBrands } from './site-build-catalogue-brands.mjs';
import { planLeftovers } from './site-build-catalogue-leftovers.mjs';

export { PHOTO_TO_COME };

// The plugins whose presence settles a gap kind: a recurring order (switch gaps) and a gift card (open-amount gaps).
export const GAP_PLUGINS = { switch: /subscriptions/i, 'open-amount': /gift-?cards?/i };

// The "photo to come" image's file (the tool's own, not a client's).
export const PHOTO_TO_COME_FILE = fileURLToPath( new URL( '../data/photo-to-come.png', import.meta.url ) );
const sha256 = ( file ) => crypto.createHash( 'sha256' ).update( fs.readFileSync( file ) ).digest( 'hex' );

// The images the catalogue names, keyed by asset path or address: { key: { name, sha } | { url, stem? } }, and the
// photo-to-come image under PHOTO_TO_COME. A stock-host address carries `stem`, the file name without its extension the
// media upload gives that photo (lib/media-stock.mjs::stockFileName), so the catalogue finds the attachment the media
// upload made for it and names a photo it fetches itself the same way.
export function catalogueImages( repo, catalogue ) {
	const out = { [ PHOTO_TO_COME ]: { name: path.basename( PHOTO_TO_COME_FILE ), sha: sha256( PHOTO_TO_COME_FILE ) } };
	for ( const p of catalogue.products ) {
		for ( const img of [ p.image, ...p.gallery ].filter( Boolean ) ) {
			if ( p.picture ) {
				if ( img.url || fs.existsSync( path.join( repo, img.asset ) ) ) {
					out[ imageKey( img, p.picture ) ] = composedEntry( repo, img, p.picture );
				}
			} else if ( img.url ) {
				const stock = stockKey( img.url );
				out[ img.url ] = stock ? { url: img.url, stem: stockFileName( stock, '' ) } : { url: img.url };
			} else if ( ! out[ img.asset ] && fs.existsSync( path.join( repo, img.asset ) ) ) {
				out[ img.asset ] = { name: path.basename( img.asset ), sha: sha256( path.join( repo, img.asset ) ) };
			}
		}
	}
	for ( const { logo } of brandsOf( catalogue ) ) {
		if ( logo?.url ) {
			out[ logo.url ] = { url: logo.url };
		} else if ( logo?.asset && ! out[ logo.asset ] && fs.existsSync( path.join( repo, logo.asset ) ) ) {
			out[ logo.asset ] = { name: path.basename( logo.asset ), sha: sha256( path.join( repo, logo.asset ) ) };
		}
	}
	return out;
}

// A variable product SGS's product preflight will not publish: none of its attributes is a Google variesBy axis (the
// catalogue's `no-variesby` gap row). It is made and kept a draft.
export const heldDraft = ( p ) => 'variable' === p.type && p.attributes.length > 0 && ! p.attributes.some( ( a ) => a.variesBy );
// The catalogue's products the step makes: every product the review did not drop (catalogue.json `dropped`).
// A product carries `texts` ({ meta key: text }, catalogue.json's `texts` for its draft id) when the catalogue holds any for it (lib/catalogue-texts.mjs),
// and `variationTexts` ({ sku: { meta key: text } }) for those that change with the chosen option (lib/catalogue-choices.mjs).
export const catalogueProducts = ( catalogue ) => catalogue.products.filter( ( p ) => ! ( catalogue.dropped || [] ).includes( p.draftId ) ).map( ( record ) => {
	const variationTexts = variationTextsOf( catalogue, record.draftId );
	const p = Object.keys( variationTexts ).length ? { ...record, variationTexts } : record;
	const texts = textsOf( catalogue, p.draftId );
	return Object.keys( texts ).length ? { ...p, texts } : p;
} );

// What one found product lacks of its catalogue record (names, for the plan line).
function missing( p, s, state, catalogue ) {
	const out = [];
	const ours = s.sku === p.sku;
	// A found product of another type keeps its type (planCatalogue's note), so only a simple one takes the simple price: WooCommerce reads a
	// variable product's own regular price as blank whatever is stored (WC_Product_Variable_Data_Store_CPT::read_product_data), so planning
	// it there would plan it again on every read.
	// A product the route made takes the record's price; any other only where it has none.
	if ( 'simple' === p.type && 'simple' === s.type && ( '' === s.price || ( routeMade( p, s ) && Number( s.price ) !== p.price ) ) ) {
		out.push( `price ${ p.price }${ '' === s.price ? '' : ` (now ${ s.price })` }` );
	}
	out.push( ...dotLacks( p, s ) );
	const onPlaceholder = Boolean( s.image ) && s.image === ( state.images[ PHOTO_TO_COME ] || 0 );
	if ( ! s.image ) {
		out.push( `${ p.image ? 'image' : 'the photo-to-come image' }${ s.imageNoFile ? ` (its attachment ${ s.imageNoFile } has no file)` : '' }` );
	} else if ( p.image && onPlaceholder ) {
		out.push( 'image (in place of the photo-to-come image)' );
	} else if ( s.plain?.image ) {
		out.push( 'image (as the draft composes it, in place of the plain picture)' );
	} else if ( Boolean( s.photoToCome ) !== onPlaceholder ) {
		out.push( onPlaceholder ? 'its photo-to-come marker' : 'its photo-to-come marker cleared (it has its own image)' );
	}
	if ( p.gallery.length && ( ! s.gallery || s.plain?.gallery ) ) {
		out.push( `gallery of ${ p.gallery.length }` );
	}
	// A product with no category (the read leaves the default category out) takes the catalogue's; a product the route made also gains
	// each it lacks (never losing one). The read names what it lacks by term id (`categoryLack`, as WordPress finds a term by name);
	// a read without it is compared by name, case and spacing aside.
	const key = ( c ) => decodeName( c ).trim().replace( /\s+/g, ' ' ).toLowerCase();
	const cats = s.categories.map( key );
	const catLack = Array.isArray( s.categoryLack ) ? s.categoryLack : p.categories.filter( ( c ) => ! cats.includes( key( c ) ) );
	if ( p.categories.length && ( ! cats.length || ( ours && catLack.length ) ) ) {
		out.push( `categories ${ ( cats.length ? catLack : p.categories ).join( ', ' ) }` );
	}
	if ( p.brand && state.brandTaxonomy && ! s.brand.length ) {
		out.push( `brand ${ p.brand }` );
	}
	if ( null !== p.rrp && '' === s.rrp ) {
		out.push( `RRP ${ p.rrp }` );
	}
	if ( s.draftMeta !== p.draftId ) {
		out.push( 'its draft id' );
	}
	if ( ours && Number.isInteger( p.menuOrder ) && Number.isInteger( s.menuOrder ) && s.menuOrder !== p.menuOrder ) {
		out.push( `its place in the shop (menu order ${ p.menuOrder }, now ${ s.menuOrder })` );
	}
	if ( ours && p.code && '' === ( s.code ?? '' ) ) {
		out.push( `its code ${ p.code }` );
	}
	if ( ours && p.shortDescription && 'string' === typeof s.shortDescription && '' === s.shortDescription.trim() ) {
		out.push( 'its short description' );
	}
	const cardLack = ours ? Object.entries( p.card || {} ).filter( ( [ k ] ) => s.card && '' === s.card[ k ] ) : [];
	cardLack.length && out.push( `its card ${ cardLack.map( ( [ k, v ] ) => `${ k } "${ v }"` ).join( ', ' ) }` );
	// The product page's per-product texts (lib/catalogue-texts.mjs): a product the route made holds the catalogue's text under each meta key.
	const textLack = ours ? Object.entries( p.texts || {} ).filter( ( [ k, v ] ) => ( s.texts || {} )[ k ] !== v && ! ( s.textsChanged || [] ).includes( k ) ) : [];
	textLack.length && out.push( `${ textLack.length } product page text${ 1 === textLack.length ? '' : 's' } (${ textLack.map( ( [ k ] ) => k ).join( ', ' ) })` );
	// A text the product already holds with no record of it takes one, so a later change to it reads as a person's.
	const unrecorded = ours ? Object.entries( p.texts || {} ).filter( ( [ k, v ] ) => ( s.texts || {} )[ k ] === v && ! ( s.textsRecorded || [] ).includes( k ) ) : [];
	unrecorded.length && out.push( `a record of ${ unrecorded.length } product page text${ 1 === unrecorded.length ? '' : 's' }` );
	ours && s.type === p.type && out.push( ...variationTextPlan( p, s ).lack );
	if ( 'variable' === p.type && s.type === p.type && ( ours || ! s.variations.length ) ) {
		const lack = p.variations.filter( ( v ) => ! s.variations.includes( v.sku ) );
		lack.length && out.push( `${ lack.length } of ${ p.variations.length } variations` );
	}
	for ( const a of p.attributes.filter( ( x ) => x.variesBy ) ) {
		const terms = ( s.variesBy || {} )[ `pa_${ a.slug }` ];
		if ( terms && terms.some( ( v ) => '' === v ) ) {
			out.push( `variesBy ${ a.variesBy } on pa_${ a.slug }` );
		}
	}
	out.push( ...facetLack( catalogue, p, s ).map( ( f ) => `filter ${ f }` ) );
	if ( 'publish' !== s.status && ! heldDraft( p ) ) {
		out.push( `publishing (now ${ s.status })` );
	}
	return out;
}

// The plan: { actions: [{ draftId, action, say, product, image, gallery }], facets: [{ slug, action, say }], categories:
// [{ name, action, say }], brands: [{ name, action, say }], leftovers: [ say ] (each category's place in the shop's order, lib/site-build-catalogue-facets.mjs::planCategories),
// notes, problems, productBase: { from, to } | null }.
export function planCatalogue( catalogue, state ) {
	const notes = [];
	const problems = [];
	if ( ! state.woocommerce ) {
		return { actions: [], facets: [], categories: [], brands: [], leftovers: [], notes, problems: [ 'the site has no active WooCommerce' ], productBase: null };
	}
	const want = catalogue.productBase || 'product';
	const productBase = ( state.productBase || 'product' ) !== want ? { from: state.productBase || 'product', to: want } : null;
	const actions = [];
	const filters = writtenFacets( catalogue ).map( ( f ) => `pa_${ f.slug }` );
	for ( const p of catalogueProducts( catalogue ) ) {
		const s = state.products.find( ( x ) => x.draftId === p.draftId ) || { id: 0 };
		const step = { draftId: p.draftId, product: p, image: imageKey( p.image, p.picture ) || PHOTO_TO_COME, photoToCome: ! p.image, gallery: p.gallery.map( ( i ) => imageKey( i, p.picture ) ), replace: s.plain, hold: heldDraft( p ), filters };
		const address = productAddress( catalogue, p );
		if ( ! s.id ) {
			const imgs = [ p.image, ...p.gallery ].filter( Boolean ).filter( ( i ) => ! state.images[ imageKey( i, p.picture ) ] ).length;
			actions.push( { ...step, action: 'create', placeholder: step.photoToCome, say: `create ${ p.draftId } (${ p.sku }) ${ p.type } "${ p.name }" at ${ address }: price ${ p.price }${ p.rrp ? `, RRP ${ p.rrp }` : '' }${ p.variations.length ? `, ${ p.variations.length } variations of ${ p.attributes.map( ( a ) => `${ a.label } (${ a.options.map( ( o ) => o.term ).join( '/' ) })` ).join( ' x ' ) }` : '' }${ p.categories.length ? `, categories ${ p.categories.join( ', ' ) }` : '' }${ p.brand ? `, brand ${ p.brand }` : '' }${ p.image ? `, image ${ state.images[ step.image ] ? `attachment ${ state.images[ step.image ] }` : p.image.url ? 'to fetch' : 'to upload' }` : `, image photo to come (${ state.images[ PHOTO_TO_COME ] ? `attachment ${ state.images[ PHOTO_TO_COME ] }` : 'to upload' })` }${ imgs ? ` (${ imgs } image file(s) to add)` : '' }` } );
			continue;
		}
		if ( s.fixture ) {
			notes.push( `${ p.draftId }: product ${ s.id } (found by ${ s.how }) is a fixture or calibration product, left as it is; the catalogue product is not made` );
			actions.push( { ...step, action: 'left', say: `left ${ p.draftId }: product ${ s.id } is a fixture` } );
			continue;
		}
		const route = routeMade( p, s );
		const axes = axisChanges( p, s, filters );
		notes.push( ...axisNotes( p, s, axes, route ) );
		notes.push( ...pickNotes( p, s, route ) );
		const kept = Object.entries( p.texts || {} ).filter( ( [ k, v ] ) => ( s.textsChanged || [] ).includes( k ) && ( s.texts || {} )[ k ] !== v ).map( ( [ k ] ) => k );
		kept.length && notes.push( `${ p.draftId }: product ${ s.id } page text ${ kept.join( ', ' ) } was changed on the site since the catalogue step wrote it, so it is left` );
		const own = s.sku === p.sku ? variationTextPlan( p, s ).kept : [];
		own.length && notes.push( `${ p.draftId }: product ${ s.id } variation text ${ own.join( ', ' ) } was written on the site, not by the catalogue step, so it is left` );
		// An old variation does not hold its SKU's place (the write skips it too).
		const missed = route && axes ? new Set( [ ...axes.trash, ...axes.priv, ...axes.kept ].map( ( r ) => r.sku ) ) : null;
		const lack = [ ...( route && axes ? axisLacks( axes ) : [] ), ...( route ? [ ...pickLacks( p, s ), ...packTileLacks( p, s ) ] : [] ), ...missing( p, missed ? { ...s, variations: s.variations.filter( ( k ) => ! missed.has( k ) ) } : s, state, catalogue ) ];
		const acts = route && axes ? axisActs( axes ) : [];
		if ( s.type !== p.type ) {
			notes.push( `${ p.draftId }: product ${ s.id } (found by ${ s.how }) is ${ s.type }, the catalogue's is ${ p.type }; its type is left` );
		}
		if ( s.permalink && ! s.permalink.endsWith( address ) && ! productBase ) {
			notes.push( `${ p.draftId }: product ${ s.id } is at ${ s.permalink }, not ${ address }, so draft links to it miss` );
		}
		const what = [ lack.length && `lacks ${ lack.join( ', ' ) }`, ...acts ].filter( Boolean ).join( '; ' );
		actions.push( { ...step, action: what ? 'complete' : 'exists', placeholder: step.photoToCome && ! s.image, id: s.id, say: what ? `complete ${ p.draftId }: product ${ s.id } (found by ${ s.how }) ${ what }` : `exists ${ p.draftId }: product ${ s.id }` } );
	}
	for ( const [ kind, re ] of Object.entries( GAP_PLUGINS ) ) {
		const gaps = catalogue.gaps.filter( ( g ) => g.kind === kind );
		if ( gaps.length ) {
			const plugin = state.plugins.find( ( x ) => re.test( x ) );
			notes.push( plugin ? `${ plugin } is active: the ${ kind } gap(s) of ${ gaps.map( ( g ) => g.draftId ).join( ', ' ) } can be built on it (not done by this step)` : `no ${ 'switch' === kind ? 'subscriptions' : 'gift-card' } plugin is active (wp option active_plugins), so the ${ kind } gap(s) of ${ gaps.map( ( g ) => g.draftId ).join( ', ' ) } stand` );
		}
	}
	const held = actions.filter( ( a ) => a.hold && 'left' !== a.action ).map( ( a ) => a.draftId );
	if ( held.length ) {
		notes.push( `${ held.length } product(s) are made and kept a draft, since no choice of theirs is a Google variesBy axis and SGS's product preflight (no_variesby) refuses to publish them: ${ held.join( ', ' ) }` );
	}
	actions.filter( ( a ) => 'create' === a.action ).forEach( ( a ) => {
		a.say += facetSay( catalogue, a.product );
	} );
	const facets = planFacets( catalogue, state );
	notes.push( ...facets.notes );
	problems.push( ...facets.problems );
	for ( const [ key, ids ] of Object.entries( state.imagesNoFile || {} ) ) {
		notes.push( `image ${ key }: attachment ${ ids.join( ', ' ) } on this site ${ 1 === ids.length ? 'has' : 'have' } no file, skipped (the image is made again)` );
	}
	const bare = actions.filter( ( a ) => a.placeholder ).map( ( a ) => a.draftId );
	if ( bare.length ) {
		notes.push( `${ bare.length } product(s) the draft gives no image get the photo-to-come image: ${ bare.join( ', ' ) }` );
	}
	if ( bare.length && false === state.photoToComeShows ) {
		notes.push( `the product card treats the photo-to-come image as no photo on this site (attachment ${ state.images[ PHOTO_TO_COME ] } is, or shares its file name with, WooCommerce's placeholder image), so cards show their no-photo box` );
	}
	if ( catalogue.products.some( ( p ) => p.brand ) && ! state.brandTaxonomy ) {
		notes.push( 'the site has no product_brand taxonomy (WooCommerce Brands), so brands are not written' );
	}
	// The shop's category chips sort by the categories' own order, which only a catalogue listing the draft's order can place.
	if ( catalogueProducts( catalogue ).some( ( p ) => ( p.categories || [] ).length ) && ! Array.isArray( catalogue.categories ) ) {
		problems.push( `catalogue.json lists no category order (it predates catalogue.categories), so the shop's category chips would sort in no order: run node scripts/computed-route/intake.mjs --catalogue ${ catalogue.client }, then this step again` );
	}
	const categories = planCategories( catalogue, state );
	notes.push( ...categories.notes );
	const brands = planBrands( catalogue, state );
	notes.push( ...brands.notes );
	return { actions, facets: facets.actions, categories: categories.actions, brands: brands.actions, leftovers: planLeftovers( state ), notes, problems, productBase };
}

export const tallyCatalogue = ( plan ) => Object.fromEntries( [ 'create', 'complete', 'exists', 'left' ].map( ( k ) => [ k, plan.actions.filter( ( a ) => a.action === k ).length ] ) );

const parseJson = ( text, what ) => {
	const s = String( text );
	const start = s.indexOf( '{' );
	if ( start < 0 ) {
		throw new Error( `${ what } printed no JSON: ${ s.slice( 0, 300 ) }` );
	}
	return JSON.parse( s.slice( start ) );
};

export const readCatalogueState = ( runPhp, catalogue, images ) => parseJson( runPhp( catalogueStatePhp( catalogueProducts( catalogue ).map( ( p ) => ( { draftId: p.draftId, sku: p.sku, slug: p.slug, categories: p.categories || [], texts: Object.keys( p.texts || {} ), variationTexts: variationTextKeys( p ), plain: p.picture ? [ p.image, ...p.gallery ].filter( Boolean ).map( ( i ) => images[ imageKey( i, p.picture ) ]?.plain ).filter( Boolean ) : [] } ) ), images, catalogue ) ), 'the catalogue read' );

// The uploads an apply needs: every image the site does not hold, with its bytes (an asset) or address.
function uploadsFor( repo, images, state ) {
	return Object.fromEntries( Object.entries( images ).filter( ( [ k ] ) => ! state.images[ k ] ).map( ( [ k, v ] ) => [ k, v.url || v.from?.url ? { ...v, url: v.url || v.from.url } : { ...v, data: fs.readFileSync( PHOTO_TO_COME === k ? PHOTO_TO_COME_FILE : path.join( repo, v.from?.asset || k ) ).toString( 'base64' ) } ] ) );
}

// Writes `sites.<site>` into catalogue.json (validated first; refused when the file changed shape).
export function recordSite( repo, client, site, state, catalogue ) {
	const file = catalogueFile( repo, client );
	const record = JSON.parse( fs.readFileSync( file, 'utf8' ) );
	const made = Object.fromEntries( state.products.filter( ( s ) => s.id && ! s.fixture ).map( ( s ) => [ s.draftId, { id: s.id, permalink: s.permalink, variations: s.variations.length, ...( s.adds ? { adds: true } : {} ), ...( s.photoToCome ? { photoToCome: true } : {} ) } ] ) );
	const attributes = Object.fromEntries( attributeFacets( catalogue ).filter( ( f ) => state.facets?.[ f.slug ]?.id ).map( ( f ) => [ f.slug, state.facets[ f.slug ].id ] ) );
	const brands = Object.fromEntries( Object.entries( state.brands || {} ).filter( ( [ , b ] ) => b.id && b.link ).map( ( [ name, b ] ) => [ name, { id: b.id, link: b.link } ] ) );
	const next = { ...record, sites: { ...( record.sites || {} ), [ site ]: { builtAt: new Date().toISOString(), products: made, ...( Object.keys( brands ).length ? { brands } : {} ), ...( Object.keys( attributes ).length ? { attributes } : {} ) } } };
	const problems = catalogueProblems( next );
	if ( problems.length ) {
		throw new Error( `catalogue.json with the ${ site } ids does not validate: ${ problems.join( '; ' ) }` );
	}
	fs.writeFileSync( file, `${ JSON.stringify( next, null, 2 ) }\n` );
	return Object.keys( made ).length;
}

// Flushes the rewrite rules in a request of its own after the new product base was saved, then proves the base took: the
// stored rules hold the base, a product's address carries it and, when the site can call itself, answers 200. Returns ''
// when proven, else the reason it is not.
export function verifyProductBase( runPhp, base, draftIds ) {
	const r = parseJson( runPhp( productBaseFlushPhp( base, draftIds ) ), 'the product base flush' );
	if ( ! r.permalink ) {
		return `no published catalogue product to prove /${ base } with`;
	}
	if ( ! r.rules ) {
		return `after the flush the stored rewrite rules hold no /${ base }/ rule`;
	}
	if ( ! new URL( r.permalink ).pathname.startsWith( `/${ base }/` ) ) {
		return `a product is at ${ r.permalink }, not under /${ base }/`;
	}
	if ( null !== r.http && 200 !== r.http ) {
		return `${ r.permalink } answers ${ r.http }, not 200`;
	}
	return '';
}

// Runs the step: prints the plan, and with `apply` writes it, reads back and records the ids. Returns the exit code.
export function runCatalogue( { repo, client, site, runPhp, apply, log = console.log, error = console.error } ) {
	const catalogue = loadCatalogue( repo, client );
	if ( ! catalogue ) {
		error( `FAILED: sites/${ client }/build/catalogue.json is missing (run intake.mjs --catalogue ${ client } first)` );
		return 1;
	}
	if ( ! catalogueProducts( catalogue ).length ) {
		log( 'catalogue: the draft catalogue has no product to make' );
		return 0;
	}
	const images = catalogueImages( repo, catalogue );
	const state = readCatalogueState( runPhp, catalogue, images );
	const plan = planCatalogue( catalogue, state );
	plan.notes.forEach( ( n ) => log( `note: ${ n }` ) );
	catalogue.gaps.forEach( ( g ) => log( `gap ${ g.draftId } ${ g.kind }: ${ g.detail }` ) );
	if ( plan.problems.length ) {
		plan.problems.forEach( ( p ) => error( `STOP ${ p }` ) );
		error( `FAILED: ${ plan.problems.length } problem(s); nothing was written` );
		return 1;
	}
	log( 'catalogue:' );
	plan.productBase && log( `  product base /${ plan.productBase.from } -> /${ plan.productBase.to }` );
	plan.facets.forEach( ( a ) => log( `  ${ a.say }` ) );
	plan.categories.filter( ( a ) => 'exists' !== a.action ).forEach( ( a ) => log( `  ${ a.say }` ) );
	plan.leftovers.forEach( ( say ) => log( `  ${ say }` ) );
	plan.brands.filter( ( a ) => 'exists' !== a.action ).forEach( ( a ) => log( `  ${ a.say }` ) );
	plan.actions.forEach( ( a ) => log( `  ${ a.say }` ) );
	const t = tallyCatalogue( plan );
	const ft = tallyFacets( plan.facets );
	if ( ! apply ) {
		runToggle( { catalogue, runPhp, log } );
		plan.brands.length && log( `brands: ${ plan.brands.filter( ( a ) => 'create' === a.action ).length } to create, ${ plan.brands.filter( ( a ) => 'complete' === a.action ).length } to complete, ${ plan.brands.filter( ( a ) => 'exists' === a.action ).length } existing` );
		log( `${ t.create } to create, ${ t.complete } to complete, ${ t.exists } existing, ${ t.left } left; filter attributes ${ ft.create } to create, ${ ft.complete } to complete, ${ ft.exists } existing (dry run: re-run with --apply)` );
		return 0;
	}
	const steps = plan.actions.filter( ( a ) => 'create' === a.action || 'complete' === a.action );
	const done = parseJson( runPhp( catalogueApplyPhp( steps, images, uploadsFor( repo, images, state ), plan.productBase ? plan.productBase.to : null, catalogue, plan.categories, state.products.some( ( p ) => p.id && ! p.fixture && p.photoToCome ), plan.brands ) ), 'the catalogue write' );
	done.done.forEach( ( d ) => log( `  done: ${ d }` ) );
	if ( plan.productBase ) {
		const why = verifyProductBase( runPhp, plan.productBase.to, catalogueProducts( catalogue ).map( ( p ) => p.draftId ) );
		why ? done.issues.push( `product base: ${ why }` ) : log( `  done: product base /${ plan.productBase.to } flushed; a product answers` );
	}
	done.issues.forEach( ( d ) => error( `  issue: ${ d }` ) );
	const after = readCatalogueState( runPhp, catalogue, images );
	const again = planCatalogue( catalogue, after );
	const left = [ ...again.facets, ...again.categories, ...again.brands, ...again.actions ].filter( ( a ) => 'create' === a.action || 'complete' === a.action );
	left.push( ...again.leftovers.map( ( say ) => ( { say } ) ) );
	const recorded = recordSite( repo, client, site, after, catalogue );
	runToggle( { catalogue, runPhp, log } );
	log( `catalogue.json: ${ recorded } product id(s) recorded for ${ site }` );
	const placeholders = after.products.filter( ( s ) => s.id && ! s.fixture && s.photoToCome ).map( ( s ) => s.draftId );
	placeholders.length && log( `${ placeholders.length } product(s) carry the photo-to-come image (a real photo replaces it): ${ placeholders.join( ', ' ) }` );
	// The card reads the photo-to-come image as no photo only when it is the site's WooCommerce placeholder image (the apply sets that option).
	const shows = placeholders.length > 0 && true === after.photoToComeShows;
	shows && error( `FAILED: the product card still shows the photo-to-come image as a photo on ${ site } (WooCommerce's placeholder image option is not that attachment, or its file name differs), so the words baked into the picture print where the draft prints live text` );
	if ( done.issues.length || left.length || again.productBase || shows ) {
		error( `FAILED: a fresh read still plans ${ left.length } product, filter or category step(s)${ again.productBase ? ' and the product base' : '' }: ${ left.map( ( a ) => a.say ).join( '; ' ) }` );
		return 1;
	}
	log( `${ steps.length } product step(s) run; a fresh read plans 0` );
	return 0;
}
