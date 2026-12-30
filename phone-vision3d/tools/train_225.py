"""Offline update for the private 2.25 models. See docs/traffic-225.md."""
import os
for var in ("MKL_NUM_THREADS", "OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS"):
    os.environ[var] = "1"
import argparse
import hashlib
from pathlib import Path
import numpy as np
import onnx
from onnx import helper as h, numpy_helper as nh, TensorProto as T
from sklearn.linear_model import LogisticRegression

CODES = np.array(list("BCSTV"))
SCALE = .12 * np.array([2, 2, 1, .3, 1, .5, .4, 1, 1.5, .6, 1, 1])
BASE = {"yolox_tiny": "90f5ba65d6b0243e75911623991e6d1904c5d79d53c7ef5ccfa9a535a84eff47",
        "type": "47770502245fe0971e9e0d77fddd5fb952c288ff26133fd5f199f11a001d25b8",
        "adapted": "a80dfbd0d05d74ba8cb77665beb7608371a11564278a98b4f710008bac531200"}


def validate(d):
    n = len(d["labels"])
    for key, width in [("x",192), ("g",11), ("pp",2816), ("mb",1280), ("ctx",12)]:
        if d[key].shape != (n,width) or not np.isfinite(d[key]).all():
            raise ValueError("Invalid matrix " + key)
    if d["labels"].shape != (n,) or not np.isin(d["labels"], list("BCSTVNU.")).all():
        raise ValueError("Invalid reference labels")
    if d["levels"].shape != (n,) or not np.isin(d["levels"], [0,1,2]).all():
        raise ValueError("Invalid detector levels")


def get_base(path):
    models = {}
    for name, digest in BASE.items():
        raw = (path/(name+".onnx")).read_bytes()
        if hashlib.sha256(raw).hexdigest() != digest:
            raise ValueError("Expected unchanged 2.24 template " + name)
        models[name] = onnx.load_from_string(raw)
    return models


def base_weights(models):
    output = []
    for name in ("yolox_tiny", "adapted"):
        a = {v.name:nh.to_array(v).astype("d") for v in models[name].graph.initializer if v.name.startswith("tm")}
        if name == "yolox_tiny":
            output.append(np.stack([np.r_[a[f"tm{i}_W"].ravel(),a["tmBoxWeights"][i]/28,a[f"tm{i}_B"]] for i in range(3)]))
        else:
            output.append(np.vstack([a["tm_weights"],a["tm_context"]/SCALE[:,None],a["tm_bias"]]))
    return output


def matrix(d, net):
    def unit(m):
        return m / np.maximum(1.e-7,np.linalg.norm(m,axis=1,keepdims=True))
    c = d["ctx"].astype("d")
    if net == "det":
        return np.column_stack([d["x"], d["g"]*28, np.ones(len(c))])
    if net == "pp":
        groups = np.split(d["pp"].astype("d"), [256,512,1024,1536], axis=1)
        return np.column_stack([*[unit(q) for q in groups], c*SCALE, np.ones(len(c))])
    if net != "mb":
        raise ValueError(net)
    return np.column_stack([unit(d["mb"].astype("d")), c*SCALE, np.ones(len(c))])


def detect(d, prior, mix=.68):
    # Keep prior evidence in the small, low-sample stride-32 group.
    z = matrix(d, "det")
    y = d["labels"]
    out = []
    for i in range(3):
        t = (d["levels"] == i) & (y != ".")
        head = LogisticRegression(alpha=1/.0015, class_weight="balanced", max_iter=1500, tol=1e-7)
        head.fit(z[t,:-1], (y[t]!="N").astype(int))
        amount = min(mix, np.sum(y[t]=="N")/24)
        out.append((1-amount)*prior[i] + amount*np.r_[head.coef_[0],head.intercept_])
    return np.stack(out)


def fit(d, net, prior=None, gains=None, ridge=.42, prior_strength=.78):
    z = matrix(d, net)
    y = d["labels"]
    if gains is None:
        gains = ([.25,.35,.55,.8,1.,1.4] if net=="pp" else [1.,1.])
    factor = np.repeat(gains, ([256,256,512,512,1280,12] if net=="pp" else [1280,12]))
    factor = np.r_[factor,1.]
    t = np.isin(y,CODES) & (d["ctx"][:,7]>=.08) & (d["ctx"][:,9]>=.30)
    if set(y[t]) != set(CODES):
        raise ValueError("Need all five classes")
    if (np.linalg.norm(d[net][t],axis=1)<1e-7).any():
        raise ValueError("Missing crop feature")
    target = (y[t,None]==CODES).astype("d")
    prior = np.zeros((z.shape[1],len(CODES))) if prior is None else prior*prior_strength
    x = z[t]*factor
    # Regularized update around the previous classifier, without old images.
    k = x @ x.T
    k.flat[::len(k)+1] += ridge
    return prior + (x.T@np.linalg.solve(k, target - z[t]@prior))*factor[:,None]


def background(d):
    # Re-use PP-LCNet features. The sixth logit is a separate binary estimate.
    z = matrix(d,"pp")
    y = d["labels"]
    take = (y!=".") & (d["ctx"][:,7]>=.08)
    head = LogisticRegression(alpha=1/12, class_weight="balanced", max_iter=1200, tol=1e-6)
    head.fit(z[take,:-1], (y[take]=="N").astype(int))
    return np.r_[head.coef_[0], head.intercept_]


def heads(d, prior, old):
    validate(d)
    pp = np.column_stack([fit(d,"pp",ridge=1.15),background(d)])
    return detect(d,prior),pp,fit(d,"mb",old)


def replace(model, params):
    for a in model.graph.initializer:
        if a.name in params:
            val=params.pop(a.name).astype("f")
            if list(val.shape)!=list(a.dims):
                raise ValueError(a.name)
            a.CopyFrom(nh.from_array(val,a.name))
    if params:
        raise ValueError("Missing tensors")


def export_pp(model, weights):
    g = model.graph
    def const(name, val):
        g.initializer.append(nh.from_array(np.asarray(val,dtype="f"), name))
        return name
    def op(tag,args,name,**kwargs):
        g.node.append(h.make_node(tag,args,[name],**kwargs))
        return name
    layers=[]
    eps=const("tm225_eps",[1e-7])
    for i in (46,50,52,54,0):
        p = f"tm225_{i}_"
        v="flatten_1.tmp_0"
        if i:
            pool=op("GlobalAveragePool",[f"hardswish_{i}.tmp_0"],p+"pool")
            v=op("Flatten",[pool],p+"flat",axis=1)
        norm=op("ReduceL2",[v],p+"norm",axes=[1],keepdims=1)
        denom=op("Max",[norm,eps],p+"denom")
        layers.append(op("Div",[v,denom],p+"unit"))
    feats=op("Concat",layers,"tm225_vec",axis=1)
    op("Gemm",[feats,const("tm225_W",weights[:2816]),const("tm225_B",weights[-1])],"tmTypes")
    op("Identity",[const("tm225_C",weights[2816:-1]*SCALE[:,None])],"tmPriors")
    g.output.extend([h.make_tensor_value_info("tmTypes",T.FLOAT,[None,6]),
                     h.make_tensor_value_info("tmPriors",T.FLOAT,[12,6])])


def keep_reference(model):
    # A second linear readout shares the same embedding. No extra encoder.
    g=model.graph
    old={a.name:nh.to_array(a) for a in g.initializer if a.name in ("tm_weights","tm_context","tm_bias")}
    for key in sorted(old):
        g.initializer.append(nh.from_array(old[key],"ref_"+key))
    g.node.extend([h.make_node("MatMul",["tm_unit","ref_tm_weights"],["ref_x"]),
                   h.make_node("MatMul",["context","ref_tm_context"],["ref_c"]),
                   h.make_node("Add",["ref_x","ref_c"],["ref_sum"]),
                   h.make_node("Add",["ref_sum","ref_tm_bias"],["reference"])])
    g.output.append(h.make_tensor_value_info("reference",T.FLOAT,[None,5]))


def retain_detector(model):
    # Both decisions use the same fixed features and proposal index.
    g=model.graph
    values={a.name:nh.to_array(a) for a in g.initializer if a.name.startswith("tm")}
    maps=[]
    for i in range(3):
        p=f"tm{i}_"
        for key in ("W","B"):
            g.initializer.append(nh.from_array(values[p+key],"ref_"+p+key))
        name="ref_"+p
        g.node.append(h.make_node("Conv",[p+"features",name+"W",name+"B"],[name+"z"],kernel_shape=[1,1]))
        g.node.append(h.make_node("Flatten",[name+"z"],[name+"map"],axis=1))
        maps.append(name+"map")
    g.node.append(h.make_node("Concat",maps,["tmReference"],axis=1))
    g.initializer.append(nh.from_array(values["tmBoxWeights"],"ref_geometry"))
    g.node.append(h.make_node("Identity",["ref_geometry"],["tmRefGeometry"]))
    g.output.extend([h.make_tensor_value_info("tmReference",T.FLOAT,[1,3549]),
                     h.make_tensor_value_info("tmRefGeometry",T.FLOAT,[3,11])])


def save(models, dest, det, pp, mb):
    retain_detector(models["yolox_tiny"])
    keep_reference(models["adapted"])
    params={"tmBoxWeights":det[:,192:203]*28}
    for i,w in enumerate(det):
        params[f"tm{i}_W"]=w[:192].reshape(1,192,1,1)
        params[f"tm{i}_B"]=w[-1:]
    replace(models["yolox_tiny"], params)
    replace(models["adapted"], {"tm_weights":mb[:1280],"tm_context":mb[1280:-1]*SCALE[:,None],"tm_bias":mb[-1]})
    export_pp(models["type"], pp)
    if any((dest/(k+".onnx")).exists() for k in models):
        raise FileExistsError("Use a fresh output directory")
    dest.mkdir(parents=True, exist_ok=True)
    for name,model in models.items():
        model.doc_string=("Carrot TM 2.25 private. " + ("Locally adapted presence heads." if name=="yolox_tiny" else
                         "Locally fitted scores: bus, car, suv, truck, van. type.onnx also scores background. Not probabilities."))
        onnx.checker.check_model(model)
        raw=model.SerializeToString()
        with (dest/(name+".onnx")).open("xb") as f:
            f.write(raw)
        print(name,hashlib.sha256(raw).hexdigest())


def main():
    p=argparse.ArgumentParser(description=__doc__)
    for arg in ("template", "data", "dest"):
        p.add_argument(arg, type=Path)
    args=p.parse_args()
    models=get_base(args.template)
    prior, old=base_weights(models)
    with np.load(args.data, allow_pickle=False) as ds:
        d={k:ds[k] for k in ds.files}
    save(models,args.dest,*heads(d,prior,old))


if __name__=="__main__":
    main()
