import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	STOCK_TYPE, stockEvent, validateStockUnits, stockLevel, trackedItems, isLow, stockOverview, lowCount, stockHistory, salesFor,
} from '../src/logic/stock.js';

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
test('stockEvent builds an event with an ISO time', () => {
	const now = new Date(2026, 10, 30, 10);
	assert.deepEqual(stockEvent('cola', STOCK_TYPE.COUNT, 5, now, () => 'x'), { id: 'x', itemId: 'cola', type: 'count', units: 5, at: now.toISOString() });
	assert.ok(Object.isFrozen(STOCK_TYPE));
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
	assert.deepEqual(trackedItems(menu).map(i => i.id), ['cola', 'sprite', 'fanta']);
	assert.equal(isLow(menu[0], null), false);
});
test('orders do not reduce the stock of an item counted by hand', () => {
	const fries = { id: 'cola', name: "צ'יפס", price: 15, position: 0, active: true, tracked: true, lowAt: 5, boxSize: 5, manualStock: true };
	const events = [ev('count', 10, 10)];
	const orders = [order(11, 4)];
	assert.deepEqual(salesFor(fries, orders), []);
	assert.deepEqual(salesFor({ ...fries, manualStock: undefined }, orders), orders);
	assert.deepEqual(stockOverview([fries], events, orders).map(r => [r.level, r.low]), [[10, false]]);
	assert.deepEqual(stockHistory(fries.id, events, salesFor(fries, orders)).map(r => r.kind), ['count']);
});

test('stockHistory lists events and sales per evening, newest first', () => {
	const events = [ev('count', 30, 10), ev('delivery', 24, 20)];
	const orders = [order(9, 9), order(18, 2), { ...order(19, 3), eveningDate: '2026-11-30' }];
	assert.deepEqual(stockHistory('cola', events, orders).map(r => [r.kind, r.units]), [['delivery', 24], ['sold', 5], ['count', 30]]);
});
