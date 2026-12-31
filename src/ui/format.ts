export const money = (n: number) => `¥${Math.round(n).toLocaleString('zh-CN')}`;

export const starText = (n: number) => {
  const k = Math.max(0, Math.min(5, Math.round(n)));
  return '★'.repeat(k) + '☆'.repeat(5 - k);
};

export const pts = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
