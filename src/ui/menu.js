import { validateMenuItem, BUNDLED_IMAGES, STOCK_DEFAULTS, isGroup, topLevelItems, groupItems } from '../logic/model.js';
import { h, setChildren, confirmPanel, showToast, SAVE_FAILED } from '../dom.js';
import { photoToDataUrl } from '../photo.js';

const GROUP_REMOVE_NOTE = ' הפריטים בקבוצה ייעלמו ממסך ההזמנה וממסך המלאי.';

function parsePrice(text) {
	const trimmed = text.trim();
	return trimmed === '' ? NaN : Number(trimmed);
}

function withImage(item, image) {
	const copy = { ...item };
	if (image === undefined) {
		delete copy.image;
	} else {
		copy.image = image;
	}
	return copy;
}

function bundledPicker(current, onPick) {
	return h('div', { class: 'bundled-picker', role: 'group', 'aria-label': 'תמונות מקוריות' },
		BUNDLED_IMAGES.map(image => h('button', { class: 'bundled-choice', 'aria-pressed': String(image === current), onclick: () => onPick(image) },
			h('img', { src: image, alt: '' }))));
}

function imageControl(store, item) {
	const box = h('div', { class: 'image-control' });
	let pickerOpen = false;
	async function setImage(image) {
		const candidate = withImage(item, image);
		try {
			await store.saveMenuItem(candidate);
		} catch (error) {
			console.error(error);
			showToast(SAVE_FAILED, true);
			return;
		}
		delete item.image;
		Object.assign(item, candidate);
		pickerOpen = false;
		refresh();
	}
	const input = h('input', { type: 'file', accept: 'image/*', class: 'file-input', onchange: async e => {
		const file = e.target.files[0];
		e.target.value = '';
		if (!file) {
			return;
		}
		try {
			await setImage(await photoToDataUrl(file));
		} catch (error) {
			console.error(error);
			showToast('לא ניתן לקרוא את התמונה', true);
		}
	} });
	function refresh() {
		setChildren(box,
			item.image ? h('img', { class: 'menu-thumb', src: item.image, alt: '' }) : h('div', { class: 'menu-thumb empty' }),
			h('label', { class: 'button small' }, item.image ? 'החלף תמונה' : 'הוסף תמונה', input),
			h('button', { class: 'small', 'aria-expanded': String(pickerOpen), onclick: () => { pickerOpen = !pickerOpen; refresh(); } }, 'תמונה מקורית'),
			item.image ? h('button', { class: 'small', onclick: () => setImage(undefined) }, 'הסר תמונה') : null,
			pickerOpen ? bundledPicker(item.image, setImage) : null,
		);
	}
	refresh();
	return box;
}

function trackingToggle(store, item, errorBox) {
	async function change(tracked) {
		const candidate = { ...item, tracked };
		if (tracked) {
			candidate.lowAt = item.lowAt ?? STOCK_DEFAULTS.lowAt;
			candidate.boxSize = item.boxSize ?? STOCK_DEFAULTS.boxSize;
		}
		const errors = validateMenuItem(candidate);
		if (errors.length > 0) {
			errorBox.replaceChildren(...errors.map(message => h('div', {}, message)));
			return false;
		}
		try {
			await store.saveMenuItem(candidate);
		} catch (error) {
			console.error(error);
			errorBox.replaceChildren(h('div', {}, SAVE_FAILED));
			return false;
		}
		Object.assign(item, candidate);
		return true;
	}
	const input = h('input', { type: 'checkbox', checked: item.tracked === true, onchange: async e => {
		if (!await change(e.target.checked)) {
			e.target.checked = item.tracked === true;
		}
	} });
	return h('label', { class: 'toggle' }, input, 'מעקב מלאי');
}

async function saveEdits(store, item, edits, errorBox) {
	const candidate = { ...item, name: edits.name };
	if (!isGroup(item)) {
		candidate.price = edits.price;
	}
	const errors = validateMenuItem(candidate);
	errorBox.replaceChildren(...errors.map(message => h('div', {}, message)));
	if (errors.length > 0 || (candidate.name === item.name && candidate.price === item.price)) {
		return;
	}
	try {
		await store.saveMenuItem(candidate);
	} catch (error) {
		console.error(error);
		errorBox.replaceChildren(h('div', {}, SAVE_FAILED));
		return;
	}
	Object.assign(item, candidate);
	showToast('נשמר');
}

function editableRow(store, item, actions) {
	const errorBox = h('div', { class: 'error' });
	const group = isGroup(item);
	const nameInput = h('input', { value: item.name, placeholder: 'שם הפריט', 'aria-label': 'שם הפריט' });
	const priceInput = group ? null : h('input', { value: String(item.price), inputmode: 'numeric', class: 'price-input', 'aria-label': 'מחיר' });

	function save() {
		const price = group ? undefined : parsePrice(priceInput.value);
		return saveEdits(store, item, { name: nameInput.value.trim(), price }, errorBox);
	}
	for (const input of [nameInput, priceInput].filter(Boolean)) {
		input.addEventListener('blur', save);
		input.addEventListener('keydown', e => {
			if (e.key === 'Enter') {
				e.target.blur();
			}
		});
	}
	const row = h('div', { class: 'menu-row', 'data-id': item.id },
		h('div', { class: 'row' },
			h('div', { class: 'grow' }, nameInput),
			group ? null : h('span', {}, '₪'), priceInput,
			h('button', { class: 'small', 'aria-label': 'הזז למעלה', onclick: actions.up }, '▲'),
			h('button', { class: 'small', 'aria-label': 'הזז למטה', onclick: actions.down }, '▼'),
			h('button', { class: 'small danger', onclick: () => row.append(confirmPanel(
				`להסיר את ${item.name || 'הפריט'} מהתפריט? הזמנות קודמות לא ישתנו.${group ? GROUP_REMOVE_NOTE : ''}`, 'כן, להסיר', actions.remove)) }, 'הסר'),
		),
		group ? null : trackingToggle(store, item, errorBox),
		item.name ? imageControl(store, item) : null,
		errorBox,
	);
	return row;
}

function removedRow(item, onRestore, groupName) {
	return h('div', { class: 'row menu-row' },
		h('span', { class: 'grow muted' }, item.name),
		groupName ? h('span', { class: 'muted' }, groupName) : null,
		h('button', { class: 'small', onclick: onRestore }, 'החזר'),
	);
}

function removedItems(menu) {
	return menu.filter(item => {
		if (item.active || !item.name) {
			return false;
		}
		return !item.groupId || menu.some(group => group.id === item.groupId && group.active);
	});
}

function persist(store, item) {
	return validateMenuItem(item).length === 0 ? store.saveMenuItem(item) : Promise.resolve();
}

async function swap(ctx, siblings, index, offset) {
	const other = siblings[index + offset];
	if (!other) {
		return;
	}
	const item = siblings[index];
	[item.position, other.position] = [other.position, item.position];
	await Promise.all([persist(ctx.store, item), persist(ctx.store, other)]);
	ctx.menu.sort((a, b) => a.position - b.position);
	ctx.refresh();
}

async function setActive(ctx, item, active) {
	item.active = active;
	await persist(ctx.store, item);
	ctx.refresh();
}

function addItem(ctx, groupId) {
	const siblings = ctx.menu.filter(i => i.groupId === groupId);
	const position = siblings.reduce((max, i) => Math.max(max, i.position), -1) + 1;
	const item = { id: crypto.randomUUID(), name: '', price: 0, position, active: true };
	if (groupId) {
		Object.assign(item, { groupId, tracked: false });
	}
	ctx.menu.push(item);
	ctx.refresh();
	ctx.view.querySelector(`[data-id="${item.id}"] input`)?.focus();
}

function rowFor(ctx, item, siblings) {
	const index = siblings.indexOf(item);
	return editableRow(ctx.store, item, {
		up: () => swap(ctx, siblings, index, -1),
		down: () => swap(ctx, siblings, index, 1),
		remove: () => setActive(ctx, item, false),
	});
}

function groupBlock(ctx, group, siblings) {
	const children = groupItems(ctx.menu, group.id);
	return h('div', { class: 'menu-group' },
		rowFor(ctx, group, siblings),
		h('div', { class: 'group-children' },
			children.map(child => rowFor(ctx, child, children)),
			h('button', { class: 'small', onclick: () => addItem(ctx, group.id) }, 'הוסף פריט לקבוצה'),
		),
	);
}

function renderList(ctx) {
	const top = topLevelItems(ctx.menu);
	const removed = removedItems(ctx.menu);
	const groupNameOf = item => ctx.menu.find(group => group.id === item.groupId)?.name;
	setChildren(ctx.view,
		h('a', { class: 'button back-button', href: '#/backup' }, '→ חזרה להגדרות'),
		h('h1', {}, 'תפריט ומחירים'),
		h('p', { class: 'muted' }, 'שינוי מחיר משפיע רק על הזמנות חדשות.'),
		h('div', { class: 'card' }, top.map(item => (isGroup(item) ? groupBlock(ctx, item, top) : rowFor(ctx, item, top)))),
		h('button', { class: 'primary', onclick: () => addItem(ctx) }, 'הוסף פריט'),
		removed.length > 0 ? h('h2', { class: 'removed-title' }, 'פריטים שהוסרו') : null,
		removed.length > 0 ? h('div', { class: 'card' }, removed.map(item => removedRow(item, () => setActive(ctx, item, true), groupNameOf(item)))) : null,
	);
}

export async function render(store) {
	const menu = await store.getMenu();
	menu.sort((a, b) => a.position - b.position);
	const ctx = { store, menu, view: h('section', {}), refresh: () => renderList(ctx) };
	ctx.refresh();
	return ctx.view;
}
