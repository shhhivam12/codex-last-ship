import * as maplibregl from 'maplibre-gl';
import * as THREE from 'three';
import { cloudPuff } from './cloudTexture.js';
import { daylight } from './flight.js';

export const HEIGHT_SCALE = 3;
const RIDE_LOOK = { plane: 330, line: 110 };
const MAP_LOOK = { plane: 4200, line: 5200 };
const { MercatorCoordinate } = maplibregl;

function buildPlane() {
  const plane = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, side: THREE.DoubleSide });
  const blue = new THREE.MeshStandardMaterial({ color: 0x1b5fa8, roughness: 0.5, side: THREE.DoubleSide });
  const amber = new THREE.MeshStandardMaterial({ color: 0xffb21a, roughness: 0.5, side: THREE.DoubleSide });
  const dark = new THREE.MeshStandardMaterial({ color: 0x24364a, roughness: 0.4 });

  const outline = [[0, 18.6], [0.7, 18.2], [1.35, 17], [1.85, 15], [2, 13], [2, -8], [1.6, -12], [0.9, -16], [0.25, -18.6], [0, -18.8]];
  const hull = new THREE.Mesh(new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), 28), white);
  plane.add(hull);

  const slab = (corners, depth, material) => {
    const shape = new THREE.Shape(corners.map(([x, y]) => new THREE.Vector2(x, y)));
    return new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), material);
  };
  for (const side of [-1, 1]) {
    const wing = slab([[0, 6.4], [side * 17, -2], [side * 17, -3.6], [side * 6.2, -0.9], [0, -0.9]], 0.4, white);
    wing.position.z = -1.1;
    wing.rotation.y = -side * 0.09;
    plane.add(wing);
    const tip = slab([[0, 0], [0, -1.7], [2.2, -2.8], [2.2, -1.9]], 0.18, amber);
    tip.rotation.y = -Math.PI / 2;
    tip.position.set(side * 16.9, -2, 0.45);
    plane.add(tip);
    const stabiliser = slab([[0, -13.4], [side * 6, -16.4], [side * 6, -17.4], [0, -16.6]], 0.3, white);
    stabiliser.position.z = 0.7;
    plane.add(stabiliser);
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.9, 4.2, 20), blue);
    engine.position.set(side * 5.7, 4.2, -2.1);
    plane.add(engine);
    const intake = new THREE.Mesh(new THREE.CircleGeometry(0.95, 20), dark);
    intake.rotation.x = -Math.PI / 2;
    intake.position.set(side * 5.7, 6.32, -2.1);
    plane.add(intake);
  }
  const fin = slab([[-11.6, 0], [-16.2, 6.4], [-18.2, 6.4], [-17, 0]], 0.36, blue);
  fin.rotation.set(Math.PI / 2, Math.PI / 2, 0);
  fin.position.set(-0.18, 0, 1.2);
  plane.add(fin);
  return plane;
}

// A MapLibre layer that draws the route, the aircraft and the forecast clouds at altitude.
export function createSkyLayer() {
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const sunLight = new THREE.DirectionalLight(0xffffff, 2.6);
  const ambient = new THREE.HemisphereLight(0xdcebff, 0x6a6f60, 1.6);
  scene.add(sunLight, sunLight.target, ambient);
  const plane = buildPlane();
  plane.visible = false;
  scene.add(plane);
  let route = null;
  let faint = null;
  let clouds = null;
  let renderer = null;
  let map = null;
  let origin = MercatorCoordinate.fromLngLat([77, 20], 0);
  let metre = origin.meterInMercatorCoordinateUnits();
  let base = new THREE.Matrix4();

  const position = ({ lon, lat, km }) => {
    const m = MercatorCoordinate.fromLngLat([lon, lat], 0);
    return new THREE.Vector3((m.x - origin.x) / metre, -(m.y - origin.y) / metre, km * 1000 * HEIGHT_SCALE);
  };
  const discard = (object) => {
    if (!object) return;
    scene.remove(object);
    object.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
  };

  return {
    id: 'flight',
    type: 'custom',
    renderingMode: '3d',
    onAdd(m, gl) {
      map = m;
      renderer = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true });
      renderer.autoClear = false;
    },
    render(gl, args) {
      const matrix = args.defaultProjectionData?.mainMatrix ?? args.modelViewProjectionMatrix;
      camera.projectionMatrix.fromArray(matrix).multiply(base);
      renderer.resetState();
      renderer.render(scene, camera);
    },
    setRoutes(points, others, riding) {
      const look = riding ? RIDE_LOOK : MAP_LOOK;
      plane.scale.setScalar(look.plane);
      discard(route);
      discard(faint);
      const middle = points[Math.floor(points.length / 2)];
      origin = MercatorCoordinate.fromLngLat([middle.lon, middle.lat], 0);
      metre = origin.meterInMercatorCoordinateUnits();
      base = new THREE.Matrix4().makeTranslation(origin.x, origin.y, 0).scale(new THREE.Vector3(metre, -metre, metre));
      const path = points.map(position);
      const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal');
      const segments = points.length * 4;
      const line = new THREE.Mesh(
        new THREE.TubeGeometry(curve, segments, look.line, 6),
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
      );
      const vertices = [];
      const fade = [];
      const index = [];
      path.forEach((p, i) => {
        vertices.push(p.x, p.y, p.z, p.x, p.y, 0);
        fade.push(1, 1, 1, 0.34, 1, 1, 1, 0.02);
        if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
      });
      const sheet = new THREE.BufferGeometry();
      sheet.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      sheet.setAttribute('color', new THREE.Float32BufferAttribute(fade, 4));
      sheet.setIndex(index);
      const curtain = new THREE.Mesh(sheet, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      route = new THREE.Group();
      route.add(line, curtain);
      scene.add(route);
      faint = new THREE.Group();
      for (const other of others) {
        const bend = new THREE.CatmullRomCurve3(other.map(position), false, 'centripetal');
        faint.add(new THREE.Mesh(new THREE.TubeGeometry(bend, other.length * 3, look.line * 0.6, 5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42 })));
      }
      scene.add(faint);
      map?.triggerRepaint();
    },
    setClouds(path) {
      discard(clouds);
      clouds = null;
      if (path) {
        clouds = new THREE.Group();
        const texture = new THREE.CanvasTexture(cloudPuff());
        path.forEach((stop, s) => {
          const next = path[s + 1] ?? stop;
          for (const [amount, km, size] of [[stop.low, 1.6, 34000], [stop.mid, 4.6, 46000], [stop.high, 9, 70000]]) {
            const count = Math.round(amount * 9);
            for (let i = 0; i < count; i += 1) {
              const along = (i * 0.618) % 1;
              const across = (((i * 7 + s * 5) % 11) / 10 - 0.5) * 2.2;
              const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, opacity: km > 8 ? 0.28 : 0.7 }));
              puff.position.copy(position({ lon: stop.lon + (next.lon - stop.lon) * along + across, lat: stop.lat + (next.lat - stop.lat) * along, km }));
              const width = size * (0.8 + ((i * 3) % 5) / 6);
              puff.scale.set(width, width * 0.42, 1);
              clouds.add(puff);
            }
          }
        });
        scene.add(clouds);
      }
      map?.triggerRepaint();
    },
    showPlane(visible) { plane.visible = visible; },
    movePlane(state, bank = 0) {
      plane.position.copy(position(state));
      plane.rotation.set(0, 0, (-state.heading * Math.PI) / 180);
      plane.rotateY(bank);
      const { azimuth, altitude } = state.sun;
      const a = (azimuth * Math.PI) / 180;
      const h = Math.max(0.12, Math.sin((altitude * Math.PI) / 180));
      const reach = 100000;
      sunLight.target.position.copy(plane.position);
      sunLight.position.copy(plane.position).add(new THREE.Vector3(Math.sin(a) * reach, Math.cos(a) * reach, h * reach));
      const light = daylight(altitude);
      sunLight.intensity = 0.4 + 2.6 * light;
      ambient.intensity = 1.2 + 0.6 * light;
    },
  };
}
