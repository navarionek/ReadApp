from eng import *
S=Song('disco',114,4+32+2+1,swing=.10)
S.T=dict(kick=-20,clap=-22.5,snr=-27,hat=-31,open=-27.5,perc=-27,tam=-31,crash=-28,bas=-18.5,rh=-21.5,gtr=-23.5,str=-24,stab=-21.5,lead=-23,leadv=-21,lead2=-24,ris=-29)
A=[(41,[64,67,69,72]),(40,[64,68,71,74]),(45,[60,64,67,71]),None]  # F9 E7 Am9 Gm9-C13
B=[(38,[65,69,72,76]),(40,[67,71,74,76]),(41,[67,69,72,76]),(43,[65,69,71,76])]
def halves(sec,i): # [(krok, dl, bas, glosy)]
    if sec=='A': return [(0,16,*A[i])] if A[i] else [(0,8,43,[58,62,65,69]),(8,8,36,[58,62,64,69])]
    if i==7: return [(0,8,40,[64,69,71,74]),(8,8,40,[64,68,71,74])]
    return [(0,16,*B[i%4])]
# sekcje: intro 4, A1 8, A2 8, B 8, A3 8, potem powtorka A1
plan=[('A',i%4,'I') for i in range(4)]+[('A',i%4,'1') for i in range(8)]+[('A',i%4,'2') for i in range(8)]+[('B',i,'B') for i in range(8)]+[('A',i%4,'3') for i in range(8)]+[('A',i%4,'1') for i in range(3)]
bas,rh,gtr,stab,strs,hook,hook2,K,C,H,O,perc,tam,strh=[[] for _ in range(14)]
roots=[]
for b,(sec,i,ph) in enumerate(plan): roots+=[(b*16+a,r) for a,d,r,v in halves(sec,i)]
nextroot=lambda st:next((r for a,r in roots if a>st),41)
h=[[(0,76,3),(3,74,1),(4,76,2),(7,79,3),(10,76,2),(12,74,2),(14,72,2)],[(0,71,4),(6,74,2),(8,71,3),(11,68,3),(14,71,2)],
   [(0,72,3),(3,71,1),(4,72,2),(7,76,3),(10,74,2),(12,72,2),(14,69,2)],[(0,70,3),(3,72,1),(4,74,3),(8,76,4),(13,74,1),(14,72,1),(15,74,1)]]
h8=[(0,74,2),(2,77,2),(4,81,3),(8,79,3),(11,76,2),(13,74,2),(15,74,1)]
for b,(sec,i,ph) in enumerate(plan):
    o=b*16; last=(ph in '123' and b in(11,19,35)) or b==27; brk=b in(34,35)
    for a,d,r,v in halves(sec,i):
        # bas: oktawy z synkopa i dojscie do nastepnego dzwieku
        if ph!='I' or b>=2:
            nx=nextroot(o+a); ap=nx+(1 if (nx-r)<0 else -1)
            L=[(0,2,0,112),(2,1,12,80),(5,1,0,62),(6,1,12,96),(8,2,0,106),(10,1,12,92),(11,1,7,70),(12,1,12,92),(14,1.6,None,96)] if d==16 else [(0,2,0,112),(2,1,12,84),(4,1,7,84),(6,1.6,None,96)]
            for (x,dd,iv,vel) in L: bas.append((o+a+x,dd,ap if iv is None else r+iv,vel))
        # rhodes
        R=[(0,3,74),(3,2,60),(6,4,80),(11,1,58),(14,2,72)] if d==16 else [(0,3,76),(3,4,68)]
        if not brk:
            for x,dd,vel in R:
                for p in v: rh.append((o+a+x,dd,p,vel-6))
        # gitara: szesnastkowe kostkowanie
        G=[(2,1,82),(3,.5,46),(5,.5,54),(6,1,88),(9,.5,48),(10,1,84),(12,.5,52),(13,1,70),(15,.5,50)]
        for x,dd,vel in G:
            if x<d and (ph!='I' or b>=0):
                for p in v[1:]: gtr.append((o+a+x,dd*.8,p+(12 if p<64 else 0),vel))
        if ph in('2','3','B'):
            top=v[-1]+12; strs.append((o+a,d,top,74)); strs.append((o+a,d,v[1]+12,62)); strs.append((o+a,d,v[2],56))
        if ph=='B':
            for x,vel in((0,96),(3,80),(10,104)): 
                if x<d:
                    for p in v: stab.append((o+a+x,1.4 if x<10 else 2.6,p,vel))
        if ph=='3' and i%4==3:
            for x in(0,3,6):
                for p in v: stab.append((o+a+x,1.2,p,92)) if x<d else 0
    if ph in('2','3'):
        for a,p,d in (h8 if (b in(19,)) else h[i]): (hook).append((o+a,d,p,104)); 
        if ph=='3': 
            for a,p,d in h[i]: hook2.append((o+a,d,p-12,90))
    # perkusja
    if ph=='I':
        H+= [(o+x,.55 if x%4==2 else .3) for x in range(0,16,2)]; C+=[(o+x,.7) for x in(4,12)] if b>=1 else []
        if b>=2: K=K+[(o+x,1) for x in(0,4,8,12)] if b<3 else K+[(o+x,1) for x in(0,4,8)]
    else:
        if not brk: K+=[(o+x,1) for x in(0,4,8,12)]
        else: K+=[(o,1)] if b==34 else []
        C+=[(o+x,.95) for x in(4,12)]
        O+=[(o+x,.55) for x in(2,6,10,14)] ; H+=[(o+x,(.34 if x%4==0 else .2)) for x in range(16) if x%4!=2]
        perc+=[(o+x,1,p,v) for x,p,v in((3,63,70),(6,64,84),(7,64,56),(10,63,66),(11,62,60),(14,64,90),(15,64,60))]
        if ph in'23B': tam+=[(o+x,1,54,60 if x%4 else 84) for x in range(0,16,2)]
        if last: perc+=[(o+x,1,p,v) for x,p,v in((8,48,96),(9,48,80),(10,47,100),(11,47,84),(12,45,106),(13,45,90),(14,43,112),(15,38,112))]
S.kicks=[a for a,_ in K]
crash=[(b*16,1,49,88) for b in(4,12,20,28,36)]
S.add('kick',S.hits(kick(),K),-3.5)
S.add('clap',S.hits(clap(),C),-9,send=.22)
S.add('snr',S.gm(0,[(a,1,38,86) for a,_ in C],True),-15,[pb.HighpassFilter(180)],send=.12)
S.add('hat',S.hits(hat(60),H,.18),-12)
S.add('open',S.hits(hat(16,4),O,-.12),-13.5,duck=.25)
S.add('perc',S.gm(0,perc,True),-10,[pb.HighpassFilter(200)],send=.18)
S.add('tam',S.gm(0,tam,True),-17,send=.1)
S.add('crash',S.gm(0,crash,True),-13,send=.2)
S.add('bas',S.gm(33,bas,hum=.002),-2.5,[pb.HighpassFilter(38),pb.Compressor(-22,4,8,110),pb.Distortion(4),pb.LowpassFilter(3800),pb.PeakFilter(900,3,.8)],duck=.45)
S.add('rh',S.gm(4,rh),-9,[pb.HighpassFilter(170),pb.Chorus(rate_hz=.8,depth=.18,mix=.35),pb.PeakFilter(2400,2.5,.8)],duck=.35,send=.16)
S.add('gtr',S.gm(27,gtr,hum=.003),-12.5,[pb.HighpassFilter(420),pb.PeakFilter(2600,4,.9),pb.Compressor(-24,3,4,90),pb.Phaser(rate_hz=.35,depth=.45,mix=.35)],send=.12)
S.add('str',S.gm(48,strs,hum=.0),-13,[pb.HighpassFilter(380),pb.HighShelfFilter(5000,3)],duck=.4,send=.35)
S.add('stab',S.gm(61,stab,hum=.003),-11.5,[pb.HighpassFilter(260),pb.Compressor(-20,3,5,100)],duck=.15,send=.25)
S.add('lead',S.synth(hook,dec=2.2,bright=1.5,sus=.25,det=9),-8.5,[pb.HighpassFilter(300),pb.LowpassFilter(7500),pb.Delay(S.st*3,.25,.18)],duck=.2,send=.22)
S.add('leadv',S.gm(11,[(a,d,p,96) for a,d,p,v in hook]),-9,[pb.Delay(S.st*3,.25,.15)],duck=.1,send=.25)
S.add('lead2',S.gm(61,hook2),-14,[pb.HighpassFilter(250)],duck=.15,send=.2)
r=riser(2*16*S.st); x=np.zeros((2,S.n),np.float32); i=int(34*16*S.st*SR); x[:,i:i+r.shape[1]]=r; S.add('ris',x,-19,send=.2)
def sw(s,L):
    e=int(4*16*s.st*SR); y=lp_sweep(L,320,16000,0,e); return y
X=S.mix(sw); save(S,X,4,32)
if __name__=='__main__': pass
