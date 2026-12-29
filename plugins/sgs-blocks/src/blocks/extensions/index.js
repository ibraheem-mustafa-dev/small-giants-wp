/**
 * SGS Block Extensions
 *
 * Loaded once in the editor via enqueue_block_editor_assets.
 *
 * - Responsive device toggle: ONE global Desktop/Tablet/Mobile control portalled
 *   to the top of the block inspector, plus a persistent cue when the client is
 *   editing a non-desktop tier. Imported FIRST so it is registered before any
 *   panel-rendering extension. It registers a plugin (not a BlockEdit filter),
 *   so its position in this list does not affect panel order.
 * - Block link: the whole-block link panel for sgs/* blocks that opt in (hover-effects/).
 * - Child sizing: fit / fill / fixed width inside a flex row, per device, for
 *   blocks that opt in with supports.sgs.enabledExtensions ["childSizing"].
 * - Text by time of day: hour ranges with their own words, swapped in the
 *   visitor's browser, for blocks that opt in with ["timeText"] (time-text.js).
 * - Custom CSS: per-block scoped CSS textarea in Advanced panel (also
 *   disables WP core's native `customCSS` support so only one CSS control
 *   shows — see custom-css.js).
 * - Block defaults: save current settings as defaults for new instances.
 * - Device visibility + Conditional visibility: responsive-visibility.js
 *   registers the sgsHideOnMobile/Tablet/Desktop attributes + classes/editor
 *   indicator only (no inspector UI); conditional-visibility.js renders the
 *   single collapsible "Visibility conditions" PanelBody (device toggles on
 *   top, conditional rules below) in the default InspectorControls group.
 *   conditional-visibility.js is imported LAST so its panel is the last
 *   default-group panel registered, landing it directly above WordPress
 *   core's structurally-last "Advanced" panel — see that file's header for
 *   the proof.
 * - CPT default panel: adds a Document sidebar "Default" toggle on the
 *   sgs_modal post-type screen only (renders null everywhere else) — see
 *   cpt-default-panel.js. sgs_header/sgs_footer were removed 2026-09-17,
 *   same day as added, once confirmed duplicate of Sgs_Active_Layout's
 *   existing "Active" admin mechanism for those two CPTs.
 * - Mega section page panel: adds a Document sidebar "Section page" picker
 *   on the sgs_mega_menu screen only — see mega-section-page-panel.js.
 * - Current menu item panel: adds a Document sidebar "Current menu item" picker on pages, posts
 *   and products (post meta sgs_nav_current_item, read by a menu with "Mark the page's own
 *   item" on) — see nav-current-item-panel.js.
 * - Post review panel: adds a Document sidebar "Expert review" panel (reviewer name, role, date) on
 *   posts, read by the blog's structured data — see post-review-panel.js.
 * - Page breadcrumbs panel: adds a Document sidebar "Breadcrumbs" panel (hide the trail or its layers, section,
 *   page name, colour) on every type with the `_sgs_breadcrumbs` meta — see page-breadcrumbs-panel.js.
 * - Product Collection "same term" extension: adds a `sgsSameTermAs`
 *   taxonomy-picker panel to WooCommerce's `woocommerce/product-collection`
 *   block only — see product-collection-same-term.js. The frontend query
 *   change is server-side (includes/product-collection-same-term.php).
 * - Filter chips "Gap between chips": adds a per-device `sgsChipGap` length control
 *   to WooCommerce's `woocommerce/product-filter-chips` block only — see
 *   product-filter-chips-gap.js (frontend rule: includes/product-filter-chips-gap.php).
 * - Filter chips and sort "look": chip font weight, border width, painted colours and a count pill on
 *   `woocommerce/product-filter-chips`, and a border, radius, fill and weight on `woocommerce/catalog-sorting`
 *   — see product-filter-look.js (frontend rule: includes/product-filter-look.php).
 * - Price choices: named price buttons on `woocommerce/product-filter-chips` inside the price filter.
 *   See product-filter-price-choices.js.
 * - Product Collection "Minimum card width": adds a per-device `sgsCardMinWidth` length
 *   control to `woocommerce/product-collection` only — see product-collection-card-min.js
 *   (frontend rule: includes/product-collection-card-min.php).
 */
import './responsive-device-toggle';
import './hover-effects';
import './child-sizing';
import './float-position';
import './time-text';
import './custom-css';
import './focus-rests';
import './sgs-block-icon';
import './block-defaults';
import './form-cpt-editor';
import './responsive-visibility';
import './cpt-default-panel';
import './mega-section-page-panel';
import './nav-current-item-panel';
import './post-review-panel';
import './page-breadcrumbs-panel';
import './product-collection-same-term';
import './product-filter-chips-gap';
import './product-filter-look';
import './product-filter-price-choices';
import './commerce-look';
// The shop's Customizer settings as attributes of the shop template's blocks (shop plan Task 2).
import './shop-settings';
// Per-field Optional tag switch for the form field blocks; the canvas preview rule is imported here for the same reason as child-sizing.scss.
import './form-optional-tag';
import './form-optional-tag.scss';
// Per-field label colour and typography for the form field blocks.
import './product-collection-card-min';
import './product-collection-stagger';
import './post-content-lists';
import './post-time-to-read-short';
import './motion';
// Measures the saved page's real first screen and stores its above-the-fold section count (Spec 38A §9).
import './fold-scan';
// The "Highlight" and "Inline photo" rich-text formats, offered by every SGS RichText whose `allowedFormats` lists them (Spec 02 FR-2-4, FR-2-5).
import './inline-formats';

// The two colour-picker fork stylesheets that carry genuinely NEW SGS
// classnames (not core's own `.components-*` names, which `wp-components`
// already ships globally) — a `styled()`/emotion→plain-class conversion
// this fork needed since the project has no @emotion/styled dependency.
// Imported here, not from the component files themselves, because this is
// the ONE entry already loaded once in the editor (see file docblock);
// importing from a component shared across 36 block edit.js files let
// webpack's per-entry CSS extraction attribute the compiled CSS to an
// arbitrary block's FRONTEND style.css bundle instead (caught live by the
// Spec-31 F5 anti-cheat gate on sgs/accordion).
import '../../components/colour-picker/color-picker/editor.scss';
import '../../components/colour-picker/dropdown/editor.scss';
// Child sizing's editor-canvas preview rules (an editor stylesheet imported from a non-entry module is attributed to an arbitrary block's frontend bundle, so it is imported here).
import './child-sizing.scss';
import './float-position.scss';
import './conditional-visibility';
