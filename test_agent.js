const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
const html=fs.readFileSync(process.argv[2],'utf8');
const code=html.match(/<script>([\s\S]*?)<\/script>/)[1];
class El{
 constructor(){this.hidden=false;this.value='';this.textContent='';this.children=[];this.attrs={}}
 addEventListener(kind,cb){this[kind]=cb}
 replaceChildren(){this.children=[]}
 appendChild(e){this.children.push(e)}
 setAttribute(k,v){this.attrs[k]=v}
 removeAttribute(k){delete this.attrs[k]}
 focus(){}
 requestSubmit(){this.pending=this.submit({preventDefault(){}})}
}
const nodes={};let network=0;
const ctx=vm.createContext({document:{getElementById:id=>nodes[id]??(nodes[id]=new El()),createElement:()=>new El()},fetch:async()=>{network++;throw Error('offline')},URL,URLSearchParams,AbortController,console,setTimeout,clearTimeout});
vm.runInContext(code,ctx);
const query=q=>{ctx.document.getElementById('agent-query').value=q;nodes['agent-form'].submit({preventDefault(){}});return nodes['agent-answer-title'].textContent+' '+nodes['agent-answer-text'].textContent;};
const zip=async value=>{nodes.zip.value=value;await nodes['zip-form'].submit({preventDefault(){}})};
(async()=>{
 assert.match(query('What is AMR?'),/microorganisms can resist/);
 assert.match(query('Regional AMR evidence'),/Select a supported ZIP/);
 await zip('54216');assert.equal(nodes['agent-answer'].hidden,true);
 assert.equal(nodes['lof-reference-wi'].hidden,false);
 assert.equal(nodes['lof-reference-oh'].hidden,true);
 assert.match(nodes['agent-context'].textContent,/54216.*Kewaunee/);
 assert.match(query('Median LOF score'),/1\.205.*1\.258.*6\/13.*2000/);
 assert.match(query('qnrA lab results'),/151\.5.*92\/93/);
 assert.equal(nodes['agent-answer-sources'].children.length,2);
 assert.match(query('Regional AMR evidence and lab results'),/93 sampled.*19 sites.*qnrA: 151\.5/);
 assert.match(query('What is tetM?'),/not included/);
 assert.match(query('Is my well water safe?'),/cannot establish current household water safety/);
 assert.match(query('What should farmers do?'),/veterinarian/);
 assert.match(query('What is LOF?'),/Local Outlier Factor compares/);
 assert.match(query('qnrA in 45176'),/Choose the ZIP first/);
 assert.match(query('VRE'),/We don’t have that marker result/);
 nodes['agent-example-lof'].click();assert.match(nodes['agent-answer-text'].textContent,/1\.205/);
 await zip('54201');assert.equal(nodes['agent-answer'].hidden,true);assert.equal(nodes['lof-reference-wi'].hidden,false);
 assert.match(query('median LOF score'),/1\.205.*no paired or ZIP-specific/);
 await zip('45176');assert.equal(nodes['agent-answer'].hidden,true);
 assert.equal(nodes['lof-reference-wi'].hidden,true);assert.equal(nodes['lof-reference-oh'].hidden,false);
 assert.match(query('Median LOF score'),/No verified regional LOF median/);
 assert.match(query('Regional AMR evidence and lab results'),/185\/502.*47\/181/);
 assert.match(query('ESBL E. coli'),/185\/502.*317.*8 missing/);
 assert.match(query('VRE'),/47\/181.*134.*329 missing/);
 assert.match(query('qnrA'),/We don’t have that marker result/);
 await zip('20148');assert.equal(nodes['lof-reference-unknown'].hidden,false);
 assert.match(query('regional AMR evidence'),/No archived AMR laboratory/);
 assert.match(query('median LOF score'),/No verified regional LOF score/);
 assert.match(query('qnrA'),/We don’t have that marker result/);
 assert.match(query('asdfghjkl'),/I couldn’t find that in our sources/);
 await zip('bad');assert.equal(nodes['agent-answer'].hidden,true);
 assert.match(nodes['agent-context'].textContent,/Choose a ZIP for regional answers/);
 assert.match(query('regional AMR evidence'),/Select a supported ZIP/);
 assert.equal(network,4); // only ZIP submissions call the existing EPA lookup; the agent is offline
 assert.match(html,/<div class="search-grid">\s*<form id="zip-form"/);
 assert.match(html,/<strong>1\.205<\/strong><span>Median LOF score/);
 console.log('PASS: median LOF data provenance, regional/ZIP scoping, Wisconsin ARG and Ohio culture answers, unsupported and mismatched ZIP clearing, safety and role guidance, definition and no-match retrieval, offline operation, source links and search layout markup.');
})().catch(e=>{console.error(e);process.exitCode=1});
