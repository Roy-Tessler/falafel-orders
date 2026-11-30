import { h } from '../dom.js';
import { lowBadgeLabel } from './stockBadge.js';

function tab(href, label, isActive, badgeCount) {
	const badge = badgeCount > 0 ? h('span', { class: 'badge', 'aria-label': lowBadgeLabel(badgeCount) }, String(badgeCount)) : null;
	return h('a', { href, 'aria-current': isActive ? 'page' : false }, label, badge);
}

export function expenseTabs(active, lowItems) {
	return h('div', { class: 'sub-tabs' },
		tab('#/expenses', 'הוצאות', active === 'expenses', 0),
		tab('#/inventory', 'מלאי', active === 'inventory', lowItems));
}
