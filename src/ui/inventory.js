import { h } from '../dom.js';
import { expenseTabs } from './expenseTabs.js';
import { loadLowCount } from './stockBadge.js';

export async function render(store) {
	return h('section', {}, expenseTabs('inventory', await loadLowCount(store)), h('h1', {}, 'מלאי'));
}
