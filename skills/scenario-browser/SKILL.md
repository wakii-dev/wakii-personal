---
name: scenario-browser
description: >-
  Convert a Playwright test script into a script the Orca scenario compiler accepts, then compile
  and run it on Orca's embedded browser. Use when the user gives a Playwright script
  (`test(...)`, `page.goto`, `getByRole`, `expect(...)`) and wants it run in Orca, or says
  "scenario", "orca scenario compile", "orca scenario run", "kịch bản playwright", "chuyển
  kịch bản", or "viết kịch bản test browser". Covers the supported syntax, the limits, and how to
  rewrite unsupported Playwright constructs.
---

# Scenario browser scripts

Input is a Playwright script. Output is a script in the supported subset below, which
`orca scenario compile <file>` turns into JSON steps and `orca scenario run <file>` executes.
The script is parsed, never run as JavaScript, so anything outside the subset is an error
reported as `line:column`. Rewrite first, then compile.

Use the CLI chosen for the session (see the `orca-cli` skill). `--worktree`, `--page` and
paired runtimes work as they do for `orca click`.

## Workflow

1. Read the Playwright script. List every construct that is not in "Supported".
2. Rewrite each one with the table in "Converting Playwright". If a construct has no rewrite
   (see "Limits"), tell the user which step cannot be expressed. Do not drop it silently.
3. Write the result to a `.ts` file.
4. Run `orca scenario compile <file>`. Fix every `line:column` error and recompile.
5. Run `orca scenario run <file>`. It stops at the first failing step; fix that step and rerun.

## Shape of a script

```ts
test('login', async ({ page }) => {
  await page.goto('https://example.com/login')
  await page.getByLabel('Email').fill('me@example.com')
  await page.locator('button[type=submit]').click()
  await expect(page.locator('h1')).toHaveText('Welcome')
})
```

Keep one `test(...)` wrapper with `{ page }`. No imports, fixtures or hooks.

## Supported

- Page: `goto`, `reload`, `goBack`, `goForward`, `waitForTimeout`, `waitForSelector`,
  `waitForURL`, `screenshot({ path })`, `evaluate`
- Page actions with a selector first argument: `click dblclick check uncheck hover focus fill
  type press selectOption`
- Locators: `page.locator(css)`, and `getByText`, `getByLabel`, `getByPlaceholder`,
  `getByAltText`, `getByTitle`, `getByTestId`, `getByRole`
- Aliases: `const x = page.locator(...)`
- Actions on CSS locators: `click dblclick check uncheck hover focus clear fill type press
  pressSequentially selectOption waitFor`
- `expect(page)`: `toHaveURL`, `toHaveTitle`
- `expect(locator)`: `toBeVisible toBeHidden toBeEnabled toBeChecked toHaveText
  toContainText toHaveValue toHaveCount`, with `.not` and `{ timeout }`

Actions on CSS locators wait for the element first. `expect` retries every 250 ms, default
timeout 5000 ms.

## Limits

- `getBy*` locators allow only `click fill type hover focus check uncheck` and
  `toHaveText` / `toContainText`.
- `getByRole` cannot take `name`; `exact` is ignored.
- A CSS selector shaped like `e12` or `@e12` is read as a snapshot ref, not CSS.
- Not supported: network mocking, multiple pages, fixtures, hooks, imports.
- Steps run in order and stop at the first failure.

## Converting Playwright

| Playwright                                                             | Rewrite                                                                                                           |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `import { test, expect } from '@playwright/test'`                      | Delete the import.                                                                                                |
| `test.describe`, `beforeEach`, `afterEach`, `test.use`                 | Inline the setup steps at the top of the single `test(...)`. Split describe blocks into separate files.           |
| `getByRole('button', { name: 'Save' })`                                | `page.locator('button:has-text("Save")')`, or a stable CSS or test-id selector. `getByRole` alone loses the name. |
| `getByText('x').toBeVisible()` or other `getBy*` assertion beyond text | `page.locator('text=x')` or a CSS locator, then the assertion.                                                    |
| `getBy*` with `dblclick`, `clear`, `press`, `selectOption`, `waitFor`  | Use a CSS locator with the same action.                                                                           |
| `getByLabel('Email')` needing `press`                                  | `page.locator('input[aria-label="Email"]')` or `#id`, then `press`.                                               |
| `locator.filter`, `.nth`, `.first`, `.locator(...)` chaining           | Fold into one CSS selector (`li:nth-of-type(2)`).                                                                 |
| `page.route`, `route.fulfill`, `waitForResponse`                       | Not expressible. Report to the user.                                                                              |
| `context.newPage`, `browser.newContext`, popups                        | Not expressible (single page).                                                                                    |
| `expect.poll`, `expect.soft`, custom matchers                          | Replace with a supported matcher on the same element.                                                             |
| Variables, loops, `if`, helper functions                               | Unroll into straight-line steps. Only `const x = page.locator(...)` aliases are allowed.                          |
| `test.setTimeout`, `page.setDefaultTimeout`                            | Use `{ timeout }` on the affected `expect` or `waitFor`.                                                          |
| `await page.waitForLoadState(...)`                                     | `waitForURL` or `waitForSelector` on an element the next step needs.                                              |
| `page.screenshot({ path, fullPage })`                                  | `page.screenshot({ path })` only.                                                                                 |

## Rules of thumb

- Prefer CSS locators: they support the full action list and wait for the element.
- Use `getBy*` only for a plain click, fill, type, hover, focus, check, uncheck, or a text
  assertion.
- Put an `expect` after navigations and clicks that change the page, since steps do not wait
  on their own beyond element lookup.
- Never use `e12` style strings as CSS ids unless you mean a snapshot ref.
- Keep each file to one scenario. Stop at the first failure and report the failing line.

## Reference

Syntax doc: `docs/scenario-browser.md`. Implementation: `src/cli/scenario/`
(`scenario-tokenizer.ts`, `scenario-parser.ts`, `scenario-compiler.ts`, `scenario-runner.ts`,
`scenario-handlers.ts`) and flags in `src/cli/specs/scenario.ts`. If the compiler's error text
or the docs disagree with this skill, the compiler wins.
