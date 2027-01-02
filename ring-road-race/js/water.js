// Ring Road Race lake: a true planar reflection. The scene is drawn again from a camera mirrored in the water's surface,
// then laid over the lake with ripples, strongest at a low angle (Fresnel). Phones keep the plain sky reflection.
(function () {
  const RR = window.RR, T = window.THREE; if (!T) return;
  const LITE = matchMedia('(pointer:coarse)').matches, SCALE = 0.5, LAYER = 3;
  const WT = RR.WATER = { on: !LITE && new URLSearchParams(location.search).get('water') !== '0' };

  // waves: a tiling normal map; level: height of the surface
  WT.make = function (geometry, waves, level) {
    const u = { rT: { value: null }, rM: { value: new T.Matrix4() }, rOn: { value: 0 }, wT: { value: waves }, wt: { value: 0 } };
    const m = new T.MeshStandardMaterial({ color: 0x0d4a4c, roughness: 0.09, metalness: 0.1, envMapIntensity: 1.25 });
    m.onBeforeCompile = (s) => {
      if (!LITE) RR.AO.patch(s); Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwP = (modelMatrix * vec4(position, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wP; uniform sampler2D rT, wT; uniform mat4 rM; uniform float rOn, wt; vec2 tilt;')
        .replace('#include <normal_fragment_maps>', `
          vec2 w1 = texture2D(wT, wP.xz / 17. + wt * vec2(.021, .013)).xy, w2 = texture2D(wT, wP.zx * vec2(1., -1.) / 41. - wt * vec2(.009, .012)).xy; // two sizes of wave, drifting apart
          tilt = (w1 + w2 - 1.) * .07; normal = normalize((viewMatrix * vec4(tilt.x, 1., tilt.y, 0.)).xyz);`)
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nif (rOn > .5) reflectedLight.indirectSpecular = vec3(0.);')
        .replace('#include <encodings_fragment>', `#include <encodings_fragment>
          if (rOn > .5) { // the mirrored picture is already in screen colours, so it goes on last
            vec3 eye = normalize(cameraPosition - wP); vec2 fwd = normalize(eye.xz + 1e-5); vec4 q = rM * vec4(wP, 1.);
            vec2 shift = vec2(dot(tilt, vec2(fwd.y, -fwd.x)) * .35, dot(tilt, fwd) * .6), r = q.xy / q.w + shift; vec3 c = vec3(0.);
            for (int i = 0; i < 4; i++) c += texture2D(rT, clamp(r + vec2(0., (float(i) - 1.5) * .005), .002, .998)).rgb * .25; // ripples smear reflections downwards
            float f = .03 + .97 * pow(1. - clamp(eye.y + dot(tilt, fwd) * .5, 0., 1.), 4.); gl_FragColor.rgb = mix(gl_FragColor.rgb, c, f);
          }`);
    };
    m.customProgramCacheKey = () => 'water';
    const mesh = new T.Mesh(geometry, m); mesh.receiveShadow = true;

    const mc = new T.PerspectiveCamera(), box = new T.Box3(), fr = new T.Frustum(), pv = new T.Matrix4(), size = new T.Vector2(), plane = new T.Plane(), clip = new T.Vector4(), q = new T.Vector4(), at = new T.Vector3(), up = new T.Vector3(); let rt = null, key = null; mc.layers.set(LAYER);
    // what the mirror shows: lights, sky and solid things, but not dust, skid marks or lettering
    const mark = (scene) => scene.traverse((o) => { if (o.isLight) o.layers.enable(LAYER); if (!o.isMesh || o === mesh) return; const k = [].concat(o.material)[0]; if (k.side === T.BackSide || !k.transparent) o.layers.enable(LAYER); });
    return {
      mesh, tick: (t) => { u.wt.value = t; },
      render(ren, scene, cam, dome, tag) {
        u.rOn.value = 0; if (!WT.on || cam.position.y < level + 0.05) return;
        cam.updateMatrixWorld(); mesh.updateMatrixWorld(); if (!fr.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).intersectsBox(box.setFromObject(mesh))) return; // lake out of view
        if (key !== tag) { key = tag; mark(scene); }
        ren.getDrawingBufferSize(size); const w = Math.max(2, Math.ceil(size.x * SCALE)), h = Math.max(2, Math.ceil(size.y * SCALE));
        // drawn in screen colours (isXRRenderTarget makes three.js do that), so every material reuses the program it already has
        if (!rt) { rt = new T.WebGLRenderTarget(w, h); rt.texture.encoding = T.sRGBEncoding; rt.isXRRenderTarget = true; u.rT.value = rt.texture; } else if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
        // mirror the camera in the surface
        mc.position.copy(cam.position); mc.position.y = 2 * level - cam.position.y; cam.getWorldDirection(at); at.y *= -1; up.set(0, 1, 0).applyQuaternion(cam.quaternion); up.y *= -1; mc.up.copy(up).negate(); mc.lookAt(at.add(mc.position));
        mc.updateMatrixWorld(); mc.projectionMatrix.copy(cam.projectionMatrix);
        u.rM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mc.projectionMatrix).multiply(mc.matrixWorldInverse);
        // near plane laid along the water, so the lake bed does not get in the way
        plane.setFromNormalAndCoplanarPoint(up.set(0, 1, 0), at.set(0, level - 0.05, 0)).applyMatrix4(mc.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
        const e = mc.projectionMatrix.elements; q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(q)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w; mc.projectionMatrixInverse.copy(mc.projectionMatrix).invert();
        const ao = RR.AO.flag.z; RR.AO.flag.z = 0; dome.position.copy(mc.position); ren.shadowMap.autoUpdate = false; mesh.visible = false;
        ren.setRenderTarget(rt); ren.render(scene, mc); ren.setRenderTarget(null);
        mesh.visible = true; ren.shadowMap.autoUpdate = true; dome.position.copy(cam.position); RR.AO.flag.z = ao; u.rOn.value = 1;
      },
      dispose() { if (rt) rt.dispose(); rt = null; }
    };
  };
})();
