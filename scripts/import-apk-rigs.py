"""Bake the package's three skinned battle rigs. Requires flatbuffers, zstandard and texture2ddecoder."""
from hashlib import sha256
import json
import struct
import subprocess

from flatbuffers import flexbuffers
import texture2ddecoder
import zstandard

from lib.apk import ROOT, require, run


class Asset:
    """Read the FLA2 metadata and BIN chunks of an Odin GLB."""
    def __init__(self, raw):
        size = struct.unpack_from("<I", raw, 12)[0]
        require(raw[:4] == b"glTF" and raw[16:20] == b"FLA2", "Unexpected rig header")
        self.buf = raw[20:20+size]
        self.data = raw[28+size:]
        self.root = self.fields(self.ref(0))
        self.meta = self.extra(self.root[6])
        self.nodes = [self.fields(p) for p in self.tables(13)]
        self.names = [self.array(n[6], "B") for n in self.nodes]

    def u(self, p):
        return struct.unpack_from("<I", self.buf, p)[0]

    def ref(self, p):
        return p + self.u(p)

    def fields(self, p):
        t = p - struct.unpack_from("<i", self.buf, p)[0]
        size = struct.unpack_from("<H", self.buf, t)[0]
        offsets = struct.unpack_from(f"<{size//2-2}H", self.buf, t+4)
        return {i:p+off for i,off in enumerate(offsets) if off}

    def tables(self, key):
        p = self.ref(self.root[key])
        return [self.ref(p+4+i*4) for i in range(self.u(p))]

    def array(self, field, kind):
        p = self.ref(field)
        return struct.unpack_from(f"<{self.u(p)}{kind}", self.buf, p+4)

    def extra(self, field):
        p = self.ref(field)
        return flexbuffers.Loads(bytearray(self.buf[p+4:p+4+self.u(p)]))["SC_odin_format"]

    def offset(self, index):
        view = self.fields(self.tables(3)[index])
        return self.u(view[2]) if 2 in view else 0

    def rig(self):
        pos, uv = self.meta["meshDataInfos"][0]["vertexDescriptors"]
        require((pos["stride"],uv["stride"]) == (20,12), "Unsupported vertex format")
        indices = []
        for item in self.tables(0)[:-1]:
            f = self.fields(item)
            indices.extend(struct.unpack_from(f"<{self.u(f[3])}H", self.data, self.u(f[1]) if 1 in f else 0))
        vertices = []
        for i in range(max(indices)+1):
            x,y,z,a,b,c,d,w = struct.unpack_from("<3f4BI",self.data,pos["offset"]+20*i)
            u,v = struct.unpack_from("<2h",self.data,uv["offset"]+12*i+8)
            weights = [(w>>21)/2047, ((w>>10)&2047)/2047, (w&1023)/1023]
            vertices.append([[x,y,z], [u/32767,v/32767], [a,b,c,d], [1-sum(weights), *weights]])
        joints = self.array(self.fields(self.tables(17)[0])[3],"I")
        inv = [struct.unpack_from("<16f",self.data,self.offset(1)+64*i) for i in range(len(joints))]
        return dict(indices=indices,vertices=vertices,joints=joints,inv=inv)

    def clip(self, rig, allow_inherited=False):
        anim = self.meta["animation"]
        pack = anim["packed"]
        count = anim["keyframeCount"]
        parents = [(self.extra(n[2]) or {}).get("parent",-1) for n in self.nodes]
        poses = [[[*self.array(n[7],"f")] if 7 in n else [0,0,0,1],
                  [*self.array(n[10],"f")] if 10 in n else [0,0,0],
                  [*self.array(n[8],"f")] if 8 in n else [1,1,1]] for n in self.nodes]
        # Root only converts Y-up to the mobile engine's coordinate system.
        poses[0][0] = [0,0,0,1]
        tracks = {}
        p = self.offset(1)
        for i,item in enumerate(pack["nodes"]):
            flags, node = item["flags"], item["nodeIndex"]
            base = struct.unpack_from("<8f",self.data,self.offset(2)+i*32)
            end = p + item["dataSize"]*2
            frames = []
            while p < end:
                run = struct.unpack_from("<h",self.data,p)[0]
                p += 2
                if run < 0:
                    frames.extend([frames[-1]]*(-run))
                for _ in range(run):
                    q,t,s = poses[node]
                    if flags & 2:
                        q = [x/32767 for x in struct.unpack_from("<4h",self.data,p)]
                        p += 8
                    if flags & 4:
                        t = [base[j]+v*base[6] for j,v in enumerate(struct.unpack_from("<3h",self.data,p))]
                        p += 6
                    if flags & 8:
                        length = 3 if flags & 16 else 1
                        values = struct.unpack_from(f"<{length}h",self.data,p)
                        s = [base[3+j]+values[j%length]*base[7] for j in range(3)]
                        p += length*2
                    frames.append([q,t,s])
            require(p==end and len(frames) in (0,count),f"Bad track {i}: {len(frames)} vs {count}")
            if frames:
                tracks[node]=frames
        joints = rig.array(rig.fields(rig.tables(17)[0])[3],"I")
        remap, inverse = [], []
        for joint in joints:
            # Some LOD1 clips omit secondary bones. Skin those vertices
            # against the closest animated parent's inverse bind matrix.
            node = joint
            while allow_inherited and (node not in joints or rig.names[node] not in self.names):
                node = rig.extra(rig.nodes[node][2]).get("parent", -1)
                require(node >= 0, "Missing rig parent")
            remap.append(self.names.index(rig.names[node]))
            inverse.append(joints.index(node))
        return dict(fps=round(anim["frameRate"]),count=count,parents=parents,poses=poses,tracks=tracks,
                    remap=remap,inverse=inverse)


def texture(raw, size):
    start=raw.index(bytes.fromhex("28b52ffd"))
    data=zstandard.ZstdDecompressor().decompress(raw[start:],max_output_size=1<<22)
    pixels=bytearray(texture2ddecoder.decode_astc(data[:max(16,size*size//4)],size,size,8,8))
    pixels[::4],pixels[2::4]=pixels[2::4],pixels[::4]
    return pixels


def extract(pack):
    out, sources, rows = {}, {}, []
    prefix="public/assets/animations/"
    for card,folder,stem in [("ronin","ronin_vanilla","chr_ronin"),("minion-giant","miniongiant","chr_minion_giant"),
                             ("barbarian-king","barbarianking_vanilla","chr_barbarian_king")]:
        inputs={}
        def read(path):
            name="sc3d/characters/"+folder+"/"+path
            raw=pack.read(name)
            inputs[name]=sha256(raw).hexdigest()
            return raw
        model=Asset(read("model/"+stem+"_lod1_rig.glb"))
        clips={}
        for action,file in [("idle","idle"),("run","walk"),("attack","attack01" if card=="ronin" else "attack")]:
            clips[action]=Asset(read("animation/"+stem+"_"+file+".glb")).clip(model)
        mat="material/"+("rul_ronin" if card=="ronin" else stem)+"_lod1_main_"
        raw=json.dumps(dict(card=card,clips=clips,**model.rig()),allow_nan=False,separators=(",",":")).encode()+b"\n"
        raw+=texture(read(mat+"diff.sctx"),256)+texture(read(mat+"spec.sctx"),128)
        rendered=subprocess.run(["node","scripts/render-apk-rig.mjs"],cwd=ROOT,input=raw,
                                stdout=subprocess.PIPE,check=True).stdout
        metadata,sheet=rendered.split(b"\n",1)
        data=json.loads(metadata)
        require(sheet[:4]==b"RIFF" and len(data["frames"])==648, "Unexpected sprite sheet")
        out[prefix+card+".json"]=metadata
        out[prefix+card+"-0.webp"]=sheet
        sources[card]=inputs
        rows.append(dict(id=card,source=folder,metadataSha256=sha256(json.dumps(inputs,sort_keys=True,separators=(",",":")).encode()).hexdigest(),
                         dataSha256=sha256(metadata).hexdigest(),textures=[dict(file=card+"-0.webp",
                         sha256=sha256(sheet).hexdigest())],shapes=len(data["shapes"]),clips=len(data["clips"]),
                         frames=sum(len(c["frames"]) for c in data["clips"].values()),uniqueFrames=len(data["frames"])))
    catalog=json.loads((ROOT/prefix/"manifest.json").read_text())
    catalog["files"]=rows+[r for r in catalog["files"] if r["id"] not in sources]
    out[prefix+"manifest.json"]=json.dumps(catalog,indent=2)+"\n"
    out["reference/client/apk-rigs.json"]=json.dumps(sources,indent=2)+"\n"
    return out


if __name__=="__main__":
    run(extract,__doc__)
