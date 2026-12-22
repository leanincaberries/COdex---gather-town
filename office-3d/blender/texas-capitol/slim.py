"""Make a GLB smaller without a decoder: small integers for positions and normals, and no texture coordinates where a material has no picture.
three.js reads the result as it is (KHR_mesh_quantization).   python3 slim.py model.glb"""
import json, struct, sys, os, numpy as np
def slim(path):
    d = open(path, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; g = json.loads(d[20:20 + n]); b = d[28 + n:]; old = len(d)
    T = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}; W = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)
    def arr(i): a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; w = W[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); return np.frombuffer(b, '<' + T[a['componentType']], a['count'] * w, o).reshape(-1, w)
    out = bytearray(); views = []; acc = []
    def put(raw, target=None, stride=None):
        while len(out) % 4: out.append(0)
        v = dict(buffer=0, byteOffset=len(out), byteLength=len(raw)); out.extend(raw)
        if target: v['target'] = target
        if stride: v['byteStride'] = stride
        views.append(v); return len(views) - 1
    def add(x, ct, ty, target, stride=None, norm=False, mm=False):
        a = dict(bufferView=put(x.tobytes(), target, stride), componentType=ct, count=len(x), type=ty)
        if norm: a['normalized'] = True
        if mm: q = x[:, :3].astype(int); a['min'] = q.min(0).tolist(); a['max'] = q.max(0).tolist()
        acc.append(a); return len(acc) - 1
    users = {}
    for nd in g['nodes']:
        if 'mesh' in nd: users.setdefault(nd['mesh'], []).append(nd)
    for mi, m in enumerate(g['meshes']):
        P = [arr(p['attributes']['POSITION']) for p in m['primitives']]; lo = np.min([p.min(0) for p in P], 0); hi = np.max([p.max(0) for p in P], 0); c = (lo + hi) / 2; s = float(max((hi - lo).max() / 2, 1e-6)); ok = all(not any(k in nd for k in ('translation', 'scale', 'rotation', 'matrix')) for nd in users.get(mi, []))
        for p, pos in zip(m['primitives'], P):
            A = p['attributes']; mat = json.dumps(g['materials'][p['material']]); new = {}
            if ok: q = np.zeros((len(pos), 4), '<i2'); q[:, :3] = np.round((pos - c) / s * 32767); new['POSITION'] = add(q, 5122, 'VEC3', 34962, 8, True, True)
            else: new['POSITION'] = add(pos.astype('<f4'), 5126, 'VEC3', 34962); acc[-1]['min'] = pos.min(0).tolist(); acc[-1]['max'] = pos.max(0).tolist()
            q = np.zeros((len(pos), 4), 'i1'); q[:, :3] = np.round(arr(A['NORMAL']) * 127); new['NORMAL'] = add(q, 5120, 'VEC3', 34962, 4, True)
            if 'Texture' in mat and 'TEXCOORD_0' in A: new['TEXCOORD_0'] = add(arr(A['TEXCOORD_0']).astype('<f4'), 5126, 'VEC2', 34962)
            ix = arr(p['indices']).ravel(); big = len(pos) > 65535; p['indices'] = add(ix.astype('<u4' if big else '<u2').reshape(-1, 1), 5125 if big else 5123, 'SCALAR', 34963); p['attributes'] = new
        if ok:
            for nd in users.get(mi, []): nd['translation'] = c.tolist(); nd['scale'] = [s] * 3
    for im in g.get('images', []):
        v = g['bufferViews'][im['bufferView']]; o = v.get('byteOffset', 0); im['bufferView'] = put(b[o:o + v['byteLength']])
    g['accessors'] = acc; g['bufferViews'] = views; g['buffers'] = [dict(byteLength=len(out))]
    for k in ('extensionsUsed', 'extensionsRequired'): g[k] = sorted(set(g.get(k, []) + ['KHR_mesh_quantization']))
    j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); out += b'\0' * (-len(out) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(out)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(out), b'BIN\0') + out); print('slimmed', old, '->', os.path.getsize(path))
if __name__ == '__main__': slim(sys.argv[1])
