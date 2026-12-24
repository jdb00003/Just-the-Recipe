import template from './page.generated.mjs';

const sources = [
  {name: 'Sally’s Baking', host: 'sallysbakingaddiction.com'},
  {name: 'Preppy Kitchen', host: 'preppykitchen.com'},
  {name: 'The Loopy Whisk', host: 'theloopywhisk.com'},
  {name: 'Budget Bytes', host: 'www.budgetbytes.com'},
  {name: 'Kroll’s Korner', host: 'krollskorner.com'}
];
const page = template.replace('__RECIPE_SOURCES__', JSON.stringify(sources));

function prioritizedSources(order) {
  const byHost = new Map(sources.map(source => [source.host, source]));
  const requested = new Set((order ?? '').split(','));
  return [...new Set([...requested, ...byHost.keys()])].filter(host => byHost.has(host)).map(host => byHost.get(host));
}

const entities = {amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", nbsp:' ', frac12:'½', frac14:'¼', frac34:'¾', ndash:'–', mdash:'—', rsquo:'’', lsquo:'‘', rdquo:'”', ldquo:'“', deg:'°'};

function clean(value) {
  return String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (whole, code) => {
    if (!code.startsWith('#')) return entities[code] ?? whole;
    const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : whole;
  }).replace(/\s+/g, ' ').trim();
}

function trusted(value, host) {
  try {
    const url = new URL(value, 'https://' + host);
    const bareHost = host.replace(/^www\./, '');
    if (url.protocol !== 'https:' || url.username || url.password || url.port || ![bareHost, 'www.' + bareHost].includes(url.hostname)) return null;
    url.search = '';
    url.hash = '';
    return url.href;
  } catch { return null; }
}

const ignored = new Set(['a', 'an', 'the', 'with', 'recipe', 'recipes', 'make', 'how', 'to', 'for', 'best', 'easy', 'bake', 'homemade', 'i', 'want']);
function words(value) {
  return clean(value).toLowerCase().normalize('NFKD').replace(/\p{Mark}/gu,'').match(/[a-z0-9]+/g)
    ?.filter(word => !ignored.has(word)).map(word => word.replace(/(cookie|brownie|muffin|cupcake|cake|roll|bar|crinkle|pancake|snowflake|scone|waffle|pie)s$/, '$1')) ?? [];
}

function rank(title, query) {
  const wanted = words(query);
  const found = words(title);
  if (!wanted.length || !wanted.every(word => found.includes(word))) return 0;
  return 100 - Math.min(80, Math.abs(found.length - wanted.length) * 5) + (found.join(' ') === wanted.join(' ') ? 20 : 0);
}

async function request(url, host) {
  for (let redirect = 0; redirect < 3; redirect++) {
    if (!trusted(url, host)) throw new Error('Unexpected recipe address');
    const response = await fetch(url, {redirect:'manual', signal:AbortSignal.timeout(4500)});
    if (response.status >= 300 && response.status < 400 && response.headers.has('location')) {
      url = new URL(response.headers.get('location'), url).href;
      continue;
    }
    if (!response.ok) throw new Error('Recipe site returned ' + response.status);
    return response.text();
  }
  throw new Error('Too many redirects');
}

function schemaRecipes(html) {
  const recipes = [];
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(visit);
    if ([node['@type']].flat().includes('Recipe')) recipes.push(node);
    visit(node['@graph']);
    visit(node.mainEntity);
  }
  for (const match of html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi)) {
    try { visit(JSON.parse(match[1].trim())); } catch {}
  }
  return recipes;
}

function steps(value) {
  if (typeof value === 'string') return value.split(/<\/(?:li|p)>|<br\s*\/?>|\r?\n/gi).map(clean).filter(Boolean);
  if (Array.isArray(value)) return value.flatMap(steps);
  if (!value || typeof value !== 'object') return [];
  if (value.itemListElement) {
    const items = steps(value.itemListElement);
    return items.length ? [{title:clean(value.name), items}] : [];
  }
  return steps(value.text ?? value.name);
}

function searchLinks(html, host) {
  const links = [];
  for (const match of html.matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a\s*>/gi)) {
    if (match[2].startsWith('#')) continue;
    const url = trusted(clean(match[2]), host);
    if (!url || !/^\/[a-z0-9][a-z0-9/-]*\/?$/i.test(new URL(url).pathname) || /\/(?:category|tag|page|author|blog|wp-json|wp-content)\//i.test(new URL(url).pathname)) continue;
    const title = clean(match[3]);
    if (title) links.push({url, title});
  }
  return links;
}

const crinkles = {
  'sallysbakingaddiction.com': {title:'Double Chocolate Crinkle Cookies', slug:'double-chocolate-crinkle-cookies'},
  'preppykitchen.com': {title:'Chocolate Crinkle Cookies', slug:'chocolate-crinkle-cookies'}
};

async function findAt(source, query, state) {
  const {host, name} = source;
  const tried = new Set();
  const curated = crinkles[host];
  const known = curated && rank(curated.title, query) ? [{title:curated.title, url:'https://' + host + '/' + curated.slug + '/'}] : [];
  async function scan(candidates) {
    const ranked = candidates.map(item => ({url:trusted(item.url, host), rating:rank(item.title, query)}))
      .filter(item => item.url && item.rating).sort((a,b) => b.rating - a.rating);
    const selected = [];
    for (const item of ranked) {
      if (tried.has(item.url)) continue;
      tried.add(item.url);
      selected.push(item);
      if (selected.length === 4) break;
    }
    const results = await Promise.all(selected.map(async ({url}) => {
      try {
        const html = await request(url, host);
        for (const data of schemaRecipes(html)) {
          if (!rank(data.name, query)) continue;
          const ingredients = Array.isArray(data.recipeIngredient) ? data.recipeIngredient.map(clean).filter(Boolean) : [];
          const instructions = steps(data.recipeInstructions);
          if (!ingredients.length || !instructions.length) continue;
          return {name:clean(data.name), ingredients, instructions, url, source:name,
            yield:clean([data.recipeYield].flat().filter(Boolean).at(-1)),
            prep:clean(data.prepTime), cook:clean(data.cookTime), total:clean(data.totalTime)};
        }
      } catch { state.unavailable.add(name); }
      return null;
    }));
    return results.find(Boolean);
  }
  const searchTerm = encodeURIComponent(words(query).join(' '));
  const searches = [
    request('https://' + host + '/wp-json/wp/v2/search?subtype=post&per_page=12&search=' + searchTerm, host).then(JSON.parse).then(data => {
      if (!Array.isArray(data)) throw new Error('Unexpected search response');
      return data;
    }),
    request('https://' + host + '/?s=' + searchTerm, host).then(html => searchLinks(html, host))
  ];
  const outcomes = await Promise.allSettled(searches);
  if (outcomes.every(outcome => outcome.status === 'rejected')) state.unavailable.add(name);
  const result = await scan([...known, ...outcomes.flatMap(outcome => outcome.status === 'fulfilled' ? outcome.value : [])]);
  if (result) return result;
  return null;
}

async function recipeSearch(query, orderedSources) {
  const state = {unavailable:new Set()};
  let recipe;
  let matchedQuery = query;
  const alternatives = [query];
  if (/(?:snowflake)/i.test(query) && /\bchocolate\b/i.test(query) && /\bcookies?\b/i.test(query)) {
    alternatives.push(query.replace(/snowflake/gi, 'crinkle'));
  }
  for (const term of alternatives) {
    for (const source of orderedSources) {
      recipe = await findAt(source, term, state);
      if (recipe) {
        matchedQuery = term;
        break;
      }
    }
    if (recipe) break;
  }
  return {recipe:recipe ?? null, matchedQuery, unavailable:[...state.unavailable]};
}

function json(data, status = 200) {
  return Response.json(data, {status, headers:{'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff'}});
}

export default {
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method !== 'GET') return new Response('Method not allowed', {status:405});
    if (url.pathname === '/health') return new Response('OK');
    if (url.pathname === '/') return new Response(page, {headers:{'Content-Type':'text/html; charset=utf-8', 'X-Content-Type-Options':'nosniff'}});
    if (url.pathname !== '/api/search') return new Response('Not found', {status:404});
    const query = (url.searchParams.get('q') ?? '').trim();
    if (!query || query.length > 100 || !words(query).length) return json({error:'Enter a recipe name up to 100 characters.'}, 400);
    return json(await recipeSearch(query, prioritizedSources(url.searchParams.get('order'))));
  }
};
