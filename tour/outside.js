import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { net, lines } from '../src/venue.js'

const flat = (map, extra) => new T.MeshBasicMaterial({ map, fog: false, ...extra })
// The view from the player's place, pushed out to its true depth. The picture
// is laid on through the eye, so relief moves with the head and never warps.
const around = (map) =>
  new T.ShaderMaterial({
    uniforms: { map: { value: map } },
    side: T.DoubleSide,
    depthTest: false,
    depthWrite: false,
    vertexShader: `attribute vec3 _st; varying vec3 st;
      void main(){st=_st;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform sampler2D map; varying vec3 st;
      void main(){gl_FragColor=vec4(texture2DProj(map,st).rgb,1.);
      #include <colorspace_fragment>
      }`,
  })
// Fades the ground picture into the surroundings, and paints the court on it.
function ground(map, detail, ink) {
  const m = flat(map, { transparent: true, depthWrite: false })
  lines(m, { value: new T.Color(ink) })
  const line = m.onBeforeCompile
  m.onBeforeCompile = (s) => {
    line(s)
    s.uniforms.detail = { value: detail }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float _edge; varying float solid;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nsolid=_edge;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float solid; uniform sampler2D detail;')
      .replace(
        'vec2 p=abs(ground)',
        `// Grain too fine for the big picture, for the metre around the feet.
        diffuseColor.rgb*=texture2D(detail,ground*.61).g*2.;
        diffuseColor.a=solid;
        vec2 p=abs(ground)`
      )
  }
  m.customProgramCacheKey = () => 'stage-ground'
  return m
}
// Leaves move a little, more towards the top. The trunk stays where it is.
function swaying(map, time) {
  const m = flat(map, { transparent: true, side: T.DoubleSide, depthWrite: false })
  m.onBeforeCompile = (s) => {
    s.uniforms.time = time
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float _edge; uniform float time;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      transformed.x+=_edge*.035*(sin(time*.9+position.z*.7)+.5*sin(time*2.1+position.y*.8));`
    )
  }
  m.customProgramCacheKey = () => 'stage-trees'
  return m
}

// Loads one place at a time. `ready(stage)` runs once it can be drawn.
export function outside(renderer, world) {
  const time = { value: 0 }
  let current = null,
    wanted = 0
  function drop() {
    if (!current) return
    world.remove(current.group)
    current.group.traverse((o) => {
      o.geometry?.dispose()
      o.material?.dispose()
    })
    current.maps.forEach((m) => m.dispose())
    current = null
  }
  return {
    time,
    get id() {
      return current?.id
    },
    get group() {
      return current?.group
    },
    // Also turns back whatever is still on its way.
    drop() {
      wanted++
      drop()
    },
    async load(stage) {
      const turn = ++wanted
      if (current?.id === stage.id) return true
      const at = '/assets/stages/' + stage.id + '/',
        ktx = new KTX2Loader().setTranscoderPath('/basis/').setWorkerLimit(2).detectSupport(renderer)
      let maps = []
      try {
        const [{ scene }, far, floor, detail, mid, props] = await Promise.all([
          new GLTFLoader().loadAsync(at + 'stage.glb'),
          ...['far', 'ground', 'detail', 'mid', 'props'].map((k) => ktx.loadAsync(at + k + '.ktx2')),
        ])
        maps = [far, floor, detail, mid, props]
        for (const m of maps) {
          m.colorSpace = m === detail ? T.NoColorSpace : T.SRGBColorSpace
          m.anisotropy = m === floor || m === detail ? 8 : 2
        }
        detail.wrapS = detail.wrapT = T.RepeatWrapping
        // Someone changed their mind while this was on its way.
        if (turn !== wanted) throw null
        const group = new T.Group(),
          looks = {
            far: around(far),
            ground: ground(floor, detail, stage.ink),
            mid: swaying(mid, time),
            props: flat(props),
          }
        group.name = 'Stage'
        scene.updateMatrixWorld(true)
        const parts = []
        scene.traverse((o) => o.isMesh && parts.push(o))
        parts.forEach((o) => {
          const m = new T.Mesh(o.geometry, looks[o.name])
          m.name = o.name
          // Far to near. The ground fades over the surroundings.
          m.renderOrder = { far: -4, ground: -3, mid: -2, props: 0 }[o.name]
          m.frustumCulled = o.name !== 'far'
          group.add(m)
        })
        net(group, [0.05, 0.05, 0.05], 0xe9e6dc)
        // One upload a frame, so that nothing freezes in the headset.
        for (const m of maps) {
          renderer.initTexture(m)
          await new Promise((r) => {
            ;(renderer.xr.isPresenting ? renderer.xr.getSession() : window).requestAnimationFrame(r)
            // No more frames come from a headset that was just taken off.
            setTimeout(r, 250)
          })
        }
        if (turn !== wanted) throw null
        drop()
        current = { id: stage.id, group, maps }
        world.add(group)
        return true
      } catch (e) {
        maps.forEach((m) => m?.dispose())
        if (e) console.warn('stage', stage.id, e)
        return false
      } finally {
        ktx.dispose()
      }
    },
  }
}
