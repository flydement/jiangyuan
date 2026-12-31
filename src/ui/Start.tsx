export function Start({ canContinue, onNew, onContinue }: { canContinue: boolean; onNew: () => void; onContinue: () => void }) {
  return (
    <main className="start">
      <div className="start-card">
        <p className="start-kicker">恒丰酱园 · 光绪二十三年创号</p>
        <h1>
          酱园
          <span>晒足一百八十天</span>
        </h1>
        <p className="start-lede">守住一座老酱园，看天翻缸、雨来盖缸，等一缸好酱油慢慢长出来。</p>
        <div className="start-btns">
          {canContinue && (
            <button className="btn-primary" onClick={onContinue}>
              继续经营
            </button>
          )}
          <button className={canContinue ? '' : 'btn-primary'} onClick={onNew}>
            {canContinue ? '重新开张（覆盖存档）' : '开张'}
          </button>
        </div>
        <p className="disclaimer">本作所有酿造工艺与数值均为游戏化设定，非真实酿造指南。</p>
      </div>
    </main>
  );
}
