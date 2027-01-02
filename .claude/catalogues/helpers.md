---
doc_type: generated-catalogue
title: Helper and component/atom catalogue
---

# Helper and component/atom catalogue

**GENERATED** by `plugins/sgs-blocks/scripts/generate-helper-catalogue.py`. Do not hand-edit; edits are overwritten. Refresh: `python plugins/sgs-blocks/scripts/generate-helper-catalogue.py` (`--check` exits 1 if stale).

<!-- HELPER-CATALOGUE:START -->

This section is **GENERATED** by `plugins/sgs-blocks/scripts/generate-helper-catalogue.py`. Do not hand-edit — edits are overwritten. It covers the other half of "what already exists" that the tooling catalogue (`.claude/catalogues/tooling.md`) doesn't: PHP helper FUNCTIONS (not scripts) and JS editor components/atoms. It makes existing helpers discoverable — read this before writing a new helper or component that might already exist.

### PHP helper functions — `includes/helpers-*.php`

Every top-level `function sgs_xxx(...)` across every `helpers-*.php` file, grouped by file, with the one-line purpose from its own docblock (or the adjacent `//` comment when it has no docblock). **UNDOCUMENTED** means neither exists in source — that is a real gap in the code, not a gap in this catalogue; add a docblock rather than inferring a purpose here. **Prints** is what calling the helper can put on the page (tags, ARIA roles, ARIA attributes), read by the identification-facts extractor (`scripts/lib/block_identity_facts.py`) from the helper and every repo function it calls.

#### `includes/helpers-border-style.php` — 19 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_border_style_allowed` | `function sgs_border_style_allowed(): array` | Every CSS border-style keyword an SGS border may emit. | no markup |
| `sgs_border_sides` | `function sgs_border_sides(): array` | The four sides of a border box, in the order CSS shorthands list them. | no markup |
| `sgs_border_value_tiers` | `function sgs_border_value_tiers( $raw ): array` | Read a style, colour or hover colour setting in the target shape into one value per device. | no markup |
| `sgs_border_style_keyword` | `function sgs_border_style_keyword( $raw ): string` | Resolve a stored border-style value to the keyword a width paints with. | no markup |
| `sgs_border_style_none_tiers` | `function sgs_border_style_none_tiers( array $style_tiers ): array` | Per device: whether the border style is `none` on every side. | no markup |
| `sgs_border_style_is_none` | `function sgs_border_style_is_none( $raw ): bool` | Whether a stored style is the explicit `none`: every side is `none` on every device. | no markup |
| `sgs_border_tier_selector` | `function sgs_border_tier_selector( string $selector ): string` | Raise a selector's specificity by one class, so a rule for a smaller device beats the caller's own rule for the same state whichever of the… | no markup |
| `sgs_border_width_boxes` | `function sgs_border_width_boxes( $raw ): array` | A width setting as one `{top,right,bottom,left}` box per device; a device stored as one length has it on every side. | no markup |
| `sgs_border_width_box_for_tier` | `function sgs_border_width_box_for_tier( array $boxes, string $tier ): ?array` | One device's width box, with every side that device leaves out taken from the nearest wider device. | no markup |
| `sgs_border_width_decl` | `function sgs_border_width_decl( $width_box ): string` | The `border-width` declaration for a 4-side width box, or '' when no side has a width. | no markup |
| `sgs_border_style_decls` | `function sgs_border_style_decls( $value, bool $fill ): array` | The style declarations for one tier's value: a string is the `border-style` shorthand, a box is one longhand per side. | no markup |
| `sgs_border_colour_decls` | `function sgs_border_colour_decls( $value ): array` | The border-colour declarations for one tier's value: a string is the `border-color` shorthand, a box is one longhand per side. | no markup |
| `sgs_border_box_decls` | `function sgs_border_box_decls( $width_box, $style_raw ): array` | Build the border-style + border-width declarations for a 4-side width box and a stored style. | no markup |
| `sgs_border_edge_width` | `function sgs_border_edge_width( $width_raw, $style_raw ): string` | The widest border a block draws, as a CSS length, for an element that rings itself inside its own border. | no markup |
| `sgs_border_gradient_tiers` | `function sgs_border_gradient_tiers( $raw ): array` | Read a gradient setting in the target shape into one resolved gradient per device. | no markup |
| `sgs_border_ring_width` | `function sgs_border_ring_width( $width_box, $fallback )` | The ring width for one device's width box: one length when every side has the same, else one length per side. | no markup |
| `sgs_border_ring_tiers_css` | `function sgs_border_ring_tiers_css( string $selector, array $paints, array $hovers, array $widths, array…` | The gradient ring of one selector across the three devices: the desktop ring as sgs_border_gradient_css() prints it, then, for each smaller… | no markup |
| `sgs_border_attrs_without_box` | `function sgs_border_attrs_without_box( array $attributes, string $prefix ): array` | The attributes without one prefix's border width, style and corner radius. | no markup |
| `sgs_border_element_decls` | `function sgs_border_element_decls( array $attributes, string $prefix, string $selector, array $options =…` | Every border declaration one element needs: width, style, colour (flat or gradient, resting and hover) and corner radius at three tiers. | no markup |

#### `includes/helpers-border-values.php` — 6 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_border_side_values` | `function sgs_border_side_values( $raw, callable $clean, string $unset ): array` | A border colour or style setting as the shorthand value each device sets. | no markup |
| `sgs_border_colour_values` | `function sgs_border_colour_values( $raw, string $unset = 'currentColor' ): array` | A border colour setting as the `border-color` value each device sets (sgs_border_side_values()). | no markup |
| `sgs_border_style_values` | `function sgs_border_style_values( $raw ): array` | A border style setting as the `border-style` value each device sets (sgs_border_side_values()); a side with no style is solid. | no markup |
| `sgs_border_colour_first` | `function sgs_border_colour_first( $raw, string $side = '' ): array` | A border colour setting as one colour per device, for paint that takes a single colour (an SVG stroke, a `color-mix()`). | no markup |
| `sgs_border_radius_values` | `function sgs_border_radius_values( $raw, string $unset = '0' ): array` | A corner radius setting as the `border-radius` value each device sets. | no markup |
| `sgs_tier_property_decls` | `function sgs_tier_property_decls( array $properties ): array` | Values per device as the declaration lists sgs_emit_tier_decls() prints. | no markup |

#### `includes/helpers-box.php` — 13 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_css_length_sanitise` | `function sgs_css_length_sanitise( $value ): string` | Strip a CSS length value down to the safe grammar (digits, letters for the unit, dot, percent) — the shared form of the local… | no markup |
| `sgs_css_keyword_sanitise` | `function sgs_css_keyword_sanitise( $value ): string` | Strip a CSS keyword value down to letters + hyphen only (e.g. 'inline-block', 'uppercase') — the shared form of the local… | no markup |
| `sgs_box_object_shorthand` | `function sgs_box_object_shorthand( array $box ): ?string` | Build a 4-side CSS shorthand ("top right bottom left") from a box object, filling any unset side with '0'. Returns null when every side is… | no markup |
| `sgs_box_object_longhand_list` | `function sgs_box_object_longhand_list( $box, string $family ): array` | Build one longhand declaration per SET side of a padding or margin box object ("padding-top:12px"), in top, right, bottom, left order. An… | no markup |
| `sgs_box_object_longhands` | `function sgs_box_object_longhands( $box, string $family ): ?string` | The set sides of a padding or margin box as one declaration block ("padding-top:12px;padding-left:24px"), or null when no side is set, so a… | no markup |
| `sgs_corner_object_shorthand` | `function sgs_corner_object_shorthand( $box ): ?string` | Build a 4-CORNER CSS shorthand ("top-left top-right bottom-right bottom-left") from a corner-keyed box object, filling any unset corner… | no markup |
| `sgs_corner_object_longhand_list` | `function sgs_corner_object_longhand_list( $box ): array` | Build one border-radius longhand per SET corner of a corner-keyed box object ("border-top-left-radius:20px"), in top-left, top-right… | no markup |
| `sgs_corner_object_longhands` | `function sgs_corner_object_longhands( $box ): ?string` | The set corners of a corner-keyed box as one declaration block ("border-top-left-radius:20px;border-bottom-right-radius:4px"), or null when… | no markup |
| `sgs_corner_object_property_list` | `function sgs_corner_object_property_list( $box, string $prefix ): array` | Build one custom property per SET corner of a corner-keyed box object ("--sgs-x-radius-top-left:20px"), in top-left, top-right… | no markup |
| `sgs_box_object_property_list` | `function sgs_box_object_property_list( $box, string $prefix ): array` | Build one custom property per SET side of a side-keyed box object ("--sgs-x-pad-top:20px"), in top, right, bottom, left order. The… | no markup |
| `sgs_border_radius_tiers` | `function sgs_border_radius_tiers( array $attributes ): array` | Resolve a block's `borderRadius` attribute into desktop/tablet/mobile corner objects, shape-agnostic (Phase 2 tier-object migration… | no markup |
| `sgs_border_radius_tier_corners` | `function sgs_border_radius_tier_corners( $value ): array` | One smaller device's radius as a corner object: a corner object stays, a plain length (a tier stored as one length) is every corner… | no markup |
| `sgs_label_box_css_rule` | `function sgs_label_box_css_rule( array $box, string $selector ): string` | Build the SCOPED CSS for a label-style box on ONE selector. | no markup |

#### `includes/helpers-brand-glyphs.php` — 9 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_brand_registry` | `function sgs_brand_registry(): array` | Every registry entry, keyed by slug, in the registry's order. Entries with an unsafe slug or colour are dropped, so a bad edit to the JSON… | no markup |
| `sgs_brand_by_slug` | `function sgs_brand_by_slug( string $slug ): ?array` | One registry entry by its slug. | no markup |
| `sgs_brand_slug_colour` | `function sgs_brand_slug_colour( string $value ): string` | The brand colour a bare registry slug names ('whatsapp' is #25D366), for a colour setting whose slug the site palette does not define. A… | no markup |
| `sgs_brand_by_site_info_key` | `function sgs_brand_by_site_info_key( string $key ): ?array` | The registry entry a Site Info key links to. | no markup |
| `sgs_brand_by_lucide_name` | `function sgs_brand_by_lucide_name( string $name ): ?array` | The brand a Lucide icon draws, when that icon is a brand's own mark (Instagram's `instagram`). Contact entries (phone, email, address)… | no markup |
| `sgs_brand_glyph_svg` | `function sgs_brand_glyph_svg( array $brand, string $class_name = '', int $size = 24, bool $branded = false )…` | A registry glyph as inline SVG, decorative (`aria-hidden`): the caller's text or label names the action. | tags circle, ellipse, line, path, polygon, polyline, rect, svg; aria aria-hidden |
| `sgs_brand_paint` | `function sgs_brand_paint( array $brand, bool $fixed_mark = false, string $mode = 'brand' ): array` | The colours a brand paints an icon with. | no markup |
| `sgs_brand_paint_hold` | `function sgs_brand_paint_hold( array $paint ): array` | A brand paint that keeps its ground and glyph on hover (`brandHover: hold`) instead of swapping them. | no markup |
| `sgs_whatsapp_glyph_svg` | `function sgs_whatsapp_glyph_svg( string $class_name, int $size = 24 ): string` | The WhatsApp mark from the registry, filled with `currentColor` so CSS sets its colour. Decorative: the caller's own text names the action. | tags circle, ellipse, line, path, polygon, polyline, rect, svg; aria aria-hidden |

#### `includes/helpers-brand-logo.php` — 6 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_brand_logo_taxonomy` | `function sgs_brand_logo_taxonomy()` | The brand taxonomy's name, filterable so a site can point every brand surface at its own taxonomy in one place. | no markup |
| `sgs_brand_logo_taxonomy_available` | `function sgs_brand_logo_taxonomy_available()` | Whether the brand taxonomy is registered on this site. False when WooCommerce is off, or on a WooCommerce without core Product Brands —… | no markup |
| `sgs_brand_logo_media` | `function sgs_brand_logo_media( $term_id )` | Resolve a brand term's thumbnail into the unified media-slot shape that `sgs/brand-strip`'s `logos[]` items already use. | no markup |
| `sgs_brand_logo_term_for_product` | `function sgs_brand_logo_term_for_product( $product_id )` | A product's first brand term. | no markup |
| `sgs_brand_logo_for_product` | `function sgs_brand_logo_for_product( $product_id )` | Everything a surface needs to print one product's brand: the name, its logo when the brand has one, and the brand archive URL. | no markup |
| `sgs_brand_logo_img_markup` | `function sgs_brand_logo_img_markup( array $logo, string $class_name )` | One brand logo as an `<img>`, with the BRAND NAME as its text alternative. | tags img |

#### `includes/helpers-business-info-map.php` — 3 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_business_info_map_bar_html` | `function sgs_business_info_map_bar_html( array $attributes ): string` | The bar attached under the map (`mapAddressBar`): the address and a Directions link, or '' when the setting is off or there is no address.… | tags a, address, div |
| `sgs_business_info_map_bar_css` | `function sgs_business_info_map_bar_css( array $attributes, string $root_sel ): string` | Scoped CSS for the address bar's own look: where it sits (`mapBarPlacement` 'over' stands it inside the map's height, at the foot, in one… | no markup |
| `sgs_business_info_map_url` | `function sgs_business_info_map_url( string $source, string $address, string $business_name ): string` | The iframe src for the map, or '' when there is nothing to search for. | no markup |

#### `includes/helpers-business-info-open-status.php` — 3 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_business_info_open_status_labels` | `function sgs_business_info_open_status_labels( array $attributes ): array` | The wording the status pill and line use: the block's attributes, falling back to the defaults. | no markup |
| `sgs_business_info_open_status_html` | `function sgs_business_info_open_status_html( array $attributes, bool $editor ): string` | The open-status markup, or '' when Site Info holds no opening hours. | tags div, p, span; aria aria-hidden |
| `sgs_business_info_open_status_css` | `function sgs_business_info_open_status_css( array $attributes, string $root_sel ): string` | Scoped custom properties for the pill and dot colours; an unset colour emits nothing, so the stylesheet defaults apply. | no markup |

#### `includes/helpers-button-add-to-basket.php` — 2 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_button_add_to_basket` | `function sgs_button_add_to_basket( int $product_id, string $after = 'stay', ?array $deps = null ): ?array` | What an add-to-basket button does for a product. | calls wc_price |
| `sgs_button_add_label` | `function sgs_button_add_label( string $label, string $price_text ): string` | Replace `{price}` in an add-to-basket label with the product's price as plain text. | no markup |

#### `includes/helpers-button-focus.php` — 6 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_button_focus_style` | `function sgs_button_focus_style( array $attributes ): string` | The stored focus style, validated: `''`, `'duotone'` or `'signature'`. | no markup |
| `sgs_button_focus_before_owner` | `function sgs_button_focus_before_owner( array $attributes, string $block_name = 'sgs/button' ): string` | The label of the motion effect on the button root that claims the `::before` paint slot, or `''`. | no markup |
| `sgs_button_focus_signature_refused` | `function sgs_button_focus_signature_refused( array $attributes ): bool` | Whether Signature is refused: a gradient border or a `::before`-owning motion effect is on the button. | no markup |
| `sgs_button_focus_class` | `function sgs_button_focus_class( array $attributes ): string` | The focus-system class the button root carries, or `''` (Default, or a refused Signature). | no markup |
| `sgs_button_focus_host_border` | `function sgs_button_focus_host_border( array $widths, string $border_style, string $preset, string…` | The `--sgs-focus-host-border` value of a signature button: its own border width (the widest side when the sides differ), else its preset's… | no markup |
| `sgs_button_focus_group_host_border` | `function sgs_button_focus_group_host_border( array $context ): string` | The `--sgs-focus-host-border` value a preset-less button takes from its sgs/multi-button group default border. | no markup |

#### `includes/helpers-button-icon-circle.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_button_icon_circle_css` | `function sgs_button_icon_circle_css( string $uid, array $attributes, array $scope = array() ): array` | The scoped CSS rules for the circle behind a button's icon. | no markup |

#### `includes/helpers-button-icon-gap-hover.php` — 4 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_button_icon_gap_hover_values` | `function sgs_button_icon_gap_hover_values( $tiers ): array` | The effective hover gap per tier, sanitised; a tier that equals the one above it is dropped. | no markup |
| `sgs_button_icon_gap_hover_css` | `function sgs_button_icon_gap_hover_css( string $selector, $tiers ): string` | The hover gap rules for one button. | no markup |
| `sgs_button_icon_gap_hover_timing` | `function sgs_button_icon_gap_hover_timing( $motion ): array` | The hover movement timing the instance's `sgsMotion` states on its root element, as CSS values. | no markup |
| `sgs_button_icon_gap_hover_transition_css` | `function sgs_button_icon_gap_hover_transition_css( string $selector, $motion ): string` | The rule that makes the root transition `gap` while a hover gap is set: the duration (the instance's hover movement duration, else the… | no markup |

#### `includes/helpers-button-inner-kses.php` — 2 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_button_icon_svg_allowed` | `function sgs_button_icon_svg_allowed(): array` | The wp_kses() allowlist for the button's icon SVG: a narrow set of tags (shapes and a title, never <use>, <defs>, filters, masks, gradients… | aria aria-hidden, aria-label |
| `sgs_button_inner_allowed_html` | `function sgs_button_inner_allowed_html(): array` | The wp_kses() allowlist for the button's inner markup. | aria aria-hidden, aria-label |

#### `includes/helpers-button-note.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_button_note_html` | `function sgs_button_note_html( array $attributes ): string` | The note's markup. | tags span |

#### `includes/helpers-button-preset-names.php` — 11 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_button_presets_open` | `function sgs_button_presets_open(): bool` | Whether the site opted in to preset names beyond the starters (`settings.custom.namedButtonPresets` is `true`). | no markup |
| `sgs_button_preset_slug` | `function sgs_button_preset_slug( string $name ): string` | A preset key as WordPress prints it in a custom property name and as a class modifier. | no markup |
| `sgs_button_snapshot_presets` | `function sgs_button_snapshot_presets(): array` | The snapshot's presets by slug, each a role => value map; the starters' names when the switch is off. | no markup |
| `sgs_button_preset_names` | `function sgs_button_preset_names(): array` | Every preset name a block accepts: the starters, then (switch on) the snapshot's other names, as slugs. | no markup |
| `sgs_button_preset_resolve` | `function sgs_button_preset_resolve( string $name ): string` | A stored style value as the preset slug it names, or '' when no preset has that name. | no markup |
| `sgs_button_preset_has_role` | `function sgs_button_preset_has_role( string $slug, string $role ): bool` | Whether the snapshot's preset (by slug) sets one role to a non-empty string. | no markup |
| `sgs_button_preset_sets` | `function sgs_button_preset_sets( string $slug, string $role ): bool` | Whether the site's `buttonPresets` sets one role of one preset to a non-empty string, whether or not the site opted in to named presets… | no markup |
| `sgs_button_named_preset_css` | `function sgs_button_named_preset_css(): string` | The CSS an opted-in site needs for its presets: a rule per name beyond the starters (the starters' own rules are in… | no markup |
| `sgs_buybox_named_preset_css` | `function sgs_buybox_named_preset_css(): string` | The buy box's add-to-cart rules for each preset name beyond the starters (`.buybox__add-to-cart--{name}`), shaped like the starters' rules… | no markup |
| `sgs_button_named_presets_print` | `function sgs_button_named_presets_print(): void` | Print the opted-in site's preset CSS as one inline stylesheet, on the page and in the editor canvas (`enqueue_block_assets` runs in both).… | no markup |
| `sgs_button_preset_names_editor_data` | `function sgs_button_preset_names_editor_data(): void` | Publish the preset names beyond the starters to the editor as `window.sgsButtonPresetNames` (`src/blocks/button/preset-names.js`). Prints… | no markup |

#### `includes/helpers-button-preset.php` — 2 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_button_preset_kit_rules` | `function sgs_button_preset_kit_rules( string $selector, string $preset, bool $resting, bool $colours ): string` | The rules of one preset for the built-in button kit, without the reduced-motion twin (`sgs_button_preset_css( ..., $kit )` adds it). | no markup |
| `sgs_button_preset_css` | `function sgs_button_preset_css( string $selector, string $preset, bool $resting = true, bool $colours = true…` | The CSS for one preset on one selector. | no markup |

#### `includes/helpers-button-press.php` — 3 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_button_press_token` | `function sgs_button_press_token( string $variant, string $role ): string` | The custom property that carries one press role for a button style, or `''` when no preset sets it. | no markup |
| `sgs_button_press_rule_for` | `function sgs_button_press_rule_for( string $selector, string $variant, string $guard = '', bool…` | The `:active` rule for one button-shaped element, or `''` when no preset sets a press role for its style. | no markup |
| `sgs_button_press_rules_by_variant` | `function sgs_button_press_rules_by_variant( string $scope ): string` | The `:active` rules for every `.sgs-button--{variant}` inside a scope, one per variant whose preset sets a press role. | no markup |

#### `includes/helpers-button-shared-rules.php` — 3 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_button_press_shared` | `function sgs_button_press_shared( string $variant ): array` | The pressed look for a button's style as a marker class and the rule that reads it. | no markup |
| `sgs_button_still_class` | `function sgs_button_still_class(): string` | The marker class of a button that holds still under reduced motion. | no markup |
| `sgs_button_still_rule` | `function sgs_button_still_rule(): string` | Under `prefers-reduced-motion: reduce` a marked button takes no transition, transform or translate, whatever hover, press or motion rule… | no markup |

#### `includes/helpers-button-site-info-label.php` — 3 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_button_site_info_label_sources` | `function sgs_button_site_info_label_sources(): array` | The link sources whose Site Info value can be the button's label. | no markup |
| `sgs_button_site_info_label` | `function sgs_button_site_info_label( string $source ): string` | The plain-text Site Info value for a link source. | no markup |
| `sgs_button_site_info_label_html` | `function sgs_button_site_info_label_html( string $label, string $source ): string` | The label HTML for a Site Info value: an email address is obscured the same way as its mailto: link (antispambot() returns only character… | no markup |

#### `includes/helpers-button-style.php` — 8 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_button_element_line_height` | `function sgs_button_element_line_height( $value ): string` | Sanitise a button line-height: a unitless number or a CSS length. | no markup |
| `sgs_button_element_text_align_css` | `function sgs_button_element_text_align_css( string $selector, $value ): string` | Scoped CSS for the text alignment of a built-in CTA, per breakpoint. | no markup |
| `sgs_button_element_style_css` | `function sgs_button_element_style_css( array $attrs, string $prefix, string $selector, bool $bg_layer =…` | Build a scoped CSS string (base rule + hover/focus rule) for a built-in button-like element, reading a prefixed attribute set. | no markup |
| `sgs_builtin_button_attr` | `function sgs_builtin_button_attr( string $prefix, string $base ): string` | The attribute name for one base of a declared built-in button (the twin of JS `builtinButtonAttrName()`). | no markup |
| `sgs_button_kit_look_bases` | `function sgs_button_kit_look_bases(): array` | The attribute names (after the prefix) the look step of the built-in button kit reads: colour and hover colour, the six gradient colours… | no markup |
| `sgs_button_kit_shared` | `function sgs_button_kit_shared( array $attrs, string $prefix, string $element = '' ): array` | The shared rules of one built-in button's preset: the preset itself, and its pressed look, each as a minted class and the fenced rule that… | no markup |
| `sgs_button_kit_classes` | `function sgs_button_kit_classes( array $attrs, string $prefix, string $element = '' ): string` | The classes a built-in button carries so its shared preset rules apply: ' sgs-btn-kit-<hash>' and, where the preset sets a pressed look, '… | no markup |
| `sgs_button_kit_css` | `function sgs_button_kit_css( array $attrs, string $prefix, string $selector, array $opts = array() ): string` | Scoped CSS for one built-in button (a button a block renders itself in PHP) from its prefixed look set: the preset choice, colours and… | no markup |

#### `includes/helpers-carousel-arrows.php` — 3 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_carousel_arrows_in_header` | `function sgs_carousel_arrows_in_header( array $attributes ): bool` | Whether the arrows sit in the header row. | no markup |
| `sgs_carousel_arrows_header_css` | `function sgs_carousel_arrows_header_css( array $attributes, string $host_sel ): string` | The arrows row's scoped rules (header placement only): its distance above the track and, per device, where it sits along the track. '' for… | no markup |
| `sgs_carousel_arrows_row` | `function sgs_carousel_arrows_row( array $attributes, string $prev_html, string $next_html, string…` | The arrows row, and the two arrows left for beside the track. | tags div |

#### `includes/helpers-carousel-dots.php` — 4 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_carousel_dots_attr` | `function sgs_carousel_dots_attr( string $prefix, string $base ): string` | The attribute name for one base of the declared carousel dots (the twin of JS `carouselDotsAttrName()`). | no markup |
| `sgs_carousel_dots_css` | `function sgs_carousel_dots_css( array $attrs, string $prefix, array $selectors, array $opts = array() )…` | The CSS for one slider's dots from its prefixed look settings. | no markup |
| `sgs_carousel_arrow_icon_transform` | `function sgs_carousel_arrow_icon_transform( $raw ): string` | The arrow icon for an arrow size: half of it, as the 22px icon is half the 44px default arrow. | no markup |
| `sgs_carousel_controls_css` | `function sgs_carousel_controls_css( array $attributes, string $scope, array $parts, array $opts = array() )…` | The look of a slider's arrows, pause button and dots, from the two kits' prefixed settings. | no markup |

#### `includes/helpers-cart-panel-border.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_cart_border_rules` | `function sgs_cart_border_rules( array $border, string $selector, string $focus = ':focus-visible' ): array` | The CSS rules for one element's border, from sgs_border_element_decls(): its declarations at rest and at each device, the assembler's own… | no markup |

#### `includes/helpers-cart-panel-css.php` — 4 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_cart_panel_surface` | `function sgs_cart_panel_surface(): string` | The page's own surface colour, for a panel whose fill is unset or names a palette colour the site does not define: the site's page… | no markup |
| `sgs_cart_canvas_fallback` | `function sgs_cart_canvas_fallback( string $value ): string` | A palette colour reference with the browser's page colour (`Canvas`) as its fallback in place of the shared colour helper's `currentColor`… | no markup |
| `sgs_cart_panel_bg_paint` | `function sgs_cart_panel_bg_paint( string $colour, string $gradient ): string` | The panel's fill declaration: a gradient as set; a raw colour as set; a palette colour with the page surface as its fallback (the shared… | no markup |
| `sgs_cart_panel_css` | `function sgs_cart_panel_css( array $attributes, string $uid, bool $is_drawer ): array` | Scoped CSS for the mini-cart panel's own settings (typography, colours, per-device lengths, padding boxes, shadow, motion), for flyout and… | no markup |

#### `includes/helpers-cart-panel-extras.php` — 5 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_cart_gift_box_html` | `function sgs_cart_gift_box_html( array $args ): string` | The gift box: a tick box, and a name and a note that appear when it is ticked. It starts hidden; the view script shows it while the basket… | tags div, input, label, p, span, textarea; roles alert |
| `sgs_cart_empty_product` | `function sgs_cart_empty_product( $product, ?array $deps = null ): array` | What the empty state's button does with a chosen product: the one-tap add the buy box would make if the shopper changed nothing. | no markup |
| `sgs_cart_empty_state_html` | `function sgs_cart_empty_state_html( array $args ): string` | The drawer's empty state, centred: an optional picture, the heading, an optional body line, an optional button for one product and an… | tags a, button, div, p |
| `sgs_cart_upsell_html` | `function sgs_cart_upsell_html( array $args ): string` | The upsell row: an optional picture, a heading, an optional line of text and an Add button for one product. It starts hidden; the view… | tags a, button, div, p |
| `sgs_cart_upsell_row` | `function sgs_cart_upsell_row( array $attributes, array $markup = array() ): string` | The offer row for the product the settings name, resolved from the shop: the cart drawer's upsell row and the whole of sgs/basket-offer. ''… | tags a, button, div, p; calls ->get_image, wc_price |

#### `includes/helpers-cart-panel-items-css.php` — 4 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_cart_qty_stepper_css` | `function sgs_cart_qty_stepper_css( array $attributes, string $p ): array` | Scoped CSS for the quantity stepper (itemQtyStyle "stepper"): the shared pill look (helpers-qty-stepper.php). | no markup |
| `sgs_cart_view_cart_css` | `function sgs_cart_view_cart_css( array $attributes, string $p ): array` | Scoped CSS for the "View cart" button or link: its text colour at rest and on hover or keyboard focus. Its typography prints through the… | no markup |
| `sgs_cart_footer_band_css` | `function sgs_cart_footer_band_css( array $attributes, string $p ): array` | Scoped CSS for the note under the subtotal (its colour; its typography prints through the panel's shared typography loop) and the… | no markup |
| `sgs_cart_drawer_extras_css` | `function sgs_cart_drawer_extras_css( array $attributes, string $p ): array` | Scoped CSS for the drawer's extra looks that are more than one declaration on one element: the text Remove link's decoration, the empty… | no markup |

#### `includes/helpers-cart-panel.php` — 6 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_cart_trigger_html` | `function sgs_cart_trigger_html( string $mode, string $inner_html, array $args ): string` | Build the cart trigger for the given display mode. | tags a, button, div; aria aria-controls, aria-expanded, aria-label |
| `sgs_cart_panel_body_html` | `function sgs_cart_panel_body_html( array $args ): string` | Build the shared mini-cart panel body. | tags a, div, p, span, style, template; roles status; aria aria-atomic, aria-busy, aria-live |
| `sgs_cart_close_button_html` | `function sgs_cart_close_button_html(): string` | The drawer's close button. It sits in the panel head row (built into `sgs_cart_panel_body_html()` through `$args['close_html']`), so the… | tags button, circle, ellipse, line, path, polygon, polyline, rect, svg; aria aria-label |
| `sgs_cart_panel_wrapper_html` | `function sgs_cart_panel_wrapper_html( string $mode, string $body_html, array $args ): string` | Wrap the panel body in the element the display mode's ARIA pattern requires. | tags dialog, div; aria aria-labelledby |
| `sgs_instalment_minor` | `function sgs_instalment_minor( int $total_minor, int $count ): int` | One instalment of a total: the total in minor units divided by the count, rounded to the nearest minor unit (£139 over 3 is 4633). The JS… | no markup |
| `sgs_instalments_note_fill` | `function sgs_instalments_note_fill( string $note, string $amount_html ): string` | A typed instalments note with its amount in place, for a note the server prints whole (the buy box's): the note through… | no markup |

#### `includes/helpers-close-icon.php` — 4 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_close_icon_size_css` | `function sgs_close_icon_size_css( string $selector, $raw, array $opts = array() ): string` | The scoped rules that size a close cross, per device. | no markup |
| `sgs_close_icon_stroke_css` | `function sgs_close_icon_stroke_css( string $selector, $raw, array $opts = array() ): string` | The scoped rules that set the thickness of a close cross's lines. | no markup |
| `sgs_close_tap_size_css` | `function sgs_close_tap_size_css( string $selector, $raw ): string` | The scoped rule that sets a close button's tap area: its width and height floor. | no markup |
| `sgs_close_tap_floor_css` | `function sgs_close_tap_floor_css( string $selector, $size_raw, string $var ): array` | The rule that zeroes a close button's tap floor wherever the cross's size is set, so the button wraps the cross it sizes. It prints in the… | no markup |

#### `includes/helpers-close-offset.php` — 3 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_close_offset_end_margin` | `function sgs_close_offset_end_margin(): string` | The physical margin property that is the inline end of a close button's header row: `margin-right` on a left-to-right site (the property… | no markup |
| `sgs_close_offset_resolve` | `function sgs_close_offset_resolve( $raw, string $tier ): array` | The offset in force at one device tier. | no markup |
| `sgs_close_offset_css` | `function sgs_close_offset_css( $raw, string $selector ): string` | The scoped CSS that moves one close part: a rule at desktop, and a media rule only at a tier whose offset differs from the tier above.… | no markup |

#### `includes/helpers-colour-parse.php` — 3 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_colour_resolve_hex_alpha` | `function sgs_colour_resolve_hex_alpha( string $value ): array` | Resolve a SOLID colour value to a 6-digit hex plus its own alpha (0.0-1.0). | no markup |
| `sgs_colour_hex_for_contrast` | `function sgs_colour_hex_for_contrast( string $value ): string` | Resolve a colour attribute as the editor stores it — a palette slug OR any CSS colour the client picked — to a 6-digit hex for contrast… | no markup |
| `sgs_split_top_level_commas` | `function sgs_split_top_level_commas( string $value ): array` | Split a comma-separated CSS argument list on TOP-LEVEL commas only — i.e. commas that are not nested inside a function call's parentheses.… | no markup |

#### `includes/helpers-colour-variants.php` — 10 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_fill_decls` | `function sgs_fill_decls( array $attributes, array $map ): array` | Build the FILL (background) DECLARATIONS for a block, per state. | no markup |
| `sgs_fill_states_css` | `function sgs_fill_states_css( string $selector, array $attributes, array $map ): string` | Convenience wrapper for a block that DOES own its own rule for this variant alone. | no markup |
| `sgs_text_decls` | `function sgs_text_decls( array $attributes, array $map ): array` | Build the TEXT DECLARATIONS for a block, per state. | no markup |
| `sgs_text_states_css` | `function sgs_text_states_css( string $selector, array $attributes, array $map ): string` | Convenience wrapper for a block that DOES own its own rule for this text-colour row alone — the sgs_fill_states_css() sibling for text.… | no markup |
| `sgs_border_states_css` | `function sgs_border_states_css( string $selector, array $attributes, array $map ): string` | Emit the BORDER-colour CSS for a block, both states, at one selector. | no markup |
| `sgs_border_states_flat_css` | `function sgs_border_states_flat_css( string $selector, $base, $hover, $current, array $map ): string` | The flat border colours of sgs_border_states_css(): resting, Current and hover, per device. | no markup |
| `sgs_overlay_decls_for` | `function sgs_overlay_decls_for( array $attributes, array $map ): array` | Build the OVERLAY DECLARATIONS for a block, per state. | no markup |
| `sgs_shadow_attr` | `function sgs_shadow_attr( string $base, string $part = 'base' ): string` | Derive ONE of a shadow family's attribute names from its base name. | no markup |
| `sgs_shadow_attr_map` | `function sgs_shadow_attr_map( string $base, bool $with_hover_shape = false, bool $with_hover_colour = false…` | The full attribute-name map for a shadow family, ready for sgs_shadow_decls(). | no markup |
| `sgs_shadow_decls` | `function sgs_shadow_decls( array $attributes, array $map, string $block_name = '' ): array` | Build the SHADOW DECLARATIONS for a block, per state. | no markup |

#### `includes/helpers-colour-wcag.php` — 8 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_wcag_relative_luminance` | `function sgs_wcag_relative_luminance( string $hex ): float` | Compute the WCAG 2.1 relative luminance of an sRGB hex colour. | no markup |
| `sgs_wcag_contrast_ratio` | `function sgs_wcag_contrast_ratio( string $hex_a, string $hex_b ): float` | WCAG 2.1 contrast ratio between two hex colours (1.0 to 21.0). The JS twin is `src/utils/wcag-contrast.js::calculateContrastRatio`. | no markup |
| `sgs_wcag_white_wins_for_luminance` | `function sgs_wcag_white_wins_for_luminance( float $l_bg ): bool` | Whether white beats black for WCAG contrast against a background of the given relative luminance (WCAG 2.1 §1.4.3: ratio =… | no markup |
| `sgs_wcag_text_colour_for_bg` | `function sgs_wcag_text_colour_for_bg( string $hex ): string` | Return `#000` or `#fff` — whichever gives the higher WCAG contrast ratio against the supplied background hex colour. | no markup |
| `sgs_wcag_preferred_text_colour_for_bg` | `function sgs_wcag_preferred_text_colour_for_bg( string $bg_hex, string $preferred_hex ): string` | Return a PREFERRED foreground colour when it meets WCAG AA (>= 4.5:1) against the given background; otherwise degrade to the binary… | no markup |
| `sgs_resolve_palette_hex` | `function sgs_resolve_palette_hex( string $slug, string $fallback = '' ): string` | Resolve a theme.json palette colour to its hex value by slug, reading the MERGED global settings (default → theme → user/wp_global_styles)… | no markup |
| `sgs_colour_background_tone` | `function sgs_colour_background_tone( string $value ): string` | Classify a SOLID background colour value as dark or light. | no markup |
| `sgs_colour_is_dark_background` | `function sgs_colour_is_dark_background( string $value ): bool` | Whether a SOLID background colour value is dark (see sgs_colour_background_tone()). | no markup |

#### `includes/helpers-configurator-pricing.php` — 4 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_configurator_format_minor` | `function sgs_configurator_format_minor( int $minor, int $decimals ): string` | Format a minor-int price as a plain display string (symbol + amount), matching the SSR pattern used across the configurator (wc_price, tags… | calls wc_price |
| `sgs_configurator_mode_price` | `function sgs_configurator_mode_price( array $combo, string $mode, int $decimals, string $suffix ): string` | The current-price display string for a combo under a tax-display mode (TAX-UI). | calls wc_price |
| `sgs_configurator_mode_regular` | `function sgs_configurator_mode_regular( array $combo, string $mode, int $decimals ): string` | The struck-through regular-price display string for a combo under a tax mode. | calls wc_price |
| `sgs_configurator_per_unit_display` | `function sgs_configurator_per_unit_display( array $combo, string $mode, int $decimals, string $template )…` | Per-unit price display string for a combo under a tax mode, e.g. "£1.04 per bar". | calls wc_price |

#### `includes/helpers-connector-line.php` — 2 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_connector_line_style` | `function sgs_connector_line_style( $raw ): string` | Resolve a stored connectorLineStyle to solid, dashed or dotted. | no markup |
| `sgs_connector_line_decls` | `function sgs_connector_line_decls( $line_style, string $axis, string $colour, string $gradient, string…` | Declarations that draw a connector line in the chosen style. | no markup |

#### `includes/helpers-container-fit.php` — 2 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_container_fit_class` | `function sgs_container_fit_class( bool $on_band ): string` | The marker class for a container whose items may shrink. | no markup |
| `sgs_container_fit_rule` | `function sgs_container_fit_rule(): string` | The one rule every marked container shares (the same text for every instance, so the collector prints it once). | no markup |

#### `includes/helpers-container-separators.php` — 3 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_container_separators_active` | `function sgs_container_separators_active( array $attributes, string $layout, string $block_name =…` | Whether this container draws any line: a grid or flex layout with a thickness set. | no markup |
| `sgs_container_separators_root` | `function sgs_container_separators_root( array $attributes, string $layout, bool $grid_on_inner, string…` | The class and data attribute the root carries so the runtime fallback finds the list. | no markup |
| `sgs_container_separators_css` | `function sgs_container_separators_css( array $attributes, string $layout, string $grid_sel, bool $container =…` | The scoped CSS for the container's separators. | no markup |

#### `includes/helpers-container.php` — 9 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_sanitize_grid_template` | `function sgs_sanitize_grid_template( $value )` | Sanitise a CSS grid-template-columns value for safe inline-style emission. | no markup |
| `sgs_serialise_box_sides` | `function sgs_serialise_box_sides( $box ): string` | Serialise a 4-side box-object attr ({top,right,bottom,left}) to a CSS padding shorthand string ("top right bottom left"). Neutral: an empty… | no markup |
| `sgs_serialise_box_corners` | `function sgs_serialise_box_corners( $box ): string` | Serialise a 4-corner box-object attr ({topLeft,topRight,bottomLeft,bottomRight}) to a CSS border-radius shorthand string. CSS border-radius… | no markup |
| `sgs_container_gap_value` | `function sgs_container_gap_value( $gap )` | Resolve a gap attribute value to a safe CSS declaration fragment (the part after "gap:"). | no markup |
| `sgs_container_tier_gap` | `function sgs_container_tier_gap( array $attributes, string $tier ): string` | Resolve the effective gap for one device tier, under EITHER responsive model. | no markup |
| `sgs_container_column_gap` | `function sgs_container_column_gap( string $gap_value ): string` | The column half of a gap value. A CSS `gap` of two values is `<row> <column>`; one value serves both axes. The width of a column in an… | no markup |
| `sgs_intrinsic_columns_track` | `function sgs_intrinsic_columns_track( int $count, string $gap_value, ?string $basis = null ): string` | Build a track list where the operator's column count is a CEILING, not a fixed number — so columns fall away when content genuinely stops… | no markup |
| `sgs_container_tier_min_column_width` | `function sgs_container_tier_min_column_width( array $attributes, string $tier ): ?string` | Resolve the effective intrinsic-columns BASIS (minimum column width) for one device tier, from `sgs/container`'s client-configurable… | no markup |
| `sgs_block_wants_intrinsic_columns` | `function sgs_block_wants_intrinsic_columns( $block ): bool` | Does this block type opt in to content-aware column collapse? | no markup |

#### `includes/helpers-css-safety.php` — 10 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_css_length_value_preset_slugs` | `function sgs_css_length_value_preset_slugs(): array` | Return the currently-registered WP spacing-preset slugs (e.g. ['10','20', '30','40','50','60']), read live from theme.json via… | no markup |
| `sgs_css_quotes_balanced` | `function sgs_css_quotes_balanced( string $value ): bool` | Whether every single or double quote in a value is closed by the same quote. JS twin: `src/utils/css-length.js::cssQuotesBalanced`. | no markup |
| `sgs_css_balanced_end` | `function sgs_css_balanced_end( string $value, int $open ): int` | The index of the parenthesis that closes the one at `$open`, or -1. | no markup |
| `sgs_css_math_has_adjacent_terms` | `function sgs_css_math_has_adjacent_terms( string $value ): bool` | Whether any min(), max() or clamp() call holds two terms with only whitespace between them (`min(10px 20px)`). Quoted text and var() calls… | no markup |
| `sgs_css_length_value` | `function sgs_css_length_value( $value )` | Validate and normalise a CSS length-shaped value for safe inline emission. | no markup |
| `sgs_resolved_css_value` | `function sgs_resolved_css_value( $value ): string` | The one predicate for "this stored value is already a resolved CSS value". | no markup |
| `sgs_font_weight_value` | `function sgs_font_weight_value( $value ): string` | A font weight, safe to print after `font-weight:`. | no markup |
| `sgs_css_single_length_value` | `function sgs_css_single_length_value( $raw, bool $allow_negative = false ): string` | A SINGLE CSS length, safe to place inside `max()` and `blur()`. | no markup |
| `sgs_css_negated_length_value` | `function sgs_css_negated_length_value( $raw ): string` | The opposite of a single CSS length (`calc(-1 * <length>)`), for the negative margin that pairs with a padding of the same length, so the… | no markup |
| `sgs_css_length_value_self_test` | `function sgs_css_length_value_self_test()` | Run every accept/reject/backward-compat case and report an honest count. | tags script |

#### `includes/helpers-css-sizing-keyword.php` — 2 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_css_sizing_keyword` | `function sgs_css_sizing_keyword( $value ): string` | Return a CSS intrinsic sizing keyword in canonical form, or '' when the value is not one. | no markup |
| `sgs_css_length_or_sizing_keyword` | `function sgs_css_length_or_sizing_keyword( $value ): string` | Sanitise a CSS length, letting the intrinsic sizing keywords through intact. | no markup |

#### `includes/helpers-diagram-geometry.php` — 3 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_diagram_fmt` | `function sgs_diagram_fmt( float $value ): string` | Two decimals, trailing zeros dropped (JS twin: fmt()). | no markup |
| `sgs_diagram_clamp` | `function sgs_diagram_clamp( $value, float $min, float $max, float $fallback ): float` | Clamp a number, with a fallback for junk input (JS twin: clamp()). | no markup |
| `sgs_diagram_dimension_paths` | `function sgs_diagram_dimension_paths( array $dim, float $width, float $height ): array` | Build the SVG path data for one dimension. | no markup |

#### `includes/helpers-empty-tab.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_tab_content_is_empty` | `function sgs_tab_content_is_empty( string $html ): bool` | Whether a rendered tab's HTML carries no visible text and no media. | no markup |

#### `includes/helpers-end-shape.php` — 13 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_end_shape_allowed` | `function sgs_end_shape_allowed(): array` | The library shapes an end may take, in menu order. | no markup |
| `sgs_end_shape_normalise` | `function sgs_end_shape_normalise( $shape ): string` | A stored end shape, or '' (Straight) when it is not in the allowed list. | no markup |
| `sgs_end_shape_depth` | `function sgs_end_shape_depth( $depth ): float` | A stored depth clamped to 10 through 150 (percent of the box's height); 45 when unset. | no markup |
| `sgs_end_shape_num` | `function sgs_end_shape_num( float $number ): string` | A number as the tiles print it: four decimals at most, no trailing zeros. | no markup |
| `sgs_end_shape_library_path` | `function sgs_end_shape_library_path( string $shape ): string` | The library path for a shape, or '' when it is not allowed. | no markup |
| `sgs_end_shape_matrix` | `function sgs_end_shape_matrix( string $side, float $depth ): string` | The matrix that rotates a library tile into a depth-wide, 100-tall end tile. | no markup |
| `sgs_end_shape_svg_open` | `function sgs_end_shape_svg_open( float $depth ): string` | The opening of an end tile: depth wide, 100 tall, stretched without keeping its ratio. | tags svg |
| `sgs_end_shape_cut_svg` | `function sgs_end_shape_cut_svg( string $shape, string $side, float $depth ): string` | The cut tile for one end: the tile minus the library's painted part. | tags path, svg |
| `sgs_end_shape_url` | `function sgs_end_shape_url( string $svg ): string` | An SVG as a CSS `url()` value: only `%`, `<`, `>`, `#` and `"` are encoded. | no markup |
| `sgs_end_shape_active_ends` | `function sgs_end_shape_active_ends( array $ends ): array` | The shaped ends of a box, right first, as `side => [ shape, depth ]`. | no markup |
| `sgs_end_shape_mask_decls` | `function sgs_end_shape_mask_decls( array $ends ): string` | Mask declarations that cut the shaped ends out of a box. | tags path, svg |
| `sgs_end_shape_border_box_decls` | `function sgs_end_shape_border_box_decls( array $ends, array $border_decls, string $paint ): string` | The layer's inset, border and border colour for one set of border declarations. | no markup |
| `sgs_end_shape_layer_decls` | `function sgs_end_shape_layer_decls( array $ends, array $border_decls, string $paint ): string` | Declarations for a shaped box's `::after` layer: the box's border on the layer, then the cut mask. The caller adds the fill paint. | tags path, svg |

#### `includes/helpers-flex-wrap.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_flex_wrap_css` | `function sgs_flex_wrap_css( array $attributes, string $root_sel, array $map ): string` | Build the `flex-wrap` rules for the rows a block has a wrap setting for. | no markup |

#### `includes/helpers-form-own-submit.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_form_has_own_submit` | `function sgs_form_has_own_submit( array $blocks ): bool` | Whether any block in a parsed block list, at any depth, is an sgs/button set as a submit button. | no markup |

#### `includes/helpers-form-submit-motion.php` — 2 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_form_submit_shadow_map` | `function sgs_form_submit_shadow_map( string $prefix = 'submit' ): array` | A form button's shadow attribute names for sgs_shadow_decls(). | no markup |
| `sgs_form_submit_motion_css` | `function sgs_form_submit_motion_css( string $selector, array $attributes, string $block_name = '', string…` | The scoped CSS for a form button's shadow and lift (submit, or the Next and Previous buttons). | no markup |

#### `includes/helpers-free-delivery.php` — 4 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_free_delivery_threshold` | `function sgs_free_delivery_threshold( $override ): ?float` | Resolve the free-delivery threshold. | no markup |
| `sgs_delivery_costs_nothing` | `function sgs_delivery_costs_nothing( bool $needs_shipping, array $packages, array $chosen ): bool` | Whether the basket's delivery already costs nothing, whatever the basket total. | no markup |
| `sgs_cart_delivery_costs_nothing` | `function sgs_cart_delivery_costs_nothing(): bool` | The same decision, read from WooCommerce's cart: its needs-shipping flag, its calculated packages and the session's chosen methods. False… | no markup |
| `sgs_free_delivery_progress` | `function sgs_free_delivery_progress( float $subtotal, float $threshold, bool $costs_nothing ): array` | The meter's state for a basket. | no markup |

#### `includes/helpers-gallery-grid-css.php` — 8 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_gallery_wrapper_attributes` | `function sgs_gallery_wrapper_attributes( array $attributes ): array` | The gallery's attributes as SGS_Container_Wrapper should see them. | no markup |
| `sgs_gallery_grid_owned_keys` | `function sgs_gallery_grid_owned_keys(): array` | The attributes that belong to the image grid, never to the wrapper. | no markup |
| `sgs_gallery_grid_layout_css` | `function sgs_gallery_grid_layout_css( string $grid_sel, array $attributes ): string` | Scoped CSS for the grid layout's grid settings, on the image grid. | no markup |
| `sgs_gallery_layout_tiers` | `function sgs_gallery_layout_tiers( array $attributes ): array` | The gallery's layout at each device tier, after the carousel rewrite. | no markup |
| `sgs_gallery_scroll_bleed_declarations` | `function sgs_gallery_scroll_bleed_declarations( bool $on ): string` | The room a swipe row leaves around its tiles so a tilt, a hover lift or a shadow is not clipped by the row's `overflow-x:auto` (which makes… | no markup |
| `sgs_gallery_layout_declarations` | `function sgs_gallery_layout_declarations( string $tier, string $scrollbar = 'hidden' ): array` | The full declarations that make the image grid one layout at one device tier, resetting every property the other layouts set, so a narrower… | no markup |
| `sgs_gallery_layout_css` | `function sgs_gallery_layout_css( string $grid_sel, array $attributes ): string` | The per-device layout override rules, on the image grid and its items. | no markup |
| `sgs_gallery_scroll_css` | `function sgs_gallery_scroll_css( string $grid_sel, array $attributes ): string` | The swipe row's own settings on the image grid: the width of a card (`scrollItemWidth`, printed as `--sgs-scroll-item-width`, which only a… | no markup |

#### `includes/helpers-global-settings.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_global_custom_setting` | `function sgs_global_custom_setting( string $key )` | The value at `settings.custom.<key>`, or null when it is not set. | no markup |

#### `includes/helpers-gradient-tone.php` — 4 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_resolve_palette_gradient` | `function sgs_resolve_palette_gradient( string $slug, string $fallback = '' ): string` | Resolve a theme.json gradient preset to its CSS value by slug, reading the MERGED global settings (default → theme → user), same origin… | no markup |
| `sgs_gradient_resolve_value` | `function sgs_gradient_resolve_value( string $value ): string` | Resolve a gradient attribute value to a literal CSS gradient string. | no markup |
| `sgs_gradient_alpha` | `function sgs_gradient_alpha( string $gradient ): float` | How much of the ground one gradient covers: the mean alpha of its colour stops, 0 to 1 (`transparent` is 0). A segment that is no colour… | no markup |
| `sgs_gradient_tone` | `function sgs_gradient_tone( string $value ): string` | Judge a gradient's tone as the WEIGHTED MEAN luminance of its stops — each stop weighted by the share of the 0-100% line closest to it… | no markup |

#### `includes/helpers-grid-item.php` — 9 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_grid_item_cell_filter` | `function sgs_grid_item_cell_filter( bool $under_inner = false ): string` | The `:not()` chain that turns "any direct child" into "a grid cell". | no markup |
| `sgs_grid_item_cell_selectors` | `function sgs_grid_item_cell_selectors( string $uid ): array` | The two scoped cell selectors of one grid container instance, each at specificity (0,1,0): `.{uid} > :where(cell)` and `.{uid} >… | no markup |
| `sgs_grid_item_settings` | `function sgs_grid_item_settings( array $attributes ): array` | Read the flat (scalar) grid-item attributes. A value of the wrong shape (an array where a string belongs) reads as unset, so a malformed… | no markup |
| `sgs_grid_item_vars` | `function sgs_grid_item_vars( array $s ): array` | The resting `--sgs-gi-*` declarations from the flat settings (ground, shadow, text colour). The background gradient, when valid, is the… | no markup |
| `sgs_grid_item_value_is_set` | `function sgs_grid_item_value_is_set( $value ): bool` | Does a stored border setting hold any value? A string, or a box or tier object with a non-empty string or number anywhere inside it. | no markup |
| `sgs_grid_item_border_is_set` | `function sgs_grid_item_border_is_set( array $attributes ): bool` | Does the grid-item border group hold any value? Every attribute of the group (`gridItemBorderWidth`, `...Style`, `...Colour`… | no markup |
| `sgs_grid_item_needs_scoped_css` | `function sgs_grid_item_needs_scoped_css( array $s, array $attributes = array() ): bool` | Does any grid-item state need a scoped rule (and so a uid)? | no markup |
| `sgs_grid_item_border_css` | `function sgs_grid_item_border_css( array $attributes, string $uid ): string` | The grid-item border and corner radius at both cell depths, assembled by sgs_border_element_decls(). | no markup |
| `sgs_grid_item_state_css` | `function sgs_grid_item_state_css( array $s, string $uid, array $attributes = array(), string $block_name = ''…` | The scoped grid-item state rules at both cell depths: the border (sgs_grid_item_border_css()), background hover, text-colour gradient and… | no markup |

#### `includes/helpers-hover-lift.php` — 6 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_hover_lift_alone` | `function sgs_hover_lift_alone( string $selector ): string` | A selector list narrowed to the parts that no movement effect draws. | no markup |
| `sgs_hover_lift_px` | `function sgs_hover_lift_px( $raw ): int` | The lift distance as a whole number of pixels, clamped to 0..SGS_HOVER_LIFT_MAX_PX. | no markup |
| `sgs_hover_lift_decls` | `function sgs_hover_lift_decls( int $px, bool $reset_transform = false ): string` | The declarations a lift paints on hover and focus. | no markup |
| `sgs_hover_lift_rule` | `function sgs_hover_lift_rule( string $selector, $raw, bool $reset_transform = false ): string` | The complete touch-safe hover and focus rules for a lift, gated on motion being allowed: every part takes the share, and a part with no… | no markup |
| `sgs_hover_lift_distance_px` | `function sgs_hover_lift_distance_px( $raw ): ?int` | A built-in button's lift distance setting (`{prefix}HoverLiftDistance`) as whole pixels. | no markup |
| `sgs_hover_lift_distance_rule` | `function sgs_hover_lift_distance_rule( string $selector, $raw ): string` | The hover and keyboard-focus rules that make a button's lift exactly the setting, whatever lift the site's button token adds. | no markup |

#### `includes/helpers-hover-links.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_hover_link_inherit_css` | `function sgs_hover_link_inherit_css( string $selector ): string` | Make links inside `$selector` inherit its hover colour. | no markup |

#### `includes/helpers-hover-state.php` — 26 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_touch_hover_split_members` | `function sgs_touch_hover_split_members( string $selector ): array` | Split a selector list at its top-level commas (outside brackets, parentheses and quotes). | no markup |
| `sgs_touch_hover_unquoted` | `function sgs_touch_hover_unquoted( string $selector ): string` | A selector with each quoted string emptied, so text in an attribute value is never read as a state. | no markup |
| `sgs_touch_hover_has_hover` | `function sgs_touch_hover_has_hover( string $selector ): bool` | Whether a selector carries `:hover` as a pseudo-class. | no markup |
| `sgs_touch_hover_has_active` | `function sgs_touch_hover_has_active( string $selector ): bool` | Whether a selector carries `:active` as a pseudo-class. | no markup |
| `sgs_touch_hover_normalise` | `function sgs_touch_hover_normalise( string $member ): string` | Whitespace-insensitive form of a selector member. | no markup |
| `sgs_touch_hover_state_compound` | `function sgs_touch_hover_state_compound( string $before ): array` | Where a state sits: the compound it belongs to (climbing out of `:not()`, `:is()` and `:where()`), and whether it is negated. Reads the… | no markup |
| `sgs_touch_hover_member` | `function sgs_touch_hover_member( string $member ): ?array` | The touch half of one member: every `:hover` and `:active` becomes `.sgs-pressed`. | no markup |
| `sgs_touch_hover_root_compound` | `function sgs_touch_hover_root_compound( string $member ): int` | The length of a member's first compound when it is the root (`:root`, `html`), else 0. | no markup |
| `sgs_touch_hover_guarded` | `function sgs_touch_hover_guarded( string $member, string $guard ): string` | A member behind a root guard. A member that starts at the root (`:root :where(a:hover)`, WordPress's global styles) takes the guard on that… | no markup |
| `sgs_touch_hover_unguarded` | `function sgs_touch_hover_unguarded( string $member ): string` | A member without the mouse guard (either form). | no markup |
| `sgs_touch_hover_contract_members` | `function sgs_touch_hover_contract_members( array $members, bool $in_mouse ): array` | The members a rule carries under the contract (see this file's header). | no markup |
| `sgs_touch_hover_log` | `function sgs_touch_hover_log( string $reason ): void` | Say why a stylesheet was left as it came: the safe fallbacks of this file are silent in production, and under WP_DEBUG they name their… | no markup |
| `sgs_touch_hover_parse` | `function sgs_touch_hover_parse( string $css, int &$i, bool &$closed = false ): array` | Parse CSS into nodes: `rule` (prelude, body), `block` (an at-rule holding rules) and `raw` (kept verbatim). | no markup |
| `sgs_touch_hover_mouse_remainder` | `function sgs_touch_hover_mouse_remainder( string $prelude ): ?string` | What an at-rule prelude leaves once its `(hover:hover)` condition is taken out, or null when it is not a mouse-only media query. Mouse-only… | no markup |
| `sgs_touch_hover_ctx` | `function sgs_touch_hover_ctx( string $prelude ): string` | One at-rule as a context segment, whitespace-free and lower-case. Must match transform.js::segment. | no markup |
| `sgs_touch_hover_remainder_ctx` | `function sgs_touch_hover_remainder_ctx( string $remainder ): string` | The context segment a mouse-only media block leaves for the touch half hoisted out of it. | no markup |
| `sgs_touch_hover_body_key` | `function sgs_touch_hover_body_key( string $body ): string` | A rule body, whitespace-insensitive. Must match transform.js::bodyKey. | no markup |
| `sgs_touch_hover_rule_key` | `function sgs_touch_hover_rule_key( string $ctx, string $member, string $body ): string` | The identity of one member of one rule: the at-rules around it, the member and the declarations. A touch half is "already there" only as an… | no markup |
| `sgs_touch_hover_members_in` | `function sgs_touch_hover_members_in( array $nodes, array &$set, string $ctx = '' ): void` | Every rule member in a parsed tree as lookup keys (`sgs_touch_hover_rule_key`). | no markup |
| `sgs_touch_hover_missing_touch` | `function sgs_touch_hover_missing_touch( array $nodes, array &$existing, string $ctx ): string` | The touch halves a mouse media block's hover rules lack as identical rules, to print before the block. | no markup |
| `sgs_touch_hover_emit` | `function sgs_touch_hover_emit( array $nodes, bool $in_mouse, array &$existing, string $ctx ): string` | Serialise parsed nodes, applying the contract to each hover or press rule. | no markup |
| `sgs_touch_hover_css` | `function sgs_touch_hover_css( string $css ): string` | Apply the hover-on-touch contract to finished CSS text (see this file's header). | no markup |
| `sgs_hover_guarded_rule` | `function sgs_hover_guarded_rule( string $hover_selector, string $decls ): string` | Build a hover-only rule under the hover-on-touch contract: the touch half, then the guarded mouse half. | no markup |
| `sgs_focus_rests_active` | `function sgs_focus_rests_active(): bool` | Whether the block rendering now keeps its resting look on keyboard focus (`sgsFocusRests`). | no markup |
| `sgs_hover_state_rules` | `function sgs_hover_state_rules( string $selector, string $decls, string $focus = ':focus-visible', string…` | Emit a hover state as a PAIR: a guarded hover rule plus an unguarded focus rule carrying the identical declarations. | no markup |
| `sgs_hover_media_wrap` | `function sgs_hover_media_wrap( string $rule ): string` | Pass an ALREADY-BUILT rule string through the hover-on-touch contract. | no markup |

#### `includes/helpers-icon-current.php` — 5 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_icon_current_wanted` | `function sgs_icon_current_wanted( array $attributes, string $link_url ): bool` | Whether this icon paints a current-page look on a link of this site. | no markup |
| `sgs_icon_current_path` | `function sgs_icon_current_path( string $link_url ): string` | The path a link names on this site: '' for a link to another site, a tel:, mailto: or fragment-only link. | no markup |
| `sgs_icon_current_account_area` | `function sgs_icon_current_account_area( string $link_url ): bool` | Whether the document being printed is one of WooCommerce's account addresses and the link names the account page, or a page holding the… | no markup |
| `sgs_icon_current_link_attrs` | `function sgs_icon_current_link_attrs( array $attributes, string $link_url ): string` | The attribute the view module reads on the icon's link; on an account address, the mark itself. | aria aria-current |
| `sgs_icon_current_view_module` | `function sgs_icon_current_view_module( bool $needed ): void` | Keep the icon's view module on the page only when an icon on it needs it. WordPress enqueues a block's view module after its render… | no markup |

#### `includes/helpers-icon-shadow.php` — 2 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_icon_saves_hover_shadow` | `function sgs_icon_saves_hover_shadow( $rest, $hover, $hover_colour ): bool` | Whether saved values give a hover shadow of their own: a hover shadow, or a hover colour over a resting shadow. A resting shadow alone is… | no markup |
| `sgs_icon_shadow_vars` | `function sgs_icon_shadow_vars( array $attributes, array $map, string $prefix, bool $pin_hover = false ): array` | The resting and hover shadow as custom properties. | no markup |

#### `includes/helpers-icon-signed-in-dot.php` — 2 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_icon_signed_in_dot_html` | `function sgs_icon_signed_in_dot_html( array $attributes ): string` | The dot element, or '' when the setting is off. | tags span; aria aria-hidden |
| `sgs_icon_signed_in_dot_css` | `function sgs_icon_signed_in_dot_css( array $attributes, string $shape_sel ): string` | Scoped CSS for the dot: fill, size, offsets and shadow (a ring is a shadow with spread only). | no markup |

#### `includes/helpers-icon.php` — 18 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_icon_length_value` | `function sgs_icon_length_value( $raw, int $max_px = 512 ): string` | A size an icon control stored, as one safe CSS length, or ''. | no markup |
| `sgs_icon_link_scheme` | `function sgs_icon_link_scheme( string $url ): string` | A link's scheme, lowercase ('tel', 'mailto', 'https'), or '' for a relative link. | no markup |
| `sgs_icon_resolve_bound_link` | `function sgs_icon_resolve_bound_link( string $source, string $site_value, string $typed ): array` | The link a Site Info bound icon uses, and where it came from. | no markup |
| `sgs_icon_accessible_name` | `function sgs_icon_accessible_name( string $aria_label, string $bound_key, ?array $glyph_brand, string $url )…` | The name a linked icon announces, first match wins: the client's own label; the registry's label for the Site Info key the link is bound to… | no markup |
| `sgs_icon_visible_label` | `function sgs_icon_visible_label( string $label_text, string $aria_label, string $bound_key, ?array…` | The text a visible label shows: the client's own label text, else the icon's accessible name (sgs_icon_accessible_name()), so the words a… | no markup |
| `sgs_icon_label_position` | `function sgs_icon_label_position( $own, string $group ): string` | Where an icon's visible label sits: its own position, except that an icon left on `end` (the default) inside an `sgs/social-icons` row… | no markup |
| `sgs_icon_is_editor_render` | `function sgs_icon_is_editor_render(): bool` | True when the block renders for the editor: an admin screen, or a REST request in the editor's `edit` context by a user who can edit posts… | no markup |
| `sgs_icon_group_context` | `function sgs_icon_group_context( $context ): array` | The group defaults a wrapping `sgs/social-icons` hands its `sgs/icon` children through block context… | no markup |
| `sgs_icon_group_border_decls` | `function sgs_icon_group_border_decls( $width_raw, $style ): array` | The group border a `sgs/social-icons` row gives its icons, as the custom properties icon/style.css reads (`--sgs-si-border-width`… | no markup |
| `sgs_icon_outline_shapes` | `function sgs_icon_outline_shapes(): array` | The custom outline shapes (icon plan D2), keyed by slug, in the registry's order: one SVG path each in a `0 0 100 100` viewBox. Read from… | no markup |
| `sgs_icon_box_shapes` | `function sgs_icon_box_shapes(): array` | The shapes icon/style.css draws as a box (background and CSS border): the square takes a radius, the circle and pill draw their own. | no markup |
| `sgs_icon_shape_slugs` | `function sgs_icon_shape_slugs(): array` | Every `shape` value an icon accepts, box shapes first, then the outlines; `icon/block.json::attributes.shape.enum` lists exactly these… | no markup |
| `sgs_icon_is_outline_shape` | `function sgs_icon_is_outline_shape( string $shape ): bool` | **UNDOCUMENTED** | no markup |
| `sgs_icon_shape_width_only` | `function sgs_icon_shape_width_only( string $shape ): bool` | **UNDOCUMENTED** | no markup |
| `sgs_icon_outline_svg` | `function sgs_icon_outline_svg( string $shape, string $clip_id ): string` | The inline SVG an outline shape draws behind the glyph. Paint comes only from icon/style.css (classes `sgs-icon__outline`… | tags clipPath, defs, path, svg; aria aria-hidden |
| `sgs_icon_outline_stroke` | `function sgs_icon_outline_stroke( $width_box, $style ): array` | The stroke an outline shape draws for a border width box and style (a wrapping row's group border): the same declarations a box border… | no markup |
| `sgs_icon_outline_from_border` | `function sgs_icon_outline_from_border( array $border ): array` | An outline shape's stroke, read from the declarations `sgs_border_element_decls()` built for the icon's own border, so the border… | no markup |
| `sgs_icon_css_value_tokens` | `function sgs_icon_css_value_tokens( string $value ): array` | A CSS value split on top-level spaces, so `calc(1px + 1px) 0 0 0` gives four tokens. | no markup |

#### `includes/helpers-image-dimensions.php` — 6 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_image_intrinsic_size` | `function sgs_image_intrinsic_size( string $url ): ?array` | The intrinsic size of the image a URL points at. | no markup |
| `sgs_image_intrinsic_size_lookup` | `function sgs_image_intrinsic_size_lookup( string $url ): ?array` | Uncached lookup behind sgs_image_intrinsic_size(). | no markup |
| `sgs_image_url_to_path` | `function sgs_image_url_to_path( string $url ): ?string` | The file path of a URL under this site's wp-content folder (uploads, plugins, themes). | no markup |
| `sgs_image_svg_size` | `function sgs_image_svg_size( string $path ): ?array` | An SVG file's size from its viewBox, else its root width and height in plain pixels. | no markup |
| `sgs_image_svg_rounded_pair` | `function sgs_image_svg_rounded_pair( float $width, float $height ): ?array` | A width and height rounded to whole pixels, or null when either rounds below 1 (a 0.2px SVG has no usable box). | no markup |
| `sgs_image_size_attrs` | `function sgs_image_size_attrs( string $url ): string` | The ` width="N" height="M"` attribute string for an image URL, or '' when no real size is known. | no markup |

#### `includes/helpers-image-fallback.php` — 3 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_image_fallback_on` | `function sgs_image_fallback_on( array $attributes ): bool` | Whether the block draws the fallback tile where a picture is missing. | no markup |
| `sgs_image_fallback_colour` | `function sgs_image_fallback_colour( array $attributes ): string` | The tile's fill as set (a palette slug or any CSS colour), '' when unset. | no markup |
| `sgs_image_fallback_fill_decl` | `function sgs_image_fallback_fill_decl( string $property, string $colour ): string` | The one declaration that carries the tile's fill, '' when no fill is set (the stylesheet default governs). | no markup |

#### `includes/helpers-info-toggle.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_render_info_toggle` | `function sgs_render_info_toggle( string $panel_text, string $aria_label = '', string $extra_class = '' )…` | Render an info-toggle button + its (initially hidden) panel. | tags button, div; aria aria-controls, aria-expanded, aria-label |

#### `includes/helpers-inline-formats.php` — 11 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_rich_text_kses` | `function sgs_rich_text_kses( $html, bool $links = true, string $formats = 'free' ): string` | Sanitise RichText markup for output: the post allowlist without inline style. | no markup |
| `sgs_rich_text_has_content` | `function sgs_rich_text_has_content( $html ): bool` | Whether a rich value holds anything to show: words, or a picture or icon (img, svg, picture, video) with no words, such as an icon-only… | no markup |
| `sgs_authored_text_plain` | `function sgs_authored_text_plain( $value ): string` | A typed rich value as plain text: line breaks become a space, tags are stripped, entities decoded, white space collapsed. The caller… | no markup |
| `sgs_rich_text_sanitise_param` | `function sgs_rich_text_sanitise_param( $value ): string` | A REST argument sanitiser for typed rich text that prints inside a link or button: the sanitised markup, no link. | no markup |
| `sgs_inline_format_palette_css` | `function sgs_inline_format_palette_css(): string` | The highlight colour rule for each palette slug that is safe in a selector. | no markup |
| `sgs_inline_formats_enqueue` | `function sgs_inline_formats_enqueue(): void` | Enqueue the `sgs-inline-formats` stylesheet with its palette rules. | no markup |
| `sgs_basket_count_enqueue` | `function sgs_basket_count_enqueue(): void` | Load the basket-count view module, once per request; called only for markup holding a `sgs-basket-count` span. | no markup |
| `sgs_basket_count_print` | `function sgs_basket_count_print( string $html ): string` | Empty each basket-count span, or fill it with the basket's item count on cart and checkout. | no markup |
| `sgs_inline_formats_maybe_enqueue` | `function sgs_inline_formats_maybe_enqueue( $block_content, $block = array() )` | `render_block` filter: load the inline-format assets the block's markup needs. A highlight or a photo loads the stylesheet; a basket count… | no markup |
| `sgs_inline_photo_img_tag` | `function sgs_inline_photo_img_tag( $filtered_image )` | `wp_content_img_tag` filter: an inline photo (the `sgs-inline-photo` format, sized in `em` beside the words) loads lazily with… | tags img |
| `sgs_added_words_attr` | `function sgs_added_words_attr( $words, int $milliseconds = 0 ): string` | The attributes of a button that says something after a good add (shared/cart-live/added-words.js). | no markup |

#### `includes/helpers-instance-scope-hash.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_instance_scope_hash` | `function sgs_instance_scope_hash( array $attributes, $block, string $extra = '' ): string` | Hash of the attributes that differ from their block.json default, plus any extra string (such as block context). | no markup |

#### `includes/helpers-item-effects.php` — 6 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_item_motion_transition` | `function sgs_item_motion_transition( array $attributes ): string` | The `<duration> <easing>` pair every item effect transitions with. | no markup |
| `sgs_sibling_dim_css` | `function sgs_sibling_dim_css( string $list_sel, string $item_sel, string $paint_sel, array $attributes…` | Dim the siblings of the hovered (or keyboard-focused) item in one list. | no markup |
| `sgs_label_roll_value` | `function sgs_label_roll_value( $raw ): string` | Validate a `labelRoll` value: '' (off), `up` or `up-scale`. | no markup |
| `sgs_label_roll_markup` | `function sgs_label_roll_markup( string $text, string $roll, string $alt_hover = '', string $alt_open = ''…` | A label with its roll copies, or the plain escaped label when the roll is off (no extra DOM for anyone who has not asked for it). | tags span; aria aria-hidden |
| `sgs_label_roll_wrap_html` | `function sgs_label_roll_wrap_html( string $safe_html, string $roll ): string` | The roll around label HTML that is already safe (e.g. an icon-list item's kses'd text, which may carry inline formatting). The copy is the… | tags span; aria aria-hidden |
| `sgs_label_roll_css` | `function sgs_label_roll_css( string $scope_sel, string $trigger_sel, string $open_sel, array $attributes )…` | The roll's motion, scoped to one block instance. | no markup |

#### `includes/helpers-layer-edges.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_layer_edges` | `function sgs_layer_edges( array $attributes ): array` | The layer's edge anchoring and its declarations per tier. | no markup |

#### `includes/helpers-link-source.php` — 6 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_link_source_site_info_keys` | `function sgs_link_source_site_info_keys(): array` | Link sources that read Site Info through Sgs_Site_Info_Binding::link_for_key(), keyed by source value, valued by the Site Info key.… | no markup |
| `sgs_link_source_post_id` | `function sgs_link_source_post_id( string $source ): int` | The post ID a `post:<id>` source names, or 0 for any other value. | no markup |
| `sgs_link_source_is_safe_url` | `function sgs_link_source_is_safe_url( string $url ): bool` | True when a resolved URL may become an href: http, https, mailto or tel, or a scheme-less relative path or fragment. Anything else… | no markup |
| `sgs_resolve_link_source` | `function sgs_resolve_link_source( string $source, string $typed_url, array $context = array() ): array` | Resolve a link source to a final href plus any extra attributes the source needs on the rendered link element. | aria aria-current |
| `sgs_link_source_href` | `function sgs_link_source_href( string $source, string $typed_url ): string` | The resolved href alone, for a call site that prints its own anchor. Unescaped: the caller escapes with esc_url() as before. Pair with… | aria aria-current |
| `sgs_link_source_attrs_html` | `function sgs_link_source_attrs_html( string $source ): string` | The extra attributes a source puts on its link element, as escaped HTML with a leading space (' data-sgs-link-source="top"'), or '' for… | aria aria-current |

#### `includes/helpers-link-underline.php` — 2 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_link_underline_css` | `function sgs_link_underline_css( array $attributes, $prefix, $selector, $paint = '', $self = false…` | CSS for how the links inside `$selector` are underlined. | no markup |
| `sgs_link_underline_self_css` | `function sgs_link_underline_self_css( array $attributes, $prefix, string $selector, string $mode, string…` | `sgs_link_underline_css()` for an element that is itself the link (`sgs/button`). | no markup |

#### `includes/helpers-link.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_link_attributes` | `function sgs_link_attributes( ?array $link ): string` | Resolve an `SgsLinkControl` object attr into a safe HTML attribute string for an `<a>` tag (href + target + rel), ready to interpolate… | aria aria-current |

#### `includes/helpers-list-markers.php` — 6 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_list_marker_types` | `function sgs_list_marker_types()` | The allowed `markerType` values (no JSON `enum` on the attribute — blockjson-enum-coerces-invalid-to-default — so callers validate here). | no markup |
| `sgs_list_marker_sanitise_type` | `function sgs_list_marker_sanitise_type( $raw, $fallback_type = 'icon' )` | Validate a stored `markerType` value, falling back to a safe default. | no markup |
| `sgs_list_marker_element_tag` | `function sgs_list_marker_element_tag( $marker_type )` | The list ROOT tag for a given marker type. `numbered` renders a real `<ol>` so order is conveyed to assistive tech and crawlers; every… | no markup |
| `sgs_list_marker_render` | `function sgs_list_marker_render( $marker_type, $icon_html )` | Build the per-item marker markup for one `<li>`. | tags span; aria aria-hidden |
| `sgs_icon_list_flatten_menu_blocks` | `function sgs_icon_list_flatten_menu_blocks( array $blocks )` | Flatten resolved nav blocks (from SGS_Nav_Menu_Source::blocks_from_ref()) into `{ text, url }` pairs shaped like an `sgs/icon-list` typed… | no markup |
| `sgs_list_marker_number_suffix` | `function sgs_list_marker_number_suffix( $raw )` | The mark printed after a drawn list number, such as "." or ")": up to four characters, safe inside a CSS string. | no markup |

#### `includes/helpers-logo-media.php` — 6 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_logo_media_slot` | `function sgs_logo_media_slot( $block, string $prefix ): array` | A logo slot: its `supports.sgs.mediaElements` entry, or the entry's defaults. | no markup |
| `sgs_logo_device_entry` | `function sgs_logo_device_entry( $source, string $device ): ?array` | One device's stored Source entry when it names a file (an attachment id or an address). | no markup |
| `sgs_logo_entry_url` | `function sgs_logo_entry_url( ?array $entry ): string` | The address of a stored Source entry: the attachment's current file when it has an id, else the stored address. | no markup |
| `sgs_logo_switched_source` | `function sgs_logo_switched_source( $source, string $mode, int $custom_px ): array` | The Source the renderer prints for a logo with a compact alternative, and the media conditions that place it. | no markup |
| `sgs_logo_avail` | `function sgs_logo_avail( array $attributes, $source, ?array $own ): ?array` | The width model of a logo's box per device, for its `sizes`: the box it sits in (`Sgs_Layout_Width::own()`) held to the logo's own px width… | no markup |
| `sgs_logo_render` | `function sgs_logo_render( array $slot, array $attrs, string $uid, string $block, array $context = array() )…` | Print one logo slot through the shared media renderer. | tags a, button, circle, div, figure, foreignObject, iframe, img, link, path, picture, rect, source, span, style, svg, track, video; roles img; aria… |

#### `includes/helpers-measured-diagram.php` — 11 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_measured_diagram_box` | `function sgs_measured_diagram_box( $width, $height ): array` | The drawing's own width and height, used as the line SVGs' viewBox and the frame's aspect ratio. Before a drawing is chosen (or when the… | no markup |
| `sgs_measured_diagram_source_size` | `function sgs_measured_diagram_source_size( $source ): array` | The width and height of a drawing's source: the first device whose file reports both (a library file reports its own through its… | no markup |
| `sgs_measured_diagram_pct` | `function sgs_measured_diagram_pct( $value, float $fallback ): float` | A position as a % of the drawing box, cast and clamped to 0–100. | no markup |
| `sgs_measured_diagram_pct_tiers` | `function sgs_measured_diagram_pct_tiers( $raw, float $desktop_fallback ): array` | A `{desktop,tablet,mobile}` % position, every present tier clamped to 0–100. An unset desktop takes $desktop_fallback (the line's midpoint… | no markup |
| `sgs_measured_diagram_dot_radius` | `function sgs_measured_diagram_dot_radius( $tick_length, float $width ): string` | Radius of a dot end, in viewBox units: half the tick length. The tick length is a % of the drawing width with the same 0–20 clamp and 1.76… | no markup |
| `sgs_measured_diagram_length` | `function sgs_measured_diagram_length( $raw ): string` | One CSS length through the shared hardened validator. A bare number is read as pixels, the unit the editor's length control shows first. | no markup |
| `sgs_measured_diagram_length_tiers` | `function sgs_measured_diagram_length_tiers( $raw ): array` | A `{desktop,tablet,mobile}` length, every tier through sgs_measured_diagram_length(); an unset or unsafe tier becomes null. | no markup |
| `sgs_measured_diagram_dash_decls` | `function sgs_measured_diagram_dash_decls( string $style, string $width ): string` | The guide lines' dash pattern for one stroke width: dashed is a 4:3 dash:gap rhythm of the width, dotted is round-capped zero-length dashes… | no markup |
| `sgs_measured_diagram_user_space_gradient` | `function sgs_measured_diagram_user_space_gradient( string $defs, float $width, float $height ): string` | Re-anchor a gradient def from sgs_svg_stroke_gradient() to the drawing. | tags linearGradient, radialGradient |
| `sgs_diagram_dimension_text_kses` | `function sgs_diagram_dimension_text_kses(): array` | The markup a label's caption or value may carry: simple inline emphasis, plus the bound-value span the `sgs-product/field` binding wraps a… | no markup |
| `sgs_diagram_dimension_empty_marker` | `function sgs_diagram_dimension_empty_marker( array $attributes, $block ): string` | The empty bound-value container a size change can fill later. | tags span |

#### `includes/helpers-media-element.php` — 4 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_media_element_attr` | `function sgs_media_element_attr( $prefix, $base )` | Build a prefixed media attribute name. | no markup |
| `sgs_media_element_stored_attr` | `function sgs_media_element_stored_attr( $block_slug, $prefix, $base )` | Resolve the attribute name a SURFACE actually stores. | no markup |
| `sgs_media_element_value` | `function sgs_media_element_value( array $attributes, $name, $want = 'raw' )` | Read a media attribute's value, tolerating every storage SHAPE. | no markup |
| `sgs_media_hover_zoom_clips` | `function sgs_media_hover_zoom_clips( array $attributes, string $block_slug ): bool` | Whether a sgs/media frame must clip: its image part (`sgsMotion.elements.media`) has a hover scale above 1 on any device, and a scaled… | no markup |

#### `includes/helpers-media-from-post.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_media_source_from_post` | `function sgs_media_source_from_post( array $attributes, $post ): array` | The block's attributes with the post's featured image as the picture, or unchanged. | no markup |

#### `includes/helpers-mega-render.php` — 3 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_mega_render_panel_content` | `function sgs_mega_render_panel_content( int $panel_id, string $context = '' ): ?string` | Resolve a mega panel post ID to its rendered inner HTML, guarding against self-reference recursion + runaway depth. | no markup |
| `sgs_mega_render_context` | `function sgs_mega_render_context(): string` | The context of the mega panel currently rendering: '' (bar, or no panel on the stack) or 'drawer'. | no markup |
| `sgs_mega_render_item_panel` | `function sgs_mega_render_item_panel( array $item, string $viewall_class, string $context = '' ): ?string` | Render a mega menu item's panel with its "View all" fallback, for either menu fork. One path for the bar and the drawer. | tags a |

#### `includes/helpers-motion-easing.php` — 3 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_motion_easing_values` | `function sgs_motion_easing_values(): array` | Every named easing value, in editor order. Mirrors the JSON enums. | no markup |
| `sgs_motion_easing_css` | `function sgs_motion_easing_css( string $value, string $custom = '', string $fallback = 'ease' ): string` | Resolve a named easing (plus its custom curve) to a CSS easing function. | no markup |
| `sgs_flat_duration_ms` | `function sgs_flat_duration_ms( $raw, int $default, int $max = 3000 ): int` | Read a flat millisecond attribute (a nav, cart, icon or header duration) as whole milliseconds. | no markup |

#### `includes/helpers-motion-effect.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_motion_root_has_effect` | `function sgs_motion_root_has_effect( array $attributes, string $effect ): bool` | Whether the block's root element stores an effect layer of the given slug. | no markup |

#### `includes/helpers-motion-pause.php` — 4 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_motion_pause_placements` | `function sgs_motion_pause_placements(): array` | The button placements, the first being the default. | no markup |
| `sgs_motion_pause_button` | `function sgs_motion_pause_button( array $args ): string` | The pause / play button markup. Enqueues the shared stylesheet. | tags button, path, svg; aria aria-hidden, aria-label, aria-pressed |
| `sgs_motion_pause_enqueue_style` | `function sgs_motion_pause_enqueue_style(): void` | Enqueue the shared stylesheet. A block theme renders the content before the head assets print, so enqueueing from a render still lands in… | no markup |
| `sgs_motion_pause_editor_assets` | `function sgs_motion_pause_editor_assets(): void` | Editor: the canvas preview is a server render, which never runs the page's enqueue. | no markup |

#### `includes/helpers-nav-accessible-label.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_nav_label_is_word` | `function sgs_nav_label_is_word( string $label ): bool` | True when the label holds at least one letter or digit. | no markup |

#### `includes/helpers-nav-bar-motion-model.php` — 5 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_nav_bar_motion_item_parts` | `function sgs_nav_bar_motion_item_parts(): array` | The bar's item parts on the Entrance model: part key => [ container class, item class ]. An item is a direct child of a container; the item… | no markup |
| `sgs_nav_bar_motion_layer` | `function sgs_nav_bar_motion_layer( array $attributes, string $part ): ?array` | One part's entrance layer (`elements.<part>.entrance.base`). | no markup |
| `sgs_nav_bar_motion_timing` | `function sgs_nav_bar_motion_timing( array $attributes ): array` | The panel entrance's timing, for the scrim: `enter_ms` the open duration, `exit_ms` the close duration (falling back to the open duration… | no markup |
| `sgs_nav_bar_motion_tag_panels` | `function sgs_nav_bar_motion_tag_panels( string $html, array $parts ): array` | Mark every panel wrap as a motion state host and give each item its class and its index in its own panel. | no markup |
| `sgs_nav_bar_motion_panels` | `function sgs_nav_bar_motion_panels( string $html, string $uid, array $attributes ): array` | The bar's panels on the Entrance model: the tagged items, the stored item delays and the closing-panel rule. | tags style |

#### `includes/helpers-nav-drawer-motion-model.php` — 5 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_nav_drawer_anchor_origin` | `function sgs_nav_drawer_anchor_origin( string $anchor ): string` | The transform origin the panel's entrance scales and rotates around: `header` and `container` expand down from the header edge, a `trigger`… | no markup |
| `sgs_nav_drawer_open_layer` | `function sgs_nav_drawer_open_layer( array $attributes ): ?array` | The drawer panel's entrance: the root's `entrance.base` layer when its trigger is `open`. | no markup |
| `sgs_nav_drawer_motion_ms` | `function sgs_nav_drawer_motion_ms( $raw ): ?int` | A stored duration as whole milliseconds; a token reference or junk gives null (the caller keeps its default). | no markup |
| `sgs_nav_drawer_motion_timing` | `function sgs_nav_drawer_motion_timing( array $attributes ): array` | The panel entrance's timing, for the scrim and the focus deferral. | no markup |
| `sgs_nav_drawer_motion_origin_css` | `function sgs_nav_drawer_motion_origin_css( string $root_sel, $anchor_raw, array $allowed_anchors ): string` | The panel's anchor-derived transform origin: `--sgs-nd-anim-origin` per tier (`sgs_nav_drawer_anchor_origin()`). A tier follows the tier… | no markup |

#### `includes/helpers-order-pickup.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_order_is_pickup` | `function sgs_order_is_pickup( $order ): bool` | Whether the order's shipping line is a local pickup method: WooCommerce's block `pickup_location`, the classic `local_pickup`, or an id… | no markup |

#### `includes/helpers-painted-stroke.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_painted_stroke_width_rules` | `function sgs_painted_stroke_width_rules( string $svg_selector, $raw ): array` | The two scoped rules that paint a glyph's line width. | no markup |

#### `includes/helpers-preselect-url.php` — 2 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_preselect_axes_from_url` | `function sgs_preselect_axes_from_url( array $axes ): array` | The requested term slug per axis, keyed by taxonomy. | no markup |
| `sgs_preselect_apply_to_manifest` | `function sgs_preselect_apply_to_manifest( array $manifest ): array` | Point a manifest's default at the combination the URL asks for. | no markup |

#### `includes/helpers-qty-stepper.php` — 2 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_qty_stepper_css` | `function sgs_qty_stepper_css( string $selector, array $rules, $height, string $height_var ): array` | Scoped CSS for one quantity pill: its colour and border rules, then its height. An unset setting prints nothing. | no markup |
| `sgs_qty_stepper_inherit_radius` | `function sgs_qty_stepper_inherit_radius( array $attributes, string $prefix, string $from ): array` | A stepper with no corner setting of its own takes another control's saved corners. | no markup |

#### `includes/helpers-quantity-limits.php` — 4 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_stock_share_cap` | `function sgs_stock_share_cap( int $stock ): int` | The most one add may take of a stock-managed item: 30% of the stock, at least 1. | no markup |
| `sgs_quantity_limits` | `function sgs_quantity_limits( \WC_Product $product ): array` | The quantities one add of this product (a simple product or one variation) may carry: the least, the most (0 when nothing limits it) and… | no markup |
| `sgs_quantity_offered` | `function sgs_quantity_offered( \WC_Product $product ): bool` | Whether WooCommerce's own quantity control would show for a product at all (QuantitySelector::render): it must be purchasable, not sold… | no markup |
| `sgs_quantity_has_choice` | `function sgs_quantity_has_choice( array $limits ): bool` | Whether limits leave a shopper any choice of number. | no markup |

#### `includes/helpers-quote-mark.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_quote_mark` | `function sgs_quote_mark( array $attributes, string $root_sel, string $mark_class, $block ): array` | The quote mark's glyph text and the scoped rules that carry its look. | no markup |

#### `includes/helpers-responsive.php` — 19 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_responsive_sanitise_unit` | `function sgs_responsive_sanitise_unit( $unit )` | Strip a CSS unit down to safe letters/percent only. | no markup |
| `sgs_responsive_css_rule` | `function sgs_responsive_css_rule( array $attributes, array $prop_map, $selector )` | Build a scoped responsive CSS rule (base + tablet + mobile) for one or more independent CSS properties on the SAME selector. | no markup |
| `sgs_responsive_box_shorthand_rule` | `function sgs_responsive_box_shorthand_rule( array $attributes, $css_prop, array $sides, $unit_attr…` | Build a scoped responsive 4-side shorthand rule (e.g. margin / padding) for one selector. Mirrors the heading block's original wrapper… | no markup |
| `sgs_responsive_side_order` | `function sgs_responsive_side_order()` | Canonical side order for box properties (also the CSS shorthand order). | no markup |
| `sgs_responsive_normalise_object` | `function sgs_responsive_normalise_object( $raw, $is_box = false )` | Coerce a stored attribute value into the `{desktop,tablet,mobile}` shape. | no markup |
| `sgs_responsive_atoms_from_spec` | `function sgs_responsive_atoms_from_spec( array $spec )` | Expand one property spec into a flat list of scalar "atoms". | no markup |
| `sgs_responsive_format_atom_value` | `function sgs_responsive_format_atom_value( $raw, $unit, $cast, $transform )` | Format one raw atom value into a CSS value string, or null if unusable. | no markup |
| `sgs_responsive_sanitise_css_value` | `function sgs_responsive_sanitise_css_value( $value )` | Sanitise a free-text CSS length/expression value for a scoped <style>. | no markup |
| `sgs_length_transform` | `function sgs_length_transform( $raw ): string` | Responsive-emitter `transform` for one stored length per device (a min height, a width, a gap). | no markup |
| `sgs_emit_responsive_css` | `function sgs_emit_responsive_css( $selector, array $prop_map, array $opts = array() )` | Emit scoped responsive CSS for object-model properties on one selector. | no markup |
| `sgs_emit_tier_decls` | `function sgs_emit_tier_decls( string $selector, array $tiers ): string` | Print READY per-tier declaration lists on one selector. | no markup |
| `sgs_keyword_tiers` | `function sgs_keyword_tiers( $raw, array $allowed, string $default = '' ): array` | The per-device keyword choices of one layout setting (justify-content, justify-items, align-content, align-items). | no markup |
| `sgs_emit_keyword_tier_overrides` | `function sgs_emit_keyword_tier_overrides( string $selector, string $css_prop, array $tiers, bool…` | Print the tablet and mobile overrides of one keyword layout setting; the desktop value is the caller's own rule. | no markup |
| `sgs_canonicalise_responsive_attrs` | `function sgs_canonicalise_responsive_attrs( array $attrs )` | Canonicalisation ORACLE for object-model responsive attributes. | no markup |
| `sgs_resolve_tier` | `function sgs_resolve_tier( $value, $tier = 'desktop', $default = null )` | Canonical tier-resolver — generalised cascade for both tri-state enums and scalar/null-marker values. Implements the contract: desktop… | no markup |
| `sgs_emit_tier_rules` | `function sgs_emit_tier_rules( $uid_selector, $value, $css_on, $css_off = '', $default = 'off' )` | Emit scoped per-tier CSS rules (base + tablet + mobile) for a tri-state ('inherit'\|'on'\|'off') responsive behaviour attribute, resolved… | no markup |
| `sgs_emit_tier_rules_map` | `function sgs_emit_tier_rules_map( $uid_selector, $value, array $css_by_value, $css_fallback = '', $default =…` | The general N-value form of {@see sgs_emit_tier_rules()}: emit scoped per-tier CSS for a responsive attribute whose resolved value is one… | no markup |
| `sgs_resolve_on_tiers` | `function sgs_resolve_on_tiers( $raw, $on_marker, $default )` | Resolve a `{desktop,tablet,mobile}` responsive object into the list of tiers where the effective value equals $on_marker, via the canonical… | no markup |
| `sgs_merge_tri_state_declarations` | `function sgs_merge_tri_state_declarations( $selector, $behaviours, $default = 'off', $on_marker = 'on' )` | Merge several tri-state ('on'/'off'/'inherit') behaviours that may write to the SAME selector into ONE set of declarations per tier, with a… | no markup |

#### `includes/helpers-reviews-inline.php` — 7 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_reviews_inline_normalise` | `function sgs_reviews_inline_normalise( $items ): array` | Turn written review items into Places-API-shaped review rows. | no markup |
| `sgs_reviews_inline_data` | `function sgs_reviews_inline_data( array $attributes ): array` | The full data object `sgs/google-reviews` renders from, built from block attributes. | no markup |
| `sgs_reviews_placeholder_data` | `function sgs_reviews_placeholder_data(): array` | The three sample reviews shown ONLY when an author explicitly picks `dataSource: "placeholder"`. | no markup |
| `sgs_reviews_place_id` | `function sgs_reviews_place_id( array $attributes, string $settings_place_id ): string` | The Google place ID to fetch: the block's own, else the site-wide one from the plugin settings. | no markup |
| `sgs_reviews_resolve` | `function sgs_reviews_resolve( array $attributes, string $place_id, ?callable $fetcher = null ): ?array` | Decide what `sgs/google-reviews` may show, in order: written, live Google, sample, or nothing. | no markup |
| `sgs_reviews_may_emit_schema` | `function sgs_reviews_may_emit_schema( string $source, array $data ): bool` | Whether `LocalBusiness` + `AggregateRating` JSON-LD may be printed for this data. | no markup |
| `sgs_reviews_log_missing_attribution` | `function sgs_reviews_log_missing_attribution( array $data ): void` | Log, once per request, that live Places data lacks the fields the Google attribution links need. | no markup |

#### `includes/helpers-row-behaviour.php` — 4 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_row_shrink_css` | `function sgs_row_shrink_css( $selector, $padding )` | Build the per-instance "shrunk" vertical-padding CSS for one row. | no markup |
| `sgs_block_is_header_essential` | `function sgs_block_is_header_essential( $block_name )` | Is this block type flagged as essential header furniture? | no markup |
| `sgs_resolve_row_shrink_hide_target` | `function sgs_resolve_row_shrink_hide_target( $block, $raw_target )` | Validate the stored shrink-hide target against this row's actual children. | no markup |
| `sgs_row_shrink_settings_css` | `function sgs_row_shrink_settings_css( $root_sel, array $attributes, array $moves )` | The row's own scroll-animation settings, printed only for the behaviours the row has. | no markup |

#### `includes/helpers-scoped-instance-vars.php` — 6 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_scope_class_is_minted` | `function sgs_scope_class_is_minted( string $class_name ): bool` | Whether a class is one an injector minted (prefix plus eight hex digits), not a block's own uid class. | no markup |
| `sgs_scope_class_for_root` | `function sgs_scope_class_for_root( string $root_tag_html, string $prefix, ?callable $rules_for_scope = null…` | Find an existing SGS uid-pattern class (`sgs-<slug>-<8hex>`, the pattern every migrated render.php already emits as its scoping selector… | no markup |
| `sgs_append_scoped_var_style` | `function sgs_append_scoped_var_style( string $block_content, string $scope_class, array $declarations )…` | Append a scoped `<style>` rule declaring CSS custom properties on the given scope class, to a block's rendered HTML. No-op when there are… | tags style |
| `sgs_extract_root_opening_tag` | `function sgs_extract_root_opening_tag( string $root_and_beyond ): string` | Extract just the root element's OPENING tag from a block-content substring that starts at the real root (i.e. past any leading… | no markup |
| `sgs_split_leading_style_script` | `function sgs_split_leading_style_script( string $block_content ): ?array` | Split a block's HTML into the `<style>`/`<script>` elements it prepends and the real root element after them. | no markup |
| `sgs_inject_scoped_rules` | `function sgs_inject_scoped_rules( string $block_content, string $marker, callable $css_for ): string` | Add a marker class and a scope class to a block's root element and append the scoped rules as the block's own `<style>` tag (never a… | tags style |

#### `includes/helpers-scrim.php` — 7 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_scrim_opacity_value` | `function sgs_scrim_opacity_value( $raw )` | Clamp one tier's tint strength to 0..1; anything non-numeric is unset. | no markup |
| `sgs_scrim_blur_value` | `function sgs_scrim_blur_value( $raw )` | Sanitise one tier's blur radius. A bare number is pixels. | no markup |
| `sgs_scrim_tiers` | `function sgs_scrim_tiers( $raw, callable $formatter )` | Normalise a tier attribute and apply a per-tier formatter. | no markup |
| `sgs_scrim_is_visible` | `function sgs_scrim_is_visible( array $opacity, array $blur )` | Whether the scrim paints anything at any device tier. | no markup |
| `sgs_scrim_render` | `function sgs_scrim_render( array $attributes, string $uid, array $args )` | Build a block's scrim: its scoped CSS, and queue its HTML for `wp_footer`. | tags div; aria aria-hidden |
| `sgs_scrim_queue` | `function sgs_scrim_queue( $uid = null, $html = null )` | Queue (or, with no argument, read) the scrim HTML printed at `wp_footer`. Keyed by uid, so a block rendered twice queues one scrim. | no markup |
| `sgs_scrim_print_footer` | `function sgs_scrim_print_footer()` | Print every queued scrim as a direct child of `<body>`, and the script that shows each one while its owner is open (enqueued here, at… | no markup |

#### `includes/helpers-scrollbar.php` — 5 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_scrollbar_choices` | `function sgs_scrollbar_choices(): array` | The three scrollbar choices. | no markup |
| `sgs_scrollbar_style` | `function sgs_scrollbar_style( $value, string $start = 'default' ): string` | The area's choice: the stored value when it is one of the three, otherwise the area's starting value. | no markup |
| `sgs_scrollbar_selector_with` | `function sgs_scrollbar_selector_with( string $selector, string $suffix ): string` | Appends a suffix (a pseudo-element or a child step) to every selector of a comma list. | no markup |
| `sgs_scrollbar_css` | `function sgs_scrollbar_css( string $selector, string $choice, string $media = '', bool $width = true ): string` | The CSS a scrollbar choice prints for the scrolling area matched by $selector. | no markup |
| `sgs_scrollbar_width_declaration` | `function sgs_scrollbar_width_declaration( string $choice ): string` | The area's own `scrollbar-width` declaration for a choice, for a caller that prints it per device tier (see sgs_scrollbar_css()'s… | no markup |

#### `includes/helpers-separators-css.php` — 6 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_separators_var_props` | `function sgs_separators_var_props( array $n, array $list ): array` | The per-device custom properties every path reads: the line thickness and the gap, per axis. | no markup |
| `sgs_separators_axis_decls` | `function sgs_separators_axis_decls( array $n ): string` | The style and colour custom properties for the active axes (not per device). | no markup |
| `sgs_separators_flow_css` | `function sgs_separators_flow_css( array $n, string $list ): string` | The flow path: native gap decorations plus the stylesheet for the runtime overlay. | no markup |
| `sgs_separators_enqueue_fallback` | `function sgs_separators_enqueue_fallback(): void` | Load the runtime fallback for a flow list (`build/shared/separators.js`, the module `@sgs/separators`): in a browser without native gap… | no markup |
| `sgs_separators_css` | `function sgs_separators_css( $raw, array $list, array $caps = array() ): string` | The scoped CSS for one list's separators. | no markup |
| `sgs_separators_root_attrs` | `function sgs_separators_root_attrs( string $list_selector = 'self' ): array` | What a flow list's root carries so the runtime can find the list: a class and a `data-sgs-sep-list` value ('self', or a path below the root… | no markup |

#### `includes/helpers-separators-hover-css.php` — 3 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_separators_hover_selectors` | `function sgs_separators_hover_selectors( string $item, string $pseudo, array $heads, string $state ): array` | The selectors that repaint one item's leading line. | no markup |
| `sgs_separators_swap_hover_css` | `function sgs_separators_swap_hover_css( string $item, string $pseudo, array $heads, string $decls ): string` | A plain colour swap on hover and focus. | no markup |
| `sgs_separators_sweep_band` | `function sgs_separators_sweep_band( string $axis, array $a, ?float $angle ): array` | The resting declarations and the hover position of a sweep band. | no markup |

#### `includes/helpers-separators-line-css.php` — 3 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_separators_line_geometry` | `function sgs_separators_line_geometry( string $axis ): array` | The logical-property names for one axis of a line. | no markup |
| `sgs_separators_leaf` | `function sgs_separators_leaf( string $selector ): string` | The last compound of a selector: what one item is, apart from where the list sits. | no markup |
| `sgs_separators_line_css` | `function sgs_separators_line_css( array $n, array $list ): string` | The item-drawn rules for a line-mode list. | no markup |

#### `includes/helpers-separators.php` — 10 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_separators_axes` | `function sgs_separators_axes(): array` | The two axes a separators object can carry. | no markup |
| `sgs_separators_edge_values` | `function sgs_separators_edge_values(): array` | The outer-lines choices beyond the default `between`, for a block that offers `edges`. | no markup |
| `sgs_separators_marker_class` | `function sgs_separators_marker_class(): string` | The class a list's root carries when it draws separators on the flow path, so the runtime fallback can find it. | no markup |
| `sgs_separators_style` | `function sgs_separators_style( $raw ): string` | A line style keyword. An empty or unknown style paints solid; `none` draws nothing. | no markup |
| `sgs_separators_normalise_axis` | `function sgs_separators_normalise_axis( $raw ): ?array` | One axis, sanitised and resolved. | no markup |
| `sgs_separators_declared_supports` | `function sgs_separators_declared_supports( string $block_name ): ?array` | `supports.sgs` of a block read from its block.json on disk (the built copy, else the source), for a request where the block type is not… | no markup |
| `sgs_separators_caps` | `function sgs_separators_caps( string $block_name, string $attribute = 'separators', array $override = array()…` | What a block offers for one separators attribute, read from its block.json `supports.sgs.separators.<attribute>` (axes, edges, hover… | no markup |
| `sgs_separators_normalise` | `function sgs_separators_normalise( $raw, array $caps = array() ): array` | The whole setting, sanitised and resolved. | no markup |
| `sgs_separators_active` | `function sgs_separators_active( array $normalised ): bool` | Whether a normalised setting draws any line. | no markup |
| `sgs_separators_gap_axis` | `function sgs_separators_gap_axis( $raw, string $axis ): string` | One axis of a gap tier value (`<row> <column>`, or one length for both). The value is split on whitespace outside brackets, so a pair that… | no markup |

#### `includes/helpers-shadow-bleed.php` — 10 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_bleed_number` | `function sgs_bleed_number( string $text ): ?array` | A length or angle literal in px or deg (rem/em at 16px, turn and rad converted); null when not a plain literal. | no markup |
| `sgs_bleed_resolve` | `function sgs_bleed_resolve( string $value, array $vars ): string` | Replace every `var()` with its value from $vars, else its fallback, else SGS_BLEED_UNKNOWN (innermost first). | no markup |
| `sgs_bleed_shadow_reach` | `function sgs_bleed_shadow_reach( string $value ): ?array` | Per-side reach of a resolved box-shadow list, [top, right, bottom, left] px; null when a length cannot be read. | no markup |
| `sgs_bleed_motion_channels` | `function sgs_bleed_motion_channels(): array` | The motion schema's channels a block's own CSS sets (owners `entrance` and `hoverState`): property => [group, axis], and the effects a… | no markup |
| `sgs_bleed_compute` | `function sgs_bleed_compute( string $css, string $html, array $vars = array(), array $focus = array(), string…` | Compute a block instance's band from the CSS that styles it and its markup. Pure. | no markup |
| `sgs_bleed_declarations` | `function sgs_bleed_declarations( array $band ): array` | The four declarations a band sets: `<px>` or `min(80px, calc(<px> + <pct>%))`, the theme token for a fallen-back side. | no markup |
| `sgs_bleed_marked_chunks` | `function sgs_bleed_marked_chunks(): array` | The collected CSS chunks that hold a band marker. A chunk's key is the hash of its text, so each is searched once; only those still in the… | no markup |
| `sgs_bleed_names_scope` | `function sgs_bleed_names_scope( string $chunk, array $uids ): bool` | Whether a CSS chunk names one of the scope classes. | no markup |
| `sgs_shadow_bleed_render` | `function sgs_shadow_bleed_render( string $block_content, array $block ): string` | Size the bleed band of a block that has one. `render_block` priority 90: after the motion renderer (20) and Additional CSS (10) print their… | tags style |
| `sgs_bleed_global_vars` | `function sgs_bleed_global_vars(): array` | The site's shadow presets (`--wp--preset--shadow--<slug>`) and custom tokens (`--wp--custom--<path>`), once per request. | no markup |

#### `includes/helpers-shadow-dark-css.php` — 5 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_shadow_dark_presets` | `function sgs_shadow_dark_presets(): array` | The theme's shadow presets as one flat list, one entry per slug. | no markup |
| `sgs_shadow_dark_original` | `function sgs_shadow_dark_original( string $literal ): string` | The presets' original layers, joined with `, `, exactly as the theme writes them. | no markup |
| `sgs_shadow_dark_declarations` | `function sgs_shadow_dark_declarations( bool $refresh = false ): array` | The declaration lists for every preset that has a dark variant, computed once per request. | no markup |
| `sgs_shadow_dark_site_colour` | `function sgs_shadow_dark_site_colour(): string` | The site's configured shadow colour (`settings.custom.shadowColour`), for the light reset. | no markup |
| `sgs_shadow_dark_preset_css` | `function sgs_shadow_dark_preset_css( string $scope, bool $refresh = false ): string` | The stylesheet text that swaps shadow presets between their original and dark variants. | no markup |

#### `includes/helpers-shadow-dark.php` — 6 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_shadow_dark_format_alpha` | `function sgs_shadow_dark_format_alpha( float $value ): string` | Format an opacity as a percentage number with no trailing zeros ("26.4", "20", "13.2"). | no markup |
| `sgs_shadow_dark_scale_alpha` | `function sgs_shadow_dark_scale_alpha( float $alpha ): float` | The opacity a site-colour layer takes on a dark background: the original scaled by SGS_SHADOW_DARK_STRENGTH, rounded to one decimal place… | no markup |
| `sgs_shadow_dark_colour` | `function sgs_shadow_dark_colour( float $alpha ): string` | The dark-background colour for a scaled opacity: the bare colour at full strength, otherwise a `color-mix()` built here from the constant… | no markup |
| `sgs_shadow_dark_ring_layer` | `function sgs_shadow_dark_ring_layer(): string` | The 1px light ring that keeps a raised element readable on a dark background. | no markup |
| `sgs_shadow_dark_classify_colour` | `function sgs_shadow_dark_classify_colour( string $colour ): ?array` | Classify a parsed layer's colour text. | no markup |
| `sgs_shadow_dark_variant` | `function sgs_shadow_dark_variant( string $literal ): ?string` | The dark variant of one shadow preset literal. | no markup |

#### `includes/helpers-shadow-filter.php` — 4 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_shadow_preset_literal` | `function sgs_shadow_preset_literal( string $slug ): string` | The literal shadow value of a theme preset, from the theme's settings. | no markup |
| `sgs_shadow_value_to_drop_shadow` | `function sgs_shadow_value_to_drop_shadow( string $composed ): string` | Convert a composed `box-shadow` value into a `filter` value: one `drop-shadow()` per layer. | no markup |
| `sgs_shadow_decl_map` | `function sgs_shadow_decl_map( string $composed, bool $follow_shape = false ): array` | The declarations one composed shadow prints, in either of the two modes every SGS shadow can draw in. | no markup |
| `sgs_shadow_follow_decls` | `function sgs_shadow_follow_decls( string $composed ): array` | The follow-the-shape declarations of one composed shadow as a list ready to implode with ';', the shape `sgs_shadow_box_decls()` returns… | no markup |

#### `includes/helpers-shadow-hover.php` — 9 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_shadow_hover_is_slug` | `function sgs_shadow_hover_is_slug( string $text ): bool` | Is `$text` a bare preset-slug reference — the same rule `sgs_shadow_layers()` uses to recognise one, minus `none` (which never resolves to… | no markup |
| `sgs_shadow_hover_raw_map` | `function sgs_shadow_hover_raw_map(): array` | The hover map (`settings.custom.shadowHover`) as slug => hover text, first origin wins. | no markup |
| `sgs_shadow_hover_lift_shape` | `function sgs_shadow_hover_lift_shape( string $shape ): ?string` | Lift a custom layered shape (not a preset slug): each OUTER layer's y offset and blur x1.25, rounded to the nearest whole pixel; x, spread… | no markup |
| `sgs_shadow_hover_value` | `function sgs_shadow_hover_value( ?string $shape, ?string $colour ): string` | The hover shadow value for a resting shadow (`box-shadow`-ready CSS, or '' for none). | no markup |
| `sgs_shadow_lift_attr_names` | `function sgs_shadow_lift_attr_names( string $prefix = '' ): array` | The attribute name the lift-on-hover switch reads and writes. An empty prefix gives the block-root name; a prefix names a second shadow on… | no markup |
| `sgs_shadow_lift_enabled` | `function sgs_shadow_lift_enabled( array $attributes, string $block_name = '', string $prefix = '' ): bool` | Is the automatic lift-on-hover allowed for this block instance? (Design H4/H5.) | no markup |
| `sgs_focus_under_decls` | `function sgs_focus_under_decls( array $decls ): array` | Pair every `box-shadow:X` declaration with `--sgs-focus-under:X`. | no markup |
| `sgs_shadow_hover_rules` | `function sgs_shadow_hover_rules( string $selector, string $shape, string $colour, array $attributes, string…` | The complete touch-safe hover RULE for a resting shadow (design H4). | no markup |
| `sgs_shadow_style_engine_shape` | `function sgs_shadow_style_engine_shape( string $raw ): string` | Resolve a native WP `style.shadow` value (`supports.shadow`, the five style-engine blocks: card-grid, info-box, process-steps, testimonial… | no markup |

#### `includes/helpers-shadow-layers.php` — 9 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_shadow_split_top` | `function sgs_shadow_split_top( string $value, string $sep ): array` | Split on top-level separators only (a linear scanner, never a regex). | no markup |
| `sgs_shadow_parse_length` | `function sgs_shadow_parse_length( string $token ): ?float` | Parse one length token: an optional minus, up to 4 digits and 3 decimals, optional `px`. A bare `0` is legal. Anything else (em, %… | no markup |
| `sgs_shadow_format_length` | `function sgs_shadow_format_length( float $value ): string` | Format a number as a px length with no trailing zeros ("4px", "0.5px", "0px"). | no markup |
| `sgs_shadow_colour_is_safe` | `function sgs_shadow_colour_is_safe( string $css ): bool` | Is a resolved colour safe to emit? Balanced parentheses, at most 3 deep, no comment openers or closers, no `!`, no control characters, and… | no markup |
| `sgs_shadow_resolve_colour` | `function sgs_shadow_resolve_colour( string $entry ): ?string` | Resolve ONE colour-list entry (`site`, a palette slug or CSS colour, plus an optional `N%` opacity) to a CSS colour. Opacity below 100… | no markup |
| `sgs_shadow_parse_layer` | `function sgs_shadow_parse_layer( string $layer ): ?array` | Parse one shadow layer into fields. `inset` may be first or last (any case). 2 to 4 lengths. An optional single colour token is an embedded… | no markup |
| `sgs_shadow_layers` | `function sgs_shadow_layers( ?string $shape, ?string $colour ): string` | Compose a stored shadow (shape text + colour text) into a CSS `box-shadow` value. | no markup |
| `sgs_shadow_forced_colours_decl` | `function sgs_shadow_forced_colours_decl(): string` | The forced-colours (high-contrast) fallback. Browsers remove box-shadow in that mode, so an element that depends on its shadow for an edge… | no markup |
| `sgs_shadow_box_decls` | `function sgs_shadow_box_decls( ?string $shape, ?string $colour ): array` | The full `box-shadow` declaration set for a stored shadow: the declaration, the same value as `--sgs-focus-under` (the focus ring replaces… | no markup |

#### `includes/helpers-shared-rules.php` — 2 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_shared_rules` | `function sgs_shared_rules( string $prefix, callable $css_for, string $seed = '' ): array` | Mint the shared class for a group of rules and fence the rules for `sgs_style_tags()`. | no markup |
| `sgs_style_tags` | `function sgs_style_tags( string $css, string $id = '' ): string` | Turn a block's CSS string into `<style>` tags, one for each fenced shared group and one for each stretch of the block's own CSS between… | tags style |

#### `includes/helpers-site-info-binding.php` — 2 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_bound_site_info_key` | `function sgs_bound_site_info_key( $block, string $attr ): ?string` | The Site Info key an attribute is bound to through the `sgs/site-info` source, or null. | no markup |
| `sgs_bound_site_info_is_empty` | `function sgs_bound_site_info_is_empty( $block, string $attr ): bool` | True when an attribute is bound to Site Info and that key makes no link (a link attribute) or holds no value. | no markup |

#### `includes/helpers-site-info-items.php` — 5 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_site_info_item_sources` | `function sgs_site_info_item_sources(): array` | The Site Info sources an icon-list item can take its text from. | no markup |
| `sgs_site_info_hours_groups` | `function sgs_site_info_hours_groups( bool $show_closed = false, string $closed_label = '', bool $long_names =…` | Opening hours with consecutive days that share the same hours folded into one group, e.g. Mon to Sat all "9.30-17.30" is one group. A day… | no markup |
| `sgs_site_info_hours_day_text` | `function sgs_site_info_hours_day_text( array $group, bool $long_names = false ): string` | The day span of one hours group: "Mon" for a single day, "Mon–Sat" for a run; with $long_names (a group built with full day names) a run… | no markup |
| `sgs_site_info_hours_text` | `function sgs_site_info_hours_text(): string` | Opening hours as one plain line, e.g. "Mon–Sat 9.30-17.30; Sun 10-14". '' when no day has hours. | no markup |
| `sgs_site_info_item` | `function sgs_site_info_item( string $source, bool $link = false ): ?array` | One Site Info detail as escaped HTML text plus the link it makes, formatted as sgs/business-info formats it. | no markup |

#### `includes/helpers-slider-nav.php` — 10 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_slider_nav_placements` | `function sgs_slider_nav_placements(): array` | The arrow placements, the first being the default. | no markup |
| `sgs_slider_nav_paginations` | `function sgs_slider_nav_paginations(): array` | The progress indicators, the first being the default. | no markup |
| `sgs_slider_nav_normalise` | `function sgs_slider_nav_normalise( $value, array $allowed ): string` | A stored value when it is one of the allowed ones, otherwise the default (the first). | no markup |
| `sgs_slider_nav_classes` | `function sgs_slider_nav_classes( string $placement, string $pagination ): array` | The generic wrapper classes for a placement and a progress indicator. | no markup |
| `sgs_slider_nav_directives` | `function sgs_slider_nav_directives( array $directives ): string` | Interactivity directives as attribute markup. Only `data-wp-*` names pass; values are escaped. | no markup |
| `sgs_slider_nav_arrow_html` | `function sgs_slider_nav_arrow_html( string $direction, string $block, string $label, array $directives )…` | One arrow button: the block's own element classes beside the generic ones. | tags button, path, svg; aria aria-hidden, aria-label |
| `sgs_slider_nav_dots_html` | `function sgs_slider_nav_dots_html( int $count, string $block, string $label, string $dot_label, array…` | The dots: one button per item, the first marked current. | tags button, div; roles tab, tablist; aria aria-current, aria-label, aria-selected |
| `sgs_slider_nav_render` | `function sgs_slider_nav_render( array $args ): string` | The whole navigation: rail, arrows, leading slot and dots, in reading order for the placement. | tags button, div, path, svg; roles tab, tablist; aria aria-current, aria-hidden, aria-label, aria-selected |
| `sgs_slider_nav_enqueue_style` | `function sgs_slider_nav_enqueue_style(): void` | Enqueue the shared stylesheet. Called by a slider block's render when its navigation renders. | no markup |
| `sgs_slider_nav_editor_assets` | `function sgs_slider_nav_editor_assets(): void` | Editor: the canvas preview is a server render, which never runs the page's enqueue, so the stylesheet is always loaded into the editor… | no markup |

#### `includes/helpers-stars.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_render_stars` | `function sgs_render_stars( float $rating, int $best_rating = 5, int $size = 20, string $colour_css =…` | Render inline SVG star icons for a given rating value. | tags defs, linearGradient, polygon, span, stop, svg; aria aria-hidden |

#### `includes/helpers-state-motion-model.php` — 6 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_state_motion_layer` | `function sgs_state_motion_layer( $motion, string $part ): ?array` | One part's entrance layer (`elements.<part>.entrance.base`) from a block's `sgsMotion` attribute. | no markup |
| `sgs_state_motion_state_of` | `function sgs_state_motion_state_of( ?array $layer ): string` | The state a layer plays on: its `state` when the trigger is `state`, else ''. | no markup |
| `sgs_cart_count_pop_mode` | `function sgs_cart_count_pop_mode( array $attributes ): ?string` | The cart count pop's mode when the badge part holds an Entrance layer. | no markup |
| `sgs_nav_bar_burger_morph_timing` | `function sgs_nav_bar_burger_morph_timing( array $attributes ): array` | The burger morph's speed and easing from the layer on the `burger` part. | no markup |
| `sgs_nav_bar_burger_morph_vars` | `function sgs_nav_bar_burger_morph_vars( array $attributes ): string` | The burger morph's custom-property declarations from the burger layer's timing. | no markup |
| `sgs_accordion_icon_turn_on_model` | `function sgs_accordion_icon_turn_on_model( $motion ): bool` | Whether the accordion's turning-icon part holds a `state` entrance on `expanded` (the icon turn is on the model). | no markup |

#### `includes/helpers-stretched-link.php` — 3 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_stretched_link_active` | `function sgs_stretched_link_active( array $attributes ): bool` | Whether the operator has turned the whole-block link on. | no markup |
| `sgs_stretched_link_apply` | `function sgs_stretched_link_apply( $block, string $url, string $label = '' ): bool` | Hand a render-time URL to the `blockLink` extension. | no markup |
| `sgs_stretched_link_handover` | `function sgs_stretched_link_handover( $block, array $attributes, string $url, string $label = '' ): bool` | The whole decision in one call: is the toggle on, and did the handover succeed? | no markup |

#### `includes/helpers-surface-ground.php` — 3 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_surface_saturate_value` | `function sgs_surface_saturate_value( $raw )` | A whole-number saturate percentage, 0 to 500, or null when nothing is set. | no markup |
| `sgs_surface_backdrop_decls` | `function sgs_surface_backdrop_decls( $blur, $saturate = null ): array` | Declarations (no trailing semicolons) for the backdrop filter. | no markup |
| `sgs_surface_fill_alpha` | `function sgs_surface_fill_alpha( $fill, $opacity ): string` | A fill colour mixed with transparency, or '' when it cannot be done. | no markup |

#### `includes/helpers-surface-tone.php` — 3 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_surface_tone` | `function sgs_surface_tone( array $layers ): string` | Judge what a composed surface looks like from its painted layers, top-down. | no markup |
| `sgs_surface_unstack_gradients` | `function sgs_surface_unstack_gradients( array $layers ): array` | Each gradient layer whose value stacks several gradients, as one layer per gradient, top first. The last (bottom) one keeps the layer's… | no markup |
| `sgs_surface_tone_class` | `function sgs_surface_tone_class( array $layers ): string` | The `sgs-on-dark` / `sgs-on-light` marker class for a composed surface, enqueuing the dark-shadow stylesheet when the surface is dark. | no markup |

#### `includes/helpers-svg-document.php` — 8 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_svg_document_allowed_tags` | `function sgs_svg_document_allowed_tags(): array` | The whole-file allowlist: the shared inline list plus <style>, the SMIL animation elements (animate's full attribute set, set… | aria aria-hidden, aria-label |
| `sgs_svg_link_is_safe` | `function sgs_svg_link_is_safe( string $value ): bool` | Whether a link target stays inside the file: a #fragment or a raster data:image URI. | no markup |
| `sgs_svg_css_problem` | `function sgs_svg_css_problem( string $css ): string` | \/` are caught. | no markup |
| `sgs_svg_script_url_problem` | `function sgs_svg_script_url_problem( string $value ): string` | Why a decoded value holds a script URL, or ''. Whitespace and control characters are removed first, so `java\tscript:` and `JaVaScRiPt :`… | no markup |
| `sgs_svg_attribute_problem` | `function sgs_svg_attribute_problem( string $element, DOMAttr $attr ): string` | Why one attribute makes the file unsafe, or ''. | no markup |
| `sgs_svg_document_copy` | `function sgs_svg_document_copy( DOMNode $source, DOMElement $target, DOMDocument $out, array $allowed )…` | Copy `$source`'s children into `$target` (in `$out`) through the allowlist. | tags foreignObject, style; from a variable: aria, role, tag |
| `sgs_svg_parse_problem` | `function sgs_svg_parse_problem( string $markup ): string` | Why a file cannot be used as an SVG at all, or '': it is not UTF-8 (a UTF-16 or UTF-32 file, a declared other encoding), holds any DOCTYPE… | tags svg |
| `sgs_svg_sanitise_document` | `function sgs_svg_sanitise_document( string $markup ): array` | Make a whole SVG file safe, or say why it cannot be. | tags foreignObject, style, svg; aria aria-hidden, aria-label; from a variable: aria, role, tag |

#### `includes/helpers-svg-gradient.php` — 4 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_svg_stroke_gradient` | `function sgs_svg_stroke_gradient( string $gradient_css, string $id, string $target = 'stroke' ): array` | Convert a validated CSS gradient string into SVG gradient-def markup plus the CSS declaration that paints an icon's stroke with it. | tags defs, linearGradient, radialGradient, stop |
| `sgs_svg_inject_defs` | `function sgs_svg_inject_defs( string $svg_markup, string $defs ): string` | Inject an SVG gradient <defs> block as the first child of an SVG's opening tag. `<defs>` never paints on its own (SVG spec) so this is safe… | no markup |
| `sgs_icon_gradient_css` | `function sgs_icon_gradient_css( string $icon_source, string $gradient_css, string $unique_id, string…` | Icon gradient composer — the ONE call site every icon-source-aware block (`sgs/icon`, `sgs/social-icons`' group glyph gradient, and… | tags defs, linearGradient, radialGradient, stop |
| `sgs_icon_gradient_states_css` | `function sgs_icon_gradient_states_css( string $icon_source, string $base_gradient, string $hover_gradient…` | Resolve BOTH resting + hover icon gradient state in one call and return ready-to-append scoped-CSS rules plus each state's <defs> markup. | tags defs, linearGradient, radialGradient, stop |

#### `includes/helpers-svg-inline-attachment.php` — 2 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_svg_inline_attachment` | `function sgs_svg_inline_attachment( int $attachment_id ): string` | The attachment's sanitised SVG markup, or '' when it is not an SVG file or the file is refused. | tags foreignObject, style, svg; aria aria-hidden, aria-label; from a variable: aria, role, tag |
| `sgs_svg_inline_root_attributes` | `function sgs_svg_inline_root_attributes( string $svg, array $attrs ): string` | Put attributes on the root <svg> of sanitised markup, ahead of the file's own (the first of a repeated attribute wins in HTML, so these… | tags svg |

#### `includes/helpers-svg-instance-scope.php` — 9 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_svg_scope_instance` | `function sgs_svg_scope_instance( string $svg, string $scope ): string` | Scope sanitised SVG markup to one instance. | no markup |
| `sgs_svg_scope_prefix` | `function sgs_svg_scope_prefix( string $root ): string` | The name prefix an instance gives its keyframes: its root selector without punctuation. | no markup |
| `sgs_svg_scope_css_urls` | `function sgs_svg_scope_css_urls( string $value, array $ids ): string` | Point every url(#id) at the renamed id. | no markup |
| `sgs_svg_scope_animation_names` | `function sgs_svg_scope_animation_names( string $decls, array $frames ): string` | Rename the file's keyframes inside every animation and animation-name declaration of a declaration block. | no markup |
| `sgs_svg_scope_selector` | `function sgs_svg_scope_selector( string $selector, string $root, array $ids ): string` | Limit one selector to the instance root's subtree, keeping its specificity, or '' when it cannot be limited. A selector that starts with… | no markup |
| `sgs_svg_scope_has_block` | `function sgs_svg_scope_has_block( string $decls ): bool` | Whether a declaration list holds a nested block (a nested rule or at-rule). | no markup |
| `sgs_svg_scope_rules` | `function sgs_svg_scope_rules( string $css, string $root, array $ids, array $frames ): string` | Scope comment-free CSS: qualified rules limited to the root, @media and @supports recursed, @keyframes (and its vendor forms) renamed with… | no markup |
| `sgs_svg_scope_verify` | `function sgs_svg_scope_verify( string $css, string $root ): bool` | Read scoped CSS again and confirm every top-level item is a clean rule whose every selector starts with the root scope, a @keyframes named… | no markup |
| `sgs_svg_scope_css` | `function sgs_svg_scope_css( string $css, string $root, array $ids, array $frames ): string` | Scope a <style> element's CSS to the instance root, or return '' when the scoped result cannot be confirmed. | no markup |

#### `includes/helpers-svg-kses.php` — 2 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_svg_kses_allowed_tags` | `function sgs_svg_kses_allowed_tags(): array` | Returns the wp_kses allowed-tags array for sanitising inline SVG markup. | aria aria-hidden, aria-label |
| `sgs_allowed_svg_tags` | `function sgs_allowed_svg_tags(): array` | The SGS inline-SVG allow-list for `wp_kses()`. | aria aria-hidden, aria-label |

#### `includes/helpers-svg-parts.php` — 3 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_svg_part_has_entrance` | `function sgs_svg_part_has_entrance( array $item ): bool` | Whether a cleaned part has an entrance (a from-state, a drawn stroke or a staged end look), as opposed to only a loop or a hover. | no markup |
| `sgs_svg_parts_hide_css` | `function sgs_svg_parts_hide_css(): string` | The pre-arm rule: the inline SVG of a gated parts document is hidden from first paint until src/shared/svg-parts/ svg-parts.js sets… | no markup |
| `sgs_svg_parts_data` | `function sgs_svg_parts_data( $parts, string $trigger = 'visible', $cooldown = 1400 ): string` | The `data-sgs-svg-parts` JSON for a block's stored parts. | tags style |

#### `includes/helpers-svg-scope-css-reader.php` — 5 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_svg_scope_scan` | `function sgs_svg_scope_scan( string $css, int $i, bool $body ): array` | Walk comment-free CSS from `$i` the way the browser's tokenizer does and stop at a boundary. A string ends at its quote or an unescaped… | no markup |
| `sgs_svg_scope_strip_comments` | `function sgs_svg_scope_strip_comments( string $css ): string` | Normalise newlines and replace every comment outside a string with a space (an unclosed one runs to the end). | no markup |
| `sgs_svg_scope_items` | `function sgs_svg_scope_items( string $css ): array` | Split comment-free CSS into its top-level items: a block (prelude and body) or a `;` statement (body null). | no markup |
| `sgs_svg_scope_find_top_level` | `function sgs_svg_scope_find_top_level( string $text, int $i, string $chars ): ?int` | Offset of the first of `$chars` outside strings, escapes, parentheses and brackets, from `$i`, or null. | no markup |
| `sgs_svg_scope_split` | `function sgs_svg_scope_split( string $text ): array` | Split a selector list on its top-level commas. | no markup |

#### `includes/helpers-svg-trust.php` — 5 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_svg_trust_intent` | `function sgs_svg_trust_intent( string $hash = '', int $user = 0 ): array` | This request's trust intents: sha256 of a trusted upload's final tmp file => the uploading user ID. | no markup |
| `sgs_svg_trusted_prepare` | `function sgs_svg_trusted_prepare( string $raw ): array` | A trusted upload's markup: refused when it holds an internal subset or entities (in any encoding) or is not an SVG document. A plain… | tags svg |
| `sgs_svg_trust_mark` | `function sgs_svg_trust_mark( $attachment_id ): void` | Store the trust mark on a new SVG attachment whose file this request's trusted upload produced. | no markup |
| `sgs_svg_attachment_is_trusted` | `function sgs_svg_attachment_is_trusted( int $attachment_id, string $raw ): bool` | Whether the attachment's file may print as uploaded: the mark holds both keys, its hash matches the file's current contents, and the… | no markup |
| `sgs_svg_trusted_inline_markup` | `function sgs_svg_trusted_inline_markup( string $raw ): string` | A trusted file's markup for inline printing: without the XML declaration, DOCTYPE and leading comments, so it starts with <svg>. '' when it… | no markup |

#### `includes/helpers-text-shadow.php` — 2 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_text_shadow_value` | `function sgs_text_shadow_value( ?string $shape, ?string $colour ): string` | Compose a stored text shadow (shape text + colour text) into a CSS `text-shadow` value. | no markup |
| `sgs_font_variant_numeric_value` | `function sgs_font_variant_numeric_value( $raw ): string` | Validate a stored number style against the allowlist the editor offers. | no markup |

#### `includes/helpers-tier-queries.php` — 2 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_tier_media_queries` | `function sgs_tier_media_queries( array $tiers, string $extra = '' ): array` | The exact media condition for each named tier (desktop >= 1024, tablet 768 to 1023, mobile <= 767), each optionally narrowed by `$extra`. | no markup |
| `sgs_tier_exact_media_css` | `function sgs_tier_exact_media_css( array $tiers, string $rules, string $extra = '' ): string` | Wrap `$rules` so they apply at exactly the given tiers, with no cascade into other tiers. All three tiers and no extra condition: no… | no markup |

#### `includes/helpers-tiered-border.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_tiered_border_specs` | `function sgs_tiered_border_specs( $raw, string $prefix = 'border' ): array` | Responsive property specs for sgs_emit_responsive_css(): width a CSS length, style one of the nine sgs_border_style_allowed() keywords… | no markup |

#### `includes/helpers-timeline-switch.php` — 5 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_timeline_switch_width` | `function sgs_timeline_switch_width( $attributes )` | The switch width a timeline sets: a whole number of pixels, or 0 when it keeps the stylesheet's 768. | no markup |
| `sgs_timeline_switch_template` | `function sgs_timeline_switch_template( $path = null )` | The compiled template, read once per request; '' when the build has not produced it. | no markup |
| `sgs_timeline_switch_css` | `function sgs_timeline_switch_css( $scope_class, $width, $template = null )` | The template filled in for one instance: the wide form from `$width`, the narrow form below it, scoped to the instance. | no markup |
| `sgs_timeline_switch_editor_data` | `function sgs_timeline_switch_editor_data( $template = null )` | What the block editor needs to print the same switch rules on its canvas: the compiled template and the sentinels in it… | no markup |
| `sgs_timeline_switch_enqueue_editor_data` | `function sgs_timeline_switch_enqueue_editor_data()` | Publish the switch data to the block editor (`window.sgsBlocksData.timelineSwitch`), on the handle every block script shares. | no markup |

#### `includes/helpers-toc.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_toc_heading_label` | `function sgs_toc_heading_label( array $block, string $text ): string` | The words the table of contents lists for a parsed heading block: an sgs/heading's `tocLabel` (the shorter words set under "Label in table… | no markup |

#### `includes/helpers-tokens.php` — 37 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_attr_has_value` | `function sgs_attr_has_value( $val ): bool` | Determine whether an attribute value is meaningfully set. | no markup |
| `sgs_css_value_has_breakout` | `function sgs_css_value_has_breakout( string $value ): bool` | True when a CSS VALUE contains a declaration/rule-breakout or URL-fetch token and must not be emitted into a scoped `<style>` element. | no markup |
| `sgs_is_css_colour` | `function sgs_is_css_colour( string $value ): bool` | Determine whether a value is a direct CSS colour rather than a design token slug. | no markup |
| `sgs_functional_colour_to_hex` | `function sgs_functional_colour_to_hex( string $value ): string` | Normalise a functional-colour notation — rgb()/rgba()/hsl()/hsla() — to a hex string (6-digit, or 8-digit `#RRGGBBAA` when an alpha < 1 is… | no markup |
| `sgs_rgb_to_hex` | `function sgs_rgb_to_hex( array $rgb, string $alpha_tok = '' ): string` | Build a hex string from an RGB triple (each 0-255) + an optional CSS alpha token (0-1 float or a percentage). Emits 8-digit `#RRGGBBAA`… | no markup |
| `sgs_css_num_or_pct` | `function sgs_css_num_or_pct( string $tok, float $pct_base ): float` | Resolve a CSS number-or-percentage token. A percentage is taken as a fraction of `$pct_base`; a bare number is returned as-is. | no markup |
| `sgs_linear_srgb_to_255` | `function sgs_linear_srgb_to_255( float $c ): int` | Gamma-encode a linear-sRGB channel (0-1) to a clamped 0-255 byte. | no markup |
| `sgs_hwb_to_rgb` | `function sgs_hwb_to_rgb( float $h, float $w, float $b ): array` | CSS Color 4 hwb() → RGB (each 0-255). H degrees, W/B percent (0-100). | no markup |
| `sgs_oklab_to_rgb` | `function sgs_oklab_to_rgb( float $lightness, float $a, float $b ): array` | OKLab → sRGB (each 0-255). Björn Ottosson's canonical matrices. | no markup |
| `sgs_lab_to_rgb` | `function sgs_lab_to_rgb( float $lightness, float $a, float $b ): array` | CIE Lab (D50) → sRGB (each 0-255) — via XYZ(D50) → linear sRGB with the CSS Color 4 Bradford-adapted D50→D65 matrix. | no markup |
| `sgs_normalise_css_functional_colours` | `function sgs_normalise_css_functional_colours( string $value ): string` | Normalise EVERY functional-colour occurrence (rgb/rgba/hsl/hsla) EMBEDDED in a compound CSS value string to hex — e.g. a box-shadow `0 2px… | no markup |
| `sgs_css_channel_to_255` | `function sgs_css_channel_to_255( string $tok ): int` | Convert an rgb() channel token (0-255 integer or a percentage) to 0-255. | no markup |
| `sgs_css_alpha_to_255` | `function sgs_css_alpha_to_255( string $tok ): int` | Convert a CSS alpha token (0-1 float or a percentage) to a 0-255 byte. | no markup |
| `sgs_hsl_to_rgb` | `function sgs_hsl_to_rgb( float $h, float $s, float $l ): array` | Convert HSL to RGB (each 0-255). H in degrees, S/L in percent (0-100). | no markup |
| `sgs_colour_value` | `function sgs_colour_value( ?string $slug_or_value ): string` | Resolve a colour attribute value to a CSS colour string. | no markup |
| `sgs_shadow_value` | `function sgs_shadow_value( ?string $slug_or_value ): string` | Resolve a shadow attribute value to a CSS box-shadow string. | no markup |
| `sgs_shadow_value_composed` | `function sgs_shadow_value_composed( ?string $shape, ?string $colour ): string` | Compose a shadow SHAPE (offset-x/offset-y/blur/spread + optional `inset`, no embedded colour — `ShadowControl`'s stored value under the… | no markup |
| `sgs_css_gradient_value` | `function sgs_css_gradient_value( ?string $value ): string` | Validate a CSS gradient value for safe emission into a scoped rule / custom property. | no markup |
| `sgs_background_paint_value` | `function sgs_background_paint_value( ?string $colour, ?string $gradient ): array` | Resolve a colour attribute + its sibling gradient attribute to the correct `background-*` CSS declaration — Builder 1 of the universal… | no markup |
| `sgs_background_paint_decl` | `function sgs_background_paint_decl( ?string $colour, ?string $gradient ): string` | Convenience wrapper around sgs_background_paint_value() that returns the full CSS declaration string (`property:value`, no trailing… | no markup |
| `sgs_block_background_layer_css` | `function sgs_block_background_layer_css( string $selector, string $paint_decl, string $hover_paint_decl = ''…` | Move a block's own BLOCK BACKGROUND paint off the element itself onto a `::after` pseudo-element layer, so a sibling text-gradient… | no markup |
| `sgs_custom_property_gradient_decls` | `function sgs_custom_property_gradient_decls( string $var_name, string $flat, string $gradient, string…` | Gradient sibling for a colour-valued custom property that has NO stable CSS selector of its own to hang a direct scoped rule on (the shape… | no markup |
| `sgs_gradient_overlay_attr` | `function sgs_gradient_overlay_attr( string $base, string $part = 'gradient' ): string` | Derive ONE of a gradient-overlay family's attribute names from its base. | no markup |
| `sgs_gradient_overlay_attr_map` | `function sgs_gradient_overlay_attr_map( string $base, ?string $solid = null ): array` | The attribute-key map for a gradient-overlay family. | no markup |
| `sgs_overlay_decls` | `function sgs_overlay_decls( ?string $colour, ?string $gradient, $opacity = null, ?string $blend_mode = null…` | Resolve an overlay LAYER's complete CSS declaration set — colour/gradient paint plus its own opacity (2026-08-21) plus its own blend mode… | no markup |
| `sgs_text_colour_decl` | `function sgs_text_colour_decl( ?string $value, bool $localise = false, string $align = '' ): string` | Resolve a text-colour attribute (flat colour OR gradient string single-attribute storage) into a bare CSS declaration fragment — no… | no markup |
| `sgs_text_gradient_box_decls` | `function sgs_text_gradient_box_decls( string $align = '' ): string` | Declarations that make a text-gradient element paint its own full gradient over its own text. | no markup |
| `sgs_text_colour_gradient_fallback_rule` | `function sgs_text_colour_gradient_fallback_rule( string $selector, ?string $value ): string` | The `@supports not (background-clip: text)` fallback rule that MUST accompany `sgs_text_colour_decl()` whenever its input was a gradient (a… | no markup |
| `sgs_gradient_first_stop` | `function sgs_gradient_first_stop( string $gradient ): string` | The first colour stop of an already-validated gradient string. | no markup |
| `sgs_text_solid_colour` | `function sgs_text_solid_colour( ?string $value, ?string $flat = '' ): string` | The one solid colour that stands for a text colour value, for the parts of an element that are not text. | no markup |
| `sgs_text_colour_child_rules` | `function sgs_text_colour_child_rules( string $root_sel, array $child_suffixes, string $normal_value, string…` | Rules that carry a block's text colour (resting and hover, flat or gradient) onto the text elements inside it that paint their own `color`. | no markup |
| `sgs_resolve_text_colour_or_gradient` | `function sgs_resolve_text_colour_or_gradient( ?string $flat_value, ?string $gradient_value ): string` | Resolve which of a text-colour attribute's two SIBLING values should be used — the flat colour attribute, or its `{attr}Gradient` sibling. | no markup |
| `sgs_border_ring_geometry` | `function sgs_border_ring_geometry( $width ): array` | The `margin` and `padding` a gradient ring uses to sit exactly over the border it replaces. | no markup |
| `sgs_border_gradient_css` | `function sgs_border_gradient_css( string $selector, string $normal_paint, ?string $hover_paint = null, $width…` | Universal masked-`::before` gradient-border emitter (border builder, 2026-08-16). `border-color` cannot legally hold a CSS gradient — the… | no markup |
| `sgs_emit_state_colour_css` | `function sgs_emit_state_colour_css( string $selector, array $decls_normal, array $decls_hover, array…` | Universal per-instance hover/focus-visible colour-state emitter. | no markup |
| `sgs_font_size_value` | `function sgs_font_size_value( ?string $slug_or_value ): string` | Resolve a font-size attribute value to a CSS font-size string. | no markup |
| `sgs_transition_vars` | `function sgs_transition_vars( array $attributes ): array` | Build CSS custom properties for transition duration and easing. | no markup |

#### `includes/helpers-trust-bar-grid.php` — 5 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_trust_bar_template_count` | `function sgs_trust_bar_template_count( string $template ): ?int` | The column count a `grid-template-columns` value states, when it is a plain `repeat(N, ...)`. | no markup |
| `sgs_trust_bar_tier_columns` | `function sgs_trust_bar_tier_columns( array $attributes, array $authored_columns = array() ): array` | The column count the grid draws at each device. | no markup |
| `sgs_trust_bar_column_gap` | `function sgs_trust_bar_column_gap( string $gap ): string` | The column part of a gap value: the second length of a "row column" pair, else the value itself. | no markup |
| `sgs_trust_bar_nth` | `function sgs_trust_bar_nth( int $columns, int $first ): string` | An `an+b` expression that picks the badges at the end of each row (or the one after it). | no markup |
| `sgs_trust_bar_grid_css` | `function sgs_trust_bar_grid_css( array $attributes, string $uid_scope, array $tier_columns, int $offset…` | Scoped CSS for a grid bar's separators and its centred last row. | no markup |

#### `includes/helpers-trust-bar-item.php` — 13 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_trust_bar_finite_number` | `function sgs_trust_bar_finite_number( $raw ): bool` | Whether a stored value is a usable number: numeric AND finite. | no markup |
| `sgs_trust_bar_icon_stroke_width` | `function sgs_trust_bar_icon_stroke_width( $raw ): float` | Normalise `iconStrokeWidth`. | no markup |
| `sgs_trust_bar_icon_bare_size` | `function sgs_trust_bar_icon_bare_size( $raw ): int` | Normalise `iconBareSize` (px). | no markup |
| `sgs_trust_bar_number` | `function sgs_trust_bar_number( float $value ): string` | Format a float for CSS without a locale decimal separator or trailing zeros. | no markup |
| `sgs_trust_bar_icon_style_vars` | `function sgs_trust_bar_icon_style_vars( array $attributes, string $badge_style ): array` | CSS custom-property declarations for the icon variants, for the wrapper's scoped rule. | no markup |
| `sgs_trust_bar_icon_stroke_force_css` | `function sgs_trust_bar_icon_stroke_force_css( array $attributes, string $badge_style, string $uid_scope )…` | Make a non-default stroke width reach every drawn element inside the icon. | no markup |
| `sgs_trust_bar_scrub_spacing` | `function sgs_trust_bar_scrub_spacing( $value, int $depth )` | Drop everything from a spacing value that cannot become a CSS length. | no markup |
| `sgs_trust_bar_library_icon_svg` | `function sgs_trust_bar_library_icon_svg( string $slug ): string` | SVG for an icon slug (Lucide, WordPress or SGS library), sanitised for output. | tags circle, ellipse, line, path, polygon, polyline, rect, svg; aria aria-hidden, aria-label |
| `sgs_trust_bar_item_css` | `function sgs_trust_bar_item_css( array $attributes, string $root_sel ): string` | Scoped CSS for the badge item's own spacing: `itemGap` (icon to label) and `itemPadding`, both responsive tier objects. | no markup |
| `sgs_trust_bar_separator_glyph` | `function sgs_trust_bar_separator_glyph( array $attributes ): string` | The separator glyph the bar prints between its badges, in every badge style. | no markup |
| `sgs_trust_bar_separator_html` | `function sgs_trust_bar_separator_html( string $glyph, bool $in_cell = false ): string` | The separator element for one badge. | tags span; aria aria-hidden |
| `sgs_trust_bar_separator_css` | `function sgs_trust_bar_separator_css( array $attributes, string $uid_scope ): string` | Scoped CSS for the separator's colour. Unset takes the bar's text colour (the separator inherits it). | no markup |
| `sgs_trust_bar_text_badge_css` | `function sgs_trust_bar_text_badge_css( array $attributes, string $badge_style, string $root_sel ): string` | Scoped CSS for the text-only badge's own look (fill, border and corner radius). Every value is unset by default: an unset one prints… | no markup |

#### `includes/helpers-typed-price.php` — 1 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_typed_price_to_pence` | `function sgs_typed_price_to_pence( string $text, string $decimal = '.', string $thousand = ',', string…` | Read typed text such as "25", "£1,250.50" or "12,50" as pence. | no markup |

#### `includes/helpers-typography.php` — 9 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_typography_members` | `function sgs_typography_members( array $attributes, string $prefix, array $members ): array` | The attributes of some members of a typography group only, for a part whose other members (its size, or a family) another rule already… | no markup |
| `sgs_typography_attr` | `function sgs_typography_attr( $prefix, $base )` | Build a prefixed attribute key. '' + 'FontSize' → 'fontSize'; 'label' + 'FontSize' → 'labelFontSize'. | no markup |
| `sgs_font_family_sanitise` | `function sgs_font_family_sanitise( $value ): string` | Sanitise a font-family value for safe CSS interpolation. | no markup |
| `sgs_font_family_preset_slugs` | `function sgs_font_family_preset_slugs(): array` | Slugs of every font-family preset the site defines (theme, custom and default origins), cached per request. | no markup |
| `sgs_object_attr_keys` | `function sgs_object_attr_keys( $block ): array` | The attribute keys a block declares as `type: object` in its block.json. | no markup |
| `sgs_text_align_tier_css` | `function sgs_text_align_tier_css( string $selector, $value, array $opts = array(), bool $with_text_align =…` | Scoped CSS for a block's own per-breakpoint text alignment: `text-align` plus the custom property `--sgs-text-justify`, which places a flex… | no markup |
| `sgs_typography_css_rule` | `function sgs_typography_css_rule( array $attributes, $prefix, $selector, $indent_sibling_selector = ''…` | Build a scoped typography CSS rule string (base + responsive) for one element. The caller wraps the return value in a single <style> tag. | no markup |
| `sgs_link_colour_css` | `function sgs_link_colour_css( array $attributes, $prefix, $selector )` | Two-state, flat-or-gradient LINK colour for a RichText field whose `allowedFormats` permits `core/link` — a linked selection and the… | no markup |
| `sgs_link_weight_css` | `function sgs_link_weight_css( array $attributes, $attr, $selector )` | CSS for the font weight of the links inside a text field. | no markup |

#### `includes/helpers-value-ladder.php` — 3 function(s)

| Function | Signature | Purpose | Prints |
|---|---|---|---|
| `sgs_saving_display` | `function sgs_saving_display( int $anchor_per_unit_pence, int $pack_per_unit_pence, string $framing_mode, bool…` | Plain-text saving label for one row of the comparative value ladder (Spec 27 Part 2 P1). | no markup |
| `sgs_value_ladder` | `function sgs_value_ladder( array $combos, ?int $base_pence, string $framing_mode, bool $decoy_enabled, string…` | Build a sorted, deduplicated comparative value ladder for a product's combos (Spec 27 Part 2 P1). | calls wc_price |
| `sgs_value_ladder_markup` | `function sgs_value_ladder_markup( string $wrapper_class, array $rows, int $default_pack, bool $decoy_enabled…` | Markup for the comparative value ladder: one <ul> of pack rows (Spec 27 Part 2 P1). | tags li, span, ul; aria aria-current, aria-label |

**128 files, 663 functions.** Regenerate with `python plugins/sgs-blocks/scripts/generate-helper-catalogue.py`.

### JS shared editor components — `src/components/*.js`

One row per file (top-level only, not sub-directories, except the dedicated `media/atoms/` table below). Purpose is the file's own top-of-file JSDoc/comment header — **UNDOCUMENTED** when absent.

| File | Exports | Purpose |
|---|---|---|
| `AuthoredText.js` | `AuthoredText (default)` | AuthoredText — the editor canvas's print of a typed rich value (a setting edited with `SgsFreeTextField type="rich"`), the twin… |
| `BooleanResponsiveControl.js` | `BooleanResponsiveControl (default)` | BooleanResponsiveControl — a single ToggleControl on Desktop, a 3-way Inherit/On/Off switch on Tablet/Mobile, driven by the… |
| `BorderSidesSwitch.js` | `BorderSidesSwitch (default)` | BorderSidesSwitch: the linked/unlinked sides toggle for a border's style and colour, drawn as the width's own |
| `BorderStyleControl.js` | `BorderStyleControl (default)`, `ICON_BORDER_STYLES`, `ALL_BORDER_STYLES` | BorderStyleControl — thin SGS wrapper matching WP core's native `BorderControlStylePicker` exactly (Bean-directed, 2026-08-19). |
| `BuiltinButtonPanel.js` | `BuiltinButtonPanel (default)`, `builtinButtonAttrName`, `builtinButtonAttrKeys`… | The built-in button kit's editor panel mount. |
| `CarouselArrowPlacement.js` | `CarouselArrowPlacementItems (default)` | Where a carousel's previous and next arrows sit: the inspector items for `arrowPlacement`, `arrowHeaderGap`, `arrowHeaderSpacing`… |
| `CarouselArrowsRowPreview.js` | `CarouselArrowsRowPreview (default)` | The carousel package's header arrows row (`arrowPlacement: header`) on the editor canvas: the two arrows, inert, in one row above… |
| `CarouselControls.js` | `CarouselControls (default)`, `carouselControlsAttrKeys`, `carouselControlsColourRows` | The carousel controls mount: one component for a slider block's arrows (and its pause button) and its dots. |
| `CarouselDotsPanel.js` | `CarouselDotsPanel (default)`, `carouselDotsAttrName`, `carouselDotsAttrKeys`… | The carousel dots kit's editor panel mount. |
| `CloseIconControls.js` | `CloseIconControls (default)`, `CloseIconSizeControl`, `CloseIconStrokeControl`… | CloseIconControls: the inspector controls for the shared close-button set (includes/helpers-close-icon.php). |
| `CloseOffsetControl.js` | `CloseOffsetControl (default)`, `closeOffsetAt`, `closeOffsetTransform` | CloseOffsetControl: the inspector control for the shared close-offset shape (includes/helpers-close-offset.php). |
| `colourRulesCss.js` | `colourRulesCss (default)` | Editor-canvas CSS for flat colour settings: one rule per selector, holding the values that are set. |
| `ColumnShapePicker.js` | `ColumnShapePicker (default)`, `weightsToTrack`, `activeShapeKey`, `ColumnShapePicker` | ColumnShapePicker — pick a column SHAPE by clicking a diagram (FR-37-42). |
| `ControlLabelContext.js` | `ControlLabelContext` | The visible label of the wrapper a control sits in (`ResponsiveOverride`). A control mounted without its own label takes this as… |
| `DateTimePickerField.js` | `DateTimePickerField (default)` | DateTimePickerField — the SGS standard DATE control (golden-controls.json goldens/input.json `date` row, Bean-approved live… |
| `DesignTokenPicker.js` | `DesignTokenPicker (default)`, `resolveColourToken` | Colour picker that reads the active theme.json palette. |
| `DisabledRow.js` | `DisabledRow (default)` | DisabledRow: one control row that greys out with a plain reason (the pattern `sgs/media`'s border panel introduced: Style and… |
| `DrawerPreviewToggle.js` | `useDrawerPreviewToggle (default)` | Editor-only "Preview drawer open" state shared by the blocks that own a drawer |
| `FieldLabelLayoutPanel.js` | `FieldLabelLayoutPanel (default)` | "Label and headings" panel for SGS form fields: whether the field's label shows or is read only by screen readers, and (for boxes… |
| `FlexWrapControl.js` | `FlexWrapControl (default)` | FlexWrapControl - the "Wrap" choice for a block's row of items (`flexWrap`: '' \| 'nowrap' \| 'wrap'). |
| `form-field-preview.js` | `fieldLabelClasses`, `fieldDefaultValue`, `FieldCounterPreview` | Shared editor-canvas preview bits for the SGS form field blocks (Spec 04 FR-4-4, 4-5, 4-8). |
| `FormFieldAdvancedPanel.js` | `FormFieldAdvancedPanel (default)`, `AUTOCOMPLETE_TOKENS`, `INPUTMODE_OPTIONS` | "Advanced field settings" inspector panel shared by the SGS form field blocks (Spec 04 FR-4-3 to FR-4-8). |
| `FormFieldBoxFill.js` | `FormFieldBoxFill (default)` | A text-like field's own box fill, normal and hover: the colour rows and their editor-canvas preview, mounted by the edit.js of a… |
| `FormFieldLabelLook.js` | `FormFieldLabelLook (default)`, `formFieldLabelAttrKeys` | A single form field's own label look, colour and typography: the "Field label" panel and its editor-canvas preview, mounted by… |
| `GradientCapableColourControl.js` | `GradientCapableColourControl (default)`, `isGradientValue` | GradientCapableColourControl — the text-colour gradient rollout's shared control (Task 1b, "text" builder). |
| `GradientOverlayControl.js` | `GradientOverlayControl (default)`, `gradientOverlayAttrName`, `gradientOverlayAttrKeys` | GradientOverlayControl |
| `hideDuplicateLabels.js` | `markDuplicateLabels`, `useHideDuplicateLabels`, `DUPLICATE_LABEL_CLASS` | Hides, by the visually-hidden technique, the label an inner control draws when it repeats the label its `ResponsiveOverride`… |
| `ImageFallbackControls.js` | `imageFallbackAttrKeys`, `imageFallbackFill`, `imageFallbackColourRow`… | The image fallback controls (`imageFallback`, `imageFallbackColour`): the switch that draws a neutral tile where a picture is… |
| `index.js` | `ResponsiveControl`, `BooleanResponsiveControl`, `ResponsiveOverride`… | export { default as ResponsiveControl } from './ResponsiveControl'; export { default as BooleanResponsiveControl } from… |
| `InheritedBoxContext.js` | `InheritedBoxContext` | What each side or corner of a box takes from a wider device tier, for the box control inside a `ResponsiveOverride`. The override… |
| `KitColourPanel.js` | `KitColourPanel (default)` | KitColourPanel: a kit's own Colour panel, for a block that keeps the kit's colour rows apart. |
| `kitShown.js` | `kitShown (default)`, `kitShown` | kitShown: does a built-in button or carousel dots declaration's feature print on this block right now? |
| `LinkPopoverContent.js` | `LinkPopoverContent`, `TARGET_ENUM_OPTIONS` | LinkPopoverContent — the `<Popover>` primitive of the SGS standard LINK control, and the `Open in` target options.… |
| `LinkPopoverControl.js` | `LinkPopoverField (default)`, `LinkPopoverContent`, `TARGET_ENUM_OPTIONS` | LinkPopoverControl — the SGS standard LINK control (Spec 35 §2 LINK, promoted from `sgs/button`'s pilot 2026-08-13, Bean-approved… |
| `LinkSourcePicker.js` | `LinkSourcePicker (default)`, `linkSourceMode`, `isSiteInfoMode`, `linkSourceLabel`… | LinkSourcePicker — the "Link to" choice inside the shared link popover |
| `LinkUnderlineControl.js` | `LinkUnderlineControl (default)` | LinkUnderlineControl — how the links inside a block's text are underlined. |
| `LogicalAlignControl.js` | `LogicalAlignControl (default)`, `LogicalAlignToolbar` | LogicalAlignControl — the one inspector control for a box's horizontal alignment, stored as the logical values `start \| center… |
| `MediaElementControls.js` | `mediaAttrName`, `mediaAttrType`, `mediaAttrKeys`, `mediaStoredAttrName`, `MEDIA_BASES`… | L1 — media attribute NAMING. The contract every later wave inherits. |
| `MediaElementPanel.js` | `MediaElementPanel (default)`, `declaredKinds` | The media element's panel mount (Spec 49 §9.4). |
| `MediaGalleryPicker.js` | `MediaGalleryPicker (default)` | MediaGalleryPicker — shared bulk multi-select media component for SGS blocks. |
| `MotionPausePreview.js` | `MotionPausePreview (default)` | Editor-canvas twin of the shared pause / play button (includes/helpers-motion-pause.php). |
| `OptionsListControl.js` | `OptionsListControl (default)` | A list of rows the editor adds to and removes from, each row a few free-text fields. |
| `PlacedSuspense.js` | `PlacedSuspense (default)` | PlacedSuspense: a `Suspense` whose late content lands where the JSX puts it, inside an inspector fill. |
| `ProductPickerControl.js` | `ProductPickerControl (default)` | Picks one WooCommerce product for a one-tap add-to-basket button: the cart drawer's empty state (`emptyProductId`) and… |
| `QtyStepperPanel.js` | `QtyStepperPanel (default)`, `qtyStepperAttrKeys` | ResponsiveOverride, SgsBorderControl, SgsLengthControl, TypographyControls, } from '../components'; import { ALL_BORDER_STYLES }… |
| `QuoteMarkPanel.js` | `QuoteMarkPanel (default)`, `quoteMarkAttrKeys`, `quoteMarkPreviewStyle`… | The decorative quote mark group (quoteMarkGlyph, quoteMarkColour, quoteMarkSize, quoteMarkFontWeight, quoteMarkFontFamily) that… |
| `ResponsiveBoxControl.js` | `ResponsiveBoxControl (default)`, `ResponsiveBorderRadiusControl`, `BOX_UNITS`… | ResponsiveBoxControl / ResponsiveBorderRadiusControl — shared responsive box-family editor controls (Box-object interface… |
| `ResponsiveBoxControls.js` | `ResponsiveBoxControls (default)` | ResponsiveBoxControls: the one shared "Spacing" inspector panel (Spec 37 FR-37-16, Spec 49 §9.5). |
| `ResponsiveControl.js` | `ResponsiveControl (default)` | Responsive breakpoint switcher for block sidebar controls. |
| `ResponsiveLengthControl.js` | `ResponsiveLengthControl (default)` | ResponsiveLengthControl — one per-device CSS length under the global device toggle. |
| `ResponsiveOverride.js` | `ResponsiveOverride (default)` | ResponsiveOverride: SGS-owned per-device override control (Spec 37 FR-37-16; display per Spec 49 §9.2). |
| `ResponsiveTriStateControl.js` | `ResponsiveTriStateControl (default)` | ResponsiveTriStateControl — the DP1 tri-state on/off control (Spec 35 T1.2). |
| `RowQuickInsertAppender.js` | `RowQuickInsertAppender (default)` | Promoted quick-insert appender for a freeform row block (site-header-row / site-footer-row). Steering, not gating: the row still… |
| `RowScrollBehaviourControls.js` | `RowScrollBehaviourControls (default)` | RowScrollBehaviourControls — per-row transparent / hide-on-scroll toggles |
| `RowWrapPanel.js` | `RowWrapPanel (default)` | RowWrapPanel - one "Row wrapping" panel holding a block's FlexWrapControl rows, for a block with several rows of items… |
| `SavedPostPicker.js` | `SavedPostPicker (default)` | SavedPostPicker: a searchable picker for posts of one non-public custom post type (sgs_form, sgs_choice_flow, ...). |
| `ScaleAxisControl.js` | `ScaleAxisControl (default)` | ScaleAxisControl — 2-axis (X/Y) proportional scale control with a link/unlink toggle (Spec 35A §F.2.3). |
| `ScrimControls.js` | `ScrimControls (default)`, `scrimColourRow` | ScrimControls: the shared inspector controls for a viewport scrim, the see-through layer that dims the page behind an open… |
| `ScrollbarStyleControl.js` | `ScrollbarStyleControl (default)` | The inspector control for a scrolling area's scrollbar (Spec 02 FR-2-35): default, thin or hidden. |
| `SeparatorAxisRow.js` | `SeparatorAxisRow (default)` | SeparatorAxisRow — one axis of `SgsSeparatorControl`: the per-device thickness beside ONE colour swatch whose popover holds the… |
| `SeparatorsPanel.js` | `SeparatorsPanel (default)` | SeparatorsPanel: the one Inspector surface for the lines between a block's items. |
| `ServerSideRender.js` | `ServerSideRender (default)`, `omitNullish` | ServerSideRender: the SGS drop-in for `@wordpress/server-side-render`. |
| `SgsBlockWideRows.js` | `SgsBlockWideRowsSlot`, `SgsBlockWideRowsFill`, `BLOCK_WIDE_HOMES` | Block-wide rows: one slot in a panel that holds switches belonging to the whole block, not to one part of it |
| `SgsBooleanField.js` | `SgsBooleanField (default)` | SgsBooleanField — the SGS standard BOOLEAN control (golden-controls.json goldens/input.json `boolean` row, Bean-approved live… |
| `SgsBorderControl.js` | `SgsBorderControl (default)` | SgsBorderControl — the border control PAIR, matching WP core's native `BorderBoxControl` layout (Bean-directed 2026-08-27 Task 0… |
| `SgsBoxControl.js` | `SgsBoxControl (default)`, `parseLength`, `VALUE_BOX_STYLE` | SgsBoxControl — compact 4-side box editor (padding / margin / border-width), built from native primitives with a hand-aligned row… |
| `SgsColourPanel.js` | `SgsColourPanel (default)` | THE grouped colour panel "missing half" (amended 2026-08-13, corrected 2026-08-14 per Bean's direct challenge — see below). |
| `SgsFreeTextField.js` | `SgsFreeTextField (default)` | SgsFreeTextField — the SGS standard FREE-TEXT / BARE-NUMBER control |
| `SgsGapControl.js` | `SgsGapControl (default)`, `splitTopLevel`, `parseGap`, `composeGap` | SgsGapControl — a row gap and a column gap in one control, shaped like SgsBoxControl but with two parts instead of four. |
| `SgsInnerSection.js` | `SgsInnerSection (default)` | SgsInnerSection: a light collapsible section inside a panel. |
| `SgsLengthControl.js` | `SgsLengthControl (default)`, `sliderRange` | SgsLengthControl — the one control for a single length, in two scales chosen by `scale`. |
| `SgsMultiSelectField.js` | `SgsMultiSelectField (default)` | SgsMultiSelectField — the SGS standard MULTI-SELECT / TOKEN control |
| `SgsPanelReset.js` | `SgsPanelReset (default)` | SgsPanelReset: one small "Reset" button for a whole panel, shown only when the panel holds a value. |
| `SgsResetPanel.js` | `SgsResetPanel (default)`, `panelResetState`, `SgsResetItem` | SgsResetPanel: a titled panel of controls with one small Reset, shown only while the panel holds a value. |
| `SgsSeparatorControl.js` | `SgsSeparatorControl (default)` | SgsSeparatorControl — the one control for the lines drawn between a list's items. |
| `ShadowControl.js` | `ShadowControl (default)`, `shadowAttrName`, `shadowAttrKeys` | ShadowControl — the shared layered box-shadow control. |
| `ShadowLiftControls.js` | `ShadowLiftControls (default)`, `shadowLiftAttrKeys` | ShadowLiftControls: the Shadow panel's "Lift on hover" switch. |
| `ShapeDividerPreview.js` | `ShapeDividerPreview (default)`, `shapeDividerClassName`, `ShapeDividerPreviews` | Editor-canvas twin of sgs_render_shape_divider(): the top or bottom shape divider of any block routed through… |
| `SsrPreviewGuard.js` | `SsrPreviewGuard (default)` | SsrPreviewGuard — replaces `<Disabled>` around `<ServerSideRender>` previews. |
| `starter-look-owned-keys.js` | `deepClone`, `parseExplicitBlocks`, `findExplicitRoot`, `collectOwnedKeys`… | Owned-key derivation for the Starter Look preset control (FR-37-47). |
| `StarterLookPresetControl.js` | `StarterLookPresetControl (default)` | SGS Starter Look preset control (FR-37-47). |
| `SurfaceGroundControls.js` | `SurfaceGroundControls (default)` | SurfaceGroundControls: the shared inspector controls for a frosted surface |
| `SvgPartsControls.js` | `SvgPartsControls (default)` | Editor controls for SVG part animation (the `svgParts`, trigger and hover-cooldown attributes of a block that prints an inline… |
| `SweepAngleControl.js` | `SweepAngleControl (default)` | SweepAngleControl — the directional sweep angle: one preset SelectControl (UI sugar) plus core's own AnglePickerControl, both… |
| `TextAlignTierControl.js` | `TextAlignTierControl (default)`, `SGS_TEXT_ALIGN_OPTIONS` | TextAlignTierControl - the per-breakpoint text alignment row (FW-F). |
| `TierBorderControl.js` | `TierBorderControl (default)` | TierBorderControl: the border panel for a composite border, stored as one border per device, `{desktop\|tablet\|mobile: {width… |
| `TierSelectControl.js` | `TierSelectControl (default)` | TierSelectControl - a per-breakpoint select for one keyword layout setting (cross-axis alignment, justify content, justify items… |
| `TypographyControls.js` | `TypographyControls (default)`, `isTieredValue`, `typographyAttrName`… | TypographyControls — shared, uniform typography UI for every SGS block. |
| `TypographyNumberShadowRows.js` | `textShadowIsEditable`, `parseTextShadowShape`, `composeTextShadowShape`… | Number style and text shadow rows for TypographyControls (opt-in: `showNumberStyle`, `showTextShadow`). |

**89 files.**

### JS media atoms — `src/components/media/atoms/*.js`

One row per file (top-level only, not sub-directories, except the dedicated `media/atoms/` table below). Purpose is the file's own top-of-file JSDoc/comment header — **UNDOCUMENTED** when absent.

| File | Exports | Purpose |
|---|---|---|
| `box-shape.js` | `normaliseRatio`, `resolveSizingMode`, `validateShape`, `resolveHeight`, `resolveWidth`… | `box-shape` atom — L2b control + disclosure + validator + value-setter. |
| `caption.js` | `attrKeys`, `validateTag`, `disclosure`, `validate`, `emit` | `caption` atom — L2b control + disclosure + validator + value-setter. |
| `empty-state.js` | `emit`, `validate`, `disclosure` | `empty-state` atom: what an empty picture slot draws, logic half (Spec 49 §8, `EmptyState` and `EmptyLabel`). PHP twin… |
| `filter.js` | `emit`, `validate`, `disclosure` | `filter` atom: the colour treatment (Natural, Black and white with a strength, White, and the tone presets Dim, Deepen, Soften… |
| `focal-point.js` | `resolvePosition`, `validate`, `disclosure`, `emit` | `focal-point` atom — LOGIC half (L2b value-setter + validator + disclosure). |
| `layout.js` | `emit`, `validate`, `disclosure` | `layout` atom: Alignment and Order on the layout box, logic half. PHP twin: `includes/media/atoms/layout.php`. |
| `link.js` | `attrKeys`, `disclosure`, `validate`, `emit` | `link` atom — L2b control + disclosure + validator + value-setter. |
| `meaning.js` | `altBaseFor`, `resolveMediaType`, `disclosure`, `validate`, `emit`, `TYPE_VOCABULARY` | Atom: MEANING (logic half) — accessibility text for the media. |
| `media-padding.js` | `attrKey`, `sidesToShorthand`, `sideDecls`, `disclosure`, `validate`, `emit` | `media-padding` atom — L2b control + disclosure + validator + value-setter. |
| `object-fit.js` | `validate`, `disclosure`, `emit` | `object-fit` atom — LOGIC half (L2b value-setter + validator + disclosure). |
| `opacity.js` | `attrKeys`, `disclosure`, `validate`, `emit` | `opacity` atom — L2b control + disclosure + validator + value-setter. |
| `overlay.js` | `validateGradient`, `resolveColour`, `resolvePaint`, `attrKeys`, `disclosure`… | `overlay` atom — L2b control + disclosure + validator + value-setter. |
| `registry.js` | `basesForAtoms`, `atomsForElement`, `MEDIA_ATOMS`, `MEDIA_KINDS_ATOMS`, `KINDS_ATOM_IDS`… | L2b — the ATOM registry. The middle level between names and panels. |
| `shadow.js` | `attrKeys`, `resolveShadow`, `disclosure`, `validate`, `liftAttrName`, `liftOn`, `emit` | `shadow` atom: L2b control + disclosure + validator + value-setter. |
| `shape.js` | `emit`, `validate`, `disclosure`, `shapeAt`, `shapeHasMask` | `shape` atom: Shape, Corners and Border (Spec 49 §7.5), logic half. PHP twin: `includes/media/atoms/shape.php`. |
| `sizing.js` | `emit`, `validate`, `disclosure` | `sizing` atom: Ratio, Width, Height and the four limits (Spec 49 §7.2), logic half. PHP twin: `includes/media/atoms/sizing.php`. |
| `source.js` | `resolveMediaType`, `disclosure`, `validate`, `emit`, `TYPE_VOCABULARY` | Atom: SOURCE (logic half) — which media is showing. |
| `svg-presentation.js` | `validatePosition`, `validateAnimation`, `validateSpeed`, `attrKeys`, `disclosure`… | `svg-presentation` atom — L2b control + disclosure + validator + value-setter. |
| `video-behaviour.js` | `validate`, `disclosure`, `emit` | `video-behaviour` atom — LOGIC half (pure: css/validate/disclosure). |

**19 files.**

<!-- HELPER-CATALOGUE:END -->
