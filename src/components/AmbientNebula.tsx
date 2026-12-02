"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * Ambient Three.js "nebula" that sits fixed behind the whole app. A single
 * persistent canvas (mounted once at the root) renders a shader flow-field in
 * the brand palette plus a drifting particle layer; glass surfaces blur it.
 *
 * Battery-conscious for the installed PWA: caps pixel ratio, pauses when the
 * tab is hidden, honours prefers-reduced-motion (one static frame), and uses
 * fewer particles on small screens. Theme-aware via the .dark class on <html>.
 */
export default function AmbientNebula() {
	const canvasRef = useRef<HTMLCanvasElement | null>(null);

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas) return;

		const reduce = window.matchMedia(
			"(prefers-reduced-motion: reduce)",
		).matches;
		const isDark = () => document.documentElement.classList.contains("dark");

		let renderer: THREE.WebGLRenderer;
		try {
			renderer = new THREE.WebGLRenderer({
				canvas,
				antialias: false,
				alpha: true,
			});
		} catch {
			return; // No WebGL — the CSS body background stands in.
		}
		renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

		const scene = new THREE.Scene();
		const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100);
		camera.position.z = 6;

		const uniforms = {
			uTime: { value: 0 },
			uRes: { value: new THREE.Vector2(1, 1) },
			uDark: { value: isDark() ? 1 : 0 },
			uPointer: { value: new THREE.Vector2(0, 0) },
		};

		const frag = `
precision highp float;
varying vec2 vUv;
uniform float uTime; uniform float uDark; uniform vec2 uRes; uniform vec2 uPointer;
float hash(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  float a=hash(i),b=hash(i+vec2(1.,0.)),c=hash(i+vec2(0.,1.)),d=hash(i+vec2(1.,1.));
  return mix(mix(a,b,u.x),mix(c,d,u.x),u.y); }
float fbm(vec2 p){ float v=0.,a=0.5; for(int i=0;i<5;i++){ v+=a*noise(p); p*=2.0; a*=0.5;} return v; }
void main(){
  vec2 uv=vUv; float aspect=uRes.x/max(uRes.y,1.0);
  vec2 p=(uv-0.5)*vec2(aspect,1.0)*3.0 + uPointer*0.25;
  float t=uTime*0.05;
  vec2 q=vec2(fbm(p+vec2(0.0,t)), fbm(p+vec2(5.2,1.3)-t));
  vec2 r=vec2(fbm(p+3.5*q+vec2(1.7,9.2)+0.15*t), fbm(p+3.5*q+vec2(8.3,2.8)-0.12*t));
  float f=fbm(p+3.5*r);
  vec3 blue=vec3(0.18,0.42,1.0);
  vec3 indigo=vec3(0.36,0.22,0.95);
  vec3 red=vec3(1.0,0.30,0.45);
  vec3 col=mix(indigo,blue,smoothstep(0.2,0.8,f));
  col=mix(col,red,smoothstep(0.55,0.95,r.y)*0.55);
  float glow=pow(f,2.2);
  vec3 darkBase=vec3(0.03,0.04,0.09);
  vec3 lightBase=vec3(0.92,0.945,0.99);
  vec3 colD=darkBase+col*glow*0.95;
  vec3 colL=mix(lightBase, col, glow*0.28);
  vec3 outc=mix(colL,colD,uDark);
  vec2 d=uv-0.5; float vig=1.0-dot(d,d)*0.85;
  outc*=mix(1.0,vig,0.55);
  gl_FragColor=vec4(outc,1.0);
}`;
		const vert =
			"varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position,1.0); }";

		const quadScene = new THREE.Scene();
		const quadCam = new THREE.Camera();
		const quadMat = new THREE.ShaderMaterial({
			uniforms,
			vertexShader: vert,
			fragmentShader: frag,
			depthTest: false,
			depthWrite: false,
		});
		const quadGeo = new THREE.PlaneGeometry(2, 2);
		quadScene.add(new THREE.Mesh(quadGeo, quadMat));

		// Soft circular sprite for particles.
		const sc = document.createElement("canvas");
		sc.width = sc.height = 64;
		const g = sc.getContext("2d")!;
		const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
		grd.addColorStop(0, "rgba(255,255,255,1)");
		grd.addColorStop(0.3, "rgba(200,220,255,0.7)");
		grd.addColorStop(1, "rgba(255,255,255,0)");
		g.fillStyle = grd;
		g.fillRect(0, 0, 64, 64);
		const sprite = new THREE.CanvasTexture(sc);

		const N = window.innerWidth < 640 ? 150 : 280;
		const pos = new Float32Array(N * 3);
		const spd = new Float32Array(N);
		for (let i = 0; i < N; i++) {
			pos[i * 3] = (Math.random() - 0.5) * 14;
			pos[i * 3 + 1] = (Math.random() - 0.5) * 12;
			pos[i * 3 + 2] = (Math.random() - 0.5) * 4 - 1;
			spd[i] = 0.08 + Math.random() * 0.18;
		}
		const pg = new THREE.BufferGeometry();
		const posAttr = new THREE.BufferAttribute(pos, 3);
		pg.setAttribute("position", posAttr);
		const pMat = new THREE.PointsMaterial({
			size: 0.09,
			map: sprite,
			transparent: true,
			depthWrite: false,
			blending: THREE.AdditiveBlending,
			color: 0x8fb4ff,
			opacity: 0.9,
		});
		const pts = new THREE.Points(pg, pMat);
		scene.add(pts);

		const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
		const onPointer = (e: PointerEvent) => {
			pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
			pointer.ty = (e.clientY / window.innerHeight - 0.5) * 2;
		};
		window.addEventListener("pointermove", onPointer, { passive: true });

		const resize = () => {
			const w = window.innerWidth,
				h = window.innerHeight;
			renderer.setSize(w, h, false);
			camera.aspect = w / h;
			camera.updateProjectionMatrix();
			uniforms.uRes.value.set(w, h);
		};
		window.addEventListener("resize", resize);
		resize();

		const clock = new THREE.Clock();
		let raf: number | null = null;

		const draw = () => {
			const dt = Math.min(clock.getDelta(), 0.05);
			uniforms.uTime.value += dt;
			pointer.x += (pointer.tx - pointer.x) * 0.04;
			pointer.y += (pointer.ty - pointer.y) * 0.04;
			uniforms.uPointer.value.set(pointer.x, -pointer.y);

			const a = posAttr.array as Float32Array;
			for (let i = 0; i < N; i++) {
				const j = i * 3 + 1;
				const y = (a[j] ?? 0) + (spd[i] ?? 0.1) * dt;
				if (y > 6.5) {
					a[j] = -6.5;
					a[i * 3] = (Math.random() - 0.5) * 14;
				} else {
					a[j] = y;
				}
			}
			posAttr.needsUpdate = true;
			pts.position.x = pointer.x * 0.4;
			pts.position.y = -pointer.y * 0.3;
			pts.rotation.z += dt * 0.01;

			renderer.autoClear = true;
			renderer.render(quadScene, quadCam);
			renderer.autoClear = false;
			renderer.render(scene, camera);
		};

		const loop = () => {
			draw();
			raf = requestAnimationFrame(loop);
		};
		const start = () => {
			if (raf == null && !reduce) {
				clock.getDelta();
				loop();
			}
		};
		const stop = () => {
			if (raf != null) {
				cancelAnimationFrame(raf);
				raf = null;
			}
		};

		const onVis = () => (document.hidden ? stop() : start());
		document.addEventListener("visibilitychange", onVis);

		// Follow the app's light/dark toggle (ThemeProvider swaps .dark on <html>).
		const obs = new MutationObserver(() => {
			uniforms.uDark.value = isDark() ? 1 : 0;
			if (reduce) draw();
		});
		obs.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ["class"],
		});

		if (reduce) draw();
		else start();

		return () => {
			stop();
			window.removeEventListener("pointermove", onPointer);
			window.removeEventListener("resize", resize);
			document.removeEventListener("visibilitychange", onVis);
			obs.disconnect();
			quadGeo.dispose();
			quadMat.dispose();
			pg.dispose();
			pMat.dispose();
			sprite.dispose();
			renderer.dispose();
		};
	}, []);

	return (
		<canvas
			ref={canvasRef}
			aria-hidden="true"
			style={{
				position: "fixed",
				inset: 0,
				width: "100%",
				height: "100%",
				zIndex: -1,
				pointerEvents: "none",
			}}
		/>
	);
}
