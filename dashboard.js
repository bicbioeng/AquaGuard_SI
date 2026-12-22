
'use strict';
const $ = id => document.getElementById(id);
let generation=0, activeController;
const field = $('zip');
const audienceRoles=['resident','farmer','healthcare'];
/* COMMUNITY_REGISTRY_START */
const communityRegistry=/* REGISTRY_JSON */;
/* COMMUNITY_REGISTRY_END */
/* AGENT_CORPUS_START */
const agentCards=/* EVIDENCE_JSON */;
/* AGENT_CORPUS_END */
function showAudience(role){
 if(!audienceRoles.includes(role))return false;
 for(const key of audienceRoles){
  $('role-'+key).setAttribute('aria-pressed',String(key===role));
  $('guidance-'+key).hidden=key!==role;
 }
 return true;
}
for(const role of audienceRoles)$('role-'+role).addEventListener('click',()=>showAudience(role));
showAudience('resident');
for(const zip of Object.keys(communityRegistry))$('example-'+(zip==='54216'?'zip':zip)).addEventListener('click',()=>{field.value=zip;$('zip-form').requestSubmit();});
function normalizeZIP(value){const z=String(value).trim();return /^\d{5}$/.test(z)?z:null}
function pick(obj,keys){if(!obj || typeof obj!=='object')return undefined;const normalized=Object.fromEntries(Object.entries(obj).map(([k,v])=>[k.replace(/[^a-z0-9]/gi,'').toLowerCase(),v]));for(const key of keys){if(Object.hasOwn(normalized,key))return normalized[key]}}
function parseSystems(data,zip){
 const root=data?.Results??data?.results??data;
 if(!root||typeof root!=='object'||pick(root,['error','errormessage']))return {status:'unavailable',names:[]};
 const raw=pick(root,['systems','watersystems','publicwatersystems','pws','facilities']);
 if(!Array.isArray(raw))return {status:'unavailable',names:[]};
 if(!raw.length)return {status:'empty',names:[]};
 const names=[];
 for(const row of raw){
  const n=pick(row,['pwsname','watersystemname','systemname','facilityname']);
  const served=pick(row,['zipcodesserved','zipcodes','zipcodeserved']);
  // Only display rows that explicitly match the submitted ZIP in the response.
  if(typeof n==='string'&&n.trim()&&served!=null&&String(served).split(/[^0-9]+/).includes(zip))names.push(n.trim());
 }
 return names.length?{status:'ok',names:[...new Set(names)].sort()}:{status:'unavailable',names:[]};
}
/* AGENT_ROUTER_START */
/* Offline evidence retrieval. No remote model, no generated medical or laboratory claims. */
function agentTokens(input){
 const stop=new Set('a an the of in to for from and or is are was were it this that my me our about how what which where can could do does did i you please show tell give have has with on at your'.split(' '));
 return String(input).toLowerCase().replace(/tet\s*\(w\)/g,'tetw').replace(/erm\s*\(b\)/g,'ermb').replace(/tet\s*\(m\)/g,'tetm').match(/[a-z0-9]+/g)?.filter(t=>!stop.has(t))||[];
}
function cosineTFIDF(query,cards){
 const docs=cards.map(c=>agentTokens(c.title+' '+c.keywords+' '+c.keywords+' '+c.body));
 const df=new Map();for(const doc of docs)for(const term of new Set(doc))df.set(term,(df.get(term)||0)+1);
 function vector(tokens){const v=new Map();for(const t of tokens)v.set(t,(v.get(t)||0)+1);for(const [t,n] of v)v.set(t,(1+Math.log(n))*(1+Math.log((docs.length+1)/((df.get(t)||0)+1))));return v}
 const q=vector(agentTokens(query));const norm=v=>Math.sqrt([...v.values()].reduce((s,n)=>s+n*n,0));
 const qn=norm(q);
 return cards.map((card,i)=>{const d=vector(docs[i]);let dot=0;for(const [t,n] of q)dot+=n*(d.get(t)||0);return {card,score:qn&&norm(d)?dot/(qn*norm(d)):0}}).sort((a,b)=>b.score-a.score);
}
function searchEvidence(query,zip,registry,cards){
 const q=String(query).trim().slice(0,400), region=registry[zip]?.region, tokens=agentTokens(q);
 const has=(...terms)=>terms.some(t=>tokens.includes(t));
 const definition=/\b(what (?:is|are)|define|meaning|explain|how does)\b/i.test(q);
 const result=(title,body,sources=[])=>({title,body,sources});
 if(!q)return result('Ask AquaGuard','Enter a question about AMR, measured markers, LOF scores or a community recommendation.');
 const mentioned=q.match(/\b\d{5}\b/g)||[];
 if(mentioned.some(z=>z!==zip))return result('Choose the ZIP first','Use the ZIP search to select the community you are asking about. Then ask your question again.');
 if(has('safe','unsafe','drink','drinking','tap','boil','contaminated','contamination','potable','diagnose','treatment','prescribe','limit','limits'))return cards.find(c=>c.topic==='safety');
 if(has('tetm','bla','meca','ndm','kpc','vanA'.toLowerCase()))return result('Marker not verified in this view','This marker is not included in the verified regional laboratory summary. Do not infer its presence or absence from other markers or LOF scores.');
 const wiMarker=has('qnra','sul1','inti1','ermb','erm','tetw'),ohMarker=has('esbl','vre','enterococcus');
 if((wiMarker&&region!=='kewaunee')||(ohMarker&&region!=='eastfork'))return result('We don’t have that marker result for this community','Try another study region. We won’t substitute another region’s measurements for yours.');
 const audience=has('farmer','farmers','farm','livestock','manure','runoff')?'farmer':has('healthcare','clinician','doctor','physician','nurse','hospital')?'healthcare':has('resident','residents','household','family','well','wells')?'resident':null;
 if(audience)return cards.find(c=>c.topic===audience);
 let pool=cards.filter(c=>c.region==='general'||c.region===region);
 if(wiMarker||ohMarker)pool=pool.filter(c=>c.topic==='marker');
 else if(has('lof','outlier','anomaly','anomalies','score','scores')&&(!definition||has('median','regional','threshold','value','values'))) {
   if(!region)return result('No verified regional LOF score','Select a supported ZIP to see whether a historical regional model result is available. LOF measures environmental anomalies, not AMR.');
   pool=pool.filter(c=>c.region===region&&c.topic==='lof');
 }else if(has('regional','local','nearby','zip','county','watershed','lab','results','measured','markers','values','data','evidence')&&!has('definition','meaning')){
   if(!region)return result('No verified regional AMR evidence',zip?'No archived AMR laboratory measurements are matched to this ZIP. This does not mean AMR is absent.':'Select a supported ZIP to retrieve the regional study and laboratory results.');
   pool=pool.filter(c=>c.region===region&&c.topic==='regional');
 }else if(has('median'))pool=pool.filter(c=>c.topic==='median');
 else if(definition&&has('lof','outlier','anomaly','anomalies'))pool=pool.filter(c=>c.topic==='model');
 else if(definition&&has('amr','arg','abundance','resistance'))pool=pool.filter(c=>c.topic==='definition');
 const hit=cosineTFIDF(q,pool)[0];
 if(!hit||hit.score<0.14)return result('I couldn’t find that in our sources','Try a measured marker name, “regional AMR evidence,” “median LOF score,” or a question about recommendations for residents, farmers or healthcare professionals.');
 return hit.card;
}
let agentZIP=null;
function setAgentContext(zip,community){
 agentZIP=zip;
 $('agent-context').textContent=community?'Showing study evidence for ZIP '+zip+' · '+community.label+' (historical region)':zip?'ZIP '+zip+' · no verified regional study':'Choose a ZIP for regional answers';
 $('agent-answer').hidden=true;
 $('agent-answer-title').textContent='';
 $('agent-answer-text').textContent='';
 $('agent-answer-sources').replaceChildren();
}
function showAgentAnswer(){
 const answer=searchEvidence($('agent-query').value,agentZIP,communityRegistry,agentCards);
 $('agent-answer-title').textContent=answer.title;
 $('agent-answer-text').textContent=answer.body;
 const list=$('agent-answer-sources');list.replaceChildren();
 for(const src of answer.sources||[]){
   const li=document.createElement('li'),link=document.createElement('a');
   link.textContent=src.label;link.setAttribute('href',src.url);link.setAttribute('target','_blank');link.setAttribute('rel','noopener noreferrer');li.appendChild(link);list.appendChild(li);
 }
 list.hidden=!answer.sources?.length;$('agent-answer').hidden=false;
}
$('agent-form').addEventListener('submit',event=>{event.preventDefault();showAgentAnswer();});
for(const [id,query] of [['agent-example-amr','Regional AMR evidence and lab results'],['agent-example-lof','Median LOF score'],['agent-example-action','Recommendations for rural residents']])$(id).addEventListener('click',()=>{$('agent-query').value=query;showAgentAnswer();});
/* AGENT_ROUTER_END */
// Curated community associations to broad study regions, never ZIP-level laboratory records.
function showAMREvidence(zip){
 const community=Object.hasOwn(communityRegistry,zip)?communityRegistry[zip]:null;
 const hasCountyEvidence=community?.region==='kewaunee';
 const hasEastFork=community?.region==='eastfork';
 $('guidance-evidence-context').textContent=hasCountyEvidence?'Historical county AMR evidence helps us understand the issue, but it cannot tell us whether water is contaminated today. Here are some steps you can take.':hasEastFork?'The watershed study found resistant bacteria in some samples. It cannot tell us what is in your water today. Here are some practical steps.':'We don’t have AMR measurements for this ZIP yet, but the following advice and official resources may still be useful.';
 for(const role of audienceRoles){
  $('local-'+role+'-resource').hidden=!hasCountyEvidence;
  $('ohio-'+role+'-resource').hidden=!hasEastFork;
 }
 $('county-evidence').hidden=!hasCountyEvidence;
 $('eastfork-evidence').hidden=!hasEastFork;
 $('no-county-evidence').hidden=Boolean(community);
 $('lof-reference-wi').hidden=!hasCountyEvidence;
 $('lof-reference-oh').hidden=!hasEastFork;
 $('lof-reference-unknown').hidden=Boolean(community);
 setAgentContext(zip,community);
 if(hasCountyEvidence)$('kewaunee-geography').setAttribute('href',community.geography_source);
 if(hasEastFork)$('eastfork-geography').setAttribute('href',community.watershed_source);
 return community;
}
// Local coverage is supported only for our audited demonstration community;
 // it remains distinct from AMR presence and national model validation.
function showLocalCoverage(zip){
 const covered=zip==='54216';
 $('kewaunee-local-coverage').hidden=!covered;
 $('general-local-coverage').hidden=covered;
}
function clearSystems(){
 $('systems').replaceChildren();$('systems').hidden=true;$('system-note').hidden=true;
}
function displayLookup(result){
 clearSystems();const label=$('lookup-status');
 if(result.status==='ok'){
  label.textContent='Public water systems with ZIP match in the EPA response:';
  for(const name of result.names.slice(0,10)){const li=document.createElement('li');li.textContent=name;$('systems').appendChild(li)}
  $('systems').hidden=false;$('system-note').hidden=false;
 } else if(result.status==='empty')label.textContent='No systems were returned by this lookup. This does not mean there are no public water systems here. Use the official EPA search below.';
 else label.textContent='Live EPA results could not be verified here. Open the official EPA search below for local water information.';
}
async function lookup(zip,signal,fetcher=fetch){
 try{
  const url=new URL('https://echodata.epa.gov/echo/sdw_rest_services.get_systems');
  url.search=new URLSearchParams({output:'JSON',p_zip:zip,responseset:'10'});
  const response=await fetcher(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
  if(!response.ok)throw new Error('EPA request failed');
  return parseSystems(await response.json(),zip);
 }catch(_){return {status:'unavailable',names:[]}}
}
$('zip-form').addEventListener('submit',async event=>{
 event.preventDefault();const run=++generation;
 if(activeController)activeController.abort();
 const zip=normalizeZIP(field.value);clearSystems();
 if(!zip){showAMREvidence(null);showLocalCoverage(null);$('results').hidden=true;$('error').textContent='Enter a valid five-digit U.S. ZIP code.';$('error').hidden=false;field.setAttribute('aria-invalid','true');field.focus();return}
 $('error').hidden=true;field.removeAttribute('aria-invalid');
 const community=showAMREvidence(zip);
 showLocalCoverage(zip);
 $('result-heading').textContent='Information for ZIP '+zip+(community?' · '+community.label:'');
 $('epa-zip').textContent=zip;$('results').hidden=false;
 $('lookup-status').textContent='Checking EPA public water-system information…';
 activeController=new AbortController();const controller=activeController;
 const timeout=setTimeout(()=>controller.abort(),7000);
 const result=await lookup(zip,controller.signal);clearTimeout(timeout);
 if(run===generation)displayLookup(result);
});
