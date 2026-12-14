import {CARDS, STARTERS, validDeck} from './cards.mjs';
import {$,el,btn,card,painting,inspect,confirmChoice,close,toast} from './ui.js';

const KEY='sigil-decks-v1';
let saved=[],equipped=0;
try{
  const data=JSON.parse(BDB.store.get(KEY));
  if(Array.isArray(data?.custom)){
    saved=data.custom.filter(d=>validDeck(d)&&typeof d.name==='string'&&d.name.trim().length>0&&d.name.length<=28);
    if(Number.isInteger(data.active)&&data.active>=0&&data.active<STARTERS.length+saved.length)equipped=data.active;
  }
}catch{}
export const decks=()=>STARTERS.concat(saved);
export const selected=()=>decks()[equipped];
export const currentIndex=()=>equipped;
function store(){
  const data=JSON.stringify({custom:saved,active:equipped});
  BDB.store.set(KEY,data);
  return BDB.store.get(KEY)===data;
}
export function equip(index){
  if(!decks()[index])return;
  equipped=index;
  if(!store())toast('Deck selected for this visit. Device storage is unavailable.');
}
export function deckSelect(select,index=equipped){
  select.replaceChildren(...decks().map((d,i)=>new Option(d.name+(i<STARTERS.length?' · Starter':''),i)));
  select.value=index;
}

let editing=-1,draft,dirty=false,onSave;
const keyFor=id=>CARDS[id].type==='fusion'?'extra':'main';
const copies=id=>draft[keyFor(id)].filter(x=>x===id).length;
const canAdd=id=>copies(id)<(id>=40?1:2)&&draft[keyFor(id)].length<(id>=40?4:20);
function change(id,amount){
  const pile=draft[keyFor(id)];
  if(amount===1&&canAdd(id))pile.push(id);
  else if(amount===-1&&pile.includes(id))pile.splice(pile.indexOf(id),1);
  else return;
  BDB.sfx.tick();dirty=true;
  update();
}
function showInfo(id){
  const add=btn('Add to deck',()=>{change(id,1);close()},'primary');
  add.disabled=!canAdd(id);
  const remove=btn('Remove one',()=>{change(id,-1);close()});
  remove.disabled=!copies(id);
  inspect(id,[add,remove]);
}
function list(){
  const term=$('search').value.toLowerCase().trim();
  const type=$('type').value, element=$('element').value;
  const matches=CARDS.filter(c=>(!type||c.type===type)
    &&(!element||c.element===element||c.recipe?.includes(element))
    &&[c.name,c.text,c.type,c.element,...(c.recipe||[])].join(' ').toLowerCase().includes(term));
  $('found').textContent=matches.length+' / '+CARDS.length+' cards';
  $('collection').replaceChildren(...matches.map(c=>{
    const tile=el('div','tile');
    tile.dataset.id=c.id;
    const info=btn('',()=>showInfo(c.id),'bare');
    info.setAttribute('aria-label','Inspect '+c.name);
    info.append(card(c.id));
    const row=el('div','tile-count');
    const less=btn('−',()=>change(c.id,-1));
    less.setAttribute('aria-label','Remove '+c.name);
    const more=btn('+',()=>change(c.id,1));
    more.setAttribute('aria-label','Add '+c.name);
    row.append(less,el('span'),more);
    tile.append(info,row);
    return tile;
  }));
  if(!matches.length)$('collection').append(el('p','empty','No matches. Try a different name or filter.'));
  update();
}
function update(){
  for(const tile of $('collection').querySelectorAll('.tile')){
    const id=Number(tile.dataset.id),row=tile.lastChild,n=copies(id);
    row.children[0].disabled=n===0;
    row.children[1].textContent=n+' / '+(id>=40?1:2);
    row.children[2].disabled=!canAdd(id);
    tile.classList.toggle('chosen',n>0);
  }
  const creatureCount=draft.main.filter(id=>CARDS[id].type==='creature').length;
  const main=draft.main.length, extra=draft.extra.length;
  const parts=['Main '+main+'/20','Fusion '+extra+'/4','Creatures '+creatureCount];
  $('counts').textContent=parts.join(' · ');
  const roster=$('roster');
  const scroll=roster.scrollTop;
  roster.replaceChildren();
  for(const [key,label] of [['main','Main deck'],['extra','Fusion deck']]){
    roster.append(el('h3','',label));
    for(const id of [...new Set(draft[key])].sort((a,b)=>a-b)){
      const item=el('div','line');
      const preview=btn('',()=>showInfo(id),'bare');
      preview.append(painting(id),el('span','',CARDS[id].name));
      const fewer=btn('−',()=>change(id,-1)),more=btn('+',()=>change(id,1));
      fewer.setAttribute('aria-label','Remove one '+CARDS[id].name);
      more.setAttribute('aria-label','Add one '+CARDS[id].name);
      more.disabled=!canAdd(id);
      item.append(preview,fewer,el('b','',copies(id)),more);
      roster.append(item);
    }
    if(!draft[key].length)roster.append(el('p','empty','Add cards from the collection.'));
  }
  roster.scrollTop=scroll;
  const name=$('deck-name').value.trim();
  const usedName=decks().some((d,i)=>(i!==editing||editing<STARTERS.length)&&d.name.toLowerCase()===name.toLowerCase());
  const ok=validDeck(draft)&&name&&!usedName;
  const missing=draft.extra.filter(id=>{
    const recipe=CARDS[id].recipe;
    const pool=draft.main.map(i=>CARDS[i].element);
    return recipe.some(e=>{
      const k=pool.indexOf(e);
      if(k<0)return true;
      pool.splice(k,1);return false;
    });
  });
  $('deck-hint').textContent=!name?'Name your deck.':usedName?'That name is already in use.':
    main!==20||extra!==4?'Choose 20 main cards and 4 different Fusions.':
    creatureCount<8?'Include at least 8 creatures.':
    missing.length?'Missing materials for '+missing.map(i=>CARDS[i].name).join(', ')+'.':'Ready to duel. All recipes have materials.';
  $('save-deck').disabled=!ok;
  $('remove-deck').hidden=editing<STARTERS.length;
  $('toggle-editor').textContent=$('builder').classList.contains('editing')?'Back to collection':'My deck · '+main+'/20 + '+extra+'/4';
}
function loadDeck(index){
  editing=index;dirty=false;
  const source=decks()[index];
  draft=source?{main:[...source.main],extra:[...source.extra]}:{main:[],extra:[]};
  const starter=index>=0&&index<STARTERS.length;
  let name=source?.name||'';
  if(starter){
    const original=name;
    let n=1;
    do{name=original+' '+n++}while(decks().some(d=>d.name===name));
  }
  $('deck-name').value=name;
  deckSelect($('edit-deck'),index);
  if(!source){
    $('edit-deck').add(new Option('New custom deck',-1));$('edit-deck').value=-1;
  }
  $('roster').scrollTop=0;
  $('builder').classList.remove('editing');
  update();
}
export function openBuilder(done){
  onSave=done;
  $('type').value=$('element').value=$('search').value='';
  loadDeck(equipped);list();
  $('collection').scrollTop=0;
}
export function leaveBuilder(done){
  if(dirty)confirmChoice('Discard edits?','Your saved decks will stay as they are.','Discard edits',done);
  else done();
}
$('toggle-editor').onclick=()=>{$('builder').classList.toggle('editing');update()};
$('search').oninput=$('type').onchange=$('element').onchange=list;
$('deck-name').oninput=()=>{dirty=true;update()};
$('edit-deck').onchange=()=>{
  const i=Number($('edit-deck').value);
  $('edit-deck').value=editing;
  leaveBuilder(()=>loadDeck(i));
};
$('blank').onclick=()=>leaveBuilder(()=>loadDeck(-1));
$('save-deck').onclick=()=>{
  if($('save-deck').disabled)return;
  const item={name:$('deck-name').value.trim(),main:[...draft.main],extra:[...draft.extra]};
  const old=saved.slice(),prev=equipped;
  const index=editing<STARTERS.length?saved.length:editing-STARTERS.length;
  saved[index]=item;equipped=index+STARTERS.length;
  if(!store()){
    saved=old;equipped=prev;
    toast('Storage is full or unavailable. Your edits are still open.');return;
  }
  dirty=false;onSave();toast('Equipped '+item.name);
};
$('remove-deck').onclick=()=>{
  if(editing<STARTERS.length)return;
  confirmChoice('Delete deck?','Remove this custom deck from this device?','Delete deck',()=>{
    const old=saved.slice(),prev=equipped;
    saved.splice(editing-STARTERS.length,1);
    if(equipped===editing)equipped=0;
    else if(equipped>editing)equipped--;
    if(!store()){saved=old;equipped=prev;toast('Could not update device storage.');return}
    loadDeck(equipped);
  });
};
