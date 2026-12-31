import { CHANNELS, PRODUCTS, PRODUCT_IDS, QUALITY_MULT, TIERS } from '../engine/config';
import { avgStars, canFulfil, orderValue, retailUnitPrice, stockOf } from '../engine/market';
import type { PriceTier, ProductId } from '../engine/types';
import { useGame } from './context';
import { money, starText } from './format';

export function Shop() {
  const { game: s, dispatch } = useGame();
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
                  <td>{total} 斤</td>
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
                  <td>{avg ? `${money(retailUnitPrice(s, p, Math.round(avg)))}/斤` : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="muted">街坊零打每天自动卖、现结。赶集日（逢 5、10）客多；下雨客少。卖 3 星以上涨口碑，1—2 星伤口碑。</p>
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
                      {PRODUCTS[p].name} {q} 斤（有 {stockOf(s, p, o.minStars)}）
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
                    <button className="btn-primary" disabled={!ok || s.afternoonUsed} onClick={() => dispatch({ type: 'deliver', id: o.id })}>
                      {s.afternoonUsed ? '今天下午没空' : ok ? '下午送货' : '货不够'}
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
