'use strict';
(()=>{
  const status=text=>$('rtcStatus').textContent=text;
  const hint=text=>document.querySelector('.tools span').textContent=text;
  const prefix='gr-arena-v1-';
  const viewers=new Map();
  const valid=s=>/^[A-F0-9]{12}$/.test(s);
  let peer=null,room='',retry,timeout,reconnect,attempt=0,remoteCall=null,link=null;
  function controls(){
    $('join').hidden=!!local||watching||!!room;
    $('leave').hidden=!watching;
    $('send').hidden=!local||!!room;
    $('end').hidden=!room;
    $('devices').disabled=!!room;
    $('code').hidden=$('copy').hidden=!room||!peer?.open;
    $('code').textContent=room;
    $('bug').textContent=room?'● LIVE • FIELD CAM':watching?'● LIVE • รับภาพ':'ภาพตัวอย่าง • ยังไม่ส่ง';
    $('live').classList.toggle('broadcasting',!!room||watching);
    $('detail').textContent=watching?'เครื่องผู้ชมไม่ต้องเปิดกล้อง • หากภาพไม่ขึ้น ให้ตรวจรหัสห้อง':'ใส่รหัสห้องด้านบน หรือเปิดลิงก์ถ่ายทอดสดจากครู';
  }
  const count=()=>status('กำลังถ่ายทอดสด • ผู้ชม '+[...viewers.values()].filter(v=>v.connected).length+' เครื่อง');
  function destroy(){
    clearTimeout(retry);clearTimeout(timeout);clearTimeout(reconnect);
    const old=peer;peer=null;
    for(const entry of viewers.values()){
      clearTimeout(entry.timer);
      if(entry.conn.open)try{entry.conn.send('ended')}catch{}
    }
    viewers.clear();remoteCall=null;link=null;
    old?.destroy();
    if(incoming){incoming.getTracks().forEach(t=>t.stop());incoming=null;$('video').srcObject=null}
  }
  function reset(){
    room='';watching=false;attempt=0;
    destroy();controls();renderStream();
    status('ผู้ชมเปิดลิงก์หรือใส่รหัสห้อง • ครูเปิดกล้องด้านล่าง');
    $('copy').textContent='คัดลอกลิงก์ผู้ชม';
    hint('ยังไม่ส่งภาพจนกว่าจะกดเริ่มถ่ายทอดสด • ไม่ใช้ไมโครโฟน');
  }
  window.closeBroadcast=()=>{reset();$('send').hidden=true;$('join').hidden=false};
  window.previewReady=()=>{controls();status('ตรวจภาพแล้วกดเริ่มถ่ายทอดสด • เปลี่ยนแท็บไปดูผังจะหยุดส่งภาพ')};
  function stopHost(message){
    reset();
    status(message);
    hint('เหลือเฉพาะภาพตัวอย่างในเครื่อง • กดปิดกล้องเมื่อเลิกใช้');
  }
  function newPeer(id){
    if(!window.Peer)throw Error('PeerJS');
    const options={secure:true,debug:0};
    if(config.iceServers?.length)options.config={iceServers:config.iceServers};
    return id?new Peer(id,options):new Peer(options);
  }
  function host(){
    if(!local||room||watching||!local.active)return;
    room=Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
    let p;
    try{peer=p=newPeer(prefix+room)}catch{return stopHost('เปิด WebRTC ไม่ได้ • ตรวจไฟล์ PeerJS และเบราว์เซอร์')}
    controls();status('กำลังสร้างห้อง…');
    hint('ทุกคนที่มีรหัสหรือลิงก์เข้าชมได้ • เปิดหน้านี้ค้างไว้ • ไม่มีเสียง');
    timeout=setTimeout(()=>{if(peer===p)stopHost('สร้างห้องไม่ได้ • ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง')},18000);
    p.on('open',()=>{if(peer!==p)return;clearTimeout(timeout);controls();count()});
    p.on('disconnected',()=>{
      if(peer!==p)return;
      status('สัญญาณขาด • กำลังต่อใหม่');
      reconnect=setTimeout(()=>{if(peer===p&&p.disconnected&&!p.destroyed)p.reconnect()},2000);
    });
    p.on('error',e=>{
      if(peer!==p||e.type==='peer-unavailable')return;
      if(e.type==='network'&&p.disconnected)return;
      if(p.destroyed||!p.open)stopHost('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ • ลองเริ่มถ่ายทอดสดอีกครั้ง');
    });
    p.on('call',call=>call.close());
    p.on('connection',conn=>{
      if(peer!==p||conn.label!=='watch'||viewers.has(conn.peer)){conn.close();return}
      const entry={connected:false,conn};
      viewers.set(conn.peer,entry);
      const remove=()=>{
        if(viewers.get(conn.peer)!==entry)return;
        viewers.delete(conn.peer);clearTimeout(entry.timer);
        entry.call?.close();conn.close();
        if(peer===p)count();
      };
      entry.timer=setTimeout(remove,25000);
      conn.on('close',remove);conn.on('error',remove);
      conn.on('open',()=>{
        if(peer!==p||!local||viewers.get(conn.peer)!==entry)return remove();
        const call=entry.call=p.call(conn.peer,local);
        if(!call)return remove();
        call.on('close',remove);call.on('error',remove);
        const pc=call.peerConnection;
        pc.addEventListener('connectionstatechange',()=>{
          if(peer!==p||viewers.get(conn.peer)!==entry)return;
          if(pc.connectionState==='connected'){clearTimeout(entry.timer);entry.connected=true;count()}
          if(['failed','closed'].includes(pc.connectionState))remove();
        });
      });
    });
  }
  function watch(code){
    if(!watching||$('live').hidden)return;
    destroy();
    status('กำลังเชื่อมต่อห้อง '+code+'…');
    let p;
    try{peer=p=newPeer()}catch{status('ไม่สามารถเปิด WebRTC ได้');return}
    const again=()=>{
      if(peer!==p||!watching)return;
      destroy();renderStream();
      status('ยังรับภาพไม่ได้ • ตรวจรหัสและเครื่องครู หรือเปลี่ยนเครือข่าย • กำลังลองใหม่');
      retry=setTimeout(()=>watch(code),Math.min(12000,2500+attempt++*1500));
    };
    timeout=setTimeout(again,22000);
    p.on('error',again);p.on('close',again);
    p.on('disconnected',()=>{if(!incoming)again()});
    p.on('connection',c=>c.close());
    p.on('call',call=>{
      if(peer!==p||call.peer!==prefix+code||remoteCall){call.close();return}
      remoteCall=call;
      call.on('close',again);call.on('error',again);
      call.on('stream',stream=>{
        if(peer!==p)return;
        clearTimeout(timeout);attempt=0;
        incoming=stream;$('video').srcObject=stream;
        stream.getVideoTracks().forEach(t=>t.onended=again);
        renderStream();status('รับภาพสดแล้ว • ห้อง '+code+' • ไม่มีเสียง');
      });
      call.answer();
      const pc=call.peerConnection;
      pc.addEventListener('connectionstatechange',()=>{
        if(peer!==p)return;
        if(['closed','failed'].includes(pc.connectionState))again();
        if(pc.connectionState==='disconnected')reconnect=setTimeout(()=>{if(pc.connectionState==='disconnected')again()},6500);
      });
    });
    p.on('open',()=>{
      if(peer!==p)return;
      link=p.connect(prefix+code,{label:'watch',reliable:true});
      link.on('data',message=>{
        if(peer!==p||message!=='ended')return;
        destroy();renderStream();
        $('message').textContent='จบการถ่ายทอดสด';
        $('detail').textContent='กดออกจากห้องเพื่อใส่รหัสใหม่';
        status('ครูหยุดถ่ายทอดสดแล้ว');
      });
      link.on('close',again);link.on('error',again);
    });
  }
  function route(){
    const code=new URLSearchParams(location.hash.split('?')[1]||'').get('room')?.toUpperCase()||'';
    if($('live').hidden)return;
    if(valid(code)){
      if(local||$('camera').disabled)release();
      watching=true;$('room').value=code;
      controls();renderStream();watch(code);
    }else{
      if(watching)reset();
      controls();
      if(code)status('รหัสห้องไม่ถูกต้อง');
    }
  }
  $('send').onclick=host;
  $('end').onclick=()=>stopHost('หยุดถ่ายทอดสดแล้ว');
  $('leave').onclick=()=>{location.hash='live'};
  $('join').onsubmit=e=>{
    e.preventDefault();
    const code=$('room').value.trim().toUpperCase();
    if(!valid(code)){status('ตรวจรหัสห้อง 12 ตัวจากเครื่องครู');return}
    location.hash='live?room='+code;
  };
  $('copy').onclick=async()=>{
    const url=new URL(location.href);
    url.hash='live?room='+room;
    if(!/^https?:$/.test(url.protocol)||['localhost','127.0.0.1'].includes(url.hostname)){
      status('เปิดไฟล์ชุดเดียวกันที่เครื่องผู้ชม แล้วใส่รหัส '+room);return;
    }
    try{await navigator.clipboard.writeText(url.href);$('copy').textContent='คัดลอกแล้ว ✓'}
    catch{window.prompt('คัดลอกลิงก์สำหรับผู้ชม',url.href)}
  };
  addEventListener('hashchange',route);
  addEventListener('pageshow',route);
  controls();
})();
