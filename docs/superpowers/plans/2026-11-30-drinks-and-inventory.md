# Drink Choice and Inventory Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The operator picks the exact drink from a drink group on the order screen. Stock of drinks (and later any item) shows on a new inventory sub tab, with a red badge for low stock.

**Architecture:** Menu items gain an optional group kind (`kind: 'group'`) and a `groupId` link. Stock is a log of `count` and `delivery` events in a new IndexedDB store. Pure functions in `src/logic/stock.js` calculate each level from the events and the saved orders, so edits and deletes of orders need no extra code. The UI adds an item picker with a group view, an inventory screen, and sub tabs under the combined "הוצאות ומלאי" tab. The router refreshes the badge after every screen change.

**Tech Stack:** Vanilla JavaScript ES modules, IndexedDB, service worker, `node --test` for unit tests. No dependencies.

**Spec:** `docs/superpowers/specs/2026-11-30-drinks-and-inventory-design.md`

## Global Constraints

- Hebrew, right to left. All new text on screen is Hebrew. Copy that the spec fixes: "חזרה", "מלאי", "הוצאות ומלאי", "+ ארגז", "+ יחידות", "ספירה", "מעקב מלאי", "עוד לא נספר", "בית" (as `aria-label` only).
- Drinks: קוקה קולה, ספרייט, מיץ ענבים, פנטה. Each ₪10, tracked, low level 12, box size 24. The drink group is named "פחית שתייה" and uses `images/drink.svg`.
- Database version 4. Backup version 4. Import accepts versions 1, 2, 3, 4.
- An order always saves. Stock never blocks a sale. Levels can go below 0.
- Code style of the repo: tabs, single quotes, `h()` from `src/dom.js` for DOM, functions of 40 lines or fewer, no comments where names are clear.
- Every new file under `src/` goes into `FILES` in `sw.js` (a test enforces this), and every new image too. `CACHE` changes from `falafel-v36` to `falafel-v37` once, in the last task.
- Times are ISO strings from `Date.prototype.toISOString()`. Compare them as strings.

## Review Focus

1. An order edited or deleted after it was saved: the level must follow at once. Pinned in Task 2 (`stockLevel uses the saved order lines as they are now`).
2. A tablet that already has data (database version 3) opens the new version: the drink item becomes a group, the four drinks appear, old orders keep their "פחית שתייה" lines. Pinned in Task 1 (`convertDrinkGroup` tests) and checked in the browser in Task 3.
3. "Same as last time" for a customer whose last order had the old "פחית שתייה" line: the line must be skipped, not added with no price. Pinned in Task 1 (`repeatLines skips group items`).
4. A wrong or empty number typed into "+ יחידות" or "ספירה" (text, negative, decimal, empty): nothing saves, an error shows. Pinned in Task 2 (`validateStockUnits`).
5. Demo data and old backups after groups exist: no order line can come from a group item (no price). Pinned in Task 1 (`sellableItems`) and Task 4 (import of a version 3 backup).

---

### Task 1: Menu groups and the drink conversion (logic)

**Files:**
- Modify: `src/logic/model.js`
- Modify: `src/logic/customers.js:17-25`
- Create: `images/cola.svg`, `images/sprite.svg`, `images/grape.svg`, `images/fanta.svg`
- Test: `tests/model.test.js`, `tests/customers.test.js`

**Interfaces:**
- Produces, in `src/logic/model.js`:
  - `DRINK_GROUP_NAME = 'פחית שתייה'`
  - `DRINKS` (frozen): `[{ name: 'קוקה קולה', price: 10, image: 'images/cola.svg' }, { name: 'ספרייט', price: 10, image: 'images/sprite.svg' }, { name: 'מיץ ענבים', price: 10, image: 'images/grape.svg' }, { name: 'פנטה', price: 10, image: 'images/fanta.svg' }]`
  - `STOCK_DEFAULTS = { lowAt: 12, boxSize: 24 }` (frozen)
  - `isGroup(item) -> boolean` (`item.kind === 'group'`)
  - `topLevelItems(menu) -> item[]`: active items with no `groupId`, in menu order.
  - `groupItems(menu, groupId) -> item[]`: active items with that `groupId`, sorted by `position`.
  - `sellableItems(menu) -> item[]`: items that are active and not a group. If an item has a `groupId`, its group must also be active.
  - `convertDrinkGroup(menu, newId) -> item[]`: returns a new array. It does not change the input items.
- `BUNDLED_IMAGES` now also contains the four drink images.
- `DEFAULT_MENU` does not change (its test stays as it is).
- Menu item shapes: group `{ id, name, image, position, active, kind: 'group' }` (no `price`). Child `{ id, name, price, image, position, active, groupId, tracked, lowAt, boxSize }`. Child `position` orders items inside the group.

- [ ] **Step 1: Write the failing tests in `tests/model.test.js`**

```js
const NEXT_IDS = () => { let n = 0; return () => `id${++n}`; };
const base = [
	{ id: 'a', name: 'מנה פלאפל', price: 25, position: 0, active: true },
	{ id: 'd', name: 'פחית שתייה', price: 10, image: 'images/drink.svg', position: 1, active: true },
];

test('convertDrinkGroup turns the drink item into a group with four tracked drinks', () => {
	const menu = convertDrinkGroup(base, NEXT_IDS());
	const group = menu.find(i => i.id === 'd');
	assert.deepEqual(group, { id: 'd', name: 'פחית שתייה', image: 'images/drink.svg', position: 1, active: true, kind: 'group' });
	const drinks = groupItems(menu, 'd');
	assert.deepEqual(drinks.map(i => [i.name, i.price, i.tracked, i.lowAt, i.boxSize]), [
		['קוקה קולה', 10, true, 12, 24], ['ספרייט', 10, true, 12, 24], ['מיץ ענבים', 10, true, 12, 24], ['פנטה', 10, true, 12, 24],
	]);
	assert.deepEqual(drinks.map(i => i.position), [0, 1, 2, 3]);
	assert.equal(base[1].kind, undefined);
});

test('convertDrinkGroup adds a new group at the end when no active drink item exists', () => {
	const removed = [base[0], { ...base[1], active: false }];
	const menu = convertDrinkGroup(removed, NEXT_IDS());
	assert.deepEqual(menu.find(i => i.id === 'd'), removed[1]);
	const group = menu.find(isGroup);
	assert.equal(group.name, 'פחית שתייה');
	assert.equal(group.position, 2);
	assert.equal(groupItems(menu, group.id).length, 4);
});

test('convertDrinkGroup leaves a menu that already has a group unchanged', () => {
	const once = convertDrinkGroup(base, NEXT_IDS());
	assert.deepEqual(convertDrinkGroup(once, NEXT_IDS()), once);
});

test('topLevelItems and sellableItems', () => {
	const menu = convertDrinkGroup(base, NEXT_IDS());
	assert.deepEqual(topLevelItems(menu).map(i => i.id), ['a', 'd']);
	assert.deepEqual(sellableItems(menu).map(i => i.name), ['מנה פלאפל', 'קוקה קולה', 'ספרייט', 'מיץ ענבים', 'פנטה']);
	const hidden = menu.map(i => (i.id === 'd' ? { ...i, active: false } : i));
	assert.deepEqual(sellableItems(hidden).map(i => i.name), ['מנה פלאפל']);
});

test('validateMenuItem accepts a group without a price', () => {
	assert.deepEqual(validateMenuItem({ name: 'שתייה', kind: 'group' }), []);
	assert.deepEqual(validateMenuItem({ name: '', kind: 'group' }), ['חסר שם פריט']);
});

test('BUNDLED_IMAGES includes the drink pictures, and each file exists', () => {
	for (const image of ['images/cola.svg', 'images/sprite.svg', 'images/grape.svg', 'images/fanta.svg']) {
		assert.ok(BUNDLED_IMAGES.includes(image));
	}
});
```

If an existing test already checks that every `BUNDLED_IMAGES` file exists on disk, rely on it. Otherwise add `existsSync(new URL('../' + image, import.meta.url))` to the last test.

In `tests/customers.test.js` add:

```js
test('repeatLines skips group items', () => {
	const menu = [{ id: 'd', name: 'פחית שתייה', kind: 'group', position: 0, active: true }];
	assert.deepEqual(repeatLines([{ itemId: 'd', name: 'פחית שתייה', price: 10, qty: 2 }], menu), []);
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `npm test`
Expected: FAIL. `convertDrinkGroup is not a function` (or a missing export), and the `repeatLines` test fails with a line that has `price: undefined`.

- [ ] **Step 3: Implement in `src/logic/model.js` and `src/logic/customers.js`**

`convertDrinkGroup`: if any item `isGroup`, return `menu.slice()`. Else find the active item named `DRINK_GROUP_NAME` that is not a group. If found, replace it with a copy without `price` and with `kind: 'group'`. If not found, append `{ id: newId(), name: DRINK_GROUP_NAME, image: 'images/drink.svg', position: maxPosition + 1, active: true, kind: 'group' }`. Then append one child per `DRINKS` entry with `id: newId()`, `groupId`, `position` 0 to 3, `active: true`, `tracked: true`, and `STOCK_DEFAULTS`. If `isGroup(item)`, `validateMenuItem` skips the price check. `repeatLines` treats a group item as not found.

Draw each drink SVG as a simple can in the style of `images/drink.svg` (same `viewBox`), in the drink color: cola red, sprite green, grape purple, fanta orange.

- [ ] **Step 4: Run the tests and see them pass**

Run: `npm test`
Expected: all tests pass, including the existing `DEFAULT_MENU has the real menu`.

- [ ] **Step 5: Commit**

```bash
git add src/logic/model.js src/logic/customers.js images tests/model.test.js tests/customers.test.js
git commit -m "feat: menu groups and the drink group conversion"
```

### Task 2: Stock calculations (logic)

**Files:**
- Create: `src/logic/stock.js`
- Test: `tests/stock.test.js`

**Interfaces:**
- Consumes: `isGroup`, `sellableItems` from Task 1.
- Produces, in `src/logic/stock.js`:
  - `STOCK_TYPE = { COUNT: 'count', DELIVERY: 'delivery' }` (frozen)
  - `stockEvent(itemId, type, units, now, newId) -> { id, itemId, type, units, at }` (`at = now.toISOString()`)
  - `validateStockUnits(text, type) -> string[]`: errors. A count allows 0 or more. A delivery allows 1 or more. Whole numbers only.
  - `stockLevel(itemId, events, orders) -> number | null`: if the item has no events, the result is `null`.
  - `trackedItems(menu) -> item[]`: `sellableItems(menu).filter(i => i.tracked)`.
  - `isLow(item, level) -> boolean`: `level !== null && level <= item.lowAt`.
  - `stockOverview(menu, events, orders) -> [{ item, level, low }]`: tracked items, low ones first, then menu order.
  - `lowCount(menu, events, orders) -> number`
  - `stockHistory(itemId, events, orders) -> [{ kind: 'count' | 'delivery', at, units, eventId } | { kind: 'sold', eveningDate, units }]`: newest first. Sales are grouped per `eveningDate` and include only orders after the first event of the item.

- [ ] **Step 1: Write the failing tests in `tests/stock.test.js`**

```js
const t = h => new Date(2026, 10, 30, h).toISOString();
const ev = (type, units, hour, id = `e${hour}`) => ({ id, itemId: 'cola', type, units, at: t(hour) });
const order = (hour, qty, itemId = 'cola') => ({ id: `o${hour}`, eveningDate: '2026-11-30', createdAt: t(hour), lines: [{ itemId, name: 'x', price: 10, qty }] });

test('stockLevel is null with no events', () => {
	assert.equal(stockLevel('cola', [], [order(19, 2)]), null);
});
test('stockLevel starts at the last count and adds later deliveries and subtracts later sales', () => {
	const events = [ev('count', 30, 10), ev('delivery', 24, 12), ev('count', 20, 14), ev('delivery', 24, 15)];
	assert.equal(stockLevel('cola', events, [order(13, 5), order(16, 3), order(17, 2, 'sprite')]), 41);
});
test('stockLevel without a count starts from 0 at the first event', () => {
	assert.equal(stockLevel('cola', [ev('delivery', 24, 12)], [order(11, 4), order(13, 5)]), 19);
});
test('stockLevel can go below 0', () => {
	assert.equal(stockLevel('cola', [ev('count', 1, 10)], [order(11, 3)]), -2);
});
test('stockLevel uses the saved order lines as they are now', () => {
	const events = [ev('count', 10, 10)];
	assert.equal(stockLevel('cola', events, [order(11, 4)]), 6);
	assert.equal(stockLevel('cola', events, [order(11, 1)]), 9);
	assert.equal(stockLevel('cola', events, []), 10);
});
test('validateStockUnits', () => {
	assert.deepEqual(validateStockUnits('0', 'count'), []);
	assert.deepEqual(validateStockUnits('24', 'delivery'), []);
	for (const bad of ['', ' ', 'abc', '-1', '2.5']) {
		assert.equal(validateStockUnits(bad, 'count').length, 1, bad);
	}
	assert.equal(validateStockUnits('0', 'delivery').length, 1);
});
test('stockOverview puts low items first and skips untracked and uncounted items in lowCount', () => {
	const menu = [
		{ id: 'cola', name: 'קוקה קולה', price: 10, position: 0, active: true, tracked: true, lowAt: 12, boxSize: 24 },
		{ id: 'sprite', name: 'ספרייט', price: 10, position: 1, active: true, tracked: true, lowAt: 12, boxSize: 24 },
		{ id: 'fanta', name: 'פנטה', price: 10, position: 2, active: true, tracked: true, lowAt: 12, boxSize: 24 },
		{ id: 'fries', name: "צ'יפס", price: 15, position: 3, active: true },
	];
	const events = [{ id: 'a', itemId: 'cola', type: 'count', units: 40, at: t(10) }, { id: 'b', itemId: 'sprite', type: 'count', units: 12, at: t(10) }];
	assert.deepEqual(stockOverview(menu, events, []).map(r => [r.item.id, r.level, r.low]), [['sprite', 12, true], ['cola', 40, false], ['fanta', null, false]]);
	assert.equal(lowCount(menu, events, []), 1);
});
test('stockHistory lists events and sales per evening, newest first', () => {
	const events = [ev('count', 30, 10), ev('delivery', 24, 20)];
	const orders = [order(9, 9), order(18, 2), { ...order(19, 3), eveningDate: '2026-11-30' }];
	assert.deepEqual(stockHistory('cola', events, orders).map(r => [r.kind, r.units]), [['delivery', 24], ['sold', 5], ['count', 30]]);
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `npm test`
Expected: FAIL with a module-not-found error for `src/logic/stock.js`.

- [ ] **Step 3: Implement `src/logic/stock.js`**

A `sold` entry sorts by the latest `createdAt` of its orders. It includes every order after the first event of the item, grouped per evening. Sales before the first event do not appear. Error copy for `validateStockUnits`: `'יש להזין מספר שלם, 0 או יותר'` for a count, `'יש להזין מספר שלם, 1 או יותר'` for a delivery.

- [ ] **Step 4: Run the tests and see them pass**

Run: `npm test`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/logic/stock.js tests/stock.test.js sw.js
git commit -m "feat: calculate stock levels from a stock log"
```

Add `'./src/logic/stock.js'` to `FILES` in `sw.js` in this task, because `tests/serviceWorker.test.js` fails without it.

### Task 3: Database version 4

**Files:**
- Modify: `src/store.js`

**Interfaces:**
- Consumes: `convertDrinkGroup` (Task 1).
- Produces on `Store`: `getStockEvents() -> Promise<event[]>`, `saveStockEvent(event) -> Promise<void>`, `deleteStockEvent(id) -> Promise<void>`. `replaceAll(data)` now also takes `data.stockEvents` (array) and replaces the `stockEvents` store.

- [ ] **Step 1: Implement the version 4 upgrade and the seed**

Set `DB_VERSION = 4`. In `upgrade`, if `oldVersion < 4`, create `stockEvents` with `keyPath: 'id'` and an index `itemId`. If `oldVersion` is 1, 2 or 3, read all menu items in the upgrade transaction with `request.transaction.objectStore('menu').getAll()`. Run `convertDrinkGroup(items, () => crypto.randomUUID())` on them. Then `put` every item that is new or changed. If `oldVersion` is 0, do not convert. The menu is empty then, and `seedMenuIfEmpty` must still see an empty menu. `seedMenuIfEmpty` seeds `convertDrinkGroup` of the `DEFAULT_MENU` items it builds today.

- [ ] **Step 2: Run the unit tests**

Run: `npm test`
Expected: all pass (no store tests exist, so this run only catches import errors).

- [ ] **Step 3: Check a fresh install and an upgrade in the browser**

Start `python -m http.server 8080 --bind 127.0.0.1` in the project folder. Use a headless Chrome driven over the DevTools protocol (a script like the one used for the first local run: launch Chrome with `--remote-debugging-port`, a fresh `--user-data-dir`, and wait for `#app` to have children). Two runs:
1. Fresh profile, open `http://127.0.0.1:8080/`. Then read the database with `indexedDB.open('falafel-orders')` in `Runtime.evaluate`. Expected: version 4, one group "פחית שתייה" with four children, `stockEvents` store exists and is empty.
2. Use a fresh profile. Open `http://127.0.0.1:8080/manifest.webmanifest` first. There, create a version 3 database with the old stores: `menu`, `orders` with index `eveningDate`, `meta`, and `expenses`. Add the old menu with an active "פחית שתייה" item with ID `old-drink`, and one order with a "פחית שתייה" line. Then open `http://127.0.0.1:8080/`. Expected: item `old-drink` is now a group without a price, four children with `groupId: 'old-drink'`, the order is unchanged.

- [ ] **Step 4: Commit**

```bash
git add src/store.js
git commit -m "feat: database version 4 with stock events and the drink group"
```

### Task 4: Backup version 4

**Files:**
- Modify: `src/logic/backup.js`, `src/ui/backup.js` (where it calls `toBackupJson` and `replaceAll`), `src/ui/demo.js:7` (pass `stockEvents`)
- Test: `tests/backup.test.js`

**Interfaces:**
- Consumes: `convertDrinkGroup`, `isGroup` (Task 1), `STOCK_TYPE` (Task 2), `Store.getStockEvents`, `Store.replaceAll` (Task 3).
- Produces: `toBackupJson(data, now)` writes `stockEvents`. `parseBackup(text, newId = () => crypto.randomUUID()) -> { menu, orders, expenses, stockEvents }`.

- [ ] **Step 1: Write the failing tests**

Update the round-trip test to include `stockEvents: [{ id: 's1', itemId: 'm1', type: 'count', units: 30, at: '2026-11-30T10:00:00.000Z' }]` and a group item plus a child item in `menu`. Change the version assertion to 4. In `BAD`, replace the version 4 entry with `'{"app":"falafel-orders","version":5,"menu":[],"orders":[]}'`, and add a version 4 file whose stock event has `type: 'other'`, and one with `units: -1`. Add:

```js
test('a version 3 backup gets the drink group and no stock events', () => {
	const old = JSON.stringify({ app: 'falafel-orders', version: 3, menu: [{ id: 'd', name: 'פחית שתייה', price: 10, position: 0, active: true }], orders: [], expenses: [] });
	let n = 0;
	const data = parseBackup(old, () => `n${++n}`);
	assert.equal(data.menu.find(i => i.id === 'd').kind, 'group');
	assert.equal(data.menu.filter(i => i.groupId === 'd').length, 4);
	assert.deepEqual(data.stockEvents, []);
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `npm test`
Expected: FAIL on the version (3 instead of 4) and on the new tests.

- [ ] **Step 3: Implement**

`BACKUP_VERSION = 4`, `SUPPORTED_VERSIONS = [1, 2, 3, 4]`. `isValidMenuItem` accepts a group (`kind === 'group'`, no price check) and checks optional `groupId` (string), `tracked` (boolean), `lowAt` and `boxSize` (whole numbers, `boxSize` at least 1) when present. A stock event is valid when `id`, `itemId`, `at` are strings, `at` parses as a date, `type` is a `STOCK_TYPE` value, and `units` is a whole number 0 or more. For version 3 or older, the menu goes through `convertDrinkGroup(menu, newId)` and `stockEvents` is `[]`. The settings screen exports `stockEvents` from `store.getStockEvents()`. The demo screen keeps the current stock events when it replaces orders: pass `stockEvents: await store.getStockEvents()` until Task 9 changes it.

- [ ] **Step 4: Run the tests and see them pass**

Run: `npm test`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/logic/backup.js src/ui/backup.js src/ui/demo.js tests/backup.test.js
git commit -m "feat: backup version 4 with stock events"
```

### Task 5: Drink choice on the order screen

**Files:**
- Create: `src/ui/itemPicker.js`
- Modify: `src/ui/order.js` (replace `itemGrid` and its use in `buildForm`, and call `showMain` in `resetForm` and after "clear order"), `src/logic/demo.js:155-163` (use `sellableItems`), `styles.css`, `sw.js` (add the file)

**Interfaces:**
- Consumes: `topLevelItems`, `groupItems`, `isGroup`, `sellableItems` (Task 1).
- Produces: `itemPicker(menu, onAdd, onOther) -> { element: HTMLElement, showMain: () => void }` in `src/ui/itemPicker.js`. `menu` is the full menu from `store.getMenu()`. `onAdd(item)` receives a sellable item.

- [ ] **Step 1: Implement `itemPicker`**

The main view is today's grid built from `topLevelItems(menu)`, plus the "פריט אחר" button. A group button looks like an item button, but shows no price and calls the group view. The group view shows a "חזרה" button first (same size as an item button, with a back arrow), then `groupItems(menu, group.id)`. A tap on an item in the group view calls `onAdd(item)` and then `showMain()`. `order.js` passes the full menu (not filtered to active) to `itemPicker`. Move nothing else out of `order.js`. `generateDemoOrders` uses `sellableItems(menu)` instead of `menu.filter(item => item.active)`.

- [ ] **Step 2: Run the unit tests**

Run: `npm test`
Expected: all pass.

- [ ] **Step 3: Check in the browser**

With the server running and a fresh profile, drive `#/order`: tap "פחית שתייה". Expected: the grid shows "חזרה" and the four drinks with their pictures and ₪10, and the order lines and total are still on screen. Tap "ספרייט". Expected: the order has a line "ספרייט" ₪10, the total is ₪10, the main grid is back. Tap the drink group, then "חזרה". Expected: the main grid, no new line. Take a screenshot of the group view and look at it.

- [ ] **Step 4: Commit**

```bash
git add src/ui/itemPicker.js src/ui/order.js src/logic/demo.js styles.css sw.js
git commit -m "feat: pick the exact drink from the drink group"
```

### Task 6: Top bar, combined tab, badge, and sub tabs

**Files:**
- Modify: `index.html:17,21`, `src/router.js`, `src/ui/expenses.js` (`renderNew`), `styles.css`, `sw.js`
- Create: `src/ui/stockBadge.js`, `src/ui/expenseTabs.js`, `src/ui/inventory.js` (a placeholder with the sub tabs and an `h1` "מלאי", which Task 7 fills)

**Interfaces:**
- Consumes: `lowCount` (Task 2), `Store.getStockEvents` (Task 3).
- Produces:
  - `src/ui/stockBadge.js`: `loadLowCount(store) -> Promise<number>` and `refreshStockBadge(store) -> Promise<number>`. `refreshStockBadge` sets the badge on the nav link `a[href="#/expenses"]` and returns the count.
  - `src/ui/expenseTabs.js`: `expenseTabs(active: 'expenses' | 'inventory', lowItems: number) -> HTMLElement`.
  - Route `{ pattern: /^\/inventory$/, module: './ui/inventory.js', keys: [] }`. `NAV_PARENTS` gets `['/inventory', '/expenses']`.

- [ ] **Step 1: Implement**

The home link keeps its icon, loses the text "בית", and gets `aria-label="בית"`. Its padding gives it the same touch height as the other links. The expenses link text becomes "הוצאות ומלאי". The badge is a `span.badge` inside the link: red circle, white number, hidden when the count is 0. The router calls `refreshStockBadge(store)` after `markActiveLink(path)`. Catch and log a failure there, so a badge error never blocks a screen. `expenseTabs` renders two links, `#/expenses` "הוצאות" and `#/inventory` "מלאי", with `aria-current="page"` on the active one, and a `span.badge` on "מלאי" when `lowItems > 0`. `renderNew` in `expenses.js` puts `expenseTabs('expenses', await loadLowCount(store))` above its `h1`. The edit screen of a receipt has no sub tabs.

- [ ] **Step 2: Run the unit tests**

Run: `npm test`
Expected: all pass.

- [ ] **Step 3: Check in the browser**

Fresh profile. Expected: the top bar shows the house icon with no text, and "הוצאות ומלאי". No badge (no drink has events yet). Open `#/expenses`: the sub tabs show with "הוצאות" active, and the expenses screen works as before. Open `#/inventory`: "הוצאות ומלאי" stays active in the top bar. In `Runtime.evaluate`, add a stock event `{ itemId: <coke id>, type: 'count', units: 5 }` to the database and change the hash. Expected: a red badge "1" on the top bar tab and on the "מלאי" sub tab. Screenshot the top bar and look at it at 1280 and at 800 pixels wide.

- [ ] **Step 4: Commit**

```bash
git add index.html src/router.js src/ui/expenses.js src/ui/stockBadge.js src/ui/expenseTabs.js src/ui/inventory.js styles.css sw.js
git commit -m "feat: combined expenses and inventory tab with a low stock badge"
```

### Task 7: Inventory screen

**Files:**
- Modify: `src/ui/inventory.js`, `styles.css`
- Possibly create: `src/ui/stockActions.js` if `inventory.js` grows beyond about 200 lines (then add it to `sw.js`)

**Interfaces:**
- Consumes: `stockOverview`, `stockEvent`, `validateStockUnits`, `stockHistory`, `STOCK_TYPE` (Task 2), `Store.getStockEvents/saveStockEvent/deleteStockEvent/getMenu/getOrders/saveMenuItem` (Task 3), `expenseTabs`, `refreshStockBadge` (Task 6), `confirmPanel`, `showToast`, `SAVE_FAILED`, `formatShortDate` from `src/dom.js`.
- Produces: `render(store) -> Promise<HTMLElement>`.

- [ ] **Step 1: Implement the screen**

Top: `expenseTabs('inventory', lowCount)` and `h1` "מלאי". One card per row of `stockOverview`: picture, name, the level in large digits (red when `low` or below 0), or "עוד לא נספר" when `level === null`. Under it, buttons "+ ארגז" (adds a delivery of `item.boxSize`), "+ יחידות" and "ספירה" (each opens an inline number field with "שמור" and "ביטול", and `inputmode="numeric"`. Errors from `validateStockUnits` show under the field), and "היסטוריה" (toggles the `stockHistory` list). A history row for a count or a delivery has a delete button that asks with `confirmPanel` before `deleteStockEvent`. A small "הגדרות" toggle per item edits `lowAt` (0 or more) and `boxSize` (1 or more) and saves with `saveMenuItem`. After every save or delete: re-render the cards, call `refreshStockBadge(store)`, and show a toast ("נשמר" or "נמחק"). On a failed save, show `SAVE_FAILED` as an error toast. When no item is tracked, show "אין פריטים במעקב מלאי. אפשר להפעיל מעקב בעריכת התפריט."

- [ ] **Step 2: Run the unit tests**

Run: `npm test`
Expected: all pass.

- [ ] **Step 3: Check in the browser**

Fresh profile, `#/inventory`. Expected: four drinks with "עוד לא נספר", no badge. "ספירה" 30 on Coke: Coke shows 30. "+ ארגז" on Coke: 54. "+ יחידות" with "abc": an error, nothing saved. "ספירה" 5 on Sprite: Sprite shows 5 in red, first in the list, badge "1" in the top bar and on the sub tab. Save an order with two Sprites at `#/order`, then back at `#/inventory`: Sprite shows 3. Delete that order: Sprite shows 5. Delete the Sprite count from its history: Sprite shows "עוד לא נספר" and the badge is gone. Screenshot the screen and look at it.

- [ ] **Step 4: Commit**

```bash
git add src/ui/inventory.js styles.css sw.js
git commit -m "feat: inventory screen with counts, deliveries, and history"
```

### Task 8: Menu editor with groups and the stock switch

**Files:**
- Modify: `src/ui/menu.js`, `styles.css`

**Interfaces:**
- Consumes: `isGroup`, `topLevelItems`, `groupItems`, `STOCK_DEFAULTS`, `validateMenuItem` (Task 1), `Store.saveMenuItem`.

- [ ] **Step 1: Implement**

The list shows top-level items in order. A group row has the name and picture controls, no price field, and the up, down and remove buttons. Under it, indented, its active items as normal editable rows, with up and down moving them only within the group (swap `position` with the neighbor in `groupItems`). An "הוסף פריט לקבוצה" button under the group adds `{ id, name: '', price: 0, position: last + 1, active: true, groupId, tracked: false }`. Top-level up and down swap only with top-level neighbors. Each non-group row has a checkbox "מעקב מלאי". Turning it on sets `tracked: true` and fills `lowAt` and `boxSize` from `STOCK_DEFAULTS` when missing. Turning it off sets `tracked: false` and keeps `lowAt` and `boxSize`. Removed items: a removed group appears in "פריטים שהוסרו" with its restore button. A removed item inside an active group appears there too, with its group name after it in muted text. Keep every function at 40 lines or fewer. Put each kind of row in its own function.

- [ ] **Step 2: Run the unit tests**

Run: `npm test`
Expected: all pass.

- [ ] **Step 3: Check in the browser**

Fresh profile, `#/menu`. Expected: "פחית שתייה" with no price, the four drinks under it with checked "מעקב מלאי". Rename "מיץ ענבים" to "ענבים": the order screen group shows "ענבים". Move Fanta up: the order screen group shows Fanta third. Turn tracking on for "מלבי": it appears on `#/inventory` with "עוד לא נספר". Remove the drink group: the order screen has no drink button, and the drinks leave `#/inventory`. Restore it: both come back.

- [ ] **Step 4: Commit**

```bash
git add src/ui/menu.js styles.css
git commit -m "feat: edit menu groups and turn stock tracking on per item"
```

### Task 9: Demo stock data, cache name, and full check

**Files:**
- Modify: `src/logic/demo.js`, `src/ui/demo.js`, `sw.js:1`, `README.md` (if it lists screens or the cache name), `docs/2026-11-06-falafel-orders-design.md` (one line at the top pointing to the new spec)
- Test: `tests/demo.test.js`

**Interfaces:**
- Consumes: `trackedItems`, `stockEvent`, `STOCK_TYPE` (Task 2).
- Produces: `generateDemoStockEvents(menu, now, random) -> event[]` in `src/logic/demo.js`.

- [ ] **Step 1: Write the failing test in `tests/demo.test.js`**

```js
test('generateDemoStockEvents counts every tracked item before the first demo evening', () => {
	const menu = convertDrinkGroup([{ id: 'd', name: 'פחית שתייה', price: 10, position: 0, active: true }], (() => { let n = 0; return () => `i${++n}`; })());
	const now = new Date(2026, 10, 30, 20);
	const events = generateDemoStockEvents(menu, now, seededRandom(1));
	const tracked = menu.filter(i => i.tracked);
	assert.deepEqual([...new Set(events.filter(e => e.type === 'count').map(e => e.itemId))].sort(), tracked.map(i => i.id).sort());
	const orders = generateDemoOrders(menu, now, seededRandom(1));
	const firstOrder = orders.map(o => o.createdAt).sort()[0];
	assert.ok(events.every(e => e.type !== 'count' || e.at < firstOrder));
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `npm test`
Expected: FAIL, `generateDemoStockEvents` is not exported.

- [ ] **Step 3: Implement**

One count per tracked item one hour before the first demo evening opens (between 48 and 96 units, from `random`), and one delivery of a box (`boxSize`) on a middle evening for half of the items. Choose the numbers so that at least one drink ends low with the default demo orders. Both demo actions in `src/ui/demo.js` replace stock events too: load sets `generateDemoStockEvents(...)`, clear sets `[]`, and both confirmation texts say "ההזמנות, הקבלות והמלאי". `CACHE = 'falafel-v37'`. Add a line at the top of the main design doc: "Drink groups and inventory: see `docs/superpowers/specs/2026-11-30-drinks-and-inventory-design.md`."

- [ ] **Step 4: Run every test**

Run: `npm test`
Expected: all pass, 0 fail.

- [ ] **Step 5: Full check in the browser**

Fresh profile: load the demo data from settings, then open `#/inventory`. Expected: four drinks with numbers, at least one red, badge on the top bar. Take an order with a drink, save, and see the level drop by one. Screenshot home, order (group view), and inventory at 1280 pixels wide, and look at them.

- [ ] **Step 6: Commit**

```bash
git add src/logic/demo.js src/ui/demo.js sw.js README.md docs/2026-11-06-falafel-orders-design.md tests/demo.test.js
git commit -m "feat: demo stock data and new cache name"
```
