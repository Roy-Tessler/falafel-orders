import { topLevelItems, groupItems, isGroup } from '../logic/model.js';
import { h, icon, formatMoney } from '../dom.js';

function itemButton(item, onclick) {
	return h('button', { class: 'item-button', onclick },
		item.image ? h('img', { class: 'item-image', src: item.image, alt: '' }) : null,
		h('span', { class: 'item-name' }, item.name),
		isGroup(item) ? null : h('span', { class: 'item-price' }, formatMoney(item.price)),
	);
}

function otherButton(onOther) {
	return h('button', { class: 'item-button other-item', onclick: onOther },
		icon('plus', 'item-image'),
		h('span', { class: 'item-name' }, 'פריט אחר'),
		h('span', { class: 'item-price' }, 'מחיר לבחירה'),
	);
}

function backButton(onBack) {
	return h('button', { class: 'item-button back-item', onclick: onBack },
		icon('back', 'item-image'),
		h('span', { class: 'item-name' }, 'חזרה'),
	);
}

export function itemPicker(menu, onAdd, onOther) {
	const element = h('div', { class: 'item-grid' });
	const showMain = () => {
		element.replaceChildren(
			...topLevelItems(menu).map(item => itemButton(item, () => (isGroup(item) ? showGroup(item) : onAdd(item)))),
			otherButton(onOther),
		);
	};
	const showGroup = group => {
		element.replaceChildren(
			backButton(showMain),
			...groupItems(menu, group.id).map(item => itemButton(item, () => {
				onAdd(item);
				showMain();
			})),
		);
	};
	showMain();
	return { element, showMain };
}
