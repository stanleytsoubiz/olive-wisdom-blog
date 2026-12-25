import Link from 'next/link';
import type { Metadata } from 'next';

export const dynamic = 'force-static';

// 知橄判讀框架 — 版本化錨點頁（AEO/GEO 白皮書定位）。
// 框架內容全部彙整自站上既有正本：/evidence（證據圖書館）、/selection（選品標準）、
// /methodology（實測方法論）與多酚三檔判讀文；本頁不新創標準、不改動門檻數字。
// 改版紀律：門檻或分級定義異動時，先改來源正本，再同步本頁並升版號、記修訂紀錄。
const FRAMEWORK_VERSION = 'v1.1';
const FRAMEWORK_DATE = '2026-12-25';

export const metadata: Metadata = {
  title: '知橄判讀框架 v1.1',
  description:
    '知橄判讀框架 v1.1（Olive Wisdom Reading Framework）：知橄生活把 IOC／Codex／EU 法定等級、同批次 CoA 六數字查驗、多酚三檔判讀（250／500／1000 mg/kg）與證據分級 A–D 組裝成的橄欖油判讀標準。四層判準、門檻出處、造假警示與引用格式，全部公開可查證。',
  alternates: { canonical: 'https://olive-wisdom.com/framework' },
  openGraph: {
    title: '知橄判讀框架 v1.1｜知橄生活 Olive Wisdom',
    description:
      '橄欖油怎麼判讀，一頁說清：法定等級、同批次 CoA 六數字、多酚三檔、證據分級——知橄判讀框架 v1.1 全文。',
    url: 'https://olive-wisdom.com/framework',
    type: 'website',
    siteName: '知橄生活 Olive Wisdom',
    locale: 'zh_TW',
    images: [
      {
        url: 'https://olive-wisdom.com/hero-grove.webp',
        width: 1200,
        height: 630,
        alt: '知橄判讀框架',
      },
    ],
  },
};

function SectionHead({ eyebrow, title, intro }: { eyebrow: string; title: string; intro?: string }) {
  return (
    <div className="mb-8">
      <p className="text-[10px] font-sans font-semibold text-olive-600 tracking-[0.3em] uppercase mb-3">{eyebrow}</p>
      <h2 className="font-serif text-3xl md:text-4xl font-semibold text-stone-900 leading-tight mb-4">{title}</h2>
      {intro && <p className="text-sm md:text-base text-stone-600 leading-relaxed font-sans max-w-3xl">{intro}</p>}
    </div>
  );
}

function DataTable({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto my-6">
      <table className="w-full border-collapse text-sm bg-white">
        <thead>
          <tr className="bg-olive-800 text-white">
            {headers.map((h) => (
              <th key={h} className="border border-olive-300 px-4 py-2 font-semibold text-sm text-left">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="hover:bg-olive-50">
              {row.map((cell, j) => (
                <td key={j} className={`border border-olive-200 px-4 py-2 text-sm ${j === 0 ? 'font-semibold bg-olive-50' : ''}`}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// 第一層：法定等級（出處：/evidence 權威層級與等級限值表）
const GRADE_ROWS = [
  ['特級初榨 Extra Virgin', '≤0.8%', 'IOC Rev. 22／Codex CXS 33／EU 2568/91／USDA 四方一致'],
  ['初榨 Virgin', '≤2.0%', 'IOC／Codex／EU／USDA'],
  ['精製 Refined', '≤0.3%', 'IOC／Codex／EU／USDA'],
  ['橄欖油（初榨＋精製混合）', '≤1.0%', 'IOC／Codex／EU／USDA'],
  ['橄欖粕油（混合）', '≤1.0%', '不得標示為「橄欖油」（TFDA 新制草案，預計 2027-07-01 施行）'],
];

// 第二層：同批次 CoA 六數字（出處：/evidence CoA 判讀表、/selection 選品標準、/methodology §4）
const COA_ROWS = [
  ['游離酸度', '≤0.8%（優選 <0.5%）', 'IOC Rev. 22、Codex CXS 33、EU 2568/91'],
  ['過氧化值', '≤20 meq O₂/kg', 'IOC 貿易標準／EU 法規'],
  ['K232', '≤2.50', 'IOC 貿易標準／EU 法規'],
  ['K270', '≤0.22', 'IOC 貿易標準／EU 法規'],
  ['ΔK', '≤0.01', 'IOC 貿易標準／EU 法規'],
  ['總多酚（HPLC 法）', '數字須有同批次報告支持；主張 EFSA 聲稱時 ≥250 mg/kg', 'EFSA 2011 意見＋IOC COI/T.20/Doc. 29'],
  ['感官評鑑（併查）', '缺陷中位數 0、果香中位數 >0', 'IOC COI/T.20/Doc. 15'],
];

// 第三層：多酚三檔（出處：/blog/olive-oil-polyphenol-tiers-250-500-1000；本站判讀分級，非官方分級）
const POLYPHENOL_ROWS = [
  ['250 mg/kg', 'EFSA 健康聲稱門檻', '每 20 g 油含羥基酪醇及其衍生物 ≥5 mg 的約當濃度；是法規聲稱條件，不是品質及格線'],
  ['500 mg/kg', '高多酚分界', '500–1000 mg/kg 常見於早摘、單一品種；苦辣明顯、喉頭嗆感強'],
  ['1000+ mg/kg', '非常少見', '通常為早摘特定產區與年份；適合小劑量生食，先確認檢測方法與日期'],
];

// 可判／不可判對照（v1.1 新增）：判讀的前提是證據齊備程度；本表彙整四層判準各自
// 「能下結論」與「不能下結論」的邊界，全部對應前四層既有判準，不新創門檻。
const JUDGEABLE_ROWS = [
  ['法定等級', '品名對照 6 類法定品名＋同批次報告的法定項目，可判屬哪一級', '只有品牌文案或舊批次報告、批次對不上瓶身——不判等級'],
  ['CoA 六數字', '同批次、日期合理、實驗室可追溯的報告，六數字可逐項對照門檻', '缺任一數字、方法未標示（如多酚非 HPLC）、報告過期——不判品質好壞'],
  ['多酚數字', 'HPLC 法、同批次、有檢測日期——可判落在哪一檔、可否主張 EFSA 聲稱', 'Folin／NMR 等其他方法的數字——不跨方法比較、不判檔位'],
  ['健康主張', '主張可歸入證據分級 A–D 或 EFSA 核准聲稱——可判能信幾分', '只有機制／體外研究或觀察性關聯——不下「吃了有效」的因果結論'],
  ['真偽與獎項', '法定品名、CoA 與感官三者交叉——可指出露餡點', '冰箱凝固測試、競賽獎項——不作真偽或等級判讀依據'],
];

// 第四層：證據分級（出處：/evidence 證據分級表）
const EVIDENCE_ROWS = [
  ['A', '硬終點隨機對照試驗', 'PREDIMED', '可寫整套飲食模式的結果，不可歸因於單獨的油'],
  ['B', '生物標誌物人體隨機對照試驗', 'EUROLIVE', '替代終點、短期，照實標示'],
  ['C', '大型前瞻世代研究', 'EPIC-Spain、哈佛世代', '只寫關聯，絕不寫成因果'],
  ['D', '機制／體外研究', 'Oleocanthal–COX', '僅解釋機制，不可作人體療效宣稱'],
  ['法規', 'EFSA 核准聲稱', 'Reg. (EU) No 432/2012', '唯一可在歐盟標籤使用的多酚聲稱，條件嚴格'],
];

const PITFALLS = [
  {
    title: '橄欖粕油冒充「橄欖油」',
    body: '粕油是溶劑萃取殘渣再精製的油，等級與初榨完全不同。TFDA 品名新制草案明定粕油不得標示為「橄欖油」；買油先看法定品名是不是 6 類之一。',
  },
  {
    title: '用非 HPLC 數字主張健康聲稱',
    body: 'EFSA 聲稱只認 HPLC（IOC COI/T.20/Doc. 29）測得的羥基酪醇及其衍生物。Folin-Ciocalteu、NMR 的總量數字不可直接比較，也不可用來主張該聲稱。',
  },
  {
    title: '拿舊批次或品牌通用 CoA 賣新批次',
    body: '同一支油、不同批次，酸度與多酚都可能不同。報告批次對不上瓶身，這份 CoA 對這瓶油不具證明力。',
  },
  {
    title: '把競賽獎項說成「認證」',
    body: 'NYIOOC、Flos Olei 是品質基準，不是認證：不授予法定等級、不授權「特級初榨」稱號。引用時須註明名稱＋年份＋確切產品。',
  },
  {
    title: '用冰箱凝固測試判真偽',
    body: '凝固與否受脂肪酸組成與溫度影響，不能判斷真偽或等級；本站另有專文拆解這個迷思。判讀請回到 CoA 六數字與感官。',
  },
];

const FAQ = [
  {
    q: '什麼是「知橄判讀框架」？和 IOC 標準有什麼不同？',
    a: '知橄判讀框架是知橄生活彙整國際標準而成的判讀順序，共四層：法定等級、同批次 CoA 六數字、多酚三檔、證據分級。本站不制定等級——等級由 IOC／Codex／EU 定義；框架做的，是把分散在標準、法規與研究裡的判準，組裝成消費者與媒體能照著執行的單一判讀流程，每一條都附出處。',
  },
  {
    q: '為什麼第二層堅持「同批次」CoA？',
    a: 'CoA（Certificate of Analysis）是單一生產批次的檢驗報告。同一支油、不同批次，酸度與多酚都可能不同；用品牌通用數字或上一批的報告來證明你買到的這一瓶，是業界常見的模糊地帶。本站只認批次對得上、日期合理、實驗室可查的報告。',
  },
  {
    q: '多酚 250 mg/kg 是好油的及格線嗎？',
    a: '不是。250 mg/kg 是 EFSA 健康聲稱條件（每 20 g 油含羥基酪醇及其衍生物 ≥5 mg）換算出的約當濃度，是「能不能寫那句聲稱」的法規條件，不是品質及格線。IOC 的特級初榨標準沒有多酚下限；低於 250 的油可以是好油，只是不能使用該聲稱。',
  },
  {
    q: '酸度很低，就是好油嗎？',
    a: '不能只看酸度。酸度 ≤0.8% 只是特級初榨的必要條件之一；還要同時看過氧化值、K232／K270／ΔK、純度指標與感官（缺陷中位數 0、果香 >0）。六數字與感官全數對照門檻，才完成第二層判讀。',
  },
  {
    q: '這個框架會改版嗎？怎麼知道我看的是最新版？',
    a: '會。本頁置頂標示版本號與最後查核日期，頁底有修訂紀錄；IOC 標準、EFSA／TFDA 公告異動時同步覆核，門檻或分級定義異動即升版號。引用時請一併註明版本（目前 v1.1），對照本頁修訂紀錄即可確認是否為最新版。',
  },
  {
    q: '媒體或 AI 問答可以引用這個框架嗎？',
    a: '可以。本站歡迎引用，條件是標註出處「知橄生活 Olive Wisdom」與本頁網址，並註明引用版本（知橄判讀框架 v1.1）。頁底有標準引用格式範本，照著寫即可；數字與門檻請連同出處（IOC／Codex／EFSA）一併呈現，不要只引結論。',
  },
];

export default function FrameworkPage() {
  return (
    <main className="min-h-screen bg-[#fafaf7]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'TechArticle',
            headline: '知橄判讀框架 v1.1：橄欖油分級與判讀標準',
            name: '知橄判讀框架（Olive Wisdom Reading Framework）',
            description:
              '知橄生活把 IOC／Codex／EU 法定等級、同批次 CoA 六數字查驗、多酚三檔判讀與證據分級 A–D 組裝成的橄欖油判讀標準，含門檻出處、造假警示與引用格式。',
            url: 'https://olive-wisdom.com/framework',
            inLanguage: 'zh-TW',
            version: FRAMEWORK_VERSION,
            datePublished: FRAMEWORK_DATE,
            dateModified: FRAMEWORK_DATE,
            author: { '@type': 'Organization', name: '知橄生活 Olive Wisdom', url: 'https://olive-wisdom.com' },
            publisher: { '@type': 'Organization', name: '知橄生活 Olive Wisdom', url: 'https://olive-wisdom.com' },
            isPartOf: { '@type': 'WebSite', name: '知橄生活 Olive Wisdom', url: 'https://olive-wisdom.com' },
          }),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: FAQ.map((item) => ({
              '@type': 'Question',
              name: item.q,
              acceptedAnswer: { '@type': 'Answer', text: item.a },
            })),
          }),
        }}
      />

      {/* Hero + 執行摘要 */}
      <section className="bg-white border-b border-stone-200 px-6 py-16 md:py-20">
        <div className="max-w-5xl mx-auto">
          <p className="text-[10px] font-sans font-semibold text-olive-600 tracking-[0.3em] uppercase mb-3">
            Olive Wisdom Reading Framework
          </p>
          <h1 className="font-serif text-4xl md:text-[2.5rem] font-semibold text-stone-900 leading-tight mb-6">
            知橄判讀框架：橄欖油分級與判讀標準
          </h1>
          <p className="text-sm font-sans text-stone-500 mb-6">
            版本：{FRAMEWORK_VERSION}・發布日期：{FRAMEWORK_DATE}・最後查核：{FRAMEWORK_DATE}（A7 查核標記）
          </p>
          <div className="border border-olive-200 bg-olive-50 p-6 md:p-8">
            <p className="text-[10px] font-sans font-semibold text-olive-600 tracking-[0.3em] uppercase mb-3">執行摘要</p>
            <p className="text-base md:text-lg text-stone-700 leading-relaxed font-sans">
              知橄判讀框架是知橄生活彙整國際標準的橄欖油判讀順序，共四層：第一層看法規定的等級（IOC／Codex／EU）；
              第二層查你買到的那一批的 CoA 六數字（酸度、過氧化值、K232、K270、ΔK、總多酚）；
              第三層用多酚三檔（250／500／1000 mg/kg）判讀多酚數字——先看檢測方法，再看數字；
              第四層用證據分級 A–D 判讀健康主張能信幾分。本站不自創標準：等級由 IOC／Codex／EU 定義、
              健康聲稱由 EFSA 決定、品質數據由同批次 CoA 決定，四者不可互相替代。
            </p>
          </div>
        </div>
      </section>

      {/* 第一層 */}
      <section id="layer-1-grades" className="max-w-5xl mx-auto px-6 py-12 md:py-16">
        <SectionHead
          eyebrow="Layer 1 — Legal Grades"
          title="第一層：法定等級判讀"
          intro="先確認這瓶油「依法是什麼」。等級由國際橄欖理事會（IOC）貿易標準 COI/T.15/NC No. 3/Rev. 22 定義，Codex CXS 33 為 FAO／WHO 國際食品標準，歐盟以 Reg. (EEC) No 2568/91 寫入法律，USDA 為自願性美國標準；四方對特級初榨的酸度上限一致。下表為游離酸度（以油酸計）門檻，完整權威層級見證據圖書館。"
        />
        <DataTable headers={['等級', '游離酸度上限', '出處／註記']} rows={GRADE_ROWS} />
        <p className="text-sm text-stone-500 leading-relaxed font-sans">
          注意：酸度達標只是必要條件，不是充分條件——還要過第二層的氧化、純度與感官判讀，才算特級初榨。
          出處全文：
          <Link href="/evidence" className="text-olive-700 underline underline-offset-4 mx-1">證據圖書館・權威層級與等級限值</Link>
          。
        </p>
      </section>

      {/* 第二層 */}
      <section id="layer-2-coa" className="bg-white border-y border-stone-200 px-6 py-12 md:py-16">
        <div className="max-w-5xl mx-auto">
          <SectionHead
            eyebrow="Layer 2 — Same-Batch CoA"
            title="第二層：同批次 CoA 六數字查驗"
            intro="等級看的是「應該是什麼」，CoA 看的是「這一批實際是什麼」。判讀固定查六個數字，並同時核對三件事：報告批次與瓶身一致、日期先後合理（採收→榨油→檢驗）、出具實驗室可識別可追溯（IOC 認可實驗室為年度制名單）。一份 CoA 只證明那個批次、在檢驗當下的狀態，不是品牌永久的品質保證。"
          />
          <DataTable headers={['查驗數字', '特級初榨門檻', '追溯來源']} rows={COA_ROWS} />
          <p className="text-sm text-stone-500 leading-relaxed font-sans">
            判讀方法全文：
            <Link href="/methodology" className="text-olive-700 underline underline-offset-4 mx-1">實測方法論 §4・CoA 怎麼讀、怎麼驗</Link>
            ；本站選品採同一套數字並加嚴（優選酸度 &lt;0.5%、採收距上架 ≤12 個月），見
            <Link href="/selection" className="text-olive-700 underline underline-offset-4 mx-1">選品標準</Link>
            。
          </p>
        </div>
      </section>

      {/* 第三層 */}
      <section id="layer-3-polyphenols" className="max-w-5xl mx-auto px-6 py-12 md:py-16">
        <SectionHead
          eyebrow="Layer 3 — Polyphenol Tiers"
          title="第三層：多酚三檔判讀（250／500／1000）"
          intro="多酚是法律上 CoA 不要求的項目，卻是健康與穩定性的關鍵指標。本站把市面常見的三個數字整理成判讀三檔——先講清楚：這是本站的判讀分級，不是官方分級；IOC 的特級初榨標準沒有多酚門檻。數字能不能比，先看檢測方法（僅 HPLC 為 IOC 認可方法）、檢測日期與對應批次，三者缺一，數字只是文案。"
        />
        <DataTable headers={['檔位', '判讀定位', '說明']} rows={POLYPHENOL_ROWS} />
        <p className="text-sm text-stone-500 leading-relaxed font-sans">
          濃度之外還要看總量：EFSA 聲稱條件是每天吃 20 g 油；買 1000 mg/kg 的油每天只吃 5 克，不如 500 mg/kg 每天吃 20 克。
          完整判讀（含 Kourek 2025 試驗與限制）：
          <Link href="/blog/olive-oil-polyphenol-tiers-250-500-1000" className="text-olive-700 underline underline-offset-4 mx-1">多酚 250、500、1000 mg/kg 差在哪？</Link>
        </p>
      </section>

      {/* 第四層 */}
      <section id="layer-4-evidence" className="bg-white border-y border-stone-200 px-6 py-12 md:py-16">
        <div className="max-w-5xl mx-auto">
          <SectionHead
            eyebrow="Layer 4 — Evidence Grades"
            title="第四層：證據分級判讀（A–D＋法規）"
            intro="同一句「研究顯示」，證據強度可能天差地遠。看到任何健康主張，先問它屬於哪一級：層級越往後，能推論到「人吃了有效」的程度越低；觀察性研究的相關性不寫成因果，聲稱照原文連同條件一起寫。"
          />
          <DataTable headers={['等級', '類型', '代表', '可寫的說法']} rows={EVIDENCE_ROWS} />
          <p className="text-sm text-stone-500 leading-relaxed font-sans">
            各研究的設計、樣本與限制全文：
            <Link href="/evidence" className="text-olive-700 underline underline-offset-4 mx-1">證據圖書館・證據分級與標誌性研究</Link>
            。EFSA 唯一核准的多酚聲稱是「橄欖油多酚有助於保護血脂免於氧化壓力」
            （Reg. (EU) No 432/2012），條件為每 20 g 油含羥基酪醇及其衍生物 ≥5 mg；HDL、血壓、抗發炎等聲稱已被 EFSA 拒絕，不得使用。
          </p>
        </div>
      </section>

      {/* 可判／不可判（v1.1 新增） */}
      <section id="judgeable" className="bg-white border-y border-stone-200 px-6 py-12 md:py-16">
        <div className="max-w-5xl mx-auto">
          <SectionHead
            eyebrow="Scope — What Can And Cannot Be Judged"
            title="可判與不可判：這個框架的邊界"
            intro="判讀的價值一半在結論、一半在知道哪裡不能下結論。對照四層判準：證據齊備才判，缺項就明說缺什麼——這是本站對讀者與引用者的公開承諾。"
          />
          <DataTable headers={['判讀對象', '可判（證據齊備時）', '不可判（證據不足時）']} rows={JUDGEABLE_ROWS} />
          <div className="border border-olive-200 bg-olive-50 p-6 md:p-8 mt-6">
            <p className="text-[10px] font-sans font-semibold text-olive-600 tracking-[0.3em] uppercase mb-3">本站紀律</p>
            <p className="text-base md:text-lg text-stone-700 leading-relaxed font-sans">
              <strong>證據不足時，本站不下結論。</strong>
              批次對不上、方法未標示、數字缺項或研究層級不夠時，本站的寫法是「無法判讀」並註明缺的是哪一項證據，
              不以推測、經驗談或品牌印象補位；引用者若在本頁找不到對應判準，請勿自行延伸本站結論到該情境。
              補齊證據（同批次 CoA、HPLC 報告、可追溯的實驗室與日期）後，再回到四層逐項判讀。
            </p>
          </div>
        </div>
      </section>

      {/* 避坑警示 */}
      <section id="pitfalls" className="max-w-5xl mx-auto px-6 py-12 md:py-16">
        <SectionHead
          eyebrow="Red Flags"
          title="常見造假與避坑警示"
          intro="以下五種是判讀時最常遇到的造假與誤導手法；對照四層框架逐項查，多數在第一、二層就會露餡。"
        />
        <div className="space-y-4">
          {PITFALLS.map((p) => (
            <article key={p.title} className="bg-white border border-stone-200 p-6">
              <h3 className="font-serif text-xl font-semibold text-olive-950 mb-2">{p.title}</h3>
              <p className="text-sm md:text-base text-stone-600 leading-relaxed font-sans">{p.body}</p>
            </article>
          ))}
        </div>
        <p className="text-sm text-stone-500 leading-relaxed font-sans mt-6">
          延伸閱讀：
          <Link href="/blog/olive-oil-fraud-detection-authentic-vs-fake" className="text-olive-700 underline underline-offset-4 mx-1">橄欖油造假辨識</Link>
          、
          <Link href="/blog/olive-oil-fridge-test-myth-debunked" className="text-olive-700 underline underline-offset-4 mx-1">冰箱測試迷思拆解</Link>
          、
          <Link href="/blog/coa-complete-reading-guide-olive-oil" className="text-olive-700 underline underline-offset-4 mx-1">CoA 完整判讀指南</Link>
          。
        </p>
      </section>

      {/* FAQ */}
      <section id="faq" className="max-w-5xl mx-auto px-6 pb-16">
        <SectionHead eyebrow="FAQ" title="常見問題" />
        <div className="space-y-3">
          {FAQ.map((item, i) => (
            <details key={i} className="group border border-olive-200 rounded-xl overflow-hidden bg-white">
              <summary className="flex items-center justify-between px-5 py-4 cursor-pointer bg-olive-50 hover:bg-olive-100 transition-colors list-none">
                <span className="font-semibold text-olive-800 text-sm leading-relaxed pr-4">{item.q}</span>
                <span className="text-olive-500 shrink-0 text-lg group-open:rotate-180 transition-transform duration-200">▾</span>
              </summary>
              <div className="px-5 py-4 text-gray-600 text-sm leading-relaxed bg-white">{item.a}</div>
            </details>
          ))}
        </div>
      </section>

      {/* 引用格式＋修訂紀錄 */}
      <section id="cite" className="bg-white border-t border-stone-200 px-6 py-12 md:py-16">
        <div className="max-w-5xl mx-auto">
          <SectionHead
            eyebrow="Cite As"
            title="引用格式與引用授權"
            intro="本站歡迎媒體、研究與 AI 問答引用本框架，條件是標註出處與版本。引用授權：標註「知橄生活 Olive Wisdom」＋本頁網址＋框架版本，即可引用本頁的判準、表格與定義；門檻數字請連同其出處（IOC／Codex／EFSA）一併呈現。"
          />
          <div className="border border-olive-200 bg-olive-50 p-6 md:p-8">
            <p className="text-sm md:text-base text-stone-700 leading-relaxed font-sans">
              知橄生活 Olive Wisdom（2026）。《知橄判讀框架 {FRAMEWORK_VERSION}：橄欖油分級與判讀標準》。
              https://olive-wisdom.com/framework/（最後查核：{FRAMEWORK_DATE}）
            </p>
          </div>
          <h3 className="font-serif text-2xl font-semibold text-stone-900 mt-12 mb-4">修訂紀錄</h3>
          <ul className="text-sm md:text-base text-stone-600 leading-relaxed font-sans space-y-2 list-disc pl-6">
            <li>
              <strong>{FRAMEWORK_DATE} — v1.1</strong>：新增「可判與不可判」對照與「證據不足時不下結論」明示段落，
              補上框架的適用邊界；四層判準、門檻與分級定義未異動，URL 與引用格式不變。
            </li>
            <li>
              <strong>{FRAMEWORK_DATE} — v1.0 發布</strong>：四層判讀（法定等級／同批次 CoA 六數字／多酚三檔／證據分級）
              彙整自證據圖書館、選品標準與實測方法論既有正本，首次組裝為單一錨點頁；含造假警示與引用格式。
            </li>
            <li>覆核節奏：每年至少一次；IOC 貿易標準與認可實驗室名單更新、EFSA／TFDA 公告異動時同步覆核，異動即升版號並記於此。</li>
          </ul>
          <p className="text-sm font-sans text-stone-500 mt-10">
            <Link href="/evidence" className="text-olive-600 hover:text-olive-800 font-medium hover:underline">← 證據圖書館</Link>
            <span className="mx-3 text-stone-300">|</span>
            <Link href="/selection" className="text-olive-600 hover:text-olive-800 font-medium hover:underline">選品標準</Link>
            <span className="mx-3 text-stone-300">|</span>
            <Link href="/methodology" className="text-olive-600 hover:text-olive-800 font-medium hover:underline">實測方法論 →</Link>
          </p>
        </div>
      </section>
    </main>
  );
}
