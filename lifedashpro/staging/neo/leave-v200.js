/* Every window can always be closed. If something was typed, it asks once first. */
(()=>{
'use strict';
const t=window.LDPNeoText.t,dirty=new WeakSet();
const CLOSE='button[value="cancel"],.mob138-close,.docs-close,.icon-btn[aria-label="Close"]',SKIP='#passwordDialog,#neoAsk';
const box=document.createElement('dialog');box.id='neoAsk';box.className='dialog small neo-ask';
box.innerHTML='<div class="dialog-head"><h3></h3></div><div class="dialog-body"><p></p></div><div class="dialog-actions"><button type="button" class="secondary"></button><button type="button" class="primary"></button></div>';
document.body.append(box);
/** Yes/no question. Resolves true for the first meaning (go on with what was asked). */
function ask(title,text,yes,no){
 if(box.open)box.close();
 box.querySelector('h3').textContent=title;box.querySelector('p').textContent=text;
 const [a,b]=box.querySelectorAll('.dialog-actions button');a.textContent=yes;b.textContent=no;
 return new Promise(r=>{const end=v=>{a.onclick=b.onclick=box.oncancel=null;if(box.open)box.close();r(v)};
  a.onclick=()=>end(true);b.onclick=()=>end(false);box.oncancel=e=>{e.preventDefault();end(false)};box.showModal();b.focus()});
}
const mark=e=>{const d=e.target.closest?.('dialog');if(d&&!d.matches(SKIP)&&e.isTrusted)dirty.add(d)};
document.addEventListener('input',mark,true);document.addEventListener('change',mark,true);
async function leave(d){if(dirty.has(d)&&!await ask(t('leaveTitle'),t('leaveText'),t('leaveYes'),t('leaveNo')))return;dirty.delete(d);if(d.open)d.close()}
const isCancel=b=>b.matches(CLOSE+',.mob138-footer>.secondary:first-child,.docs-edit-dialog .docs-detail-actions>.secondary:first-child');
addEventListener('click',e=>{
 const d=e.target.closest?.('dialog');if(!d||!d.open||d.matches(SKIP))return;
 const b=e.target.closest('button');
 if(b?isCancel(b):e.target===d&&outside(d,e)){e.preventDefault();e.stopImmediatePropagation();leave(d)}
},true);
function outside(d,e){const r=d.getBoundingClientRect();return e.detail>0&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)}
document.addEventListener('cancel',e=>{const d=e.target;if(d.nodeName!=='DIALOG'||d.matches(SKIP)||!dirty.has(d))return;e.preventDefault();e.stopImmediatePropagation();leave(d)},true);
// Chrome closes on a second Esc whatever the page says; the key itself is caught first.
addEventListener('keydown',e=>{if(e.key!=='Escape')return;const d=[...document.querySelectorAll('dialog[open]')].pop();if(d&&!d.matches(SKIP)&&dirty.has(d)){e.preventDefault();e.stopImmediatePropagation();leave(d)}},true);
document.addEventListener('close',e=>{if(e.target.nodeName==='DIALOG')dirty.delete(e.target)},true);
// Enter in a field saves the record; it must never close the window and lose the text.
const form=document.getElementById('editorForm');for(const b of form.querySelectorAll('button[value="cancel"]'))b.type='button';
const save=()=>{const s=document.getElementById('editorSave');if(!s.disabled&&!s.classList.contains('hidden'))s.click()};
form.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&e.target.matches('input:not([type=checkbox])')){e.preventDefault();save()}});
form.addEventListener('submit',e=>{e.preventDefault();save()});
addEventListener('beforeunload',e=>{if([...document.querySelectorAll('dialog[open]')].some(d=>dirty.has(d)))e.preventDefault()});
window.LDPNeoAsk=ask;window.LDPNeoOpen=()=>!!document.querySelector('dialog[open]');
})();
