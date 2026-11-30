import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
	DEFAULT_MENU, BUNDLED_IMAGES, customItem, isCustomLine, eveningKey, addItem, changeQty, orderTotal,
	validateOrder, createOrder, validateMenuItem, isValidImage, orderSummary, removeLine,
	DRINKS, convertDrinkGroup, upgradeMenu, groupItems, topLevelItems, sellableItems, isGroup,
} from '../src/logic/model.js';

test('DEFAULT_MENU has the real menu', () => {
	assert.deepEqual(DEFAULT_MENU, [
		{ name: 'מנה פלאפל', price: 25, image: 'images/falafel.svg', balls: 5 },
		{ name: 'חצי מנה', price: 12, image: 'images/half.svg', balls: 3 },
		{ name: 'צלחת חומוס עם פלאפל וסלט', price: 28, image: 'images/hummus.svg', balls: 6 },
		{ name: 'כדור פלאפל', price: 2, image: 'images/ball.svg', balls: 1 },
		{ name: 'נקניקיה בלחמניה', price: 15, image: 'images/hotdog.svg' },
		{ name: "צ'יפס", price: 15, image: 'images/fries.svg' },
		{ name: 'מלבי', price: 10, image: 'images/malabi.svg' },
		{ name: 'פחית שתייה', price: 10, image: 'images/drink.svg' },
	]);
});

test('every DEFAULT_MENU image exists and is cached for offline use', () => {
	const serviceWorker = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
	for (const item of DEFAULT_MENU) {
		assert.ok(existsSync(new URL(`../${item.image}`, import.meta.url)), item.image);
		assert.ok(serviceWorker.includes(`'./${item.image}'`), item.image);
	}
});

test('customItem makes a separate order line with its own name and price', () => {
	let n = 0;
	const newId = () => String(++n);
	const first = customItem('  פיתה ריקה ', 4, newId);
	assert.deepEqual(first, { id: 'custom-1', name: 'פיתה ריקה', price: 4 });
	const lines = addItem(addItem([], first), customItem('פיתה ריקה', 4, newId));
	assert.equal(lines.length, 2);
	assert.ok(lines.every(isCustomLine));
	assert.equal(isCustomLine({ itemId: 'a1b2' }), false);
});

test('eveningKey uses local date, and 00:05 belongs to the new day', () => {
	assert.equal(eveningKey(new Date(2026, 10, 6, 23, 59)), '2026-11-06');
	assert.equal(eveningKey(new Date(2026, 10, 7, 0, 5)), '2026-11-07');
	assert.equal(eveningKey(new Date(2026, 0, 3, 12, 0)), '2026-01-03');
});

test('addItem adds a new line then increments it', () => {
	const item = { id: 'a', name: "צ'יפס", price: 12 };
	const one = addItem([], item);
	assert.deepEqual(one, [{ itemId: 'a', name: "צ'יפס", price: 12, qty: 1 }]);
	assert.equal(addItem(one, item)[0].qty, 2);
	assert.equal(one[0].qty, 1);
});

test('addItem puts the added item first, new or existing', () => {
	const fries = { id: 'a', name: "צ'יפס", price: 12 };
	const drink = { id: 'b', name: 'שתייה', price: 7 };
	const both = addItem(addItem([], fries), drink);
	assert.deepEqual(both.map(l => l.itemId), ['b', 'a']);
	const again = addItem(both, fries);
	assert.deepEqual(again.map(l => [l.itemId, l.qty]), [['a', 2], ['b', 1]]);
});

test('changeQty removes the line at zero', () => {
	const lines = [{ itemId: 'a', name: 'x', price: 12, qty: 1 }];
	assert.deepEqual(changeQty(lines, 'a', -1), []);
	assert.equal(changeQty(lines, 'a', 2)[0].qty, 3);
	assert.equal(lines[0].qty, 1);
});

test('orderTotal sums price times qty', () => {
	assert.equal(orderTotal([{ price: 20, qty: 2 }, { price: 12, qty: 1 }, { price: 7, qty: 2 }]), 66);
	assert.equal(orderTotal([]), 0);
});

test('validateOrder needs a trimmed name and at least one line', () => {
	assert.deepEqual(validateOrder({ customerName: '  ', lines: [] }), ['חסר שם לקוח', 'ההזמנה ריקה']);
	assert.deepEqual(validateOrder({ customerName: 'דנה', lines: [{ qty: 1 }] }), []);
});

test('createOrder copies prices, trims the name, and sets the evening', () => {
	const lines = [{ itemId: 'a', name: 'פלאפל בפיתה', price: 20, qty: 2 }];
	const now = new Date(2026, 10, 6, 20, 15);
	const order = createOrder({ customerName: ' דנה כהן ', note: '', lines, payments: [{ method: 'cash', amount: 40 }] }, now, () => 'id1');
	lines[0].price = 99;
	assert.equal(order.lines[0].price, 20);
	assert.equal(order.customerName, 'דנה כהן');
	assert.equal(order.eveningDate, '2026-11-06');
	assert.equal(order.id, 'id1');
	assert.deepEqual(order.payments, [{ method: 'cash', amount: 40, at: now.toISOString() }]);
	assert.equal('payment' in order, false);
});

test('createOrder drops zero payments and rejects bad ones', () => {
	const lines = [{ itemId: 'a', name: 'x', price: 10, qty: 1 }];
	const o = createOrder({ customerName: 'x', note: '', lines, payments: [{ method: 'cash', amount: 0 }] }, new Date(), () => 'i');
	assert.deepEqual(o.payments, []);
	assert.throws(() => createOrder({ customerName: 'x', note: '', lines, payments: [{ method: 'card', amount: 5 }] }, new Date(), () => 'i'), RangeError);
});

test('validateMenuItem rejects empty names and bad prices', () => {
	const PRICE_ERR = 'המחיר חייב להיות מספר שלם, 0 או יותר';
	assert.deepEqual(validateMenuItem({ name: 'שתייה', price: 7 }), []);
	assert.deepEqual(validateMenuItem({ name: ' ', price: 7 }), ['חסר שם פריט']);
	assert.deepEqual(validateMenuItem({ name: 'x', price: 7.5 }), [PRICE_ERR]);
	assert.deepEqual(validateMenuItem({ name: 'x', price: -1 }), [PRICE_ERR]);
});

test('isValidImage accepts bundled images and photo data urls only', () => {
	assert.equal(isValidImage('images/falafel.svg'), true);
	assert.equal(isValidImage('data:image/jpeg;base64,AAAA'), true);
	assert.equal(isValidImage(''), false);
	assert.equal(isValidImage('javascript:alert(1)'), false);
	assert.equal(isValidImage('https://example.com/x.png'), false);
	assert.equal(isValidImage('images/../../x.svg'), false);
});

test('orderSummary lists quantity and name of each line', () => {
	const lines = [
		{ itemId: 'a', name: 'מנה פלאפל', price: 25, qty: 2 },
		{ itemId: 'b', name: 'שתייה', price: 10, qty: 1 },
	];
	assert.equal(orderSummary(lines), '2× מנה פלאפל, 1× שתייה');
});

test('orderSummary of no lines is empty', () => {
	assert.equal(orderSummary([]), '');
});

test('removeLine drops the whole line whatever its quantity', () => {
	const lines = [
		{ itemId: 'a', name: 'מנה פלאפל', price: 25, qty: 5 },
		{ itemId: 'b', name: 'שתייה', price: 10, qty: 1 },
	];
	assert.deepEqual(removeLine(lines, 'a'), [lines[1]]);
	assert.equal(lines.length, 2);
	assert.deepEqual(removeLine(lines, 'missing'), lines);
});

test('BUNDLED_IMAGES lists the default menu pictures then the drink pictures, each once and valid', () => {
	assert.deepEqual(BUNDLED_IMAGES, [...DEFAULT_MENU, ...DRINKS].map(item => item.image));
	assert.equal(new Set(BUNDLED_IMAGES).size, BUNDLED_IMAGES.length);
	BUNDLED_IMAGES.forEach(image => assert.equal(isValidImage(image), true, image));
});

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

const HOT_DOG = { id: 'h', name: 'נקניקיה בלחמניה', price: 15, position: 2, active: true };

test('upgradeMenu converts the drinks and tracks the active hot dog item', () => {
	const menu = upgradeMenu([...base, HOT_DOG], NEXT_IDS());
	assert.equal(menu.find(i => i.id === 'd').kind, 'group');
	assert.deepEqual(menu.find(i => i.id === 'h'), { ...HOT_DOG, tracked: true, lowAt: 12, boxSize: 24 });
	assert.equal(HOT_DOG.tracked, undefined);
	assert.equal(menu.find(i => i.id === 'a'), base[0]);
});

test('upgradeMenu tracks fries by hand, with a box of 5 and a low level of 5', () => {
	const fries = { id: 'f', name: "צ'יפס", price: 15, position: 3, active: true };
	assert.deepEqual(upgradeMenu([...base, fries], NEXT_IDS()).find(i => i.id === 'f'), { ...fries, tracked: true, lowAt: 5, boxSize: 5, manualStock: true });
});

test('upgradeMenu keeps a hot dog tracking choice that already exists', () => {
	const off = { ...HOT_DOG, tracked: false, lowAt: 5, boxSize: 8 };
	assert.equal(upgradeMenu([...base, off], NEXT_IDS()).find(i => i.id === 'h'), off);
});

test('upgradeMenu leaves a removed hot dog item untracked', () => {
	const removed = { ...HOT_DOG, active: false };
	assert.equal(upgradeMenu([...base, removed], NEXT_IDS()).find(i => i.id === 'h'), removed);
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
		assert.ok(existsSync(new URL('../' + image, import.meta.url)), image);
	}
});
