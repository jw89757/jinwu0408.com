#!/usr/bin/env python3
"""生成交易文章里交互图的数据：public/data/surfer.json 和 public/data/hi5.json。

    python3 scripts/backtest.py            # 数据到昨天为止
    python3 scripts/backtest.py 2026-12-14 # 指定截止日

只用 Python 标准库。价格来自 Yahoo Finance 的公开日线。
"""
import datetime as dt
import json
import pathlib
import sys
import urllib.request

OUT = pathlib.Path(__file__).resolve().parent.parent / 'public' / 'data'
START = dt.date(2021, 8, 4)  # Surfer 文章里那次回测的起点
END = dt.date.fromisoformat(sys.argv[1]) if len(sys.argv) > 1 else dt.date.today() - dt.timedelta(days=1)


def prices(symbol):
    """{日期: (收盘, 最低, 含股息的复权收盘)}，收盘和最低已按拆股调整。"""
    url = f'https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?period1=1577836800&period2={int(dt.datetime(END.year, END.month, END.day, tzinfo=dt.UTC).timestamp()) + 2 * 86400}&interval=1d'
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    r = json.load(urllib.request.urlopen(req, timeout=30))['chart']['result'][0]
    q, adj = r['indicators']['quote'][0], r['indicators']['adjclose'][0]['adjclose']
    rows = {}
    for t, c, lo, a in zip(r['timestamp'], q['close'], q['low'], adj):
        day = dt.datetime.fromtimestamp(t, dt.UTC).date()
        if None not in (c, lo, a) and day <= END:
            rows[day] = (c, lo, a)
    return rows


def surfer(base, lev):
    """逐行对应 surfer_ma_switch.pine。返回两种口径的策略净值和两条持有对照线。

    next：当天收盘的信号，从下一个交易日的收益开始生效（能实际做到）。
    same：原 Pine 脚本的算法，加减仓当天就按新仓位结算当天收益（用到了当时还不知道的收盘价）。
    """
    b, l = prices(base), prices(lev)
    days = sorted(set(b) & set(l))
    c = [b[d][0] for d in days]
    sma = lambda n: [None if i < n - 1 else sum(c[i - n + 1 : i + 1]) / n for i in range(len(c))]
    s, m, g = sma(20), sma(60), sma(120)
    nxt = same = hold = hold_lev = 1.0
    in_lev = cut1 = cut2 = False
    rows = []
    for i, d in enumerate(days):
        if d < START:
            continue
        x, ded_s, ded_m, ded_l = c[i], c[i - 19], c[i - 59], c[i - 119]
        bullish = all(s[k] > m[k] > g[k] for k in (i, i - 1, i - 2))
        below_m, below_l = x < m[i], x < g[i]
        up = lambda ma: x > ma[i] and c[i - 1] <= ma[i - 1]
        down = lambda ma: x < ma[i] and c[i - 1] >= ma[i - 1]
        before = 1 - 0.25 * cut1 - 0.5 * cut2
        if down(m) and x < ded_s:
            cut1 = True
        elif up(s):
            cut1 = False
        if down(g) and x < ded_m:
            cut2 = True
        elif up(m):
            cut2 = False
        after = 1 - 0.25 * cut1 - 0.5 * cut2
        if rows:
            rb = x / c[i - 1] - 1
            rl = l[d][0] / l[days[i - 1]][0] - 1
            r = rl if in_lev else rb
            nxt *= 1 + r * before
            same *= 1 + r * after
            hold *= 1 + rb
            hold_lev *= 1 + rl
        if not in_lev and bullish and ((below_m and x > ded_s) or (below_l and x > ded_m)):
            in_lev = True
        elif in_lev and (x > s[i] or (below_m and x <= ded_m) or (below_l and x <= ded_l)):
            in_lev = False
        rows.append((d, nxt, hold, hold_lev, same, int(in_lev)))
    col = lambda k: [round(r[k], 4) for r in rows]
    return {'dates': [r[0].isoformat() for r in rows], 'next': col(1), 'hold': col(2), 'lev': col(3), 'same': col(4), 'inLev': [r[5] for r in rows]}


def hi5():
    """每次触发投入 1 份钱，平分给五只 ETF；对照组每月第一个交易日投 1 份，买同样五只。"""
    etfs = ['IWY', 'SPMO', 'RSP', 'PFF', 'VNQ']
    p = {e: prices(e) for e in etfs}
    rsp = p['RSP']
    days = sorted(set.intersection(*(set(v) for v in p.values())))
    first = next(i for i, d in enumerate(days) if d >= dt.date(START.year, START.month + 1, 1))  # 从完整的月份开始
    units, b_units = dict.fromkeys(etfs, 0.0), dict.fromkeys(etfs, 0.0)
    put = b_put = 0
    rows, buys, anchor, bought1, bought3 = [], [], None, False, False
    for i in range(first, len(days)):
        d, prev = days[i], days[i - 1]
        if d.month != prev.month:
            anchor, bought1, bought3 = rsp[prev][0], False, False
            b_put += 1
            for e in etfs:
                b_units[e] += 0.2 / p[e][d][2]
        friday3 = next(x for k in range(15, 22) if (x := d.replace(day=k)).weekday() == 4)
        # 第三个周五休市时，提前到前一个交易日
        following = days[i + 1] if i + 1 < len(days) else None
        fallback = d == friday3 or (d < friday3 and following is not None and following > friday3)
        hits = []
        if not bought1 and rsp[d][1] <= rsp[prev][0] * 0.99:
            hits.append(1)
        elif not bought1 and fallback:
            hits.append(2)
        bought1 = bought1 or bool(hits)
        if bought1 and not bought3 and rsp[d][1] <= anchor * 0.95:
            hits.append(3)
            bought3 = True
        for h in hits:
            put += 1
            buys.append([len(rows), h])
            for e in etfs:
                units[e] += 0.2 / p[e][d][2]
        value = lambda u: sum(u[e] * p[e][d][2] for e in etfs)
        rows.append((d, value(units) / put if put else None, value(b_units) / b_put, put, b_put))
    r4 = lambda v: None if v is None else round(v, 4)
    return {'dates': [r[0].isoformat() for r in rows], 'hi5': [r4(r[1]) for r in rows], 'monthly': [r4(r[2]) for r in rows], 'put': [r[3] for r in rows], 'monthlyPut': [r[4] for r in rows], 'buys': buys}


OUT.mkdir(parents=True, exist_ok=True)
data = {'QQQ': {**surfer('QQQ', 'TQQQ'), 'levName': 'TQQQ'}, 'SPY': {**surfer('SPY', 'SPXL'), 'levName': 'SPXL'}}
(OUT / 'surfer.json').write_text(json.dumps(data, separators=(',', ':')))
h = hi5()
(OUT / 'hi5.json').write_text(json.dumps(h, separators=(',', ':')))
for k, v in data.items():
    print(k, v['dates'][-1], {n: v[n][-1] for n in ('next', 'same', 'hold', 'lev')})
print('Hi5', h['dates'][0], h['dates'][-1], h['hi5'][-1], h['monthly'][-1], h['put'][-1], h['monthlyPut'][-1], {n: sum(b[1] == n for b in h['buys']) for n in (1, 2, 3)})
