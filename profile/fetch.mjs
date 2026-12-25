import fs from 'node:fs/promises';
const dir = new URL('.', import.meta.url);
const { username } = JSON.parse(await fs.readFile(new URL('config.json', dir)));
const token = process.env.GITHUB_TOKEN;
if (!token) { console.log('No GITHUB_TOKEN: skipping fetch, cards will use sample data.'); process.exit(0); }
const query = `query($u:String!,$after:String){user(login:$u){
 followers{totalCount} pullRequests{totalCount} issues{totalCount}
 contributionsCollection{totalCommitContributions contributionCalendar{totalContributions weeks{contributionDays{date contributionCount weekday}}}}
 repositories(first:100,after:$after,ownerAffiliations:OWNER,privacy:PUBLIC,isFork:false){totalCount pageInfo{hasNextPage endCursor}
  nodes{stargazerCount languages(first:20){edges{size node{name}}}}}}}`;
let after = null, user, repos = [];
do {
  const res = await fetch('https://api.github.com/graphql', { method: 'POST', headers: { authorization: `bearer ${token}` }, body: JSON.stringify({ query, variables: { u: username, after } }) });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json));
  user = json.data.user;
  repos.push(...user.repositories.nodes);
  after = user.repositories.pageInfo.hasNextPage ? user.repositories.pageInfo.endCursor : null;
} while (after);
const languages = {};
for (const r of repos) for (const e of r.languages.edges) languages[e.node.name] = (languages[e.node.name] || 0) + e.size;
const c = user.contributionsCollection;
await fs.mkdir(new URL('data/', dir), { recursive: true });
await fs.writeFile(new URL('data/github.json', dir), JSON.stringify({
  total: c.contributionCalendar.totalContributions,
  days: c.contributionCalendar.weeks.flatMap(w => w.contributionDays),
  commits: c.totalCommitContributions, prs: user.pullRequests.totalCount, issues: user.issues.totalCount,
  stars: repos.reduce((s, r) => s + r.stargazerCount, 0), repos: user.repositories.totalCount,
  followers: user.followers.totalCount, languages
}));
console.log('Saved profile/data/github.json');
