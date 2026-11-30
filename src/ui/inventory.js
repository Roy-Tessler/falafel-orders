import { h } from '../dom.js';
import { expenseTabs } from './expenseTabs.js';
import { loadLowCountSafe } from './stockBadge.js';

export async function render(store) {
	return h('section', {}, expenseTabs('inventory', await loadLowCountSafe(store)), h('h1', {}, 'מלאי'));
}
