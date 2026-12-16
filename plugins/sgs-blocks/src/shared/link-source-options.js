/**
 * Link-source options shared by every inspector that offers a "where does this link
 * come from" choice: sgs/button's own Link source select, sgs/choice-flow's note link and
 * the shared link popover (`src/components/LinkSourcePicker.js`). The values match
 * `sgs_resolve_link_source()` in includes/helpers-link-source.php and its editor twin
 * src/utils/link-source.js.
 *
 * @package SGS\Blocks
 */
import { __, sprintf } from '@wordpress/i18n';

/** Site Info sources, in the order the pickers list them. */
export const SITE_INFO_SOURCE_OPTIONS = [
	{ label: __( 'Phone (Site Info)', 'sgs-blocks' ), value: 'phone' },
	{ label: __( 'Email (Site Info)', 'sgs-blocks' ), value: 'email' },
	{ label: __( 'WhatsApp (Site Info)', 'sgs-blocks' ), value: 'whatsapp' },
	{
		label: __( 'Directions (Site Info)', 'sgs-blocks' ),
		value: 'directions',
	},
	{
		label: __( 'Google Business Profile (Site Info)', 'sgs-blocks' ),
		value: 'google',
	},
	{ label: __( 'Facebook (Site Info)', 'sgs-blocks' ), value: 'facebook' },
	{ label: __( 'Instagram (Site Info)', 'sgs-blocks' ), value: 'instagram' },
	{ label: __( 'X / Twitter (Site Info)', 'sgs-blocks' ), value: 'twitter' },
	{ label: __( 'LinkedIn (Site Info)', 'sgs-blocks' ), value: 'linkedin' },
	{ label: __( 'YouTube (Site Info)', 'sgs-blocks' ), value: 'youtube' },
	{ label: __( 'TikTok (Site Info)', 'sgs-blocks' ), value: 'tiktok' },
];

/** sgs/button's Link source select (its block.json `linkSource` enum holds the same values). */
// Sources that read the post the link sits in: each card's own post inside a post list (core's Query Loop), else the
// post a single-post page shows (includes/class-post-binding.php::Post_Binding::current_post_id). The editor
// cannot know which post that is, so its preview keeps the typed URL.
export const POST_SOURCE_OPTIONS = [
	{ label: __( 'This post', 'sgs-blocks' ), value: 'current-post' },
	{
		label: __( 'Share this post by WhatsApp', 'sgs-blocks' ),
		value: 'share-whatsapp',
	},
	{
		label: __( 'Share this post by email', 'sgs-blocks' ),
		value: 'share-email',
	},
];

export const LINK_SOURCE_OPTIONS = [
	{ label: __( 'Typed URL', 'sgs-blocks' ), value: 'url' },
	...SITE_INFO_SOURCE_OPTIONS,
	{ label: __( 'Back to top', 'sgs-blocks' ), value: 'top' },
	{ label: __( 'Account', 'sgs-blocks' ), value: 'account' },
	...POST_SOURCE_OPTIONS,
	// Each term of a category list (core's Terms Query) links to its own archive.
	{
		label: __( 'This category (in a category list)', 'sgs-blocks' ),
		value: 'current-term',
	},
	{
		label: __( 'Add a product to the basket', 'sgs-blocks' ),
		value: 'add-to-basket',
	},
];

// Link sources that resolve their own destination and never fall back to the
// typed URL field — the URL row below the dropdown is hidden entirely for
// these, rather than shown as a fallback like the Site Info sources.
export const FIXED_DESTINATION_LINK_SOURCES = [ 'top', 'account' ];

const siteInfoHelp = ( what ) =>
	sprintf(
		/* translators: %s: the Site Info field, e.g. "phone number". */
		__(
			'Uses the %s set in Appearance > SGS Site Info. If that field is empty, the typed URL is used instead.',
			'sgs-blocks'
		),
		what
	);

// Plain-English "where does this come from" help line per non-URL source, shown under the
// source select once picked.
export const LINK_SOURCE_HELP = {
	phone: siteInfoHelp( __( 'phone number', 'sgs-blocks' ) ),
	email: siteInfoHelp( __( 'email address', 'sgs-blocks' ) ),
	whatsapp: siteInfoHelp( __( 'WhatsApp link', 'sgs-blocks' ) ),
	directions: siteInfoHelp(
		__( 'Google Maps link (or, without one, the address)', 'sgs-blocks' )
	),
	google: siteInfoHelp( __( 'Google Business Profile link', 'sgs-blocks' ) ),
	facebook: siteInfoHelp( __( 'Facebook link', 'sgs-blocks' ) ),
	instagram: siteInfoHelp( __( 'Instagram link', 'sgs-blocks' ) ),
	twitter: siteInfoHelp( __( 'X / Twitter link', 'sgs-blocks' ) ),
	linkedin: siteInfoHelp( __( 'LinkedIn link', 'sgs-blocks' ) ),
	youtube: siteInfoHelp( __( 'YouTube link', 'sgs-blocks' ) ),
	tiktok: siteInfoHelp( __( 'TikTok link', 'sgs-blocks' ) ),
	top: __(
		'Scrolls smoothly to the top of the page and moves keyboard/screen-reader focus there.',
		'sgs-blocks'
	),
	account: __(
		'Links to the WooCommerce My Account page, or the login screen when WooCommerce is not active.',
		'sgs-blocks'
	),
	'order-view': __(
		'On an order confirmation, links to that order’s page in the customer’s account, for the signed-in customer who placed it. Anyone else, and any page without an order, uses the typed URL (leave it empty for no link).',
		'sgs-blocks'
	),
	'add-to-basket': __(
		'One tap adds the product below to the basket. Without JavaScript, or when the product cannot be added, it links to the product page; the typed URL is used if the product is missing or unavailable.',
		'sgs-blocks'
	),
	'current-post': __(
		'Links to the post this sits in: in a list of posts, each card’s own post; on a post’s page, that post. Anywhere else the typed URL is used.',
		'sgs-blocks'
	),
	'current-term': __(
		'Inside a category list (a Terms Query), links to each category’s own page, and marks it as the current page while a visitor is on it. Anywhere else the typed URL is used.',
		'sgs-blocks'
	),
	'share-whatsapp': __(
		'Opens WhatsApp with a message holding this post’s title and link, ready to send to a contact. Anywhere without a post the typed URL is used.',
		'sgs-blocks'
	),
	'share-email': __(
		'Opens a new email with this post’s title as the subject and its link as the message. Anywhere without a post the typed URL is used.',
		'sgs-blocks'
	),
	post: __(
		'Follows the chosen page or post: if its address changes, the link updates. If it is deleted or unpublished, the last address picked is used.',
		'sgs-blocks'
	),
};

// The sources a block can offer when it has no "back to top" or "account" meaning.
export const SITE_INFO_LINK_SOURCE_OPTIONS = LINK_SOURCE_OPTIONS.filter(
	( option ) =>
		[ 'url', 'phone', 'email', 'whatsapp' ].includes( option.value )
);

/**
 * Source sets a LinkPopoverField call site passes as `linkSources` ('' — the typed URL — is
 * always offered). `post` stands for every `post:<id>` value.
 */
export const LINK_SOURCES_ALL = [
	'post',
	...SITE_INFO_SOURCE_OPTIONS.map( ( o ) => o.value ),
	'top',
];
/** For a link that is a destination in its own right, never an in-page jump (a product's buttons). */
export const LINK_SOURCES_NO_TOP = LINK_SOURCES_ALL.filter(
	( source ) => 'top' !== source
);
/** For a destination that must be a page address (a redirect, a language or store URL). */
export const LINK_SOURCES_PAGES = [ 'post' ];
/** For a link that must be a web page (https): pages plus the web Site Info links. */
// A whole-block link may also go to the current order's page (sgs/container cards on an order confirmation), and to
// the post it sits in (a card in a post list).
export const LINK_SOURCES_BLOCK_LINK = [
	...LINK_SOURCES_ALL,
	'order-view',
	'current-post',
];

export const LINK_SOURCES_WEB = [
	'post',
	'directions',
	'google',
	'facebook',
	'instagram',
	'twitter',
	'linkedin',
	'youtube',
	'tiktok',
];
