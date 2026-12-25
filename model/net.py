"""The RRDBNet generator used by Real-ESRGAN, without the basicsr dependency."""
import torch
from torch import nn
from torch.nn import functional as F

class DenseBlock(nn.Module):
    def __init__(self, nf=64, gc=32):
        super().__init__()
        for i in range(5):
            setattr(self, f"conv{i+1}", nn.Conv2d(nf + i * gc, nf if i == 4 else gc, 3, 1, 1))
    def forward(self, x):
        feats = [x]
        for i in range(1, 5):
            feats.append(F.leaky_relu(getattr(self, f"conv{i}")(torch.cat(feats, 1)), 0.2))
        return self.conv5(torch.cat(feats, 1)) * 0.2 + x

class RRDB(nn.Module):
    def __init__(self):
        super().__init__()
        self.rdb1, self.rdb2, self.rdb3 = DenseBlock(), DenseBlock(), DenseBlock()
    def forward(self, x):
        return self.rdb3(self.rdb2(self.rdb1(x))) * 0.2 + x

class RRDBNet(nn.Module):
    def __init__(self, nf=64, blocks=23):
        super().__init__()
        self.conv_first = nn.Conv2d(3, nf, 3, 1, 1)
        self.body = nn.Sequential(*[RRDB() for _ in range(blocks)])
        for n in ("conv_body", "conv_up1", "conv_up2", "conv_hr"):
            setattr(self, n, nn.Conv2d(nf, nf, 3, 1, 1))
        self.conv_last = nn.Conv2d(nf, 3, 3, 1, 1)
    def forward(self, x):
        f = self.conv_first(x)
        f = f + self.conv_body(self.body(f))
        for conv in (self.conv_up1, self.conv_up2):
            f = F.leaky_relu(conv(F.interpolate(f, scale_factor=2, mode="nearest")), 0.2)
        return self.conv_last(F.leaky_relu(self.conv_hr(f), 0.2))

def load(path):
    s = torch.load(path, map_location="cpu", weights_only=True)
    m = RRDBNet(); m.load_state_dict(s["params_ema"], strict=True)
    return m.eval()
