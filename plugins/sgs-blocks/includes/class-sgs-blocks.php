<?php
/**
 * Main plugin class — auto-discovers and registers all blocks.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

final class SGS_Blocks {

	private static ?self $instance = null;

	public static function instance(): self {
		if ( null === self::$instance ) {
			self::$instance = new self();
		}
		return self::$instance;
	}

	private function __construct() {
		add_action( 'init', [ $this, 'register_blocks' ] );
		// The form's field, tile and file upload sheets, after the blocks so the form sheet can depend on the field sheet.
		add_action( 'init', array( $this, 'register_form_sheets' ), 11 );
		add_action( 'wp_enqueue_scripts', [ $this, 'enqueue_frontend_assets' ] );
		add_action( 'wp_head', [ $this, 'print_js_flag' ], 1 );
		add_action( 'enqueue_block_editor_assets', [ $this, 'enqueue_editor_extensions' ] );
		// STYLES are a separate hook from the editor SCRIPT above, deliberately.
		// Since WP 6.3 the editor canvas is an iframe; `enqueue_block_editor_assets`
		// targets the OUTER admin document, so a style added there is copied into
		// the iframe by a core compatibility shim that emits "…was added to the
		// iframe incorrectly. Please use block.json or enqueue_block_assets…".
		// `enqueue_block_assets` is the iframe-aware hook core names in that very
		// message. The script stays where it is — editor JS belongs in the outer
		// document and is not subject to this.
		add_action( 'enqueue_block_assets', [ $this, 'enqueue_editor_extension_styles' ] );

		// A THIRD hook, for a third reason. The global device toggle and its cue
		// render in the OUTER admin document (the block inspector is not inside
		// the canvas iframe), so their CSS must land there.
		// It cannot ride `enqueue_block_assets` above: device-visibility.php
		// attaches inline CSS guarded on that handle, and it cannot ride
		// `enqueue_block_editor_assets` without being shimmed into the iframe and
		// re-emitting the very warning the comment above documents.
		// `admin_enqueue_scripts` reaches the outer document and is never shimmed.
		add_action( 'admin_enqueue_scripts', [ $this, 'enqueue_device_toggle_styles' ] );

		// Post Grid REST endpoint for AJAX pagination and category filtering.
		require_once SGS_BLOCKS_PATH . 'includes/class-post-grid-rest.php';
		Post_Grid_REST::register();

		// Card Grid products-mode results for the editor canvas (POST /sgs/v1/card-grid-items, editors only).
		require_once SGS_BLOCKS_PATH . 'includes/class-card-grid-items-rest.php';
		Card_Grid_Items_Rest::register();

		// The measured above-the-fold section count a saved page stores (POST /sgs/v1/fold-scan/<id>, Spec 38A §9).
		require_once SGS_BLOCKS_PATH . 'includes/motion/class-sgs-fold-scan-rest.php';
		\SGS\Blocks\Motion\Sgs_Fold_Scan::register();
		\SGS\Blocks\Motion\Sgs_Fold_Scan_Rest::register();

		// Global Block Defaults — REST API, editor injection, admin settings page.
		require_once SGS_BLOCKS_PATH . 'includes/class-shipped-block-defaults.php';
		require_once SGS_BLOCKS_PATH . 'includes/class-block-defaults.php';
		Block_Defaults::register();

		// The universal rich-text formats (Spec 02 FR-2-4 highlight, FR-2-5 inline photo). Their stylesheet is
		// registered once; the page loads it only when a block's markup holds either format (the render_block
		// filter), and the editor canvas always loads it (enqueue_editor_extension_styles()).
		require_once SGS_BLOCKS_PATH . 'includes/helpers-inline-formats.php';
		add_action( 'init', array( $this, 'register_inline_formats_style' ) );
		add_filter( 'render_block', 'sgs_inline_formats_maybe_enqueue', 10, 2 );
		// An inline photo is a small decoration in a line of text: lazy, with sizes=auto (helpers-inline-formats.php).
		add_filter( 'wp_content_img_tag', 'sgs_inline_photo_img_tag', 25 );

		// The shared `sgs/nav` store module that the header's view modules import (`@sgs/nav-store`).
		require_once SGS_BLOCKS_PATH . 'includes/nav-store-module.php';
		add_action( 'init', 'sgs_register_nav_store_module', 5 );

		// A cover-cropped image drawn wider than its box drops core's sizes="auto" (media/cover-crop.php).
		require_once SGS_BLOCKS_PATH . 'includes/media/cover-crop.php';
		add_filter( 'wp_content_img_tag', 'sgs_media_drop_auto_sizes', 20 );

		// Tier G motion registry (Spec 38 §4.4) — registers the GSAP
		// script modules and enqueues them ONLY on pages whose rendered blocks
		// actually carry an fx effect. A page with no Tier G effect serves zero
		// GSAP bytes; registration alone costs nothing.
		require_once SGS_BLOCKS_PATH . 'includes/class-sgs-motion-registry.php';
		SGS_Motion_Registry::register();

		// SGS → Motion settings page (Spec 38 §7 / FR-38-18) — the
		// site-LEVEL motion capabilities, which have no block to hang off.
		// Admin-only: the registry above owns the frontend read, so the
		// settings surface is never a frontend dependency.
		if ( \is_admin() ) {
			require_once SGS_BLOCKS_PATH . 'includes/class-sgs-motion-settings.php';
			Sgs_Motion_Settings::register();
		}

		// Shared helpers of the fx render filters below: token matching for the `data-sgs-fx` list grammar and the
		// root-tag locator that skips a leading scoped <style>. The motion renderer writes the `data-sgs-fx*` attributes;
		// the filters below expand them at render_block p11, before the registry's p99 sniff.
		require_once SGS_BLOCKS_PATH . 'includes/fx-token-match.php';
		require_once SGS_BLOCKS_PATH . 'includes/fx-root-offset.php';

		// Motion-path route expansion (Spec 38 §11.2). Runs at
		// render_block p11 — after the motion renderer has put
		// `data-sgs-fx-path` on the block, and before the registry's p99
		// sniff. Turns the client's chosen route preset into the hidden <svg>
		// + `-motion-path-target` selector `fx-motion-path.js` already expects,
		// so the runtime needs no change at all.
		require_once SGS_BLOCKS_PATH . 'includes/fx-path-routes.php';

		// Shape-pair expansion for MorphSVG (Spec 38 s11.2). Same
		// slot as fx-path-routes.php above (a sibling expansion, never
		// the same block instance) - after the motion renderer has put
		// data-sgs-fx-shape on the block, before the registry's p99
		// sniff. Turns the client's chosen shape-pair preset into the
		// visible FROM svg + hidden TO svg + morph-target selector
		// fx-morph.js already expects, so that runtime needs no change.
		require_once SGS_BLOCKS_PATH . 'includes/fx-shape-routes.php';

		// Cursor-reactive field (Spec 38 s3.3, FR-38-25). Third sibling in the
		// same p11 slot. Unlike the two above it expands nothing into the DOM:
		// it marks the emitter with its field type so the stylesheet can paint,
		// and emits a uid-scoped <style> for the per-instance colour/radius
		// (Spec 32 forbids the inline declarations those would otherwise be).
		require_once SGS_BLOCKS_PATH . 'includes/fx-cursor-field.php';
		require_once SGS_BLOCKS_PATH . 'includes/fx-magnet.php';
		require_once SGS_BLOCKS_PATH . 'includes/fx-wave-gradient.php';

		// Generative background (Tier W, Spec 38 — static build only).
		// Same p11 slot as the sibling above: resolves the four
		// colour slots + ground preset into custom properties both the CSS
		// fallback and the JS-built OKLCH image read.
		require_once SGS_BLOCKS_PATH . 'includes/fx-generative-background.php';

		// Surface treatment (Tier W / WebGL, Spec 38 s1.2b). Same p11
		// slot as the three siblings above: marks the emitter with its
		// treatment id and, for duotone, a uid-scoped <style> setting
		// --sgs-fx-shadow/--sgs-fx-highlight (Spec 32 forbids the inline
		// declarations those would otherwise be). Rides the standard
		// SGS_Motion_Registry enqueue path via the shared data-sgs-fx
		// attribute — no bespoke sniff needed.
		require_once SGS_BLOCKS_PATH . 'includes/fx-surface-treatment.php';

		// Particle trail per-instance colour (FR-38-32). Same p11 slot:
		// resolves the stored palette slug and emits a uid-scoped <style>
		// setting --sgs-fx-particle-colour, which particles.js prefers over the
		// inherited `color`. Opt-in — with no colour set this filter returns
		// early and the trail keeps its original inherited-text-colour default.
		require_once SGS_BLOCKS_PATH . 'includes/fx-particles.php';

		// Grid-dot field per-instance colour (FR-38-33). Same p11 slot and the
		// same shape as the trail above: the stylesheet default is `primary`
		// (an accent default fails contrast on light grounds), and this filter is
		// the per-instance override. Opt-in: with no colour set it returns early
		// and the stylesheet's default stands.
		require_once SGS_BLOCKS_PATH . 'includes/fx-grid-dots.php';

		// Flip on WooCommerce Product Collection re-filtering (Spec 38
		// FR-38-12). A `render_block_woocommerce/product-collection`
		// filter, not the shared `render_block` p10 slot above: SGS does not
		// own that block's block.json, so the opt-in is a site-level setting
		// rather than a per-block attribute, and there is nothing here for
		// the p10/p11 dynamic-block attribute-injection siblings to share.
		require_once SGS_BLOCKS_PATH . 'includes/fx-flip-woocommerce.php';

		// Product Collection "same term" extension — `woocommerce/product-collection`
		// only. Adds the `sgsSameTermAs` attribute (registered server-side) and, on a
		// single-product template, filters the block's frontend query to other
		// products sharing the current product's terms in that taxonomy.
		require_once SGS_BLOCKS_PATH . 'includes/product-collection-same-term.php';

		// Related Products collection with neither "Categories" nor "Tags" ticked:
		// lists every other product instead of nothing.
		require_once SGS_BLOCKS_PATH . 'includes/product-collection-related-all.php';

		// Attribute filter chips "Gap between chips" -- `woocommerce/product-filter-chips`
		// only. Adds the per-device `sgsChipGap` length as a scoped <style> rule.
		require_once SGS_BLOCKS_PATH . 'includes/product-filter-chips-gap.php';
		require_once SGS_BLOCKS_PATH . 'includes/product-filter-look.php';

		// Price choices on the price filter's chips (`sgsChipPriceChoices`).
		require_once SGS_BLOCKS_PATH . 'includes/product-filter-price-choices.php';

		// Links that clear filters from the "nothing matches" message (`#clear-filters`, `#clear-price`).
		require_once SGS_BLOCKS_PATH . 'includes/product-filter-clear-links.php';
		// The filters' choices and the sort menu while the chosen filters leave the shop listing empty.
		require_once SGS_BLOCKS_PATH . 'includes/product-filter-no-results.php';
		// The brand strip's cache of which brands the shop lists a product for, cleared when a product changes.
		require_once SGS_BLOCKS_PATH . 'includes/brand-strip-visible-cache.php';

		// Cart and Checkout look settings (FR-30-18) -- `woocommerce/cart` and `woocommerce/checkout` only.
		// One writer for the front end (render_block) and the editor canvas (POST sgs/v1/commerce-look/css).
		require_once SGS_BLOCKS_PATH . 'includes/woocommerce/commerce-look/writer.php';
		require_once SGS_BLOCKS_PATH . 'includes/woocommerce/commerce-look/rest.php';
		// The shop settings on WooCommerce's shop blocks (settings.json): scoped CSS from the owner blocks, and the read the theme uses.
		require_once SGS_BLOCKS_PATH . 'includes/woocommerce/shop-settings/shop-settings.php';
		// Checkout wording (client-side gettext filter) and the optional mobile field under Contact.
		require_once SGS_BLOCKS_PATH . 'includes/woocommerce/checkout-strings.php';
		require_once SGS_BLOCKS_PATH . 'includes/woocommerce/stripe-appearance.php';
		require_once SGS_BLOCKS_PATH . 'includes/woocommerce/checkout-mobile-field.php';
		require_once SGS_BLOCKS_PATH . 'includes/woocommerce/checkout-payment-loading.php';
		// Late start for the payment plugin's wallet-button scripts on a product page (buy box `expressLoad`).
		require_once SGS_BLOCKS_PATH . 'includes/woocommerce/express-defer.php';
		// A product page defers jQuery when nothing on it can tell the difference.
		require_once SGS_BLOCKS_PATH . 'includes/woocommerce/jquery-defer.php';
		// Stripe.js on the basket waits for the shopper's first interaction (site switch, off by default).
		require_once SGS_BLOCKS_PATH . 'includes/woocommerce/basket-stripe-hold.php';
		require_once SGS_BLOCKS_PATH . 'includes/woocommerce/checkout-delivery-cards.php';
		// The price filter's list of tax classes, read as strings on WooCommerce below 11.3.0.
		require_once SGS_BLOCKS_PATH . 'includes/woocommerce/price-filter-tax-classes.php';

		// Product Collection "Minimum card width" -- `woocommerce/product-collection`
		// only. Adds the per-device `sgsCardMinWidth` length as an auto-fill grid rule.
		require_once SGS_BLOCKS_PATH . 'includes/product-collection-card-min.php';
		// Core Post Content only. Adds the `sgsListFontSize`, `sgsListTextColour` and `sgsListGap` list settings.
		require_once SGS_BLOCKS_PATH . 'includes/post-content-lists.php';
		// Core Post Time to Read only. Adds the `sgsShortFormat` setting (short reading-time wording).
		require_once SGS_BLOCKS_PATH . 'includes/post-time-to-read-short.php';

		// Product Collection empty-detection registry -- records whether a
		// `woocommerce/product-collection` block's frontend query returned any
		// products, keyed by its `queryId`. Feeds conditional-visibility.php's
		// condition 9 (hide a block when the collection it names is empty).
		require_once SGS_BLOCKS_PATH . 'includes/product-collection-empty-detection.php';

		// Block variations — generated by /sgs-clone essence-match detector (P2.iii).
		// Loads every sgs-*-variations.php file in includes/variations/.
		require_once SGS_BLOCKS_PATH . 'includes/variations/class-sgs-block-variations.php';
		Sgs_Block_Variations::load();

		// Product Block Bindings source (sgs-product/field) — backs the
		// sgs/product-card Bound mode with WooCommerce or sgs_product CPT data.
		require_once SGS_BLOCKS_PATH . 'includes/class-product-bindings.php';
		Product_Bindings::register();
		require_once SGS_BLOCKS_PATH . 'includes/class-order-binding.php';
		Order_Binding::register();
		require_once SGS_BLOCKS_PATH . 'includes/class-order-number.php';
		Order_Number::register();
		require_once SGS_BLOCKS_PATH . 'includes/class-order-account-created.php';
		Order_Account_Created::register();
		require_once SGS_BLOCKS_PATH . 'includes/class-customer-binding.php';
		Customer_Binding::register();
		require_once SGS_BLOCKS_PATH . 'includes/class-archive-binding.php';
		Archive_Binding::register();
		require_once SGS_BLOCKS_PATH . 'includes/class-term-binding.php';
		Term_Binding::register();
		require_once SGS_BLOCKS_PATH . 'includes/class-post-binding.php';
		Post_Binding::register();
		Product_Field_Variations::register();

		// Cart proxy (POST /sgs/v1/cart/add-item) — validates (CSRF + IDOR +
		// attribute-match + stock + qty-cap + rate-limit) then adds in-process
		// via WC()->cart. Server-authoritative price + stock (Spec 27 FR-27-G*).
		require_once SGS_BLOCKS_PATH . 'includes/class-cart-proxy.php';
		Cart_Proxy::register();

		// A fresh wp_rest nonce for pages a full-page cache served after the printed one expired (admin-ajax, never REST: no CORS).
		require_once SGS_BLOCKS_PATH . 'includes/class-rest-nonce-refresh.php';
		Rest_Nonce_Refresh::register();

		// Product Search REST (GET /sgs/v1/product-search) — guest typeahead
		// with zero data leakage. Security chain: global circuit breaker →
		// per-IP rate-limit → input guards → visibility tax_query (fail-closed)
		// → result-level re-gate → fixed {id,title,permalink,thumbnail} shape.
		// FR-30-5 build contract.
		require_once SGS_BLOCKS_PATH . 'includes/class-product-search-rest.php';
		Product_Search_REST::register();

		// LiteSpeed compatibility — keep personalised/rate-limited REST routes
		// out of the server-side page cache. LiteSpeed serves
		// BOTH /wc/store/v1/cart (stale empty cart -> sgs/cart badge
		// pinned at 0) and /sgs/v1/product-search (request 2 onward a cache HIT,
		// which bypasses the per-IP rate limit and the fail-closed visibility
		// filter above — a security control a cache can switch off is not a
		// control). Registered AFTER the REST controllers so the routes it
		// protects are the ones just declared. No-ops on non-LiteSpeed hosts.
		require_once SGS_BLOCKS_PATH . 'includes/class-litespeed-compat.php';
		LiteSpeed_Compat::register();

		// Smart Bulk Pricing P3 (Spec 27 Part 2 FR-28-3/4/6/10/11) — PREVIEW: cascade
		// site→category→product, WC settings tab, term/product fields, and POST
		// /sgs/v1/pack-pricing/preview. The fields/settings files self-register
		// their hooks on require; the REST controller registers explicitly.
		require_once SGS_BLOCKS_PATH . 'includes/class-pack-pricing-preview.php';
		Pack_Pricing_Preview::register();
		// Smart Bulk Pricing P4 (Spec 27 Part 2 FR-28-5/10/11/13/14) — the WC-WRITE path.
		// Registers POST /sgs/v1/pack-pricing/{apply,revert,release-lock}. The
		// ONLY write trigger is the explicit two-step "Apply prices to your live
		// shop" button — never an auto save_post hook.
		require_once SGS_BLOCKS_PATH . 'includes/class-pack-pricing-apply.php';
		Pack_Pricing_Apply::register();
		require_once SGS_BLOCKS_PATH . 'includes/pack-pricing-settings.php';
		require_once SGS_BLOCKS_PATH . 'includes/pack-pricing-category-fields.php';
		require_once SGS_BLOCKS_PATH . 'includes/pack-pricing-product-fields.php';

		// Add-on price list (Spec 43 FR-43-17 to FR-43-20) — one site-wide list
		// of add-on groups (an optician's lens type/thickness/finish, a print
		// shop's finishes, a bakery's add-ons), the SGS > Add-on prices
		// settings page, and the cart/order integration that reads it as the
		// only price authority. See that folder's load.php for the full wiring.
		require_once SGS_BLOCKS_PATH . 'includes/addon-price-list/load.php';
		// Choice-flow answers and fields carried to the cart line, with a
		// session-stamped upload for file fields (Spec 43 FR-43-21).
		require_once SGS_BLOCKS_PATH . 'includes/flow-fields/load.php';
		// Buy box "Pick a set" mode: pick groups, the pick rules and the cart row they produce.
		require_once SGS_BLOCKS_PATH . 'includes/configurator-picks/load.php';
		// A product-page Apple Pay or Google Pay payment (Payment Plugins for Stripe) charges only the product shown,
		// never the shopper's basket (Spec 27 FR-27-EXPRESS). Hooks nothing unless that plugin runs.
		require_once SGS_BLOCKS_PATH . 'includes/class-express-basket-isolation.php';
		Express_Basket_Isolation::register();
		// ONE server-built summary per cart line, replacing the two row
		// families above on every customer-facing surface — the bag drawer,
		// the cart page, the checkout and the order email all read the same
		// strings. Must load AFTER both producers: its handler sits at
		// priority 30 and removes their rows.
		require_once SGS_BLOCKS_PATH . 'includes/cart-line-summary/load.php';
		// UK checkout: no County field (block checkout blocks an empty optional one).
		require_once SGS_BLOCKS_PATH . 'includes/woocommerce-checkout-address.php';
		// Free delivery applies: no paid delivery option beside it.
		require_once SGS_BLOCKS_PATH . 'includes/woocommerce-shipping-rates.php';
		// Delivery option descriptions (flat rate, free shipping, local pickup).
		require_once SGS_BLOCKS_PATH . 'includes/class-shipping-method-description.php';
		\SGS\Blocks\Shipping_Method_Description::register();
	}

	/**
	 * Auto-discover and register all blocks from the build directory.
	 *
	 * Each subdirectory of build/blocks/ that contains a block.json
	 * is automatically registered. No manual registration needed —
	 * just create the block folder, build, and it appears.
	 *
	 * The build also writes every block.json into build/blocks-manifest.php
	 * (gate: scripts/check-blocks-manifest.php), which core and the loop below
	 * read instead of decoding each file on every request. Without the file, or
	 * for a block it does not hold, block.json is read as usual.
	 */
	public function register_blocks(): void {
		$blocks_dir = SGS_BLOCKS_PATH . 'build/blocks';

		if ( ! is_dir( $blocks_dir ) ) {
			return;
		}

		// Registers sgs/card-grid with skip_inner_blocks before the blocks below register.
		require_once SGS_BLOCKS_PATH . 'includes/class-card-grid-template.php';
		// The products-mode grid's pagination and empty-state message (its render and its editor route share them).
		require_once SGS_BLOCKS_PATH . 'includes/class-card-grid-results.php';

		$block_dirs = array_filter(
			scandir( $blocks_dir ),
			fn( string $item ): bool => is_dir( $blocks_dir . '/' . $item )
				&& ! \in_array( $item, [ '.', '..' ], true )
		);

		$manifest_file = SGS_BLOCKS_PATH . 'build/blocks-manifest.php';
		$manifest      = array();
		if ( function_exists( 'wp_register_block_metadata_collection' ) && is_readable( $manifest_file ) ) {
			wp_register_block_metadata_collection( $blocks_dir, $manifest_file );
			$manifest = (array) require $manifest_file;
		}

		foreach ( $block_dirs as $block ) {
			$block_json = $blocks_dir . '/' . $block . '/block.json';

			if ( file_exists( $block_json ) ) {
				register_block_type( $block_json );

				// Wire WP 7.0 script-module translations for blocks that use viewScriptModule.
				// Infrastructure only — no translation .json files required until the first
				// non-English client onboards.
				// Module ID convention: @sgs/<block-slug>/view (WP auto-registers this from
				// viewScriptModule in block.json via WP_Script_Modules::register()).
				$block_json_data = $manifest[ $block ] ?? json_decode( file_get_contents( $block_json ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions
				if ( ! empty( $block_json_data['viewScriptModule'] ) && function_exists( 'wp_set_script_module_translations' ) ) {
					$module_id = '@sgs/' . $block . '/view';
					wp_set_script_module_translations( $module_id, 'sgs-blocks', SGS_BLOCKS_PATH . 'languages' );
				}
			}
		}
	}

	/**
	 * Enqueue block extensions for the editor.
	 *
	 * Loads the compiled extensions bundle (device visibility, animation)
	 * in the block editor so that the inspector controls appear for all blocks.
	 * The asset file is auto-generated by @wordpress/scripts and contains
	 * the correct WordPress script dependencies.
	 */
	public function enqueue_editor_extensions(): void {
		// Expose icon-asset URLs to the shared IconPicker component. Attached to
		// the always-present 'wp-blocks' editor handle so every block script can
		// read window.sgsBlocksData regardless of bundle load order. The JSON
		// assets are fetched on demand by the picker modal (editor only).
		$icons_dir = SGS_BLOCKS_PATH . 'assets/icons/';
		$icons_url = SGS_BLOCKS_URL . 'assets/icons/';
		$icon_ver  = static function ( string $file ) use ( $icons_dir ): string {
			$path = $icons_dir . $file;
			return file_exists( $path ) ? (string) filemtime( $path ) : '0';
		};
		wp_add_inline_script(
			'wp-blocks',
			'window.sgsBlocksData = window.sgsBlocksData || {};' .
			'window.sgsBlocksData.iconAssets = ' . wp_json_encode(
				array(
					'lucide'     => $icons_url . 'lucide-icons.json?ver=' . $icon_ver( 'lucide-icons.json' ),
					'lucideTags' => $icons_url . 'lucide-tags.json?ver=' . $icon_ver( 'lucide-tags.json' ),
					'emoji'      => $icons_url . 'emoji.json?ver=' . $icon_ver( 'emoji.json' ),
					'wpIcons'    => $icons_url . 'wp-icons.json?ver=' . $icon_ver( 'wp-icons.json' ),
					'sgsIcons'   => $icons_url . 'sgs-icons.json?ver=' . $icon_ver( 'sgs-icons.json' ),
				)
			) . ';',
			'before'
		);

		// Tell the editor which menu drawer is Active site-wide, so the
		// sgs/nav-bar-menu FR-36-9a "the burger opens nothing" warning does not fire
		// falsely. The drawer lives in its own CPT, so an ordinary page holds no
		// sgs/nav-drawer block — which is the CORRECT state, not a fault — and that
		// warning would otherwise tell every operator their burger is broken.
		// null when no Active drawer resolves, so the genuine warning still fires.
		if ( class_exists( __NAMESPACE__ . '\\Sgs_Drawer_Render' ) ) {
			wp_add_inline_script(
				'wp-blocks',
				'window.sgsBlocksData = window.sgsBlocksData || {};' .
				'window.sgsBlocksData.activeDrawer = ' . wp_json_encode( Sgs_Drawer_Render::editor_data() ) . ';',
				'before'
			);
		}

		$asset_file = SGS_BLOCKS_PATH . 'build/extensions/index.asset.php';

		if ( ! file_exists( $asset_file ) ) {
			return;
		}

		$asset = require $asset_file;

		wp_enqueue_script(
			'sgs-block-extensions',
			SGS_BLOCKS_URL . 'build/extensions/index.js',
			$asset['dependencies'],
			$asset['version'],
			true
		);
	}

	/**
	 * Enqueue the extensions CSS into the EDITOR CANVAS IFRAME.
	 *
	 * Separate from `enqueue_editor_extensions()`: styles must not ride
	 * `enqueue_block_editor_assets`, which targets the outer admin document.
	 * Since WP 6.3 the canvas is an iframe, so core would copy the style in via
	 * a compatibility shim and warn on every editor load:
	 *
	 *   "sgs-extensions-editor-css was added to the iframe incorrectly. Please
	 *    use block.json or enqueue_block_assets to add styles to the iframe."
	 *
	 * `enqueue_block_assets` is the iframe-aware hook that message names. It
	 * fires on the FRONT END as well, hence the `is_admin()` guard: the front
	 * end already loads this exact file under the `sgs-extensions` handle via
	 * `enqueue_frontend_assets()`, and without the guard `extensions.css` would
	 * be served twice under two handles.
	 *
	 * `device-visibility.php` attaches its generated media queries to this same
	 * handle at priority 20 and is guarded on
	 * `wp_style_is( 'sgs-extensions-editor', 'enqueued' )` — so it MUST hook the
	 * same event as this method. If the two are split across hooks that guard
	 * silently evaluates false and the device-visibility CSS disappears from the
	 * editor with no error at all.
	 *
	 * @return void
	 */
	public function enqueue_editor_extension_styles(): void {
		if ( ! is_admin() ) {
			return;
		}

		$css_file = SGS_BLOCKS_PATH . 'assets/css/extensions.css';
		if ( file_exists( $css_file ) ) {
			wp_enqueue_style(
				'sgs-extensions-editor',
				SGS_BLOCKS_URL . 'assets/css/extensions.css',
				[],
				SGS_BLOCKS_VERSION
			);
		}

		// The colour-picker fork's own editor-only stylesheet (webpack-built
		// from src/blocks/extensions/index.js's `editor.scss` imports — see
		// that file's own comment). Deliberate SEPARATE handle from
		// `sgs-extensions-editor` above: that handle is a load-bearing guard
		// target for `device-visibility.php`'s `wp_style_is()` check, so it
		// must keep enqueueing exactly the hand-maintained extensions.css
		// file it always has, not be repurposed to also carry this.
		// The media system's stylesheets (base, overlay, mask, video), in both realms: here for the canvas iframe, and in
		// enqueue_frontend_assets() for the page. A shared layer has no block.json to hang a `style:` entry on.
		foreach ( array( 'base', 'overlay', 'mask', 'video' ) as $sgs_media_sheet ) {
			if ( file_exists( SGS_BLOCKS_PATH . 'assets/css/media-' . $sgs_media_sheet . '.css' ) ) {
				wp_enqueue_style(
					'sgs-media-' . $sgs_media_sheet . '-editor',
					SGS_BLOCKS_URL . 'assets/css/media-' . $sgs_media_sheet . '.css',
					[],
					SGS_BLOCKS_VERSION
				);
			}
		}

		// The highlight and inline-photo look, so the canvas shows them as the page does.
		sgs_inline_formats_enqueue();

		$colour_picker_css = SGS_BLOCKS_PATH . 'build/extensions/index.css';
		if ( file_exists( $colour_picker_css ) ) {
			$asset_file = SGS_BLOCKS_PATH . 'build/extensions/index.asset.php';
			$version    = file_exists( $asset_file ) ? require $asset_file : [ 'version' => SGS_BLOCKS_VERSION ];
			wp_enqueue_style(
				'sgs-colour-picker-editor',
				SGS_BLOCKS_URL . 'build/extensions/index.css',
				[],
				$version['version'] ?? SGS_BLOCKS_VERSION
			);
		}
	}

	/**
	 * Register the form's separate stylesheets (Spec 04): `sgs-form-field-style`, the rules every form field needs,
	 * and `sgs-form-tiles-style` and `sgs-form-file-style`, the tile selector and the file upload zone, each after
	 * the field sheet.
	 *
	 * Every form-field-* block.json declares the field sheet (the tiles and file fields their own sheet as well), so
	 * a field outside a form loads only what it draws. `sgs/form` declares the field sheet beside its own
	 * `sgs-form-style`, and the form sheet depends on the field sheet, so on any page or editor canvas the field
	 * rules print before the form's own whichever block enqueues first. Registered like a block.json `file:` style:
	 * the file's `path` for inlining, and the RTL copy as a replacement.
	 *
	 * @return void
	 */
	public function register_form_sheets(): void {
		$sheets = array(
			'sgs-form-field-style' => array( 'field-sheet', array() ),
			'sgs-form-tiles-style' => array( 'tiles-sheet', array( 'sgs-form-field-style' ) ),
			'sgs-form-file-style'  => array( 'file-sheet', array( 'sgs-form-field-style' ) ),
		);
		foreach ( $sheets as $handle => list( $folder, $deps ) ) {
			$relative = 'build/blocks/form/' . $folder . '/style-index.css';
			$path     = SGS_BLOCKS_PATH . $relative;
			if ( ! file_exists( $path ) ) {
				continue;
			}
			wp_register_style( $handle, SGS_BLOCKS_URL . $relative, $deps, SGS_BLOCKS_VERSION );
			$rtl_path = SGS_BLOCKS_PATH . 'build/blocks/form/' . $folder . '/style-index-rtl.css';
			if ( file_exists( $rtl_path ) ) {
				wp_style_add_data( $handle, 'rtl', 'replace' );
				if ( is_rtl() ) {
					$path = $rtl_path;
				}
			}
			wp_style_add_data( $handle, 'path', $path );
		}

		$form = wp_styles()->query( 'sgs-form-style', 'registered' );
		if ( $form instanceof \_WP_Dependency && wp_style_is( 'sgs-form-field-style', 'registered' ) && ! \in_array( 'sgs-form-field-style', $form->deps, true ) ) {
			$form->deps[] = 'sgs-form-field-style';
		}
	}

	/**
	 * Register the `sgs-inline-formats` stylesheet (the highlight and inline-photo look).
	 *
	 * Registered, not enqueued: helpers-inline-formats.php::sgs_inline_formats_enqueue loads it with its palette rules
	 * on a page whose blocks use either format, and in the editor canvas.
	 *
	 * @return void
	 */
	public function register_inline_formats_style(): void {
		wp_register_style(
			'sgs-inline-formats',
			SGS_BLOCKS_URL . 'assets/css/inline-formats.css',
			array(),
			SGS_BLOCKS_VERSION
		);
	}

	/**
	 * Enqueue the global device-toggle CSS into the OUTER admin document.
	 *
	 * Deliberately a THIRD hook, not a reuse of either enqueue method above:
	 *
	 *   - `enqueue_block_assets` (the method above) targets the canvas IFRAME,
	 *     and `device-visibility.php` attaches inline CSS guarded on
	 *     `wp_style_is( 'sgs-extensions-editor', 'enqueued' )`. Adding sidebar CSS
	 *     to that handle would work, but any later split of the hook silently
	 *     drops the device-visibility CSS with no error.
	 *   - `enqueue_block_editor_assets` reaches the outer document but is copied
	 *     into the iframe by core's compatibility shim, re-emitting the "added to
	 *     the iframe incorrectly" warning.
	 *
	 * `admin_enqueue_scripts` reaches the outer admin document — where the block
	 * inspector actually lives
	 * (`.block-editor-block-inspector` is present in the outer document and absent
	 * inside the canvas iframe) — and is never iframe-shimmed.
	 *
	 * @param string $hook_suffix Current admin page. Unused; screen check is finer.
	 * @return void
	 */
	public function enqueue_device_toggle_styles( $hook_suffix ): void {
		unset( $hook_suffix );

		// `is_block_editor()` is a WP_Screen METHOD, not a global function.
		// Guarded the same way as class-product-preflight.php does.
		if ( ! function_exists( 'get_current_screen' ) ) {
			return;
		}
		$screen = get_current_screen();
		if ( ! $screen || ! $screen->is_block_editor() ) {
			return;
		}

		$css_file = SGS_BLOCKS_PATH . 'assets/css/device-toggle.css';
		if ( file_exists( $css_file ) ) {
			wp_enqueue_style(
				'sgs-device-toggle',
				SGS_BLOCKS_URL . 'assets/css/device-toggle.css',
				[],
				SGS_BLOCKS_VERSION
			);
		}

		// Spacing between stacked SGS controls in the inspector (same document, same hook).
		if ( file_exists( SGS_BLOCKS_PATH . 'assets/css/inspector-controls.css' ) ) {
			wp_enqueue_style(
				'sgs-inspector-controls',
				SGS_BLOCKS_URL . 'assets/css/inspector-controls.css',
				array(),
				SGS_BLOCKS_VERSION
			);
		}
	}

	/**
	 * Enqueue frontend CSS and JS for extensions.
	 *
	 * The extension stylesheet, the touch-input script and the bleed-band tap hand-off load on every page; the `.sgs-js`
	 * flag prints in the head (`print_js_flag`).
	 */
	public function enqueue_frontend_assets(): void {
		$css_file = SGS_BLOCKS_PATH . 'assets/css/extensions.css';
		if ( file_exists( $css_file ) ) {
			wp_enqueue_style(
				'sgs-extensions',
				SGS_BLOCKS_URL . 'assets/css/extensions.css',
				[],
				SGS_BLOCKS_VERSION
			);
		}

		// Hover and press looks on touch screens (Spec 38A FR-38A-17): the touch class and the
		// pressed chain every hover rule's touch half keys on (helpers-hover-state.php), and the
		// iOS :active listener. Enqueued alongside the other always-on frontend behaviours because
		// a hover rule can be emitted by any block; it is dependency-free and does nothing until a
		// pointerdown.
		$touch_js = SGS_BLOCKS_PATH . 'assets/js/touch-input.js';
		if ( file_exists( $touch_js ) ) {
			wp_enqueue_script(
				'sgs-touch-input',
				SGS_BLOCKS_URL . 'assets/js/touch-input.js',
				[],
				SGS_BLOCKS_VERSION,
				[
					'in_footer' => true,
					'strategy'  => 'defer',
				]
			);
		}

		// Shadow-bleed bands (a scrolling row's --sgs-shadow-bleed padding, cancelled by a negative margin) hand a click
		// that lands on them to what lies beneath, so a button above or below a row stays tappable while the row keeps
		// its own scrollbar, wheel and swipe. Any block can print such a row, so it loads on every page; idle until a click.
		$bleed_js = SGS_BLOCKS_PATH . 'assets/js/bleed-band-taps.js';
		if ( file_exists( $bleed_js ) ) {
			wp_enqueue_script(
				'sgs-bleed-band-taps',
				SGS_BLOCKS_URL . 'assets/js/bleed-band-taps.js',
				array(),
				SGS_BLOCKS_VERSION,
				array(
					'in_footer' => true,
					'strategy'  => 'defer',
				)
			);
		}
	}

	/**
	 * Mark <html> with `.sgs-js` from the head, before the body is parsed: the gate the image-sequence and
	 * horizontal-panel stylesheets wait for before they hide their no-JavaScript fallback.
	 *
	 * Printed inline at `wp_head` priority 1 rather than loaded as a deferred file: a class added to <html> after the
	 * page is built makes the browser restyle every element before the first paint (Mama's Shop, 2026-11-20).
	 */
	public function print_js_flag(): void {
		wp_print_inline_script_tag( "document.documentElement.classList.add('sgs-js');", [ 'id' => 'sgs-js-flag' ] );
	}
}
