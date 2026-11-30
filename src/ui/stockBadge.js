import { h } from '../dom.js';
import { lowCount } from '../logic/stock.js';

export function lowBadgeLabel(count) {
	return `${count} פריטים במלאי נמוך`;
}

export async function loadLowCount(store) {
	const [menu, events, orders] = await Promise.all([store.getMenu(), store.getStockEvents(), store.getOrders()]);
	return lowCount(menu, events, orders);
}

export function loadLowCountSafe(store) {
	return loadLowCount(store).catch(error => {
		console.error(error);
		return 0;
	});
}

export async function refreshStockBadge(store) {
	const count = await loadLowCount(store);
	const link = document.querySelector('nav a[href="#/expenses"]');
	if (!link) {
		return count;
	}
	let badge = link.querySelector('span.badge');
	if (!badge) {
		badge = h('span', { class: 'badge' });
		link.append(badge);
	}
	badge.textContent = String(count);
	badge.setAttribute('aria-label', lowBadgeLabel(count));
	badge.hidden = count === 0;
	return count;
}
