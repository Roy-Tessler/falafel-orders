import { sellableItems } from './model.js';

export const STOCK_TYPE = Object.freeze({ COUNT: 'count', DELIVERY: 'delivery' });

const MIN_UNITS = Object.freeze({ [STOCK_TYPE.COUNT]: 0, [STOCK_TYPE.DELIVERY]: 1 });
const WHOLE_NUMBER = /^\d+$/;

export function stockEvent(itemId, type, units, now, newId) {
	return { id: newId(), itemId, type, units, at: now.toISOString() };
}

export function validateStockUnits(text, type) {
	const min = MIN_UNITS[type];
	if (WHOLE_NUMBER.test(String(text).trim()) && Number(text) >= min) {
		return [];
	}
	return [`יש להזין מספר שלם, ${min} או יותר`];
}

function itemEvents(itemId, events) {
	return events.filter(e => e.itemId === itemId).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}

function unitsSold(itemId, orders, after) {
	let sold = 0;
	for (const order of orders) {
		if (order.createdAt > after) {
			sold += order.lines.filter(l => l.itemId === itemId).reduce((sum, l) => sum + l.qty, 0);
		}
	}
	return sold;
}

export function stockLevel(itemId, events, orders) {
	const own = itemEvents(itemId, events);
	if (own.length === 0) {
		return null;
	}
	const counts = own.filter(e => e.type === STOCK_TYPE.COUNT);
	const base = counts.length > 0 ? counts[counts.length - 1] : { units: 0, at: own[0].at };
	const delivered = own
		.filter(e => e.type === STOCK_TYPE.DELIVERY && (counts.length === 0 || e.at > base.at))
		.reduce((sum, e) => sum + e.units, 0);
	return base.units + delivered - unitsSold(itemId, orders, base.at);
}

export function trackedItems(menu) {
	return sellableItems(menu).filter(item => item.tracked);
}

export function isLow(item, level) {
	return level !== null && level <= item.lowAt;
}

export function salesFor(item, orders) {
	return item.manualStock ? [] : orders;
}

export function stockOverview(menu, events, orders) {
	const rows = trackedItems(menu).map(item => {
		const level = stockLevel(item.id, events, salesFor(item, orders));
		return { item, level, low: isLow(item, level) };
	});
	return [...rows.filter(r => r.low), ...rows.filter(r => !r.low)];
}

export function lowCount(menu, events, orders) {
	return stockOverview(menu, events, orders).filter(r => r.low).length;
}

function salesPerEvening(itemId, orders, after) {
	const byEvening = new Map();
	for (const order of orders) {
		const units = order.createdAt > after ? unitsSold(itemId, [order], after) : 0;
		if (units === 0) {
			continue;
		}
		const entry = byEvening.get(order.eveningDate) || { kind: 'sold', eveningDate: order.eveningDate, units: 0, at: '' };
		entry.units += units;
		entry.at = order.createdAt > entry.at ? order.createdAt : entry.at;
		byEvening.set(order.eveningDate, entry);
	}
	return [...byEvening.values()];
}

export function stockHistory(itemId, events, orders) {
	const own = itemEvents(itemId, events);
	if (own.length === 0) {
		return [];
	}
	const entries = [
		...own.map(e => ({ kind: e.type, at: e.at, units: e.units, eventId: e.id })),
		...salesPerEvening(itemId, orders, own[0].at),
	];
	return entries.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).map(({ at, ...rest }) => (rest.kind === 'sold' ? rest : { ...rest, at }));
}
