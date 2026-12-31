/** 酿造手册：一页说清规则 */
export function Help({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal help" role="dialog" aria-modal="true" aria-labelledby="help-title" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2 id="help-title">酿造手册</h2>
          <button className="close" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>
        <section>
          <h3>一缸酱怎么来</h3>
          <ol className="flow">
            <li>🌾 蒸豆制曲 <small>7—10 天</small></li>
            <li>🧂 加盐水下缸</li>
            <li>☀️ 日晒夜露 <small>约 75—180 天</small></li>
            <li>🫙 压榨：头抽 + 生抽</li>
            <li>🔥 余料复晒：老抽 <small>15—30 天</small></li>
          </ol>
        </section>
        <section>
          <h3>天气怎么应对</h3>
          <table className="table compact">
            <tbody>
              <tr><td>☀️ 晴</td><td>开盖翻缸：熟得快、香、风险降</td></tr>
              <tr><td>☁️ 阴</td><td>可翻可盖；梅雨期报阴也常下雨</td></tr>
              <tr><td>🌧️ 雨</td><td>必须盖缸，淋雨风险大涨</td></tr>
              <tr><td>🌀 台风</td><td>提前加固，否则可能缸裂</td></tr>
              <tr><td>🔥 高温</td><td>发酵快 50%，风险也升</td></tr>
            </tbody>
          </table>
        </section>
        <section>
          <h3>风味与星级</h3>
          <p>鲜、香、醇厚、色泽四项决定星级。好曲加鲜加香，坏曲最多 2 星。风险超过 70 随时酸败。</p>
        </section>
        <section>
          <h3>钱从哪来</h3>
          <p>零打现结；杂货铺、酒楼、商超有账期；网店 7 天回款。钱压在缸里，前三个月最紧。</p>
        </section>
        <section>
          <h3>快捷键</h3>
          <p>空格 结束今天 · R 老规矩 · P 暂停 · 1—6 切分区 · ? 打开手册</p>
        </section>
        <p className="disclaimer">所有工艺数值均为游戏化设定，非真实酿造指南。</p>
      </div>
    </div>
  );
}
