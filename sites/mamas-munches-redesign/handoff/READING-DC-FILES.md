# Reading and running a `.dc.html` draft

Written against the `support.js` in this bundle (SHA-256 in `MANIFEST.json`). Section 7 says which parts are fixed and which are per-project choices.

## 1. File architecture

```
<!doctype html><html lang="en-GB"><head>
  <script src="./support.js"></script>          runtime
</head><body>
<x-dc>                                          template (everything up to the LAST </x-dc>)
  <helmet> <title>, <meta>, Google Fonts <link>, three tokens/*.css <link>s, <script src="store.js">, <style> resets </helmet>
  ...markup with {{ }} holes, sc-if, sc-for, dc-import...
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{...}'>   logic class (optional data-props JSON)
class Component extends DCLogic { ... }
</script>
</body></html>
```

- `type="text/x-dc"` stops the browser running the logic; the runtime evaluates it.
- `data-props` (optional) is JSON: `$preview` `{width,height}` for sized fragments, plus one entry per prop (`editor`, `default`, `options`, …). Defaults seed the editor only; each logic class falls back with `this.props.x ?? …`. `Blog`, `BlogPost` and `BlogAuthor` declare none. `BlogSearch` declares `sample` (`With results` | `No results`). `Button` declares `version` (`primary` | `secondary`), `size` (`sm` | `md` | `lg`), `label`, `arrow` and the non-editable `href`, `onPress`, `disabled`, `ariaLabel`, `dataPart`. `Field` declares `version` (`search`), `label`, `placeholder` and the non-editable `nameAttr`, `value`, `onInput`, `onKey`, `dataPart`. `SiteHeader` declares `$preview` and a `current` enum; `SiteFooter` only `$preview`.
- The DC's **name** is the file basename without `.dc.html`, URL-decoded: `Blog`, `BlogPost`, `BlogSearch`, `BlogAuthor`, `Button`, `Field`, `SiteHeader`, `SiteFooter`.

### Boot sequence (support.js)

1. Injects `x-dc{display:none!important}` and base placeholder CSS.
2. Loads React 18.3.1 and ReactDOM UMD from unpkg (with SRI) unless `window.React`/`window.ReactDOM` already exist. **No network → nothing renders.** The drafts also need Google Fonts from the network.
3. On DOMContentLoaded: reads `x-dc.innerHTML` from the live DOM and the logic script's text, compiles both, replaces `<x-dc>` with `<div id="dc-root">`, and renders with `ReactDOM.createRoot`. With no `$preview` (the four pages), it adds `html,body{height:100%;margin:0}#dc-root,#dc-root>.sc-host{height:100%}`.
4. Unless `window.__resources` is set (bundled export), it **re-fetches its own URL** and recompiles from the raw text between `<x-dc>` and the last `</x-dc>`, because the HTML parser alters some markup. This needs HTTP(S); `file://` fails.
5. `<dc-import name="X">` fetches `./X.dc.html` (URL-encoded) and compiles it the same way. Here that is `SiteHeader`, `SiteFooter`, `Button` and `Field`.

Consequences:

- Before boot, the browser parses the raw template as **live DOM**. `<script>` tags inside `<helmet>` run then, and the runtime appends them to `<head>` again later (once per `src`). Helmet scripts must therefore be idempotent. The only one here is `store.js`, which starts with `if (window.MM) return;`, builds `window.MM` and dispatches `mm:ready`; it never touches the DOM, so it cannot cause the removeChild crash described in CLAUDE.md. Custom elements inside the raw template would also upgrade and run `connectedCallback` there; this project has none.
- The blog pages don't read `window.MM` themselves; only `SiteHeader` does (basket count, account link), and it waits for `mm:ready` when `store.js` has not run yet.
- The token files are plain stylesheets: `tokens/typography.css` also `@import`s the Google Fonts URL. Every value a draft writes as `var(--…)` resolves from them, so open the drafts with `tokens/` beside them.
- The logic is evaluated with `new Function('DCLogic','StreamableLogic','React', src)`. It is classic script: no `import`, no TypeScript.

### Runtime globals

| Global | What it exposes |
|---|---|
| `__dcTemplateSource(name)` | Raw template string (registry `html`) exactly as written. |
| `__dcAnnotatedTemplate(name)` | Compiled template as HTML: every element stamped `data-dc-tpl="N"` (pre-order index), camelCase attributes encoded as `sc-camel-*` (`onClick` → `sc-camel-on-click`, `viewBox` → `sc-camel-view-box`, `onPress` on a mount → `sc-camel-on-press`), `<helmet>` → `<sc-helmet>`, and `select/table/tbody/thead/tfoot/tr/td/th/caption` → `sc-raw-*` (the ingredients table in `BlogPost` is `sc-raw-table` and friends). |
| `__dcRegistry` | Object keyed by DC name: `{html, tpl, Logic, propsMeta, preview, propOverrides, logicError, ver, subs, fetched, htmlStreaming, jsStreaming}`. `tpl` is the compiled render function; `Logic` is the class, **not** the live instance. |
| `__dcRootName()`, `getDC(name)`, `DCLogic` | Root name; React component for a DC; base class. |
| `__dcUpdate`, `__dcSetProps`, `__dcBoot`, `__dcStreaming` | Editor-host bridges used for streaming and tweaks. You don't need them. |

These are undocumented bridges for the editor, not a public API. Pin your tooling to the `support.js` hash.

**The live logic instance** sits on the React component, not on the registry:

```js
function dcLogic(name) {
  const host = document.querySelector(`[data-sc-name="${CSS.escape(name)}"]`);
  const k = Object.keys(host).find((k) => k.startsWith('__reactFiber$'));
  let f = host[k];
  while (f && !(f.stateNode && f.stateNode.logic)) f = f.return;
  return f && f.stateNode.logic;
}
dcLogic('Blog').setState({ cat: 'gifting' });          // filter the grid to one topic
dcLogic('Blog').setState({ nl: 'done' });              // newsletter sent state
dcLogic('BlogPost').setState({ bp: 'm', tocOpen: true }); // open the inline contents list
dcLogic('BlogSearch').setState({ q: 'teething', draft: 'teething' }); // no results
```

Use this to reach closed states (the contents toggle, FAQ rows, filtered and empty results, the newsletter's error and sent states) without simulating pointer input. Button and Field hold no state of their own: change them through the page that mounts them.

## 2. Rendered DOM shape

- Each DC renders as `<div class="sc-host" data-sc-name="Name">…</div>`. The root sits at `#dc-root > div.sc-host`. These wrappers are runtime-only. Don't port them, and allow for them in `>` selectors. The `SiteHeader` host receives `position:sticky; top:calc(-1 * var(--mm-header-strip)); z-index:50` from its `dc-import`. Each `Button` and `Field` mount also gets a block-level host, so the pages place them with a grid or flex parent (the search rows are a two-column grid, `minmax(0, 1fr) auto`) rather than with `margin` or `flex` on the mount, which never reach the host.
- **Every template element carries `data-dc-tpl="N"`** in the rendered DOM. This is the reliable link from a rendered node back to its source element in `__dcAnnotatedTemplate`. Elements repeated by `sc-for` share one N. A `data-part="<id>"` attribute is a stable name the author gives a meaningful element (`blog-search`, `post-card-featured`, `short-answer`, `faq`, `newsletter-form`) so it stays findable when the template is edited and `data-dc-tpl` renumbers. It names the element's role in the design, never a WordPress block, and the same id marks the same element on every page (`breadcrumb`, `pagination`). On a `Button` or `Field` mount, `data-part` arrives as the prop `dataPart` and the component writes it on its own root element (the `<a>`, `<button>` or `<label>`).
- Each text hole renders as `<span class="sc-interp">value</span>`. Text measured in the DOM therefore has extra spans that aren't in the source.
- Pseudo-state attributes become generated classes `scp0`, `scp1`, … in one runtime `<style>`. These are the only classes on the page.
- Nodes **without** `data-dc-tpl` were created by code: here only the footer's tagline marquee rows (`SiteFooter`'s `tagline()`, `[data-marquee]`). The blog drafts create no nodes in code.

## 3. Template language

**Holes `{{ expr }}`.** The resolver (`resolve()`) accepts:
- dotted paths `a.b.c`, numeric segments `a.0`, bracket lookups `a[b]` (where `b` is itself resolved);
- literals `true false null undefined`, numbers, `'strings'`;
- prefix `!`, and top-level `===`, `!==`, `==`, `!=`, with parentheses.

Nothing else is supported: no `+`, `&&`, `?:` or calls. Authoring guidance allows paths only, and these drafts use paths only (`{{ L.heroPad }}`, `{{ p.catBg }}`, `{{ is.primaryBigLink }}`).

- A whole-attribute hole (`x="{{ p }}"`) passes the raw value: a function, number, object or ref. The pages pass handlers to the components this way (`onPress="{{ join }}"`, `onInput="{{ onQ }}"`).
- A mixed attribute (`x="a {{ p }} b"`) becomes a string, with `undefined` → `""`.
- In text: a React element or array is inserted as-is; `null` and booleans render nothing; `undefined` renders nothing and logs a warning; anything else is stringified inside a span. Every optional value here resolves to `null`, never `undefined` (`Button`'s `href`, `ariaLabel`, `dataPart`; `SiteHeader`'s `aria-current` on links that are not the current page).

**Attributes.**
- `style="…"` is converted to a React style object. Kebab-case becomes camelCase and `--custom-props` are kept. Holes inside style are resolved first (`padding:{{ L.secPad }}`, `transform:rotate({{ p.rot }})`). Token references (`var(--mm-cocoa)`) pass through to the browser untouched.
- `class` → `className`, `for` → `htmlFor`.
- `on*` attributes map to React events. The full list is in `EVENT_MAP` in support.js. These drafts use `onClick`, `onChange` and `onKeyDown` on elements.
- `value`/`checked` that resolve to `undefined` become `""`/`false`, so inputs are always controlled. Both search fields and the newsletter email field are controlled.
- Any other attribute passes through as a React prop. That includes `ref`: `ref="{{ rootRef }}"` here is a `React.createRef()` object (not a callback); the logic reads `.current`.

**`style-<pseudo>="decls"`.** Any suffix is accepted. It becomes the rule `.scpN:<pseudo>{decls !important}`, so `style-hover`, `style-focus`, `style-active`, `style-focus-visible`, `style-focus-within`, … all work. `style-before`/`style-after` become `::before`/`::after`, without `!important`. Because of `!important`, hover rules **beat inline styles and styles set from JS** while active. A `style-*` rule cannot hold a `{{ }}` hole, so `Button` draws one element per preset and shows the one asked for. The blog drafts use `style-hover`, and `Button` also `style-active`. Focus styling comes from one helmet rule on every draft: `:focus-visible{outline:var(--focus-width) solid var(--focus-color);outline-offset:var(--focus-offset)}`.

**`<sc-if value="{{ x }}">`.** Renders its children when `x` is truthy. There is no else; the drafts use a second `sc-if` on a complementary flag (`p.wide` / `p.normal`, `nlForm` / `nlDone`, `hasResults` / `noResults`, `inlineToc` / `sideToc`). No wrapper element is rendered.

**`<sc-for list="{{ arr }}" as="item">`.** Renders its children once per item. `item` (default name `item`) and `$index` are in scope, along with every outer value. No wrapper element. A non-array renders nothing and logs a warning.

**`hint-*` attributes.** These matter only while a file streams into the editor and have no effect after load.
- `hint-placeholder-count`: how many placeholder rows an `sc-for` shows.
- `hint-placeholder-val`: the value an `sc-if` assumes.
- `hint-size="w,h"`: placeholder size and min-size for `dc-import`/`x-import`.

Ignore all three when rebuilding.

**`<dc-import name="X" …>`.** Mounts sibling `X.dc.html`.
- Attributes become props (kebab → camel; camelCase is kept), and `dc-props="{{ obj }}"` spreads an object.
- Only `position, left, right, top, bottom, inset, width, height, z-index, transform` from `style` reach the host div.
- Children are passed as `props.children`.
- The child's template sees `{...props, ...renderVals()}`.
- Here: every page mounts `SiteHeader` (with `current="blog"`) and `SiteFooter`. `Button` is mounted five times (Blog: search link `lg`, newsletter `md`; BlogPost: promo `sm` link with arrow, "All blog posts" secondary `md` link with arrow; BlogSearch: search `lg`). `Field` is mounted twice (the two search rows).

**`<x-import component|component-from-global-scope="…" from="./file.js">`.** Mounts an external React component or custom element. This project doesn't use it.

**`<helmet>`.**
- `<script>` is appended to `<head>` once per `src`/text (`store.js` is listed by every page and by `SiteHeader`; it loads once).
- `<link>` and `<meta>` are added once (the three token stylesheets, the Google Fonts link, the description and, on BlogSearch, `robots: noindex, follow`).
- `<style>` and other tags are kept in sync by position.
- `<meta name="design_doc_mode" content="canvas">` switches the editor to canvas mode (not used here).

**Other attributes you'll see.** `data-screen-label` exists only so editor comments can name screens. `data-dc-tpl` is added by the runtime and is never in the source.

## 4. The logic class

```js
class Component extends DCLogic {
  state = { … };
  componentDidMount() {}
  componentDidUpdate(prevProps) {}
  componentWillUnmount() {}
  renderVals() { return { …values the template reads… }; }
}
```

- **Fixed by the runtime.** The class name `Component` and base `DCLogic`; `this.props`, `this.state`, `setState(update, cb)`, `forceUpdate()`; `componentDidMount`, `componentDidUpdate`, `componentWillUnmount`; `renderVals()`.
- **Not supported.** `render()`, `getDerivedStateFromProps`, `shouldComponentUpdate`, hooks.
- **`setState`** merges shallowly into `this.state` **synchronously**, then schedules a React re-render. Unlike React, `this.state` is up to date immediately after the call.
- **`componentDidUpdate` receives only `prevProps`. There is no `prevState` argument.** No blog draft uses it; `SiteHeader` (body scroll lock) declares `componentDidUpdate()` and keeps its own snapshot in `this._prev`, which is correct.
- **`renderVals()`** runs on every render. Its result is merged over props: `vals = {...props, ...renderVals()}`. It must return everything the template reads, including handlers and refs. Errors are caught and shown as a red banner.
- **Everything else is a per-project choice by the author:**
  - `bpOf()` and `state.bp` (`'m'` < 768, `'t'` < 1024, `'d'`), updated on `resize`;
  - the `L` object of responsive values built with `v(mobile, tablet, desktop)` in each page's `renderVals()`, holding token references where a value is a token (`v('var(--mm-lead-m)', 'var(--mm-lead-t)', 'var(--mm-lead-d)')`);
  - `motion()` (scroll reveal), which reads `--mm-reveal-distance`, `--mm-reveal-duration` and `--mm-ease-reveal` with `getComputedStyle(document.documentElement)` because `element.animate()` cannot take `var()`; `watchToc()` and `onS` on `BlogPost` (contents highlight and progress bar);
  - `pill(on)` on Blog (chip look from the selected state), the `is` map on `Button` (which preset element to show);
  - `rootRef`, `barRef`, `artRef` and the `data-*` hook names.

### This draft's data model

- No page map: each page is a file.
- The posts are sample data written in each page's `renderVals()`: a category map `C` (`feeding` Breastfeeding, `forty` The first 40 days, `gifting` Gifting, `ingredients` Ingredients, `bake` Behind the bake, each with its badge colour) and a list `all` of posts `{ id?, cat, title, dek, img, alt, date, iso, mins, fit?, imgBg? }` (Blog: 7 posts; BlogSearch and BlogAuthor: 6). `Blog` also builds `hubs` (three Start here topics with three post ids each). `BlogPost` builds `toc` (8 sections), `faqs` (4 question and answer pairs) and `related` (3 posts). On the live site all of these come from WordPress posts, categories and the post's own headings.
- State per page: Blog `{ bp, q, cat, email, nl: 'form' | 'done', nlErr }`; BlogPost `{ bp, open, tocOpen, active }`; BlogSearch `{ bp, q, draft }` (both `null` until a search; then `?s=` or the `sample` prop decides); BlogAuthor `{ bp }`.
- `window.MM` (`store.js`) is the shop's store; the blog drafts never call it. Only `SiteHeader` reads it.
- Dead code you shouldn't port: none in the blog drafts. `SiteHeader` and `SiteFooter` carry the dead fields listed in the shop handoff (`bake`, `eta`, `act.story`; `notM`, `wordSize`, `stroke`, `wordM`).

## 5. Tying elements to code and styles

Everything that can affect an element:

1. **Inline `style`** in the template, including the holes resolved from `renderVals()` and the token references resolved by the browser from `tokens/`.
2. **`style-*` pseudo rules** on the same element.
3. **Holes** in text and attributes. Trace the name into `renderVals()`.
4. **Event attributes**, whose handlers are in the logic class (or, for `Button` and `Field`, passed in from the page).
5. **`ref="{{ xRef }}"`**, through which the logic stores the element and later animates it or writes styles. Refs here:
   - `rootRef` (Blog, BlogPost, BlogAuthor): scope for `[data-reveal]` and `[data-toc]` queries; on Blog also for `[data-part="blog-search-submit"]`, which Enter in the search field clicks;
   - `barRef` (BlogPost): the reading progress bar, whose `style.width` is written on scroll;
   - `artRef` (BlogPost): the `<article>`, measured to work out reading progress.
   BlogSearch, Button and Field have no refs. `SiteHeader` has `navRef`.
6. **`data-*` hooks queried by code:**
   - `data-reveal` (scroll reveal);
   - `data-toc` (BlogPost: the eight sections the contents highlight observes);
   - `data-part` (named parts; only `blog-search-submit` is queried by code);
   - `data-dstagger` (SiteHeader nav drawer entrance) and `data-marquee` (SiteFooter tagline) from the shared components.
7. **Structural queries:** `location.search` (`?s=` on BlogSearch); `artRef.current.getBoundingClientRect()` and `innerHeight` (progress); `getComputedStyle(document.documentElement).getPropertyValue('--mm-reveal-…')` (reveal timing); `SiteHeader` writes `document.body.style.overflow` (scroll lock).
8. **Inside external scripts:** none. `store.js` holds data and localStorage only.

**Reliable way to capture every animation target:** instrument at runtime, before `support.js` runs, and map each target back with `data-dc-tpl`:

```js
const log = [];
const orig = Element.prototype.animate;
Element.prototype.animate = function (kf, opt) {
  const host = this.closest('[data-dc-tpl]');
  log.push({ tpl: this.getAttribute('data-dc-tpl'), nearestTpl: host && host.getAttribute('data-dc-tpl'),
             tag: this.tagName, id: this.id, kf, opt, stack: new Error().stack });
  return orig.call(this, kf, opt);
};
new MutationObserver((ms) => ms.forEach((m) => log.push({ styleWrite: m.target, tpl: m.target.getAttribute && m.target.getAttribute('data-dc-tpl') })))
  .observe(document, { subtree: true, attributes: true, attributeFilter: ['style'] });
```

Then exercise each state: scroll each page fully, hover cards, chips and buttons, press buttons, pick each topic chip, submit the newsletter empty and filled, open the contents toggle below 1024px, open each FAQ row, scroll a post at 1024px+ to move the contents highlight, and open BlogSearch with `?s=fenugreek` and `?s=teething`. `transition` declarations are static: collect them from inline styles and `style-*` rules in the annotated template. (The inventory in this bundle was produced from source only; no trace was run.)

**Determinism for headless runs.** The blog drafts read no clock, random value or storage. Their timers are `setTimeout(…, 80)` before `motion()` (and, on BlogPost, `watchToc()` and the first progress update) and one `requestAnimationFrame` per scroll for the progress bar. BlogSearch reads `location.search`. `SiteHeader` reads `localStorage` through `store.js` (basket count, signed-in account): clear `mm_cart_v2`, `mm_gift_v2` and `mm_account_v1` for a stable header.

## 6. What the code doesn't state

The code doesn't state final layout values from `min()`/`vw`/`fr` grid tracks at a given width, the font metrics, or how the native search field's clear button renders. Measure those from the rendered page. Everything else is in the template, the logic or `tokens/`.

## 7. Stability across projects and runtime versions

- **Defined by the runtime, same in every project using this runtime:** the file structure, the boot sequence, the template syntax (§3), the logic API (§4), `data-dc-tpl`, the `sc-host` wrappers, and the `scpN` pseudo classes.
- **Not versioned.** `support.js` is a generated build with no version string, and the bridge globals are internal. Record the `support.js` SHA-256 with every handoff and compare against it.
- **Per project, chosen by whoever wrote the draft:** hook names (`data-reveal`, `data-toc` here vs anything else), animation technique (`element.animate()`, CSS keyframes, transitions), the `bp`/`L`/`v()` conventions, the token names, the `window.MM` store, and file splits. Discover them per project with the §5 method rather than a fixed hook list.
