/**
 * entity.ts — shared schema.org entities for the whole site.
 *
 * Single source of truth for the two Organization entities every page
 * references by @id, so author / publisher markup can never drift:
 *
 *   - Publisher:      知橄生活 Olive Wisdom   @id https://olive-wisdom.com/#organization
 *   - Research team:  知橄生活研究團隊        @id https://olive-wisdom.com/#research-team
 *
 * The research team is the named author of every article on the site
 * (frontmatter author + visible byline already read 知橄生活研究團隊).
 * Its public methods page is /research (「我們如何研究」).
 */

export const SITE_URL = 'https://olive-wisdom.com';

export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const RESEARCH_TEAM_ID = `${SITE_URL}/#research-team`;

export const RESEARCH_TEAM_NAME = '知橄生活研究團隊';
export const RESEARCH_TEAM_URL = `${SITE_URL}/research`;

// Truthful description only: this is the process the production standard
// (新文生產標準 §5) and /methodology already document and the site
// actually follows — authoritative primary sources, claim-by-claim
// source tracing, numbers checked with their conditions, corrections
// made openly. Nothing beyond that is claimed here.
export const RESEARCH_TEAM_DESCRIPTION =
  '知橄生活負責橄欖油知識研究與查證的團隊。我們只採用權威一手來源——國際橄欖理事會（IOC）、食品法典委員會（Codex）、歐洲食品安全局（EFSA）等機構文件與同儕審查研究；每篇文章的主張逐條回溯原文、數字連同條件一起核對，查無出處的說法不用，發現錯誤時公開更正。';

/** Publisher entity — reference by @id, or spread for the full node. */
export const publisherEntity = {
  '@type': 'Organization',
  '@id': ORGANIZATION_ID,
  name: '知橄生活 Olive Wisdom',
  url: SITE_URL,
  logo: { '@type': 'ImageObject', url: `${SITE_URL}/icon-512.png` },
};

/** Research-team entity — the Article author across the whole site. */
export const researchTeamEntity = {
  '@type': 'Organization',
  '@id': RESEARCH_TEAM_ID,
  name: RESEARCH_TEAM_NAME,
  url: RESEARCH_TEAM_URL,
  description: RESEARCH_TEAM_DESCRIPTION,
  parentOrganization: { '@id': ORGANIZATION_ID },
  knowsAbout: [
    '橄欖油',
    '特級初榨橄欖油 EVOO',
    '地中海飲食',
    '多酚',
    '羥基酪醇',
    '證據分級判讀',
  ],
};
