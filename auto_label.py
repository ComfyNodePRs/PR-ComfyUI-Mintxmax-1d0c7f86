"""Single-product artwork registration. No model calls at pack import or image uploads."""
import hashlib
from functools import lru_cache
from pathlib import Path

import numpy as np
import torch

CHECKSUM = "d094564230ecab7d3984c0fae055dce9e80050c0fd2fdcf96b165576af5e8571"


class Uncertain(ValueError):
    pass


def require(ok, reason):
    if not ok:
        raise Uncertain(reason)


@lru_cache(maxsize=1)
def model(path, mtime):
    from kornia.feature.xfeat import XFeat
    from safetensors.torch import load_file
    require(hashlib.sha256(Path(path).read_bytes()).hexdigest() == CHECKSUM,
            "XFeat checkpoint mismatch. Run install_auto.py again.")
    with torch.random.fork_rng(devices=[]):
        net = XFeat(top_k=3000).eval()
    net.net.load_state_dict(load_file(path, device="cpu"))
    return net


def features(cv, net, rgb):
    h, w = rgb.shape[:2]
    require(min(h, w) >= 48, "Image too small for reliable registration.")
    scale = min(1., 1440/max(h, w))
    small = cv.resize(rgb, (round(w*scale), round(h*scale)), interpolation=cv.INTER_AREA)
    gray = cv.cvtColor(small, cv.COLOR_RGB2GRAY)
    sift = cv.SIFT_create(nfeatures=3200, contrastThreshold=.02)
    kp, desc = sift.detectAndCompute(gray, None)
    result = []
    if desc is not None:
        desc = np.sqrt(desc/np.maximum(desc.sum(1, keepdims=True), 1e-6))
        result.append((np.float32([p.pt for p in kp])/scale, desc))
    else:
        result.append((None, None))
    # Normalize the long edge for learned features, independent of original resolution.
    factor = min(2., 960/max(h, w))
    sw, sh = (max(32, round(n*factor)) for n in (w, h))
    small = cv.resize(gray, (sw, sh), interpolation=cv.INTER_AREA)
    x = torch.from_numpy(small).float()[None, None]/255.
    with torch.inference_mode():
        f = net.detectAndCompute(x)[0]
    result.append((f["keypoints"].numpy()*np.float32([w/sw, h/sh]), f["descriptors"].numpy()))
    return result


def pairs(cv, first, second):
    matches = []
    matcher = cv.BFMatcher(cv.NORM_L2)
    for (pa, da), (pb, db), ratio in zip(first, second, (.77, .84)):
        if da is None or db is None or min(len(da), len(db)) < 2:
            continue
        reverse = {m.queryIdx:m.trainIdx for m in matcher.match(db, da)}
        for m, n in matcher.knnMatch(da, db, k=2):
            if reverse.get(m.trainIdx) == m.queryIdx and m.distance < ratio*n.distance:
                matches.append([*pa[m.queryIdx], *pb[m.trainIdx]])
    return np.float32(matches).reshape(-1, 4)


def warp_pts(cv, m, pts):
    return cv.perspectiveTransform(np.float32(pts).reshape(-1, 1, 2), m).reshape(-1, 2)


def register(cv, data, shape, name):
    reason = name + " lacks enough matching detail."
    require(len(data) >= 12, reason)
    tol = max(2.8, max(shape[:2])*.004)
    p, q = data[:, :2].copy(), data[:, 2:].copy()
    H, flags = cv.findHomography(p, q, cv.USAC_MAGSAC, tol, maxIters=6000, confidence=.999)
    require(H is not None and np.isfinite(H).all(), reason)
    good = flags.ravel().astype(bool)
    require(good.sum() >= 12 and good.mean() >= .22, reason)
    p, q = p[good], q[good]
    require(np.median(np.linalg.norm(warp_pts(cv,H,p)-q,axis=1)) <= tol*.75, reason)
    require(len(np.unique(np.round(q/4), axis=0)) >= 10, reason)
    return H, p, q


def check_projection(cv, H, support, bounds, shape):
    h, w = shape[:2]
    box = warp_pts(cv, H, bounds)
    area = cv.contourArea(box, oriented=True)
    require(cv.isContourConvex(box) and 800 < area < h*w*.96 and
            (box >= -1).all() and (box <= [w, h]).all(),
            "Label is clipped, mirrored or has implausible bounds.")
    sides = np.linalg.norm(box-np.roll(box, 1, axis=0), axis=1)
    require(sides.min() >= 24 and np.max(sides/np.roll(sides, 2)) < 2.4,
            "Perspective too extreme.")
    span = np.ptp(bounds, axis=0)
    norm = (support-bounds[0])/span
    norm = norm[((norm >= -.02) & (norm <= 1.02)).all(1)]
    require(len(norm)>=10 and np.min(np.ptp(norm, axis=0))>.48 and
            cv.contourArea(cv.convexHull(np.float32(norm)))>.16,
            "Only part of the artwork could be verified.")
    return box


def remap_grid(cv, box, H, p, q):
    # Correct gentle curvature only where multiple nearby inliers support it.
    left, top = np.maximum(0, np.floor(box.min(0)).astype(int)-2)
    right, bottom = np.ceil(box.max(0)).astype(int)+3
    xs, ys = np.meshgrid(np.linspace(left,right-1,17), np.linspace(top,bottom-1,17))
    grid = np.stack([xs,ys],-1).astype(np.float32)
    predicted = warp_pts(cv,H,p)
    residual = q-predicted
    delta = np.zeros_like(grid)
    radius = max(10., min(right-left,bottom-top)*.22)
    if len(p)>=28:
        for ij in np.ndindex(grid.shape[:2]):
            dist = np.linalg.norm(predicted-grid[ij],axis=1)
            local = residual[dist<radius]
            if len(local)>=5:
                shift = np.median(local,axis=0)
                if np.linalg.norm(shift)>.55 and np.median(np.linalg.norm(local-shift,axis=1))<2:
                    delta[ij]=shift
    shift = cv.resize(cv.GaussianBlur(delta,(3,3),.8),(right-left,bottom-top))
    yy,xx = np.mgrid[top:bottom,left:right].astype(np.float32)
    coords = np.stack([xx, yy],-1)-shift
    return top,left,cv.perspectiveTransform(coords,np.linalg.inv(H))


def restore(cv, net, shot, product, artwork, alpha):
    def as8(a):
        return np.rint(np.clip(a[..., :3],0,1)*255).astype(np.uint8)
    h, w = shot.shape[:2]
    yy, xx = np.nonzero(alpha>.1)
    require(len(xx)>250,"No visible label artwork.")
    x0,x1,y0,y1 = xx.min(),xx.max(),yy.min(),yy.max()
    bounds = np.float32([[x0,y0],[x1,y0],[x1,y1],[x0,y1]])
    ink = artwork[..., :3]
    # Choose a contrasting backing for matching transparent artwork only.
    backing = float(np.median(ink[alpha>.1]) < .5)
    art = as8(ink*alpha[..., None]+backing*(1-alpha[..., None]))
    target = as8(shot)
    source = as8(product)
    A, P, T = [features(cv, net, im) for im in (art,source,target)]
    ap, pa, _ = register(cv,pairs(cv,A,P),source.shape,"Artwork to product")
    check_projection(cv,ap,pa,bounds,source.shape)
    pt, _, _ = register(cv,pairs(cv,P,T),shot.shape,"Product to photo")
    at, p, q = register(cv,pairs(cv,A,T),shot.shape,"Artwork to photo")
    box = check_projection(cv,at,p,bounds,shot.shape)
    chain = check_projection(cv,pt@ap,pa,bounds,shot.shape)
    span = np.linalg.norm(np.ptp(box,axis=0))
    deviation = np.linalg.norm(box-chain,axis=1)
    require(np.max(deviation)<max(6,span*.055) and np.mean(deviation)<max(4,span*.03),
            "Independent label positions disagree.")
    top,left,coords = remap_grid(cv,box,at,p,q)
    coords = coords[:h-top,:w-left]
    region = np.s_[top:top+coords.shape[0], left:left+coords.shape[1]]
    def project(a):
        return cv.remap(a,coords,None,cv.INTER_LINEAR,borderMode=cv.BORDER_CONSTANT)
    coverage = project(alpha)
    label = project(ink*alpha[...,None])/np.maximum(coverage[...,None],1e-6)
    # Reject mismatched scenes and broad obstructions using the real product appearance.
    reference_map = cv.perspectiveTransform(coords,ap)
    expected = cv.remap(source,reference_map,None,cv.INTER_LINEAR)
    patch = target[region]
    opaque = coverage>.85
    require(opaque.sum()>200,"Projected print is too small.")
    diff = patch.astype(np.float32)-expected.astype(np.float32)
    diff -= np.median(diff[opaque],axis=0)
    mismatch = np.mean(abs(diff),axis=2)>85
    require(mismatch[opaque].mean()<.30,"Large appearance change or obstruction.")
    original = shot[region][..., :3]
    base = original
    changed = coverage.copy()
    direct = np.mean(alpha[y0:y1+1,x0:x1+1]<.1)>.25
    if direct:
        # Clear only nearby high-contrast remnants, never the entire bounding box.
        radius = max(2,min(12,round(span*.016)))
        kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE,(2*radius+1,)*2)
        near = cv.dilate((coverage>.08).astype(np.uint8),kernel)>0
        gray = cv.cvtColor(patch,cv.COLOR_RGB2GRAY)
        high = cv.absdiff(gray,cv.GaussianBlur(gray,(0,0),radius))>24
        cleanup = cv.dilate((near & high).astype(np.uint8),np.ones((3,3),np.uint8))
        cleanup[~near]=0
        require(cleanup.mean()<.60,"Direct print cannot be separated safely.")
        if cleanup.any():
            filled = cv.inpaint(patch,cleanup,3,cv.INPAINT_TELEA).astype(np.float32)/255.
            base = np.where(cleanup[...,None]>0,filled,original)
            changed = np.maximum(changed,cleanup)
    result = shot.copy()
    result[region][..., :3] = base*(1-coverage[...,None])+label*coverage[...,None]
    mask = np.zeros((h,w),np.float32)
    mask[region] = changed
    layer = np.zeros((h,w,3),np.float32)
    layer[region] = label*coverage[...,None]
    status = f"Applied · {len(p)} verified matches · {'direct print' if direct else 'label'}"
    return result,mask,layer,status


class MintxmaxAutoLabelRestore:
    CATEGORY = "Mintxmax"
    FUNCTION = "run"
    RETURN_TYPES = ("IMAGE","MASK","IMAGE","STRING")
    RETURN_NAMES = ("image","mask","label","status")
    DESCRIPTION = "Match authentic artwork to a single product. Uncertain placement preserves the original photo."

    @classmethod
    def INPUT_TYPES(cls):
        return {"required":{"photo":("IMAGE",),"product":("IMAGE",),"artwork":("IMAGE",)},
                "optional":{"artwork_mask":("MASK",)}}

    def run(self,photo,product,artwork,artwork_mask=None):
        reports, results = [], []
        try:
            import cv2 as cv
            import folder_paths
            path = Path(folder_paths.models_dir)/"mintxmax"/"xfeat.safetensors"
            require(path.is_file(),"Missing XFeat. Run install_auto.py and restart.")
            net = model(str(path),path.stat().st_mtime_ns)
            def frame(t,i):
                require(len(t) in (1,len(photo)),"Use one reference or a matching batch.")
                return t[i if len(t)>1 else 0].detach().cpu().float().numpy()
            for i in range(len(photo)):
                try:
                    shot,ref,art = frame(photo,i),frame(product,i),frame(artwork,i)
                    alpha = art[...,3] if art.shape[-1]==4 else np.ones(art.shape[:2],np.float32)
                    if artwork_mask is not None:
                        mat = frame(artwork_mask,i)
                        if mat.shape==art.shape[:2]:
                            alpha = 1-np.clip(mat,0,1)
                        elif mat.any():
                            raise Uncertain("Artwork mask size mismatch.")
                    out,mask,layer,status = restore(cv,net,shot,ref,art,alpha)
                    results.append((out,mask,layer))
                    reports.append(status)
                except (Uncertain,cv.error,np.linalg.LinAlgError) as exc:
                    results.append((shot,np.zeros(shot.shape[:2],np.float32),np.zeros_like(shot[...,:3])))
                    reports.append("Warning · unchanged · "+str(exc).splitlines()[0][:150])
            outputs = tuple(torch.from_numpy(np.stack(group)) for group in zip(*results))
        except Exception as exc:
            reports = ["Warning · unchanged · "+str(exc)[:160]]
            outputs = (photo,torch.zeros_like(photo[...,0]),torch.zeros_like(photo[...,:3]))
        summary = " | ".join(reports)
        if "Warning" in summary:
            print("Mintxmax Auto Label Restore:",summary)
        return {"ui":{"mx_auto":[summary]},"result":(*outputs,summary)}
