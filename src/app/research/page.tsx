import type { Metadata } from 'next';
import Link from 'next/link';
import { researchTeamEntity, publisherEntity } from '@/lib/entity';

export const dynamic = 'force-static';

export const metadata: Metadata = {
  title: '我們如何研究',
  description:
    '知橄生活研究團隊如何研究橄欖油知識：只用 IOC、Codex、EFSA 等權威一手來源，主張逐條回源查證、數字連同條件核對，以及發現錯誤時公開更正的做法。',
  alternates: { canonical: 'https://olive-wisdom.com/research' },
};

export default function ResearchPage() {
  return (
    <main className="max-w-3xl mx-auto px-6 py-16">
      {/* Research team entity — the same @id every article's author points to */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@graph': [
              researchTeamEntity,
              publisherEntity,
              {
                '@type': 'WebPage',
                '@id': 'https://olive-wisdom.com/research',
                url: 'https://olive-wisdom.com/research',
                name: '我們如何研究｜知橄生活 Olive Wisdom',
                inLanguage: 'zh-TW',
                isPartOf: { '@id': 'https://olive-wisdom.com/#organization' },
                about: { '@id': 'https://olive-wisdom.com/#research-team' },
              },
            ],
          }),
        }}
      />

      <h1 className="font-serif text-4xl font-bold text-olive-800 mb-2">我們如何研究</h1>
      <p className="text-gray-400 text-sm mb-10">知橄生活研究團隊</p>

      <div className="prose-custom space-y-8 text-gray-700 leading-relaxed">
        <p>
          知橄生活每一篇文章，都由知橄生活研究團隊撰寫。橄欖油的話題很容易被行銷說法帶著走，
          所以我們把做事的方法公開在這一頁：資料從哪裡來、每一句話怎麼查證、發現錯誤時怎麼處理。
          您不需要先相信我們——文章裡的每個重要主張，都留了可以自己查回去的出處。
        </p>

        <section>
          <h2 className="font-serif text-xl font-bold text-olive-700 mb-3">1. 資料來源標準：只用權威一手來源</h2>
          <p>
            我們寫文章時，數字與結論只建立在第一手、權威的來源上，主要是這幾類：
          </p>
          <ul className="list-disc pl-6 mt-2 space-y-1 text-sm">
            <li><strong>國際標準與監管機構</strong>：國際橄欖理事會（IOC）的貿易標準與感官評鑑方法、食品法典委員會（Codex Alimentarius）規格、歐洲食品安全局（EFSA）的健康聲稱審查意見，以及歐盟法規。</li>
            <li><strong>同儕審查研究</strong>：發表於學術期刊、經過同儕審查的原始研究，引用時標明作者、期刊、年份與 DOI，讓您能查到原文。</li>
            <li><strong>產業資料與媒體報導</strong>：只作背景參考，不單獨支撐結論；品牌與廠商的說法不當作證據。</li>
          </ul>
          <p className="mt-3">
            查不到出處的流傳說法，我們不用；如果它流傳很廣，我們會在文章裡說明它為什麼不可靠，而不是跟著轉述。
          </p>
        </section>

        <section>
          <h2 className="font-serif text-xl font-bold text-olive-700 mb-3">2. 查證流程：主張逐條回源，數字連同條件核對</h2>
          <p>每一篇文章出稿前，都經過同一套查證：</p>
          <ol className="list-decimal pl-6 mt-2 space-y-1 text-sm">
            <li><strong>主張逐條回源</strong>：文中的關鍵主張一條一條對回原始來源，確認出處真的支持這句話，而不是只對得上標題。</li>
            <li><strong>引用先驗落點</strong>：每條 DOI 或文獻編號先實際查核，確認標題、作者、期刊與年份都對得上，才會用它支撐的數字。</li>
            <li><strong>數字連同條件一起看</strong>：一個數字脫離條件就容易被誤讀——溫度、時間、對象、單位與劑量，我們都跟數字一起核對、一起寫清楚。例如 EFSA 核准的橄欖油多酚聲稱，條件是每日 20 克油中羥基酪醇及其衍生物至少 5 毫克，我們引用時會把條件一併寫明，不會只留一個誘人的數字。</li>
            <li><strong>證據強弱照實標示</strong>：人體試驗、觀察性研究、動物與細胞實驗能說的話不一樣。文章會標明證據層級，觀察到的相關性不寫成因果，機制線索不寫成療效。</li>
            <li><strong>健康說法守住邊界</strong>：健康相關的主張不超出 EFSA 等主管機關許可的範圍與條件；證據不足時，我們會直說目前還不確定。</li>
          </ol>
        </section>

        <section>
          <h2 className="font-serif text-xl font-bold text-olive-700 mb-3">3. 更正政策：發現錯誤，就公開改</h2>
          <p>
            查證做得再仔細，也可能出錯，或有新證據改變結論。我們的處理方式很簡單：
          </p>
          <ul className="list-disc pl-6 mt-2 space-y-1 text-sm">
            <li>發現錯誤，或有新的權威證據出現時，我們會修訂文章，並更新該文的修改日期。</li>
            <li>涉及結論的更正，會在文中標明改了什麼，不會悄悄換掉。</li>
            <li>讀者來信指出問題，我們會回到原始來源複查；查證屬實就更正，並在回覆中說明。</li>
          </ul>
          <p className="mt-3">
            如果您在任何一篇文章裡看到可疑的數字或出處，歡迎透過
            <Link href="/contact" className="text-olive-700 underline underline-offset-4 ml-1">聯絡我們</Link>
            告訴我們——每一則指正，都是幫下一位讀者把關。
          </p>
        </section>

        <section>
          <h2 className="font-serif text-xl font-bold text-olive-700 mb-3">延伸閱讀</h2>
          <ul className="list-disc pl-6 mt-2 space-y-1 text-sm">
            <li>
              <Link href="/methodology" className="text-olive-700 underline underline-offset-4">實測方法論</Link>
              ：來源層級、證據分級與 CoA 檢驗報告的判讀方式，寫得更細。
            </li>
            <li>
              <Link href="/evidence" className="text-olive-700 underline underline-offset-4">證據圖書館</Link>
              ：本站引用過的重要研究與標準，整理成可查的清單。
            </li>
            <li>
              <Link href="/about#editorial-standards" className="text-olive-700 underline underline-offset-4">編輯標準</Link>
              ：知橄生活的編輯原則與利益揭露立場。
            </li>
          </ul>
        </section>
      </div>
    </main>
  );
}
