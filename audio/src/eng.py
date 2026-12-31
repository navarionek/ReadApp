import numpy as np, mido, subprocess, os, zlib
from scipy.signal import butter, sosfilt, fftconvolve
import pedalboard as pb
SR=44100; SF='/usr/share/sounds/sf2/FluidR3_GM.sf2'
hz=lambda m:440*2**((m-69)/12)
class Song:
    def __init__(s,name,bpm,bars,swing=0.0):
        s.name,s.bpm,s.bars,s.swing=name,bpm,bars,swing; s.st=60/bpm/4; s.n=int((bars*16*s.st+4)*SR); s.stems={}; s.rng=np.random.default_rng(zlib.crc32(name.encode())); s.kicks=[]
    def t(s,step): # step moze byc ulamkiem; swing na nieparzystych szesnastkach
        i=int(step); return step*s.st+(s.swing*s.st if i%2 else 0)
    # nuty: lista (step, dur_steps, midi, vel)
    def gm(s,prog,notes,drum=False,hum=0.004,bend=None):
        k=f'_{s.name}_{zlib.crc32(repr((prog,notes,hum)).encode())}'  # plik tymczasowy
        m=mido.MidiFile(ticks_per_beat=960); tr=mido.MidiTrack(); m.tracks.append(tr); ch=9 if drum else 0
        tr.append(mido.MetaMessage('set_tempo',tempo=500000)); tr.append(mido.Message('program_change',channel=ch,program=prog))
        ev=[]
        for (a,d,p,v) in notes:
            r=np.random.default_rng(zlib.crc32(repr((a%16,p,v)).encode())) # ta sama nuta w tym samym miejscu taktu = to samo odchylenie, wiec petla sie domyka
            t0=max(0,s.t(a)+r.normal(0,hum)); t1=t0+max(.03,d*s.st*0.96); vel=int(np.clip(v+r.normal(0,4),1,127))
            ev+= [(t0,1,p,vel),(t1,0,p,0)]
        ev.sort(key=lambda e:(e[0],e[1])); last=0
        for (t,on,p,v) in ev:
            tk=int(round(t*1920)); tr.append(mido.Message('note_on' if on else 'note_off',channel=ch,note=int(p),velocity=v,time=tk-last)); last=tk
        m.save(k+'.mid')
        subprocess.run(['fluidsynth','-ni','-q','-R','0','-C','0','-g','0.6','-r',str(SR),'-F',k+'.wav',SF,k+'.mid'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        with pb.io.AudioFile(k+'.wav') as f: x=f.read(f.frames)
        os.remove(k+'.mid'); os.remove(k+'.wav'); return s.fit(x)
    def fit(s,x):
        o=np.zeros((2,s.n),np.float32); n=min(s.n,x.shape[1]); o[:,:n]=x[:,:n]; return o
    # jednorazowe probki w podanych krokach
    def hits(s,smp,where,pan=0):
        o=np.zeros((2,s.n),np.float32); l,r=np.cos((pan+1)*np.pi/4)*1.414,np.sin((pan+1)*np.pi/4)*1.414
        for a,v in where:
            i=int(s.t(a)*SR); n=min(len(smp),s.n-i)
            if n>0: o[0,i:i+n]+=smp[:n]*v*l; o[1,i:i+n]+=smp[:n]*v*r
        return o
    # synteza addytywna: wyzsze harmoniczne gasna szybciej, jak filtr z obwiednia
    def synth(s,notes,dec=6,bright=1.0,sus=0.0,det=7,rel=.06,odd=False,atk=.003,env=5.0):
        o=np.zeros((2,s.n),np.float32)
        for (a,d,p,v) in notes:
            t0=s.t(a); L=d*s.st*.95+rel; n=int(L*SR); t=np.arange(n)/SR; f=hz(p)
            for ch,cs in ((0,(-det,det*.4)),(1,(det,-det*.4))):
                y=np.zeros(n)
                for c in cs:
                    ff=f*2**(c/1200); ph=(hash((p,c))%628)/100
                    for k in range(1,min(28,int(15000/ff))+1,2 if odd else 1):
                        y+=np.sin(2*np.pi*ff*k*t+ph*k)/k*np.exp(-t*env*(k-1)*.35/bright)
                e=np.minimum(1,t/atk)*(sus+(1-sus)*np.exp(-t*dec))*np.clip((L-t)/rel,0,1)
                i=int(t0*SR); m=min(n,s.n-i)
                if m>0:o[ch,i:i+m]+=(y*e*v/127*.3)[:m]
        return o
    def add(s,name,x,gain=0,fx=None,duck=0,send=0):
        if fx: x=pb.Pedalboard(fx)(x,SR)[:, :s.n]
        import pyloudnorm as ln
        l=ln.Meter(SR).integrated_loudness(s.fit(x).T.astype(float))
        if np.isfinite(l): s.stems[name]=(s.fit(x)*10**((s.T[name]-l)/20),duck,send)
    def duckenv(s,rel=.22):
        g=np.zeros(s.n)
        n=int(rel*SR); c=(1-np.linspace(0,1,n))**1.6
        for a in s.kicks:
            i=int(s.t(a)*SR); m=min(n,s.n-i); g[i:i+m]=np.maximum(g[i:i+m],c[:m])
        return g
    def mix(s,sweep=None,lufs=-13,room=.55):
        import pyloudnorm as ln
        env=s.duckenv(); L=np.zeros((2,s.n)); S=np.zeros((2,s.n))
        for x,d,snd in s.stems.values():
            y=x*(1-d*env); L+=y; S+=y*snd
        rv=pb.Pedalboard([pb.HighpassFilter(260),pb.Reverb(room_size=room,damping=.45,wet_level=1,dry_level=0,width=1),pb.LowpassFilter(8500)])(S.astype(np.float32),SR)
        L=L+rv[:,:s.n]
        if sweep: L=sweep(s,L)
        if getattr(s,'post',None): L=pb.Pedalboard(s.post)(L.astype(np.float32),SR)
        L=pb.Pedalboard([pb.HighpassFilter(28),pb.Compressor(threshold_db=-16,ratio=2,attack_ms=25,release_ms=160)])(L.astype(np.float32),SR)
        M,D=(L[0]+L[1])/2,(L[0]-L[1])/2*s.__dict__.get('wide',1); L=np.stack([M+D,M-D]); m=ln.Meter(SR)
        for _ in range(4): L=L*10**((lufs-m.integrated_loudness(L.T))/20) if _==0 else L*10**((lufs-m.integrated_loudness(limit(L).T))/20)
        L=limit(L)
        return np.clip(L,-.97,.97)
def limit(L,thr=.86):
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    pk=maximum_filter1d(np.abs(L).max(0),441); g=np.minimum(1,thr/np.maximum(pk,1e-6))
    r=np.exp(-1/(SR*.08)); g=-maximum_filter1d(-g,221); # przytrzymanie, potem wygladzenie
    return L*uniform_filter1d(g,441)
def lp_sweep(x,f0,f1,a,b,sr=SR): # filtr otwierajacy sie miedzy probkami a..b, blokami
    y=x.copy(); B=512; z=None
    for i in range(a,b,B):
        k=(i-a)/(b-a); f=f0*(f1/f0)**k; sos=butter(2,min(f,20000)/(sr/2),output='sos')
        if z is None: z=np.zeros((sos.shape[0],2,2))
        y[:,i:min(i+B,b)],z=sosfilt(sos,x[:,i:min(i+B,b)],axis=1,zi=z)
    return y
def kick(f0=170,f1=48,len_=.36,click=.35,dec=9,drive=1.6):
    t=np.arange(int(len_*SR))/SR; f=f1+(f0-f1)*np.exp(-t*38); y=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*dec)
    c=np.random.default_rng(1).normal(0,1,len(t))*np.exp(-t*420)*click; y=np.tanh((y+c*.5)*drive); return (y*np.clip((len_-t)/.03,0,1)).astype(np.float32)*.8
def bp(x,a,b): return sosfilt(butter(2,[a/(SR/2),b/(SR/2)],'band',output='sos'),x)
def clap():
    r=np.random.default_rng(2); t=np.arange(int(.32*SR))/SR; n=r.normal(0,1,len(t)); e=np.zeros(len(t))
    for d,g in ((0,.7),(.011,.8),(.023,1)): e+=np.where((t>=d)&(t<d+.011),np.exp(-(t-d)*260)*g,0)
    e+=np.where(t>=.031,np.exp(-(t-.031)*20)*.75,0); return (bp(n*e,850,4200)*1.1).astype(np.float32)
def hat(dec=55,seed=3):
    r=np.random.default_rng(seed); t=np.arange(int(min(.5,6/dec)*SR))/SR
    m=sum(np.sign(np.sin(2*np.pi*f*t+f)) for f in (3170,4210,5430,6790,8110,9230))*.12+r.normal(0,1,len(t))*.35
    return (sosfilt(butter(4,7200/(SR/2),'high',output='sos'),m)*np.exp(-t*dec)).astype(np.float32)
def riser(sec,seed=5):
    n=int(sec*SR); r=np.random.default_rng(seed).normal(0,.4,(2,n)).astype(np.float32); y=lp_sweep(r,300,14000,0,n); return y*np.linspace(0,1,n)**2.2
def rep(notes,at): return [(a+at*16,d,p,v) for a,d,p,v in notes]
def save(s,x,intro,body,pre=2):
    """plik = intro + body + pre taktow powtorki; petla: intro+pre -> intro+body+pre"""
    bar=16*s.st; n=int((intro+body+pre)*bar*SR)+int(.05*SR); x=x[:,:n]
    i,j,w=round((intro+pre)*bar*SR),round((intro+body+pre)*bar*SR),1300; f=np.linspace(0,1,w)**.5; x=x.copy(); x[:,j-w:j]=x[:,j-w:j]*f[::-1]+x[:,i-w:i]*f  # koniec petli przechodzi w to, co jest tuz przed jej poczatkiem
    with pb.io.AudioFile(f'{s.name}.wav','w',SR,2) as f:f.write(x.astype(np.float32))
    a=(intro+pre)*bar; b=(intro+body+pre)*bar; print(s.name,'dl',round(n/SR,1),'petla',round(a,4),round(b,4)); return a,b
