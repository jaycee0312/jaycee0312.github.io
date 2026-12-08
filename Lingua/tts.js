/* Browser speech + optional local Kokoro neural TTS. No inference backend. */
window.LinguaTTS = (() => {
  const defaults={engine:'system',voice:'af_heart',rate:0.85};
  const voices={af_heart:'美式 · Heart（女声）',am_michael:'美式 · Michael（男声）',bf_emma:'英式 · Emma（女声）',bm_george:'英式 · George（男声）'};
  const rates=[0.7,0.85,1,1.15];
  const clean=x=>({engine:['system','kokoro'].includes(x?.engine)?x.engine:defaults.engine,voice:Object.hasOwn(voices,x?.voice)?x.voice:defaults.voice,rate:rates.includes(Number(x?.rate))?Number(x.rate):defaults.rate});
  let job=0, player=null, objectURL=null, model=null, queue=Promise.resolve(), current=null;
  const cache=new Map();
  function stop(){job++;if('speechSynthesis' in window)window.speechSynthesis.cancel();if(player){player.pause();player=null;}if(objectURL){URL.revokeObjectURL(objectURL);objectURL=null;}if(current){current('');current=null;}}
  function engine(){if(!model){model=import('https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm').then(({KokoroTTS})=>KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX',{dtype:'q8',device:'wasm'})).catch(e=>{model=null;throw e;});}return model;}
  function setStatus(cb,text){if(cb)cb(text);}
  async function play(text,settings,notify,status){
    stop(); const id=job; current=status;const cfg=clean(settings),value=String(text).trim();if(!value)return;
    if(cfg.engine==='system'){
      try{if(!('speechSynthesis'in window))throw Error('unsupported');const u=new SpeechSynthesisUtterance(value);u.lang=cfg.voice.startsWith('b')?'en-GB':'en-US';u.rate=cfg.rate;const list=speechSynthesis.getVoices();const selected=list.find(v=>v.lang.replace('_','-').toLowerCase()===u.lang.toLowerCase());if(selected)u.voice=selected;u.onend=()=>{if(id===job)setStatus(status,'');};u.onerror=e=>{if(id===job&&e.error!=='canceled'&&e.error!=='interrupted'){setStatus(status,'');notify('系统语音不可用，请检查设备语音设置。');}};setStatus(status,'正在朗读');speechSynthesis.speak(u);}catch(e){setStatus(status,'');notify('当前浏览器的系统语音不可用。');}return;
    }
    try{
      const key=cfg.voice+'|'+value;
      // Pre-generated assets work on LAN without external network. The manifest is embedded as JS, not fetched, to support file://.
      const path=window.KOKORO_AUDIO?.[cfg.voice]?.[value];
      if(path){player=new Audio(path);player.playbackRate=cfg.rate;}
      else {
        setStatus(status,cache.has(key)?'读取缓存…':'加载 Kokoro / 生成语音…');
        if(!cache.has(key)){
          const task=queue.catch(()=>{}).then(async()=>{if(id!==job)return null;const tts=await engine();if(id!==job)return null;const raw=await tts.generate(value,{voice:cfg.voice,speed:1});return raw.toBlob();});queue=task;
          const blob=await task;if(!blob||id!==job)return;cache.set(key,blob);if(cache.size>40)cache.delete(cache.keys().next().value);
        }
        if(id!==job)return;objectURL=URL.createObjectURL(cache.get(key));player=new Audio(objectURL);player.playbackRate=cfg.rate;
      }
      const p=player; p.onended=()=>{if(id===job)stop();};p.onerror=()=>{if(id===job){stop();notify('Kokoro 音频播放失败，请检查音频资源或切换系统语音。');}};
      try{await p.play();if(id===job)setStatus(status,'正在朗读');}catch(e){if(id!==job)return;if(e.name==='NotAllowedError'){setStatus(status,'音频已准备，请再次点击播放');notify('浏览器限制自动播放，请再次点击朗读按钮。');}else throw e;}
    }catch(e){if(id===job){stop();notify('Kokoro 加载或合成失败：请检查网络、浏览器内存或使用离线音频包；可在设置切回系统语音。');console.warn('Kokoro TTS',e);}}
  }
  return {defaults,voices,rates,clean,play,stop};
})();
