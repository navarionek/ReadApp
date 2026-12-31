"""Cwiercnutowy swing na kwartet: fortepian, wibrafon, kontrabas, perkusja. Forma AABA, solo fortepianu, wibrafon na B, temat."""
import glob,os,re,sys
from eng import *
BPM=132; R=.63
class Jazz(Song):
    # pozycje w cwiartkach; osemki "na i" ida pozno (swing)
    def t(s,b):
        i=np.floor(b); f=b-i; f=f*2*R if f<.5 else R+(f-.5)*2*(1-R); return (i+f)*60/BPM
BARS=4+64+2+1
S=Jazz('jazz',BPM,BARS); S.st=60/BPM          # jednostka dlugosci = cwiartka
S.n=int((BARS*4*S.st+4)*SR)
S.T=dict(pno=-18.5,vib=-20,bas=-18,ride=-24,hat=-30,kick=-37,snr=-32.5,brush=-34,crash=-31,cs=-31)
N=lambda n:{'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}[n[0]]+n.count('#')-n[1:].count('b')+12*(int(n[-1])+1)
# akord: (pryma basu, skala, skladniki, glosy fortepianu bez prymy)
Q={'Cm':(36,[0,2,3,5,7,9,10],[0,3,7,10],[[63,67,70,74],[58,62,63,67]]),'C6':(36,[0,2,3,5,7,9,11],[0,3,7,9],[[57,62,63,67],[63,67,69,74]]),
 'Fm':(41,[5,7,8,10,0,2,3],[5,8,0,3],[[56,60,63,67],[63,67,68,72]]),'D0':(38,[2,3,5,7,8,10,0],[2,5,8,0],[[56,60,62,65],[60,65,68,72]]),
 'G7':(43,[7,8,10,11,3,5],[7,11,2,5],[[53,59,63,68],[59,63,65,70]]),'Bb':(34,[10,0,2,3,5,7,8],[10,2,5,8],[[56,60,62,67]]),
 'Eb':(39,[3,5,7,8,10,0,2],[3,7,10,2],[[55,58,62,65],[62,65,67,70]]),'A0':(33,[9,10,0,2,3,5,7],[9,0,3,7],[[55,60,63,69]]),'D7':(38,[2,3,6,7,9,10,0],[2,6,9,0],[[54,60,63,69]])}
Asec=['Cm','Cm','Fm','Fm','D0','G7','C6','D0/G7']; Bsec=['Fm','Bb','Eb','Eb','A0','D7','D0','G7']
form=Asec+Asec+Bsec+Asec; ch=['Cm','Cm','Cm','D0/G7']+form+form; ch+=Asec[:3]
def at(b,beat): c=ch[b].split('/'); return c[-1] if beat>=2 else c[0]
sect=lambda b:'I' if b<4 else ['A1','A2','B1','A3','S1','S2','VB','A4'][((b-4)//8)%8]
rng=np.random.default_rng(77)
# --- kontrabas: spacer z dojsciem o pol tonu albo skala do nastepnej prymy
def low(pc,near):
    c=[p for p in range(28,51) if p%12==pc%12]; return min(c,key=lambda p:(abs(p-near),p))
bas=[];pos=36
def walk(b,n_beats,start,c,target):
    global pos
    _,sc,ct,_=Q[c]; out=[];p=start
    for k in range(n_beats):
        if k==0: q=p
        elif k==n_beats-1:
            tg=low(target,p); opts=[tg-1,tg+1]+[tg+d for d in(-2,2) if (tg+d)%12 in sc]; opts=[o for o in opts if 28<=o<=50 and o!=p]; q=min(opts,key=lambda o:abs(o-p)+rng.uniform(0,3))
        else:
            pool=[x for x in range(29,50) if x%12 in (ct if k==2 else sc) and 0<abs(x-p)<=7 and x not in out]; q=min(pool,key=lambda o:abs(abs(o-p)-2.5)+rng.uniform(0,2.5)+(max(0,o-46)+max(0,31-o))*.8)
        out.append(q);p=q
    pos=p; return out
half={'I','A1'}
for b in range(BARS):
    c0,c1=at(b,0),at(b,2); nx=Q[at(b+1,0)][0] if b+1<BARS else 36; se=sect(b)
    if se=='I':
        for x,d,p,v in((0,1.4,36,104),(1.5,.45,43,78),(2,1.2,46,94),(3.5,.45,43,84)) if b<3 else((0,1.8,38,100),(2,.95,43,98),(3,.9,47,96)): bas.append((b*4+x,d,p,v))
        pos=43; continue
    r=low(Q[c0][0],pos); same=b and at(b-1,2)==c0 and c0==c1
    if same: r=low(Q[c0][2][2],pos)
    if se in half:
        tg=low(nx,r); f=low(Q[c1][0] if c1!=c0 else Q[c0][2][2],r); 
        bas+= [(b*4,1.85,r,104),(b*4+2,1.3 if b%2 else 1.85,f,96)]
        if b%2: bas.append((b*4+3.5,.45,tg-1 if tg>f else tg+1,82))
        pos=f
    else:
        L=walk(b,4,r,c0,nx) if c0==c1 else walk(b,2,r,c0,Q[c1][0])+walk(b,2,low(Q[c1][0],pos),c1,nx)
        for k,p in enumerate(L):
            bas.append((b*4+k,.93,p,(104,97,101,95)[k]+int(rng.integers(-4,5))))
            if rng.random()<.10 and k in(1,3): bas.append((b*4+k+.5,.3,p,64))
# --- temat
A1=[(.5,67,.5),(1,72,.5),(1.5,75,1),(2.5,74,.5),(3,72,.5),(3.5,70,1.2),(5,67,.5),(5.5,70,.5),(6,72,1.6),
 (8.5,68,.5),(9,72,.5),(9.5,75,1),(10.5,74,.5),(11,72,.5),(11.5,68,1.2),(13,67,.5),(13.5,68,.5),(14,72,1.6),
 (16,77,1),(17,75,.5),(17.5,74,1),(18.5,72,.5),(19,68,.9),(20,71,.5),(20.5,68,.5),(21,67,.5),(21.5,65,1.2),(23,63,.5),(23.5,62,.5),
 (24,63,.5),(24.5,67,.5),(25,69,.5),(25.5,72,2.2)]
A2=A1[:-4]+[(24,63,.5),(24.5,67,.5),(25,69,.5),(25.5,74,.8),(26.5,72,2)]
B1=[(0,80,1.5),(1.5,79,.5),(2,77,1),(3,75,1),(4,74,2.4),(6.5,72,.5),(7,70,.9),(8,79,1.5),(9.5,77,.5),(10,75,1),(11,74,1),(12,70,2.8),
 (16,79,1.5),(17.5,75,.5),(18,72,1),(19,69,.9),(20,78,1.5),(21.5,75,.5),(22,72,1),(23,69,.9),(24,77,1.5),(25.5,75,.5),(26,74,1),(27,72,1),(28,71,.5),(28.5,74,.5),(29,77,.5),(29.5,80,1.7)]
def line(txt,o):
    out=[];sl=txt.replace('|',' ').split()
    for i,x in enumerate(sl):
        if x in'.-': continue
        d=1
        while i+d<len(sl) and sl[i+d]=='-': d+=1
        out.append((o+i/2,N(x),d/2))
    return out
SOLO='''. G4 Bb4 C5 Eb5 D5 C5 Bb4 | G4 - . . . F4 F#4 G4 | Ab4 C5 Eb5 G5 F5 Eb5 C5 Ab4 | Bb4 C5 - - . . C5 C5 |
D5 F5 Ab5 C6 Bb5 Ab5 G5 F5 | Eb5 D5 B4 Ab4 G4 F4 Eb4 D4 | Eb4 G4 C5 - - . . . | . . F5 Eb5 D5 C5 B4 D5 |
C5 - Eb5 - G5 - F#5 F5 | Eb5 C5 Bb4 C5 - . . . | . Ab4 C5 Eb5 G5 - Ab5 G5 | F5 Eb5 C5 Ab4 F4 - . . |
F5 - D5 Ab4 C5 - Bb4 Ab4 | B4 D5 F5 Ab5 G5 Eb5 D5 B4 | C5 Bb4 G4 Eb4 C4 - . . | . . . . G4 Bb4 C5 Eb5'''
VSOLO='''Ab5 - G5 F5 Eb5 C5 Ab4 C5 | D5 - - F5 G5 F5 D5 Bb4 | G4 Bb4 D5 F5 - Eb5 D5 Bb4 | G4 - - - . . G5 F#5 |
G5 Eb5 C5 A4 - . A4 C5 | Eb5 C5 A4 F#4 D4 - . . | F5 - Ab5 - C6 - Ab5 F5 | Eb5 D5 B4 Ab4 G4 - . .'''
vib=[];rh=[]
acc=lambda a,p:88+int(8*((a%1)==.5))+int((p-70)*.5)
for rep_ in(0,64):
    for se,m in((0,A1),(8,A2),(16,B1),(24,A2),(56,A2)):
        o=(4+rep_+se)*4
        for a,p,d in m:
            if (o+a)/4<BARS: 
                vib.append((o+a,max(d,.6),p,acc(a,p)))
                if se in(24,56): rh+=[(o+a,d*.9,p+12,70),(o+a,d*.9,p,64)]        # fortepian dolacza oktawa
                if se==8 and a>=16: vib.append((o+a,d,p-(4 if (p-4)%12 in Q[at(int((o+a)//4),a%4)][1] else 3),62))  # dwuglos
for a,p,d in line(SOLO,(4+32)*4): rh.append((a,d*.92,p,80+int(10*((a%1)==.5))+int(rng.integers(-6,7))+(6 if p>79 else 0)))
for a,p,d in line(VSOLO,(4+48)*4): vib.append((a,max(d,.6),p,acc(a,p)+int(rng.integers(-5,6))))
# --- akompaniament: rytmy zmieniaja sie co takt, bez powtorki dwa razy pod rzad
RH=[[(0,1.3),(1.5,.4)],[(1.5,1.6)],[(.5,.4),(2.5,1)],[(0,.5),(2.5,1.2)],[(1,.4),(2.5,.4)],[(1.5,.4),(3,.5)],[(2,.5),(3.5,.5)]]
lh=[];last=-1;prev=[63,67,70,74]
for b in range(BARS):
    se=sect(b)
    if se=='I' and b<2: continue
    k=int(rng.integers(0,len(RH)))
    while k==last or (se in('S1','S2') and k==0): k=int(rng.integers(0,len(RH)))
    last=k
    if ch[b]=='D0/G7': pat=[(0,1.2),(2,.5),(3.5,.4)]
    elif se in half and b%2==0: pat=[(0,2.6)]
    else: pat=RH[k]
    for x,d in pat:
        nb,c=(b+1,at(b+1,0)) if x==3.5 and b+1<BARS else (b,at(b,x)); V=Q[c][3]
        v=min(V,key=lambda v:abs(np.mean(v)-(60 if se in('S1','S2','A4','A3') else np.mean(prev)))) ; prev=v
        vel=(56 if se in('S1','S2') else 66)+int(rng.integers(-6,7))+(6 if x%1 else 0)
        for i,p in enumerate(v): lh.append((b*4+x,d,p,vel+(5 if i==3 else 0)))
# --- perkusja
ride,hh,kk,sn,cs,cr,br=[[] for _ in range(7)]
for b in range(BARS):
    o=b*4; se=sect(b); end=(b-3)%8==0 and b>3
    hh+=[(o+1,.5,44,86),(o+3,.5,44,90)]
    soft=se in('I','A1')
    if soft: br+=[(o+k,(.75,1,.8,1)[k]) for k in range(4)]; sn+=[(o+k,.4,38,v) for k,v in((1,50),(1.5,30),(3,54),(3.5,32))] if b>=2 else []
    else:
        ride+=[(o,1,51,82),(o+1,1,51,98),(o+1.5,.5,51,62),(o+2,1,51,84),(o+3,1,51,98),(o+3.5,.5,51,66)] if rng.random()>.2 else [(o,1,51,86),(o+1,1,51,96),(o+2,1,51,82),(o+2.5,.5,51,60),(o+3,1,51,98),(o+3.5,.5,51,64)]
        kk+=[(o+k,.5,36,38) for k in range(4)]
        if se in('A2','A3','A4','VB'): cs.append((o+3,.5,37,64))
        for x in(.5,1.5,2.5,3.5,2):
            if rng.random()<(.24 if se[0]=='S' else .13): sn.append((o+x,.3,38,int(rng.integers(34,66))))
        if rng.random()<.16: kk.append((o+rng.choice([1.5,2.5,3.5]),.5,36,72))
    if end: sn+=[(o+x,.3,p,v) for x,p,v in((2,38,60),(2.333,38,50),(2.667,45,66),(3,43,74),(3.5,38,82))]; kk.append((o+3.5,.5,36,80))
    if (b-4)%8==0 and b>4: cr.append((o,3,59 if (b-4)%16 else 49,66))
# akompaniament ustepuje melodii: wypada glos, ktory tarlby sie z nia o pol tonu
lh=[n for n in lh if not any(abs(n[2]-p) in(1,13) and min(a+d,n[0]+n[1])-max(a,n[0])>.3 for a,d,p,v in vib+rh)]
# poczatek powtorki = dokladnie ten sam material co pierwsze A, zeby petla zamykala sie bez sladu
def loop(L): return [n for n in L if n[0]<68*4]+[(n[0]+256,*n[1:]) for n in L if 16<=n[0]<(BARS-64)*4]
vib,rh,lh,bas,ride,hh,kk,sn,cs,cr,br=map(loop,(vib,rh,lh,bas,ride,hh,kk,sn,cs,cr,br))
# --- fortepian Salamander (Yamaha C5, Alexander Holm): najblizsza probka, wlasciwa sila uderzenia, wygaszenie przy puszczeniu
def piano(notes,root):
    fs={}
    for f in glob.glob(root+'/**/*v*.*',recursive=True):
        m=re.fullmatch(r'([A-G]#?)(\d)v(\d+)\.(wav|flac)',os.path.basename(f))
        if m: fs[(N(m[1]+m[2]),int(m[3]))]=f
    keys=sorted({k for k,_ in fs}); cache={}; o=np.zeros((2,S.n),np.float32)
    from fractions import Fraction; from scipy.interpolate import interp1d
    for a,d,p,v in notes:
        r=np.random.default_rng(zlib.crc32(repr((a%16,p,v)).encode())); v=int(np.clip(v+r.normal(0,3),20,122)); k=min(keys,key=lambda x:abs(x-p)); lay=int(np.clip(round(v/127*16),1,16)); key=(p,lay)
        if key not in cache:
            with pb.io.AudioFile(fs[(k,lay)]) as f: x=f.read(int(f.samplerate*7)); sr=f.samplerate
            ra=2**((p-k)/12)*sr/SR; n=int(x.shape[1]/ra)-2; ix=np.arange(n)*ra; j=ix.astype(int); w=ix-j; cache[key]=(x[:,j]*(1-w)+x[:,j+1]*w).astype(np.float32)
        x=cache[key]; t0=max(0,S.t(a)+r.normal(0,.005)); L=max(.09,S.t(a+d)-S.t(a)); i=int(t0*SR); m=min(x.shape[1],int((L+.35)*SR),S.n-i); e=np.ones(m); q=int(L*SR); e[q:]=np.exp(-np.arange(max(0,m-q))/(SR*.07)); e[-200:]*=np.linspace(1,0,200)[-min(200,m):]
        o[:,i:i+m]+=x[:,:m]*e*(.35+.65*v/127)
    return o
def swirl(where): # miotelki krecone po werblu
    r=np.random.default_rng(4); o=np.zeros((2,S.n),np.float32); n=int(S.st*SR*1.15); t=np.linspace(0,1,n); e=np.sin(np.pi*t)**1.3
    for a,v in where:
        i=int(S.t(a)*SR); m=min(n,S.n-i); y=bp(r.normal(0,1,n),1400,7500)*e*v; o[0,i:i+m]+=y[:m]; o[1,i:i+m]+=np.roll(y,60)[:m]
    return o
JK=32
S.add('pno',piano(rh+lh,os.environ.get('SALAMANDER','salamandergrandpiano')),fx=[pb.HighpassFilter(90),pb.PeakFilter(300,-2,.8),pb.PeakFilter(3500,1.5,.7),pb.Compressor(-22,2,15,180)],send=.16)
S.add('vib',S.gm(11,vib,hum=.007),fx=[pb.HighpassFilter(180),pb.PeakFilter(2500,-1.5,.8)],send=.26)
S.add('bas',S.gm(32,bas,hum=.004),fx=[pb.HighpassFilter(36),pb.Compressor(-22,3,14,140),pb.Distortion(3),pb.PeakFilter(900,3.5,.7),pb.PeakFilter(90,1.5,.8),pb.LowpassFilter(5200)],send=.05)
S.add('ride',S.gm(JK,ride,True,hum=.003),fx=[pb.HighpassFilter(400),pb.PeakFilter(4700,-7,5),pb.PeakFilter(3850,-4,5)],send=.12)
S.add('hat',S.gm(JK,hh,True,hum=.003),fx=[pb.HighpassFilter(500)],send=.1)
S.add('kick',S.gm(JK,kk,True,hum=.003),fx=[pb.LowpassFilter(2500)],send=.06)
S.add('snr',S.gm(40,sn,True,hum=.004),fx=[pb.HighpassFilter(160)],send=.2)
S.add('cs',S.gm(JK,cs,True,hum=.003),fx=[pb.HighpassFilter(250)],send=.25)
S.add('crash',S.gm(JK,cr,True),fx=[pb.HighpassFilter(300)],send=.2)
S.add('brush',swirl(br),send=.1)
S.wide=.85
S.post=[pb.PeakFilter(2200,2.5,.6),pb.HighShelfFilter(5000,2)]
if __name__=='__main__':
    X=S.mix(None,lufs=-14.5,room=.5); bar=4*60/BPM; S.st=bar/16; save(S,X,4,64)
