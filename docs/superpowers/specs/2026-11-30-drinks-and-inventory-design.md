# Drink choice and inventory: design

Date: 2026-11-30. This document changes the main design in `docs/2026-11-06-falafel-orders-design.md`. Where the two documents disagree, this document wins.

## Intent

The stand sells four drinks: Coke, Sprite, grape juice, and Fanta. Today the menu has one item, "פחית שתייה" (₪10), so an order does not say which drink the customer took. The operator also has no record of how many cans are left.

This change does two things:

1. When the operator taps the drink button on the order screen, the four drinks appear. One tap adds the chosen drink to the order.
2. A new inventory screen shows how many units of each tracked item are left. Every order takes its items out of stock. If an item gets low, a red badge appears on the tab.

Drinks, hot dogs and fries are tracked now. The operator added hot dogs and fries on 2026-11-30. The design must let any menu item be tracked later, without a new data model.

## Goals

- The operator picks the exact drink in one extra tap, and can go back to the main items without adding anything.
- The operator enters a stock count (what is on the shelf now), and adds deliveries as full boxes or single units. A box of drinks holds 24 cans.
- The inventory screen shows the current level of every tracked item.
- Saving, editing, or deleting an order changes the stock levels to match.
- A red badge on the inventory tab shows the number of items at or below their low level.

## Non-goals

- No phone, system, or push notifications. The app has no server. The badge inside the app is the only warning.
- No tracking of ingredients (falafel balls, pita, hummus).
- No purchase orders, suppliers, or prices for stock. Expenses already exist for the cost side. A delivery does not create an expense.
- No different prices per drink in this change. Each drink costs ₪10, and the operator can change a price in the menu editor later.

## Anti-goals (it fails if...)

- A wrong stock number stops the operator from taking an order. Even if the stock shows 0 or less, the order must save.
- The stock numbers drift away from reality after the operator edits or deletes orders.
- Taking a drink order becomes slow. The drink choice is one extra tap. The operator accepts this cost to know which drink sold.

## Changes to the main design

- The main design lists "No inventory tracking" as a non-goal. This document removes that non-goal.
- The main design says "No item options or variants". This document adds one kind of variant: a menu group (see below). The drinks are the only group now.

## Approaches

Two ways to keep the stock numbers were considered.

1. Stock log (chosen). The app stores stock events: counts and deliveries. It calculates the current level from the last count, the deliveries after it, and the order lines after it. Orders are already stored, so an edit or a delete changes the result without extra code. A backup restore also restores correct levels.
2. Running counter. Each item stores one number. Each order save subtracts, and each edit or delete adds back the difference. This is less code at first. But every path that changes an order must update the counter. One missed case or one failed write leaves a wrong number that nobody can see.

The operator picked the stock log. The reason: if the operator fixes a mistaken order during a busy evening, the numbers stay correct.

## Design

### Menu groups

- A menu item can be a group. A group has a name and a picture, and it has no price. It appears in the order grid like a normal item.
- A normal menu item can belong to a group through a `groupId` field. Items in a group do not appear in the main grid. They appear only after the operator opens their group.
- Groups do not nest. A group cannot be inside another group.
- The drink group replaces the current "פחית שתייה" item. Its items are קוקה קולה, ספרייט, מיץ ענבים, and פנטה, each ₪10.

### Order screen

- A tap on a group replaces the main grid with the items of that group. The order lines, the total, and the payment choice stay on screen and do not change.
- The group view has a back button ("חזרה") in the first position of the grid, with the same size as an item button.
- A tap on a drink adds one unit to the order. The drinks stay on screen, so the operator can add more drinks. The back button returns to the main grid. The operator changed this on 2026-11-30, because returning after each drink was slow for orders with several drinks.
- The order line shows the drink name, for example "קוקה קולה", not the group name.
- When the operator saves the order or clears it, the grid shows the main items again.
- If a drink is still in the menu, "same as last time" repeats its lines. It skips old "פחית שתייה" lines, because that item becomes a group and is not sold directly.

### Stock tracking

- Tracking is a setting on a normal menu item, not on a group. A tracked item has a low level and a box size. The four drinks and the active item "נקניקיה בלחמניה" start as tracked, with a low level of 12 and a box size of 24. A package of hot dogs also holds 24. The active item "צ'יפס" also starts as tracked, with a low level of 5 and a box size of 5 (a box holds 5 packs). Fries are counted by hand: a menu item with `manualStock: true` keeps its level from counts and deliveries only, and orders do not take it out of stock. Its inventory card says so. The operator decided this on 2026-11-30. The upgrade, a fresh install, and the import of an old backup all turn this tracking on. If the item already has a tracking choice, the upgrade keeps it.
- A stock event has an item ID, a time, a type, and a whole number of units. The type is `count` (the shelf has this many now) or `delivery` (this many arrived).
- The current level of an item is calculated like this. Take the last `count` event. Add every `delivery` after it. Subtract the quantity on every order line for this item in orders created after it. If there is no `count` event, start from 0 at the first event of the item. Orders before the first event do not count.
- A tracked item with no stock events shows "עוד לא נספר" (not counted yet) instead of a number. It does not count toward the badge. Builder's call: right after the upgrade, all four drinks have no events, and a badge of 4 before the first count would be noise.
- An order belongs to the stock period of its `createdAt` time. An edit keeps `createdAt`. If the order is after the last count, an edit changes the level. If the order is before the last count, an edit does not change the level.
- The level can go below 0. The screen then shows the negative number in red. The order still saves.
- If the level of an item is at or below its low level, the item is low.

### Inventory screen

- The operator decided to put expenses and inventory under one tab. The top bar tab "הוצאות" becomes "הוצאות ומלאי". The top bar keeps the same number of tabs.
- Inside that tab, two sub tabs switch between "הוצאות" (the current expenses screen, unchanged) and "מלאי" (the inventory screen). The tab opens on "הוצאות", as it does today.
- The operator also asked for a shorter top bar: the "בית" tab shows only its house icon, with no text. It keeps "בית" as its accessible name (`aria-label`), and its touch area stays as large as the other tabs.
- Each sub tab has its own address: `#/expenses` and `#/inventory`. On both addresses, the top bar tab "הוצאות ומלאי" is the active tab.
- The top bar tab and the "מלאי" sub tab show a red badge with the number of low items. If no item is low, the badge is hidden.
- The badge updates after every screen change, so it is correct after an order is saved, edited, or deleted.
- The screen lists every tracked item that is in the menu (active). If an item or its group is removed from the menu, the item leaves the screen and the badge. Its stock events stay in the database. If the operator restores it, its history comes back.
- Each listed item shows its picture, name, and current level in large numbers. Low items are red and come first.
- Each item has these actions:
  - "+ ארגז": adds one delivery of the box size (24).
  - "+ יחידות": the operator types a number and adds it as a delivery.
  - "ספירה": the operator types the number on the shelf now. This saves a `count` event.
  - Change the low level and the box size.
- Each item can show its recent history: counts, deliveries, and units sold per evening. The builder decides how much history to show.
- A delivery or a count saves at once. The operator can delete a stock event from the history, after a confirmation, to fix a mistake.

### Menu editor

- The editor shows a group with its items under it.
- The operator can rename a group, change its picture, move it in the main grid, remove it, and restore it, like a normal item. A removed group hides its items from the order screen and from the inventory screen. Builder's call: the operator cannot create a new group or move an item into or out of a group in this change. The data model allows both later. The operator can rename an item, change its price, change its picture, remove it, restore it, and reorder it within the group.
- The operator can add an item to a group. The new item is not tracked by default.
- Each normal item has a switch for "מעקב מלאי" (track stock). This is how the operator tracks more items later. If the operator turns tracking off, the item leaves the inventory screen and the badge. Its stock events stay, and they come back if tracking is turned on again.

### Data and upgrade

- The database version goes from 3 to 4. Version 4 adds a `stockEvents` store, keyed by ID, with an index on `itemId`.
- Version 5 runs the menu upgrade again for databases at version 1 to 4. A test browser had upgraded to version 4 before hot dogs and fries were added, so the menu upgrade must run once more there. The menu upgrade only adds what is missing and keeps every existing tracking choice, so the second run is safe.
- The upgrade runs once on the tablet. It finds the active menu item "פחית שתייה". It turns that item into the drink group, keeping its ID, name, picture, and position. Then it adds the four drink items to the group, as tracked items.
- If no active item is named "פחית שתייה", the upgrade adds a new drink group at the end of the menu. This covers an item that the operator renamed or removed. A removed item stays in the store with `active: false`, and the upgrade does not change it. Builder's call: a hidden group would hide the drinks too.
- Old orders keep their "פחית שתייה" lines with the old name and price. Statistics show them as before.
- A fresh install seeds the menu with the drink group and the four drinks.
- The backup format goes to version 4 and includes `stockEvents`. Import accepts versions 1 to 4. An import of version 3 or older runs the same drink group conversion on the menu from the file, and starts with no stock events. Builder's call: a restore of an old backup must not remove the drink choice.
- The demo data includes a few stock events, so the inventory screen and the badge show something in demo mode.
- The service worker cache name changes, and the new files go into its file list.

## Left to the builder

- The pictures for the four drinks. Simple SVG cans in the drink colors are enough.
- The exact layout of the inventory screen and the history.
- Where the calculation code lives, and how the badge gets its numbers after each screen change.
- How the number input works for "+ יחידות" and "ספירה", within the large-touch-target and Hebrew right-to-left rules of the main design.
