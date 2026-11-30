import { STOCK_TYPE, validateStockUnits } from '../logic/stock.js';
import { h, formatTime, confirmPanel } from '../dom.js';

const KIND_LABELS = Object.freeze({ [STOCK_TYPE.COUNT]: 'ספירה', [STOCK_TYPE.DELIVERY]: 'הוספה', sold: 'נמכר' });
const WHOLE_NUMBER = /^\d+$/;
const SETTINGS_ERROR = 'התראה: מספר שלם, 0 או יותר. ארגז: מספר שלם, 1 או יותר';

function numberField(value, label) {
	return h('input', { inputmode: 'numeric', class: 'stock-input', 'aria-label': label, value });
}

function showErrors(box, messages) {
	box.replaceChildren(...messages.map(message => h('div', {}, message)));
}

function saveOnEnter(fields, save) {
	for (const field of fields) {
		field.addEventListener('keydown', e => {
			if (e.key === 'Enter') {
				save();
			}
		});
	}
}

export function unitsForm(type, label, onSave, onCancel) {
	const input = numberField('', label);
	const errors = h('div', { class: 'error', role: 'alert' });
	const save = () => {
		const messages = validateStockUnits(input.value, type);
		showErrors(errors, messages);
		if (messages.length === 0) {
			onSave(Number(input.value.trim()));
		}
	};
	saveOnEnter([input], save);
	queueMicrotask(() => input.focus());
	return h('div', { class: 'stock-panel' },
		h('div', { class: 'row' }, h('span', { class: 'muted' }, label), input,
			h('button', { class: 'primary', onclick: save }, 'שמור'),
			h('button', { onclick: onCancel }, 'ביטול')),
		errors);
}

function validSettings(lowAt, boxSize) {
	return WHOLE_NUMBER.test(lowAt.trim()) && WHOLE_NUMBER.test(boxSize.trim()) && Number(boxSize) >= 1;
}

export function settingsForm(item, onSave, onCancel) {
	const lowAt = numberField(String(item.lowAt), 'התראה כשנשארו');
	const boxSize = numberField(String(item.boxSize), 'יחידות בארגז');
	const errors = h('div', { class: 'error', role: 'alert' });
	const save = () => {
		const valid = validSettings(lowAt.value, boxSize.value);
		showErrors(errors, valid ? [] : [SETTINGS_ERROR]);
		if (valid) {
			onSave({ ...item, lowAt: Number(lowAt.value), boxSize: Number(boxSize.value) });
		}
	};
	saveOnEnter([lowAt, boxSize], save);
	return h('div', { class: 'stock-panel' },
		h('div', { class: 'row' }, h('span', { class: 'muted' }, 'התראה כשנשארו'), lowAt, h('span', { class: 'muted' }, 'יחידות בארגז'), boxSize,
			h('button', { class: 'primary', onclick: save }, 'שמור'),
			h('button', { onclick: onCancel }, 'ביטול')),
		errors);
}

function entryDate(entry) {
	if (entry.kind === 'sold') {
		const [, month, day] = entry.eveningDate.split('-').map(Number);
		return `${day}.${month}`;
	}
	const at = new Date(entry.at);
	return `${at.getDate()}.${at.getMonth() + 1} ${formatTime(entry.at)}`;
}

function historyRow(entry, onDelete) {
	const row = h('div', { class: 'row history-row' },
		h('span', { class: 'muted' }, entryDate(entry)),
		h('span', { class: 'grow' }, `${KIND_LABELS[entry.kind]} ${entry.units}`));
	if (entry.kind === 'sold') {
		return row;
	}
	row.append(h('button', { class: 'small danger', onclick: () => {
		row.after(confirmPanel(`למחוק את ה${KIND_LABELS[entry.kind]} של ${entry.units}?`, 'כן, למחוק', () => onDelete(entry.eventId)));
	} }, 'מחק'));
	return row;
}

export function historyList(entries, onDelete) {
	if (entries.length === 0) {
		return h('p', { class: 'muted stock-panel' }, 'אין היסטוריה');
	}
	return h('div', { class: 'stock-panel' }, entries.map(entry => historyRow(entry, onDelete)));
}
