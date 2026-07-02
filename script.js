/* ==========================================================================
   AETHERIUM — script.js
   Contains:
   1. Three.js scene (particle field + wireframe core + orbit rings)
   2. Mouse-follow camera parallax + cursor glow
   3. Scroll-based reveal animations (IntersectionObserver)
   4. Animated statistic counters
   5. Nav scroll state + mobile menu toggle
   6. Contact form handling (client-side only, no backend attached)
   ========================================================================== */

(function () {
  'use strict';

  var prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------------------
     1 & 2. THREE.JS SCENE
     ------------------------------------------------------------------------ */
  var ThreeScene = (function () {
    var canvas = document.getElementById('scene-canvas');
    if (!canvas || typeof THREE === 'undefined') return { init: function () {} };

    var scene, camera, renderer;
    var particles, core, ringGroup;
    var clock = new THREE.Clock();

    var mouse = { x: 0, y: 0 };
    var targetRotation = { x: 0, y: 0 };

    // Scale particle density to device capability so mobile stays smooth.
    function getParticleCount() {
      var isMobile = window.innerWidth < 768;
      var isSmallScreen = window.innerWidth < 1200;
      if (isMobile) return 900;
      if (isSmallScreen) return 1800;
      return 3200;
    }

    function init() {
      scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2(0x05060d, 0.028);

      camera = new THREE.PerspectiveCamera(
        60,
        window.innerWidth / window.innerHeight,
        0.1,
        1000
      );
      camera.position.set(0, 0, 26);

      renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
      });
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

      buildParticleField();
      buildCore();
      buildRings();
      addLights();

      window.addEventListener('resize', onResize, { passive: true });
      window.addEventListener('mousemove', onMouseMove, { passive: true });
      window.addEventListener('touchmove', onTouchMove, { passive: true });

      if (!prefersReducedMotion) {
        animate();
      } else {
        renderer.render(scene, camera);
      }
    }

    // A large sparse field of points drifting slowly through the void.
    function buildParticleField() {
      var count = getParticleCount();
      var geometry = new THREE.BufferGeometry();
      var positions = new Float32Array(count * 3);
      var colorArray = new Float32Array(count * 3);

      var palette = [
        new THREE.Color(0x4d7fff),
        new THREE.Color(0xa855f7),
        new THREE.Color(0x2dd4f0)
      ];

      for (var i = 0; i < count; i++) {
        var i3 = i * 3;
        var radius = 12 + Math.random() * 70;
        var theta = Math.random() * Math.PI * 2;
        var phi = Math.acos((Math.random() * 2) - 1);

        positions[i3] = radius * Math.sin(phi) * Math.cos(theta);
        positions[i3 + 1] = radius * Math.sin(phi) * Math.sin(theta) * 0.6;
        positions[i3 + 2] = radius * Math.cos(phi) - 20;

        var c = palette[Math.floor(Math.random() * palette.length)];
        colorArray[i3] = c.r;
        colorArray[i3 + 1] = c.g;
        colorArray[i3 + 2] = c.b;
      }

      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colorArray, 3));

      var material = new THREE.PointsMaterial({
        size: 0.16,
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
        sizeAttenuation: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });

      particles = new THREE.Points(geometry, material);
      scene.add(particles);
    }

    // Central wireframe icosahedron — the page's signature element.
    function buildCore() {
      var geometry = new THREE.IcosahedronGeometry(6, 1);
      var material = new THREE.MeshBasicMaterial({
        color: 0x4d7fff,
        wireframe: true,
        transparent: true,
        opacity: 0.35
      });
      core = new THREE.Mesh(geometry, material);
      core.position.set(0, 0, -8);
      scene.add(core);

      var innerGeometry = new THREE.IcosahedronGeometry(3.4, 0);
      var innerMaterial = new THREE.MeshBasicMaterial({
        color: 0x2dd4f0,
        wireframe: true,
        transparent: true,
        opacity: 0.5
      });
      var inner = new THREE.Mesh(innerGeometry, innerMaterial);
      core.add(inner);
      core.userData.inner = inner;
    }

    // Orbiting ring accents around the core, evoking a holographic HUD.
    function buildRings() {
      ringGroup = new THREE.Group();
      var colors = [0x4d7fff, 0xa855f7, 0x2dd4f0];

      for (var i = 0; i < 3; i++) {
        var geometry = new THREE.TorusGeometry(9 + i * 1.4, 0.02, 8, 96);
        var material = new THREE.MeshBasicMaterial({
          color: colors[i],
          transparent: true,
          opacity: 0.4
        });
        var ring = new THREE.Mesh(geometry, material);
        ring.rotation.x = Math.PI / 2 + i * 0.4;
        ring.rotation.y = i * 0.6;
        ring.userData.speed = 0.0015 + i * 0.0008;
        ringGroup.add(ring);
      }

      ringGroup.position.set(0, 0, -8);
      scene.add(ringGroup);
    }

    function addLights() {
      var ambient = new THREE.AmbientLight(0x8888ff, 0.6);
      scene.add(ambient);
    }

    function onResize() {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    }

    function onMouseMove(e) {
      mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    }

    function onTouchMove(e) {
      if (!e.touches || !e.touches.length) return;
      var t = e.touches[0];
      mouse.x = (t.clientX / window.innerWidth) * 2 - 1;
      mouse.y = -(t.clientY / window.innerHeight) * 2 + 1;
    }

    // Smooth scroll-based camera dolly: moves camera slightly as user scrolls.
    function getScrollProgress() {
      var doc = document.documentElement;
      var scrollTop = window.scrollY || doc.scrollTop;
      var height = doc.scrollHeight - doc.clientHeight;
      return height > 0 ? scrollTop / height : 0;
    }

    function animate() {
      requestAnimationFrame(animate);
      var elapsed = clock.getElapsedTime();
      var scrollProgress = getScrollProgress();

      // Gentle ambient rotation of particle field
      if (particles) {
        particles.rotation.y = elapsed * 0.02;
        particles.rotation.x = elapsed * 0.005;
      }

      // Core rotates continuously + reacts to mouse position
      if (core) {
        core.rotation.y += 0.0022;
        core.rotation.x += 0.0009;
        if (core.userData.inner) {
          core.userData.inner.rotation.y -= 0.004;
          core.userData.inner.rotation.x -= 0.0016;
        }
      }

      // Orbit rings
      if (ringGroup) {
        ringGroup.children.forEach(function (ring) {
          ring.rotation.z += ring.userData.speed;
        });
      }

      // Camera parallax toward mouse position, smoothly eased
      targetRotation.x += (mouse.y * 0.6 - targetRotation.x) * 0.04;
      targetRotation.y += (mouse.x * 0.6 - targetRotation.y) * 0.04;

      camera.position.x += (targetRotation.y * 3 - camera.position.x) * 0.05;
      camera.position.y += (targetRotation.x * 2 - camera.position.y) * 0.05;

      // Scroll dolly: push camera forward through the scene as user scrolls
      camera.position.z = 26 - scrollProgress * 18;
      camera.lookAt(0, 0, -8);

      renderer.render(scene, camera);
    }

    return { init: init };
  })();

  /* ------------------------------------------------------------------------
     Cursor glow (CSS element that follows the pointer)
     ------------------------------------------------------------------------ */
  function initCursorGlow() {
    var glow = document.getElementById('cursorGlow');
    if (!glow || window.matchMedia('(hover: none)').matches) return;

    var current = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    var target = { x: current.x, y: current.y };

    window.addEventListener('mousemove', function (e) {
      target.x = e.clientX;
      target.y = e.clientY;
    }, { passive: true });

    function loop() {
      current.x += (target.x - current.x) * 0.15;
      current.y += (target.y - current.y) * 0.15;
      glow.style.transform = 'translate3d(' + current.x + 'px,' + current.y + 'px,0)';
      requestAnimationFrame(loop);
    }
    loop();
  }

  /* ------------------------------------------------------------------------
     3. Scroll-based reveal animations
     ------------------------------------------------------------------------ */
  function initScrollReveal() {
    var targets = document.querySelectorAll('[data-reveal]');
    if (!('IntersectionObserver' in window) || !targets.length) {
      targets.forEach(function (t) { t.classList.add('is-visible'); });
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry, index) {
        if (entry.isIntersecting) {
          // Small stagger for elements revealed in the same batch
          setTimeout(function () {
            entry.target.classList.add('is-visible');
          }, index * 60);
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -60px 0px' });

    targets.forEach(function (t) { observer.observe(t); });
  }

  /* ------------------------------------------------------------------------
     4. Animated statistic counters
     ------------------------------------------------------------------------ */
  function initCounters() {
    var counters = document.querySelectorAll('[data-count-to]');
    if (!counters.length) return;

    function easeOutExpo(t) {
      return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
    }

    function animateCounter(el) {
      var target = parseFloat(el.getAttribute('data-count-to'));
      var decimals = parseInt(el.getAttribute('data-decimals') || '0', 10);
      var suffix = el.getAttribute('data-suffix') || '';
      var duration = 1800;
      var start = performance.now();

      function tick(now) {
        var progress = Math.min((now - start) / duration, 1);
        var eased = easeOutExpo(progress);
        var value = target * eased;
        el.textContent = value.toLocaleString('en-US', {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals
        }) + suffix;

        if (progress < 1) {
          requestAnimationFrame(tick);
        }
      }
      requestAnimationFrame(tick);
    }

    if (!('IntersectionObserver' in window)) {
      counters.forEach(animateCounter);
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          animateCounter(entry.target);
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.5 });

    counters.forEach(function (c) { observer.observe(c); });
  }

  /* ------------------------------------------------------------------------
     5. Nav: scroll state + mobile toggle
     ------------------------------------------------------------------------ */
  function initNav() {
    var nav = document.getElementById('siteNav');
    var toggle = document.getElementById('navToggle');
    var links = document.getElementById('navLinks');
    if (!nav) return;

    function onScroll() {
      if (window.scrollY > 40) {
        nav.classList.add('is-scrolled');
      } else {
        nav.classList.remove('is-scrolled');
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    if (toggle && links) {
      toggle.addEventListener('click', function () {
        var isOpen = nav.classList.toggle('is-open');
        toggle.classList.toggle('is-active', isOpen);
        toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      });

      links.querySelectorAll('a').forEach(function (link) {
        link.addEventListener('click', function () {
          nav.classList.remove('is-open');
          toggle.classList.remove('is-active');
          toggle.setAttribute('aria-expanded', 'false');
        });
      });
    }
  }

  /* ------------------------------------------------------------------------
     6. Contact form (client-side confirmation only; wire up a real
        endpoint by replacing the fetch stub below)
     ------------------------------------------------------------------------ */
  function initContactForm() {
    var form = document.getElementById('contactForm');
    var note = document.getElementById('formNote');
    if (!form || !note) return;

    form.addEventListener('submit', function (e) {
      e.preventDefault();

      if (!form.checkValidity()) {
        note.textContent = 'MISSING REQUIRED FIELDS';
        note.classList.remove('is-success');
        return;
      }

      note.textContent = 'TRANSMITTING...';

      // Replace this timeout with a real fetch() call to your backend/API.
      setTimeout(function () {
        note.textContent = 'REQUEST RECEIVED — WE WILL BE IN TOUCH';
        note.classList.add('is-success');
        form.reset();
      }, 900);
    });
  }

  /* ------------------------------------------------------------------------
     Init everything once DOM is ready
     ------------------------------------------------------------------------ */
  document.addEventListener('DOMContentLoaded', function () {
    ThreeScene.init();
    initCursorGlow();
    initScrollReveal();
    initCounters();
    initNav();
    initContactForm();
  });
})();
