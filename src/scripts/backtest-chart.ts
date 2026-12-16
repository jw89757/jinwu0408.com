// 交易文章里的交互回测图。Markdown 里放 <div class="bt" data-chart="surfer"></div>（或 hi5），这里负责画。
// 悬停/触摸看数值，下面的小图拖动选时间段，图例可以点开关。数据由 scripts/backtest.py 生成。

type Series = { key: string; name: string; values: (number | null)[]; color: string; dash?: boolean };
type View = {
	dates: string[];
	series: Series[];
	/** true：选中哪段就从哪段的起点算 0%；false：直接画原值 */
	rebase: boolean;
	range: [number, number];
	marks?: { i: number; label: string }[];
	bands?: number[];
	head: string[];
	row: (s: Series, a: number, b: number) => string[];
	note: (i: number) => string;
	fmt: (v: number) => string;
};

const NS = 'http://www.w3.org/2000/svg';
const H = 320;
const BH = 46;
const M = { l: 52, r: 12, t: 14, b: 26 };
let uid = 0;

function svg(tag: string, attrs: Record<string, string | number>, parent?: Element) {
	const e = document.createElementNS(NS, tag);
	for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
	parent?.append(e);
	return e;
}
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '', parent?: Element) {
	const e = document.createElement(tag);
	if (cls) e.className = cls;
	if (text) e.textContent = text;
	parent?.append(e);
	return e;
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const pct = (v: number, d = 1) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(d)}%`;

function drawdown(v: (number | null)[], a: number, b: number) {
	let peak = 0;
	let worst = 0;
	for (let i = a; i <= b; i++) {
		const x = v[i];
		if (x == null) continue;
		peak = Math.max(peak, x);
		worst = Math.min(worst, x / peak - 1);
	}
	return worst;
}
function ticks(lo: number, hi: number) {
	const raw = (hi - lo) / 7;
	const p = 10 ** Math.floor(Math.log10(raw));
	const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw)!;
	const out = [];
	for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.abs(v) < 1e-9 ? 0 : v);
	return out;
}

function mount(root: HTMLElement, view: View, tabs?: HTMLElement) {
	root.replaceChildren();
	if (tabs) root.append(tabs);
	const hidden = new Set<string>();
	let [a, b] = view.range;
	const n = view.dates.length;
	const id = `bt-clip-${uid++}`;

	const legend = el('div', 'bt-legend', '', root);
	const plot = el('div', 'bt-plot', '', root);
	const main = svg('svg', { height: H, class: 'bt-main', tabindex: 0, role: 'img' }, plot) as SVGSVGElement;
	const tip = el('div', 'bt-tip', '', plot);
	tip.hidden = true;
	const brush = svg('svg', { height: BH, class: 'bt-brush' }, root) as SVGSVGElement;
	const period = el('p', 'bt-period', '', root);
	const wrap = el('div', 'bt-table', '', root);

	for (const s of view.series) {
		const btn = el('button', '', '', legend);
		btn.type = 'button';
		btn.setAttribute('aria-pressed', 'true');
		const sw = svg('svg', { width: 22, height: 8, 'aria-hidden': 'true' }, btn);
		svg('line', { x1: 1, x2: 21, y1: 4, y2: 4, stroke: s.color, 'stroke-width': 2.5, ...(s.dash ? { 'stroke-dasharray': '5 3' } : {}) }, sw);
		el('span', '', s.name, btn);
		btn.onclick = () => {
			if (hidden.has(s.key)) hidden.delete(s.key);
			else if (hidden.size < view.series.length - 1) hidden.add(s.key);
			btn.setAttribute('aria-pressed', String(!hidden.has(s.key)));
			draw();
		};
	}

	let W = 0;
	let hover: ((i: number | null) => void) | null = null;
	let at: number | null = null;
	const val = (s: Series, i: number) => {
		const v = s.values[i];
		if (v == null) return null;
		return view.rebase ? v / s.values[a]! - 1 : v;
	};
	const path = (s: Series, from: number, to: number, x: (i: number) => number, y: (v: number) => number, get = val) => {
		let d = '';
		for (let i = from; i <= to; i++) {
			const v = get(s, i);
			if (v != null) d += `${d ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
		}
		return d;
	};

	function draw() {
		W = plot.clientWidth;
		if (!W) return;
		const shown = view.series.filter((s) => !hidden.has(s.key));
		main.setAttribute('width', String(W));
		main.setAttribute('aria-label', `${shown.map((s) => s.name).join('、')}，${view.dates[a]} 到 ${view.dates[b]}。数值见下方表格，左右方向键可以逐日查看。`);
		main.replaceChildren();
		let lo = view.rebase ? 0 : 1;
		let hi = lo;
		for (const s of shown)
			for (let i = a; i <= b; i++) {
				const v = val(s, i);
				if (v != null) {
					lo = Math.min(lo, v);
					hi = Math.max(hi, v);
				}
			}
		const pad = (hi - lo || 0.1) * 0.06;
		lo -= pad;
		hi += pad;
		const x = (i: number) => M.l + ((i - a) / (b - a)) * (W - M.l - M.r);
		const y = (v: number) => M.t + ((hi - v) / (hi - lo)) * (H - M.t - M.b);
		const clip = svg('clipPath', { id }, svg('defs', {}, main));
		svg('rect', { x: M.l, y: 0, width: W - M.l - M.r, height: H }, clip);

		// 持有杠杆 ETF 的时间段：淡色底
		if (view.bands) {
			for (let i = a; i < b; i++) {
				if (!view.bands[i]) continue;
				let j = i;
				while (j < b && view.bands[j]) j++;
				svg('rect', { x: x(i), y: M.t, width: Math.max(2, x(j) - x(i)), height: H - M.t - M.b, class: 'bt-band' }, main);
				i = j;
			}
		}
		const zero = view.rebase ? 0 : 1;
		for (const v of ticks(lo, hi)) {
			svg('line', { x1: M.l, x2: W - M.r, y1: y(v), y2: y(v), class: Math.abs(v - zero) < 1e-9 ? 'bt-zero' : 'bt-grid' }, main);
			svg('text', { x: M.l - 8, y: y(v) + 4, 'text-anchor': 'end' }, main).textContent = view.fmt(v);
		}
		// 时间轴：长区间标年，短区间标月
		const months = (b - a) / 21;
		const every = months > 30 ? 12 : months > 14 ? 3 : months > 6 ? 2 : 1;
		let lastX = -99;
		for (let i = a + 1; i <= b; i++) {
			const m = Number(view.dates[i].slice(5, 7));
			if (view.dates[i].slice(0, 7) === view.dates[i - 1].slice(0, 7) || (m - 1) % every) continue;
			const px = x(i);
			if (px - lastX < 48 || px > W - M.r - 16) continue;
			lastX = px;
			svg('text', { x: px, y: H - 6, 'text-anchor': 'middle' }, main).textContent = every === 12 ? view.dates[i].slice(0, 4) : view.dates[i].slice(0, 7);
		}
		const g = svg('g', { 'clip-path': `url(#${id})` }, main);
		for (const s of [...shown].reverse())
			svg('path', { d: path(s, a, b, x, y), fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round', ...(s.dash ? { 'stroke-dasharray': '5 4' } : {}) }, g);
		if (!hidden.has(view.series[0].key))
			for (const m of view.marks ?? []) {
				const v = m.i >= a && m.i <= b ? val(view.series[0], m.i) : null;
				if (v != null) svg('circle', { cx: x(m.i), cy: y(v), r: 4, fill: view.series[0].color, class: 'bt-mark' }, g);
			}

		const cross = svg('g', { visibility: 'hidden' }, main);
		const line = svg('line', { y1: M.t, y2: H - M.b, class: 'bt-cross' }, cross);
		const dots = shown.map((s) => svg('circle', { r: 4.5, fill: s.color, class: 'bt-mark' }, cross));
		hover = (i) => {
			at = i;
			cross.setAttribute('visibility', i == null ? 'hidden' : 'visible');
			tip.hidden = i == null;
			if (i == null) return;
			line.setAttribute('x1', String(x(i)));
			line.setAttribute('x2', String(x(i)));
			tip.replaceChildren();
			el('strong', '', view.dates[i], tip);
			shown.forEach((s, k) => {
				const v = val(s, i);
				dots[k].setAttribute('visibility', v == null ? 'hidden' : 'inherit');
				if (v == null) return;
				dots[k].setAttribute('cx', String(x(i)));
				dots[k].setAttribute('cy', String(y(v)));
				const r = el('div', '', '', tip);
				const key = el('i', '', '', r);
				key.style.background = s.color;
				el('span', '', s.name, r);
				el('b', '', view.fmt(v), r);
			});
			const extra = view.note(i);
			if (extra) el('div', 'bt-extra', extra, tip);
			const left = x(i) + 14 + tip.offsetWidth > W ? x(i) - 14 - tip.offsetWidth : x(i) + 14;
			tip.style.left = `${clamp(left, 0, Math.max(0, W - tip.offsetWidth))}px`;
		};
		const pick = (e: PointerEvent) => {
			const px = e.clientX - main.getBoundingClientRect().left;
			hover!(clamp(Math.round(a + ((px - M.l) / (W - M.l - M.r)) * (b - a)), a, b));
		};
		main.onpointermove = pick;
		main.onpointerdown = pick;
		main.onpointerleave = () => hover!(null);
		drawBrush(shown);
		table(shown);
	}
	main.onkeydown = (e) => {
		if (e.key === 'Escape') return hover?.(null);
		const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
		if (!step) return;
		e.preventDefault();
		hover?.(clamp((at ?? b) + step * (e.shiftKey ? 21 : 1), a, b));
	};
	main.onblur = () => hover?.(null);

	const MIN = 20; // 最短约一个月
	const bx = (i: number) => M.l + (i / (n - 1)) * (W - M.l - M.r);
	function drawBrush(shown: Series[]) {
		const focused = (document.activeElement as Element | null)?.getAttribute('data-h');
		const inside = brush.contains(document.activeElement);
		brush.setAttribute('width', String(W));
		brush.replaceChildren();
		const all = shown.flatMap((s) => s.values.filter((v): v is number => v != null));
		const lo = Math.min(...all);
		const hi = Math.max(...all);
		const y = (v: number) => 4 + ((hi - v) / (hi - lo || 1)) * (BH - 8);
		svg('rect', { x: M.l, y: 0, width: W - M.l - M.r, height: BH, rx: 6, class: 'bt-track' }, brush);
		for (const s of shown) svg('path', { d: path(s, 0, n - 1, bx, y, (q, i) => q.values[i]), fill: 'none', stroke: s.color, 'stroke-width': 1, opacity: 0.6 }, brush);
		svg('rect', { x: bx(a), y: 0, width: bx(b) - bx(a), height: BH, rx: 6, class: 'bt-window', 'data-h': 'w' }, brush);
		(['a', 'b'] as const).forEach((h) => {
			const i = h === 'a' ? a : b;
			const g = svg('g', { 'data-h': h, class: 'bt-handle', tabindex: 0, role: 'slider', 'aria-label': h === 'a' ? '开始日期' : '结束日期', 'aria-valuemin': 0, 'aria-valuemax': n - 1, 'aria-valuenow': i, 'aria-valuetext': view.dates[i] }, brush);
			svg('rect', { x: bx(i) - 14, y: 0, width: 28, height: BH, fill: 'transparent' }, g);
			svg('rect', { x: bx(i) - 4, y: BH / 2 - 11, width: 8, height: 22, rx: 4, class: 'bt-grip' }, g);
		});
		if (inside && focused) (brush.querySelector(`[data-h="${focused}"]`) as SVGElement | null)?.focus();
	}
	function set(na: number, nb: number) {
		a = na;
		b = nb;
		at = null;
		tip.hidden = true;
		draw();
	}
	let drag: { h: string; x: number; a: number; b: number } | null = null;
	brush.onpointerdown = (e) => {
		const h = (e.target as Element).closest('[data-h]')?.getAttribute('data-h');
		if (!h) return;
		drag = { h, x: e.clientX, a, b };
		brush.setPointerCapture(e.pointerId);
		e.preventDefault();
	};
	brush.onpointermove = (e) => {
		if (!drag) return;
		const d = Math.round(((e.clientX - drag.x) / (W - M.l - M.r)) * (n - 1));
		if (drag.h === 'a') set(clamp(drag.a + d, 0, b - MIN), b);
		else if (drag.h === 'b') set(a, clamp(drag.b + d, a + MIN, n - 1));
		else {
			const s = clamp(d, -drag.a, n - 1 - drag.b);
			set(drag.a + s, drag.b + s);
		}
	};
	brush.onpointerup = brush.onpointercancel = () => (drag = null);
	brush.onkeydown = (e) => {
		const h = (e.target as Element).getAttribute('data-h');
		const d = { ArrowLeft: -5, ArrowRight: 5, PageDown: -63, PageUp: 63 }[e.key];
		if (!d || !h) return;
		e.preventDefault();
		if (h === 'a') set(clamp(a + d, 0, b - MIN), b);
		else set(a, clamp(b + d, a + MIN, n - 1));
	};

	function table(shown: Series[]) {
		period.textContent = `${view.dates[a]} → ${view.dates[b]}`;
		const t = el('table');
		const hr = el('tr', '', '', el('thead', '', '', t));
		for (const h of view.head) el('th', '', h, hr);
		const body = el('tbody', '', '', t);
		for (const s of shown) {
			const r = el('tr', '', '', body);
			el('td', '', s.name, r);
			for (const c of view.row(s, a, b)) el('td', '', c, r);
		}
		wrap.replaceChildren(t);
	}
	new ResizeObserver(() => plot.clientWidth !== W && draw()).observe(plot);
	draw();
}

async function load(name: string) {
	const r = await fetch(`/data/${name}.json`);
	if (!r.ok) throw new Error(`${name}.json ${r.status}`);
	return r.json();
}

async function surfer(root: HTMLElement) {
	const data = await load('surfer');
	const tabs = el('div', 'bt-tabs');
	const show = (sym: string) => {
		const d = data[sym];
		// 默认选中原来那次回测的五年窗口，后面的新数据可以拖出来看
		const end = d.dates.findLastIndex((x: string) => x <= '2026-08-04');
		for (const t of tabs.children) t.setAttribute('aria-pressed', String((t as HTMLElement).dataset.sym === sym));
		mount(
			root,
			{
				dates: d.dates,
				rebase: true,
				range: [0, end],
				bands: d.inLev,
				series: [
					{ key: 'next', name: '策略（次日生效）', values: d.next, color: 'var(--c1)' },
					{ key: 'same', name: '策略（原脚本）', values: d.same, color: 'var(--c1)', dash: true },
					{ key: 'hold', name: `一直拿 ${sym}`, values: d.hold, color: 'var(--c2)' },
					{ key: 'lev', name: `一直拿 ${d.levName}`, values: d.lev, color: 'var(--c3)' },
				],
				head: ['', '总收益', '最大回撤'],
				row: (s, a, b) => [pct(s.values[b]! / s.values[a]! - 1), pct(drawdown(s.values, a, b))],
				note: (i) => `收盘后持有：${d.inLev[i] ? d.levName : sym}`,
				fmt: (v) => pct(v, 0),
			},
			tabs,
		);
	};
	for (const sym of Object.keys(data)) {
		const t = el('button', '', `${sym} / ${data[sym].levName}`, tabs);
		t.type = 'button';
		t.dataset.sym = sym;
		t.onclick = () => show(sym);
	}
	show(Object.keys(data)[0]);
}

async function hi5(root: HTMLElement) {
	const d = await load('hi5');
	const why: Record<number, string> = { 1: '日跌 1%', 2: '第三个周五保底', 3: '月跌 5%' };
	const onDay = new Map<number, string>();
	for (const [i, k] of d.buys) onDay.set(i, onDay.has(i) ? `${onDay.get(i)} + ${why[k]}` : why[k]);
	mount(root, {
		dates: d.dates,
		rebase: false,
		range: [0, d.dates.length - 1],
		marks: d.buys.filter((x: number[]) => x[1] === 3).map(([i]: number[]) => ({ i, label: why[3] })),
		series: [
			{ key: 'hi5', name: 'Hi5 规则', values: d.hi5, color: 'var(--c1)' },
			{ key: 'monthly', name: '每月第一个交易日买', values: d.monthly, color: 'var(--c2)' },
		],
		head: ['', '每投入 $1 的市值', '累计投入份数'],
		row: (s, _a, b) => [s.values[b] == null ? '—' : `$${s.values[b]!.toFixed(3)}`, String((s.key === 'hi5' ? d.put : d.monthlyPut)[b])],
		note: (i) => (onDay.has(i) ? `Hi5 买入：${onDay.get(i)}` : ''),
		fmt: (v) => `$${v.toFixed(2)}`,
	});
}

const KINDS: Record<string, (root: HTMLElement) => Promise<void>> = { surfer, hi5 };
for (const root of document.querySelectorAll<HTMLElement>('[data-chart]')) {
	KINDS[root.dataset.chart!]?.(root).catch((e) => {
		console.warn('chart failed', e);
		root.textContent = '图表加载失败，请刷新重试。';
	});
}
