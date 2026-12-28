// The draft catalogue (Spec 48 FR-48-92): the products a client draft's shop, product cards and product page draw,
// read from the draft code into the shape sites/<client>/build/catalogue.json holds (data/catalogue.schema.json), with a
// gap row for every choice WooCommerce core cannot hold. The records, their fields (lib/catalogue-records.mjs) and the
// choices each product offers (lib/catalogue-options.mjs) are read from the code alone; a client's name never decides
// anything. A client whose page map has no live `product` row has no catalogue (its products, if any, are content).
//   - a product with no choice is `simple`; one whose basket line carries one or more single-value choices with listed
//     options is `variable`, one variation per combination (at most MAX_VARIATIONS), priced by the one choice whose
//     options carry a price (else the record's price);
//   - a priced choice whose options are whole numbers of 2 or more, priced apart from the number, is a pack size (Spec 27 Part 2's pack axis:
//     `_sgs_pack_size_axis`, each variation's `_sgs_unit_divisor` and `_sgs_discount_label`);
//   - each attribute's `variesBy` is the Google ProductGroup axis it is (VARIESBY_WORDS: a pack size is `size`, else a
//     word of its label or state key), null when none fits; a variable product none of whose attributes has one is a
//     `no-variesby` gap row, because SGS's product preflight keeps such a product a draft;
//   - a multi-choice (the shopper picks several options of one list) is a pick group (`picks`: an attribute that creates
//     no variations, with the Pick a set flags its handler enforces, lib/catalogue-picks.mjs; Spec 27 FR-27-PS1);
//   - a multi-choice the buy box cannot hold (fewer than two options, shown only after another choice, one pick at a time),
//     a switch (and the choices it gates), a choice whose options cannot be read, an amount the shopper picks as the price
//     itself, more than one priced choice, too many variations and every filter field with no WooCommerce home are gap
//     rows (`kind`, `detail`), never silent drops;
//   - an attribute is named by what the draft shows for the choice (lib/catalogue-labels.mjs: the code's label, else the heading
//     above its options), its slug staying the short one its list's binding or state key gives; a pack size is "Pack size", and a choice the
//     draft names nowhere is named from its key with a note;
//   - `brands` is every brand the draft lists, with or without a product (lib/catalogue-brands.mjs), when the records carry one;
//   - every other filter field is a facet (lib/catalogue-facets.mjs): a global attribute with its terms, and each
//     product's terms in its `facets`;
//   - `menuOrder` is the product's place in the draft's lists (the shop's own order), and `card` the per-product words its
//     product card shows (badge, price note, button words and action: lib/catalogue-card-facts.mjs), when the draft holds any.
import fs from 'node:fs';
import path from 'node:path';
import { embeddedManifest } from './intake-routing.mjs';
import { UNREAD, catalogueSources, valueOf } from './catalogue-source.mjs';
import { codeField, descriptionField, facetFields, imageFields, recordLists } from './catalogue-records.mjs';
import { basketLines, keyOptions, lineFor, lineKeys } from './catalogue-options.mjs';
import { omittedChoices } from './catalogue-omitted.mjs';
import { cardFacts } from './catalogue-card-facts.mjs';
import { choiceLabel, inPickerOrder, loopPlace } from './catalogue-labels.mjs';
import { readFacets, settleFacets } from './catalogue-facets.mjs';
import { readBrands } from './catalogue-brands.mjs';
import { pickGroupOf } from './catalogue-picks.mjs';

export const MAX_VARIATIONS = 100;
export const SKU_PREFIX = 'sgs-draft-';
export const PACK_SLUG = 'pack-size';

export const slugify = ( s ) => String( s ).normalize( 'NFKD' ).replace( /[̀-ͯ]/g, '' ).toLowerCase().replace( /&/g, ' and ' ).replace( /[^a-z0-9]+/g, '-' ).replace( /^-+|-+$/g, '' );
export const skuOf = ( draftId ) => `${ SKU_PREFIX }${ slugify( draftId ) }`;
const human = ( name ) => {
	const words = String( name || '' ).replace( /([a-z])([A-Z])/g, '$1 $2' ).toLowerCase().replace( /^(cur|selected|current)\s+/, '' );
	const one = /[^s]s$/.test( words ) && words.length > 3 ? words.slice( 0, -1 ) : words;
	return one ? one.charAt( 0 ).toUpperCase() + one.slice( 1 ) : null;
};
const money = ( n ) => ( 'number' === typeof n ? `£${ n % 1 ? n.toFixed( 2 ) : n }` : '?' );

// The product base the draft's own manifest declares for its single-product route (`/frames/{product-slug}` gives
// `frames`), else WooCommerce's default `product`.
export function productBase( exp ) {
	for ( const d of exp.drafts ) {
		const m = embeddedManifest( d.text, d.file ).manifest;
		for ( const p of m?.pages || [] ) {
			const route = /^\/([a-z0-9-]+)\/\{[^}]+\}\/?$/.exec( p.route || '' );
			if ( route && /product single/i.test( `${ p.wp?.type || '' } ${ p.kind || '' }` ) ) {
				return route[ 1 ];
			}
		}
	}
	return 'product';
}

// The draft file of a page-map row (a page file, or the file holding a hash route), or null.
export function draftFileOf( exp, row ) {
	if ( ! row ) {
		return null;
	}
	if ( exp.drafts.some( ( d ) => d.file === row.route ) ) {
		return row.route;
	}
	if ( /\.dc\.html$/i.test( row.route || '' ) ) {
		return null;
	}
	return exp.entries.find( ( f ) => exp.drafts.some( ( d ) => d.file === f ) ) || exp.drafts[ 0 ]?.file || null;
}

// The labels a code list gives a set of values: an array of `[ value, label ]` pairs or of `{ id, name|label }` records
// covering them all; else each value as it is.
function labelsFor( ctx, values ) {
	const want = new Set( values );
	for ( const src of ctx.sources ) {
		for ( const n of src.idx.all.filter( ( x ) => 'ArrayExpression' === x.type && x.elements.length >= want.size ) ) {
			const v = valueOf( ctx, src, n );
			if ( UNREAD === v || ! Array.isArray( v ) ) {
				continue;
			}
			const pairs = new Map( v.map( ( e ) => ( Array.isArray( e ) && 'string' === typeof e[ 1 ] ? [ e[ 0 ], e[ 1 ] ] : e && 'object' === typeof e && 'string' === typeof ( e.name ?? e.label ) ? [ e.id, e.name ?? e.label ] : null ) ).filter( Boolean ) );
			if ( [ ...want ].every( ( x ) => pairs.has( x ) ) ) {
				return pairs;
			}
		}
	}
	return new Map( values.map( ( x ) => [ x, x ] ) );
}

// Whether a field's values are the keys of an object literal the code holds (a lookup table, `COLS[ k ]`).
function keyedValues( ctx, values ) {
	const want = [ ...new Set( values ) ];
	return ctx.sources.some( ( src ) => src.idx.all.some( ( n ) => 'ObjectExpression' === n.type && n.properties.length >= want.length && ( () => {
		const keys = new Set( n.properties.map( ( p ) => p.key?.name ?? p.key?.value ) );
		return want.every( ( w ) => keys.has( w ) );
	} )() ) );
}

// Google's closed variesBy values (the ProductGroup axes SGS's product preflight requires one of on a variable product,
// `includes/class-product-preflight.php` no_variesby), keyed by the axis words that name them; the framework's own
// provisioning maps an axis name the same way (`class-product-provisioning.php::map_axis_to_variesby`).
export const VARIESBY_WORDS = { size: 'size', colour: 'color', color: 'color', material: 'material', pattern: 'pattern', age: 'suggestedAge', gender: 'suggestedGender', sex: 'suggestedGender' };
export const VARIESBY_VALUES = [ 'color', 'size', 'material', 'pattern', 'suggestedAge', 'suggestedGender' ];

// The variesBy value of an attribute: `size` for a pack size, else the first word of its label, then of its state key
// (camelCase split), singular or plural, that names a Google axis; null when none does (an option's swatch decides nothing: a swatch draws
// any option, a flavour or a recipe as well as a colour).
export function variesByOf( label, key, pack ) {
	if ( pack ) {
		return 'size';
	}
	const words = `${ label || '' } ${ String( key || '' ).replace( /([a-z])([A-Z])/g, '$1 $2' ) }`.toLowerCase().split( /[^a-z]+/ );
	const named = ( w ) => ( Object.hasOwn( VARIESBY_WORDS, w ) ? w : Object.hasOwn( VARIESBY_WORDS, w.replace( /s$/, '' ) ) ? w.replace( /s$/, '' ) : null );
	const hit = words.map( named ).find( Boolean );
	return hit ? VARIESBY_WORDS[ hit ] : null;
}

// One attribute from a choice: { key, label, slug, packSize, variesBy, options, default }. `choice.shown` is the name the draft shows for
// it (lib/catalogue-labels.mjs): the label, while the slug stays the short one the list's binding or the state key gives.
function attributeOf( choice ) {
	const priced = choice.options.every( ( o ) => 'number' === typeof o.price );
	const pack = priced && choice.options.every( ( o ) => Number.isInteger( o.value ) && o.value >= 2 ) && choice.options.some( ( o ) => o.price !== o.value );
	const short = pack ? 'Pack size' : choice.label || human( choice.name ) || human( choice.key ) || choice.key;
	const label = ! pack && choice.shown ? choice.shown : short;
	return {
		key: choice.key, label, slug: pack ? PACK_SLUG : slugify( short ), packSize: pack, variesBy: variesByOf( short, choice.key, pack ) ?? variesByOf( label, '', pack ), priced,
		options: choice.options.map( ( o ) => ( { value: o.value, term: String( o.label ?? o.value ), price: priced ? o.price : null, swatch: o.swatch || null, badge: pack ? o.badge || null : null, ...( pack && o.note ? { note: o.note } : {} ) } ) ),
		default: choice.options.some( ( o ) => o.value === choice.first ) ? String( choice.options.find( ( o ) => o.value === choice.first ).label ?? choice.first ) : null,
	};
}

// Every combination of the attributes' options: [{ options: { slug: term }, price }].
function combinations( attrs, price ) {
	let out = [ { options: {}, price, parts: [] } ];
	for ( const a of attrs ) {
		out = out.flatMap( ( c ) => a.options.map( ( o ) => ( { options: { ...c.options, [ a.slug ]: o.term }, price: null != o.price ? o.price : c.price, parts: [ ...c.parts, slugify( o.term ) ] } ) ) );
	}
	return out;
}

// The choices of one record turned into attributes and gap rows: { attributes, skuOrder (their slugs in the basket line's order), picks, gaps, unnamed (the attributes the draft names nowhere) }.
function choicesOf( ctx, lines, list, record, draftId, omitted = [] ) {
	const gaps = [];
	const gap = ( kind, detail ) => gaps.push( { draftId, kind, detail } );
	const found = lineFor( ctx, lines, list, record );
	if ( ! found.line ) {
		if ( lines.length ) {
			gap( 'basket-line', `no single basket line in the draft code builds this product (${ found.problem }); it is made with no choices` );
		}
		return { attributes: [], skuOrder: [], picks: [], gaps, unnamed: [] };
	}
	const keys = lineKeys( ctx, found.line ).map( ( k ) => keyOptions( ctx, found.line.src, k ) );
	const list2 = ( c ) => c.options.map( ( o ) => o.label ?? o.value ).join( ', ' );
	const choices = [];
	const multis = [];
	for ( const c of keys ) {
		if ( c.gatedBy ) {
			continue;
		}
		if ( 'count' === c.kind ) {
			continue;
		}
		const gated = keys.filter( ( g ) => g.gatedBy === c.key );
		const gatedText = gated.length ? `; when on, the shopper also picks ${ gated.map( ( g ) => `"${ g.key }" (${ list2( g ) || 'options unread' })` ).join( ' and ' ) }` : '';
		if ( 'switch' === c.kind ) {
			gap( 'switch', `choice "${ c.key }" is an on/off switch${ c.factor ? ` that multiplies the price by ${ c.factor }` : '' }${ gatedText }: WooCommerce core holds no recurring or price-changing switch (a recurring order needs WooCommerce Subscriptions or an equivalent plugin); recorded, not built` );
		} else if ( 'multi' === c.kind && ! gatedText && c.options.length >= 2 ) {
			multis.push( c );
		} else if ( 'multi' === c.kind ) {
			gap( 'multi-choice', `choice "${ c.key }" lets the shopper pick several of ${ list2( c ) || 'options the code does not list' }${ gatedText }: ${ gatedText ? 'a pick group that appears only after another choice' : 'a pick group of fewer than two options' } is not one the buy box's Pick a set mode holds; recorded, not built` );
		} else if ( 'choice' === c.kind ) {
			choices.push( { ...c, shown: choiceLabel( found.line.src, { key: c.key, binding: c.name } ), place: loopPlace( found.line.src, c.name ) } );
			if ( gatedText ) {
				gap( 'gated-choice', `choice "${ c.key }"${ gatedText }: a choice that appears only after another is not a WooCommerce variation; recorded, not built` );
			}
		} else {
			gap( 'unread-choice', `the basket line reads choice "${ c.key }", whose options the code does not list statically; recorded, not built` );
		}
	}
	omitted.map( ( o ) => o.optionsFor( record ) ).filter( Boolean ).forEach( ( c ) => choices.push( c ) );
	const once = ( a, i, all ) => all.findIndex( ( x ) => x.slug === a.slug ) === i;
	// The attributes in the order the product page shows their pickers; the variations' SKUs keep the basket line's own order of
	// choices (`skuOrder`), so a site built before the pickers' order was read keeps the variations it has.
	let attributes = inPickerOrder( choices ).map( attributeOf ).filter( once );
	let skuOrder = choices.map( attributeOf ).filter( once ).map( ( a ) => a.slug );
	const priced = attributes.filter( ( a ) => a.priced );
	if ( priced.length > 1 ) {
		gap( 'priced-choices', `${ priced.length } choices each carry a price (${ priced.map( ( a ) => a.key ).join( ', ' ) }) and the code's combined price is not read; the product is made with none of them` );
		attributes = [];
		skuOrder = [];
	}
	for ( const a of attributes.filter( ( x ) => x.priced && ! x.packSize && x.options.every( ( o ) => o.price === o.value ) ) ) {
		gap( 'open-amount', `the shopper picks the amount paid (${ a.options.map( ( o ) => money( o.price ) ).join( ', ' ) }): sold as one variation per amount; redeeming it later as store credit needs a gift-card plugin, which WooCommerce core does not have` );
	}
	const count = attributes.reduce( ( n, a ) => n * a.options.length, 1 );
	if ( count > MAX_VARIATIONS ) {
		gap( 'too-many-variations', `${ count } combinations of ${ attributes.map( ( a ) => a.key ).join( ', ' ) } exceed ${ MAX_VARIATIONS }; the product is made with no choices` );
		attributes = [];
		skuOrder = [];
	}
	if ( attributes.length && ! attributes.some( ( a ) => a.variesBy ) ) {
		gap( 'no-variesby', `no choice (${ attributes.map( ( a ) => `"${ a.key }"` ).join( ', ' ) }) is one of Google's variesBy axes (${ VARIESBY_VALUES.join( ', ' ) }), and SGS's product preflight publishes a variable product only when one of its variation terms maps to one (no_variesby); the product is made and kept a draft` );
	}
	const packKey = attributes.find( ( a ) => a.packSize )?.key ?? null;
	const picks = [];
	for ( const c of multis ) {
		const rule = pickGroupOf( ctx, found.line.src, c, packKey );
		if ( rule.problem ) {
			gap( 'multi-choice', `choice "${ c.key }" lets the shopper pick several of ${ list2( c ) }, but ${ rule.problem }; recorded, not built` );
			continue;
		}
		rule.notes.forEach( ( n ) => gap( 'pick-group', `choice "${ c.key }": ${ n }` ) );
		picks.push( pickAttributeOf( { ...c, shown: choiceLabel( found.line.src, { key: c.key, binding: c.name } ) }, rule ) );
	}
	return { attributes, skuOrder, picks: picks.filter( ( g ) => ! attributes.some( ( a ) => a.slug === g.slug ) ), gaps, unnamed: attributes.filter( ( a ) => ! a.packSize && choices.some( ( c ) => c.key === a.key && null === c.shown ) ) };
}

// One pick group from a multi-choice and its rule (lib/catalogue-picks.mjs): an attribute that creates no variations, named
// by what the draft shows for it, its slug the singular of that name (else of its key): { key, label, slug, options: [ { value,
// term, swatch } ], least, most, overflow, startWith (a term, or null), share }.
function pickAttributeOf( choice, rule ) {
	const label = choice.shown || human( choice.name ) || human( choice.key ) || choice.key;
	const options = choice.options.map( ( o ) => ( { value: o.value, term: String( o.label ?? o.value ), swatch: o.swatch || null } ) );
	const start = options.find( ( o ) => o.value === rule.startWith );
	return { key: choice.key, label, slug: slugify( human( label ) || choice.key ), options, least: rule.least, most: rule.most, overflow: rule.overflow, startWith: start ? start.term : null, share: rule.share };
}

// The gap row for a choice the basket line omits (lib/catalogue-omitted.mjs) that `n` products got as an axis, with the
// draft-defect entry lib/draft-defects.mjs lists it by.
function omissionGap( o, n ) {
	const label = o.label || human( o.binding ) || o.key;
	const what = label.toLowerCase();
	return {
		draftId: '*', kind: 'draft-omission',
		detail: `the product page's ${ label } picker writes state key "${ o.key }" over each product's own list "${ o.field }", but the basket line does not read it, so the shopper's pick never reaches the basket; it is made the "${ label }" choice (one variation per option) on ${ n } product${ 1 === n ? '' : 's' } and the omission is listed as a draft defect`,
		defect: {
			id: `defect:${ o.file.replace( /(\.dc)?\.html?$/i, '' ) }:basket-line:${ o.key }`,
			construct: 'basket line',
			declares: `a ${ what } picker on the product page that writes "${ o.key }" over each product's own list "${ o.field }", so the shopper chooses a ${ what } for the product`,
			renders: `the basket line (in ${ o.file }) never reads "${ o.key }", so which ${ what } the shopper chose is not in the basket and the line cannot tell one ${ what } of the product from another`,
		},
	};
}

// The asset path of an image value, repo-relative, or a web address.
const imageOf = ( v, roles, repo, folder ) => {
	if ( 'string' !== typeof v || ! v ) {
		return null;
	}
	if ( roles.table ) {
		return 'string' === typeof roles.table[ v ] ? { url: roles.table[ v ] } : null;
	}
	return { asset: path.relative( repo, path.join( folder, v ) ).split( path.sep ).join( '/' ) };
};

// The catalogue of a client: { catalogue (catalogue.json's shape, without `sites`), notes }.
export function readCatalogue( { repo, client, rows } ) {
	const folder = path.join( repo, 'sites', client, 'handoff' );
	const base = { schemaVersion: 1, client, productBase: 'product', source: null, facets: [], products: [], gaps: [] };
	const notes = [];
	if ( ! rows.some( ( r ) => 'product' === r.postType && 'live' === r.collection ) ) {
		notes.push( 'the page map has no live product row, so the draft sells nothing through WooCommerce and has no catalogue' );
		return { catalogue: base, notes };
	}
	const ctx = catalogueSources( folder );
	ctx.skipped.forEach( ( s ) => notes.push( `${ s.file } was not read: ${ s.why }` ) );
	const { lists, ambiguous } = recordLists( ctx );
	const out = { ...base, productBase: productBase( ctx.exp ) };
	ambiguous.forEach( ( a ) => out.gaps.push( { draftId: '*', kind: 'price', detail: `a looked-up list of named records in ${ a.src.file } has no single price: ${ a.problem }; it is not read as products` } ) );
	if ( ! lists.length ) {
		out.gaps.push( { draftId: '*', kind: 'no-records', detail: 'the page map has a live product row but the draft code looks up no list of named, priced records by id; no product is read' } );
		return { catalogue: out, notes };
	}
	const file = draftFileOf( ctx.exp, rows.find( ( r ) => 'product' === r.postType && 'live' === r.collection ) );
	const shopRow = rows.find( ( r ) => 'shop' === r.postType );
	const shopFile = shopRow && ctx.exp.drafts.some( ( d ) => d.file === shopRow.route ) ? shopRow.route : file;
	out.source = { files: [ ...new Set( lists.map( ( l ) => l.src.file ) ) ].sort(), productPage: file, idKey: lists[ 0 ].key, ...( lists[ 0 ].stateKey ? { stateKey: lists[ 0 ].stateKey } : {} ) };
	for ( const list of lists ) {
		const { prices } = list;
		const taken = [ list.key, 'name', prices.price, prices.rrp ].filter( Boolean );
		const img = imageFields( ctx, list.records, folder, taken );
		const desc = descriptionField( ctx, list.records, [ ...taken, img.image, img.gallery ].filter( Boolean ) );
		const facets = facetFields( ctx, list.array ).filter( ( f ) => ! taken.includes( f.field ) );
		const words = ( f ) => list.records.every( ( r ) => Array.isArray( r[ f ] ) && r[ f ].every( ( x ) => 'string' === typeof x ) );
		const catField = facets.find( ( f ) => words( f.field ) && f.files.includes( shopFile ) && ! keyedValues( ctx, list.records.flatMap( ( r ) => r[ f.field ] ) ) )?.field || null;
		const brandField = facets.find( ( f ) => 'brand' === f.field && list.records.every( ( r ) => 'string' === typeof r.brand ) )?.field || null;
		const catValues = catField ? [ ...new Set( list.records.flatMap( ( r ) => r[ catField ] ) ) ] : [];
		const catLabels = catField ? labelsFor( ctx, catValues ) : new Map();
		// The shop's categories in the draft's own order: the order of the label list the chips are drawn from (an entry that
		// names no record's category, the chip that clears the choice, is left out), else the order the records first name them.
		for ( const c of [ ...catLabels.keys() ].filter( ( k ) => catValues.includes( k ) ) ) {
			const name = String( catLabels.get( c ) );
			( out.categories ||= [] ).includes( name ) || out.categories.push( name );
		}
		const loose = facets.filter( ( f ) => f.field !== catField && f.field !== brandField );
		const facetRead = readFacets( ctx, list, loose.map( ( f ) => f.field ), { slugify, human } );
		if ( brandField ) {
			const read = readBrands( ctx, list, { carried: list.records.map( ( r ) => r[ brandField ] ), repo, folder, slugify } );
			out.brands = [ ...( out.brands || [] ), ...read.filter( ( b ) => ! ( out.brands || [] ).some( ( x ) => slugify( x.name ) === slugify( b.name ) ) ) ];
		}
		// A price filter a page other than the shop draws as named choices ("Under £20") is that page's own row of chips: a global
		// attribute holds it (`bands`), and each product carries the bands its price falls in.
		const bands = facetRead.facets.filter( ( f ) => 'price' === f.kind && ! f.files.includes( shopFile ) );
		bands.forEach( ( f ) => ( f.bands = true ) );
		const bandsOf = ( price ) => Object.fromEntries( bands.map( ( f ) => [ f.slug, f.terms.filter( ( t ) => price >= ( t.min ?? -Infinity ) && price <= ( t.max ?? Infinity ) ).map( ( t ) => t.name ) ] ).filter( ( [ , names ] ) => names.length ) );
		out.facets.push( ...facetRead.facets );
		out.gaps.push( ...facetRead.gaps );
		const lines = basketLines( ctx, list, file );
		const omitted = omittedChoices( ctx, lines, list, file );
		const card = cardFacts( ctx, list, [ ...taken, img.image, img.gallery, desc, catField, brandField, ...facets.map( ( f ) => f.field ) ].filter( Boolean ) );
		// The product's code (lib/catalogue-records.mjs::codeField), the same field the product page's binding reads (lib/template-pieces-context.mjs::productFieldsOf).
		const code = codeField( list.records, [ ...taken, 'brand', desc, img.image, img.gallery ].filter( Boolean ) );
		card.notes.forEach( ( n ) => notes.push( n ) );
		const first = out.products.length;
		for ( const r of list.records ) {
			const draftId = String( r[ list.key ] );
			const { attributes, skuOrder, picks, gaps, unnamed } = choicesOf( ctx, lines, list, r, draftId, omitted );
			unnamed.map( ( a ) => `choice "${ a.key }": neither the code nor the draft's template names it, so its attribute is named "${ a.label }" from its key` ).filter( ( n ) => ! notes.includes( n ) ).forEach( ( n ) => notes.push( n ) );
			out.gaps.push( ...gaps );
			const sku = skuOf( draftId );
			const variations = attributes.length ? combinations( skuOrder.map( ( slug ) => attributes.find( ( a ) => a.slug === slug ) ), r[ prices.price ] ).map( ( c ) => ( { sku: `${ sku }-${ c.parts.join( '-' ) }`, options: c.options, price: c.price } ) ) : [];
			const name = r.name;
			out.products.push( {
				draftId, sku, slug: slugify( brandField ? `${ r[ brandField ] } ${ name }` : name ), name, type: variations.length ? 'variable' : 'simple',
				price: variations.length ? Math.min( ...variations.map( ( v ) => v.price ) ) : r[ prices.price ], rrp: prices.rrp && 'number' === typeof r[ prices.rrp ] ? r[ prices.rrp ] : null,
				shortDescription: desc && 'string' === typeof r[ desc ] ? r[ desc ] : null,
				image: imageOf( r[ img.image ], img, repo, folder ),
				gallery: img.gallery && Array.isArray( r[ img.gallery ] ) ? r[ img.gallery ].map( ( g ) => imageOf( g, { table: null }, repo, folder ) ).filter( Boolean ) : [],
				categories: catField ? r[ catField ].map( ( c ) => String( catLabels.get( c ) ?? c ) ) : [],
				brand: brandField ? r[ brandField ] : null,
				facets: { ...facetRead.termsOf( r ), ...bandsOf( r[ prices.price ] ) },
				attributes: attributes.map( ( { priced, ...a } ) => a ),
				...( picks.length ? { picks } : {} ),
				variations,
				menuOrder: out.products.length,
				...( Object.keys( card.valuesOf( r ) ).length ? { card: card.valuesOf( r ) } : {} ),
				...( code ? { code: r[ code ] } : {} ),
			} );
		}
		omitted.forEach( ( o ) => {
			const n = out.products.slice( first ).filter( ( p ) => p.attributes.some( ( a ) => a.key === o.key ) ).length;
			n && out.gaps.push( omissionGap( o, n ) );
		} );
	}
	settleFacets( out );
	const seen = new Map();
	for ( const p of out.products ) {
		if ( seen.has( p.slug ) ) {
			out.gaps.push( { draftId: p.draftId, kind: 'slug', detail: `its name gives the slug "${ p.slug }", which product "${ seen.get( p.slug ) }" already takes; it is made as "${ p.slug }-${ slugify( p.draftId ) }"` } );
			p.slug = `${ p.slug }-${ slugify( p.draftId ) }`;
		}
		seen.set( p.slug, p.draftId );
	}
	return { catalogue: out, notes };
}

// The site address of a catalogue product: `/<product base>/<slug>/`.
export const productAddress = ( catalogue, product ) => `/${ catalogue.productBase || 'product' }/${ product.slug }/`;

export const catalogueFile = ( repo, client ) => path.join( repo, 'sites', client, 'build', 'catalogue.json' );

// The client's catalogue.json, or null.
export function loadCatalogue( repo, client ) {
	const file = catalogueFile( repo, client );
	return fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : null;
}
