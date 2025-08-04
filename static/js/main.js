import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';

// Global variables for the 3D scene
let camera, scene, renderer, controls;
// Global variables for the 2D sketching
let sketchCanvas, sketchCtx, sketchMode = false, drawing = false;
let currentLine = [], sketchLines = [];
let snappedPoint = null;
const snapRadius = 10; // Proximity to snap in pixels

init();
animate();

/**
 * Initializes the entire application.
 */
function init() {
    console.log("Initializing application...");
    const viewerContainer = document.getElementById('viewer-container');
    sketchCanvas = document.getElementById('sketch-canvas');
    sketchCtx = sketchCanvas.getContext('2d');
    const sketchBtn = document.getElementById('sketch-btn');
    const lineBtn = document.getElementById('line-btn');
    const extrudeBtn = document.getElementById('extrude-btn');

    sketchCanvas.width = window.innerWidth;
    sketchCanvas.height = window.innerHeight;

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

    sketchBtn.addEventListener('click', toggleSketchMode);
    lineBtn.addEventListener('click', () => {});
    extrudeBtn.addEventListener('click', extrude);
    sketchCanvas.addEventListener('mousedown', onMouseDown);
    sketchCanvas.addEventListener('mousemove', onMouseMove);
    window.addEventListener('resize', onWindowResize, false);
    console.log("Initialization complete.");
}

/**
 * Sends the current sketch data to the backend for extrusion.
 */
function extrude() {
    if (sketchLines.length === 0) {
        alert("Sketch is empty. Draw some lines first.");
        return;
    }
    console.log(`Sending sketch with ${sketchLines.length} lines to backend for extrusion.`);
    fetch('/extrude', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lines: sketchLines }),
    })
    .then(response => response.json())
    .then(data => {
        if (data.status === 'success') {
            console.info("Extrusion successful.");
            toggleSketchMode();
            loadModel();
        } else {
            console.error('Extrusion failed:', data.message);
            alert('Extrusion failed: ' + data.message);
        }
    })
    .catch(error => {
        console.error('Error during extrusion request:', error);
        alert('An error occurred during extrusion.');
    });
}

/**
 * Loads the 3D model from the backend.
 */
function loadModel() {
    const modelPath = `/static/models/model.stl?t=${new Date().getTime()}`;
    console.log(`Attempting to load model from ${modelPath}...`);
    const existingModel = scene.getObjectByName("current_model");
    if (existingModel) {
        console.log("Removing existing model from scene.");
        scene.remove(existingModel);
    }

    const loader = new STLLoader();
    loader.load(modelPath, (geometry) => {
        console.info("Model loaded successfully.");
        const material = new THREE.MeshPhongMaterial({ color: 0xAAAAAA, specular: 0x111111, shininess: 200 });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = "current_model";
        scene.add(mesh);
    }, undefined, (error) => {
        console.error('An error happened while loading the model:', error);
    });
}

/**
 * Toggles between the 3D view and the 2D sketch mode.
 */
function toggleSketchMode() {
    sketchMode = !sketchMode;
    console.log(`Toggling sketch mode. New mode: ${sketchMode ? 'On' : 'Off'}`);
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
 */
function onMouseDown(event) {
    if (!sketchMode) return;
    let point = { x: event.clientX, y: event.clientY };

    if (snappedPoint) {
        console.log("Using snapped point:", snappedPoint);
        point = snappedPoint;
    }

    if (!drawing) {
        drawing = true;
        currentLine.push(point);
    } else {
        drawing = false;
        currentLine.push(point);
        sketchLines.push([...currentLine]);
        console.log(`Finished line. Total lines: ${sketchLines.length}`);
        currentLine = [];
    }
    onMouseMove(event);
    drawSketch();
}

/**
 * Handles the mouse move event for drawing and snapping.
 */
function onMouseMove(event) {
    if (!sketchMode) return;
    const currentPos = { x: event.clientX, y: event.clientY };
    let oldSnap = snappedPoint;
    snappedPoint = null;

    for (const line of sketchLines) {
        for (const point of line) {
            const dist = Math.sqrt(Math.pow(point.x - currentPos.x, 2) + Math.pow(point.y - currentPos.y, 2));
            if (dist < snapRadius) {
                snappedPoint = point;
                break;
            }
        }
        if (snappedPoint) break;
    }

    if (snappedPoint && !oldSnap) console.log("Snap acquired.");
    if (!snappedPoint && oldSnap) console.log("Snap released.");

    if (drawing) {
        drawSketch(snappedPoint || currentPos);
    } else {
        drawSketch();
    }
}

/**
 * Clears and redraws the entire 2D sketch on the canvas.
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

    if (snappedPoint) {
        sketchCtx.fillStyle = 'red';
        sketchCtx.beginPath();
        sketchCtx.arc(snappedPoint.x, snappedPoint.y, snapRadius / 2, 0, 2 * Math.PI);
        sketchCtx.fill();
    }
}

/**
 * Handles the window resize event.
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
 * The main animation loop.
 */
function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
}
