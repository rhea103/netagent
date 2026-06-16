import React, { useEffect, useRef } from 'react';

export default function ThreeBackground() {
  const mountRef = useRef(null);

  useEffect(() => {
    let renderer;
    let animationFrameId;
    let scene;
    let camera;
    let meshPrimary;
    let meshSecondary;

    const init = async () => {
      const THREE = await import('https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js');

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
      camera.position.z = 18;

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.setPixelRatio(window.devicePixelRatio || 1);
      renderer.setClearColor(0xF5F5F5, 1);
      renderer.domElement.id = 'three-bg-canvas';

      if (mountRef.current) {
        mountRef.current.appendChild(renderer.domElement);
      }

      const primaryGeometry = new THREE.IcosahedronGeometry(4, 1);
      const primaryMaterial = new THREE.MeshBasicMaterial({
        color: 0xCCCCCC,
        wireframe: true,
      });
      meshPrimary = new THREE.Mesh(primaryGeometry, primaryMaterial);
      meshPrimary.scale.set(5.5, 5.5, 5.5);
      scene.add(meshPrimary);

      const secondaryGeometry = new THREE.TorusKnotGeometry(1.8, 0.3, 128, 12);
      const secondaryMaterial = new THREE.MeshBasicMaterial({
        color: 0xCCCCCC,
        wireframe: true,
      });
      meshSecondary = new THREE.Mesh(secondaryGeometry, secondaryMaterial);
      meshSecondary.scale.set(3.2, 3.2, 3.2);
      scene.add(meshSecondary);

      const animate = () => {
        animationFrameId = requestAnimationFrame(animate);

        if (meshPrimary) {
          meshPrimary.rotation.x += 0.002;
          meshPrimary.rotation.y += 0.003;
        }

        if (meshSecondary) {
          meshSecondary.rotation.x -= 0.0015;
          meshSecondary.rotation.y -= 0.0022;
        }

        renderer.render(scene, camera);
      };

      animate();
    };

    const handleResize = () => {
      if (!renderer || !camera) return;
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };

    init();
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      if (renderer) {
        renderer.dispose();
        if (renderer.domElement && mountRef.current?.contains(renderer.domElement)) {
          mountRef.current.removeChild(renderer.domElement);
        }
      }
      if (meshPrimary?.geometry) meshPrimary.geometry.dispose();
      if (meshPrimary?.material) meshPrimary.material.dispose();
      if (meshSecondary?.geometry) meshSecondary.geometry.dispose();
      if (meshSecondary?.material) meshSecondary.material.dispose();
    };
  }, []);

  return <div ref={mountRef} aria-hidden="true" />;
}
