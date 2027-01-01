/* explore57 — the search engine behind XTT Search.
   Primary results: this local XTT index + DuckDuckGo Instant/related
   (merged in search.js). When that yields fewer than 3 results,
   search.js pulls more from a public engine (DuckDuckGo HTML via
   the Jina reader, then Bing RSS via AllOrigins) and labels it.
   It also sends anonymized topic signals to XTT.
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
/* explore57 index: XTT's own sites, searched locally. This is the
   results index for XTT Search — no encyclopedia in the results. */
var INDEX=[
 {title:"XTT",url:"https://xtt.one/",source:"xtt.one",text:"XTT home — Chat, Docs, Create, Search, Developer and Account. Free forever.",keys:"xtt home website mngamez"},
 {title:"XTTCHAT",url:"https://chat.xtt.one",source:"chat.xtt.one",text:"Chat with people on XTTCHAT.",keys:"xttchat chat message messages server friends"},
 {title:"XTTDOCS",url:"https://docs.xtt.one/index/",source:"docs.xtt.one",text:"XTT documentation and articles, including direct57.",keys:"xttdocs docs documentation articles direct57 guide help"},
 {title:"XTT Search",url:"https://search.xtt.one/",source:"search.xtt.one",text:"XTT's search engine and new-tab page. No sponsored results.",keys:"xtt search explore57 engine keyword pixie"},
 {title:"Pixie",url:"https://search.xtt.one/pixie/",source:"search.xtt.one",text:"Talk to Pixie, the tiny AI inside XTT Search.",keys:"pixie ai chat assistant fairy"},
 {title:"explore57",url:"https://xtt.one/explore57/",source:"xtt.one",text:"What's trending across XTT Search.",keys:"explore57 trending explore topics"},
 {title:"XTTPLAY",url:"https://xtt.one/play/",source:"xtt.one",text:"Free games, including community games and Scheduled Scrolling.",keys:"xttplay games play scheduled scrolling community"},
 {title:"Paper Clash",url:"https://xtt.one/games/paper-clash/",source:"xtt.one",text:"XTT's territory-claiming multiplayer game. Real players, no faces.",keys:"paper clash game multiplayer territory cube lite"},
 {title:"Paper.io",url:"https://xtt.one/games/paper-io/",source:"xtt.one",text:"The original Paper.io, preserved via the Internet Archive.",keys:"paper io game archive voodoo"},
 {title:"Scheduled Scrolling",url:"https://xtt.one/games/scheduled-scrolling/",source:"xtt.one",text:"Tap the good cards, dodge the alarms and guilt.",keys:"scheduled scrolling game cards"},
 {title:"XTT Download",url:"https://download.xtt.one/",source:"download.xtt.one",text:"Download the XTT Launcher, Paper Clash, XTT App and more.",keys:"download launcher apk exe windows android install paper clash lite app"},
 {title:"XTT Developer",url:"https://developer.xtt.one/",source:"developer.xtt.one",text:"The XTT developer portal. Registered developer account required.",keys:"developer portal api tools build"},
 {title:"XTT Account",url:"https://accounts.xtt.one/",source:"accounts.xtt.one",text:"Make a free XTT Account and sign in across XTT.",keys:"account sign in signup register login authorize"},
 {title:"XTTCREATE",url:"https://xtt.one/create",source:"xtt.one",text:"Video, photo, 3D and PCB creation. Coming soon.",keys:"xttcreate create video photo 3d pcb editor"},
 {title:"XTT on YouTube",url:"https://youtube.com/@xtt57",source:"youtube.com/@xtt57",text:"XTT's YouTube channel.",keys:"youtube xtt57 video channel"},
 {title:"MNGamez on YouTube",url:"https://youtube.com/@MNGamez",source:"youtube.com/@MNGamez",text:"MNGamez's personal YouTube channel.",keys:"mngamez youtube video channel music"}
];
function searchIndex(q,limit){
  var words=String(q||"").toLowerCase().replace(/[^a-z0-9 ]/g," ").split(/\s+/).filter(function(w){return w.length>=2;});
  if(!words.length)return[];
  var phrase=words.join(" ");
  return INDEX.map(function(e){
    var hay=(e.title+" "+e.keys+" "+e.text).toLowerCase(),score=0;
    if(hay.indexOf(phrase)!==-1)score+=10;
    words.forEach(function(w){
      if(e.title.toLowerCase().indexOf(w)!==-1)score+=5;
      if(e.keys.indexOf(w)!==-1)score+=3;
      else if(hay.indexOf(w)!==-1)score+=1;
    });
    return{title:e.title,url:e.url,source:e.source,text:e.text,score:score};
  }).filter(function(e){return e.score>0;})
    .sort(function(a,b){return b.score-a.score;}).slice(0,limit||8);
}

/* ---- public-engine fallback parsers (used only when explore57's
   own index + DDG Instant return fewer than 3 results) ---- */
function isWiki(url){return /(^|\.)wikipedia\.org/i.test(String(url||""));}
function cleanUrl(url){
  url=String(url||"").trim().replace(/&amp;/g,"&");
  var m=url.match(/[?&]uddg=([^&]+)/);
  if(m){try{url=decodeURIComponent(m[1]);}catch(e){}}
  if(url.indexOf("//")===0)url="https:"+url;
  return /^https?:\/\//i.test(url)&&!isWiki(url)?url:"";
}
function hostOf(url){var m=String(url||"").match(/^https?:\/\/([^\/]+)/i);return m?m[1].replace(/^www\./,""):"web";}
function dedupe(list,seen){
  seen=seen||{};var out=[];
  (list||[]).forEach(function(r){
    var url=cleanUrl(r&&r.url); if(!url||seen[url])return;
    seen[url]=1;
    out.push({title:String(r.title||hostOf(url)).trim(),text:String(r.text||"").trim(),
      url:url,source:r.source||hostOf(url),thumb:r.thumb||""});
  });
  return out;
}
/* Jina reader turns DDG HTML into markdown: [title](url) + snippet lines */
function parseDuckMarkdown(md,limit){
  var out=[],lines=String(md||"").split(/\n/),cur=null;
  function push(){if(cur&&cur.url)out.push(cur);cur=null;}
  lines.forEach(function(line){
    var m=line.match(/\[([^\]]{2,})\]\((https?:[^)\s]+)\)/);
    if(m){
      var url=cleanUrl(m[2]);
      if(url&&!/duckduckgo\.com/i.test(url)){push();cur={title:m[1].replace(/\*\*/g,""),url:url,text:""};}
      return;
    }
    var t=line.replace(/[#>*_`]/g,"").trim();
    if(cur&&t&&t.length>20&&cur.text.length<240&&!/^https?:/.test(t))
      cur.text=(cur.text?cur.text+" ":"")+t;
  });
  push();
  return dedupe(out).slice(0,limit||8);
}
/* Bing RSS (fetched through a CORS proxy) */
function parseBingRss(xml,limit){
  var out=[],items=String(xml||"").split(/<item>/i).slice(1);
  function tag(x,n){var m=x.match(new RegExp("<"+n+">([\\s\\S]*?)</"+n+">","i"));
    return m?m[1].replace(/<!\[CDATA\[|\]\]>/g,"").replace(/<[^>]+>/g,"")
      .replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'")
      .replace(/&lt;/g,"<").replace(/&gt;/g,">").trim():"";}
  items.forEach(function(it){
    var url=cleanUrl(tag(it,"link"));
    if(url)out.push({title:tag(it,"title"),text:tag(it,"description"),url:url});
  });
  return dedupe(out).slice(0,limit||8);
}
function needsFallback(count){return count<3;}
window.XTTExplore57={record:record,read:read,categorize:categorize,topics:topics,INDEX:INDEX,searchIndex:searchIndex,parseDuckMarkdown:parseDuckMarkdown,parseBingRss:parseBingRss,dedupe:dedupe,cleanUrl:cleanUrl,needsFallback:needsFallback};
if(typeof module!=="undefined")module.exports=window.XTTExplore57;
})();
