import {$,el,btn,text,row,avatar,rank,modal,close,toast} from './ui.js';
import {money} from './cards.js';
import {presence} from './presence.mjs';

const visibilityKey='velvet-visible';
export function lounge({local,store,profile,hosting,host,join,accept,hasSave}){
  let link,visible=store.get(visibilityKey)==='1',listed=true;
  let status='offline',players=[],serial=0,notice='',lastHost;
  const invites=new Map();
  function title(){
    if(status==='error')return 'Lobby unavailable';
    if(status==='connecting')return 'Finding players…';
    if(status!=='online')return 'Who’s online';
    return players.length+' online';
  }
  function action(label,fn,cls='',id){
    const button=btn(label,()=>{if(!fn())inform('That seat is no longer available.')},cls,id);
    return button;
  }
  function person(p,table){
    const info=el('div','person-info');
    const request=table&&p.requested;
    const invite=invites.get(p.id);
    const meta=invite||p.table;
    info.append(el('strong','',p.profile.name),el('span','',request?'Wants a seat':
      meta?money(meta.small)+' / '+money(meta.big)+(invite?' · Invitation':' · '+meta.count+'/6'):rank(p.profile.wins)+' · In lobby'));
    const line=el('div','lounge-player');
    line.append(avatar(p.profile),info);
    const pass=btn('Decline',()=>{
      invites.delete(p.id);link?.decline(p.id);render();
    },'text-button');
    if(table&&p.hosting)return line;
    if(table){
      if(request)line.append(pass);
      const offer=action(request?'Approve':p.invited?'Invited':'Invite',()=>link?.invite(p.id),request?'primary':'green');
      offer.disabled=!!p.invited||table.count>=6;
      line.append(offer);
    }else if(invite){
      line.append(pass,btn('Join',()=>{
        invites.delete(p.id);
        accept(invite.code);
      },'primary'));
    }else if(p.table){
      const ask=action(p.asking?'Requested':'Request seat',()=>link?.request(p.id),'green');
      ask.disabled=!!p.asking;line.append(ask);
    }
    return line;
  }
  function render(){
    const button=$('people'),faces=el('span','roster-faces');
    players.slice(0,3).forEach(p=>faces.append(avatar(p.profile)));
    button.replaceChildren(el('i','presence-dot'),el('span','',invites.size?invites.size+' invitation'+(invites.size===1?'':'s'):title()),faces);
    button.classList.toggle('connected',status==='online');
    button.classList.toggle('offered',invites.size>0);
    if(players.length){
      const preview=players.slice(0,2).map(p=>p.profile.name).join(' · ');
      button.append(el('small','player-preview',preview));
    }
    const panel=$('lounge-list');
    if(!panel||!$('modal').open)return;
    const table=hosting();
    const checkbox=$('listed');
    if(checkbox){checkbox.disabled=!visible;checkbox.checked=visible&&listed}
    const heading=el('div','roster-heading');
    const toggle=btn(visible?'Go offline':'Go online',()=>{
      setVisible(!visible);render();
    },'text-button','visibility');
    heading.append(el('small','',status==='online'?'Players online · '+players.length:title()),toggle);
    const list=el('div','roster');
    const priority=p=>p.requested||invites.has(p.id)?2:p.table?1:0;
    if(visible&&players.length){
      const sorted=players.slice().sort((a,b)=>priority(b)-priority(a));
      for(const p of sorted)list.append(person(p,table));
    }else if(status==='error'){
      list.append(text('The live list is unavailable. You can still use a private code.','hint'));
    }else if(visible){
      list.append(text(status==='connecting'?'Connecting to the poker lobby…':'No other players are visible yet.','hint'));
    }
    const hint=visible?'Your name, rank and character are visible here. '+(table?'Invite a player directly or approve a request.':'Request a seat at a listed table, or host one to send invitations.'):'Go online to share your name, rank and character with other players.';
    panel.replaceChildren(heading,list,text(notice||hint,'hint'));
  }
  function inform(message){
    notice=message;
    render();
    if(!$('modal').open)toast(message);
  }
  function pause(){
    serial++;
    link?.close();link=null;
    invites.clear();players=[];status='offline';notice='';render();
  }
  function update(){
    if(!visible){render();return}
    if(!link){
      status='connecting';
      const generation=++serial;
      link=presence({local,onChange(data){
        if(generation!==serial)return;
        players=data.players;status=data.status;
        for(const id of invites.keys())if(!players.some(p=>p.id===id&&p.incoming))invites.delete(id);
        render();
      },onInvite(offer){
        if(generation!==serial||hosting())return;
        invites.set(offer.id,offer);
        notice='';
        render();
        if(!$('modal').open)toast(offer.profile.name+' invited you. Open the online lobby to join.');
      },onNotice(message){if(generation===serial)inform(message)}});
    }
    const table=hosting();
    if(lastHost!==table?.code){listed=true;lastHost=table?.code;invites.clear()}
    link.update({profile:profile(),table:table?{...table,listed}:null});
    render();
  }
  function setVisible(on){
    visible=on;notice='';
    store.set(visibilityKey,on?'1':'0');
    if(on)update();else pause();
  }
  function roster(){
    const panel=el('div','lounge-list');panel.id='lounge-list';
    return panel;
  }
  function hostPanel(){
    const section=el('section','lounge-host');
    const label=el('label','listing');
    const allow=el('input');allow.type='checkbox';allow.checked=listed;allow.id='listed';
    allow.onchange=()=>{listed=allow.checked;update()};
    label.append(allow,el('span','','Allow seat requests · You approve each player'));
    section.append(label,roster());
    queueMicrotask(()=>{if(hosting())update()});
    return section;
  }
  function open(){
    if(store.get(visibilityKey)==null)setVisible(true);
    if(status==='error')pause();
    if(!visible&&store.get(visibilityKey)==='1')visible=true;
    notice='';
    modal('online','Online lobby',
      text('Your stack · '+money(profile().buyIn)+'   ♦   2–6 players','info'),
      row(btn('Host a table',host,'primary','host'),btn('Join by code',join,'green','join')),
      roster(),text('Use a trusted host. Only invited or approved players receive your room link.'+(hasSave()?' Taking a seat replaces your offline save.':''),'hint'));
    update();
  }
  return {open,update,pause,hostPanel};
}
