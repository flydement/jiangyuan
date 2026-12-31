import { dateOf, seasonOf } from './calendar';
import { BEANS, COSTS, LOAN, PRODUCT_IDS, REP_NAMES, YIELD } from './config';
import { avgStars, makeOrder, repLevel, stockOf } from './market';
import { Rng, clamp } from './rng';
import { apprentice, earn, master, masterPresent, pay } from './state';
import type { GameState, PendingEvent } from './types';
import { isActive } from './vat';

export interface Choice {
  label: string;
  desc?: string;
  disabled?: string;
  apply: (s: GameState, rng: Rng) => string;
}

export interface EventDef {
  id: string;
  title: string;
  who?: string;
  text: (s: GameState, e: PendingEvent) => string;
  choices: (s: GameState, e: PendingEvent) => Choice[];
}

const addRep = (s: GameState, n: number) => {
  s.reputation = Math.max(0, s.reputation + n);
};
const addMod = (s: GameState, id: string, label: string, days: number, value?: number) => {
  s.modifiers = s.modifiers.filter((m) => m.id !== id);
  s.modifiers.push({ id, label, until: s.day + days, value });
};
const overallStars = (s: GameState) => {
  const xs = PRODUCT_IDS.map((p) => avgStars(s, p)).filter(Boolean);
  const sold = s.stats.soldQty ? s.stats.soldStarSum / s.stats.soldQty : 0;
  if (!xs.length) return sold;
  const stock = xs.reduce((a, b) => a + b, 0) / xs.length;
  return sold ? (stock + sold) / 2 : stock;
};

export const EVENTS: Record<string, EventDef> = {
  storm_warn: {
    id: 'storm_warn',
    title: '台风预警',
    who: '镇广播',
    text: (s) =>
      `后天有${seasonOf(s.day + 2) === 'winter' ? '寒潮大风' : '台风暴雨'}。没加固的缸可能被吹裂，整缸酱就没了。明天和后天早上记得“加固”（1 工分/口），遮雨棚下的缸不怕。`,
    choices: () => [
      {
        label: '明天雇 3 个临时工来帮忙',
        desc: `¥${COSTS.tempWorker * 3}，多 12 工分`,
        apply: (s) => {
          s.flags.tempsTomorrow = 3;
          return '临时工明早到。';
        },
      },
      { label: '知道了，自己排', apply: () => '顾伯：“盖子压上石头，比什么都强。”' },
    ],
  },

  long_rain: {
    id: 'long_rain',
    title: '连阴雨',
    who: '顾伯',
    text: () => '“入梅了，接下来怕是好几天见不着太阳。缸一直捂着，酱要闷；不捂，雨水进缸就酸。”',
    choices: (s) => [
      {
        label: '雇临时工天天巡缸',
        desc: '¥600，所有在晒的缸风险 -10',
        disabled: s.cash < 600 ? '钱不够' : undefined,
        apply: (st) => {
          pay(st, 600);
          st.vats.filter(isActive).forEach((v) => v.batch && (v.batch.risk = clamp(v.batch.risk - 10, 0, 100)));
          return '临时工在缸间来回巡，掀盖透气、雨来就盖。';
        },
      },
      {
        label: '趁雨天腌一批酱菜',
        desc: `用 ${YIELD.pickleDregs} 斤酱渣，不耗工分`,
        disabled: s.dregs < YIELD.pickleDregs ? '酱渣不够' : s.pickles.length >= YIELD.pickleCapacity ? '酱菜坛满了' : undefined,
        apply: (st) => {
          st.dregs -= YIELD.pickleDregs;
          st.pickles.push({ id: st.nextId++, startDay: st.day, days: YIELD.pickleDays });
          return '秀兰把酱渣和时蔬一层层码进坛子。';
        },
      },
      { label: '照常盯着', apply: () => '只能看天吃饭了。' },
    ],
  },

  koji_mold: {
    id: 'koji_mold',
    title: '曲房生霉',
    who: '顾伯',
    text: (s, e) => {
      const k = s.koji.batches.find((b) => b.id === e.data?.batch);
      const early = k && s.day - k.inspectedDay <= 2;
      return early
        ? '顾伯掀开曲帘，皱了眉：“起青霉了，发现得早，挑干净还能救一半。”'
        : '曲面已经长出一片黑绿霉斑。发现得太晚了。';
    },
    choices: (s, e) => {
      const k = s.koji.batches.find((b) => b.id === e.data?.batch);
      const early = !!k && s.day - k.inspectedDay <= 2;
      return [
        {
          label: '让顾伯挑曲补救',
          desc: early ? '曲质 +20' : '曲质 +8',
          disabled: !masterPresent(s) ? '顾伯不在' : undefined,
          apply: (st) => {
            const kb = st.koji.batches.find((b) => b.id === e.data?.batch);
            if (kb) kb.health = clamp(kb.health + (early ? 20 : 8), 0, 100);
            if (kb) kb.lastSeenHealth = kb.health;
            return '顾伯一块块把霉曲挑出来，嘴里念叨着湿度。';
          },
        },
        {
          label: '整批倒掉重做',
          desc: '损失这批豆料',
          apply: (st) => {
            st.koji.batches = st.koji.batches.filter((b) => b.id !== e.data?.batch);
            st.stats.failStreak += 1;
            return '整批曲倒进了肥料堆。';
          },
        },
        { label: '将就着用', apply: () => '坏曲下缸，这缸酱的上限就定了。' },
      ];
    },
  },

  master_sick: {
    id: 'master_sick',
    title: '顾伯病倒',
    who: '秀兰',
    text: () => '“顾伯今早咳得厉害，还非要来看曲。”换季了，老人家身子扛不住。',
    choices: (s) => {
      const ap = apprentice(s);
      return [
        {
          label: '请医生，让他歇 5 天',
          desc: '¥800，口碑 +5',
          disabled: s.cash < 800 ? '钱不够' : undefined,
          apply: (st) => {
            pay(st, 800);
            const m = master(st);
            if (m) m.awayDays = 5;
            addRep(st, 5);
            return '街坊听说东家给老师傅请了医生，都说这家仁义。';
          },
        },
        {
          label: `让徒弟${ap ? ap.name : ''}顶班 3 天`,
          desc: '需拜师进度 ≥30；徒弟进步 +5',
          disabled: !ap || ap.apprentice < 30 ? '还没有能顶班的徒弟' : undefined,
          apply: (st) => {
            const m = master(st);
            if (m) m.awayDays = 3;
            const a = apprentice(st);
            if (a) a.apprentice += 5;
            return '徒弟硬着头皮顶上，顾伯在床上一遍遍交代。';
          },
        },
        {
          label: '硬撑着干',
          desc: '四成可能病重，歇半个月',
          apply: (st, rng) => {
            if (rng.chance(0.4)) {
              const m = master(st);
              if (m) m.awayDays = 15;
              return '第二天顾伯就起不来了，要歇半个月。';
            }
            return '顾伯喝了碗姜汤，又去曲房了。';
          },
        },
      ];
    },
  },

  old_customer: {
    id: 'old_customer',
    title: '老客带瓶打酱油',
    who: '王阿婆',
    text: () => '王阿婆拎着个旧玻璃瓶进门：“我打了四十年恒丰的酱油，你爷爷那时候……便宜点呗？”',
    choices: (s) => [
      { label: '让利两成', desc: '少收 ¥60，口碑 +15', apply: (st) => { pay(st, 60, true); addRep(st, 15); return '阿婆逢人就说恒丰还是老样子。'; } },
      {
        label: '陪她聊聊旧事',
        desc: '占用今天下午，口碑 +10，攒一段老字号故事',
        disabled: s.afternoonUsed ? '今天下午已经安排了' : undefined,
        apply: (st) => {
          st.afternoonUsed = true;
          addRep(st, 10);
          st.flags.stories = (st.flags.stories ?? 0) + 1;
          return '阿婆讲起五十年前晒场上的事，你记进了老账本。';
        },
      },
      { label: '照常招呼', desc: '口碑 +2', apply: (st) => { addRep(st, 2); return '打满一瓶，阿婆满意地走了。'; } },
    ],
  },

  restaurant_bulk: {
    id: 'restaurant_bulk',
    title: '酒楼大单压价',
    who: '陈老板',
    text: () => '陈老板叼着烟：“下个月我们包了三场寿宴，量大，价钱你得让一让，账期 45 天。”',
    choices: () => [
      {
        label: '接，降价 15%',
        apply: (st, rng) => {
          const o = makeOrder(st, 'restaurant', rng, { priceMult: 1.1 * 0.85, payDays: 45, scale: 1.8, note: '寿宴大单' });
          o.status = 'accepted';
          o.dueDay = st.day + 12;
          st.orders.push(o);
          return '大单接下了，12 天内送到。';
        },
      },
      {
        label: '谈一谈，只让 5%',
        desc: '一半可能谈成',
        apply: (st, rng) => {
          if (rng.chance(0.5)) {
            const o = makeOrder(st, 'restaurant', rng, { priceMult: 1.1 * 0.95, payDays: 45, scale: 1.8, note: '寿宴大单' });
            o.status = 'accepted';
            o.dueDay = st.day + 12;
            st.orders.push(o);
            return '陈老板笑骂一句，答应了。';
          }
          addRep(st, -5);
          return '陈老板摆摆手走了：“那我找老赵去。”';
        },
      },
      { label: '不接', apply: () => '小本生意，不压这个款。' },
    ],
  },

  blogger: {
    id: 'blogger',
    title: '美食博主探访',
    who: '小鹿吃遍江南',
    text: () => '一位美食博主想来拍曲房和晒场，“粉丝就爱看这种老手艺”。要送样、要人陪。',
    choices: (s) => [
      {
        label: '好好接待',
        desc: '¥500 样品；品质好口碑大涨，品质差会被吐槽',
        disabled: s.cash < 500 ? '钱不够' : undefined,
        apply: (st) => {
          pay(st, 500);
          st.afternoonUsed = true;
          if (overallStars(st) >= 3) {
            addRep(st, 80);
            addMod(st, 'promo', '博主带来的客流', 20);
            return '视频火了，好多人专程来打酱油。';
          }
          addRep(st, -30);
          return '视频里一句“味道一般”，评论区炸了。';
        },
      },
      { label: '婉拒', apply: () => '顾伯：“酱好不好，街坊知道就行。”' },
    ],
  },

  dumping: {
    id: 'dumping',
    title: '同行低价倾销',
    who: '林掌柜',
    text: () => '“隔壁县老赵的酱油铺到镇上了，便宜三成，包装也学你家的。”',
    choices: (s) => {
      const stars = overallStars(s);
      return [
        {
          label: '跟价，全线改实惠价',
          desc: '口碑 -10',
          apply: (st) => {
            for (const p of PRODUCT_IDS) st.pricing[p] = 'cheap';
            addRep(st, -10);
            return '价格是守住了，老客嘀咕“恒丰也打价格战了”。';
          },
        },
        {
          label: '强调手工年份',
          desc: stars >= 3.8 ? '你的酱撑得住' : '品质不够硬，可能掉销量',
          apply: (st) => {
            if (overallStars(st) >= 3.8) {
              addRep(st, 20);
              return '“一百八十天晒出来的”，这句话比降价管用。';
            }
            addMod(st, 'dumping', '同行低价冲击：非实惠价销量 -30%', 30);
            return '客人尝不出差别，不少人去买便宜的了。';
          },
        },
        {
          label: '办零打活动',
          desc: '¥1,000，30 天客流 +15%',
          disabled: s.cash < 1000 ? '钱不够' : undefined,
          apply: (st) => {
            pay(st, 1000);
            addMod(st, 'promo', '零打活动', 30);
            addRep(st, 5);
            return '门口挂起“自带瓶打酱油送酱菜”的牌子。';
          },
        },
      ];
    },
  },

  bean_price: {
    id: 'bean_price',
    title: '黄豆涨价',
    who: '粮站',
    text: () => '粮站通知：今年豆子减产，接下来两个月黄豆要涨两成。',
    choices: (s) => [
      {
        label: '按原价囤 5 批本地豆',
        desc: `¥${BEANS.local.cost * 5}，之后 5 批制曲不再付豆钱`,
        disabled: s.cash < BEANS.local.cost * 5 ? '钱不够' : undefined,
        apply: (st) => {
          pay(st, BEANS.local.cost * 5);
          st.flags.beanStock = (st.flags.beanStock ?? 0) + 5;
          addMod(st, 'beanUp', '黄豆涨价 +20%', 60);
          return '五百斤豆子堆进了仓房。';
        },
      },
      {
        label: '接受涨价',
        apply: (st) => {
          addMod(st, 'beanUp', '黄豆涨价 +20%', 60);
          return '成本上来了，只能把酱做好些。';
        },
      },
    ],
  },

  old_vat: {
    id: 'old_vat',
    title: '老缸出土',
    who: '阿坤',
    text: (_s, e) => `修第 ${e.data?.vat} 口缸时翻地，阿坤挖出一口带铭文的老缸：“恒丰，光绪二十三年”。`,
    choices: (s, e) => [
      {
        label: '修好，当镇园缸',
        desc: '¥300；这口缸以后的酱品质更好，口碑 +50',
        disabled: s.cash < 300 ? '钱不够' : undefined,
        apply: (st) => {
          pay(st, 300);
          const v = st.vats.find((x) => x.id === e.data?.vat);
          if (v) {
            v.legendary = true;
            v.name = '镇园缸';
          }
          addRep(st, 50);
          st.flags.stories = (st.flags.stories ?? 0) + 1;
          return '镇园缸摆在晒场正中，顾伯摸了又摸。';
        },
      },
      { label: '卖给收藏家', desc: '+¥3,000', apply: (st) => { earn(st, 3000); return '收藏家开车来拉走了老缸。'; } },
    ],
  },

  guild_help: {
    id: 'guild_help',
    title: '镇食协来人',
    who: '食协老技师',
    text: () => '“听说你们连着坏了几批？我来帮你看看曲房。”老技师帮你把下一批曲的火候盯紧。',
    choices: () => [
      {
        label: '多谢指点',
        desc: '下一批曲起始曲质 +20',
        apply: (st) => {
          st.flags.guildHelp = 1;
          st.stats.failStreak = 0;
          return '老技师留下一张手写的温湿度表。';
        },
      },
    ],
  },

  machine_talk: {
    id: 'machine_talk',
    title: '机器与手工',
    who: '顾伯',
    text: () => '镇上来人推销控温控湿的曲房设备。顾伯哼了一声：“机器懂什么曲香？我看曲五十年，靠的是鼻子和手。”',
    choices: () => [
      { label: '听顾伯的，先守老法', desc: '口碑 +5', apply: (st) => { st.flags.tradition = (st.flags.tradition ?? 0) + 1; addRep(st, 5); return '顾伯难得笑了：“酱园有你，我放心。”'; } },
      { label: '机器能帮您省力', desc: '以后在“扩园”里可装设备', apply: (st) => { st.flags.modern = (st.flags.modern ?? 0) + 1; return '顾伯没说话，只是多看了你一眼。'; } },
    ],
  },

  restaurant_inquiry: {
    id: 'restaurant_inquiry',
    title: '酒楼询价',
    who: '陈老板',
    text: (s) =>
      `本地酒楼的陈老板来尝了尝：“味道还行。等你家口碑到「${REP_NAMES[2]}」，我每旬订一批。”当前口碑：${REP_NAMES[repLevel(s.reputation)]}。`,
    choices: () => [{ label: '一言为定', apply: () => '口碑到了，陈老板的订单会自己找上门。' }],
  },

  cash_low: {
    id: 'cash_low',
    title: '手头紧了',
    who: '会计',
    text: (s) => `账上只剩 ¥${Math.round(s.cash).toLocaleString()}。酱还在缸里，钱压着出不来。`,
    choices: (s) => [
      {
        label: `向信用社贷 ¥${LOAN.amount.toLocaleString()}`,
        desc: '月息 0.8%',
        disabled: s.loan > 0 ? '已有贷款未还' : undefined,
        apply: (st) => {
          st.loan = LOAN.amount;
          st.cash += LOAN.amount;
          return '信用社主任：“老字号，我们信得过。”';
        },
      },
      {
        label: '预收“打酱油年卡”',
        desc: '+¥6,000，接下来 90 天零打少收 15%',
        disabled: (s.flags.yearcardYear ?? 0) === dateOf(s.day).year ? '今年已经卖过' : undefined,
        apply: (st) => {
          earn(st, 6000);
          st.flags.yearcardYear = dateOf(st.day).year;
          addMod(st, 'yearcard', '年卡客打折', 90);
          addRep(st, 10);
          return '老主顾们排队办了年卡。';
        },
      },
      { label: '咬牙撑着', apply: () => '先这么着。' },
    ],
  },

  master_retire: {
    id: 'master_retire',
    title: '顾伯要退休',
    who: '顾伯',
    text: (s) => {
      const heir = s.staff.find((p) => p.graduated);
      return heir
        ? `“干不动喽。${heir.name}出师了，曲房交给他，我放心。”`
        : '“干不动喽。可惜没带出个徒弟……我走了，曲房谁来看？”';
    },
    choices: (s) => {
      const heir = s.staff.find((p) => p.graduated);
      return [
        {
          label: heir ? `风风光光送顾伯，${heir.name}接班` : '送顾伯退休',
          desc: heir ? '徒弟升为老师傅，手艺传下去了' : '没人会看曲，坏曲风险翻倍（手艺断代）',
          apply: (st) => {
            st.staff = st.staff.filter((p) => p.role !== 'master');
            const h = st.staff.find((p) => p.graduated);
            st.flags.retired = 1;
            if (h) {
              h.role = 'master';
              h.points = 3;
              h.salary = 5000;
              h.graduated = false;
              h.apprentice = -1;
              addRep(st, 30);
              return `${h.name}成了恒丰的新师傅。顾伯每天还来晒场转一圈。`;
            }
            st.flags.craftLost = 1;
            addRep(st, -20);
            return '顾伯走了，曲房一下子冷清了。手艺断了代。';
          },
        },
        {
          label: '请顾伯再留一年',
          desc: '月薪涨到 ¥7,500',
          apply: (st) => {
            const m = master(st);
            if (m) m.salary = 7500;
            st.flags.cd_retire = st.day;
            return '顾伯叹口气：“那就再看一年曲。”';
          },
        },
      ];
    },
  },

  competition: {
    id: 'competition',
    title: '老字号评选',
    who: '市商务局',
    text: () => '市里一年一度的“老字号 / 名优食品”评选开始报名，要交传承档案和产品送评。',
    choices: (s) => [
      {
        label: '送评',
        desc: `需要 ≥10 斤 4 星以上头抽（现有 ${stockOf(s, 'premium', 4)} 斤）`,
        disabled: stockOf(s, 'premium', 4) < 10 ? '好头抽不够' : undefined,
        apply: (st) => {
          const ap = st.staff.some((p) => p.graduated || p.apprentice >= 30);
          let score = 0;
          score += overallStars(st) * 12;
          score += repLevel(st.reputation) * 8;
          score += ap ? 15 : 0;
          score += Math.min(15, (st.flags.stories ?? 0) * 5);
          score += (st.flags.tradition ?? 0) * 5;
          score += st.vats.some((v) => v.legendary) ? 5 : 0;
          st.inventory.premium[4] = Math.max(0, st.inventory.premium[4] - 10);
          if (score >= 80) {
            st.flags.honored = (st.flags.honored ?? 0) + 1;
            addRep(st, 150);
            return `评审打了 ${Math.round(score)} 分，恒丰酱园入选市级老字号！`;
          }
          addRep(st, 20);
          return `评审打了 ${Math.round(score)} 分（80 分入选），这次落选。传承档案和品质还要再下功夫。`;
        },
      },
      { label: '今年不参加', apply: () => '明年再说。' },
    ],
  },
};

/** 每日事件判定（新一天早上调用）。随机事件一天最多一件。 */
export function rollEvents(s: GameState, rng: Rng) {
  const push = (id: string, data?: PendingEvent['data']) => s.pendingEvents.push({ id, data });
  const cd = (key: string, days: number) => s.day - (s.flags[`cd_${key}`] ?? -9999) >= days;
  const mark = (key: string) => (s.flags[`cd_${key}`] = s.day);
  const { month, day } = dateOf(s.day);

  if (s.weather.upcoming[1]?.type === 'storm' && cd('storm', 3)) {
    push('storm_warn');
    mark('storm');
  }
  if (month === 6 && day === 7 && cd('rain', 300)) {
    push('long_rain');
    mark('rain');
  }
  const mold = s.koji.batches.find((k) => !k.ready && k.health < 45 && !s.flags[`mold_${k.id}`]);
  if (mold) {
    s.flags[`mold_${mold.id}`] = 1;
    push('koji_mold', { batch: mold.id });
  }
  if (s.stats.failStreak >= 2 && !s.flags.guildHelp && cd('guild', 60)) {
    push('guild_help');
    mark('guild');
  }
  if (month === 9 && day === 15) push('competition');
  if (s.tutorial.active) {
    if (s.day === 9) push('machine_talk');
    if (s.day === 11) push('restaurant_inquiry');
    return;
  }

  const lv = repLevel(s.reputation);
  const seasonTurn = [3, 6, 9, 12].includes(month) && day <= 5;
  const m = master(s);
  if (m && m.id === 'gu' && !s.flags.retired && s.day >= 420 && cd('retire', 300) && rng.chance(0.02)) {
    push('master_retire');
    mark('retire');
    return;
  }
  const candidates: [string, number, boolean][] = [
    ['master_sick', seasonTurn ? 0.03 : 0.004, !!m && m.awayDays <= 0 && cd('sick', 60)],
    ['old_customer', 0.04, cd('old_customer', 15)],
    ['restaurant_bulk', 0.025, lv >= 2 && cd('bulk', 30)],
    ['blogger', 0.015, lv >= 3 && cd('blogger', 90)],
    ['dumping', 0.012, s.day >= 60 && cd('dumping', 120)],
    ['bean_price', 0.01, (seasonOf(s.day) === 'spring' || seasonOf(s.day) === 'autumn') && cd('bean', 90)],
  ];
  for (const [id, p, ok] of candidates) {
    if (ok && rng.chance(p)) {
      push(id);
      mark(id === 'master_sick' ? 'sick' : id === 'restaurant_bulk' ? 'bulk' : id === 'bean_price' ? 'bean' : id);
      break;
    }
  }
}
