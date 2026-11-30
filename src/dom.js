const DAY_NAMES = ['יום ראשון', 'יום שני', 'יום שלישי', 'יום רביעי', 'יום חמישי', 'יום שישי', 'שבת'];
const PROPERTY_KEYS = new Set(['value', 'disabled', 'checked']);

export function h(tag, props = {}, ...children) {
	const el = document.createElement(tag);
	for (const [key, value] of Object.entries(props || {})) {
		if (value === undefined || value === null || value === false) {
			continue;
		}
		if (key.startsWith('on') && typeof value === 'function') {
			el.addEventListener(key.slice(2).toLowerCase(), value);
		} else if (key === 'class') {
			el.className = value;
		} else if (PROPERTY_KEYS.has(key)) {
			el[key] = value;
		} else {
			el.setAttribute(key, value === true ? '' : String(value));
		}
	}
	for (const child of children.flat()) {
		if (child === null || child === undefined || child === false) {
			continue;
		}
		el.append(child instanceof Node ? child : document.createTextNode(String(child)));
	}
	return el;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const ICON_PATHS = {
	plus: 'M5 12h14M12 5v14',
	minus: 'M5 12h14',
	back: 'M19 12H5M11 6l-6 6 6 6',
	check: 'M5 12.5l4.5 4.5L19 7.5',
	trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3',
	cash: 'M3 7h18v10H3zM9.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M6.5 10v4M17.5 10v4',
	paybox: 'M3 8l9-4 9 4v8l-9 4-9-4zM3 8l9 4 9-4M12 12v8',
	bit: 'M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2',
};

export function icon(name, extraClass = '') {
	const svg = document.createElementNS(SVG_NS, 'svg');
	svg.setAttribute('viewBox', '0 0 24 24');
	svg.setAttribute('aria-hidden', 'true');
	svg.setAttribute('class', `icon ${extraClass}`.trim());
	const path = document.createElementNS(SVG_NS, 'path');
	path.setAttribute('d', ICON_PATHS[name]);
	svg.append(path);
	return svg;
}

export function setChildren(el, ...children) {
	el.replaceChildren(...children.flat().filter(child => child !== null && child !== undefined && child !== false));
}

export function formatMoney(amount) {
	return `₪${amount.toLocaleString('en-US')}`;
}

export function formatTime(iso) {
	const d = new Date(iso);
	return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatDate(date) {
	const [y, m, d] = date.split('-').map(Number);
	const day = new Date(y, m - 1, d).getDay();
	return `${DAY_NAMES[day]} ${d}.${m}`;
}

export function formatShortDate(date) {
	const [, m, d] = date.split('-').map(Number);
	return `${d}.${m}`;
}

export function confirmPanel(message, yesLabel, onYes, onNo) {
	const panel = h('div', { class: 'card confirm', role: 'alertdialog' },
		h('p', {}, message),
		h('div', { class: 'row' },
			h('button', { class: 'danger', onclick: () => { panel.remove(); onYes(); } }, yesLabel),
			h('button', { onclick: () => { panel.remove(); if (onNo) { onNo(); } } }, 'ביטול'),
		),
	);
	queueMicrotask(() => reveal(panel));
	return panel;
}

export function reveal(el) {
	if (!el.isConnected) {
		return;
	}
	const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	el.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
}

export function playAnimation(el, className) {
	el.classList.remove(className);
	void el.offsetWidth;
	el.classList.add(className);
}

export const SAVE_FAILED = 'השמירה נכשלה, נסו שוב';

const TOAST_MS = 2500;

export function showToast(message, isError = false) {
	const toast = h('div', { class: isError ? 'toast toast-error' : 'toast', role: 'status' }, message);
	document.body.append(toast);
	setTimeout(() => toast.remove(), TOAST_MS);
}
