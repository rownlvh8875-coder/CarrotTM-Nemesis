#!/usr/bin/env python3
"""Render a TMV1 (.tm3) or GLB vehicle mesh from six angles into one PNG for review.

    python3 tools/preview-vehicle-mesh.py app/src/main/assets/santafe.tm3 preview.png
    python3 tools/preview-vehicle-mesh.py model.glb preview.png --gl   # glTF axes (+Y up, front -Z)
Requires numpy and matplotlib.
"""
import json,struct,sys,numpy as np
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.collections import PolyCollection
def load_tm3(p):
    d=open(p,'rb').read(); sig,v,f=struct.unpack('>IHH',d[:8]); o=8
    xyz=np.array(struct.unpack('>%dh'%(v*3),d[o:o+v*6]),float).reshape(-1,3)*.001; o+=v*6
    idx=[];col=[]
    for i in range(f):
        a,b,c,k=struct.unpack('>HHHI',d[o:o+10]); o+=10; idx.append((a,b,c)); col.append(k)
    cols=np.array([[(k>>16&255)/255,(k>>8&255)/255,(k&255)/255] for k in col])
    return xyz,np.array(idx),cols
def load_glb(p):
    d=open(p,'rb').read(); n=struct.unpack('<I',d[12:16])[0]; j=json.loads(d[20:20+n]); b=d[20+n+8:]
    def acc(i):
        a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; w={'VEC3':3,'SCALAR':1}[a['type']]
        dt={5126:'<f4',5123:'<u2',5125:'<u4'}[a['componentType']]
        return np.frombuffer(b,dt,a['count']*w,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,w)
    X=[];F=[];C=[];off=0
    for m in j['meshes']:
        for p in m['primitives']:
            pos=acc(p['attributes']['POSITION']).astype(float); ind=acc(p['indices']).reshape(-1,3)
            mat=j['materials'][p['material']]; c=mat['pbrMetallicRoughness'].get('baseColorFactor',[.7,.7,.7,1])[:3]
            X.append(pos);F.append(ind+off);C+= [c]*len(ind); off+=len(pos)
    X=np.vstack(X); X=np.c_[-X[:,2],-X[:,0],X[:,1]] if '--gl' in sys.argv else X
    return X,np.vstack(F),np.clip(np.array(C)**(1/2.2),0,1)
def draw(ax,xyz,f,c,yaw,pitch,title):
    y=np.radians(yaw);p=np.radians(pitch)
    R1=np.array([[np.cos(y),-np.sin(y),0],[np.sin(y),np.cos(y),0],[0,0,1]])
    P=xyz@R1.T
    # view from -x direction rotated; camera looks along +x after rotation, up z
    cp,sp=np.cos(p),np.sin(p)
    depth=P[:,0]*cp - P[:,2]*sp*-1
    sx=P[:,1]*-1; sy=P[:,2]*cp + P[:,0]*sp
    tri=P[f]; n=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]); n/= (np.linalg.norm(n,axis=1)[:,None]+1e-9)
    view=np.array([-cp,0,sp]) # direction to camera
    vis=(n@view)>0
    light=np.clip(.35+.65*(n@np.array([-.4,.3,.85])/np.linalg.norm([-.4,.3,.85])),0.2,1)
    d=( P[:,0]*cp-P[:,2]*sp )[f].mean(1)
    order=np.argsort(-d)  # no culling: the app's rasterizer draws both sides
    polys=np.stack([sx[f],sy[f]],-1)[order]
    ax.add_collection(PolyCollection(polys,facecolors=np.clip(c[order]*light[order,None],0,1),edgecolors='k',linewidths=.08))
    ax.set_xlim(-3,3);ax.set_ylim(-1.5,2.6);ax.set_aspect('equal');ax.axis('off');ax.set_title(title,fontsize=8)
def sheet(xyz,f,c,out,name):
    # center
    xyz=xyz-[ (xyz[:,0].max()+xyz[:,0].min())/2,(xyz[:,1].max()+xyz[:,1].min())/2,xyz[:,2].min()]
    fig,axs=plt.subplots(2,3,figsize=(15,8))
    for ax,(yw,pt,t) in zip(axs.flat,[(0,8,'rear'),(180,8,'front'),(90,5,'side'),(150,20,'front 3/4'),(30,20,'rear 3/4 (app view)'),(20,45,'high rear')]):
        draw(ax,xyz,f,c,yw,pt,t)
    fig.suptitle(f'{name}  tris={len(f)}  L={np.ptp(xyz[:,0]):.2f} W={np.ptp(xyz[:,1]):.2f} H={np.ptp(xyz[:,2]):.2f}')
    fig.savefig(out,dpi=110,bbox_inches='tight')
if __name__=='__main__':
    p=sys.argv[1]
    xyz,f,c=load_tm3(p) if p.endswith('.tm3') else load_glb(p)
    sheet(xyz,f,c,sys.argv[2],p.split('/')[-1])
