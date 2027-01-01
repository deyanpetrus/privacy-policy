/* LifeDashPro Web 2.0 look: dark by default, light on request. */
(function(){
 'use strict';
 var KEY='lifedash_web_neo_theme',root=document.documentElement,mode='dark';
 try{if(localStorage.getItem(KEY)==='light')mode='light'}catch(_){}
 function apply(){root.setAttribute('data-ld-theme',mode);root.style.colorScheme=mode;
  var m=document.querySelector('meta[name="theme-color"]');if(m)m.content=mode==='dark'?'#05061c':'#eef1ff'}
 window.LDPNeoTheme=Object.freeze({toggle:function(){mode=mode==='dark'?'light':'dark';try{localStorage.setItem(KEY,mode)}catch(_){}apply();document.dispatchEvent(new CustomEvent('neo:theme'))},mode:function(){return mode}});
 apply();
})();
