"""Train the 2.28 sparse-camera car, SUV and van readouts on a local, labelled NPZ."""
import os
for k in ("OPENBLAS_NUM_THREADS","MKL_NUM_THREADS","OMP_NUM_THREADS"):
    os.environ[k]="1"
import argparse
import hashlib
from pathlib import Path
from sklearn.linear_model import LogisticRegression
import numpy as np
import onnx
from onnx import helper as h, numpy_helper as nh, TensorProto as T

BASE={"type":"3bc400b9c0c51d835dad25f742013984201dd159ed162cca0db42cbfee504d81",
      "adapted":"2af03cf098f35cf6d9a235ac6fc4d18ea58347440edcc47f8d33b9327491edf3"}
ctxscale=np.array([.33,.33,.15,.04,.07,.08,.07,.24,.24,.06,.12,.12])

def features(z, key):
    u=z[:,:2816] if key=="type" else z[:,2816:4096]
    return np.column_stack((u,z[:,4096:]))

def train(z,y,groups,key):
    # Each group is a clip, in chronological blocks. Suppress overrepresented
    # appearances such as a stationary vehicle repeated for a whole minute.
    if z.shape!=(len(y),4108) or not np.isfinite(z).all() or groups.shape!=y.shape:
        raise ValueError("Check z, labels and group")
    if not np.isin(y,list("CSVBTUNM.")).all():
        raise ValueError("Unexpected label")
    if not (groups.ndim==1 and np.issubdtype(groups.dtype,np.integer)):
        raise ValueError('Expected integer clip groups')
    x=features(z,key).astype("d")
    scale=np.r_[np.repeat([.19,.32,.48,.79,1.],[256,256,512,512,1280]) if key=="type"
                else np.ones(1280),ctxscale]
    x*=scale
    cls=np.where(np.isin(y,list("BT")),"O",y)
    valid=np.isin(cls,list("CSVO"))
    if set(cls[valid])!=set("CSVO"):
        raise ValueError("Need all four training labels")
    weights=np.ones(len(y))
    for g in np.unique(groups):
        for label in "CSVO":
            idx=np.flatnonzero((groups==g)&(cls==label))
            if not len(idx):continue
            feat=x[idx,:-12]
            feat=feat/np.maximum(np.linalg.norm(feat,axis=1,keepdims=True),1e-7)
            dup=np.maximum(1,(feat@feat.T>.82).sum(1))
            weights[idx]=1/(dup**.76)
    # Bounded class balancing and an unpenalized bias. Keep an explicit
    # "other vehicle" output so a truck is not forced into the van group.
    mass=weights[valid].sum()
    for label in "CSVO":
        m=cls==label
        weights[m]*=np.clip((mass/4/weights[m].sum())**.72,.65,2.75)
    w=weights[valid]
    q=x[valid]
    target=(cls[valid,None]==np.array(list("CSVO"))).astype("d")
    mean=np.average(q,axis=0,weights=w)
    bias=np.average(target,axis=0,weights=w)
    q=(q-mean)*np.sqrt(w[:,None])
    kernel=q@q.T
    kernel.flat[::len(q)+1]+=1.05 if key=="type" else .77
    beta=q.T@np.linalg.solve(kernel,(target-bias)*np.sqrt(w[:,None]))
    out=np.vstack((scale[:,None]*beta,bias-mean@beta))
    # The last logit is a separate rejection check. Both networks must
    # concur on a weak box. Never use this score as the detector itself.
    keep=valid|(y=="N")
    if sum(y=="N")<8:
        raise ValueError("Provide reviewed examples of non-vehicle proposals")
    gate=LogisticRegression(class_weight="balanced",max_iter=1500,tol=1e-7)
    gate.fit(x[keep],y[keep]=="N")
    out=np.column_stack((out,np.r_[scale*gate.coef_[0],gate.intercept_]))
    return out.astype("f")

def adapt(path,key,w):
    raw=(path/(key+".onnx")).read_bytes()
    if hashlib.sha256(raw).hexdigest()!=BASE[key]:
        raise ValueError("Expected the unmodified 2.27 "+key+" template")
    m=onnx.load_from_string(raw)
    g=m.graph
    v="tm225_vec" if key=="type" else "tm_unit"
    for n,values in [("W",w[:-13]),("B",w[-1]),("G",w[-13:-1])]:
        g.initializer.append(nh.from_array(values,"tm228_"+n))
    g.node.append(h.make_node("Gemm",[v,"tm228_W","tm228_B"],["tmSparseImage"]))
    g.node.append(h.make_node("Identity",["tm228_G"],["tmSparseBox"]))
    g.output.extend([h.make_tensor_value_info("tmSparseImage",T.FLOAT,[None,w.shape[1]]),
                     h.make_tensor_value_info("tmSparseBox",T.FLOAT,[12,w.shape[1]])])
    m.doc_string="Carrot TM 2.28. Vehicle body scores and background logit for sparse observations."
    onnx.checker.check_model(m)
    return m.SerializeToString()

def main():
    p=argparse.ArgumentParser(description=__doc__)
    for arg in ["template","dataset","dest"]:
        p.add_argument(arg,type=Path)
    args=p.parse_args()
    with np.load(args.dataset,allow_pickle=False) as batch:
        blobs={k:adapt(args.template,k,train(batch["z"],batch["labels"],batch["group"],k)) for k in BASE}
    args.dest.mkdir(parents=True,exist_ok=True)
    if any((args.dest/(k+".onnx")).exists() for k in blobs):
        raise FileExistsError("Choose a fresh destination")
    for k,blob in blobs.items():
        with (args.dest/(k+".onnx")).open("xb") as f:
            f.write(blob)
        print(k,hashlib.sha256(blob).hexdigest())

if __name__=="__main__":
    main()
