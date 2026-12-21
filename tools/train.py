"""Temporal JEPA adapted from JEPA Table Tennis. Run from repo root, torch CPU.
Each sequence is a synthetic racket moving through a descending shuttle.
Predict a future window's embedding and decode lateral aim, depth and tempo.
Only observations strictly before impact are used as context.
"""
from copy import deepcopy
from pathlib import Path
import json, base64
import torch as t
from torch import nn
from torch.nn import functional as F
t.manual_seed(1406)
t.set_num_threads(4)
n, split = 24000, 21000
def rand(a,b):
    return (b-a)*t.rand(n,1)+a
time=t.arange(-20,13)/72
angle=rand(-.87,.87)
vx,vy,vz=rand(-3.6,3.6),rand(-4,4),rand(-11,-1)
x,y,z=rand(-.7,.7),rand(.85,2.05),rand(-.9,-.4)
loft=rand(-.43,.47)
bend=rand(-1.6,1.6)
a=angle+time*bend
b=loft+time*rand(-1.3,1.3)
# A short acceleration through impact, variable tilt and a follow-through.
dt=.105*t.tanh(time/.105)
seq=t.stack([x+vx*dt+time**2*rand(-2,2),y+vy*dt,z+vz*dt,
             a.sin()*b.cos(),b.sin(),-a.cos()*b.cos(),
             x+time*rand(-.55,.55),y+time*rand(-6,-1),z+time*rand(2.5,7)],-1)
seq[:,:,:3]+=t.randn_like(seq[:,:,:3])*.007
dest=(angle.sin()*loft.cos()*2.5+vx*.19).clamp(-2.45,2.45)
length=(3.6+loft.sin()*2.4-vz*.22+vy*.23).clamp(1.2,6.35)
tempo=(-vz/11)
offset=t.tensor([0,1.4,-.65,0,0,-1,0,1.4,-.65])
scale=t.tensor([1,1,1,2,2,2,1,1,1])
gain=t.tensor([7,7,4,10,10,10,9,4,4])
def pair(ids,lead):
    idx=20-lead[:,None]+t.arange(-10,1,2)
    def obs(idx):
        o=seq[ids[:,None],idx]
        return t.cat([(o[:,-1]-offset)*scale,(o.diff(dim=1)*gain).flatten(1)],1)
    return obs(idx),obs(idx+12)
def block(d,h):
    return nn.Sequential(nn.Linear(d,h),nn.ReLU(),nn.Linear(h,32),nn.LayerNorm(32,elementwise_affine=False))
enc=block(54,64)
teacher=deepcopy(enc).requires_grad_(False)
pred=block(32,48)
head=nn.Sequential(nn.Linear(32,24),nn.ReLU(),nn.Linear(24,4))
model=nn.Sequential(enc,pred,head)
opt=t.optim.AdamW(model.parameters(),lr=.002)
sched=t.optim.lr_scheduler.CosineAnnealingLR(opt,34,eta_min=.00015)
for epoch in range(34):
    for ids in t.randperm(split).split(384):
        past,future=pair(ids,t.randint(1,11,ids.shape))
        z=enc(past)
        f=pred(z)
        x,raw,d,v=head(f).split(1,1)
        sigma=.05+F.softplus(raw)
        e=(x-dest[ids]).abs()
        loss=F.mse_loss(f,teacher(future))+.55*F.relu(.7-z.std(0)).mean()
        loss+=.32*(e/sigma+sigma.log()+e.square()).mean()+.48*F.l1_loss(d,length[ids])+F.l1_loss(v,tempo[ids])
        opt.zero_grad(set_to_none=True)
        loss.backward()
        nn.utils.clip_grad_norm_(model.parameters(),1)
        opt.step()
        with t.no_grad():
            for target,weight in zip(teacher.parameters(),enc.parameters()):
                target.lerp_(weight,.012)
    sched.step()
def pack(x):
    return base64.b64encode(x.detach().numpy().astype('<f4').tobytes()).decode()
layers=[dict(n=m.out_features,w=pack(m.weight),b=pack(m.bias)) for m in model.modules() if isinstance(m,nn.Linear)]
Path('tour/stroke-jepa.json').write_text(json.dumps(dict(offset=offset.tolist(),scale=scale.tolist(),gain=gain.tolist(),layers=layers)))
with t.no_grad():
    ids=t.arange(split,n)
    report={}
    for lead in [2,5,9]:
        past,future=pair(ids,t.full_like(ids,lead))
        p=pred(enc(past))
        out=head(p)
        report[lead]=dict(aim_mae_m=F.l1_loss(out[:,0:1],dest[ids]).item(),depth_mae_m=F.l1_loss(out[:,2:3],length[ids]).item(),
                          latent_mse=F.mse_loss(p,teacher(future)).item(),shuffled=F.mse_loss(p,teacher(future).roll(1,0)).item())
        if lead==5:
            Path('tests/vector.json').write_text(json.dumps(dict(trace=seq[split,5:16:2].flatten().tolist(),out=out[0].tolist())))
    print(report)
    Path('docs/forecast.json').write_text(json.dumps(report,indent=2))
