import {NodeIO} from '@gltf-transform/core';import {KHRONOS_EXTENSIONS} from '@gltf-transform/extensions';import {quantize,weld,dedup,prune} from '@gltf-transform/functions';
const io=new NodeIO().registerExtensions(KHRONOS_EXTENSIONS);const d=await io.read(process.argv[2]);
await d.transform(dedup(),weld(),quantize({quantizePosition:16,quantizeNormal:10,quantizeTexcoord:14}),prune());await io.write(process.argv[3],d);
let t=0;for(const m of d.getRoot().listMeshes())for(const p of m.listPrimitives())t+=(p.getIndices()?.getCount()||0)/3;console.log('tris',t,'meshes',d.getRoot().listMeshes().length,'mats',d.getRoot().listMaterials().length,d.getRoot().listExtensionsRequired().map(e=>e.extensionName));
