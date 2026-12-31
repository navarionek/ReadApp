from eng import *
S=Song('house',122,4+32+2+1,swing=.08)
S.wide=.6;S.T=dict(kick=-19.5,clap=-22,hat=-31,open=-26.5,perc=-28,crash=-28,pno=-18.5,org=-20,arp=-26,pad=-24,lead=-22,leadb=-27,ris=-28)
CH=[(37,[65,68,72,75]),(39,[67,70,74,77]),(41,[67,68,72,75]),(36,[67,70,72,75])]  # Dbmaj9 Eb9 Fm9 Cm7
CH[1]=(39,[65,67,70,75])
plan=[(i%4,'I') for i in range(4)]+[(i%4,'1') for i in range(8)]+[(i%4,'2') for i in range(8)]+[(i%4,'B') for i in range(8)]+[(i%4,'3') for i in range(8)]+[(i%4,'1') for i in range(3)]
m=[[(0,80,3),(3,77,3),(6,75,3),(10,77,2),(12,80,3)],[(0,82,3),(3,79,3),(6,77,3),(10,75,2),(13,77,3)],[(0,80,3),(3,77,3),(6,75,3),(10,72,2),(12,75,3)],[(0,79,4),(6,77,2),(8,75,4),(13,72,3)]]
m4=[(0,79,3),(3,82,3),(6,84,4),(10,82,2),(12,79,2),(14,75,2)]
pn,bs,sub,arp,pad,ld,K,C,H,O,perc=[[] for _ in range(11)]
for b,(i,ph) in enumerate(plan):
    o=b*16; r,v=CH[i]
    R=((0,2.2,104),(3,2,92),(6,2.6,98),(10,2,94),(13,2,88)) if i%2==0 else ((0,2.2,104),(3,2,92),(6,1.2,90),(8,1.4,84),(11,2,98),(14,1.6,90))
    calm= ph=='B' and b<24
    for x,d,vel in R:
        for p in v+[v[0]-12 if v[0]>60 else v[0]]: pn.append((o+x,d*(1 if not calm else 1.4),p,vel-(16 if calm else 0)))
        pn.append((o+x,d,v[1]+12,vel-8))
    if ph in'123':
        bs+=[(o+x,d,r+iv,vv) for x,d,iv,vv in((2,1.4,0,108),(3,.8,0,70),(6,1.6,0,106),(8,.8,12,84),(10,1.6,0,108),(11,.8,12,76),(14,1.5,0 if i!=3 else 0,106))]
        sub+=[(o,1.8,r,90)]
    if ph=='B': bs+=[(o,14,r,84)] if b<24 else [(o+x,1.2,r,90) for x in(2,6,10,14)]
    if ph in'2B3':
        seq=[v[0],v[2],v[3],v[1]+12,v[3],v[2]]
        arp+=[(o+x,1,seq[(b*16+x)%6]+12,66 if x%4 else 84) for x in range(16)]
    if ph in'B3': pad+=[(o,16,p,70) for p in v]+[(o,16,v[2]+12,50)]
    if ph=='3' or ph=='2' : ld+=[(o+a,d,p,100) for a,p,d in (m4 if b in(19,35) else m[i])]
    if ph=='B' and b>=24: ld+=[(o+a,d,p-12,84) for a,p,d in m[i]]
    drop=b in(19,35)
    if ph in'123':
        K+=[(o+x,1) for x in((0,4,8,12) if not drop else (0,4,8))]; C+=[(o+x,1) for x in(4,12)]+([(o+15,.5)] if i==3 else [])
        O+=[(o+x,.62) for x in(2,6,10,14)]; H+=[(o+x,.32 if x%4==0 else .2) for x in range(16) if x%4!=2]
        perc+=[(o+x,1,p,vv) for x,p,vv in((3,75,54),(6,75,66),(11,75,58),(14,75,70),(7,62,50),(15,63,60))]
    elif ph=='B':
        H+=[(o+x,.22) for x in range(0,16,2)]; C+=[(o+x,.7) for x in(4,12)] if b<26 else [(o+x,.4+x/40+(b-26)*.12) for x in range(0,16,2 if b==26 else 1)]
        if b>=24 and b<26: K+=[(o+x,.9) for x in(0,4,8,12)]
    else:
        H+=[(o+x,.3) for x in range(0,16,2)]; C+=[(o+x,.7) for x in(4,12)] if b>1 else []
S.kicks=[a for a,_ in K]
S.add('kick',S.hits(kick(190,50,.34,.45,9.5,2),K),-2.5)
S.add('clap',S.hits(clap(),C),-7.5,send=.3)
S.add('hat',S.hits(hat(65),H,.2),-12.5); S.add('open',S.hits(hat(15,4),O,-.1),-12,duck=.25)
S.add('perc',S.gm(0,perc,True),-12,[pb.HighpassFilter(250)],send=.25)
S.add('crash',S.gm(0,[(b*16,1,49,90) for b in(4,12,20,28,36)],True),-13,send=.25)
S.add('pno',S.gm(1,pn,hum=.003),-7.5,[pb.HighpassFilter(190),pb.PeakFilter(3200,3,.8),pb.Compressor(-22,3,6,110)],duck=.4,send=.24)
S.add('org',S.synth(bs,dec=5,bright=.5,sus=.45,det=3,odd=True,env=3),-4,[pb.HighpassFilter(38),pb.Distortion(3),pb.LowpassFilter(2600)],duck=.6)
S.add('arp',S.synth(arp,dec=11,bright=.9,det=8),-13,[pb.HighpassFilter(500),pb.Delay(S.st*3,.35,.28)],duck=.5,send=.3)
S.add('pad',S.gm(48,pad,hum=0),-13,[pb.HighpassFilter(300),pb.Chorus(.5,.25,mix=.4)],duck=.65,send=.35)
S.add('lead',S.synth(ld,dec=2.4,bright=1.8,sus=.3,det=11),-9,[pb.HighpassFilter(300),pb.LowpassFilter(8000),pb.Delay(S.st*3,.3,.2)],duck=.35,send=.26)
S.add('leadb',S.gm(9,[(a,d,p,80) for a,d,p,v in ld]),-16,send=.3)
x=np.zeros((2,S.n),np.float32)
for b0,L in((18,2),(26,2),(34,2)):
    rr=riser(L*16*S.st); i=int(b0*16*S.st*SR); x[:,i:i+rr.shape[1]]=rr
S.add('ris',x,-17,send=.3)
def sw(s,L): return lp_sweep(L,350,16000,0,int(4*16*s.st*SR))
save(S,S.mix(sw),4,32)
