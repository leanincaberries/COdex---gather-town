# Makes a GLB smaller without a decoder: 16-bit positions and texture coordinates, 8-bit normals (KHR_mesh_quantization, which three.js reads as it is).
import sys, json, struct, numpy as np
p = sys.argv[1]; d = open(p, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; g = json.loads(d[20:20 + n]); B = d[28 + n:]
views, out, tri = [], bytearray(), 0
def raw(a): A = g['accessors'][a]; v = g['bufferViews'][A['bufferView']]; o = v.get('byteOffset', 0) + A.get('byteOffset', 0); k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[A['type']]; t = {5126: 'f4', 5123: 'u2', 5125: 'u4', 5121: 'u1'}[A['componentType']]; return np.frombuffer(B, '<' + t, A['count'] * k, o).reshape(-1, k)
def view(b, target=None, stride=None):
    while len(out) % 4: out.append(0)
    v = dict(buffer=0, byteOffset=len(out), byteLength=len(b)); out.extend(b)
    if target: v['target'] = target
    if stride: v['byteStride'] = stride
    views.append(v); return len(views) - 1
new = []
# texture coordinates become 16-bit too; each material's texture carries the scale that undoes it (KHR_texture_transform)
rng = {}
for me in g['meshes']:
    for pr in me['primitives']: U = raw(pr['attributes']['TEXCOORD_0']); a, b = rng.get(pr['material'], (U.min(0), U.max(0))); rng[pr['material']] = (np.minimum(a, U.min(0)), np.maximum(b, U.max(0)))
for k, (a, b) in rng.items():
    m = g['materials'][k]
    for t in [m.get('pbrMetallicRoughness', {}).get('baseColorTexture'), m.get('emissiveTexture')]:
        if t: t['extensions'] = {'KHR_texture_transform': dict(offset=a.tolist(), scale=np.maximum(b - a, 1e-6).tolist())}
def acc(**k): new.append(k); return len(new) - 1
for nd in g['nodes']:
    if 'mesh' not in nd: continue
    assert not any(k in nd for k in ('translation', 'rotation', 'scale', 'matrix')), nd; pr, = g['meshes'][nd['mesh']]['primitives']; a = pr['attributes']; P, N, U, I = raw(a['POSITION']), raw(a['NORMAL']), raw(a['TEXCOORD_0']), raw(pr['indices']).ravel(); lo, hi = rng[pr['material']]; U = np.round((U - lo) / np.maximum(hi - lo, 1e-6) * 65535).astype('<u2')
    c = (P.max(0) + P.min(0)) / 2; s = float((P.max(0) - P.min(0)).max() / 2); q = np.round((P - c) / s * 32767).astype('<i2'); m = np.round(N * 127).astype('i1'); z = len(q)
    # weld what became identical
    key = np.c_[q.astype('i4'), m, U.astype('i4')]; _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); q, m, U = q[first], m[first], U[first]; I = inv.ravel()[I].reshape(-1, 3); I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]; z = len(q); tri += len(I)
    big = z > 65535; pr['attributes'] = dict(POSITION=acc(bufferView=view(np.c_[q, np.zeros((z, 1), '<i2')].astype('<i2').tobytes(), 34962, 8), componentType=5122, normalized=True, count=z, type='VEC3', min=q.min(0).tolist(), max=q.max(0).tolist()),
        NORMAL=acc(bufferView=view(np.c_[m, np.zeros((z, 1), 'i1')].astype('i1').tobytes(), 34962, 4), componentType=5120, normalized=True, count=z, type='VEC3'), TEXCOORD_0=acc(bufferView=view(U.tobytes(), 34962), componentType=5123, normalized=True, count=z, type='VEC2'))
    pr['indices'] = acc(bufferView=view(I.astype('<u4' if big else '<u2').tobytes(), 34963), componentType=5125 if big else 5123, count=I.size, type='SCALAR'); nd['translation'] = c.tolist(); nd['scale'] = [s] * 3
for im in g.get('images', []): v = g['bufferViews'][im['bufferView']]; o = v.get('byteOffset', 0); im['bufferView'] = view(B[o:o + v['byteLength']])
while len(out) % 4: out.append(0)
g.update(accessors=new, bufferViews=views, buffers=[dict(byteLength=len(out))]); g['extensionsUsed'] = sorted(set(g.get('extensionsUsed', [])) | {'KHR_mesh_quantization', 'KHR_texture_transform'}); g['extensionsRequired'] = ['KHR_mesh_quantization', 'KHR_texture_transform']
j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(p, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(out)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(out), 0x004E4942) + bytes(out)); print('saved packed', round((28 + len(j) + len(out)) / 1048576, 2), 'MB, triangles', tri, 'meshes', len(g['meshes']), 'materials', len(g['materials']))
