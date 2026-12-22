const fs=require('fs'), vm=require('vm'), assert=require('assert/strict');
const html=fs.readFileSync(process.argv[2]||'index.html','utf8');
const code=html.match(/<script>([\s\S]*?)<\/script>/)[1];
class El{
 constructor(){this.hidden=false;this.value='';this.textContent='';this.children=[];this.attrs={}}
 addEventListener(kind,cb){this[kind]=cb}
 replaceChildren(){this.children=[]}
 appendChild(e){this.children.push(e)}
 setAttribute(k,v){this.attrs[k]=v}
 removeAttribute(k){delete this.attrs[k]}
 focus(){this.focused=true}
 requestSubmit(){this.pending=this.submit({preventDefault(){}})}
}
const nodes={};
const document={getElementById:id=>nodes[id]??(nodes[id]=new El()),createElement:()=>new El()};
let next=[];const calls=[];
const f=async(url,config)=>{calls.push({url:String(url),config});if(!next.length)throw Error('No mock');return await next.shift()()};
const ctx=vm.createContext({document,fetch:f,URL,URLSearchParams,AbortController,console,setTimeout,clearTimeout});
vm.runInContext(code,ctx);
const submit=()=>nodes['zip-form'].submit({preventDefault(){}});
const response=(data,ok=true)=>()=>Promise.resolve({ok,json:async()=>data});
const plain=x=>JSON.parse(JSON.stringify(x));
(async()=>{
 for(const [value,want] of [['20148','20148'],['00501','00501'],[' 20148 ','20148'],['2014',null],['123456',null],['12abc',null],['',null]]){
  ctx.val=value; assert.equal(vm.runInContext('normalizeZIP(val)',ctx),want);
 }
 nodes.zip.value='abc';await submit();assert.equal(nodes.results.hidden,true);assert.equal(nodes.error.hidden,false);assert.equal(calls.length,0);
 nodes.zip.value='20148';next.push(response({Results:{Error:{ErrorMessage:'Rate limit'}}}));await submit();
 assert.equal(nodes['result-heading'].textContent,'Information for ZIP 20148');assert.equal(nodes.results.hidden,false);assert.match(nodes['lookup-status'].textContent,/could not be verified/);
 assert.match(calls[0].url,/p_zip=20148/);assert.equal(calls[0].config.credentials,'omit');
 nodes.zip.value='00501';next.push(response({Results:{Systems:[{PWSName:'Mock Example System',ZipCodesServed:'00501, 00544'},{PWSName:'Unmatched system',ZipCodesServed:'12345'},{PWSName:'Unknown service area'}]}}));await submit();
 assert.equal(nodes['epa-zip'].textContent,'00501');assert.equal(nodes.systems.children.length,1);assert.equal(nodes.systems.children[0].textContent,'Mock Example System');assert.equal(nodes.systems.hidden,false);assert.equal(nodes['system-note'].hidden,false);
 nodes.zip.value='20148';next.push(response({Results:{Systems:[]}}));await submit();assert.match(nodes['lookup-status'].textContent,/No systems were returned/);assert.equal(nodes.systems.hidden,true);
 nodes.zip.value='20148';next.push(response({Results:{Systems:[{PWSName:'No ZIP'}]}}));await submit();assert.match(nodes['lookup-status'].textContent,/could not be verified/);
 nodes.zip.value='20148';next.push(()=>Promise.reject(Error('Network error')));await submit();assert.match(nodes['lookup-status'].textContent,/could not be verified/);
 nodes.zip.value='20148';next.push(response({Results:{Systems:[]}},false));await submit();assert.match(nodes['lookup-status'].textContent,/could not be verified/);
 let release;nodes.zip.value='20148';next.push(()=>new Promise(resolve=>{release=resolve}));const old=submit();nodes.zip.value='00501';next.push(response({Results:{Systems:[]}}));await submit();release({ok:true,json:async()=>({Results:{Systems:[{PWSName:'Stale',ZipCodesServed:'20148'}]}})});await old;assert.equal(nodes['epa-zip'].textContent,'00501');assert.equal(nodes.systems.hidden,true);assert.match(nodes['lookup-status'].textContent,/No systems were returned/);
 // Verify the actual source-backed Kewaunee evidence appears even when EPA is offline.
 next.push(()=>Promise.reject(Error('Offline')));nodes['example-zip'].click();await nodes['zip-form'].pending;
 assert.equal(nodes.zip.value,'54216');
 assert.equal(nodes['result-heading'].textContent,'Information for ZIP 54216 · Kewaunee, WI');
 assert.equal(nodes['county-evidence'].hidden,false);assert.equal(nodes['no-county-evidence'].hidden,true);
 assert.equal(nodes['epa-zip'].textContent,'54216');
 assert.equal(nodes['kewaunee-local-coverage'].hidden,false);assert.equal(nodes['general-local-coverage'].hidden,true);
 assert.match(nodes['lookup-status'].textContent,/could not be verified/);
 assert.doesNotMatch(html,/Sampled county site-date records/);
 assert.doesNotMatch(html,/County surface-water sites/);
 assert.match(html,/101 surface-water and 93 sediment samples in the full study/);
 assert.doesNotMatch(html,/Source-verified historical (?:watershed )?evidence/);
 assert.match(html,/<details><summary>Study sources<\/summary>/);
 assert.match(html,/Source: Beattie et al/);
 assert.match(html,/10–100 times/);assert.match(html,/ZIP-specific status: Unknown/);
 // Source-grounded study comparisons, not invented individual thresholds.
 assert.match(html,/p &lt; 0\.01/);
 for(const marker of ['qnrA','sul1','intI1','erm(B)','tet(W)'])assert.ok(html.includes('<i>'+marker+'</i>'));
 assert.match(html,/Class 1 integron marker associated with gene mobility/);
 assert.match(html,/id="marker-values-table"/);assert.match(html,/Middle 50%/);assert.match(html,/92\/93<\/strong><span class="marker-desc">quantified/);assert.match(html,/not a recommended safe range/);
 assert.match(html,/Local AMR anomaly:<\/strong> Not assessed/);
 assert.match(html,/do not list a maximum contaminant level for these individual markers/);
 assert.match(html,/not an individual gene concentration, a safety threshold/);
 assert.match(html,/15 below detection/);
 assert.ok(html.includes('https://www.epa.gov/ground-water-and-drinking-water/national-primary-drinking-water-regulations'));

 assert.match(html,/10\.1093\/femsec\/fiy131/);
 // National, precomputed model validation is deliberately separate from local AMR evidence.
 assert.match(html,/<article class="card" id="environmental-validation"/);
 assert.match(html,/<strong class="metric" id="ai-headline">84\.7%<\/strong>/);
 assert.match(html,/ZIP-specific result: Not assessed/);
 assert.match(html,/Independent of your ZIP code/);
 const resultMarkup=html.split('<section class="results"')[1].split('</section>')[0];
 assert.ok(!resultMarkup.includes('84.7%'));
 assert.ok(!resultMarkup.includes('id="ai-model-performance"'));
 assert.ok(!resultMarkup.includes('id="ai-comparison-table"'));
 assert.match(html,/<details class="card model-performance" id="ai-model-performance">/);
 assert.ok(html.indexOf('id="ai-model-performance"')>html.indexOf('</section>'));
 assert.match(resultMarkup,/Local environmental measurements/);
 assert.match(html,/Not an AMR result or water-safety rating/);
 assert.match(html,/Original records do not have verified anomaly labels/);
 assert.match(html,/No measured AMR outcome was used to train either model/);
 assert.match(html,/trained LOF model is not running a ZIP-specific prediction here/);
 assert.ok(html.indexOf('id="environmental-validation"')>html.indexOf('id="no-county-evidence"'));
 assert.ok(html.indexOf('id="environmental-validation"')>html.indexOf('id="prevention-card"'));

 // Role choices are mutually exclusive, work offline, and do not modify evidence or call EPA.
 const beforeRoleCalls=calls.length;
 const roles=['resident','farmer','healthcare'];
 const assertRole=role=>{
  for(const key of roles){
   assert.equal(nodes['guidance-'+key].hidden,key!==role);
   assert.equal(nodes['role-'+key].attrs['aria-pressed'],String(key===role));
  }
 };
 assertRole('resident');
 for(const role of roles)assert.equal(nodes['local-'+role+'-resource'].hidden,false);
 assert.match(nodes['guidance-evidence-context'].textContent,/Historical county AMR evidence/);
 for(const role of ['farmer','healthcare','resident','farmer']){
  nodes['role-'+role].click();assertRole(role);
  assert.equal(nodes['county-evidence'].hidden,false);
 }
 assert.equal(calls.length,beforeRoleCalls);
 assert.match(html,/Test private well water annually/);
 assert.match(html,/Use animal antibiotics responsibly/);
 assert.match(html,/Promote antibiotic stewardship/);
 assert.match(html,/General prevention guidance/);
 assert.match(html,/cannot determine patient treatment or confirm whether drinking water is safe/);
 for(const source of [
  'cdc.gov/drinking-water/safety/guidelines-for-testing-well-water.html',
  'cdc.gov/antimicrobial-resistance/prevention/animals.html',
  'epa.gov/nps/nonpoint-source-agriculture',
  'cdc.gov/antibiotic-use/hcp/core-elements/',
  'kewauneeco.org/departments/public-health/environmental-health/well-water-testing/',
  'kewauneeco.org/departments/land-water-conservation/general-information/services/',
  'kewauneeco.org/departments/public-health/environmental-health/',
  'dnr.wisconsin.gov/topic/labCert/privateWellTesting'
 ])assert.ok(html.includes(source));

 // All six verified communities, correct regional evidence, and cross-region resource clearing.
 const coverage=JSON.parse(fs.readFileSync(require('path').join(__dirname,'dashboard_data.json'),'utf8')).registry;
 for(const [zip,entry] of Object.entries(coverage.communities)){
  next.push(()=>Promise.reject(Error('Offline')));
  nodes['example-'+(zip==='54216'?'zip':zip)].click();await nodes['zip-form'].pending;
  const east=entry.region==='eastfork',wi=entry.region==='kewaunee';
  assert.equal(nodes.zip.value,zip);
  assert.equal(nodes['result-heading'].textContent,'Information for ZIP '+zip+' · '+entry.label);
  assert.equal(nodes['county-evidence'].hidden,!wi);assert.equal(nodes['eastfork-evidence'].hidden,!east);
  assert.equal(nodes['no-county-evidence'].hidden,true);
  assert.equal(nodes['kewaunee-local-coverage'].hidden,zip!=='54216');
  for(const role of roles){
   nodes['role-'+role].click();assertRole(role);
   assert.equal(nodes['local-'+role+'-resource'].hidden,!wi);
   assert.equal(nodes['ohio-'+role+'-resource'].hidden,!east);
  }
  if(east)assert.equal(nodes['eastfork-geography'].attrs.href,entry.watershed_source);
  if(wi)assert.equal(nodes['kewaunee-geography'].attrs.href,entry.geography_source);
 }
 assertRole('healthcare');nodes['role-farmer'].click();
 nodes.zip.value='20148';next.push(response({Results:{Systems:[]}}));await submit();
 assert.equal(nodes['county-evidence'].hidden,true);assert.equal(nodes['eastfork-evidence'].hidden,true);assert.equal(nodes['no-county-evidence'].hidden,false);assert.equal(nodes['kewaunee-local-coverage'].hidden,true);assert.equal(nodes['general-local-coverage'].hidden,false);for(const role of roles){assert.equal(nodes['local-'+role+'-resource'].hidden,true);assert.equal(nodes['ohio-'+role+'-resource'].hidden,true);}assert.match(nodes['guidance-evidence-context'].textContent,/We don’t have AMR measurements for this ZIP/);assertRole('farmer');nodes['role-healthcare'].click();assertRole('healthcare');
 nodes.zip.value='54216';next.push(response({Results:{Systems:[]}}));await submit();nodes.zip.value='abc';await submit();
 assert.equal(nodes.results.hidden,true);assert.equal(nodes['county-evidence'].hidden,true);assert.equal(nodes['eastfork-evidence'].hidden,true);assert.equal(nodes['kewaunee-local-coverage'].hidden,true);
 for(const role of roles){assert.equal(nodes['local-'+role+'-resource'].hidden,true);assert.equal(nodes['ohio-'+role+'-resource'].hidden,true);}
 assert.match(html,/No verified local data/);assert.match(html,/does not mean AMR is absent/);assert.match(html,/https:\/\/mywaterway\.epa\.gov\/community/);
 console.log('PASS: 7 ZIP format cases; ZIP submission; EPA rate-limit, matching mock response, empty response, missing ZIP, network failure, HTTP error, stale-response suppression; AMR unknown and official fallback text; Kewaunee 54216 historical evidence in offline mode, source numbers, county-vs-ZIP scope, clearing on unmatched ZIP and invalid entry; all three role toggles, offline guidance, non-mutation of AMR evidence, persistence across searches, official source and safety-scope text; verified marker names, below-detection counts, source provenance, reported ratio/significance, no fabricated local AMR anomaly or regulatory threshold; national model validation only in the separate collapsed research section outside ZIP results, no ZIP-specific scoring or AMR accuracy claims; six example ZIP buttons, regional evidence and role resources, cross-region and unknown/invalid clearing, 54216-only historical environmental pilot.');
})().catch(e=>{console.error(e);process.exitCode=1});
