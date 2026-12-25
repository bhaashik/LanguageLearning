# Run from the repository root with espeakng-loader and lameenc installed.
import subprocess
import ctypes as c,espeakng_loader as e,lameenc,os
lib=c.CDLL(e.get_library_path())
rate=lib.espeak_Initialize(2,0,os.path.dirname(e.get_data_path()).encode(),0)
print(rate)
out=[]
@c.CFUNCTYPE(c.c_int,c.POINTER(c.c_short),c.c_int,c.c_void_p)
def collect(p,n,events):
 if n:out.append(c.string_at(p,n*2))
 return 0
lib.espeak_SetSynthCallback(collect)
def speak(txt,voice):
 out.clear()
 assert not lib.espeak_SetVoiceByName(voice.encode()),voice
 lib.espeak_SetParameter(1,135,0)
 b=txt.encode()
 assert not lib.espeak_Synth(b,len(b)+1,0,1,0,1,None,None)
 raw=b''.join(out)
 enc=lameenc.Encoder();enc.set_bit_rate(32);enc.set_in_sample_rate(rate);enc.set_channels(1);enc.set_quality(3)
 return bytes(enc.encode(raw)+enc.flush()),max(memoryview(raw).cast('h'),default=0)
import json,zipfile
for key,plan in json.loads(subprocess.check_output(['node','scripts/test-audio-entries.mjs'])).items():
 clips=[]
 with zipfile.ZipFile('data/test-audio/'+key+'.zip','w') as z:
  for i,s in enumerate(plan):
   t=s['target'];lang=t['language'];v='m3' if s['gender']=='male' else 'f3'
   m,peak=speak(t['ml'],('en-us' if lang=='en' else lang)+'+'+v)
   if peak<100:
    print('low',key,t['ml'],peak)
    m,peak=speak(t['roman'],'en-us+'+v)
   if peak<100: print('silent',key,i)
   name=f"{s['value']:03}-{lang}-{v}.mp3"
   z.writestr(name,m)
   clips.append(dict(language=lang,section=t['section'],scope=t['kind'],itemId=t['id'],text=t['ml'],provider='espeak-ng',model='test-v1',voice=v,gender=s['gender'],profileName='Offline test · eSpeak NG '+v,origin='synthetic',mime='audio/mpeg',path=name))
  z.writestr('manifest.json',json.dumps(dict(format='bhaasa-audio-v1',clips=clips),ensure_ascii=False))
 print(key,len(clips),flush=True)
