/* explore57 — XTT Search sends anonymized topic signals to XTT.
   Only categories + short topic words are stored, in a cookie shared
   across .xtt.one so xtt.one/explore57 can show what's trending.
   No account, no email, no full queries, no personal data. */
(function(){
"use strict";
var COOKIE="xtt_explore57", KEY="xttsearch.explore57.v1", MAX_AGE=60*60*24*30;
var CATS=[
 ["xtt",/\b(xtt|paper clash|pixie|mngamez|direct57)\b/i],
 ["games",/\b(game|games|gaming|minecraft|fortnite|roblox|paper\.io|play)\b/i],
 ["music",/\b(song|music|album|lyrics|spotify|artist|concert)\b/i],
 ["video",/\b(video|youtube|movie|film|anime|series|trailer)\b/i],
 ["tech",/\b(phone|iphone|android|computer|code|coding|javascript|python|ai|app|software|windows|linux)\b/i],
 ["news",/\b(news|today|election|president|war|weather)\b/i],
 ["science",/\b(space|planet|physics|chemistry|biology|science|nasa|moon|earth)\b/i],
 ["sports",/\b(football|soccer|basketball|tennis|sport|match|goal)\b/i],
 ["food",/\b(recipe|food|pizza|burger|cook|restaurant|cake)\b/i],
 ["travel",/\b(flight|hotel|travel|trip|bucharest|romania|city|map)\b/i],
 ["math",/^[\d\s+\-*/x×().=%^]+$|\b(calculate|percent|sqrt|equation)\b/i]
];
var STOP={what:1,when:1,where:1,who:1,why:1,how:1,the:1,and:1,for:1,with:1,does:1,did:1,are:1,was:1,were:1,this:1,that:1,from:1,into:1,about:1,search:1,please:1};
function categorize(q){q=String(q||"");for(var i=0;i<CATS.length;i++)if(CATS[i][1].test(q))return CATS[i][0];return "general";}
function topics(q){
  return String(q||"").toLowerCase().replace(/[^a-z0-9 ]/g," ").split(/\s+/)
   .filter(function(w){return w.length>=3&&w.length<=24&&!STOP[w]&&!/^\d+$/.test(w);}).slice(0,3);
}
function read(){
  var m=document.cookie.match(/(?:^|; )xtt_explore57=([^;]*)/);
  if(m){try{return JSON.parse(decodeURIComponent(m[1]));}catch(e){}}
  try{return JSON.parse(localStorage.getItem(KEY)||"null")||{cats:{},topics:{},total:0};}catch(e){return{cats:{},topics:{},total:0};}
}
function write(d){
  try{localStorage.setItem(KEY,JSON.stringify(d));}catch(e){}
  var host=location.hostname, dom=host.endsWith("xtt.one")?"; Domain=.xtt.one":"";
  var secure=location.protocol==="https:"?"; Secure":"";
  document.cookie=COOKIE+"="+encodeURIComponent(JSON.stringify(d))+"; Path=/; Max-Age="+MAX_AGE+"; SameSite=Lax"+dom+secure;
}
function prune(obj,max){var e=Object.keys(obj).map(function(k){return[k,obj[k]];}).sort(function(a,b){return b[1]-a[1];}).slice(0,max);var o={};e.forEach(function(x){o[x[0]]=x[1];});return o;}
function record(q){
  q=String(q||"").trim(); if(!q||q.length>120) return;
  if(/@|https?:|www\.|\d{6,}/.test(q)) return; /* never personal-looking */
  var d=read(), c=categorize(q);
  d.cats[c]=(d.cats[c]||0)+1;
  topics(q).forEach(function(t){d.topics[t]=(d.topics[t]||0)+1;});
  d.topics=prune(d.topics,24); d.total=(d.total||0)+1; d.updated=Date.now();
  write(d); return d;
}
window.XTTExplore57={record:record,read:read,categorize:categorize,topics:topics};
if(typeof module!=="undefined")module.exports=window.XTTExplore57;
})();
