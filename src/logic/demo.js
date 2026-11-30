import { eveningKey, orderTotal, sellableItems } from './model.js';
import { METHOD } from './payments.js';
import { STOCK_TYPE, stockEvent, trackedItems } from './stock.js';

const PAST_EVENINGS = 8;
const DEMO_WEEKDAYS = [1, 3];
const TODAY_ORDERS = 6;
const OPEN_MINUTES = 18 * 60;
const SHIFT_MINUTES = 210;
const MINUTE_MS = 60 * 1000;
const UNPAID_CHANCE = { today: 0.5, lastEvening: 0.3, older: 0.05 };
const PAYBOX_SHARE = 0.45;
const BIT_SHARE = 0.2;
const SPLIT_SHARE = 0.1;
const PARTIAL_CHANCE = 0.3;
const ITEM_CHANCES = [0.85, 0.45, 0.5, 0.25, 0.15];
const OTHER_ITEM_CHANCE = 0.2;
const SMALL_ITEM_PRICE = 5;
const CUSTOMER_NAMES = ['איציק הרוש', 'שלומית הרוש', 'ארז הרוש', 'תמר הרוש', 'דפנה זק', 'תום זק', 'אסיה זק', 'אודם זק', 'אלנה טסלר', 'רועי טסלר', 'יהלי טסלר', "ג'ייסון טסלר", 'שגיא טסלר', 'נעמה גרופר', 'מוטי בוארון', 'שגיא מיימון', 'אסתר הרוש', 'מרלה'];
const NOTES = ['בלי חריף', 'בלי טחינה', 'הרבה סלט', 'חריף בצד'];
const COUNT_HOURS_BEFORE_OPEN = 1;
const COUNT_RANGE = [48, 96];
const RECEIPT_HOUR = 10;
const RECEIPTS = [
	{ shop: 'מאפיית השכונה', every: 1, lines: [['פיתות', 70, 130]] },
	{ shop: 'ירקות השוק', every: 1, lines: [['ירקות', 60, 140]], extra: [10, 40] },
	{ shop: 'סיטונאות המרכז', every: 2, lines: [['שמן', 50, 90], ['חומוס וטחינה', 80, 150], ['אריזות', 30, 60]] },
	{ shop: 'מחסן משקאות', every: 2, offset: 1, lines: [['שתייה', 90, 160]] },
	{ shop: 'בשר הגליל', every: 3, lines: [['בשר ונקניקיות', 80, 140]] },
	{ shop: 'חלוקת גז', every: 5, lines: [['גז', 120, 160]] },
];

export function seededRandom(seed) {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6D2B79F5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function pick(list, random) {
	return list[Math.floor(random() * list.length)];
}

function pastEvenings(now) {
	const dates = [];
	const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	while (dates.length < PAST_EVENINGS) {
		day.setDate(day.getDate() - 1);
		if (DEMO_WEEKDAYS.includes(day.getDay())) {
			dates.push(new Date(day));
		}
	}
	return dates.reverse();
}

function demoLines(menu, random) {
	const lines = [];
	menu.forEach((item, index) => {
		if (random() >= (ITEM_CHANCES[index] ?? OTHER_ITEM_CHANCE)) {
			return;
		}
		const qty = item.price <= SMALL_ITEM_PRICE ? 3 + Math.floor(random() * 8) : 1 + Math.floor(random() * random() * 3);
		lines.push({ itemId: item.id, name: item.name, price: item.price, qty });
	});
	if (lines.length === 0) {
		lines.push({ itemId: menu[0].id, name: menu[0].name, price: menu[0].price, qty: 1 });
	}
	return lines;
}

function paidLater(createdAt, now, random) {
	return new Date(Math.min(now.getTime(), createdAt.getTime() + random() * 36 * 60 * MINUTE_MS)).toISOString();
}

function demoPayments(total, createdAt, unpaidChance, now, random) {
	const cash = amount => ({ method: METHOD.CASH, amount, at: createdAt.toISOString() });
	const later = method => amount => ({ method, amount, at: paidLater(createdAt, now, random) });
	const paybox = later(METHOD.PAYBOX);
	const bit = later(METHOD.BIT);
	const part = Math.max(1, Math.min(total - 1, 10 * Math.ceil(random() * Math.floor(total / 10))));
	if (random() < unpaidChance) {
		return random() < PARTIAL_CHANCE && total > 1 ? [cash(part)] : [];
	}
	const roll = random();
	if (roll < SPLIT_SHARE && total > 1) {
		return [cash(part), paybox(total - part)];
	}
	if (roll < SPLIT_SHARE + PAYBOX_SHARE) {
		return [paybox(total)];
	}
	return roll < SPLIT_SHARE + PAYBOX_SHARE + BIT_SHARE ? [bit(total)] : [cash(total)];
}

function demoOrder(menu, createdAt, eveningDate, unpaidChance, now, random) {
	const lines = demoLines(menu, random);
	return {
		id: `demo-${eveningDate}-${createdAt.getTime()}-${Math.floor(random() * 1e9)}`,
		eveningDate,
		createdAt: createdAt.toISOString(),
		customerName: pick(CUSTOMER_NAMES, random),
		note: random() < 0.15 ? pick(NOTES, random) : '',
		lines,
		payments: demoPayments(orderTotal(lines), createdAt, unpaidChance, now, random),
	};
}

function eveningOrders(menu, day, unpaidChance, now, random) {
	const count = 15 + Math.floor(random() * 16);
	const orders = [];
	for (let i = 0; i < count; i++) {
		const minutes = OPEN_MINUTES + Math.floor(((random() + random()) / 2) * SHIFT_MINUTES);
		const createdAt = new Date(day.getTime() + minutes * MINUTE_MS);
		orders.push(demoOrder(menu, createdAt, eveningKey(day), unpaidChance, now, random));
	}
	return orders;
}

function todayOrders(menu, now, random) {
	const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	const orders = [];
	for (let i = TODAY_ORDERS; i >= 1; i--) {
		const createdAt = new Date(Math.max(startOfDay.getTime(), now.getTime() - i * 7 * MINUTE_MS));
		orders.push(demoOrder(menu, createdAt, eveningKey(now), UNPAID_CHANCE.today, now, random));
	}
	return orders;
}

function amountBetween(min, max, random) {
	return min + Math.floor(random() * (max - min + 1));
}

function demoReceipt(template, day, now, random) {
	const lines = template.lines.map(([category, min, max]) => ({ category, amount: amountBetween(min, max, random) }));
	const extra = template.extra ? amountBetween(template.extra[0], template.extra[1], random) : 0;
	const createdAt = new Date(day.getTime() + (RECEIPT_HOUR * 60 + Math.floor(random() * 120)) * MINUTE_MS);
	return {
		id: `demo-expense-${eveningKey(day)}-${Math.floor(random() * 1e9)}`,
		date: eveningKey(day),
		shop: template.shop,
		total: lines.reduce((sum, line) => sum + line.amount, 0) + extra,
		lines,
		createdAt: new Date(Math.min(now.getTime(), createdAt.getTime())).toISOString(),
	};
}

export function generateDemoExpenses(now, random) {
	const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	const days = [...pastEvenings(now), today];
	return days.flatMap((day, index) => RECEIPTS
		.filter(template => (index + (template.offset || 0)) % template.every === 0)
		.map(template => demoReceipt(template, day, now, random)));
}

export function generateDemoOrders(menu, now, random) {
	const active = sellableItems(menu).sort((a, b) => a.position - b.position);
	const days = pastEvenings(now);
	const past = days.flatMap((day, index) => {
		const chance = index === days.length - 1 ? UNPAID_CHANCE.lastEvening : UNPAID_CHANCE.older;
		return eveningOrders(active, day, chance, now, random);
	});
	return [...past, ...todayOrders(active, now, random)];
}

function unitsOrdered(itemId, orders) {
	return orders.flatMap(order => order.lines).filter(line => line.itemId === itemId).reduce((sum, line) => sum + line.qty, 0);
}

function openingCount(item, index, orders, random) {
	const spare = index === 0 ? amountBetween(1, item.lowAt, random) : amountBetween(COUNT_RANGE[0], COUNT_RANGE[1], random);
	return unitsOrdered(item.id, orders) + spare;
}

export function generateDemoStockEvents(menu, now, random, orders = [], newId = () => crypto.randomUUID()) {
	const evenings = pastEvenings(now);
	const countAt = new Date(evenings[0].getTime() + (OPEN_MINUTES - COUNT_HOURS_BEFORE_OPEN * 60) * MINUTE_MS);
	const deliveryAt = new Date(evenings[Math.floor(evenings.length / 2)].getTime() + OPEN_MINUTES * MINUTE_MS);
	return trackedItems(menu).flatMap((item, index) => {
		const events = [stockEvent(item.id, STOCK_TYPE.COUNT, openingCount(item, index, orders, random), countAt, newId)];
		if (index % 2 === 1) {
			events.push(stockEvent(item.id, STOCK_TYPE.DELIVERY, item.boxSize, deliveryAt, newId));
		}
		return events;
	});
}
