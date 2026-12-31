import { useState } from 'react';
import { CELLAR, CHANNELS, ESHOP, GIFT, PRODUCTS, PRODUCT_IDS, QUALITY_MULT, REP_NAMES, SUPERMARKET_FEE, TIERS } from '../engine/config';
import { avgStars, canFulfil, orderValue, repLevel, retailUnitPrice, stockOf } from '../engine/market';
import type { ChannelId } from '../engine/types';
import type { PriceTier, ProductId } from '../engine/types';
import { useGame } from './context';
import { LabelDesigner } from './Label';
import { money, starText } from './format';

export function Shop() {
  const { game: s, dispatch } = useGame();
  const [boxes, setBoxes] = useState(5);
  const [cellarQty, setCellarQty] = useState(100);
  const hasSales = s.staff.some((p) => p.role === 'sales');
  const lv = repLevel(s.reputation);
  const cellarUsed = s.cellar.reduce((a, l) => a + l.qty, 0);
  const channelState = (ch: ChannelId) => {
    if (ch === 'supermarket') {
      if (s.flags.supermarket) return '已进场';
      if (!s.facilities.bottling) return '要先建灌装线';
      return lv >= CHANNELS.supermarket.minRep ? 'enter' : `口碑到「${REP_NAMES[CHANNELS.supermarket.minRep]}」`;
    }
    if (ch === 'grocery' && s.flags.firstGrocery) return '往来中';
    return lv >= CHANNELS[ch].minRep ? '往来中' : `口碑到「${REP_NAMES[CHANNELS[ch].minRep]}」`;
  };
  return (
    <section className="shop">
      <div className="panel wide">
        <h2>库存与零打定价</h2>
        <table className="table">
          <thead>
            <tr>
              <th>产品</th>
              <th>库存</th>
              <th>星级分布</th>
              <th>定价</th>
              <th>零打单价</th>
            </tr>
          </thead>
          <tbody>
            {PRODUCT_IDS.map((p) => {
              const total = stockOf(s, p);
              const avg = avgStars(s, p);
              return (
                <tr key={p}>
                  <td>
                    <b>{PRODUCTS[p].name}</b>
                    <small className="muted"> {PRODUCTS[p].desc}</small>
                  </td>
                  <td>
                    {total} {PRODUCTS[p].unit}
                  </td>
                  <td className="dist">
                    {s.inventory[p].map((q, i) =>
                      q ? (
                        <span key={i} title={`${i + 1} 星 ${q} 斤`}>
                          {i + 1}★{q}
                        </span>
                      ) : null,
                    )}
                    {!total && <span className="muted">—</span>}
                  </td>
                  <td>
                    <div className="seg small">
                      {(Object.keys(TIERS) as PriceTier[]).map((t) => (
                        <button key={t} className={s.pricing[p] === t ? 'on' : ''} onClick={() => dispatch({ type: 'setPrice', product: p, tier: t })} title={`价 ×${TIERS[t].price}，量 ×${TIERS[t].demand}`}>
                          {TIERS[t].name}
                        </button>
                      ))}
                    </div>
                    {s.pricing[p] === 'premium' && avg && avg < 4 ? <small className="neg">品质不到 4 星，高端价卖不动</small> : null}
                  </td>
                  <td>{avg ? `${money(retailUnitPrice(s, p, Math.round(avg)))}/${PRODUCTS[p].unit}` : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="muted">街坊零打每天自动卖、现结。赶集日（逢 5、10）客多；下雨客少。卖 3 星以上涨口碑，1—2 星伤口碑。</p>
      </div>

      <div className="panel">
        <h2>渠道</h2>
        <table className="table compact">
          <tbody>
            <tr>
              <td>街坊零打</td>
              <td>现结</td>
              <td>往来中</td>
            </tr>
            {(Object.keys(CHANNELS) as ChannelId[]).map((ch) => {
              const st = channelState(ch);
              return (
                <tr key={ch}>
                  <td>
                    {CHANNELS[ch].name} <small className="muted">{CHANNELS[ch].who}</small>
                  </td>
                  <td>{CHANNELS[ch].payDays[1]} 天账期</td>
                  <td>
                    {st === 'enter' ? (
                      <button className="btn-primary" onClick={() => dispatch({ type: 'enterSupermarket' })}>
                        交条码费进场 {money(SUPERMARKET_FEE)}
                      </button>
                    ) : (
                      <span className={st === '往来中' || st === '已进场' ? 'good' : 'muted'}>{st}</span>
                    )}
                  </td>
                </tr>
              );
            })}
            <tr>
              <td>
                网店 / 直播 <small className="muted">自营</small>
              </td>
              <td>{ESHOP.payDays} 天回款</td>
              <td>
                {s.flags.eshop ? (
                  <span className="good">营业中</span>
                ) : !s.facilities.bottling ? (
                  <span className="muted">要先建灌装线</span>
                ) : lv < ESHOP.minRep ? (
                  <span className="muted">口碑到「{REP_NAMES[ESHOP.minRep]}」</span>
                ) : (
                  <button className="btn-primary" onClick={() => dispatch({ type: 'openEshop' })}>
                    开网店 {money(ESHOP.setup)}
                  </button>
                )}
              </td>
            </tr>
            {s.facilities.tourism && (
              <tr>
                <td>厂店体验区</td>
                <td>现结</td>
                <td className="good">今天游客 {s.flags.visitorsToday ?? 0} 人</td>
              </tr>
            )}
          </tbody>
        </table>
        {hasSales && <p className="muted">老周在跑渠道：订单来得更勤，送货不占你的下午。</p>}
      </div>

      <LabelDesigner />

      <div className="panel">
        <h2>礼盒与陈酿</h2>
        <h3>头抽礼盒</h3>
        <p className="muted">
          每盒 {GIFT.premiumPerBox} 斤 {GIFT.minStars} 星以上头抽 + 包装 ¥{GIFT.boxCost}。1、2、9、10 月节庆好卖。现有好头抽 {stockOf(s, 'premium', GIFT.minStars)} 斤。
        </p>
        <div className="btns">
          <input className="num" type="number" min={1} value={boxes} onChange={(e) => setBoxes(Math.max(1, Number(e.target.value) || 1))} aria-label="盒数" />
          <button onClick={() => dispatch({ type: 'packGift', boxes })}>包礼盒</button>
        </div>
        <h3>陈酿窖</h3>
        {s.facilities.cellar ? (
          <>
            <p className="muted">
              {CELLAR.minStars} 星以上生抽入窖 {CELLAR.days} 天，出 {CELLAR.yield * 100}%，星级 +1。窖位 {cellarUsed}/{CELLAR.capacity} 斤。
            </p>
            <div className="btns">
              <input className="num" type="number" min={10} step={10} value={cellarQty} onChange={(e) => setCellarQty(Math.max(10, Number(e.target.value) || 10))} aria-label="入窖斤数" />
              <button onClick={() => dispatch({ type: 'cellarIn', qty: cellarQty })}>生抽入窖</button>
            </div>
            <ul className="chips">
              {s.cellar.map((l) => (
                <li key={l.id}>
                  {l.qty} 斤 {l.stars}★ <progress max={CELLAR.days} value={s.day - l.startDay} /> 还有 {CELLAR.days - (s.day - l.startDay)} 天
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="muted">在「扩园」建陈酿窖后开放。</p>
        )}
      </div>

      <div className="panel">
        <h2>订单</h2>
        {s.orders.length === 0 && <p className="muted">暂时没人来要货。口碑到「街坊认」后，林掌柜每周来；到「镇上有名」后，陈老板的酒楼每旬来。</p>}
        <ul className="orders">
          {s.orders.map((o) => {
            const c = CHANNELS[o.channel];
            const ok = canFulfil(s, o);
            const stars: Partial<Record<ProductId, number>> = {};
            for (const p of Object.keys(o.items) as ProductId[]) stars[p] = Math.max(o.minStars, Math.round(avgStars(s, p)) || 3);
            return (
              <li key={o.id} className={o.status}>
                <header>
                  <b>
                    {c.who} · {c.name}
                  </b>
                  {o.note && <em>{o.note}</em>}
                  <span className="muted">{o.status === 'offer' ? `${o.offerExpires - s.day} 天内答复` : `${o.dueDay - s.day} 天内送到`}</span>
                </header>
                <div className="items">
                  {(Object.entries(o.items) as [ProductId, number][]).map(([p, q]) => (
                    <span key={p} className={stockOf(s, p, o.minStars) >= q ? '' : 'neg'}>
                      {PRODUCTS[p].name} {q} {PRODUCTS[p].unit}（有 {stockOf(s, p, o.minStars)}）
                    </span>
                  ))}
                </div>
                <div className="muted">
                  要 {o.minStars} 星以上 · 出厂价 ×{o.priceMult.toFixed(2)} · 约 {money(orderValue(o, stars))} · {o.payDays} 天后结账
                </div>
                <div className="btns">
                  {o.status === 'offer' ? (
                    <>
                      <button className="btn-primary" onClick={() => dispatch({ type: 'acceptOrder', id: o.id })}>
                        接单
                      </button>
                      <button onClick={() => dispatch({ type: 'declineOrder', id: o.id })}>不接</button>
                    </>
                  ) : (
                    <button className="btn-primary" disabled={!ok || (s.afternoonUsed && !hasSales)} onClick={() => dispatch({ type: 'deliver', id: o.id })}>
                      {!ok ? '货不够' : hasSales ? '让老周送货' : s.afternoonUsed ? '今天下午没空' : '下午送货'}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="panel">
        <h2>应收账款</h2>
        {s.receivables.length === 0 ? (
          <p className="muted">没有待收的钱。</p>
        ) : (
          <ul className="plain">
            {s.receivables.map((r) => (
              <li key={r.id}>
                {r.from} {money(r.amount)} · {r.dueDay - s.day} 天后到账
              </li>
            ))}
          </ul>
        )}
        <h3>星级价格</h3>
        <p className="muted">{QUALITY_MULT.map((m, i) => `${i + 1}★ ×${m}`).join('　')}</p>
        <p className="muted">{starText(5)} 的头抽能卖到 {money(PRODUCTS.premium.retail * QUALITY_MULT[4])}/斤。</p>
      </div>
    </section>
  );
}
