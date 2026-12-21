# Playwright with TypeScript – The Complete Tutorial

> **One document for everything Playwright.** From your first test to enterprise frameworks: locators, actions,
> assertions, fixtures, Page Object Model, API testing, network mocking, authentication, visual and accessibility
> testing, debugging, parallelism, CI/CD, flaky-test fixes, a troubleshooting FAQ and a cheat sheet.
>
> Every example is TypeScript for **Playwright Test 1.66** (the version in this repository). Examples marked
> **(repo)** show how this repository does it; everything else is generic Playwright that works in any project.

---

## How to use this document

| You are… | Read |
|---|---|
| New to Playwright | Parts 1–7 in order, then the [Appendix exercises](#appendix--learning-path-and-exercises) |
| Writing tests in this repo | [Part 9 – POM](#part-9--page-object-model-pom), [Part 8 – Fixtures](#part-8--fixtures), [Part 22 – This repository](#part-22--how-this-repository-uses-playwright) |
| Debugging a failure | [Part 15 – Debugging](#part-15--debugging), [Part 19 – Troubleshooting FAQ](#part-19--troubleshooting-faq) |
| Fixing flaky tests | [Part 17 – Flaky tests](#part-17--flaky-tests-causes-and-fixes) |
| Looking up syntax | [Part 20 – Cheat sheet](#part-20--cheat-sheet) |

**Conventions:** `page`, `context`, `browser`, `request` are Playwright's built-in fixtures. `// ✅` marks the
recommended way, `// ❌` an anti-pattern. Commands are shown as `npx playwright …`; in **this repo** use
`npm run pw -- …` instead, because the config lives in `config/` (see [Part 22](#part-22--how-this-repository-uses-playwright)).

## Table of contents

- [Part 1 – Introduction](#part-1--introduction)
- [Part 2 – Installation and setup](#part-2--installation-and-setup)
- [Part 3 – Your first test](#part-3--your-first-test)
- [Part 4 – Locators](#part-4--locators)
- [Part 5 – Actions](#part-5--actions)
- [Part 6 – Assertions](#part-6--assertions) (including waiting and timeouts)
- [Part 7 – Organising tests](#part-7--organising-tests)
- [Part 8 – Fixtures](#part-8--fixtures)
- [Part 9 – Page Object Model (POM)](#part-9--page-object-model-pom)
- [Part 10 – Configuration](#part-10--configuration)
- [Part 11 – Authentication](#part-11--authentication)
- [Part 12 – API testing](#part-12--api-testing)
- [Part 13 – Network: mocking, intercepting, waiting](#part-13--network-mocking-intercepting-waiting)
- [Part 14 – Browser features](#part-14--browser-features)
- [Part 15 – Debugging](#part-15--debugging)
- [Part 16 – Visual, accessibility and performance testing](#part-16--visual-accessibility-and-performance-testing)
- [Part 17 – Flaky tests: causes and fixes](#part-17--flaky-tests-causes-and-fixes)
- [Part 18 – Parallelism, sharding, reporting and CI/CD](#part-18--parallelism-sharding-reporting-and-cicd)
- [Part 19 – Troubleshooting FAQ](#part-19--troubleshooting-faq)
- [Part 20 – Cheat sheet](#part-20--cheat-sheet)
- [Part 21 – AI-assisted testing: codegen, MCP and agents](#part-21--ai-assisted-testing-codegen-mcp-and-agents)
- [Part 22 – How this repository uses Playwright](#part-22--how-this-repository-uses-playwright)
- [Part 23 – Glossary](#part-23--glossary)
- [Appendix – Learning path and exercises](#appendix--learning-path-and-exercises)

---

## Part 1 – Introduction

### What is Playwright?

Playwright is an open-source framework from Microsoft for automating **Chromium** (Chrome, Edge), **Firefox** and
**WebKit** (Safari engine) with one API. It has two layers:

| Layer | Package | Use it for |
|---|---|---|
| **Playwright Test** (test runner) | `@playwright/test` | Writing and running tests: fixtures, assertions, parallelism, retries, reports, tracing. **This is what you use 99% of the time.** |
| **Playwright Library** | `playwright` / `playwright-core` | Scripting a browser outside tests: scraping, PDF generation, custom tools. |

**Why teams choose it:**

- **Auto-waiting** – every action waits until the element is ready; no `sleep`.
- **Web-first assertions** – `expect(locator)` retries until the condition is true or times out.
- **Isolation** – each test gets a fresh *browser context* (like a new incognito profile) in milliseconds.
- **One API, three engines, real mobile emulation**, plus API testing in the same runner.
- **Excellent tooling** – codegen, UI mode, Inspector, Trace Viewer, VS Code extension, HTML report.
- **Parallel by default** and built-in sharding for CI.

### Architecture

```mermaid
flowchart LR
  subgraph Runner["Playwright Test runner (Node.js)"]
    CFG[playwright.config.ts] --> W1[Worker 1]
    CFG --> W2[Worker 2]
    CFG --> WN[Worker N]
  end
  W1 -- "WebSocket / pipe<br/>(CDP-like protocol)" --> B1[(Chromium)]
  W2 --> B2[(Firefox)]
  WN --> B3[(WebKit)]
  subgraph Inside["Inside one browser"]
    C1[BrowserContext A] --> P1[Page]
    C2[BrowserContext B] --> P2[Page] & P3[Page / popup]
  end
```

- The **runner** reads the config, discovers tests and starts **worker processes** (separate Node processes).
- Each worker launches a **browser** once and reuses it; every test gets a new **BrowserContext** and **Page**.
- Commands travel over a fast protocol to the browser; Playwright does not inject a driver into the page, so it can
  handle multiple tabs, origins, iframes and downloads.

**Object model:**

```text
Browser            one browser process (chromium / firefox / webkit)
└── BrowserContext isolated session: cookies, localStorage, permissions, viewport (≈ incognito profile)
    └── Page       one tab or popup window
        ├── Frame  main frame + iframes
        └── Locator a *description* of how to find element(s), resolved lazily on each use
```

### Playwright vs other tools

| Capability | Playwright | Selenium WebDriver | Cypress |
|---|---|---|---|
| Browsers | Chromium, Firefox, WebKit | All via drivers | Chromium, Firefox, WebKit (experimental) |
| Languages | TS/JS, Python, Java, .NET | Many | JS/TS only |
| Auto-waiting | Built in for every action | Manual waits | Built in |
| Multiple tabs / origins | ✅ | ✅ | Limited |
| Iframes, shadow DOM | ✅ first class | Manual switching | Partial |
| Parallel execution | Built in (workers + shards) | Grid needed | Paid / plugins |
| Network mocking | Built in (`route`) | Via proxies / BiDi | Built in (`intercept`) |
| API testing | Built in (`request`) | No | `cy.request` |
| Debugging | Trace Viewer, UI mode, Inspector | Logs, screenshots | Time-travel runner |
| Mobile | Device emulation | Appium for real devices | Viewport only |
| Speed | Very fast | Slower | Fast |

> Playwright emulates mobile browsers (viewport, touch, user agent); it does not drive native mobile apps.
> Use Appium for native apps.

### Key vocabulary

| Term | Meaning |
|---|---|
| **Test** | A function registered with `test('title', async ({ page }) => { … })` |
| **Fixture** | Something a test needs (`page`, `request`, your `loginPage`), set up before and torn down after |
| **Project** | A named configuration (for example "chromium", "mobile", "api") the same tests run under |
| **Worker** | An OS process that runs tests; workers run in parallel |
| **Locator** | A lazy, retrying handle to element(s) on the page |
| **Web-first assertion** | `await expect(locator).toBeVisible()` – retries until true or timeout |
| **Actionability** | The checks Playwright performs before an action (visible, stable, enabled…) |
| **storageState** | Saved cookies + localStorage, used to start tests already signed in |
| **Trace** | A recording of a test (DOM snapshots, actions, network, console) opened in Trace Viewer |
| **Shard** | A slice of the test suite run on one CI machine |

---

## Part 2 – Installation and setup

### Prerequisites

| Requirement | Version | Check |
|---|---|---|
| Node.js | 20.18+ (24 LTS recommended) | `node -v` |
| npm | comes with Node | `npm -v` |
| OS | Windows 10+, macOS 14+, Ubuntu 22.04/24.04, Debian 12/13 | |
| Disk | ~1 GB for the three browsers | |

### Create a new project

```bash
npm init playwright@latest          # interactive: TypeScript, tests folder, GitHub Actions, install browsers
# or add to an existing project:
npm install -D @playwright/test
npx playwright install --with-deps  # browsers + OS dependencies (use sudo-less CI images or --with-deps on Linux)
npx playwright install chromium     # just one browser
```

**In this repository** everything is already set up:

```bash
npm ci
npx playwright install --with-deps chromium   # add firefox webkit for cross-browser runs
npm run verify                                # typecheck + lint + secret scan + unit tests
```

> **Behind a corporate proxy?** Set `HTTPS_PROXY=http://proxy:8080` before `npx playwright install`. If downloads are
> blocked, set `PLAYWRIGHT_DOWNLOAD_HOST` to an internal mirror, or use a pre-built Docker image
> (`mcr.microsoft.com/playwright:v1.66.1-noble`).

### Project structure

A fresh project looks like this:

```text
my-project/
├── playwright.config.ts   configuration: projects, reporters, timeouts
├── package.json
├── tests/
│   └── example.spec.ts    test files end with .spec.ts or .test.ts
├── tests-examples/        sample tests (delete them)
└── .github/workflows/playwright.yml
```

A **scalable** framework (like this repo) separates concerns:

```text
config/        playwright.config.ts, environments/<env>.json, quality gate, lint, docker, CI
src/base/      fixtures/, pages/ (POM + components), api/ (API clients), types/, settings/
src/utils/     env, logger, data generator, helpers
src/reporting/ custom reporter, Excel/Word reports
tests/         setup/, ui/, e2e/, api/, a11y/, visual/, unit/, data/<env>/, plans/
scripts/       launchers and CLI tools
results/       generated reports, logs, traces (git-ignored)
```

### VS Code extension

Install **"Playwright Test for VSCode"** (`ms-playwright.playwright`). It gives you:

| Feature | How |
|---|---|
| Run / debug a single test | Green ▶ in the gutter, or the Testing side bar |
| Pick projects | Testing side bar → Playwright → ⚙ Select configuration / projects |
| Show browser | Tick **Show browser** to watch tests run |
| Pick locator | **Pick locator** button, then click an element in the browser |
| Record new test | **Record new** / **Record at cursor** |
| Live trace | **Show trace viewer** checkbox |

### Command-line reference

`npx playwright <command>`:

| Command | Purpose |
|---|---|
| `test [filter...]` | Run tests (see options below) |
| `codegen [url]` | Record actions in a browser and generate test code |
| `show-report [dir]` | Open the HTML report |
| `show-trace <trace.zip>` | Open a trace in Trace Viewer |
| `install [browser]` / `install-deps` / `uninstall` | Manage browsers and OS dependencies |
| `merge-reports <dir>` | Merge blob reports from shards |
| `open <url>` / `cr` / `ff` / `wk` | Open a browser with the Inspector |
| `screenshot <url> <file>` / `pdf <url> <file>` | Quick capture without a test |
| `clear-cache` | Clear the TypeScript transform cache (fixes "stale code" oddities) |
| `init-agents` | Generate AI test agents (planner, generator, healer) |

`npx playwright test` options:

| Option | Example | Purpose |
|---|---|---|
| file / line filter | `tests/login.spec.ts:12` | Run one file, or the test at a line |
| `-g, --grep` | `-g "@smoke"` | Only titles/tags matching a regex |
| `-G, --grep-invert` | `-G @slow` | Exclude matches |
| `--project` | `--project=chromium --project=api` | Choose projects |
| `--headed` | | Show the browser |
| `--ui` | | Interactive UI mode (best for development) |
| `--debug` | | Inspector, step through, no timeout |
| `-j, --workers` | `-j 4` / `-j 50%` | Parallel workers |
| `--retries` | `--retries=2` | Retry failed tests |
| `--repeat-each` | `--repeat-each=10` | Run each test N times (find flakiness) |
| `--last-failed` | | Re-run only the last failures |
| `--only-changed [ref]` | `--only-changed=main` | Only test files changed vs git ref |
| `--shard` | `--shard=2/4` | Run one slice of the suite |
| `--list` | | List tests without running |
| `--trace` | `--trace=on` | Force tracing |
| `-u, --update-snapshots` | `-u` | Update screenshot / aria snapshots |
| `--reporter` | `--reporter=line` | Override reporters |
| `--timeout` | `--timeout=0` | Test timeout (0 = none) |
| `--max-failures` / `-x` | `-x` | Stop after N failures (`-x` = 1) |
| `--fail-on-flaky-tests` | | Treat flaky as failure |
| `--forbid-only` | | Fail if `test.only` is committed |
| `--pass-with-no-tests` | | Succeed when the filter matches nothing |
| `--no-deps` | | Skip project dependencies (e.g. login setup) |
| `-c, --config` | `-c config/playwright.config.ts` | Use a config elsewhere |

---

## Part 3 – Your first test

```ts
// tests/todo.spec.ts
import { test, expect } from '@playwright/test';

test('user can add a todo', async ({ page }) => {
  await page.goto('https://demo.playwright.dev/todomvc/');

  const newTodo = page.getByPlaceholder('What needs to be done?');
  await newTodo.fill('Buy milk');
  await newTodo.press('Enter');

  await expect(page.getByTestId('todo-title')).toHaveText(['Buy milk']);
  await expect(page.getByText('1 item left')).toBeVisible();
});
```

Run it:

```bash
npx playwright test tests/todo.spec.ts            # headless, all projects
npx playwright test tests/todo.spec.ts --headed   # watch it
npx playwright test --ui                          # interactive
npx playwright show-report                        # HTML report
```

**Anatomy:**

```text
test( 'user can add a todo' , async ( { page } ) => { … } )
      └── title (unique per file)   └── fixtures requested by name (destructured)
await page.goto(url)                    navigate; waits for the "load" event by default
page.getByPlaceholder(...)              a locator – nothing happens yet
await newTodo.fill('Buy milk')          an ACTION – waits for the element, then types
await expect(locator).toHaveText([...]) a WEB-FIRST ASSERTION – retries until true or 5 s (default)
```

**Every Playwright call that talks to the browser returns a Promise – always `await` it.** A missing `await` is the
number-one beginner bug; ESLint's `@typescript-eslint/no-floating-promises` and
`playwright/missing-playwright-await` catch it (both enabled in this repo).

### What happens when a test runs

```mermaid
sequenceDiagram
  participant R as Runner
  participant W as Worker
  participant B as Browser
  R->>W: assign test file
  W->>B: launch browser (once per worker)
  W->>B: newContext() + newPage()   (fixtures)
  W->>W: beforeEach hooks
  W->>B: actions / assertions (auto-wait, retry)
  W->>W: afterEach hooks
  W->>B: close context (screenshot/trace/video saved on failure)
  W->>R: result (passed / failed / flaky / skipped)
```


---

## Part 4 – Locators

A **locator** describes how to find elements. It is **lazy** (nothing is searched until you act or assert) and
**re-evaluated on every use**, so it survives re-renders. Locators are the foundation of stable tests.

### Which locator should I use?

```mermaid
flowchart TD
  A[Element to find] --> B{Is it interactive or a landmark?<br/>button, link, textbox, checkbox, heading, row…}
  B -- yes --> R[getByRole + accessible name ✅]
  B -- no --> C{Form field with a label?}
  C -- yes --> L[getByLabel]
  C -- no --> D{Placeholder only?}
  D -- yes --> PH[getByPlaceholder]
  D -- no --> E{Unique visible text?}
  E -- yes --> T[getByText]
  E -- no --> F{Image / tooltip?}
  F -- yes --> AT[getByAltText / getByTitle]
  F -- no --> G{Can you add a test id?}
  G -- yes --> TID[getByTestId ✅ stable contract]
  G -- no --> CSS[locator css=… – last resort; avoid XPath]
```

| Priority | Locator | Finds by | Example |
|---|---|---|---|
| 1 | `getByRole(role, { name })` | ARIA role + accessible name (what users and screen readers see) | `page.getByRole('button', { name: 'Sign in' })` |
| 2 | `getByLabel(text)` | `<label>`, `aria-label`, `aria-labelledby` | `page.getByLabel('Email')` |
| 3 | `getByPlaceholder(text)` | `placeholder` attribute | `page.getByPlaceholder('Search')` |
| 4 | `getByText(text)` | Visible text content | `page.getByText('Welcome back')` |
| 5 | `getByAltText(text)` | `alt` of images | `page.getByAltText('Company logo')` |
| 6 | `getByTitle(text)` | `title` attribute | `page.getByTitle('Close')` |
| 7 | `getByTestId(id)` | `data-testid` (configurable) | `page.getByTestId('checkout')` |
| 8 | `locator(selector)` | CSS or XPath | `page.locator('#cart .total')` |

**Text matching rules** (for `name`, `getByText`, `getByLabel`…):

| Argument | Matches |
|---|---|
| `'Sign in'` | Case-insensitive **substring**, whitespace-normalised |
| `{ exact: true }` | Exact, case-sensitive full string |
| `/^Sign in$/i` | Regular expression |

### getByRole in depth

```ts
page.getByRole('button', { name: 'Save' });
page.getByRole('link', { name: 'Docs', exact: true });
page.getByRole('heading', { name: 'Orders', level: 2 });
page.getByRole('checkbox', { name: 'Remember me', checked: true });
page.getByRole('tab', { selected: true });
page.getByRole('button', { name: 'Menu', expanded: false });
page.getByRole('option', { disabled: false });
page.getByRole('row', { name: /Invoice 1042/ });
page.getByRole('dialog').getByRole('button', { name: 'Confirm' });
page.getByRole('button', { includeHidden: true });   // include aria-hidden / invisible elements
```

Common roles and the HTML that produces them:

| Role | HTML |
|---|---|
| `button` | `<button>`, `<input type=submit/button/reset>`, `role="button"` |
| `link` | `<a href>` |
| `textbox` | `<input type=text/email/password/…>`, `<textarea>` (password inputs are textboxes) |
| `checkbox` / `radio` | `<input type=checkbox/radio>` |
| `combobox` | `<select>`, `<input list>`, ARIA comboboxes |
| `listbox` / `option` | `<select multiple>` / `<option>` |
| `heading` | `<h1>`–`<h6>` (`level` option) |
| `list` / `listitem` | `<ul>`, `<ol>` / `<li>` |
| `table` / `row` / `cell` / `columnheader` | `<table>`, `<tr>`, `<td>`, `<th>` |
| `img` | `<img alt>` |
| `navigation` / `main` / `banner` / `contentinfo` | `<nav>`, `<main>`, `<header>`, `<footer>` |
| `dialog` / `alertdialog` | `<dialog>`, `role="dialog"` |
| `tab` / `tabpanel` / `tablist` | ARIA tabs |
| `status` / `alert` | `role="status"`, `role="alert"` |

> **Accessible name** = text inside the element, its `aria-label`, its `aria-labelledby` target, or its `<label>`.
> Not sure what the role/name is? Use the **Pick locator** tool (codegen, UI mode, VS Code) – it proposes the best locator.

### Test ids

```ts
// <button data-testid="submit-order">Place order</button>
page.getByTestId('submit-order');
```

Change the attribute in the config (this repo uses `data-test` because the demo app does):

```ts
export default defineConfig({ use: { testIdAttribute: 'data-test' } });
```

> ⚠️ With `testIdAttribute: 'data-test'`, `getByTestId('x')` does **not** match `data-testid="x"`. Override per file
> with `test.use({ testIdAttribute: 'data-testid' })`.

### Filtering, chaining and picking

```ts
// Chain: search inside another locator
page.getByRole('navigation').getByRole('link', { name: 'Pricing' });

// Filter by text, by a child element, or by visibility
const rows = page.getByRole('row');
rows.filter({ hasText: 'Ann Smith' });
rows.filter({ hasNotText: 'Archived' });
rows.filter({ has: page.getByRole('button', { name: 'Edit' }) });
rows.filter({ hasNot: page.getByText('Paid') });
page.locator('li.item').filter({ visible: true });

// Combine
const saveOrUpdate = page.getByRole('button', { name: 'Save' }).or(page.getByRole('button', { name: 'Update' }));
const enabledSubmit = page.getByRole('button').and(page.getByTestId('submit'));

// Pick by position (only when order is the behaviour under test)
rows.first();
rows.last();
rows.nth(2);         // zero-based

// Give a locator a readable name in reports and traces
const cartBadge = page.getByTestId('cart-badge').describe('Cart badge');
```

**Practical example – act on the right row of a table:**

```ts
const row = page.getByRole('row').filter({ hasText: 'INV-1042' });
await row.getByRole('button', { name: 'Download' }).click();
await expect(row.getByRole('cell').nth(3)).toHaveText('Paid');
```

### Strictness

Actions require **exactly one** match. If a locator matches several elements, the action fails with
*"strict mode violation: … resolved to 3 elements"*. Fix it by making the locator more specific (role + name, chain
inside a container, `filter`) rather than reaching for `.first()`.

| Operation | Multiple matches |
|---|---|
| `click`, `fill`, `check`, `textContent`… | ❌ strict-mode error |
| `count()`, `all()`, `allTextContents()`, `first()`, `nth()` | ✅ allowed |
| `expect(locator).toHaveCount(n)`, `toHaveText([...])` | ✅ allowed |

### Working with lists

```ts
const items = page.getByRole('listitem');
await expect(items).toHaveCount(3);                       // retrying
await expect(items).toHaveText(['Apple', 'Banana', 'Cherry']);
const texts = await items.allTextContents();              // snapshot, no retry
for (const item of await items.all()) {                   // iterate (list must be stable first!)
  await expect(item).toBeVisible();
}
```

### iframes and shadow DOM

```ts
// iframe: two equivalent styles
const frame = page.frameLocator('iframe[title="Payment"]');
await frame.getByLabel('Card number').fill('4242 4242 4242 4242');
await page.locator('iframe[title="Payment"]').contentFrame().getByRole('button', { name: 'Pay' }).click();

// Open shadow DOM is pierced automatically by every locator except XPath
await expect(page.getByText('Shadow text')).toBeVisible();
```

### CSS and XPath (last resort)

```ts
page.locator('#login-form button[type=submit]');   // CSS
page.locator('.card:has-text("Pro plan")');        // Playwright pseudo-class
page.locator('xpath=//table//tr[2]/td[3]');        // XPath – brittle, does not pierce shadow DOM
page.locator('css=article >> text=Read more');     // legacy chaining syntax; prefer .locator().getByText()
```

### Locator do's and don'ts

| ❌ Avoid | ✅ Prefer | Why |
|---|---|---|
| `page.locator('div > div:nth-child(3) > span')` | `page.getByRole('cell', { name: 'Total' })` | Layout changes break CSS chains |
| `page.locator('//button[text()="OK"]')` | `page.getByRole('button', { name: 'OK' })` | Readable, accessible, pierces shadow DOM |
| `.first()` to silence strict mode | Narrow with container / filter | `.first()` hides ambiguous UIs |
| `page.$('…')` / `page.$$('…')` (ElementHandle) | Locators | Handles go stale; no auto-waiting |
| Dynamic ids `#btn-4f9a2` | `getByTestId('save')` | Generated ids change per build |
| Text that changes per locale in multi-locale suites | Role + test id | Stable across languages |

---

## Part 5 – Actions

Every action **auto-waits** for the element to be actionable, then performs it like a real user.

### Actionability checks

| Check | Meaning | Applies to |
|---|---|---|
| **Attached** | In the DOM | all |
| **Visible** | Non-empty box, not `visibility:hidden` | click, hover, check, tap, dblclick… |
| **Stable** | Not animating (same box for 2 frames) | click, hover, check, tap… |
| **Receives events** | Not covered by another element | click, hover, tap… |
| **Enabled** | Not `disabled` | click, fill, check, selectOption… |
| **Editable** | Enabled and not `readonly` | fill, clear, pressSequentially |

If a check never passes, the action fails after `actionTimeout` (or the test timeout) with a log explaining which check
failed (for example *"element is not visible"* or *"<div class=overlay> intercepts pointer events"*).

### Action reference

| Action | Example | Notes |
|---|---|---|
| Navigate | `await page.goto('/orders')` | Relative to `baseURL`; `{ waitUntil: 'domcontentloaded' }` |
| Click | `await btn.click()` | `{ button: 'right' }`, `{ modifiers: ['Shift'] }`, `{ position: { x, y } }`, `{ clickCount: 2 }` |
| Double / right click | `await el.dblclick()` / `click({ button: 'right' })` | |
| Fill text | `await input.fill('hello')` | Clears then sets value; fires `input` |
| Clear | `await input.clear()` | |
| Type key by key | `await input.pressSequentially('hello', { delay: 50 })` | Only for keystroke-sensitive widgets |
| Press key | `await input.press('Enter')` | `Control+A`, `Shift+ArrowDown`, `Meta+C` |
| Check / uncheck | `await box.check()` / `uncheck()` / `setChecked(true)` | Verifies the state changed |
| Select | `await select.selectOption('m')` | by value, `{ label }`, `{ index }`, or array for multi |
| Upload | `await input.setInputFiles('file.pdf')` | array for many, `[]` to clear, or `{ name, mimeType, buffer }` |
| Hover | `await menu.hover()` | |
| Focus / blur | `await el.focus()` / `blur()` | |
| Drag and drop | `await card.dragTo(column)` | or `mouse.down/move/up` for custom widgets |
| Scroll | `await el.scrollIntoViewIfNeeded()` / `page.mouse.wheel(0, 500)` | Actions scroll automatically |
| Tap (touch) | `await el.tap()` | needs `hasTouch: true` |
| Dispatch event | `await el.dispatchEvent('click')` | Bypasses actionability – last resort |

### Examples

```ts
// Forms
await page.getByLabel('First name').fill('Ann');
await page.getByLabel('Country').selectOption({ label: 'India' });
await page.getByLabel('Skills').selectOption(['ts', 'sql']);        // multi-select
await page.getByRole('radio', { name: 'Express delivery' }).check();
await page.getByRole('checkbox', { name: 'I agree' }).check();
await page.getByRole('button', { name: 'Submit' }).click();

// Keyboard
await page.getByRole('textbox', { name: 'Search' }).press('Control+A');
await page.keyboard.type('replacement text');
await page.keyboard.press('Escape');
await page.keyboard.down('Shift'); await page.keyboard.press('ArrowDown'); await page.keyboard.up('Shift');

// Mouse (custom canvas / drawing widgets)
await page.mouse.move(100, 100);
await page.mouse.down();
await page.mouse.move(200, 150, { steps: 10 });
await page.mouse.up();

// File upload from memory – no file on disk needed
await page.getByLabel('Attachment').setInputFiles({ name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });

// Upload through a native file chooser (no <input> you can reach)
const chooserPromise = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Choose file' }).click();
await (await chooserPromise).setFiles('tests/data/invoice.pdf');

// Content-editable / rich text editors
await page.locator('[contenteditable]').fill('Plain text works for contenteditable');
```

### fill vs pressSequentially vs type

| Method | Behaviour | Use |
|---|---|---|
| `fill()` | Sets the whole value at once, fires `input` | **Default** for inputs |
| `pressSequentially()` | Presses each key (keydown/keypress/keyup) | Autocomplete, masks, per-key handlers |
| `keyboard.type()` | Types into whatever has focus | After focusing a custom widget |
| `type()` | **Deprecated** | Don't use |

### Forcing actions

`click({ force: true })` skips actionability checks. It hides real bugs (a covering overlay, a disabled button) and
is banned by ESLint in this repo. Instead: close the overlay, wait for the spinner to disappear, or use
`page.addLocatorHandler` ([Part 14](#overlays-popups-and-cookie-banners)).

---

## Part 6 – Assertions

### Web-first (auto-retrying) assertions

`await expect(locator).toX()` polls until the condition is met or `expect.timeout` (default 5 s) passes. This is how
Playwright handles asynchronous UIs **without sleeps**.

```ts
await expect(page.getByRole('status')).toHaveText('Saved');   // waits for the async save to finish
```

| Assertion | Passes when |
|---|---|
| `toBeVisible()` / `toBeHidden()` | Element visible / hidden or absent |
| `toBeAttached()` | In the DOM (visible or not) |
| `toBeEnabled()` / `toBeDisabled()` | Enabled / disabled |
| `toBeEditable()` | Enabled and not read-only |
| `toBeChecked()` / `toBeChecked({ checked: false })` | Checkbox / radio state |
| `toBeFocused()` | Has keyboard focus |
| `toBeEmpty()` | No text / empty input |
| `toBeInViewport()` | Intersects the viewport (`{ ratio: 0.5 }`) |
| `toHaveText(text \| regex \| array)` | Full text matches (array = list of elements) |
| `toContainText(text \| array)` | Text contains substring(s) |
| `toHaveValue(v)` / `toHaveValues([...])` | Input value / multi-select values |
| `toHaveAttribute(name, value?)` | Attribute present / equals |
| `toHaveClass(regex \| string)` / `toContainClass('btn')` | Full class string / contains class(es) |
| `toHaveCSS(prop, value)` | Computed style |
| `toHaveCount(n)` | Number of matched elements |
| `toHaveId(id)` | `id` attribute |
| `toHaveJSProperty(prop, value)` | DOM property, e.g. `'files.length'` |
| `toHaveRole(role)` | ARIA role |
| `toHaveAccessibleName(name)` / `toHaveAccessibleDescription(d)` / `toHaveAccessibleErrorMessage(m)` | Accessibility tree |
| `toMatchAriaSnapshot(yaml)` | Accessibility tree structure ([Part 16](#aria-snapshots)) |
| `toHaveScreenshot(name)` | Visual comparison ([Part 16](#visual-regression)) |
| `expect(page).toHaveURL(url \| regex)` | Page URL |
| `expect(page).toHaveTitle(t)` | Document title |
| `expect(response).toBeOK()` | API response status 2xx |

All support `.not`, a custom `timeout`, and a custom message:

```ts
await expect(page.getByText('Loading')).not.toBeVisible();
await expect(page.getByRole('alert'), 'error banner should explain the failure').toContainText('Invalid', { timeout: 10_000 });
```

### Generic (non-retrying) assertions

For plain values – they check once, immediately:

| Assertion | Example |
|---|---|
| `toBe` / `toEqual` / `toStrictEqual` | `expect(total).toBe(42)`, `expect(user).toEqual({ id: 1, name: 'Ann' })` |
| `toBeTruthy` / `toBeFalsy` / `toBeNull` / `toBeUndefined` / `toBeDefined` | |
| `toBeGreaterThan(OrEqual)` / `toBeLessThan(OrEqual)` / `toBeCloseTo(n, digits)` | money: `toBeCloseTo(9.99, 2)` |
| `toContain(item)` / `toContainEqual(obj)` / `toHaveLength(n)` | arrays, strings |
| `toMatch(regex)` / `toMatchObject(partial)` / `toHaveProperty(path, v)` | |
| `toThrow(msg?)` | `expect(() => parse('x')).toThrow(/invalid/)` |
| `expect.any(Number)`, `expect.stringContaining('x')`, `expect.arrayContaining([...])`, `expect.objectContaining({...})` | asymmetric matchers inside `toEqual` |

> ❌ `expect(await locator.isVisible()).toBe(true)` checks **once** and is flaky.
> ✅ `await expect(locator).toBeVisible()` retries. ESLint rule `playwright/prefer-web-first-assertions` catches this.

### Soft assertions

Record a failure but keep going, to see every problem in one run:

```ts
await expect.soft(page.getByTestId('name')).toHaveText('Ann');
await expect.soft(page.getByTestId('plan')).toHaveText('Pro');
expect(test.info().errors).toHaveLength(0);   // optional: stop here if any soft assertion failed
```

### Polling and retrying blocks

```ts
// Poll any async value until it matches (API state, file contents, DB row…)
await expect.poll(async () => (await request.get('/api/jobs/42')).json().then((j) => j.status), {
  message: 'job should finish', timeout: 30_000, intervals: [1_000, 2_000, 5_000],
}).toBe('done');

// Retry a whole block until every assertion inside passes
await expect(async () => {
  const response = await page.request.get('/api/health');
  expect(response.status()).toBe(200);
}).toPass({ timeout: 20_000, intervals: [1_000] });
```

### Configuring expect

```ts
// Per file / suite
const slowExpect = expect.configure({ timeout: 15_000 });
await slowExpect(page.getByText('Report ready')).toBeVisible();

// Soft by default
const softExpect = expect.configure({ soft: true });
```

### Custom matchers

```ts
// src/base/fixtures/matchers.ts
import { expect as base, type Locator } from '@playwright/test';

export const expect = base.extend({
  async toHaveMoney(locator: Locator, expected: number) {
    const text = (await locator.textContent()) ?? '';
    const actual = Number(text.replace(/[^\d.-]/g, ''));
    const pass = Math.abs(actual - expected) < 0.005;
    return {
      pass,
      name: 'toHaveMoney',
      message: () => `expected ${locator} to show ${expected}, got ${actual} ("${text}")`,
    };
  },
});
// usage: await expect(page.getByTestId('total')).toHaveMoney(32.39);
```

Merge several `expect` extensions with `mergeExpects(expectA, expectB)`.

### Waiting – the complete picture

**You almost never need an explicit wait.** Actions and web-first assertions wait for you.

| Need | ✅ Use | ❌ Not |
|---|---|---|
| Element appears / disappears | `await expect(loc).toBeVisible()` / `.toBeHidden()` | `waitForTimeout(3000)` |
| Synchronise inside a page object (no assertion) | `await loc.waitFor({ state: 'visible' })` | `waitForSelector` with CSS |
| URL changes | `await page.waitForURL('**/dashboard')` or `expect(page).toHaveURL(...)` | polling `page.url()` |
| A network call finishes | `const r = page.waitForResponse('**/api/orders'); await click; await r;` | `waitForLoadState('networkidle')` |
| A popup / download / dialog | `page.waitForEvent('popup' / 'download')` started **before** the click | Sleeping |
| Page loaded | `page.goto(url, { waitUntil: 'domcontentloaded' })` + assert a ready element | `networkidle` |
| Anything else async | `expect.poll` / `toPass` | Loops with sleeps |

> `page.waitForTimeout()` and `networkidle` are discouraged: sleeps make tests slow *and* flaky, and `networkidle`
> never settles on apps with polling, analytics or websockets. Both are lint errors in this repo.

### Timeouts

```mermaid
flowchart LR
  G[globalTimeout<br/>whole run, default none] --> T[timeout<br/>per test incl. hooks & fixtures, default 30 s]
  T --> E[expect.timeout<br/>per assertion, default 5 s]
  T --> A[actionTimeout<br/>per action, default none = test timeout]
  T --> N[navigationTimeout<br/>goto / waitForURL, default none]
```

| Timeout | Default | Set in config | Set in test |
|---|---|---|---|
| Test | 30 000 ms | `timeout: 60_000` | `test.setTimeout(120_000)`, `test.slow()` (×3) |
| Assertion | 5 000 ms | `expect: { timeout: 10_000 }` | `expect(loc).toBeVisible({ timeout: 20_000 })` |
| Action | 0 (= test timeout) | `use: { actionTimeout: 15_000 }` | `click({ timeout: 5_000 })` |
| Navigation | 0 (= test timeout) | `use: { navigationTimeout: 30_000 }` | `goto(url, { timeout })` |
| Global | none | `globalTimeout: 60 * 60_000` | – |
| Fixture | test timeout | `{ timeout: 60_000 }` on the fixture | – |


---

## Part 7 – Organising tests

### describe, hooks and execution order

```ts
import { test, expect } from '@playwright/test';

test.describe('Cart', () => {
  test.beforeAll(async ({ browser }) => { /* once per worker, before the first test of this describe */ });
  test.beforeEach(async ({ page }) => { await page.goto('/shop'); });
  test.afterEach(async ({ page }, testInfo) => {
    if (testInfo.status !== testInfo.expectedStatus) console.log(`Failed at ${page.url()}`);
  });
  test.afterAll(async () => { /* once per worker, after the last test */ });

  test('adds an item', async ({ page }) => { /* … */ });
  test('removes an item', async ({ page }) => { /* … */ });
});
```

```mermaid
sequenceDiagram
  participant W as Worker
  W->>W: worker fixtures (setup)
  W->>W: beforeAll
  loop each test
    W->>W: test fixtures (page, context…) setup
    W->>W: beforeEach
    W->>W: test body
    W->>W: afterEach
    W->>W: test fixtures teardown (reverse order)
  end
  W->>W: afterAll
  W->>W: worker fixtures teardown
```

> ⚠️ After a **failure**, Playwright discards the worker and starts a new one for the next test, so `beforeAll` runs
> again. Never rely on state shared between tests through `beforeAll` variables. Prefer fixtures.

### Tags, annotations and filtering

```ts
test('checkout', { tag: ['@smoke', '@critical'] }, async ({ page }) => { /* … */ });

test.describe('Reports', { tag: '@regression' }, () => { /* all tests inherit the tag */ });

test('known bug', {
  annotation: { type: 'issue', description: 'https://jira.example.com/BUG-123' },
}, async ({ page }) => { /* … */ });
```

```bash
npx playwright test --grep @smoke                  # tag or title regex
npx playwright test --grep "@smoke|@critical"      # OR
npx playwright test --grep "(?=.*@smoke)(?=.*@api)" # AND
npx playwright test --grep-invert @slow            # exclude
```

| Modifier | Effect |
|---|---|
| `test.only(...)` / `describe.only` | Run only this (never commit – `forbidOnly` fails CI) |
| `test.skip(...)` | Skip unconditionally |
| `test.skip(condition, 'reason')` | Skip conditionally, e.g. `test.skip(browserName === 'webkit', 'not supported')` |
| `test.fixme(...)` | Skip and mark as "needs fixing" |
| `test.fail(...)` | Expected to fail; passes only if it fails (track known bugs) |
| `test.slow()` | Triple the timeout |
| `test.setTimeout(ms)` | Set this test's timeout |
| `test.info()` | Access `TestInfo` anywhere in a test |

### Parameterised (data-driven) tests

```ts
const cases = [
  { user: 'locked_out_user', error: 'locked out' },
  { user: 'unknown',         error: 'do not match' },
];

for (const { user, error } of cases) {
  test(`login is refused for ${user}`, async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Username').fill(user);
    await page.getByLabel('Password').fill(process.env.APP_PASSWORD!);
    await page.getByRole('button', { name: 'Login' }).click();
    await expect(page.getByRole('alert')).toContainText(error);
  });
}
```

Titles must be unique, so include the parameter. Load larger data sets from JSON or CSV at module level:

```ts
import fs from 'node:fs';
const users = JSON.parse(fs.readFileSync('tests/data/dev/users.json', 'utf8')) as Array<{ name: string }>;
// CSV: split lines, or use a parser package such as csv-parse/sync
```

**Parameterise a whole project** with options ([Part 8](#fixture-options)) – e.g. run the same suite as `admin` and
`viewer` projects.

### Steps

Steps group actions in the report, trace and HTML output:

```ts
test('purchase', async ({ page }) => {
  await test.step('Add to cart', async () => { /* … */ });
  await test.step('Pay', async () => { /* … */ }, { timeout: 20_000 });
  const orderId = await test.step('Read order id', async () => page.getByTestId('order-id').innerText());
});
```

`{ box: true }` reports a failure at the step call instead of deep inside a helper – useful in page objects.

### Parallel and serial modes

| Mode | How | Behaviour |
|---|---|---|
| Default | – | Files run in parallel; tests **within a file** run in order in one worker |
| Fully parallel | `fullyParallel: true` (config) or `test.describe.configure({ mode: 'parallel' })` | Every test may run in a different worker |
| Serial | `test.describe.configure({ mode: 'serial' })` | Ordered; if one fails, the rest are skipped. Avoid – write independent tests |
| Default + retries per group | `test.describe.configure({ retries: 2 })` | Override retries for a group |

### TestInfo – runtime information

```ts
test('example', async ({ page }, testInfo) => {
  testInfo.title;                 // 'example'
  testInfo.project.name;          // 'chromium'
  testInfo.retry;                 // 0 on first attempt
  testInfo.tags;                  // ['@smoke']
  testInfo.outputPath('data.json');                       // a per-test output file path
  await testInfo.attach('log', { body: 'text', contentType: 'text/plain' });
  await testInfo.attach('screenshot', { body: await page.screenshot(), contentType: 'image/png' });
  testInfo.annotations.push({ type: 'perf', description: '1.2 s' });
});
```

### Global setup and teardown

| Option | How | Gets fixtures / trace / report? |
|---|---|---|
| **Setup project** (recommended) | A project whose tests prepare state; others `dependencies: ['setup']` | ✅ yes |
| `globalSetup` / `globalTeardown` | A file exporting `async (config) => {}` | ❌ no (plain function) |
| Project `teardown` | `{ name: 'setup', teardown: 'cleanup' }` | ✅ yes |

---

## Part 8 – Fixtures

Fixtures are Playwright's dependency injection: a test **asks** for what it needs by name, and Playwright builds it,
hands it over and cleans it up.

### Built-in fixtures

| Fixture | Scope | What it is |
|---|---|---|
| `page` | test | A new tab in a new context |
| `context` | test | The test's `BrowserContext` |
| `browser` | worker | The shared browser |
| `browserName` | worker | `'chromium' \| 'firefox' \| 'webkit'` |
| `request` | test | `APIRequestContext` for API calls (uses `baseURL`) |
| `playwright` | worker | The Playwright library (e.g. `playwright.request.newContext()`) |

### Writing custom fixtures

```ts
// fixtures.ts
import { test as base, expect } from '@playwright/test';
import { LoginPage } from './pages/login.page';

type Fixtures = {
  loginPage: LoginPage;
  user: { name: string; password: string };
};

export const test = base.extend<Fixtures>({
  user: async ({}, use) => {
    await use({ name: 'standard_user', password: process.env.APP_PASSWORD! });
  },
  loginPage: async ({ page }, use) => {
    const loginPage = new LoginPage(page);   // setup
    await use(loginPage);                    // the test runs here
    // teardown (runs even if the test failed)
  },
});
export { expect };
```

```ts
// any.spec.ts
import { test, expect } from './fixtures';

test('signs in', async ({ loginPage, user, page }) => {
  await loginPage.open();
  await loginPage.login(user.name, user.password);
  await expect(page).toHaveURL(/inventory/);
});
```

**Fixture rules:**
- Fixtures are **lazy**: created only if the test (or another fixture) uses them.
- Code before `await use()` is setup, code after is teardown – teardown runs in **reverse order** of setup.
- `{}` as first argument means "no dependencies" (keep the empty pattern; ESLint `no-empty-pattern` is disabled for this).

### Fixture with cleanup – create test data, delete it afterwards

```ts
export const test = base.extend<{ customer: { id: string; email: string } }>({
  customer: async ({ request }, use) => {
    const response = await request.post('/api/customers', { data: { email: `e2e-${Date.now()}@example.test` } });
    expect(response.ok()).toBeTruthy();
    const customer = await response.json();
    await use(customer);
    await request.delete(`/api/customers/${customer.id}`);   // always cleaned up
  },
});
```

### Worker-scoped and automatic fixtures

```ts
export const test = base.extend<{ log: Logger }, { db: DbClient }>({
  // Created once per worker and shared by its tests
  db: [async ({}, use) => {
    const db = await DbClient.connect(process.env.DB_URL!);
    await use(db);
    await db.close();
  }, { scope: 'worker' }],

  // Runs for every test even if not requested
  log: [async ({}, use, testInfo) => {
    const log = createLogger(testInfo.title);
    await use(log);
    await testInfo.attach('log', { body: log.text() });
  }, { auto: true }],
});
```

| Option | Values | Purpose |
|---|---|---|
| `scope` | `'test'` (default) / `'worker'` | Lifetime |
| `auto` | `true` | Run even when not requested |
| `timeout` | ms | Separate timeout for slow fixtures |
| `box` | `true` | Hide the fixture's steps in reports |
| `title` | string | Name shown in reports |

### Fixture options

Options are fixtures with a default that **config or `test.use` can override** – ideal for parameterising projects:

```ts
export type Options = { role: 'admin' | 'viewer' };

export const test = base.extend<Options & { dashboard: DashboardPage }>({
  role: ['viewer', { option: true }],
  dashboard: async ({ page, role }, use) => {
    await use(new DashboardPage(page, role));
  },
});

// playwright.config.ts
projects: [
  { name: 'admin',  use: { role: 'admin' } },
  { name: 'viewer', use: { role: 'viewer' } },
],

// or in one file
test.use({ role: 'admin' });
```

### Overriding built-in fixtures

```ts
export const test = base.extend({
  page: async ({ page }, use) => {
    page.on('pageerror', (e) => console.error('Uncaught:', e.message));   // add behaviour to every page
    await page.goto('/');                                                  // start every test at home
    await use(page);
  },
});
```

### Layering and merging

```ts
// Layer fixtures: base -> api -> pages  (this repo's pattern)
const apiTest = baseTest.extend<ApiFixtures>({ /* … */ });
export const test = apiTest.extend<PageFixtures>({ /* … */ });

// Or merge independent fixture modules
import { mergeTests } from '@playwright/test';
export const test = mergeTests(dbTest, a11yTest, pagesTest);
```

### Fixtures vs hooks

| | Fixtures | `beforeEach` / `afterEach` |
|---|---|---|
| Reuse across files | ✅ import once | ❌ copy per file |
| Only when needed | ✅ lazy | ❌ always run |
| Typed | ✅ | – |
| Teardown guaranteed | ✅ | ✅ |
| Composable / overridable | ✅ | ❌ |

---

## Part 9 – Page Object Model (POM)

A **page object** wraps one page (or component) of the application: it owns the **locators** and exposes
**intent-level actions**. Tests then read like the business flow and a UI change is fixed in one place.

```mermaid
classDiagram
  class BasePage {
    +page: Page
    #path: string
    #readyLocator: Locator
    +open()
    +waitForReady()
  }
  class LoginPage {
    +username: Locator
    +password: Locator
    +error: Locator
    +login(user, pass)
  }
  class InventoryPage {
    +header: HeaderComponent
    +items: Locator
    +addToCart(...names)
    +sortBy(option)
  }
  class HeaderComponent {
    +cartBadge: Locator
    +openCart()
    +logout()
  }
  BasePage <|-- LoginPage
  BasePage <|-- InventoryPage
  InventoryPage *-- HeaderComponent
```

### Base page

```ts
import type { Locator, Page } from '@playwright/test';

export abstract class BasePage {
  protected abstract readonly path: string;
  protected abstract readonly readyLocator: Locator;

  constructor(readonly page: Page) {}

  async open(): Promise<this> {
    await this.page.goto(this.path);
    await this.waitForReady();
    return this;
  }

  /** Synchronisation, not verification. */
  async waitForReady(): Promise<this> {
    await this.readyLocator.waitFor({ state: 'visible' });
    return this;
  }
}
```

### A page object

```ts
import type { Locator } from '@playwright/test';
import { BasePage } from './base.page';

export class LoginPage extends BasePage {
  protected readonly path = '/login';
  readonly username: Locator = this.page.getByLabel('Username');
  readonly password: Locator = this.page.getByLabel('Password');
  readonly submit: Locator = this.page.getByRole('button', { name: 'Sign in' });
  readonly error: Locator = this.page.getByRole('alert');
  protected readonly readyLocator = this.submit;

  async login(user: string, pass: string): Promise<void> {
    await this.username.fill(user);
    await this.password.fill(pass);
    await this.submit.click();
  }
}
```

### A reusable component

```ts
export class HeaderComponent {
  readonly root: Locator;
  readonly cartBadge: Locator;
  constructor(private readonly page: Page) {
    this.root = page.getByRole('banner');
    this.cartBadge = this.root.getByTestId('cart-badge');
  }
  async openCart() { await this.root.getByRole('link', { name: 'Cart' }).click(); }
}
// used as a property: inventoryPage.header.openCart()
```

### The test – assertions stay in the spec

```ts
test('locked user sees an error', async ({ loginPage }) => {
  await loginPage.open();
  await loginPage.login('locked_out_user', process.env.APP_PASSWORD!);
  await expect(loginPage.error).toContainText('locked out');
});
```

### POM rules

| Rule | Why |
|---|---|
| Locators are `readonly` fields, built with `getByRole` / `getByLabel` / `getByTestId` | One place to change, accessible by design |
| Methods express **user intent** (`login`, `addToCart`), not clicks (`clickButton3`) | Tests read like requirements |
| **No assertions in page objects**; expose locators and let specs assert | Same page object serves positive and negative tests |
| `waitFor` is fine in page objects for synchronisation | It is not a verification |
| Inject page objects with fixtures, never `new LoginPage(page)` in specs | Less boilerplate, consistent setup |
| Shared parts (header, modal, table) become **components** | Reuse across pages |
| Return data (`priceOf(name)`) rather than booleans to assert on | Clear failure messages in the spec |
| Keep page objects free of test data | Data lives in test-data files or generators |

> Some teams put `expectX()` helpers in page objects. It works, but couples pages to one expectation; this repo
> keeps assertions in specs and enforces it with ESLint.

---

## Part 10 – Configuration

### A complete, annotated config

```ts
// playwright.config.ts
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',                      // where tests live
  testMatch: '**/*.spec.ts',               // which files are tests
  outputDir: 'test-results',               // traces, screenshots, videos
  fullyParallel: true,                     // parallelise tests inside files too
  forbidOnly: !!process.env.CI,            // fail CI if test.only was committed
  retries: process.env.CI ? 2 : 0,         // retry flaky failures on CI
  workers: process.env.CI ? 4 : undefined, // undefined = half the CPU cores
  timeout: 30_000,                         // per test
  expect: { timeout: 5_000, toHaveScreenshot: { maxDiffPixelRatio: 0.01 } },
  reporter: [['list'], ['html', { open: 'never' }], ['junit', { outputFile: 'results/junit.xml' }]],
  globalSetup: './global-setup.ts',

  use: {                                   // defaults for every project
    baseURL: process.env.BASE_URL ?? 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 10_000,
    navigationTimeout: 30_000,
    testIdAttribute: 'data-testid',
    locale: 'en-GB',
    timezoneId: 'Europe/London',
    ignoreHTTPSErrors: false,
    extraHTTPHeaders: { 'x-test-run': 'e2e' },
  },

  projects: [
    { name: 'setup', testMatch: /.*\.setup\.ts/ },
    { name: 'chromium', use: { ...devices['Desktop Chrome'], storageState: '.auth/user.json' }, dependencies: ['setup'] },
    { name: 'firefox',  use: { ...devices['Desktop Firefox'], storageState: '.auth/user.json' }, dependencies: ['setup'] },
    { name: 'webkit',   use: { ...devices['Desktop Safari'], storageState: '.auth/user.json' }, dependencies: ['setup'] },
    { name: 'mobile',   use: { ...devices['iPhone 15'] } },
    { name: 'edge',     use: { ...devices['Desktop Edge'], channel: 'msedge' } },
    { name: 'api',      testMatch: /api\/.*\.spec\.ts/ },
  ],

  webServer: {                             // start the app before tests (local dev / CI)
    command: 'npm run start',
    url: 'http://localhost:3000/health',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
```

### `use` options reference

| Option | Example | Purpose |
|---|---|---|
| `baseURL` | `'https://qa.example.com'` | Lets you `goto('/path')` and `request.get('/api')` |
| `headless` | `false` | Show the browser (or `--headed`) |
| `channel` | `'chrome'`, `'msedge'`, `'chrome-beta'` | Use the branded browser installed on the machine |
| `viewport` | `{ width: 1280, height: 720 }` / `null` | Window size |
| `deviceScaleFactor`, `isMobile`, `hasTouch`, `userAgent` | | Device emulation (set by `devices[...]`) |
| `locale`, `timezoneId` | `'de-DE'`, `'Europe/Berlin'` | Internationalisation |
| `geolocation`, `permissions` | `{ latitude, longitude }`, `['geolocation']` | Location features |
| `colorScheme`, `reducedMotion` | `'dark'`, `'reduce'` | Media emulation |
| `offline` | `true` | No network |
| `storageState` | `'.auth/user.json'` | Start signed in |
| `httpCredentials` | `{ username, password }` | HTTP basic auth |
| `extraHTTPHeaders` | `{ Authorization: … }` | Headers on every request |
| `ignoreHTTPSErrors` | `true` | Self-signed certificates in test envs |
| `proxy` | `{ server: 'http://proxy:8080' }` | Corporate proxies |
| `clientCertificates` | `[{ origin, certPath, keyPath }]` | Mutual TLS |
| `javaScriptEnabled` | `false` | No-JS testing |
| `screenshot` | `'off' \| 'on' \| 'only-on-failure'` | |
| `video` | `'off' \| 'on' \| 'retain-on-failure' \| 'on-first-retry'` | |
| `trace` | `'off' \| 'on' \| 'retain-on-failure' \| 'on-first-retry' \| 'on-all-retries'` | |
| `launchOptions` | `{ slowMo: 250, args: [...] }` | Browser launch flags |
| `testIdAttribute` | `'data-test'` | Attribute for `getByTestId` |

### Projects and dependencies

```mermaid
flowchart LR
  H[health<br/>is the app up?] --> S[setup<br/>sign in, save storageState]
  S --> C[chromium]
  S --> F[firefox]
  S --> M[mobile]
  H --> A[api]
  S -. teardown .-> T[cleanup]
```

- `dependencies: ['setup']` – run `setup` first; if it fails, dependents are not run.
- `teardown: 'cleanup'` on a project – run `cleanup` after all its dependents finish.
- `--no-deps` skips dependencies for quick local runs.
- Projects can override anything: `testDir`, `testMatch`, `testIgnore`, `retries`, `timeout`, `use`, `grep`.

### Environments and .env files

```ts
// playwright.config.ts
import dotenv from 'dotenv';
import path from 'node:path';
dotenv.config({ path: path.resolve(__dirname, `.env.${process.env.TEST_ENV ?? 'dev'}`) });

export default defineConfig({ use: { baseURL: process.env.BASE_URL } });
```

```bash
TEST_ENV=qa npx playwright test          # bash
$env:TEST_ENV='qa'; npx playwright test  # PowerShell
```

Validate environment variables with a schema (zod) so a typo fails fast with a clear message – see
`src/utils/env.ts` in this repo. **Never commit secrets** in `.env` files; see [Part 11](#part-11--authentication).

### Running on branded browsers and cloud browsers

| Target | Config |
|---|---|
| Google Chrome | `use: { channel: 'chrome' }` |
| Microsoft Edge | `use: { channel: 'msedge' }` |
| Azure Playwright Workspaces | `createAzurePlaywrightConfig(config, { credential })` from `@azure/playwright` |
| Remote browser server | `use: { connectOptions: { wsEndpoint: 'ws://grid:3000/' } }` (server started with `npx playwright run-server`) |


---

## Part 11 – Authentication

Signing in through the UI in every test is slow and flaky. Sign in **once**, save the browser's **storageState**
(cookies + localStorage), and start every test with it.

```mermaid
flowchart LR
  S[setup project<br/>auth.setup.ts] -->|login once| ST[(.auth/user.json<br/>cookies + localStorage)]
  ST --> T1[test 1 starts signed in]
  ST --> T2[test 2 starts signed in]
  ST --> T3[test N …]
```

### Setup project (recommended)

```ts
// tests/auth.setup.ts
import { test as setup, expect } from '@playwright/test';
const authFile = '.auth/user.json';   // add .auth/ to .gitignore – it contains session tokens!

setup('authenticate', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Username').fill(process.env.APP_USER!);
  await page.getByLabel('Password').fill(process.env.APP_PASSWORD!);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/dashboard/);              // wait until fully signed in
  await page.context().storageState({ path: authFile });
});
```

```ts
// playwright.config.ts
projects: [
  { name: 'setup', testMatch: /.*\.setup\.ts/ },
  { name: 'chromium', use: { ...devices['Desktop Chrome'], storageState: '.auth/user.json' }, dependencies: ['setup'] },
],
```

### Sign in through the API (faster)

```ts
setup('authenticate via API', async ({ request }) => {
  await request.post('/api/login', { data: { user: process.env.APP_USER, password: process.env.APP_PASSWORD } });
  await request.storageState({ path: '.auth/user.json' });  // cookies set by the API response
});
```

### Multiple roles

```ts
// auth.setup.ts – one setup per role
for (const role of ['admin', 'viewer'] as const) {
  setup(`authenticate as ${role}`, async ({ page }) => {
    /* … sign in with role credentials … */
    await page.context().storageState({ path: `.auth/${role}.json` });
  });
}

// admin.spec.ts
test.use({ storageState: '.auth/admin.json' });

// two roles in one test (e.g. admin approves what a viewer requested)
test('approval flow', async ({ browser }) => {
  const adminContext = await browser.newContext({ storageState: '.auth/admin.json' });
  const viewerContext = await browser.newContext({ storageState: '.auth/viewer.json' });
  const admin = await adminContext.newPage();
  const viewer = await viewerContext.newPage();
  /* … */
  await adminContext.close(); await viewerContext.close();
});
```

### Signed-out tests in a signed-in project

```ts
test.use({ storageState: { cookies: [], origins: [] } });
```

### One account per worker (when tests change account state)

```ts
export const test = base.extend<{}, { workerStorageState: string }>({
  storageState: ({ workerStorageState }, use) => use(workerStorageState),
  workerStorageState: [async ({ browser }, use) => {
    const id = test.info().parallelIndex;                 // 0..workers-1
    const file = `.auth/worker-${id}.json`;
    const page = await browser.newPage({ storageState: undefined });
    /* sign in as `user${id}` */
    await page.context().storageState({ path: file });
    await page.close();
    await use(file);
  }, { scope: 'worker' }],
});
```

### Other authentication types

| Type | How |
|---|---|
| HTTP basic auth | `use: { httpCredentials: { username, password } }` |
| Bearer token for APIs | `extraHTTPHeaders: { Authorization: \`Bearer ${token}\` }` on the request context |
| Session storage (some SPAs) | Save with `page.evaluate(() => JSON.stringify(sessionStorage))`, restore with `context.addInitScript` |
| SSO / MFA | Use a test tenant without MFA, a TOTP secret (generate codes in the test), or API sign-in |
| Client certificates (mTLS) | `use: { clientCertificates: [{ origin, certPath, keyPath }] }` |
| `storageState` with IndexedDB | `context.storageState({ path, indexedDB: true })` |

### Secrets – never in code

| ❌ | ✅ |
|---|---|
| `fill('P@ssw0rd!')` in a spec | `fill(process.env.APP_PASSWORD!)` or `secrets.get('APP_PASSWORD')` (repo) |
| Passwords in JSON test data | Secret store, CI secrets, Azure Key Vault |
| Committing `.auth/` or `.env` | `.gitignore` them |
| `console.log(token)` | Log names, never values |

> `fill(secret)` shows the value in the step title of HTML/trace reports. This repo's `BasePage.fillSecret()` enters
> secrets without a visible step title; traces and videos still record the screen, so mask fields in screenshots.

---

## Part 12 – API testing

Playwright tests HTTP APIs with `APIRequestContext` – no browser needed, so API tests are fast.

### Basics with the `request` fixture

```ts
import { test, expect } from '@playwright/test';

test('create and read a user', async ({ request }) => {
  const created = await request.post('/api/users', { data: { name: 'Ann', job: 'QA' } });   // JSON body
  expect(created.status()).toBe(201);
  const user = await created.json();
  expect(user).toMatchObject({ name: 'Ann', job: 'QA', id: expect.any(String) });

  const fetched = await request.get(`/api/users/${user.id}`);
  await expect(fetched).toBeOK();                       // 2xx
  expect(fetched.headers()['content-type']).toContain('application/json');
});
```

### Request options

| Option | Example | Purpose |
|---|---|---|
| `data` | `{ name: 'Ann' }` | JSON body (object) or string/Buffer |
| `form` | `{ user: 'a', pass: 'b' }` | `application/x-www-form-urlencoded` |
| `multipart` | `{ file: { name, mimeType, buffer }, note: 'x' }` | File uploads |
| `params` | `{ page: 2, q: 'shoes' }` | Query string |
| `headers` | `{ Authorization: 'Bearer …' }` | Per request |
| `timeout` | `10_000` | Per request |
| `failOnStatusCode` | `true` | Throw on non-2xx |
| `maxRedirects` | `0` | Test redirects |

| Response method | Returns |
|---|---|
| `status()`, `statusText()`, `ok()` | Status info |
| `headers()`, `headersArray()` | Headers |
| `json()`, `text()`, `body()` | Body |
| `url()` | Final URL |

### A dedicated API context with its own base URL and auth

```ts
test.describe('Orders API', () => {
  let api: APIRequestContext;
  test.beforeAll(async ({ playwright }) => {
    api = await playwright.request.newContext({
      baseURL: 'https://api.example.com',
      extraHTTPHeaders: { Authorization: `Bearer ${process.env.API_TOKEN}`, Accept: 'application/json' },
    });
  });
  test.afterAll(async () => { await api.dispose(); });

  test('lists orders', async () => {
    const response = await api.get('/v1/orders', { params: { status: 'open' } });
    await expect(response).toBeOK();
  });
});
```

Better: make it a fixture (see this repo's app fixtures, `src/apps/<app>/fixture.ts`).

### Contract (schema) validation with zod

```ts
import { z } from 'zod';
const User = z.object({ id: z.number(), email: z.email(), roles: z.array(z.enum(['admin', 'user'])) });

test('user matches the contract', async ({ request }) => {
  const body = await (await request.get('/api/users/1')).json();
  const result = User.safeParse(body);
  expect(result.success, result.success ? '' : JSON.stringify(result.error.issues, null, 2)).toBe(true);
});
```

### Hybrid tests – API for setup, UI for the behaviour

```mermaid
sequenceDiagram
  participant T as Test
  participant API as Backend API
  participant UI as Browser
  T->>API: POST /orders (seed data – fast)
  T->>UI: open /orders/42 and verify the screen
  T->>API: DELETE /orders/42 (cleanup in fixture teardown)
```

```ts
test('order appears in history', async ({ page, request }) => {
  const order = await (await request.post('/api/orders', { data: { sku: 'ABC', qty: 2 } })).json();
  await page.goto(`/orders/${order.id}`);
  await expect(page.getByRole('heading')).toHaveText(`Order ${order.id}`);
});
```

`page.request` shares cookies with the page – use it to call the API **as the signed-in user**:

```ts
const response = await page.request.get('/api/me');
```

### API testing tips

| Tip | Detail |
|---|---|
| Validate status **and** body | `toBeOK()` alone misses wrong payloads |
| Use schemas | Catch contract drift (zod, ajv) |
| Make data unique | `email: \`e2e-${Date.now()}@example.test\`` |
| Clean up | Delete created records in fixture teardown |
| Don't retry non-idempotent calls blindly | A retried POST can create duplicates |
| Measure time | `const t = Date.now(); …; expect(Date.now() - t).toBeLessThan(1000)` |
| GraphQL | `request.post('/graphql', { data: { query, variables } })` |

---

## Part 13 – Network: mocking, intercepting, waiting

### route – intercept requests

```ts
// Mock a JSON API
await page.route('**/api/users', (route) => route.fulfill({ json: [{ id: 1, name: 'Ann' }] }));

// Mock with status, headers, body
await page.route('**/api/orders', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' }));

// Block images, fonts, analytics (faster, fewer flakes)
await page.route('**/*.{png,jpg,jpeg,woff2}', (route) => route.abort());
await page.route(/google-analytics|hotjar/, (route) => route.abort());

// Modify a real response
await page.route('**/api/products', async (route) => {
  const response = await route.fetch();                       // real call
  const json = await response.json();
  json.items[0].price = 0;                                    // change one field
  await route.fulfill({ response, json });
});

// Change the request (headers, method, post data)
await page.route('**/api/**', (route) => route.continue({ headers: { ...route.request().headers(), 'x-feature': 'on' } }));

// Fall through to the next handler / only some requests
await page.route('**/api/**', (route) => (route.request().method() === 'GET' ? route.fallback() : route.abort()));

// Simulate slow network
await page.route('**/api/search', async (route) => { await new Promise((r) => setTimeout(r, 2000)); await route.continue(); });

// Remove
await page.unroute('**/api/users');
await page.unrouteAll({ behavior: 'ignoreErrors' });
```

| Route method | Effect |
|---|---|
| `route.fulfill({ status, json, body, headers, path })` | Respond without the server |
| `route.continue({ url, method, headers, postData })` | Send to the server (optionally modified) |
| `route.fetch()` then `fulfill({ response })` | Call the server, then edit the response |
| `route.abort('failed' \| 'timedout' \| …)` | Fail the request |
| `route.fallback()` | Let the next matching handler decide |

**URL patterns:** glob (`'**/api/users*'`), RegExp (`/\/api\/users\/\d+/`), or a predicate (`(url) => url.pathname === '/'`).
Handlers registered **later** run first. Use `context.route` to apply to every page in the context (including popups).

> To `goto` a mocked site that does not exist, route the document too:
> `await page.route('https://example.test/', r => r.fulfill({ body: '<h1>Mock</h1>', contentType: 'text/html' }))`.

### Wait for and inspect network traffic

```ts
// Start waiting BEFORE the action that triggers the request
const responsePromise = page.waitForResponse((r) => r.url().includes('/api/orders') && r.request().method() === 'POST');
await page.getByRole('button', { name: 'Place order' }).click();
const response = await responsePromise;
expect(response.status()).toBe(201);
const order = await response.json();

const requestPromise = page.waitForRequest('**/api/search?q=*');
await page.getByRole('searchbox').fill('shoes');
expect((await requestPromise).url()).toContain('q=shoes');

// Listen to everything
page.on('request', (req) => console.log('>>', req.method(), req.url()));
page.on('response', (res) => console.log('<<', res.status(), res.url()));
page.on('requestfailed', (req) => console.log('XX', req.url(), req.failure()?.errorText));
```

### HAR – record and replay a whole session

```ts
// Record once (update: true), replay afterwards (update: false) – stable tests without the backend
await page.routeFromHAR('tests/data/hars/products.har', { url: '**/api/**', update: false });
```

```bash
npx playwright open --save-har=products.har --save-har-glob="**/api/**" https://shop.example.com
```

### WebSockets

```ts
await page.routeWebSocket('wss://example.com/ws', (ws) => {
  ws.onMessage((message) => {
    if (message === 'ping') ws.send('pong');          // fake server
  });
});
// or connect to the real server and inspect/modify: const server = ws.connectToServer();

page.on('websocket', (ws) => ws.on('framereceived', (f) => console.log('ws <<', f.payload)));
```

---

## Part 14 – Browser features

### Dialogs (alert, confirm, prompt, beforeunload)

By default Playwright **dismisses** dialogs. Register a handler **before** the action:

```ts
page.once('dialog', async (dialog) => {
  expect(dialog.type()).toBe('confirm');
  expect(dialog.message()).toBe('Delete this item?');
  await dialog.accept();                 // prompt: dialog.accept('answer'); cancel: dialog.dismiss()
});
await page.getByRole('button', { name: 'Delete' }).click();
```

### New tabs and popups

```ts
const popupPromise = page.waitForEvent('popup');             // or context.waitForEvent('page')
await page.getByRole('link', { name: 'Open invoice' }).click();
const popup = await popupPromise;
await popup.waitForLoadState();
await expect(popup).toHaveTitle(/Invoice/);
await popup.close();
```

### Downloads

```ts
const downloadPromise = page.waitForEvent('download');
await page.getByRole('link', { name: 'Export CSV' }).click();
const download = await downloadPromise;
expect(download.suggestedFilename()).toMatch(/\.csv$/);
const file = test.info().outputPath(download.suggestedFilename());
await download.saveAs(file);
const csv = fs.readFileSync(file, 'utf8');
expect(csv.split('\n')[0]).toBe('id,name,total');
```

### Overlays, popups and cookie banners

Unpredictable overlays (cookie consent, "rate us", chat widgets) break clicks. Register a handler once; Playwright
runs it whenever the overlay blocks an action:

```ts
await page.addLocatorHandler(page.getByRole('button', { name: 'Accept cookies' }), async (button) => {
  await button.click();
});
```

Or set the consent cookie up front with `context.addCookies([...])`.

### Emulation

```ts
import { devices } from '@playwright/test';
test.use({ ...devices['iPhone 15'] });                         // viewport, UA, touch, DPR

test.use({ locale: 'fr-FR', timezoneId: 'Europe/Paris' });
test.use({ colorScheme: 'dark', reducedMotion: 'reduce' });
test.use({ geolocation: { latitude: 51.5, longitude: -0.12 }, permissions: ['geolocation'] });
test.use({ viewport: { width: 1920, height: 1080 } });

await page.setViewportSize({ width: 375, height: 812 });        // during a test
await context.setGeolocation({ latitude: 48.85, longitude: 2.35 });
await context.setOffline(true);                                  // offline mode
await page.emulateMedia({ media: 'print' });                     // print stylesheet
await context.grantPermissions(['clipboard-read', 'clipboard-write']);
```

List devices: `node -e "console.log(Object.keys(require('playwright').devices).join('\n'))"`.

### Time – the Clock API

Test timers, countdowns, session expiry and dates without waiting:

```ts
await page.clock.install({ time: new Date('2026-01-01T09:00:00Z') });  // before the page loads
await page.goto('/dashboard');
await page.clock.fastForward('30:00');                     // jump 30 minutes, firing timers
await expect(page.getByText('Session expired')).toBeVisible();

await page.clock.setFixedTime(new Date('2026-12-25T10:00:00Z')); // Date.now() fixed, timers still run
await page.clock.pauseAt(new Date('2026-12-31T23:59:50Z'));
await page.clock.runFor(10_000);                           // advance 10 s deterministically
```

### Cookies, localStorage and sessionStorage

```ts
await context.addCookies([{ name: 'consent', value: 'yes', domain: 'shop.example.com', path: '/' }]);
const cookies = await context.cookies();
await context.clearCookies();

await page.evaluate(() => localStorage.setItem('feature-x', 'on'));
await context.addInitScript(() => localStorage.setItem('tour-seen', 'true'));   // before any page script
const state = await context.storageState();                                     // cookies + localStorage
```

### Running JavaScript in the page

```ts
const title = await page.evaluate(() => document.title);
const doubled = await page.evaluate((n) => n * 2, 21);                      // pass arguments explicitly
const width = await page.getByRole('img').evaluate((img: HTMLImageElement) => img.naturalWidth);
await page.addInitScript(() => { (window as any).__TEST__ = true; });       // runs before page scripts
await page.exposeFunction('sha256', (text: string) => createHash('sha256').update(text).digest('hex'));
```

> The function passed to `evaluate` runs **in the browser**, not in Node – it cannot use variables from the test
> unless you pass them as an argument.

### Console messages and page errors

```ts
page.on('console', (msg) => { if (msg.type() === 'error') console.log('console error:', msg.text()); });
page.on('pageerror', (error) => console.log('uncaught:', error.message));
const messages = await page.consoleMessages();     // recent messages, after the fact
const errors = await page.pageErrors();
```

### Multiple users / contexts in one test

```ts
test('chat between two users', async ({ browser }) => {
  const alice = await (await browser.newContext()).newPage();
  const bob = await (await browser.newContext()).newPage();
  await alice.goto('/chat'); await bob.goto('/chat');
  await alice.getByRole('textbox').fill('Hi Bob'); await alice.keyboard.press('Enter');
  await expect(bob.getByText('Hi Bob')).toBeVisible();
});
```

### Screenshots, PDFs and videos

```ts
await page.screenshot({ path: 'page.png', fullPage: true });
await page.getByRole('table').screenshot({ path: 'table.png' });
await page.screenshot({ mask: [page.getByLabel('Card number')], animations: 'disabled' });
await page.pdf({ path: 'invoice.pdf', format: 'A4' });          // Chromium only
// video: use: { video: 'retain-on-failure' }  → attached to the HTML report
```


---

## Part 15 – Debugging

### Which tool when?

| Situation | Tool | Command |
|---|---|---|
| Writing a new test, exploring | **UI mode** – watch mode, time travel, pick locator | `npx playwright test --ui` |
| Step through a failing test line by line | **Inspector** | `npx playwright test login.spec.ts:12 --debug` |
| Test failed on CI | **Trace Viewer** | `npx playwright show-trace results/.../trace.zip` or open the HTML report |
| Need a locator | **Pick locator** in UI mode / codegen / VS Code | `npx playwright codegen https://app` |
| Pause at a point | `await page.pause()` (headed) | remove before committing (lint error) |
| See what Playwright is doing | Verbose logs | `DEBUG=pw:api npx playwright test` |
| In the IDE | VS Code extension: breakpoints + Show browser | ▶ debug icon |

### Trace Viewer

A trace records every action with **before/after DOM snapshots**, network requests, console logs, the source line
and the error. It is the single most useful debugging tool.

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ Actions timeline (filmstrip)                                                  │
├────────────────────┬─────────────────────────────────────────────────────────┤
│ Actions list       │ DOM snapshot: Before | Action | After  (inspectable,     │
│ ▸ goto /login      │ pick locator, see the element highlighted)               │
│ ▸ fill Username    │                                                           │
│ ✘ click Sign in    │                                                           │
├────────────────────┴─────────────────────────────────────────────────────────┤
│ Call | Log | Errors | Console | Network | Source | Attachments | Metadata     │
└──────────────────────────────────────────────────────────────────────────────┘
```

| Config value | Records |
|---|---|
| `'on-first-retry'` | Only when a test is retried (default suggestion – cheap) |
| `'retain-on-failure'` | Every test, kept only for failures (this repo) |
| `'on'` | Always (slow; for investigation) |

Open: `npx playwright show-trace trace.zip`, the **Traces** link in the HTML report, or drag the zip onto
`trace.playwright.dev` (runs locally in your browser; nothing is uploaded).

### Inspector and `--debug`

```bash
npx playwright test tests/ui/login.spec.ts:15 --debug    # one test, headed, no timeout, paused at start
PWDEBUG=1 npx playwright test                            # same via env (bash)
```

Use **Step over**, **Resume**, and type locators in the Inspector's *Locator* box to see what they match.

### Reading an error message

```text
Error: expect(locator).toHaveText(expected) failed

Locator: getByRole('status')
Expected string: "Saved"
Received string: "Saving…"
Timeout: 5000ms

Call log:
  - Expect "toHaveText" with timeout 5000ms
  - waiting for getByRole('status')
    9 × locator resolved to <p role="status">Saving…</p>
      - unexpected value "Saving…"
```

Read it bottom-up: the **call log** says the element was found 9 times but the text never became "Saved" → the
save did not finish (backend slow or failing). Check the Network tab of the trace.

| Message | Usual cause | Fix |
|---|---|---|
| `strict mode violation: … resolved to N elements` | Locator too broad | Narrow with role+name, container, `filter` |
| `element is not visible` / `not stable` / `intercepts pointer events` | Hidden, animating or covered (overlay, spinner, toast) | Wait for the overlay to go, `addLocatorHandler`, scroll |
| `waiting for locator(...)` until timeout | Wrong locator, wrong page, element in iframe | Pick locator; check URL; use `frameLocator` |
| `Target page, context or browser has been closed` | Missing `await`, or test ended while actions were pending | Await everything; don't use pages after the test |
| `net::ERR_NAME_NOT_RESOLVED` / `ERR_CONNECTION_REFUSED` | App not reachable / not started | VPN, `baseURL`, `webServer` |
| `Test timeout of 30000ms exceeded` | Something waited too long | Look at the last action in the trace; don't just raise the timeout |
| `Executable doesn't exist at …` | Browsers not installed for this version | `npx playwright install` |
| `Error: page.goto: … interrupted by another navigation` | Redirect during goto | Assert the final URL with `toHaveURL` |

---

## Part 16 – Visual, accessibility and performance testing

### Visual regression

```ts
test('pricing page looks right', async ({ page }) => {
  await page.goto('/pricing');
  await expect(page).toHaveScreenshot('pricing.png', {
    fullPage: true,
    mask: [page.getByTestId('live-chat'), page.locator('.timestamp')],  // hide dynamic areas
    maxDiffPixelRatio: 0.01,
    animations: 'disabled',
  });
  await expect(page.getByRole('table')).toHaveScreenshot('price-table.png');   // one element
});
```

```bash
npx playwright test --update-snapshots            # create / update baselines (-u)
npx playwright test -u --project=visual           # only one project
```

| Concern | Answer |
|---|---|
| Where are baselines? | Next to the test in `*-snapshots/` (or `snapshotPathTemplate` in config) |
| Why does CI fail when local passes? | Fonts and rendering differ per OS – generate baselines in the **same Docker image** as CI |
| Dynamic content (dates, ads, avatars) | `mask`, `stylePath` (CSS to hide elements), mock data, `clock` |
| Tolerance | `maxDiffPixels`, `maxDiffPixelRatio`, `threshold` |
| Review changes | HTML report shows *expected / actual / diff* with a slider |

### Aria snapshots

Assert the **structure** of the accessibility tree – robust to styling changes, great for menus, forms and dialogs:

```ts
await expect(page.getByRole('navigation')).toMatchAriaSnapshot(`
  - navigation "Main":
    - link "Home"
    - link "About"
`);
const yaml = await page.getByRole('main').ariaSnapshot();   // generate one to paste into a test
```

Partial matching is the default (extra children are allowed); `-u` updates snapshots in the source.

### Accessibility (axe-core)

```ts
import AxeBuilder from '@axe-core/playwright';

test('home page has no serious a11y violations', async ({ page }) => {
  await page.goto('/');
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .exclude('#third-party-widget')
    .analyze();
  const blocking = results.violations.filter((v) => ['serious', 'critical'].includes(v.impact ?? ''));
  expect(blocking.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});
```

Also assert accessibility directly: `toHaveAccessibleName`, `toHaveRole`, keyboard navigation with
`page.keyboard.press('Tab')` + `toBeFocused()`. In this repo use the `a11y('name')` fixture.

### Web performance

Playwright is **not** a load-testing tool (use JMeter, k6 or Azure Load Testing). It can check front-end performance
of single page loads:

```ts
await page.goto('/');
const nav = await page.evaluate(() => {
  const n = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
  return { ttfb: n.responseStart, domContentLoaded: n.domContentLoadedEventEnd, load: n.loadEventEnd };
});
expect(nav.load).toBeLessThan(4000);
```

Largest Contentful Paint via `PerformanceObserver` – see this repo's `src/utils/web-vitals.ts` (`webVitals('name')` fixture).
Throttle the CPU in Chromium with a CDP session: `(await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 })`.

---

## Part 17 – Flaky tests: causes and fixes

A **flaky** test passes and fails without code changes. Playwright marks a test *flaky* when it fails and then passes
on retry. Retries hide symptoms; fix the cause.

| Cause | Symptom | Fix |
|---|---|---|
| Fixed sleeps | Fails on slow CI | Replace `waitForTimeout` with web-first assertions |
| Non-retrying assertion | `expect(await x.textContent()).toBe(...)` fails intermittently | `await expect(x).toHaveText(...)` |
| Acting before the app is ready | Clicks ignored right after navigation (hydration) | Assert a ready element first; wait for the response that loads data |
| Race with a network call | Asserting before the save finished | `waitForResponse` around the click, or assert the UI result |
| Shared test data | Tests pass alone, fail in parallel | Unique data per test (`Date.now()`, faker, worker index) |
| Order dependence | Fails when run alone / shuffled | Independent setup per test; try `--shuffle`, `--repeat-each` |
| Animations / transitions | "element is not stable" | `reducedMotion: 'reduce'`, assert final state |
| Overlays / toasts | "intercepts pointer events" | Wait for them to disappear; `addLocatorHandler` |
| Time-dependent logic | Fails near midnight / month end | `page.clock`, fixed `timezoneId` |
| Third-party scripts | Random slowness / errors | Block them with `route.abort()` |
| Ambiguous locators | Picks a different element sometimes | Role + name, `filter`, avoid `nth` |
| Environment instability | Whole runs fail with 5xx | Health-check setup project; report as environment issue |
| Resource starvation | Timeouts with many workers | Fewer workers on CI; shard instead |

**Find and verify flakiness:**

```bash
npx playwright test tests/ui/cart.spec.ts --repeat-each=20 --workers=4   # stress one file
npx playwright test --shuffle                                            # expose order dependence
npx playwright test --fail-on-flaky-tests                                # make CI strict
```

---

## Part 18 – Parallelism, sharding, reporting and CI/CD

### Workers and shards

```mermaid
flowchart TB
  subgraph CI["CI pipeline"]
    S1["Machine 1<br/>--shard=1/3"] --> R1[(blob 1)]
    S2["Machine 2<br/>--shard=2/3"] --> R2[(blob 2)]
    S3["Machine 3<br/>--shard=3/3"] --> R3[(blob 3)]
  end
  R1 & R2 & R3 --> M[merge-reports] --> H[one HTML / JUnit report]
```

| Lever | Scope | Config / CLI |
|---|---|---|
| Workers | Processes on one machine | `workers: 4`, `-j 50%` |
| `fullyParallel` | Split tests inside files across workers | `fullyParallel: true` |
| Shards | Split the suite across machines | `--shard=2/4` |
| Limit per project | | `workers` on the project (1.52+) |

Each worker has `test.info().workerIndex` and `parallelIndex` (0…workers-1) – use them to pick unique accounts.

```bash
# On each CI machine
npx playwright test --shard=1/4 --reporter=blob
# After all shards
npx playwright merge-reports --reporter=html,junit ./all-blob-reports
```

### Reporters

| Reporter | Output | Use |
|---|---|---|
| `list` | One line per test | Local default |
| `line` | Single updating line | Large suites locally |
| `dot` | One char per test | CI logs |
| `html` | Interactive report with traces, screenshots, video | Always |
| `junit` | XML | Azure DevOps / Jenkins / GitLab test tabs |
| `json` | Machine-readable results | Custom tooling |
| `blob` | Mergeable binary | Sharding |
| `github` | Annotations on the PR diff | GitHub Actions |
| `allure-playwright` | Allure results | Rich trend reports (plugin) |
| Custom | Your class implementing `Reporter` | Excel, Word, quality gates (this repo) |

```ts
reporter: [['list'], ['html', { open: 'never', outputFolder: 'results/html' }], ['junit', { outputFile: 'results/junit.xml' }]],
```

**Writing a custom reporter:**

```ts
import type { Reporter, TestCase, TestResult, FullResult } from '@playwright/test/reporter';

export default class SummaryReporter implements Reporter {
  private failed = 0;
  onTestEnd(test: TestCase, result: TestResult) {
    if (result.status === 'failed') this.failed++;
  }
  onEnd(result: FullResult) {
    console.log(`Run ${result.status}: ${this.failed} failed`);
  }
}
// reporter: [['./summary-reporter.ts']]
```

### GitHub Actions

```yaml
name: Playwright Tests
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    container: mcr.microsoft.com/playwright:v1.66.1-noble   # browsers + deps preinstalled
    strategy:
      fail-fast: false
      matrix: { shard: [1, 2, 3, 4] }
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-node@v6
        with: { node-version: 24, cache: npm }
      - run: npm ci
      - run: npx playwright test --shard=${{ matrix.shard }}/4 --reporter=blob
        env:
          APP_PASSWORD: ${{ secrets.APP_PASSWORD }}
      - uses: actions/upload-artifact@v5
        if: ${{ !cancelled() }}
        with: { name: blob-${{ matrix.shard }}, path: blob-report, retention-days: 7 }
  report:
    needs: test
    if: ${{ !cancelled() }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-node@v6
        with: { node-version: 24, cache: npm }
      - run: npm ci
      - uses: actions/download-artifact@v5
        with: { path: all-blob-reports, pattern: blob-*, merge-multiple: true }
      - run: npx playwright merge-reports --reporter=html ./all-blob-reports
      - uses: actions/upload-artifact@v5
        with: { name: html-report, path: playwright-report }
```

### Azure DevOps

```yaml
pool: { vmImage: ubuntu-latest }
container: mcr.microsoft.com/playwright:v1.66.1-noble
steps:
  - script: npm ci
  - script: npx playwright test
    env: { CI: 'true', APP_PASSWORD: $(APP_PASSWORD) }
  - task: PublishTestResults@2
    condition: succeededOrFailed()
    inputs: { testResultsFormat: JUnit, testResultsFiles: '**/junit.xml' }
  - task: PublishPipelineArtifact@1
    condition: succeededOrFailed()
    inputs: { targetPath: playwright-report, artifact: playwright-report }
```

### Jenkins and GitLab

```groovy
// Jenkinsfile
pipeline {
  agent { docker { image 'mcr.microsoft.com/playwright:v1.66.1-noble' } }
  stages {
    stage('e2e') {
      steps { sh 'npm ci && npx playwright test' }
      post { always { junit 'results/junit.xml'; archiveArtifacts artifacts: 'playwright-report/**' } }
    }
  }
}
```

```yaml
# .gitlab-ci.yml
e2e:
  image: mcr.microsoft.com/playwright:v1.66.1-noble
  parallel: 4
  script:
    - npm ci
    - npx playwright test --shard=$CI_NODE_INDEX/$CI_NODE_TOTAL
  artifacts:
    when: always
    paths: [playwright-report/]
    reports: { junit: results/junit.xml }
```

### Docker

```bash
docker run --rm -it --ipc=host -v "$PWD:/work" -w /work mcr.microsoft.com/playwright:v1.66.1-noble \
  bash -c "npm ci && npx playwright test"
```

Keep the image tag equal to your `@playwright/test` version. `--ipc=host` avoids Chromium running out of shared memory.

### CI checklist

- [ ] `forbidOnly: !!process.env.CI` and `retries: 2` on CI
- [ ] Browsers from the official image (or `npx playwright install --with-deps`)
- [ ] Secrets from the CI secret store, never the repo
- [ ] `trace: 'on-first-retry'` or `'retain-on-failure'`; upload the HTML report even when tests fail
- [ ] JUnit published to the CI test tab
- [ ] Shards + `merge-reports` once the suite takes more than ~10 minutes
- [ ] Smoke suite on every PR, full regression nightly


---

## Part 19 – Troubleshooting FAQ

### Setup and running

**Q: `browserType.launch: Executable doesn't exist`.**
Browsers are versioned with Playwright. After upgrading `@playwright/test`, run `npx playwright install`. On Linux
also `npx playwright install-deps` (or use the Docker image).

**Q: Tests can't find my config / "No tests found".**
Check `testDir`, `testMatch` and that the file ends in `.spec.ts`. In this repo pass `-c config/playwright.config.ts`
(or use `npm run pw`). Run `npx playwright test --list` to see what is collected.

**Q: How do I run a single test?**
`npx playwright test path/to/file.spec.ts:42`, or `-g "part of the title"`, or the ▶ in VS Code. Temporarily
`test.only` – never commit it.

**Q: How do I see the browser?** `--headed`, `--ui`, `--debug`, or `use: { headless: false }`. Add
`launchOptions: { slowMo: 500 }` to slow it down.

**Q: How do I run against another environment?** Set `baseURL` from an env var (`BASE_URL=… npx playwright test`).
In this repo: `npm run e2e -- qa smoke` or `TEST_ENV=qa`.

**Q: Imports like `@pages/login.page` fail.** Path aliases come from `tsconfig.json` `paths`; Playwright reads the
tsconfig nearest to the test files (or `--tsconfig`). Restart the TS server in VS Code after editing tsconfig.

**Q: My code changes are ignored.** Clear the transform cache: `npx playwright clear-cache`.

**Q: Proxy / corporate certificate errors.** `use: { proxy: { server: 'http://proxy:8080' } }`,
`ignoreHTTPSErrors: true` for test environments with private CAs, and `NODE_EXTRA_CA_CERTS=ca.pem` for API calls.

### Locators and actions

**Q: "strict mode violation".** Your locator matches several elements. Make it specific: role + name, chain inside a
section (`page.getByRole('dialog').getByRole('button', { name: 'OK' })`), or `filter({ hasText })`.

**Q: Click does nothing / "intercepts pointer events".** Something covers the element (spinner, toast, cookie banner,
sticky header). Wait for it to disappear (`await expect(spinner).toBeHidden()`), close it, or use
`page.addLocatorHandler`. Don't use `force: true`.

**Q: The element is inside an iframe.** Use `page.frameLocator('iframe#pay')` or
`page.locator('iframe#pay').contentFrame()`.

**Q: Element in shadow DOM?** CSS and `getBy*` locators pierce open shadow roots automatically. XPath does not.
Closed shadow roots cannot be accessed.

**Q: How do I get text or an attribute value?** `await loc.textContent()`, `innerText()`, `inputValue()`,
`getAttribute('href')`. For assertions prefer `toHaveText` / `toHaveAttribute` (they retry).

**Q: How do I check whether something exists without failing?** `if (await loc.count() > 0)` or
`await loc.isVisible()` – but tests with branches are a smell; make the state deterministic instead.

**Q: Hover menus close before I click.** Hover the parent, then click the item with a locator chained under the
open menu; assert the menu is visible between the two.

**Q: Date pickers / custom dropdowns.** Prefer typing into the underlying input with `fill`. Otherwise open the widget
and click by role (`getByRole('option', { name: 'March' })`, `getByRole('gridcell', { name: '15' })`).

**Q: Drag and drop doesn't work.** Try `source.dragTo(target)`; for libraries using pointer events with thresholds,
use `mouse.down()`, `mouse.move(x, y, { steps: 20 })`, `mouse.up()`.

**Q: How do I handle `<input type=file>` hidden behind a button?** `setInputFiles` works on hidden inputs; or use
`waitForEvent('filechooser')`.

### Assertions and waiting

**Q: `toHaveText` fails because of extra whitespace / case.** `toHaveText` normalises whitespace; use a RegExp for
case-insensitive or partial matches, `toContainText` for substrings, `{ useInnerText: true }` to ignore hidden text.

**Q: Wait until a spinner disappears.** `await expect(page.getByRole('progressbar')).toBeHidden()`.

**Q: Wait until a request completes.** `const done = page.waitForResponse('**/api/save'); await click(); await done;`
– start waiting **before** the click.

**Q: Assert a value from the backend eventually changes.** `await expect.poll(() => getStatus()).toBe('done')`.

**Q: How do I compare numbers shown as money?** Parse and use `toBeCloseTo(expected, 2)`; never compare floats with `toBe`.

**Q: Assertion timeout too short for a slow report.** Per assertion: `toBeVisible({ timeout: 30_000 })`. Don't raise
the global `expect.timeout` for one slow page.

### Structure, data and state

**Q: Share data between tests?** Don't. Each test creates what it needs (fixtures, API seeding). For expensive shared
setup use a worker-scoped fixture or a setup project.

**Q: Run tests in a specific order?** Avoid it. If unavoidable, `test.describe.configure({ mode: 'serial' })`.

**Q: Generate random but reproducible data?** Use faker with a seed (`faker.seed(Number(process.env.SEED))`) and log
the seed. In this repo: `data.customer()` and `E2E_DATA_SEED`.

**Q: Read secrets?** Environment variables injected by CI or a secret manager; locally a git-ignored file outside the
repo. In this repo: `secrets.get('NAME')`.

**Q: Clean up data when a test fails?** Put cleanup in fixture teardown (after `await use()`) – it runs on failure too.

**Q: Test emails / OTP?** Use a test inbox API (Mailpit, MailSlurp, Mailosaur) via `request`, or read OTP seeds and
generate codes (e.g. `otplib`).

**Q: Database checks?** Use a DB client in a worker fixture (`pg`, `mssql`, `mysql2`), only for setup/verification.

### CI and performance

**Q: Passes locally, fails in CI.** Check: different `baseURL`/data, slower machine (actions racing), missing
fonts (visual tests), headless differences, timezone/locale (set `timezoneId`, `locale`), secrets not provided.
Download the trace from the CI artifact.

**Q: Suite is too slow.** Sign in once (storageState), seed via API, block third-party scripts, `fullyParallel`,
more workers or shards, run smoke on PRs and full regression nightly, avoid sleeps.

**Q: Chromium crashes in Docker.** Use `--ipc=host` or `--shm-size=1gb`; run as the image's `pwuser`.

**Q: How do I make CI fail on flaky tests?** `--fail-on-flaky-tests` or `failOnFlakyTests: true` in config.

**Q: Only run tests for changed files?** `npx playwright test --only-changed=origin/main`.

---

## Part 20 – Cheat sheet

### Locators

```ts
page.getByRole('button', { name: 'Save' })      page.getByLabel('Email')           page.getByPlaceholder('Search')
page.getByText('Welcome')                       page.getByAltText('logo')          page.getByTitle('Close')
page.getByTestId('cart')                        page.locator('css=…')              page.locator('xpath=…')
loc.filter({ hasText, hasNotText, has, hasNot, visible })   loc.first() / last() / nth(i)   locA.or(locB) / and()
loc.locator('…') / loc.getByRole(…)              page.frameLocator('iframe')        loc.contentFrame()
```

### Actions

```ts
await page.goto(url)       await loc.click()           await loc.dblclick()          await loc.fill('x')
await loc.clear()          await loc.press('Enter')    await loc.pressSequentially('x')
await loc.check()          await loc.uncheck()         await loc.setChecked(true)    await loc.selectOption('v')
await loc.setInputFiles(f) await loc.hover()           await loc.focus()             await loc.dragTo(target)
await loc.scrollIntoViewIfNeeded()                     await page.keyboard.press('Control+A')
await page.goBack()        await page.reload()         await page.waitForURL('**/done')
```

### Reading values (no retry)

```ts
await loc.textContent()   await loc.innerText()   await loc.inputValue()   await loc.getAttribute('href')
await loc.count()         await loc.isVisible()   await loc.isChecked()    await loc.allTextContents()
await loc.boundingBox()   page.url()              await page.title()       await page.content()
```

### Assertions

```ts
await expect(loc).toBeVisible() / toBeHidden() / toBeEnabled() / toBeDisabled() / toBeChecked() / toBeFocused()
await expect(loc).toHaveText('x' | /x/ | ['a','b']) / toContainText('x') / toHaveValue('x') / toHaveCount(3)
await expect(loc).toHaveAttribute('href', /x/) / toHaveClass(/active/) / toContainClass('btn') / toHaveCSS('color', 'rgb(0, 0, 0)')
await expect(page).toHaveURL(/dash/) / toHaveTitle('x') / toHaveScreenshot()
await expect(loc).toMatchAriaSnapshot(`- button "Save"`)
await expect(response).toBeOK()
expect.soft(…)   expect.poll(fn).toBe(x)   expect(async () => {…}).toPass()   expect(loc).not.toBeVisible()
```

### Test API

```ts
test('t', { tag: '@smoke' }, async ({ page }) => {})   test.describe('s', () => {})   test.step('s', async () => {})
test.beforeAll / beforeEach / afterEach / afterAll      test.only / skip / fixme / fail / slow
test.use({ … })   test.setTimeout(ms)   test.info()     test.describe.configure({ mode: 'parallel' | 'serial' })
base.extend<T, W>({ … })   mergeTests(a, b)   mergeExpects(a, b)
```

### Network and browser

```ts
await page.route(url, r => r.fulfill({ json }))  r.continue({ headers })  r.abort()  r.fallback()  r.fetch()
page.waitForResponse(url)   page.waitForRequest(url)   page.waitForEvent('popup' | 'download' | 'dialog' | 'filechooser')
page.on('dialog', d => d.accept())   page.on('console', m => …)   page.addLocatorHandler(loc, fn)
await page.evaluate(() => …)   await page.addInitScript(() => …)   await page.exposeFunction('f', fn)
await page.clock.install({ time })   page.clock.fastForward('05:00')   page.clock.setFixedTime(date)
await context.storageState({ path })   context.addCookies([…])   context.setOffline(true)   context.grantPermissions([…])
await page.screenshot({ path, fullPage: true, mask: [loc] })   await page.pdf({ path })
```

### CLI

```bash
npx playwright test                         npx playwright test file.spec.ts:12     npx playwright test -g @smoke
npx playwright test --project=chromium      npx playwright test --headed            npx playwright test --ui
npx playwright test --debug                 npx playwright test --repeat-each=10    npx playwright test --last-failed
npx playwright test --shard=1/4             npx playwright test -u                  npx playwright test --list
npx playwright codegen https://app          npx playwright show-report              npx playwright show-trace trace.zip
npx playwright install --with-deps          npx playwright merge-reports ./blobs     npx playwright clear-cache
```

### This repository's commands

| Task | Command |
|---|---|
| Verify framework (no browser) | `npm run verify` |
| Check machine and environment | `npm run preflight` |
| Run a suite with consent + reports | `npm run e2e -- dev smoke` / `scripts\Start_E2ETest.bat qa regression` |
| Any Playwright command | `npm run pw -- <args>` (e.g. `npm run pw -- tests/apps/retirement/ui --project=retirement-chromium --headed`) |
| UI mode / debug | `npm run test:ui` / `npm run test:debug` |
| Reports | `npm run report:html`, `npm run report:allure`, `npm run report:word` |
| List every test (Excel/HTML inventory with Test Case Ids, scenarios, latest results) | `npm run report:inventory` |
| Lint / format | `npm run lint`, `npm run format` |

---

## Part 21 – AI-assisted testing: codegen, MCP and agents

### Codegen – record a test

```bash
npx playwright codegen https://demo.playwright.dev/todomvc
npx playwright codegen --device="iPhone 15" --save-storage=auth.json https://app.example.com
npx playwright codegen --load-storage=auth.json https://app.example.com/orders
```

Codegen generates role-based locators and assertions (toolbar: *Assert visibility / text / value / snapshot*). Treat
its output as a **draft**: move locators into page objects, replace literal data and secrets, add tags.

### Playwright MCP server

The **Model Context Protocol** lets AI assistants (GitHub Copilot, Claude, etc.) drive a real browser through
Playwright using the accessibility tree – no screenshots needed.

```json
// .vscode/mcp.json
{
  "servers": {
    "playwright": { "type": "stdio", "command": "npx", "args": ["-y", "@playwright/mcp@latest"] },
    "playwright-test": { "type": "stdio", "command": "npx", "args": ["playwright", "run-test-mcp-server"] }
  }
}
```

| Server | Gives the AI | Use for |
|---|---|---|
| `@playwright/mcp` | Browser tools: navigate, click, type, snapshot, screenshot, network | Exploring an app, reproducing bugs |
| `playwright run-test-mcp-server` | Test-runner tools: list, run, debug tests, generate locators | The test agents below |

### Test agents (planner, generator, healer)

```bash
npx playwright init-agents --loop=vscode   # also: claude, copilot, codex, opencode
```

```mermaid
flowchart LR
  REQ[Requirement / user story] --> PL[🧭 Planner<br/>explores the app,<br/>writes tests/plans/*.md]
  PL --> GE[🛠 Generator<br/>turns plan scenarios<br/>into .spec.ts, verifying live]
  GE --> RUN{Run tests}
  RUN -- fail --> HE[🩹 Healer<br/>debugs, fixes locators/waits]
  HE --> RUN
  RUN -- pass --> PR[Review + commit]
```

All three start from a **seed test** that sets up the app (signed in, fixtures loaded). In this repo:
one per application, `tests/apps/<app>/e2e/seed.spec.ts`, and the Copilot skills `/e2e-create`, `/e2e-review`, `/e2e-analyze` wrap the workflow.

**Rules for AI-generated tests:** review every line, keep repository conventions (POM, fixtures, tags), never paste
secrets or client data into chat, and run the new tests several times (`--repeat-each=3`) before committing.

---

## Part 22 – How this repository uses Playwright

The repository tests **one client with several applications** (Health and Wealth, Retirement Benefits, Scoping,
Surveys). The apps share the client's data but each has its own sign-in and end users, so every Playwright concept
is applied per app:

| Concept (generic) | Where in this repo |
|---|---|
| `playwright.config.ts` | `config/playwright.config.ts` (run with `npm run pw` or `-c`); generates projects per app |
| Projects + dependencies | `<app>-health` → `<app>-setup` → `<app>-chromium` / `-firefox` / `-webkit` / `-edge` / `-mobile-chrome` / `-visual`; `<app>-api`; `cross-app`; `unit` |
| Environments / `baseURL` | `config/environments/<env>.json` → `apps.<app>.baseUrl` (one URL per app), selected with `TEST_ENV`; validated with zod |
| `.env` files | `config/.env`, `config/.env.<env>` (git-ignored), template `config/.env.example`, typed in `src/utils/env.ts` |
| Custom fixtures | `src/base/fixtures/base.fixture.ts` (shared: `app`, `persona`, `account`, `clients`, `api`, `log`, ...) extended per app in `src/apps/<app>/fixture.ts` (page objects, API client, data) |
| Fixture options | `app` (set per project) and `persona` (`test.use({ persona: 'admin' })`) |
| Page objects / components | `src/apps/<app>/pages/`, shared `src/base/pages/` (`base.page.ts`, `sign-in.page.ts`, `components/app-header.component.ts`) |
| API clients / hybrid seeding | `src/base/api/api-client.ts` (typed, retries, redaction) + `src/apps/<app>/api/<app>.api.ts` (domain operations) |
| Types and schemas | `src/base/types/` (personas, shared client data), `src/apps/<app>/<app>.types.ts` |
| Auth setup + storageState | `tests/apps/<app>/setup/auth.setup.ts` signs each persona in → `results/.auth/<app>--<persona>.json` |
| Several browser contexts in one test | `tests/cross-app/` with `openApp(app, persona)` (`src/apps/cross-app.fixture.ts`) |
| Health check before tests | `tests/setup/health.setup.ts` (`<app>-health` projects) |
| Test data | `tests/data/<env>/<app>.json` (personas), `tests/data/<env>/shared/clients.json` (client data); generated with the `data` fixture |
| Secrets | `secrets.get('NAME')` / `account().password()`, private file `~/.pw-secrets/…`, env vars or Key Vault; `fillSecret()` in page objects |
| Conditional skip | Tests of an app with `"enabled": false` are skipped with the reason by the `appGuard` auto fixture |
| Accessibility / web vitals | `a11y('name')` and `webVitals('name')` fixtures |
| Reports | `results/runs/<run>/`: HTML, JUnit, JSON, Allure, Excel (with a By App sheet), Markdown; Word via `npm run report:word` |
| Quality gate | `config/quality-gate.json` (rules can target an `app`), evaluated by `src/reporting/e2e-reporter.ts` |
| Logs | `results/execution-logs/` (daily START/END log, structured JSON log), `test-log.txt` per test |
| Lint rules | `config/eslint.config.mjs` – no assertions in page objects, aliases only, no sleeps / force / networkidle |
| CI | `.github/workflows/playwright.yml` (sharded, `apps` input), `config/ci/azure-pipelines.yml` |
| AI | `.github/agents/` (planner/generator/healer), `.github/skills/` (`/e2e-*`), `.vscode/mcp.json` |

**Adding a test, the repo way:**

1. Page object in `src/apps/<app>/pages/<name>.page.ts` (locators + actions, no `expect`).
2. Register it in `src/apps/<app>/fixture.ts`.
3. Static data in `tests/data/<env>/<app>.json` (extend the schema in `src/apps/<app>/<app>.types.ts`).
4. Spec in `tests/apps/<app>/ui/` (one page) or `tests/apps/<app>/e2e/` (a flow), importing from
   `@apps/<app>/fixture`, with a persona, tags and a scenario id.
5. `npm run verify`, then `npm run pw -- <file> --project=<app>-chromium --repeat-each=3`.

```ts
import { expect, test } from '@apps/retirement/fixture';

test.describe('Retirement sign-in', { tag: '@retirement' }, () => {
  test.use({ persona: null }); // sign-in tests start signed out

  test(
    'member signs in and sees their name',
    { tag: ['@smoke'], annotation: { type: 'scenario', description: 'RET-U3' } },
    async ({ signInPage, homePage, account }) => {
      const member = account('member'); // username from tests/data/<env>/retirement.json, password from its secret
      await signInPage.open();
      await signInPage.signIn(member);
      await expect(homePage.header.userName).toContainText(member.displayName);
    },
  );
});
```

---

## Part 23 – Glossary

| Term | Definition |
|---|---|
| Accessible name | The name assistive technology announces for an element; used by `getByRole({ name })` |
| Actionability | Checks (visible, stable, enabled, receives events) before an action |
| Annotation | Metadata on a test (`issue`, `skip` reason, custom) shown in reports |
| APIRequestContext | Playwright's HTTP client (`request`, `page.request`, `playwright.request.newContext`) |
| Aria snapshot | YAML description of the accessibility tree, compared with `toMatchAriaSnapshot` |
| baseURL | Prefix for relative URLs in `goto` and `request` |
| Blob report | Mergeable report format used for shards |
| BrowserContext | Isolated browser session (cookies, storage, permissions) |
| Codegen | Recorder that generates test code from your actions |
| Component | A reusable page-object part (header, modal, table) |
| Dependency (project) | A project that must run first (e.g. `setup`) |
| Fixture | Injected, managed test dependency with setup and teardown |
| Flaky | Failed then passed on retry |
| Frame / FrameLocator | An iframe and the locator scope inside it |
| HAR | HTTP Archive – recorded network traffic for replay |
| Headless / headed | Browser without / with a visible window |
| Hybrid test | UI test that uses APIs for setup and cleanup |
| Locator | Lazy, auto-waiting, strict element query |
| MCP | Model Context Protocol – lets AI tools use Playwright |
| Page Object Model | Design pattern: one class per page with locators and actions |
| Project | Named configuration variant (browser, device, role, suite) |
| Retry | Re-running a failed test (`retries`) |
| Route | Network interception handler |
| Shard | Slice of the suite run on one machine |
| Soft assertion | Records failure without stopping the test |
| storageState | Saved cookies + localStorage, used to skip login |
| Strict mode | Actions fail if a locator matches more than one element |
| Tag | `@label` on a test for filtering (`--grep @smoke`) |
| Trace | Recording of a test run for Trace Viewer |
| UI mode | Interactive runner with watch mode and time travel |
| Web-first assertion | Auto-retrying `expect(locator)` assertion |
| Worker | Process that runs tests in parallel |

---

## Appendix – Learning path and exercises

### Learning path

```mermaid
flowchart LR
  A[Week 1<br/>Install, first test,<br/>locators, actions,<br/>assertions] --> B[Week 2<br/>Config, projects,<br/>hooks, tags,<br/>debugging, traces]
  B --> C[Week 3<br/>Fixtures, POM,<br/>auth storageState,<br/>test data]
  C --> D[Week 4<br/>API + hybrid tests,<br/>network mocking,<br/>browser features]
  D --> E[Week 5<br/>Visual, a11y,<br/>CI/CD, sharding,<br/>flaky-test fixing]
  E --> F[Ongoing<br/>Framework design,<br/>AI agents, reviews]
```

### Exercises

Do exercises 1-8 against any public practice site built for test automation (for example
`https://practicesoftwaretesting.com` or `https://demo.playwright.dev/todomvc`) in a scratch folder, and 9-12 in
this repository once an app is enabled.

| # | Exercise | Skills | Hint |
|---|---|---|---|
| 1 | Assert a login page shows the email and password fields and the sign-in button | Locators, `toBeVisible` | `getByLabel`, `getByRole('button', { name })` |
| 2 | Open a product list and assert how many items are shown | Actions, `toHaveCount` | A locator for one card, then `toHaveCount(n)` |
| 3 | Sort by price low→high and assert the prices are ascending | Reading values, generic asserts | `allTextContents()` then compare to a sorted copy |
| 4 | Add an item and assert a badge or counter updates | Web-first assertions | `toHaveText` retries until the counter changes |
| 5 | Data-drive invalid-login messages from a JSON file | Parameterised tests | `for … of` with unique titles |
| 6 | Write a page object and a fixture that injects it | POM, fixtures | Part 10 and Part 11 |
| 7 | Create data through the API in a fixture, use it in the UI, delete it in teardown | Hybrid tests | Part 12 |
| 8 | Mock a list endpoint with `page.route` to return 500 and assert the page shows an error state | Network mocking | Part 13 |
| 9 | In this repo, add a page object for a screen of one app to `src/apps/<app>/pages/`, register it in the app's fixture and write a `ui/` test for it | Repo conventions | `src/apps/<app>/pages/home.page.ts` |
| 10 | Write a test that runs as the `admin` persona and checks a screen members cannot see | Personas, `test.use` | `test.use({ persona: 'admin' })`, `account()` |
| 11 | Write a cross-app test that checks a member's client is the same in two apps | Several contexts | `openApp(app, persona)` in `tests/cross-app/` |
| 12 | Make a test fail, open its trace and screenshot in the Word report, then run the suite with `--repeat-each=5` and fix any flake | Debugging, flaky tests | `npm run report:html`, `npm run report:word`, Part 17 |

### Further reading inside this repo

- [README.md](../README.md) – how to run, configure and report.
- [.github/copilot-instructions.md](../.github/copilot-instructions.md) – the conventions in one page.
- [tests/README.md](../tests/README.md) – every test folder and why it matters. Each app in `tests/apps/<app>/` has
  working examples of the concepts in this tutorial: sign-in per persona with storageState (`setup/`), single pages
  (`ui/`), flows with steps (`e2e/`), API with schemas (`api/`), axe (`a11y/`), screenshots (`visual/`); plus several
  browser contexts in one test (`tests/cross-app/`) and framework unit tests (`tests/unit/`).

*Written for Playwright 1.66. When upgrading, check the release notes for new APIs and re-run
`npm run verify` and the regression suite.*
