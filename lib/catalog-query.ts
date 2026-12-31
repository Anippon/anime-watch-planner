// Local catalogue query: merge only compatible, exact external identifiers.
// Keep unknown vote counts unknown; older cache versions stored followers in votes.
import type { CatalogFilters, CatalogFormat, CatalogStatus } from "./catalog";
import { genreOf } from "./catalog-genres";
import { catalogWhere } from "./catalog-record";
type LocalQuery = CatalogFilters & { q:string; format:CatalogFormat; status:CatalogStatus; page:number; provider?:string };
const compatible = (a:string,b:string) => `(${a}.mal IS NULL OR ${b}.mal IS NULL OR ${a}.mal=${b}.mal) AND (${a}.ani IS NULL OR ${b}.ani IS NULL OR ${a}.ani=${b}.ani)`;
const metric = (field:string) => `json_extract(payload,'$.${field}')`;
const validVotes = `CASE WHEN ${metric("source")}='MyAnimeList' AND json_type(payload,'$.popularity') IS NOT NULL THEN ${metric("votes")} END`;
const followers = `CASE WHEN json_type(payload,'$.popularity') IS NULL THEN ${metric("votes")} ELSE ${metric("popularity")} END`;
const normalized = `json_set(payload,'$.votes',${validVotes},'$.popularity',${followers})`;
export function localCatalogQuery(q:LocalQuery, revision?:string, size=20) {
  const {criteria,params}=catalogWhere(q);
  const prefix:(string|number|null)[]=[];
  let cte = `WITH seen AS (SELECT key,mal,ani,title,search,format,status,${normalized} AS payload FROM catalog_seen WHERE json_valid(payload)), records AS (SELECT * FROM seen)`;
  if(revision){
    prefix.push(revision);
    // Indexed exact ID lookups; a conflicting MAL/AniList pair never joins.
    cte=`WITH base AS (SELECT * FROM offline_catalog WHERE revision=? AND json_valid(payload)),
      matched AS (SELECT b.*, COALESCE(
        (SELECT s.key FROM catalog_seen s WHERE s.mal=b.mal AND json_valid(s.payload) AND ${compatible("b","s")} ORDER BY s.key LIMIT 1),
        (SELECT s.key FROM catalog_seen s WHERE s.ani=b.ani AND json_valid(s.payload) AND ${compatible("b","s")} ORDER BY s.key LIMIT 1)
      ) AS seen_key FROM base b),
      records AS (
        SELECT b.key,b.mal,b.ani,b.title,b.search||char(10)||COALESCE(s.search,'' ) AS search,
          COALESCE(s.format,b.format) AS format,COALESCE(NULLIF(s.status,''),b.status) AS status,
          CASE WHEN s.key IS NULL THEN b.payload ELSE json_patch(b.payload,
            json_patch(s.payload,json_object(
              'malId',COALESCE(b.mal,s.mal),'anilistId',COALESCE(b.ani,s.ani),
              'cover',COALESCE(json_extract(s.payload,'$.cover'),json_extract(b.payload,'$.cover')),
              'year',COALESCE(json_extract(s.payload,'$.year'),json_extract(b.payload,'$.year')),
              'season',COALESCE(NULLIF(json_extract(s.payload,'$.season'),'UNDEFINED'),json_extract(b.payload,'$.season')),
              'format',COALESCE(s.format,b.format),'status',COALESCE(NULLIF(s.status,''),b.status)
            ))) END AS payload, s.payload AS observed
        FROM matched b LEFT JOIN catalog_seen s ON s.key=b.seen_key
        UNION ALL
        SELECT s.key,s.mal,s.ani,s.title,s.search,s.format,s.status,s.payload,s.payload
        FROM catalog_seen s WHERE json_valid(s.payload) AND NOT EXISTS (SELECT 1 FROM offline_catalog b WHERE b.revision=? AND b.mal=s.mal)
        AND NOT EXISTS (SELECT 1 FROM offline_catalog b WHERE b.revision=? AND b.ani=s.ani)
      ), seen AS (SELECT key,mal,ani,title,search,format,status,
        json_set(payload,'$.votes',CASE WHEN json_extract(observed,'$.source')='MyAnimeList' AND json_type(observed,'$.popularity') IS NOT NULL THEN json_extract(observed,'$.votes') END,
        '$.popularity',CASE WHEN json_type(observed,'$.popularity') IS NULL THEN json_extract(observed,'$.votes') ELSE json_extract(observed,'$.popularity') END) AS payload FROM records)`;
    prefix.push(revision,revision);
  }
  const year=`CAST(COALESCE(${metric("year")},substr(${metric("startDate")},1,4)) AS INTEGER)`;
  const month=`CAST(substr(${metric("startDate")},6,2) AS INTEGER)`;
  const season=`COALESCE(NULLIF(NULLIF(UPPER(${metric("season")}), 'UNDEFINED'),''), CASE WHEN ${month} BETWEEN 1 AND 3 THEN 'WINTER' WHEN ${month} BETWEEN 4 AND 6 THEN 'SPRING' WHEN ${month} BETWEEN 7 AND 9 THEN 'SUMMER' WHEN ${month} BETWEEN 10 AND 12 THEN 'FALL' END)`;
  if(q.year&&/^\d{4}$/.test(q.year)){criteria.push(year+"=?");params.push(Number(q.year));}
  if(q.season&&q.season!=="all"){criteria.push(season+"=?");params.push(q.season.toUpperCase());}
  // Nota mínima: solo la nota original de MyAnimeList, sin ponderar ni mezclar con otras fuentes.
  if(Number(q.minScore)>0){criteria.push(`${metric("source")}='MyAnimeList' AND CAST(${metric("score")} AS REAL)>=?`);params.push(Number(q.minScore));}
  if(Number(q.minVotes)>0){criteria.push(`CAST(${metric("votes")} AS INTEGER)>=?`);params.push(Number(q.minVotes));}
  const genre=genreOf(q.genre);
  if(genre){criteria.push(`EXISTS (SELECT 1 FROM json_each(payload,'$.genres') WHERE lower(value) IN (${genre.tags.map(()=>"?").join(",")}))`);params.push(...genre.tags);}
  if(q.studio?.trim()){criteria.push(`instr(lower(COALESCE(json_extract(payload,'$.studios'),'')),?)>0`);params.push(q.studio.trim().toLowerCase());}
  if(q.unscored)criteria.push(`COALESCE(CAST(${metric("score")} AS REAL),0)<=0`);
  if(q.library){
    // Identificadores exactos de la biblioteca; se filtra antes de paginar.
    const mal=(q.libraryMal??[]).filter(n=>Number.isSafeInteger(n)&&n>0).slice(0,400),ani=(q.libraryAni??[]).filter(n=>Number.isSafeInteger(n)&&n>0).slice(0,400);
    const inside=`(${mal.length?`mal IN (${mal.join(",")})`:"0"} OR ${ani.length?`ani IN (${ani.join(",")})`:"0"})`;
    criteria.push(q.library==="in"?inside:"NOT "+inside);
  }
  if(q.provider){criteria.push(metric("source")+"=?");params.push(q.provider);}
  const order=q.order==="score"?`CAST(${metric("score")} AS REAL) DESC,`:q.order==="popularity"?`CAST(${metric("votes")} AS INTEGER) DESC,`:q.order==="followers"?`CAST(${metric("popularity")} AS INTEGER) DESC,`:q.order==="date"?`${year} DESC,${metric("startDate")} DESC,`:"";
  return {sql:`${cte} SELECT payload FROM ${revision?"seen":"records"} ${criteria.length?"WHERE "+criteria.join(" AND "):""} ORDER BY ${order} title,key LIMIT ? OFFSET ?`,params:[...prefix,...params,size+1,(q.page-1)*size]};
}
