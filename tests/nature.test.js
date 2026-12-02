import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { tree } from '../src/models.js';

function visibleTriangles(object) {
  let triangles=0;
  object.traverseVisible(child=>{
    if(child.isMesh) triangles+=(child.geometry.index?.count ?? child.geometry.attributes.position.count)/3;
  });
  return triangles;
}

test('trees retain branches when distance reduces foliage detail',()=>{
  const model=tree(3,17);
  assert.ok(model.isLOD,'trees must select geometry by camera distance');
  const camera=new THREE.PerspectiveCamera();
  model.updateMatrixWorld(true);
  camera.position.set(0,2,5);
  camera.updateMatrixWorld(true);
  model.update(camera);
  const near=visibleTriangles(model);
  camera.position.set(0,2,90);
  camera.updateMatrixWorld(true);
  model.update(camera);
  const far=visibleTriangles(model);
  assert.ok(near>far*1.5,'distant trees should submit substantially less geometry');
  assert.ok(near<15000,'a close tree must fit the island geometry budget');
  assert.ok(far>200,'distant trees must retain real branches and canopy');
});

test('a tree seed reproduces the same near geometry',()=>{
  const first=tree(3,17);
  const same=tree(3,17);
  const different=tree(3,18);
  const positions=model=>{
    const arrays=[];
    model.traverse(child=>{if(child.isMesh) arrays.push(Array.from(child.geometry.attributes.position.array));});
    return arrays;
  };
  assert.deepEqual(positions(first),positions(same));
  assert.notDeepEqual(positions(first),positions(different),'different seeds must vary branch growth');
});
