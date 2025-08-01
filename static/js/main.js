import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Global variables for the 3D scene
let camera, scene, renderer, controls;
// Global variables for the 2D sketching
let sketchCanvas, sketchCtx, sketchMode = false, drawing = false;
let currentLine = [], sketchLines = [];

init();
animate();

/**
 * Initializes the entire application.
 * Sets up the 3D scene, camera, renderer, controls, and lights.
 * Sets up the 2D sketch canvas and UI event listeners.
 */
function init() {
    // DOM Elements
    const viewerContainer = document.getElementById('viewer-container');
    sketchCanvas = document.getElementById('sketch-canvas');
    sketchCtx = sketchCanvas.getContext('2d');
    const sketchBtn = document.getElementById('sketch-btn');
    const lineBtn = document.getElementById('line-btn');
    const extrudeBtn = document.getElementById('extrude-btn');

    sketchCanvas.width = window.innerWidth;
    sketchCanvas.height = window.innerHeight;

    // --- 3D Setup ---
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xdddddd);

    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(20, 20, 20);

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    viewerContainer.appendChild(renderer.domElement);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0);
    controls.update();

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.5);
    directionalLight.position.set(10, 20, 5);
    scene.add(directionalLight);

    loadModel();

    // --- UI Listeners ---
    sketchBtn.addEventListener('click', toggleSketchMode);
    lineBtn.addEventListener('click', () => { /* For now, line is default tool */ });
    extrudeBtn.addEventListener('click', extrude);
    sketchCanvas.addEventListener('mousedown', onMouseDown);
    sketchCanvas.addEventListener('mousemove', onMouseMove);
    window.addEventListener('resize', onWindowResize, false);
}

/**
 * Sends the current sketch data to the backend for extrusion.
 */
function extrude() {
    if (sketchLines.length === 0) {
        alert("Sketch is empty. Draw some lines first.");
        return;
    }

    fetch('/extrude', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lines: sketchLines }),
    })
    .then(response => response.json())
    .then(data => {
        if (data.status === 'success') {
            toggleSketchMode(); // Exit sketch mode
            loadModel(); // Reload the updated model
        } else {
            alert('Extrusion failed: ' + data.message);
        }
    })
    .catch(error => {
        console.error('Error during extrusion:', error);
        alert('An error occurred during extrusion.');
    });
}

/**
 * Loads the 3D model from the backend.
 * It clears any existing model and loads the new one.
 */
function loadModel() {
    const existingModel = scene.getObjectByName("current_model");
    if (existingModel) {
        scene.remove(existingModel);
    }

    const loader = new GLTFLoader();
    // Add a cache-busting query parameter
    loader.load(`/model.gltf?t=${new Date().getTime()}`, (gltf) => {
        gltf.scene.name = "current_model";
        scene.add(gltf.scene);
    }, undefined, (error) => {
        console.error('An error happened while loading the model:', error);
    });
}

/**
 * Toggles between the 3D view and the 2D sketch mode.
 */
function toggleSketchMode() {
    sketchMode = !sketchMode;
    sketchCanvas.style.display = sketchMode ? 'block' : 'none';
    document.getElementById('line-btn').style.display = sketchMode ? 'inline-block' : 'none';
    document.getElementById('extrude-btn').style.display = sketchMode ? 'inline-block' : 'none';
    document.getElementById('sketch-btn').textContent = sketchMode ? 'Finish Sketch' : 'New Sketch';
    controls.enabled = !sketchMode;

    if (sketchMode) {
        sketchLines = [];
        currentLine = [];
        drawSketch();
    }
}

/**
 * Handles the mouse down event for drawing on the sketch canvas.
 * @param {MouseEvent} event The mouse event.
 */
function onMouseDown(event) {
    if (!sketchMode) return;
    const point = { x: event.clientX, y: event.clientY };

    if (!drawing) {
        drawing = true;
        currentLine.push(point);
    } else {
        drawing = false;
        currentLine.push(point);
        sketchLines.push([...currentLine]);
        currentLine = [];
    }
    drawSketch();
}

/**
 * Handles the mouse move event for "rubber-band" drawing.
 * @param {MouseEvent} event The mouse event.
 */
function onMouseMove(event) {
    if (!sketchMode || !drawing) return;
    const point = { x: event.clientX, y: event.clientY };
    drawSketch(point);
}

/**
 * Clears and redraws the entire 2D sketch on the canvas.
 * @param {object} [tempPoint] - A temporary point for rubber-band line drawing.
 */
function drawSketch(tempPoint) {
    sketchCtx.clearRect(0, 0, sketchCanvas.width, sketchCanvas.height);
    sketchCtx.strokeStyle = 'blue';
    sketchCtx.lineWidth = 2;

    for (const line of sketchLines) {
        sketchCtx.beginPath();
        sketchCtx.moveTo(line[0].x, line[0].y);
        sketchCtx.lineTo(line[1].x, line[1].y);
        sketchCtx.stroke();
    }

    if (currentLine.length > 0) {
        sketchCtx.beginPath();
        sketchCtx.moveTo(currentLine[0].x, currentLine[0].y);
        const endPoint = tempPoint || currentLine[1];
        if (endPoint) {
            sketchCtx.lineTo(endPoint.x, endPoint.y);
        }
        sketchCtx.stroke();
    }
}

/**
 * Handles the window resize event to keep the canvases and camera updated.
 */
function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    sketchCanvas.width = window.innerWidth;
    sketchCanvas.height = window.innerHeight;
    if (sketchMode) {
        drawSketch();
    }
}

/**
 * The main animation loop. Renders the scene on each frame.
 */
function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
}
