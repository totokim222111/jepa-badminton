"""Train the two reading models on strokes from tools/strokes.mjs. CPU torch.

    python tools/train.py .cache/strokes stroke
    python tools/train.py .cache/strokes body
    python tools/train.py .cache/strokes export

Both are temporal JEPAs: a context encoder and a predictor match an EMA
teacher's embedding of a later window. The stroke model also decodes where the
swing is going. The body model is trained for what the game does with it: a
ridge regression on its latent must learn a new player from a few shots.

For comparison, the same networks can be trained another way and kept apart
from the game in .cache/nets-<mode>-<seed>.json:

    python tools/train.py .cache/strokes stroke --mode direct --seed 1
    python tools/train.py .cache/strokes body --mode direct --seed 1
    python tools/train.py .cache/strokes export --mode direct --seed 1

direct  plain supervised networks that predict the landing point
meta    learns to learn a player as the game does, without the JEPA loss
jepa    the game's own recipe
"""
from copy import deepcopy
from pathlib import Path
import argparse, base64, glob, json, sys, time
import numpy as np
import torch as t
from torch import nn
from torch.nn import functional as F
cli = argparse.ArgumentParser()
cli.add_argument('data')
cli.add_argument('part', choices=['stroke', 'body', 'export'])
cli.add_argument('--threads', type=int, default=1)
cli.add_argument('--steps', type=int)
cli.add_argument('--mode', choices=['jepa', 'meta', 'direct'], default='jepa')
cli.add_argument('--seed', type=int)
cli = cli.parse_args()
t.manual_seed(1406 if cli.seed is None else cli.seed)
t.set_num_threads(cli.threads)
part, mode = cli.part, cli.mode
saved = Path('.cache')
# Only the default run may touch the weights in the game.
tag = '' if mode == 'jepa' and cli.seed is None else f'-{mode}-{cli.seed or 0}'

KEEP, C, EACH = 34, 18, 24
raw = np.concatenate([np.fromfile(f, '<f4') for f in sorted(glob.glob(cli.data + '-[0-9]*.bin'))]).reshape(-1, KEEP * C + KEEP + 8)
order = np.argsort(raw[:, -3], kind='stable')
data = t.from_numpy(raw[order])
data = data[:len(data) // EACH * EACH]
seq, wait, meta = data[:, :KEEP * C].reshape(-1, KEEP, C), data[:, KEEP * C:-8], data[:, -8:]
contact, x, depth, speed, fresh = meta[:, :2], meta[:, 2:3], meta[:, 3:4], meta[:, 4:5], meta[:, 6]
goal = t.cat([x / 2.5, (depth - 4.8) / 1.6, speed / 40 - 1], 1).clamp(-1.2, 1.2)
players = len(data) // EACH
split = int(players * .93)
print(players, 'players', len(data), 'strokes', flush=True)

class Window(nn.Module):
    """Newest sample plus the change between earlier ones, scaled to unit size."""
    def __init__(self, pick, stride, end):
        super().__init__()
        self.pick, self.stride = t.tensor(pick), stride
        o = seq[:split * EACH, end][:, pick]
        d = seq[:split * EACH, end][:, pick] - seq[:split * EACH, end - stride][:, pick]
        self.offset = o.mean(0)
        self.scale = 1 / o.std(0).clamp_min(.04)
        self.gain = 1 / d.std(0).clamp_min(.012)
    def forward(self, ids, end):
        o = seq[ids[:, None], end[:, None] + t.arange(-5, 1) * self.stride][:, :, self.pick]
        return t.cat([(o[:, -1] - self.offset) * self.scale, (o.diff(dim=1) * self.gain).flatten(1)], 1).clamp(-6, 6)
def block(d, h, k):
    return nn.Sequential(nn.Linear(d, h), nn.ReLU(), nn.Linear(h, k), nn.LayerNorm(k, elementwise_affine=False))
def follow(teacher, model, k=.012):
    with t.no_grad():
        for a, b in zip(teacher.parameters(), model.parameters()):
            a.lerp_(b, k)
def alive(z):
    return F.relu(.7 - z.std(0)).mean()

# Racket: six samples, 28 ms apart. Leads of 1-9 samples before contact.
view = Window(list(range(9)), 1, KEEP - 3)
enc, pred = block(54, 96, 32), block(32, 48, 32)
head = nn.Sequential(nn.Linear(32, 32), nn.ReLU(), nn.Linear(32, 4))
teacher = deepcopy(enc).requires_grad_(False)
stroke = nn.Sequential(enc, pred, head)
if part == 'stroke':
    steps, batch = cli.steps or 5200, 768
    opt = t.optim.AdamW(stroke.parameters(), lr=.002)
    sched = t.optim.lr_scheduler.CosineAnnealingLR(opt, steps, eta_min=.0001)
    began = time.time()
    for step in range(steps):
        ids = t.randint(split * EACH, (batch,))
        lead = t.minimum(t.randint(1, 10, (batch,)), (fresh[ids] - 6).long().clamp_min(1))
        end = KEEP - 1 - lead
        f = pred(enc(view(ids, end)))
        px, spread, d, v = head(f).split(1, 1)
        sigma = .05 + F.softplus(spread)
        e = (px - x[ids]).abs()
        loss = 0
        if mode == 'jepa':
            loss = F.mse_loss(f, teacher(view(ids, (end + 4).clamp_max(KEEP - 1)))) + .5 * alive(f)
        loss = loss + .5 * (e / sigma + sigma.log()).mean() + .3 * F.smooth_l1_loss(d, depth[ids]) + .3 * F.smooth_l1_loss(v, speed[ids] / 40)
        opt.zero_grad(set_to_none=True); loss.backward()
        nn.utils.clip_grad_norm_(stroke.parameters(), 1)
        opt.step(); sched.step(); follow(teacher, enc)
    print('stroke', round(time.time() - began), 's', flush=True)
    t.save(stroke.state_dict(), saved / f'stroke{tag}.pt')
    sys.exit()

# Body: six samples, 83 ms apart. Racket position, gaze, head and free hand.
wide = Window([0, 1, 2] + list(range(9, 18)), 3, KEEP - 9)
def scene(ids, end):
    free = (seq[ids, end][:, 15:18].abs().sum(1, keepdim=True) > 0).float()
    return t.cat([wide(ids, end), free, contact[ids], wait[ids, end][:, None]], 1)
benc, bpred, bhead = block(76, 64, 16), block(16, 32, 16), nn.Linear(16, 3)
bteacher = deepcopy(benc).requires_grad_(False)
body = nn.Sequential(benc, bpred, bhead)
log_ridge = nn.Parameter(t.tensor(1.5))
def adapt(z, y, shown):
    """Closed-form personal layer from `shown` shots, tested on the others."""
    prior = bhead(z)
    if mode == 'direct':
        prior = prior.detach()
    phi = t.cat([z, t.ones_like(z[..., :1])], -1)
    a, r = phi * shown[..., None], (y - prior) * shown[..., None]
    A = a.transpose(1, 2) @ a + log_ridge.exp() * t.eye(17)
    return prior, prior + phi @ t.linalg.solve(A, a.transpose(1, 2) @ r)
if part == 'body':
    weight = t.tensor([1., .35, .2])
    steps, group = cli.steps or 6500, 40
    opt = t.optim.AdamW([*body.parameters(), log_ridge], lr=.002)
    sched = t.optim.lr_scheduler.CosineAnnealingLR(opt, steps, eta_min=.0001)
    began = time.time()
    for step in range(steps):
        who = t.randint(split, (group,))
        ids = (who[:, None] * EACH + t.arange(EACH)).flatten()
        end = t.randint(16, 29, ids.shape)
        z = bpred(benc(scene(ids, end)))
        y = goal[ids].view(group, EACH, 3)
        shown = (t.rand(group, EACH) < t.rand(group, 1) * .8 + .1).float()
        # A plain network never hears about players. Only its ridge is tuned.
        prior, fit = adapt(z.view(group, EACH, 16).detach() if mode == 'direct' else z.view(group, EACH, 16), y, shown)
        if mode == 'direct':
            prior = bhead(z).view(group, EACH, 3)
        test = (1 - shown)[..., None]
        loss = ((fit - y) ** 2 * weight * test).sum() / test.sum() * 3 + ((prior - y) ** 2 * weight).mean()
        if mode == 'jepa':
            loss = loss + .15 * F.mse_loss(z, bteacher(scene(ids, end + 5))) + .3 * alive(z)
        opt.zero_grad(set_to_none=True); loss.backward()
        nn.utils.clip_grad_norm_([*body.parameters(), log_ridge], 1)
        opt.step(); sched.step(); follow(bteacher, benc)
    print('body', round(time.time() - began), 's  ridge', round(log_ridge.exp().item(), 2), flush=True)
    t.save([body.state_dict(), log_ridge.item()], saved / f'body{tag}.pt')
    sys.exit()

stroke.load_state_dict(t.load(saved / f'stroke{tag}.pt'))
state, value = t.load(saved / f'body{tag}.pt')
body.load_state_dict(state)
log_ridge.data.fill_(value)
# Held-out players only.
report = {'players': players, 'strokes': len(data), 'stroke': {}, 'body': {}}
with t.no_grad():
    ids = t.arange(split * EACH, len(data))
    for lead in [2, 5, 8]:
        ok = ids[fresh[ids] >= 6 + lead]
        out = stroke(view(ok, t.full_like(ok, KEEP - 1 - lead)))
        report['stroke'][round(lead / 36 * 1000)] = dict(
            aim_mae_m=F.l1_loss(out[:, :1], x[ok]).item(), depth_mae_m=F.l1_loss(out[:, 2:3], depth[ok]).item(),
            depth_guess_m=(depth[ok] - depth[ok].median()).abs().mean().item(), sigma=(.05 + F.softplus(out[:, 1])).mean().item())
    n = players - split
    for end in [22, 28]:
        z = body[:2](scene(ids, t.full_like(ids, end))).view(n, EACH, 16)
        y = goal[ids].view(n, EACH, 3)
        row = {}
        for k in [0, 4, 8, 16]:
            shown = t.zeros(n, EACH); shown[:, :k] = 1
            _, fit = adapt(z, y, shown)
            q = slice(16, None)
            row[k] = round(1 - ((fit - y)[:, q, 0] ** 2).mean().item() / y[:, q, 0].var().item(), 3)
        report['body'][round((KEEP - 1 - end) / 36 * 1000)] = {'explained_after_shots': row}
print(json.dumps(report, indent=1))

def pack(v):
    return base64.b64encode(v.detach().numpy().astype('<f4').tobytes()).decode()
def export(net, view):
    layers = []
    for m in [m for m in net.modules() if not isinstance(m, nn.Sequential)]:
        if isinstance(m, nn.Linear): layers.append(dict(n=m.out_features, f='', w=pack(m.weight), b=pack(m.bias)))
        else: layers[-1]['f'] = 'relu' if isinstance(m, nn.ReLU) else 'norm'
    return dict(pick=view.pick.tolist(), stride=view.stride, offset=view.offset.tolist(), scale=view.scale.tolist(), gain=view.gain.tolist(), layers=layers)
Path(f'.cache/nets{tag}.json' if tag else 'tour/stroke-jepa.json').write_text(json.dumps(dict(version=2, ridge=log_ridge.exp().item(), nets=dict(stroke=export(stroke, view), body=export(body, wide)))))
if tag:
    sys.exit()
Path('docs/forecast.json').write_text(json.dumps(report, indent=2))
# A held-out stroke for the browser code to reproduce.
with t.no_grad():
    i = t.tensor([split * EACH + 3]); end = t.tensor([26])
    ring = seq[i, 11:27].flatten()
    Path('tests/vector.json').write_text(json.dumps(dict(ring=ring.tolist(), contact=[*contact[i][0].tolist(), wait[i, 26].item()],
        stroke=stroke(view(i, end))[0].tolist(), latent=body[:2](scene(i, end))[0].tolist(), body=body(scene(i, end))[0].tolist())))
