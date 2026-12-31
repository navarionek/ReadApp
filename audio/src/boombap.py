from eng import *
S=Song('boombap',88,2+24+2+1,swing=.30)
S.T=dict(kick=-19,snr=-20,clap=-29,hat=-31,ride=-31,bas=-18.5,sub=-24,rh=-20.5,pno=-25.5,vib=-20.5,str=-26,brs=-24,win=-42)
A=[(36,[63,67,70,74]),(41,[63,67,69,74]),(34,[62,65,69,72]),(43,[59,65,70,75])]   # Cm9 F13 Bbmaj9 G7alt
B=[(39,[62,67,70,74]),(38,[60,66,69,75]),(43,[62,65,69,70]),(36,[64,67,70,74])]   # Ebmaj7 D7b9 Gm9 C9
plan=[('A',i,'I') for i in(2,3)]+[('A',i%4,'1') for i in range(8)]+[('B',i%4,'B') for i in range(8)]+[('A',i%4,'2') for i in range(8)]+[('A',i%4,'1') for i in range(3)]
bas,rh,pno,vib,flt,K,C,G,H,ride,strs,brs=[[] for _ in range(12)]
get=lambda b:(A if plan[b][0]=='A' else B)[plan[b][1]]
m=[[(2,75,2),(4,74,2),(6,70,2),(8,67,4),(14,70,2)],[(0,72,3),(3,69,3),(8,67,2),(10,69,2),(12,72,3)],[(0,74,4),(6,72,2),(8,69,2),(10,65,5)],[(2,65,2),(4,70,2),(6,71,2),(8,75,3),(11,74,1),(12,71,3)]]
m2=[[(2,79,2),(4,77,2),(6,75,2),(8,74,4),(14,70,2)],[(0,69,3),(3,72,3),(6,74,2),(8,77,5)],[(0,77,2),(2,74,2),(4,72,2),(6,69,2),(8,74,6)],[(2,75,2),(4,74,2),(6,71,2),(8,67,2),(10,65,2),(12,71,2),(14,74,2)]]
for b,(sec,i,ph) in enumerate(plan):
    o=b*16; r,v=get(b); nx=get(b+1)[0] if b+1<len(plan) else 41; ap=nx+(1 if nx<r else -1); r5=r+7
    if ph!='I': bas+=[(o,5,r,112),(6,1.5,r,74),(8,2,r5,92),(10,3.4,r+12,98),(14,1.8,ap,94)] if False else [(o+0,5,r,112),(o+6,1.4,r,72),(o+8,1.8,r5,92),(o+10,3.4,r+12 if r<41 else r,98),(o+14,1.8,ap,94)]
    for x,d,vel in((0,5,80),(7,2.5,58),(10,5,70)):
        for k,p in enumerate(v): rh.append((o+x+k*.06,d,p,vel))
    # sampelek pianina: krotkie, pociete akordy
    if ph!='I':
        for x,d,vel in ((3,1.2,72),(6,.8,60),(11,1.3,76)) if i%2==0 else ((2,.8,62),(5,1.4,74),(13,1,66)):
            for p in v[1:]: pno.append((o+x,d,p+12,vel))
    if ph in '1I' and (b>=2) and (b-2)%8<8: vib+=[(o+a,d,p,92) for a,p,d in m[i]] if (b-2)%8>=0 and b<26 or b>=26 else []
    if ph=='2': vib+=[(o+a,d,p,92) for a,p,d in m2[i]]; flt+=[(o+a,d,p-12,70) for a,p,d in m2[i]] if False else []
    if ph=='B':
        strs+=[(o,16,p+12,62) for p in v[1:]]; 
        if i%2==0: brs+=[(o+x,d,p,vel) for x,d,vel in((10,1.2,84),(12,1.2,72),(14,2,92)) for p in v[1:]]
    if ph=='2': strs+=[(o,16,v[-1]+12,54),(o,16,v[1]+12,48)]
    if ph!='I':
        fill=b in(9,17,25)
        K+=[(o,1),(o+7,.72),(o+10,.92)]+([(o+3,.5)] if i%2 else [])
        C+=[(o+4,1),(o+12,1)]; G+=[(o+x,vv) for x,vv in((9,30),(15,36),(6,24))]
        H+=[(o+x,.5 if x%4==0 else .34 if x%2==0 else .16) for x in range(16) if x%2==0 or x in(3,7,11,15)]
        if ph in'2B': ride+=[(o+x,2,51,58 if x%8 else 72) for x in(0,4,6,8,12,14)]
        if fill: G+=[(o+13,60),(o+14,84),(o+15,96)]
    else: H+=[(o+x,.35) for x in(0,4,8,12)]; K+=[(o+14,.8)] if b==1 else []
S.kicks=[a for a,_ in K]
S.add('kick',S.hits(kick(130,52,.4,.5,8.5,2.2),K),-3)
S.add('snr',S.gm(8,[(a,2,38,122) for a,_ in C]+[(a,1,38,v) for a,v in G],True,hum=.003),-3.5,[pb.HighpassFilter(140),pb.Compressor(-18,4,6,90),pb.Distortion(6),pb.Bitcrush(12),pb.LowpassFilter(8500)],send=.14)
S.add('clap',S.hits(clap(),[(a+.12,.5) for a,_ in C]),-13,send=.15)
S.add('hat',S.hits(sosfilt(butter(2,9500/(SR/2),output='sos'),hat(70)).astype(np.float32),H,.2),-11)
S.add('ride',S.gm(0,ride,True),-17,[pb.HighpassFilter(2500)],send=.1)
S.add('bas',S.gm(32,bas,hum=.003),1,[pb.Compressor(-22,3.5,12,120),pb.LowpassFilter(2600),pb.PeakFilter(110,3,.8)],duck=.3)
S.add('sub',S.synth([(a,d,p,v) for a,d,p,v in bas],dec=1.2,bright=.12,det=0,sus=.3,atk=.01),-10,[pb.LowpassFilter(160)],duck=.3)
lofi=[pb.HighpassFilter(150),pb.Chorus(.6,.22,mix=.4),pb.Distortion(5),pb.LowpassFilter(5200)]
S.add('rh',S.gm(4,rh,hum=.005),-7.5,lofi,duck=.3,send=.18)
S.add('pno',S.gm(0,pno),-14,[pb.HighpassFilter(400),pb.LowpassFilter(3800),pb.Distortion(8),pb.Bitcrush(10)],duck=.2,send=.2)
S.add('vib',S.gm(11,vib,hum=.006),-5,[pb.Delay(S.st*3,.28,.2)],send=.3)
S.add('str',S.gm(48,strs,hum=0),-14,[pb.HighpassFilter(350),pb.LowpassFilter(6500)],duck=.3,send=.4)
S.add('brs',S.gm(61,brs),-14,[pb.HighpassFilter(250),pb.LowpassFilter(6000)],send=.3)
r=np.random.default_rng(9); v=np.zeros((2,S.n),np.float32)
for i in r.integers(0,S.n,int(S.n/SR*5)): v[r.integers(0,2),i]=r.uniform(.1,1)
S.add('win',v,-17,[pb.HighpassFilter(900),pb.LowpassFilter(6000)])
def sw(s,L): return lp_sweep(L,500,16000,0,int(2*16*s.st*SR))
save(S,S.mix(sw,room=.45),2,24)
