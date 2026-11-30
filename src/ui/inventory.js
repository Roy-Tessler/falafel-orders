import { STOCK_TYPE, stockOverview, stockHistory, stockEvent, salesFor } from '../logic/stock.js';
import { expenseTabs } from './expenseTabs.js';
import { refreshStockBadge } from './stockBadge.js';
import { unitsForm, settingsForm, historyList } from './stockActions.js';
import { h, showToast, SAVE_FAILED } from '../dom.js';

const EMPTY_TEXT = 'אין פריטים במעקב מלאי. אפשר להפעיל מעקב בעריכת התפריט.';

function levelView({ level, low }) {
	if (level === null) {
		return h('span', { class: 'muted stock-level-empty' }, 'עוד לא נספר');
	}
	return h('span', { class: low || level < 0 ? 'stock-level low' : 'stock-level' }, String(level));
}

function togglingSlot() {
	const slot = h('div', {});
	const open = (kind, build) => {
		const same = slot.dataset.kind === kind;
		slot.dataset.kind = same ? '' : kind;
		slot.replaceChildren(...(same ? [] : [build()]));
	};
	const close = () => {
		slot.dataset.kind = '';
		slot.replaceChildren();
	};
	return { slot, open, close };
}

function itemCard(row, data, actions) {
	const { item } = row;
	const { slot, open, close } = togglingSlot();
	const addForm = (type, label) => () => unitsForm(type, label, units => actions.addEvent(item, type, units), close);
	const history = () => historyList(stockHistory(item.id, data.events, salesFor(item, data.orders)), actions.deleteEvent);
	return h('div', { class: 'card stock-card' },
		h('div', { class: 'row' },
			item.image ? h('img', { class: 'menu-thumb', src: item.image, alt: '' }) : h('div', { class: 'menu-thumb empty' }),
			h('div', { class: 'grow' },
				h('strong', {}, item.name),
				item.manualStock ? h('div', { class: 'muted' }, 'ספירה ידנית, הזמנות לא מורידות מהמלאי') : null),
			levelView(row)),
		h('div', { class: 'row stock-actions' },
			h('button', { class: 'primary', onclick: () => actions.addEvent(item, STOCK_TYPE.DELIVERY, item.boxSize) }, '+ ארגז'),
			h('button', { onclick: () => open('units', addForm(STOCK_TYPE.DELIVERY, 'יחידות')) }, '+ יחידות'),
			h('button', { onclick: () => open('count', addForm(STOCK_TYPE.COUNT, 'ספירה')) }, 'ספירה'),
			h('button', { onclick: () => open('history', history) }, 'היסטוריה'),
			h('button', { class: 'small', onclick: () => open('settings', () => settingsForm(item, actions.saveItem, close)) }, 'הגדרות')),
		slot);
}

async function loadData(store) {
	const [menu, events, orders] = await Promise.all([store.getMenu(), store.getStockEvents(), store.getOrders()]);
	return { menu, events, orders };
}

function screenBody(data, actions) {
	const overview = stockOverview(data.menu, data.events, data.orders);
	const lowItems = overview.filter(row => row.low).length;
	const body = overview.length === 0 ? [h('p', { class: 'muted' }, EMPTY_TEXT)] : overview.map(row => itemCard(row, data, actions));
	return [expenseTabs('inventory', lowItems), h('h1', {}, 'מלאי'), ...body];
}

export async function render(store) {
	const section = h('section', {});
	async function fill() {
		section.replaceChildren(...screenBody(await loadData(store), actions));
	}
	let busy = false;
	async function save(write, message) {
		try {
			await write();
		} catch (error) {
			console.error(error);
			showToast(SAVE_FAILED, true);
			return;
		}
		await fill();
		showToast(message);
		await refreshStockBadge(store).catch(error => console.error(error));
	}
	async function change(write, message) {
		if (busy) {
			return;
		}
		busy = true;
		try {
			await save(write, message);
		} finally {
			busy = false;
		}
	}
	const actions = {
		addEvent: (item, type, units) => change(() => store.saveStockEvent(stockEvent(item.id, type, units, new Date(), () => crypto.randomUUID())), 'נשמר'),
		deleteEvent: id => change(() => store.deleteStockEvent(id), 'נמחק'),
		saveItem: item => change(() => store.saveMenuItem(item), 'נשמר'),
	};
	await fill();
	return section;
}
