import { isMethod } from './payments.js';

export const DEFAULT_MENU = Object.freeze([
	{ name: 'מנה פלאפל', price: 25, image: 'images/falafel.svg', balls: 5 },
	{ name: 'חצי מנה', price: 12, image: 'images/half.svg', balls: 3 },
	{ name: 'צלחת חומוס עם פלאפל וסלט', price: 28, image: 'images/hummus.svg', balls: 6 },
	{ name: 'כדור פלאפל', price: 2, image: 'images/ball.svg', balls: 1 },
	{ name: 'נקניקיה בלחמניה', price: 15, image: 'images/hotdog.svg' },
	{ name: "צ'יפס", price: 15, image: 'images/fries.svg' },
	{ name: 'מלבי', price: 10, image: 'images/malabi.svg' },
	{ name: 'פחית שתייה', price: 10, image: 'images/drink.svg' },
]);

export const DRINK_GROUP_NAME = 'פחית שתייה';

export const DRINKS = Object.freeze([
	{ name: 'קוקה קולה', price: 10, image: 'images/cola.svg' },
	{ name: 'ספרייט', price: 10, image: 'images/sprite.svg' },
	{ name: 'מיץ ענבים', price: 10, image: 'images/grape.svg' },
	{ name: 'פנטה', price: 10, image: 'images/fanta.svg' },
]);

export const STOCK_DEFAULTS = Object.freeze({ lowAt: 12, boxSize: 24 });

const TRACKED_BY_DEFAULT = Object.freeze({
	'נקניקיה בלחמניה': STOCK_DEFAULTS,
	"צ'יפס": Object.freeze({ lowAt: 5, boxSize: 5, manualStock: true }),
});

export const BUNDLED_IMAGES = Object.freeze([...DEFAULT_MENU, ...DRINKS].map(item => item.image));

const BUNDLED_IMAGE = /^images\/[a-z0-9-]+\.svg$/;
const PHOTO_IMAGE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export function isValidImage(image) {
	return typeof image === 'string' && (BUNDLED_IMAGE.test(image) || PHOTO_IMAGE.test(image));
}

const CUSTOM_ITEM_PREFIX = 'custom-';
const PRICE_ERROR = 'המחיר חייב להיות מספר שלם, 0 או יותר';

function pad(n) {
	return String(n).padStart(2, '0');
}

export function eveningKey(date) {
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addItem(lines, item) {
	const existing = lines.find(l => l.itemId === item.id);
	const others = lines.filter(l => l.itemId !== item.id);
	if (existing) {
		return [{ ...existing, qty: existing.qty + 1 }, ...others];
	}
	return [{ itemId: item.id, name: item.name, price: item.price, qty: 1 }, ...others];
}

export function customItem(name, price, newId) {
	return { id: `${CUSTOM_ITEM_PREFIX}${newId()}`, name: name.trim(), price };
}

export function isCustomLine(line) {
	return line.itemId.startsWith(CUSTOM_ITEM_PREFIX);
}

export function changeQty(lines, itemId, delta) {
	return lines
		.map(l => (l.itemId === itemId ? { ...l, qty: l.qty + delta } : l))
		.filter(l => l.qty > 0);
}

export function removeLine(lines, itemId) {
	return lines.filter(l => l.itemId !== itemId);
}

export function orderTotal(lines) {
	return lines.reduce((sum, l) => sum + l.price * l.qty, 0);
}

export function orderSummary(lines) {
	return lines.map(l => `${l.qty}× ${l.name}`).join(', ');
}

export function validateOrder(draft) {
	const errors = [];
	if (!(draft.customerName || '').trim()) {
		errors.push('חסר שם לקוח');
	}
	if (!draft.lines || draft.lines.length === 0) {
		errors.push('ההזמנה ריקה');
	}
	return errors;
}

function orderPayments(payments, now) {
	for (const p of payments) {
		if (!isMethod(p.method)) {
			throw new RangeError(`Unknown payment method: ${p.method}`);
		}
	}
	return payments.filter(p => p.amount > 0).map(p => ({ method: p.method, amount: p.amount, at: now.toISOString() }));
}

export function createOrder(draft, now, newId) {
	const payments = orderPayments(draft.payments || [], now);
	return {
		id: newId(),
		eveningDate: eveningKey(now),
		createdAt: now.toISOString(),
		customerName: draft.customerName.trim(),
		note: (draft.note || '').trim(),
		lines: draft.lines.map(l => ({ itemId: l.itemId, name: l.name, price: l.price, qty: l.qty })),
		payments,
	};
}

export function validateMenuItem(item) {
	const errors = [];
	if (!(item.name || '').trim()) {
		errors.push('חסר שם פריט');
	}
	if (!isGroup(item) && (!Number.isInteger(item.price) || item.price < 0)) {
		errors.push(PRICE_ERROR);
	}
	return errors;
}

export function isGroup(item) {
	return item.kind === 'group';
}

export function topLevelItems(menu) {
	return menu.filter(item => item.active && !item.groupId);
}

export function groupItems(menu, groupId) {
	return menu.filter(item => item.active && item.groupId === groupId).sort((a, b) => a.position - b.position);
}

export function sellableItems(menu) {
	return menu.filter(item => {
		if (!item.active || isGroup(item)) {
			return false;
		}
		return !item.groupId || menu.some(group => group.id === item.groupId && group.active);
	});
}

function drinkGroupOf(menu, newId) {
	const existing = menu.find(item => item.active && item.name === DRINK_GROUP_NAME && !isGroup(item));
	if (!existing) {
		const position = menu.reduce((max, item) => Math.max(max, item.position), -1) + 1;
		return { id: newId(), name: DRINK_GROUP_NAME, image: 'images/drink.svg', position, active: true, kind: 'group' };
	}
	const { price, ...group } = existing;
	return { ...group, kind: 'group' };
}

export function convertDrinkGroup(menu, newId) {
	if (menu.some(isGroup)) {
		return menu.slice();
	}
	const group = drinkGroupOf(menu, newId);
	const children = DRINKS.map((drink, position) => ({
		id: newId(), ...drink, position, active: true, groupId: group.id, tracked: true, ...STOCK_DEFAULTS,
	}));
	const isNew = !menu.some(item => item.id === group.id);
	const items = isNew ? [...menu, group] : menu.map(item => (item.id === group.id ? group : item));
	return [...items, ...children];
}

function trackByDefault(item) {
	const settings = Object.hasOwn(TRACKED_BY_DEFAULT, item.name) ? TRACKED_BY_DEFAULT[item.name] : null;
	const untouched = !settings || !item.active || isGroup(item) || item.tracked !== undefined;
	return untouched ? item : { ...item, tracked: true, ...settings };
}

export function upgradeMenu(menu, newId) {
	return convertDrinkGroup(menu, newId).map(trackByDefault);
}
